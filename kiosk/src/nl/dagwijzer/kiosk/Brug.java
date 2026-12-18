package nl.dagwijzer.kiosk;

import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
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
 * Instellingen (hub-adres, token, VNC) staan in assets/config.json, gemaakt door bouw.py.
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
    /** The key for the hub: the one this screen got when it was set up from the app, otherwise the built-in one. */
    String token() {
        String eigen = app.prefs().getString("sleutel", "");
        return eigen.isEmpty() ? config.optString("token", "") : eigen;
    }
    /** A new screen (config "aanmelden": true) that nobody set up from the app yet: it starts on welkom.html. */
    boolean nogAanmelden() { return config.optBoolean("aanmelden", false) && token().isEmpty(); }
    /** Where updates come from: own address and key (the frame), otherwise the hub. */
    String updateUrl() { String u = config.optString("updateUrl", ""); return u.isEmpty() ? hubUrl() : u.replaceAll("/$", ""); }
    String updateToken() { String t = config.optString("updateToken", ""); return t.isEmpty() ? token() : t; }
    int updateMinuten() { return Math.max(1, config.optInt("updateMinuten", 30)); }
    /** Public key for page updates (hex, baked in by bouw.py); empty in apps built before signing existed. */
    String updateSleutel() { return config.optString("updateSleutel", ""); }

    final Lampje lampje = new Lampje();

    /** Pattern for the RGB light, see Lampje. Does nothing on devices without it. */
    @JavascriptInterface
    public void lampje(String json) { lampje.zet(json); }

    /** Nearby on the wifi (see Buurt): this frame's address on the home network, or "" without wifi. */
    @JavascriptInterface
    public String buurtAdres() { return Buurt.adres(); }

    /** The id the hub gave the screen while it waits to be paired; "" when it stops waiting. */
    @JavascriptInterface
    public void buurtId(String id) { Buurt.zetId(id); }
    String startPagina() {
        if (nogAanmelden()) return "welkom.html";
        String p = config.optString("start", "dagritme.html");
        return p.matches("[a-z-]+\\.html") ? p : "dagritme.html";
    }
    String bundelVersie() { return config.optString("wwwVersie", "ingebouwd"); }

    /** Build number of the installed app (versionCode), or 0 when Android cannot say. */
    int appCode() {
        try { return app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    /** The page's colour theme (background and logo, e.g. "#16361F"): the start screen uses it from now on. */
    @JavascriptInterface
    public void opstartKleur(String achter, String logo) {
        try {
            int a = android.graphics.Color.parseColor(achter.trim()), l = android.graphics.Color.parseColor(logo.trim());
            app.prefs().edit().putInt("opstartAchter", a).putInt("opstartLogo", l).apply();
            app.opUi(() -> app.zetOpstartKleur(a, l));
        } catch (Exception ignored) { /* not a colour: keep the old one */ }
    }

    /**
     * welkom.html: a phone set this screen up. Keep its own key and hand over to Dagwijzer, so the page, updates
     * and remote control all use it. Only for a screen without a built-in key, and only once.
     */
    @JavascriptInterface
    public void bewaarSleutel(String sleutel) {
        if (!nogAanmelden() || sleutel == null || !sleutel.matches("dws_[A-Za-z0-9_-]{20,100}")) return;
        app.prefs().edit().putString("sleutel", sleutel).commit();
        app.opUi(app::naWelkom);
    }

    /** De pagina staat helemaal klaar: het opstartscherm van de app mag weg. */
    @JavascriptInterface
    public void klaar() { app.klaar(); }

    /** Night: switch the screen fully off (backlight and panel) and wake it again at the given time (ms since 1970). */
    @JavascriptInterface
    public void schermUit(double wekOm) { app.opUi(() -> app.schermUit((long) wekOm)); }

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
            c.put("token", token());
            c.put("aanmelden", nogAanmelden());
            // Which device this is (e.g. "denver PFF-1081"): a new screen sends it when it signs up, so the app can say what it found
            c.put("model", (Build.BRAND + " " + Build.PRODUCT).trim());
            c.put("licht", config.optBoolean("licht", false));   // light mode for slow hardware
            c.put("lampje", Lampje.aanwezig());
            // Version name plus the installed build number, so the hub status shows whether an app update landed
            c.put("versie", config.optString("versie", "app") + " (" + appCode() + (updateSleutel().isEmpty() ? "" : ", sleutel")
                    + ") · web " + app.prefs().getString("wwwVersie", bundelVersie()));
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
            // Voor het meten van verbruik vs. opladen: soort lader, temperatuur, spanning, stroom, conditie
            int stekker = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            j.put("lader", stekker == BatteryManager.BATTERY_PLUGGED_AC ? "stopcontact" : stekker == BatteryManager.BATTERY_PLUGGED_USB ? "usb"
                    : stekker == BatteryManager.BATTERY_PLUGGED_WIRELESS ? "draadloos" : stekker == 0 ? "geen" : "anders");
            j.put("status", status == BatteryManager.BATTERY_STATUS_CHARGING ? "laden" : status == BatteryManager.BATTERY_STATUS_DISCHARGING ? "ontladen"
                    : status == BatteryManager.BATTERY_STATUS_NOT_CHARGING ? "niet laden" : status == BatteryManager.BATTERY_STATUS_FULL ? "vol" : "onbekend");
            j.put("temp", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
            j.put("mV", b.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0));
            int conditie = b.getIntExtra(BatteryManager.EXTRA_HEALTH, 0);
            j.put("conditie", conditie == BatteryManager.BATTERY_HEALTH_GOOD ? "goed" : conditie == BatteryManager.BATTERY_HEALTH_DEAD ? "kapot"
                    : conditie == BatteryManager.BATTERY_HEALTH_OVERHEAT ? "te warm" : conditie == BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE ? "te hoge spanning" : "onbekend");
            try {
                BatteryManager bm = (BatteryManager) app.getSystemService(android.content.Context.BATTERY_SERVICE);
                int ua = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                if (ua != Integer.MIN_VALUE && ua != 0) j.put("mA", Math.round(ua / 1000f));
            } catch (Exception geenStroom) { /* niet elke tablet meet de stroom */ }
            j.put("helderheid", app.prefs().getInt("helderheid", 100));
        } catch (Exception ignored) { }
        return j.toString();
    }

    @JavascriptInterface
    public void helderheid(final int procent) {
        app.opUi(() -> app.zetHelderheid(procent));
    }

    /** Plays tones made in the page ([{w:'sine'|'triangle', f, t, h, l}]) through Android. */
    @JavascriptInterface
    public void speelTonen(final String json) {
        new Thread(() -> Geluid.speel(app, json), "geluid").start();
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
        if (v == null || v.optString("accessKey").isEmpty()) { vncStatus = "geen VNC-instellingen"; return; }
        luisterNaarVnc();
        vncStatus = "starten…";
        try {
            // Stap 1: server starten. Het antwoord (ACTION_START) komt pas als de schermopname mag;
            // de eerste keer vraagt Android dat met een melding. Pas daarna (stap 2) verbinden met de hub.
            Intent start = new Intent(PRE + "ACTION_START")
                    .setClassName(VNC_PAKKET, VNC_PAKKET + ".MainService")
                    .putExtra(PRE + "EXTRA_ACCESS_KEY", v.optString("accessKey"))
                    .putExtra(PRE + "EXTRA_REQUEST_ID", "dw-start")
                    .putExtra(PRE + "EXTRA_PORT", -1) // niet zelf luisteren; alleen naar buiten verbinden
                    .putExtra(PRE + "EXTRA_PASSWORD", v.optString("wachtwoord"))
                    .putExtra(PRE + "EXTRA_SCALING", (float) v.optDouble("schaal", 0.6))
                    .putExtra(PRE + "EXTRA_VIEW_ONLY", false);
            app.startService(start);
            // Niets gehoord na 90 seconden? Dan Dagwijzer gewoon weer naar voren
            h.removeCallbacks(terugNaarDagwijzer);
            h.postDelayed(terugNaarDagwijzer, 90000);
        } catch (Exception e) {
            vncStatus = "starten mislukt: " + e.getMessage();
            Log.e(Hoofd.TAG, "schermDelen", e);
        }
    }

    // ── Antwoorden van droidVNC-NG (gelukt / mislukt) ──
    static final String PRE = "net.christianbeier.droidvnc_ng.";
    private final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
    private volatile String vncStatus = "";
    private boolean luistert = false;
    private final Runnable terugNaarDagwijzer = this::naarVoren;

    private void naarVoren() {
        app.startActivity(new Intent(app, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
    }

    private void verbindMetHub() {
        JSONObject v = config.optJSONObject("vnc");
        String host = Uri.parse(config.optString("hubUrl")).getHost();
        Intent verbind = new Intent(PRE + "ACTION_CONNECT_REPEATER")
                .setClassName(VNC_PAKKET, VNC_PAKKET + ".MainService")
                .putExtra(PRE + "EXTRA_ACCESS_KEY", v.optString("accessKey"))
                .putExtra(PRE + "EXTRA_REQUEST_ID", "dw-hub")
                .putExtra(PRE + "EXTRA_HOST", v.optString("host", host))
                .putExtra(PRE + "EXTRA_PORT", v.optInt("poort", 5500))
                .putExtra(PRE + "EXTRA_REPEATER_ID", v.optString("id", "dagwijzer"))
                .putExtra(PRE + "EXTRA_RECONNECT_TRIES", 3);
        app.startService(verbind);
    }

    private void luisterNaarVnc() {
        if (luistert) return;
        luistert = true;
        IntentFilter f = new IntentFilter();
        f.addAction(PRE + "ACTION_START");
        f.addAction(PRE + "ACTION_CONNECT_REPEATER");
        f.addAction(PRE + "ACTION_STOP");
        app.registerReceiver(new android.content.BroadcastReceiver() {
            @Override
            public void onReceive(android.content.Context c, Intent i) {
                String actie = String.valueOf(i.getAction()).replace(PRE, "");
                boolean ok = i.getBooleanExtra(PRE + "EXTRA_REQUEST_SUCCESS", false);
                Log.i(Hoofd.TAG, "droidVNC-NG: " + actie + " " + ok);
                if (actie.equals("ACTION_START")) {
                    vncStatus = ok ? "server draait, verbinden met hub…" : "server starten mislukt";
                    if (ok) h.postDelayed(Brug.this::verbindMetHub, 800);
                } else if (actie.equals("ACTION_CONNECT_REPEATER")) {
                    vncStatus = ok ? "verbonden met hub" : "verbinden met hub mislukt";
                    h.removeCallbacks(terugNaarDagwijzer);
                    h.postDelayed(terugNaarDagwijzer, 1500);
                } else if (actie.equals("ACTION_STOP")) {
                    vncStatus = "gestopt";
                }
            }
        }, f);
    }

    /** Voor de hartslag: hoe staat het scherm delen ervoor (zichtbaar op de beheerpagina). */
    @JavascriptInterface
    public String vncStatus() { return vncStatus; }

    /** Instellingen openen (vergrendeling 10 minuten open), bv. toegankelijkheid om bediening op afstand aan te zetten. */
    @JavascriptInterface
    public void instellingen(final String welke) {
        // Settings open inside Dagwijzer's own task; nothing gets unlocked (see Hoofd.instellingenOpenen)
        final String actie = "toegankelijkheid".equals(welke) ? android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS
                : "wifi".equals(welke) ? android.provider.Settings.ACTION_WIFI_SETTINGS
                : android.provider.Settings.ACTION_SETTINGS;
        app.opUi(() -> app.instellingenOpenen(actie));
    }

    private void stuur(String pad, String json) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(config.optString("hubUrl") + pad).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setDoOutput(true);
            c.setRequestProperty("Authorization", "Bearer " + token());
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
