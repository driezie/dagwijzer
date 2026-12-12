package nl.dagwijzer.kiosk;

import android.util.Log;

import org.json.JSONObject;

import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The RGB light of the Denver Frameo frame (/sys/class/leds/red|green|blue, 0..255).
 * All LEDs share these three channels, so an animation is a wave in time, not across the LEDs.
 *
 * A pattern is JSON with one entry per channel (r, g, b). Each entry is either a fixed number
 * or a wave: {"min":0, "max":255, "periode":4000, "fase":0.33}, value = min..max on a cosine.
 * Writing needs root; this frame has a su that the app may use, so one root shell stays open.
 * On devices without these LEDs (oma's tablet) everything here does nothing.
 */
class Lampje {
    private static final String MAP = "/sys/class/leds/";
    private static final String[] KANAAL = {"red", "green", "blue"};
    private static final String[] SLEUTEL = {"r", "g", "b"};

    private final double[][] golf = new double[3][];   // per channel: {min, max, periode, fase}
    private final int[] laatst = {-1, -1, -1};
    private Process root;
    private OutputStream schrijf;
    private Thread lus;

    static boolean aanwezig() { return new File(MAP + "red/brightness").exists(); }

    /** Sets a new pattern; an empty or invalid pattern turns the light off. */
    synchronized void zet(String json) {
        if (!aanwezig()) return;
        JSONObject j;
        try { j = new JSONObject(json == null || json.isEmpty() ? "{}" : json); } catch (Exception e) { j = new JSONObject(); }
        for (int i = 0; i < 3; i++) {
            Object w = j.opt(SLEUTEL[i]);
            if (w instanceof JSONObject) {
                JSONObject g = (JSONObject) w;
                golf[i] = new double[]{
                    klem(g.optDouble("min", 0)), klem(g.optDouble("max", 255)),
                    Math.max(200, g.optDouble("periode", 4000)), g.optDouble("fase", 0)};
            } else if (w instanceof Number) {
                double v = klem(((Number) w).doubleValue());
                golf[i] = new double[]{v, v, 1000, 0};
            } else {
                golf[i] = new double[]{0, 0, 1000, 0};
            }
        }
        if (lus == null) {
            lus = new Thread(this::draai, "lampje");
            lus.setDaemon(true);
            lus.start();
        }
    }

    void uit() { zet("{}"); }

    private void draai() {
        try {
            root = new ProcessBuilder("su").redirectErrorStream(true).start();
            schrijf = root.getOutputStream();
            while (true) {
                long t = System.currentTimeMillis();
                StringBuilder cmd = new StringBuilder();
                boolean stil = true;
                synchronized (this) {
                    for (int i = 0; i < 3; i++) {
                        double[] g = golf[i];
                        double hoek = 2 * Math.PI * (t / g[2] + g[3]);
                        int v = (int) Math.round(g[0] + (g[1] - g[0]) * (0.5 - 0.5 * Math.cos(hoek)));
                        if (g[0] != g[1]) stil = false;
                        if (v != laatst[i]) {
                            laatst[i] = v;
                            cmd.append("echo ").append(v).append(" > ").append(MAP).append(KANAAL[i]).append("/brightness\n");
                        }
                    }
                }
                if (cmd.length() > 0) { schrijf.write(cmd.toString().getBytes(StandardCharsets.US_ASCII)); schrijf.flush(); }
                Thread.sleep(stil ? 500 : 33);   // ~30 fps while moving, idle check otherwise
            }
        } catch (Exception e) {
            Log.w(Hoofd.TAG, "Lampje gestopt: " + e.getMessage());
            synchronized (this) { lus = null; }
            if (root != null) root.destroy();
        }
    }

    private static double klem(double v) { return Math.max(0, Math.min(255, v)); }
}
