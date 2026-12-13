package nl.dagwijzer.kiosk;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/** Renders the page's calm tones (sine/triangle with a soft attack and a long fade) and plays them on the speaker. */
final class Geluid {
    private static final int RATE = 22050;

    private Geluid() { }

    static void speel(Hoofd app, String json) {
        AudioTrack spoor = null;
        try {
            JSONArray lijst = new JSONArray(json);
            double eind = 0;
            for (int i = 0; i < lijst.length(); i++) {
                JSONObject o = lijst.getJSONObject(i);
                eind = Math.max(eind, o.getDouble("t") + o.getDouble("l"));
            }
            int n = (int) ((eind + 0.15) * RATE);
            if (n <= 0 || n > RATE * 8) return;
            float[] mix = new float[n];
            for (int i = 0; i < lijst.length(); i++) {
                JSONObject o = lijst.getJSONObject(i);
                boolean driehoek = "triangle".equals(o.optString("w"));
                double f = o.getDouble("f"), t = o.getDouble("t"), h = Math.max(0.0002, o.getDouble("h")), l = Math.max(0.05, o.getDouble("l"));
                int s0 = (int) (t * RATE), s1 = Math.min(n, (int) ((t + l) * RATE));
                for (int s = Math.max(0, s0); s < s1; s++) {
                    double dt = (s - s0) / (double) RATE;
                    double env = dt < 0.02 ? 0.0001 * Math.pow(h / 0.0001, dt / 0.02)
                            : h * Math.pow(0.0001 / h, (dt - 0.02) / (l - 0.02));
                    double fase = (f * dt) % 1.0;
                    double golf = driehoek ? 1 - 4 * Math.abs(fase - 0.5) : Math.sin(2 * Math.PI * fase);
                    mix[s] += (float) (golf * env);
                }
            }
            float piek = 0;
            for (float v : mix) piek = Math.max(piek, Math.abs(v));
            float schaal = 0.9f / Math.max(1f, piek);
            short[] pcm = new short[n];
            for (int s = 0; s < n; s++) pcm[s] = (short) (mix[s] * schaal * 32767);

            // Make sure the stream is not muted (volume set on the admin page)
            AudioManager am = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) == 0 && app.prefs().getInt("volume", 70) > 0)
                app.opUi(() -> app.zetVolume(app.prefs().getInt("volume", 70)));

            spoor = new AudioTrack(AudioManager.STREAM_MUSIC, RATE, AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, n * 2, AudioTrack.MODE_STATIC);
            spoor.write(pcm, 0, n);
            spoor.play();
            Thread.sleep((long) ((eind + 0.3) * 1000));
        } catch (Exception e) {
            Log.e(Hoofd.TAG, "Geluid", e);
            Afstand.paginaFout("Geluid (app): " + e);
        } finally {
            if (spoor != null) { try { spoor.stop(); } catch (Exception ignored) { } spoor.release(); }
        }
    }
}
