package nl.dagwijzer.kiosk;

import android.content.Context;
import android.graphics.Bitmap;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;

/**
 * Remote control from the admin page ("scherm live overnemen"), for screens with root such as the photo frame.
 *
 * The frame always calls out (nothing has to be opened in the router):
 *  1. it waits at the hub (long poll, 25 s) until someone on the admin page wants to watch;
 *  2. then it loops: capture the screen with root (screencap), send it as a small JPEG, and carry out the taps,
 *     swipes and keys that come back in the answer;
 *  3. when nobody watches any more, it goes back to waiting. Capturing only happens while you watch.
 *
 * About 2 to 4 frames per second on this slow processor; light enough for the frame and the hub.
 */
final class Afstand {
    private static final int BREEDTE = 960;          // width of the frames sent (the screen is 1280 wide)
    private static final int KWALITEIT = 60;         // JPEG quality

    private final String hub, token;
    private final File ruw;
    private Process root;
    private OutputStream schrijf;
    private InputStream lees;
    private int schermB, schermH;
    private volatile boolean klaar = false;

    private Afstand(Context c, String hub, String token) {
        this.hub = hub;
        this.token = token;
        this.ruw = new File(c.getCacheDir(), "scherm.raw");
    }

    /** Starts the waiting loop if the app has a hub and the device has root; otherwise does nothing. */
    static void start(Context c, String hub, String token) {
        if (hub.isEmpty() || token.isEmpty() || !Opstartanimatie.heeftRoot()) return;
        Afstand a = new Afstand(c.getApplicationContext(), hub, token);
        actief = a;
        Thread t = new Thread(a::draai, "afstand");
        t.setDaemon(true);
        t.start();
    }

    private void draai() {
        long wacht = 5000;
        while (!klaar) {
            try {
                JSONObject j = new JSONObject(new String(http("GET", "/api/tablet/live/wacht", null, 35000), StandardCharsets.UTF_8));
                wacht = 5000;
                if (j.optBoolean("live")) {
                    try { kijken(); }
                    catch (Exception e) { meld(e); throw e; }
                }
            } catch (Exception e) {
                // No internet or the hub restarts: try again later, a little slower each time (max. 1 minute)
                Log.w(Hoofd.TAG, "Afstand: " + e.getMessage());
                slaap(wacht);
                wacht = Math.min(60000, wacht * 2);
            }
        }
    }

    /** Someone watches: send frames and carry out their input until they stop. */
    private void kijken() throws Exception {
        Log.i(Hoofd.TAG, "Afstand: live gestart");
        shell("input keyevent 224");   // wake the screen, otherwise the picture is black
        try {
            while (true) {
                byte[] beeld = vang();
                JSONObject j = new JSONObject(new String(http("POST", "/api/tablet/live/beeld", beeld, 15000), StandardCharsets.UTF_8));
                JSONArray invoer = j.optJSONArray("invoer");
                if (invoer != null) for (int i = 0; i < invoer.length(); i++) voerUit(invoer.getJSONObject(i));
                if (!j.optBoolean("doorgaan")) break;
            }
        } finally {
            ruw.delete();
            Log.i(Hoofd.TAG, "Afstand: live gestopt");
        }
    }

    /** Taps and swipes come as fractions (0..1) of the picture, so they work whatever size it is shown at. */
    private void voerUit(JSONObject o) throws Exception {
        String soort = o.optString("soort");
        int x = px(o.optDouble("x"), schermB), y = px(o.optDouble("y"), schermH);
        if ("tik".equals(soort)) shell("input tap " + x + " " + y);
        else if ("veeg".equals(soort)) {
            int x2 = px(o.optDouble("x2"), schermB), y2 = px(o.optDouble("y2"), schermH);
            int ms = Math.max(80, Math.min(2000, o.optInt("ms", 250)));
            shell("input swipe " + x + " " + y + " " + x2 + " " + y2 + " " + ms);
        } else if ("toets".equals(soort)) {
            // Only the keys the admin page offers: back, wake, volume
            int k = o.optInt("code");
            if (k == 4 || k == 224 || k == 24 || k == 25) shell("input keyevent " + k);
        }
    }

    private static int px(double f, int max) {
        if (Double.isNaN(f)) f = 0.5;
        return (int) Math.round(Math.max(0, Math.min(1, f)) * (max - 1));
    }

    /** Captures the screen as raw pixels with root (screencap), then makes a small JPEG of it. */
    private byte[] vang() throws Exception {
        String pad = ruw.getAbsolutePath();
        ruw.delete();
        shell("screencap " + pad + " && chmod 644 " + pad);
        if (!ruw.exists() || ruw.length() < 16) throw new IllegalStateException("screencap maakte geen bestand (root geweigerd?)");
        try (RandomAccessFile f = new RandomAccessFile(ruw, "r"); FileChannel kanaal = f.getChannel()) {
            ByteBuffer kop = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN);
            kanaal.read(kop, 0);
            int b = kop.getInt(0), h = kop.getInt(4);
            long pixels = (long) b * h * 4;
            if (b <= 0 || h <= 0 || pixels > 64L * 1024 * 1024 || f.length() < pixels) throw new IllegalStateException("screencap gaf geen beeld");
            // The header is 12 bytes (Android 6) or 16 (newer): the pixels are always at the end
            ByteBuffer data = kanaal.map(FileChannel.MapMode.READ_ONLY, f.length() - pixels, pixels);
            schermB = b; schermH = h;
            Bitmap vol = Bitmap.createBitmap(b, h, Bitmap.Config.ARGB_8888);
            vol.copyPixelsFromBuffer(data);
            int nb = Math.min(BREEDTE, b), nh = Math.round((float) h * nb / b);
            Bitmap klein = nb == b ? vol : Bitmap.createScaledBitmap(vol, nb, nh, true);
            ByteArrayOutputStream uit = new ByteArrayOutputStream(120 * 1024);
            klein.compress(Bitmap.CompressFormat.JPEG, KWALITEIT, uit);
            if (klein != vol) klein.recycle();
            vol.recycle();
            return uit.toByteArray();
        }
    }

    /** One root shell that stays open; each command waits until it is done (marker line). */
    private void shell(String opdracht) throws Exception {
        if (root == null) {
            root = new ProcessBuilder("su").redirectErrorStream(true).start();
            schrijf = root.getOutputStream();
            lees = root.getInputStream();
        }
        String merk = "KLAAR" + System.nanoTime();
        try {
            schrijf.write((opdracht + " >/dev/null 2>&1; echo " + merk + "\n").getBytes(StandardCharsets.US_ASCII));
            schrijf.flush();
            StringBuilder regel = new StringBuilder();
            long tot = System.currentTimeMillis() + 10000;
            while (System.currentTimeMillis() < tot) {
                int c = lees.read();
                if (c < 0) throw new IllegalStateException("root-shell gesloten");
                if (c == '\n') { if (regel.toString().trim().equals(merk)) return; regel.setLength(0); }
                else regel.append((char) c);
            }
            throw new IllegalStateException("root-shell reageert niet");
        } catch (Exception e) {
            root.destroy(); root = null;   // start a fresh shell next time
            throw e;
        }
    }

    private byte[] http(String methode, String pad, byte[] body, int timeout) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(hub + pad).openConnection();
        try {
            c.setRequestMethod(methode);
            c.setConnectTimeout(10000);
            c.setReadTimeout(timeout);
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "image/jpeg");
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream o = c.getOutputStream()) { o.write(body); }
            }
            int code = c.getResponseCode();
            if (code != 200) throw new IllegalStateException("hub gaf " + code);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream uit = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                for (int n; (n = in.read(buf)) > 0; ) uit.write(buf, 0, n);
                return uit.toByteArray();
            }
        } finally {
            c.disconnect();
        }
    }

    // ── Errors of the page itself (the WebView), so they show on the admin page ──
    private static volatile Afstand actief;
    private static String laatsteFout = "";
    private static long laatsteFoutTijd = 0;

    /** Sends an error from the page to the hub. The same text at most once a minute, any text at most every 5 s. */
    static void paginaFout(String tekst) {
        Afstand a = actief;
        if (a == null || tekst == null) return;
        final String t = tekst.length() > 190 ? tekst.substring(0, 190) : tekst;
        synchronized (Afstand.class) {
            long nu = System.currentTimeMillis();
            if (nu - laatsteFoutTijd < 5000 || (t.equals(laatsteFout) && nu - laatsteFoutTijd < 60000)) return;
            laatsteFout = t; laatsteFoutTijd = nu;
        }
        Thread th = new Thread(() -> {
            try { a.http("POST", "/api/tablet/live/fout", t.getBytes(StandardCharsets.UTF_8), 10000); } catch (Exception ignored) { }
        }, "paginafout");
        th.setDaemon(true);
        th.start();
    }

    /** Tells the hub what went wrong, so it shows on the admin page (best effort). */
    private void meld(Exception e) {
        String t = e.getClass().getSimpleName() + ": " + e.getMessage();
        try { http("POST", "/api/tablet/live/fout", t.getBytes(StandardCharsets.UTF_8), 10000); } catch (Exception ignored) { }
    }

    private static void slaap(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
}
