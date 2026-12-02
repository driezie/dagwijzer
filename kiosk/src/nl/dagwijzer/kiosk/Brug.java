package nl.dagwijzer.kiosk;

import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.BatteryManager;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Brug tussen Dagwijzer (JavaScript, window.Kiosk) en de tablet.
 * Instellingen (hub-adres, token, VNC) staan in assets/config.json, gemaakt door bouw.ps1.
 */
public class Brug {
    static final String VNC_PAKKET = "net.christianbeier.droidvnc_ng";
    private final Hoofd app;
    private JSONObject config;

    Brug(Hoofd app) {
        this.app = app;
        try (InputStream in = app.getAssets().open("config.json")) {
            ByteArrayOutputStream uit = new ByteArrayOutputStream();
            byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) > 0) uit.write(buf, 0, n);
            config = new JSONObject(new String(uit.toByteArray(), StandardCharsets.UTF_8));
        } catch (Exception e) {
            Log.e(Hoofd.TAG, "config.json ontbreekt", e);
            config = new JSONObject();
        }
    }

    org.json.JSONObject vncConfig() { return config.optJSONObject("vnc"); }

    String hubUrl() { return config.optString("hubUrl", "").replaceAll("/$", ""); }
    String token() { return config.optString("token", ""); }
    String bundelVersie() { return config.optString("wwwVersie", "ingebouwd"); }

    @JavascriptInterface
    public void zoekUpdate() { if (app.bijwerker != null) app.bijwerker.zoek(); }

    @JavascriptInterface
    public String wwwVersie() { return app.prefs().getString("wwwVersie", bundelVersie()); }

    /** Alleen hub-adres, token en versie gaan naar de pagina; de VNC-gegevens blijven in de app. */
    @JavascriptInterface
    public String config() {
        JSONObject c = new JSONObject();
        try {
            c.put("hubUrl", config.optString("hubUrl", ""));
            c.put("token", config.optString("token", ""));
            c.put("versie", config.optString("versie", "app") + " · web " + app.prefs().getString("wwwVersie", bundelVersie()));
        } catch (Exception ignored) { }
        return c.toString();
    }

    @JavascriptInterface
    public String batterij() {
        Intent b = app.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        JSONObject j = new JSONObject();
        try {
            int niveau = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), schaal = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int status = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            j.put("niveau", Math.round(niveau * 100f / schaal));
            j.put("laadt", status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL);
        } catch (Exception ignored) { }
        return j.toString();
    }

    @JavascriptInterface
    public void helderheid(final int procent) {
        app.opUi(() -> app.zetHelderheid(procent));
    }

    @JavascriptInterface
    public void volume(final int procent) { app.opUi(() -> app.zetVolume(procent)); }

    @JavascriptInterface
    public void onderhoud(final int minuten) { app.opUi(() -> app.onderhoud(minuten)); }

    @JavascriptInterface
    public void kioskOpheffen() { app.opUi(app::kioskOpheffen); }

    /** Maakt een plaatje van wat er op het scherm staat en stuurt het naar de hub. */
    @JavascriptInterface
    public void screenshot() {
        app.opUi(() -> {
            try {
                Bitmap bmp = Bitmap.createBitmap(app.web.getWidth(), app.web.getHeight(), Bitmap.Config.ARGB_8888);
                app.web.draw(new Canvas(bmp));
                ByteArrayOutputStream png = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.PNG, 100, png);
                bmp.recycle();
                final String b64 = Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP);
                new Thread(() -> stuur("/api/tablet/screenshot", "{\"png\":\"" + b64 + "\"}")).start();
            } catch (Exception e) {
                Log.e(Hoofd.TAG, "screenshot", e);
            }
        });
    }

    /** Vraagt droidVNC-NG om het scherm te delen via de hub (de tablet belt zelf naar buiten). */
    @JavascriptInterface
    public void schermDelen() {
        JSONObject v = config.optJSONObject("vnc");
        if (v == null || v.optString("accessKey").isEmpty()) { Log.w(Hoofd.TAG, "Geen VNC-instellingen"); return; }
        String host = Uri.parse(config.optString("hubUrl")).getHost();
        String pre = "net.christianbeier.droidvnc_ng.";
        try {
            Intent start = new Intent(pre + "ACTION_START")
                    .setClassName(VNC_PAKKET, VNC_PAKKET + ".MainService")
                    .putExtra(pre + "EXTRA_ACCESS_KEY", v.optString("accessKey"))
                    .putExtra(pre + "EXTRA_PORT", -1) // niet zelf luisteren; alleen naar buiten verbinden
                    .putExtra(pre + "EXTRA_PASSWORD", v.optString("wachtwoord"))
                    .putExtra(pre + "EXTRA_SCALING", (float) v.optDouble("schaal", 0.6))
                    .putExtra(pre + "EXTRA_VIEW_ONLY", false);
            app.startService(start);
            Intent verbind = new Intent(pre + "ACTION_CONNECT_REPEATER")
                    .setClassName(VNC_PAKKET, VNC_PAKKET + ".MainService")
                    .putExtra(pre + "EXTRA_ACCESS_KEY", v.optString("accessKey"))
                    .putExtra(pre + "EXTRA_REQUEST_ID", "dagwijzer-hub")
                    .putExtra(pre + "EXTRA_HOST", v.optString("host", host))
                    .putExtra(pre + "EXTRA_PORT", v.optInt("poort", 5500))
                    .putExtra(pre + "EXTRA_REPEATER_ID", v.optString("id", "dagwijzer"))
                    .putExtra(pre + "EXTRA_RECONNECT_TRIES", 3);
            android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
            // Even wachten tot de server draait
            h.postDelayed(() -> app.startService(verbind), 2500);
            // droidVNC-NG opent soms zijn eigen beheerscherm: Dagwijzer daarna altijd weer naar voren halen
            Runnable terug = () -> app.startActivity(new Intent(app, Hoofd.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            h.postDelayed(terug, 4500);
            h.postDelayed(terug, 10000);
        } catch (Exception e) {
            Log.e(Hoofd.TAG, "schermDelen", e);
        }
    }

    private void stuur(String pad, String json) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(config.optString("hubUrl") + pad).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setDoOutput(true);
            c.setRequestProperty("Authorization", "Bearer " + config.optString("token"));
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = c.getOutputStream()) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
            Log.i(Hoofd.TAG, pad + " -> " + c.getResponseCode());
        } catch (Exception e) {
            Log.w(Hoofd.TAG, pad + " mislukt: " + e.getMessage());
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
