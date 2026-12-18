package nl.dagwijzer.kiosk;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.UserManager;
import android.provider.Settings;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.Gravity;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.widget.TextView;
import android.widget.FrameLayout;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Het enige scherm van de tablet: Dagwijzer, volledig scherm, altijd aan.
 * Is de app "device owner" (eenmalig via adb ingesteld), dan zit de tablet echt op slot:
 * geen statusbalk, geen vergrendelscherm, geen thuis- of terugknop naar andere apps.
 */
public class Hoofd extends Activity {
    static final String TAG = "Dagwijzer";
    /** Page that is shown: "start" in config.json (e.g. wit.html on the Frameo frame), otherwise dagritme.html. */
    static String pagina = "dagritme.html";

    WebView web;
    Laadklok opstart;   // animated start screen above the WebView, until Dagwijzer is fully ready
    private FrameLayout doos;
    private WebView welkomWeb;   // welkom.html during the handover to Dagwijzer: above the new page until that is ready
    Brug brug;
    private DevicePolicyManager dpm;
    private ComponentName beheerder;
    private final Handler hand = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle opgeslagen) {
        super.onCreate(opgeslagen);
        Buurt.start();  // a phone on the wifi can check that it sees this screen while it waits to be paired
        dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
        beheerder = new ComponentName(this, Beheerder.class);

        // Scherm altijd aan, ook "boven" een eventueel vergrendelscherm, op de opgeslagen helderheid
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        zetHelderheid(prefs().getInt("helderheid", 100));
        zetVolume(prefs().getInt("volume", 70));

        brug = new Brug(this);
        pagina = brug.startPagina();
        // A new app brings its own (newer) page: forget a page downloaded for the previous app version
        if (!bundelVersie().equals(prefs().getString("bundel", ""))) {
            String oud = prefs().getString("wwwMap", null);
            prefs().edit().remove("wwwMap").remove("wwwVersie").putString("bundel", bundelVersie()).apply();
            if (oud != null) wis(new java.io.File(oud));
        }
        richtApparaatIn();

        WebView.setWebContentsDebuggingEnabled(true); // via USB te inspecteren (chrome://inspect)
        web = maakWeb();
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(opstartAchter(this)));

        // Opstartscherm (zelfde tekening als het startvenster uit het thema) bovenop de WebView.
        // Pas als Dagwijzer laat weten dat alles op zijn plek staat (Kiosk.klaar()), vervaagt het: geen verspringen.
        opstart = new Laadklok(this);   // starts exactly like the still start window, then the clock comes alive
        opstart.setClickable(true);  // tikken tijdens het opstarten doet niets
        doos = new FrameLayout(this);
        doos.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        doos.addView(opstart, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        verbergBalken();  // vóór de eerste weergave: alles meteen volledig scherm, het logo verschuift niet
        setContentView(doos);
        laadPagina();

        // Own boot animation instead of the manufacturer's (needs root; does nothing without it).
        // Later, so it never slows down the start itself.
        hand.postDelayed(() -> Opstartanimatie.bijwerken(getApplicationContext()), 30000);

        // Remote control from the admin page (photo frame, needs root): waits at the hub until someone watches
        hand.postDelayed(() -> Afstand.start(getApplicationContext(), brug.hubUrl(), brug.token()), 10000);

        // Updates via de hub: kort na het starten en daarna elke updateMinuten (standaard een half uur)
        bijwerker = new Bijwerker(this, brug.updateUrl(), brug.updateToken(), brug.updateSleutel());
        final long wacht = brug.updateMinuten() * 60000L;
        hand.postDelayed(new Runnable() {
            @Override public void run() { bijwerker.zoek(); hand.postDelayed(this, wacht); }
        }, 20000);
    }

    Bijwerker bijwerker;

    void laadPagina() {
        toonOpstart();
        web.loadUrl(Bijwerker.startUrl(this));
    }

    /** Opstartscherm tonen; gaat weg via klaar() of, als de pagina niets laat weten, na 10 seconden. */
    void toonOpstart() {
        hand.removeCallbacks(verbergOpstart);
        opstart.animate().cancel();
        opstart.setAlpha(1f);
        opstart.setVisibility(View.VISIBLE);
        opstart.opnieuw();
        hand.postDelayed(verbergOpstart, 10000);
    }

    /** Dagwijzer staat klaar (aangeroepen vanuit de pagina): opstartscherm rustig laten vervagen. */
    void klaar() { hand.post(verbergOpstart); hand.post(welkomWeg); }

    private final Runnable verbergOpstart = () -> {
        hand.removeCallbacks(this.verbergOpstart);
        if (opstart.getVisibility() != View.VISIBLE) return;
        opstart.animate().alpha(0f).setDuration(600).withEndAction(() -> opstart.setVisibility(View.GONE)).start();
    };

    /** A WebView set up for Dagwijzer: only our own pages, page errors to the hub, the Kiosk bridge. */
    private WebView maakWeb() {
        WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowUniversalAccessFromFileURLs(true); // lokale pagina mag de hub en het weer ophalen
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);

        w.setWebViewClient(new WebViewClient() {
            // Nooit weg-navigeren: alleen de eigen pagina's in de app
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                return !(u.startsWith("file:///android_asset/www/") || u.startsWith("file://" + getFilesDir().getAbsolutePath() + "/www-"));
            }
            // Network errors of the page (hub, weather) go to the hub's admin page, so we can see why the page loses contact
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                Afstand.paginaFout("Pagina: laadfout " + e.getErrorCode() + " " + e.getDescription() + " bij " + kort(r.getUrl().toString()));
            }
            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                Afstand.paginaFout("Pagina: HTTP " + e.getStatusCode() + " bij " + kort(r.getUrl().toString()));
            }
            @Override
            public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
                Afstand.paginaFout("Pagina: certificaatfout " + e.getPrimaryError() + " bij " + kort(e.getUrl()));
                super.onReceivedSslError(v, h, e);   // still refuse: never accept a bad certificate
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, "console: " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR)
                    Afstand.paginaFout("Pagina: " + m.message() + " (" + kort(m.sourceId()) + ":" + m.lineNumber() + ")");
                return true;
            }
        });

        w.addJavascriptInterface(brug, "Kiosk");
        // Zelfde kleur als het opstartscherm (in de kleur van het gekozen thema): nooit een witte flits terwijl de pagina laadt
        w.setBackgroundColor(opstartAchter(this));
        return w;
    }

    /**
     * welkom.html: a phone just set this screen up and its key is stored. Dagwijzer loads in a fresh WebView under
     * the welcome page, which stays as it is while loading; as soon as Dagwijzer is ready (klaar()) the welcome page
     * goes at once. No restart and no start screen in between, so nothing jumps.
     */
    void naWelkom() {
        if (welkomWeb != null) return;
        welkomWeb = web;
        pagina = brug.startPagina();
        web = maakWeb();
        doos.addView(web, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(Bijwerker.startUrl(this));
        hand.postDelayed(welkomWeg, 10000);   // the page never said it is ready: show it anyway
        // What uses the screen's key starts again with the new key (remote control did not run without a key)
        hand.postDelayed(() -> Afstand.start(getApplicationContext(), brug.hubUrl(), brug.token()), 10000);
        bijwerker = new Bijwerker(this, brug.updateUrl(), brug.updateToken(), brug.updateSleutel());
    }

    private final Runnable welkomWeg = () -> {
        hand.removeCallbacks(this.welkomWeg);
        if (welkomWeb == null) return;
        WebView w = welkomWeb;
        welkomWeb = null;
        doos.removeView(w);
        w.destroy();
    };

    String bundelVersie() { return brug.bundelVersie(); }

    private static void wis(java.io.File f) {
        java.io.File[] kids = f.listFiles();
        if (kids != null) for (java.io.File k : kids) wis(k);
        f.delete();
    }

    /** Alleen als device owner: echte vergrendelmodus en vaste instellingen. */
    void richtApparaatIn() {
        if (!dpm.isDeviceOwnerApp(getPackageName())) {
            Log.w(TAG, "Geen device owner: alleen volledig scherm, geen vergrendelmodus");
            return;
        }
        try {
            // SystemUI mag ook: anders kan de eenmalige vraag "scherm opnemen?" van droidVNC-NG niet verschijnen
            dpm.setLockTaskPackages(beheerder, new String[]{getPackageName(), Brug.VNC_PAKKET, "com.android.systemui"});
            dpm.setKeyguardDisabled(beheerder, true);      // geen vergrendelscherm / pincode
            dpm.setStatusBarDisabled(beheerder, true);     // statusbalk niet uit te trekken
            dpm.setGlobalSetting(beheerder, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7"); // aan de lader: scherm blijft aan
            // Dagwijzer is altijd het startscherm
            IntentFilter thuis = new IntentFilter(Intent.ACTION_MAIN);
            thuis.addCategory(Intent.CATEGORY_HOME);
            thuis.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(beheerder, thuis, new ComponentName(this, Hoofd.class));
            // Oma kan niet per ongeluk iets kapot instellen
            dpm.addUserRestriction(beheerder, UserManager.DISALLOW_SAFE_BOOT);
            // Geen DISALLOW_ADJUST_VOLUME meer: die zet het geluid helemaal uit. De volumeknoppen doen gewoon niets (onKeyDown).
            dpm.clearUserRestriction(beheerder, UserManager.DISALLOW_ADJUST_VOLUME);

            // droidVNC-NG (scherm delen) instellen als beheerder: niemand hoeft een sleutel of wachtwoord te typen
            org.json.JSONObject v = brug.vncConfig();
            if (v != null && !v.optString("accessKey").isEmpty()) {
                android.os.Bundle b = new android.os.Bundle();
                b.putString("accessKey", v.optString("accessKey"));
                b.putString("password", v.optString("wachtwoord"));
                b.putInt("port", -1);                              // niet zelf luisteren op het netwerk
                b.putInt("portRepeater", v.optInt("poort", 5500));
                b.putString("scaling", String.valueOf(v.optDouble("schaal", 0.6)));
                b.putBoolean("viewOnly", false);
                b.putBoolean("fileTransfer", false);
                b.putBoolean("startOnBoot", false);                // alleen als jij erom vraagt
                dpm.setApplicationRestrictions(beheerder, Brug.VNC_PAKKET, b);
            }
        } catch (SecurityException e) {
            Log.e(TAG, "Inrichten mislukt", e);
        }
    }

    /** Onderhoud: vergrendeling tijdelijk open (bv. om wifi in te stellen); gaat daarna vanzelf weer dicht. */
    void onderhoud(int minuten) {
        long tot = System.currentTimeMillis() + Math.max(1, Math.min(60, minuten)) * 60000L;
        prefs().edit().putLong("onderhoudTot", tot).apply();
        if (dpm.isDeviceOwnerApp(getPackageName())) {
            try { dpm.setStatusBarDisabled(beheerder, false); } catch (Exception ignored) { }
            try { stopLockTask(); } catch (Exception ignored) { }
        }
        Intent terug = new Intent(this, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        hand.postDelayed(() -> {
            if (dpm.isDeviceOwnerApp(getPackageName())) richtApparaatIn();
            startActivity(terug);
        }, tot - System.currentTimeMillis());
        // Backup: an alarm also brings the frame back if this process is gone (app update, low memory)
        try {
            android.app.AlarmManager alarm = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            alarm.set(android.app.AlarmManager.RTC_WAKEUP, tot + 5000, android.app.PendingIntent.getActivity(
                    this, 7, terug, android.app.PendingIntent.FLAG_UPDATE_CURRENT));
        } catch (Exception e) { Log.e(TAG, "Onderhoud-alarm", e); }
        Log.i(TAG, "Onderhoud tot " + tot);
    }

    /** Noodgeval: beheerdersrol helemaal opheffen. Daarna is het weer een gewone tablet. */
    void kioskOpheffen() {
        if (!dpm.isDeviceOwnerApp(getPackageName())) return;
        try {
            try { stopLockTask(); } catch (Exception ignored) { }
            dpm.setStatusBarDisabled(beheerder, false);
            dpm.setKeyguardDisabled(beheerder, false);
            dpm.clearPackagePersistentPreferredActivities(beheerder, getPackageName());
            dpm.clearUserRestriction(beheerder, UserManager.DISALLOW_SAFE_BOOT);
            dpm.clearUserRestriction(beheerder, UserManager.DISALLOW_ADJUST_VOLUME);
            dpm.clearDeviceOwnerApp(getPackageName());
            Log.w(TAG, "Device owner opgeheven");
        } catch (Exception e) {
            Log.e(TAG, "Opheffen mislukt", e);
        }
    }

    // ── Debug: 4 keer snel op terug (binnen 5 seconden) = wifi-instellingen ──
    // Voor als de tablet op een ander wifi-netwerk moet. Na 10 minuten komt Dagwijzer vanzelf terug.
    private final long[] terugTikken = new long[4];
    private int terugAantal = 0;

    private void terugGetikt() {
        long nu = SystemClock.uptimeMillis();
        terugTikken[terugAantal % 4] = nu;
        terugAantal++;
        long oudste = terugTikken[terugAantal % 4];  // de eerste van de laatste vier tikken
        if (terugAantal >= 4 && nu - oudste <= 5000) {
            terugAantal = 0;
            Log.w(TAG, "4x terug: wifi-instellingen geopend");
            instellingenOpenen(Settings.ACTION_WIFI_SETTINGS);
        }
    }

    private boolean inOnderhoud() { return System.currentTimeMillis() < prefs().getLong("onderhoudTot", 0); }

    @Override
    protected void onResume() {
        super.onResume();
        opScherm = true;
        verbergTerugKnop();
        verbergBalken();
        if (instellingenOpen) { instellingenOpen = false; hand.removeCallbacks(wifiCheck); hand.removeCallbacks(instellingenKlaar); }
        if (dpm.isDeviceOwnerApp(getPackageName()) && !inOnderhoud()) {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) {
                try { startLockTask(); } catch (Exception e) { Log.e(TAG, "startLockTask", e); }
            }
        }
        if (web != null) web.onResume();
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) { verbergBalken(); return; }
        // Focus kwijt terwijl Dagwijzer gewoon op het scherm staat = er schuift een systeemvenster over,
        // zoals het menu "Uitschakelen / Opnieuw opstarten" van de aan/uit-knop. Dat meteen weer sluiten.
        // (Andere schermen, zoals instellingen of de vraag van scherm delen, pauzeren Dagwijzer eerst: die blijven.)
        if (opScherm && !inOnderhoud()) {
            sluitSysteemvensters.run();
            hand.postDelayed(sluitSysteemvensters, 250);
            hand.postDelayed(sluitSysteemvensters, 800);
        }
    }

    private boolean opScherm = false;
    private final Runnable sluitSysteemvensters = () -> {
        if (opScherm && !inOnderhoud()) sendBroadcast(new Intent(Intent.ACTION_CLOSE_SYSTEM_DIALOGS));
    };

    void verbergBalken() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    void zetHelderheid(int procent) {
        int p = Math.max(5, Math.min(100, procent));
        prefs().edit().putInt("helderheid", p).apply();
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = p / 100f;
        getWindow().setAttributes(lp);
    }

    /** Vast geluidsniveau (in te stellen via de beheerpagina); de volumeknoppen op de tablet doen niets. */
    void zetVolume(int procent) {
        int p = Math.max(0, Math.min(100, procent));
        prefs().edit().putInt("volume", p).apply();
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            if (p > 0) am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
            am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * p / 100f), 0);
        } catch (Exception e) {
            Log.w(TAG, "Volume zetten mislukt", e);
        }
    }

    SharedPreferences prefs() { return getSharedPreferences("dagwijzer", MODE_PRIVATE); }

    // Start screen colours: those of the page's colour theme, once the page has told us (otherwise the built-in ones)
    static int opstartAchter(android.content.Context c) {
        return c.getSharedPreferences("dagwijzer", MODE_PRIVATE).getInt("opstartAchter", c.getResources().getColor(R.color.opstart, c.getTheme()));
    }
    static int opstartLogo(android.content.Context c) {
        return c.getSharedPreferences("dagwijzer", MODE_PRIVATE).getInt("opstartLogo", c.getResources().getColor(R.color.logo, c.getTheme()));
    }
    void zetOpstartKleur(int achter, int logo) {
        if (opstart != null) opstart.kleuren(achter, logo);
        if (web != null) web.setBackgroundColor(achter);
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(achter));
    }

    void opUi(Runnable r) { hand.post(r); }

    /**
     * Night: the screen goes fully dark. Brightness 0 still leaves the backlight glowing on this panel,
     * so the panel is switched off like the power button (KEYCODE_SLEEP via root: it only sleeps, never toggles).
     * An exact alarm wakes the screen at wekOm; the power button wakes it in between.
     */
    void schermUit(long wekOm) {
        if (wekOm > System.currentTimeMillis()) {
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            android.app.PendingIntent pi = android.app.PendingIntent.getBroadcast(this, 7,
                    new Intent(this, Opstart.class).setAction(Opstart.WEKKER), android.app.PendingIntent.FLAG_UPDATE_CURRENT);
            am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, wekOm, pi);
        }
        try { new ProcessBuilder("su", "-c", "input keyevent 223").start(); }
        catch (Exception e) { Log.e(TAG, "scherm uit", e); }
    }

    // Terug- en zoekknop doen niets; Dagwijzer is het enige wat er is
    @Override
    public void onBackPressed() { }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            if (e.getRepeatCount() == 0) terugGetikt();
            return true;
        }
        if (code == KeyEvent.KEYCODE_SEARCH || code == KeyEvent.KEYCODE_MENU
                || code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_MUTE) return true;
        return super.onKeyDown(code, e);
    }

    @Override
    protected void onPause() {
        opScherm = false;
        if (inOnderhoud() || instellingenOpen) hand.postDelayed(this::toonTerugKnop, 600);  // settings open on top: offer a way back
        if (web != null) web.onPause();
        super.onPause();
    }

    /** The activity goes (rare in a kiosk): the timers of this instance stop, a new one starts its own. */
    @Override
    protected void onDestroy() {
        hand.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    // ── Way back from Android settings: the Frameo has no navigation bar, so during maintenance a
    // floating button sits over other apps. TYPE_TOAST needs no permission on Android 6 and takes touches.
    private TextView terugKnop;

    private void toonTerugKnop() {
        if (opScherm || terugKnop != null || !(inOnderhoud() || instellingenOpen)) return;
        try {
            float dp = getResources().getDisplayMetrics().density;
            TextView k = new TextView(getApplicationContext());
            k.setText("Terug naar NuenZo");
            k.setTextColor(0xFFFFFFFF);
            k.setTextSize(22);
            k.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            int px = (int) (28 * dp), py = (int) (16 * dp);
            k.setPadding(px, py, px, py);
            k.setMinHeight((int) (56 * dp));
            k.setGravity(Gravity.CENTER);
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(opstartAchter(this));
            bg.setCornerRadius(40 * dp);
            bg.setStroke((int) (2 * dp), 0xFFFFFFFF);
            k.setBackground(bg);
            k.setOnClickListener(v -> { if (instellingenOpen) terugUitInstellingen(); else terugNaarDagwijzer(); });
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_TOAST,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                    PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            lp.y = (int) (24 * dp);
            ((WindowManager) getApplicationContext().getSystemService(Context.WINDOW_SERVICE)).addView(k, lp);
            terugKnop = k;
        } catch (Exception e) {
            Log.e(TAG, "Terugknop tonen mislukt", e);
        }
    }

    private void verbergTerugKnop() {
        if (terugKnop == null) return;
        try { ((WindowManager) getApplicationContext().getSystemService(Context.WINDOW_SERVICE)).removeView(terugKnop); }
        catch (Exception ignored) { }
        terugKnop = null;
    }

    // ── Android settings without leaving Dagwijzer ──
    // On the Frameo the system kills the frame app as soon as it pauses for settings in a task of their
    // own (log: "user request after error"), and then there is no way back. So settings open inside
    // Dagwijzer's own locked task. Dagwijzer comes back with the floating button, by itself after
    // 10 minutes, and from the wifi list as soon as the screen is on a (new) wifi network.
    private boolean instellingenOpen = false;
    private boolean wifiLijst = false;
    private String wifiBij = null;  // network the screen was on when the wifi list opened

    void instellingenOpenen(String actie) {
        wifiLijst = Settings.ACTION_WIFI_SETTINGS.equals(actie);
        wifiBij = wifiNetwerk();
        instellingenOpen = true;
        try { startActivity(new Intent(actie)); }  // no NEW_TASK: stays in this task
        catch (Exception e) {
            try { wifiLijst = false; startActivity(new Intent(Settings.ACTION_SETTINGS)); }
            catch (Exception ex) { instellingenOpen = false; Log.e(TAG, "Instellingen openen mislukt", ex); return; }
        }
        Log.i(TAG, "Instellingen geopend: " + actie);
        if (wifiLijst) hand.postDelayed(wifiCheck, 2000);
        hand.postDelayed(instellingenKlaar, 10 * 60000L);
    }

    /** Name of the wifi network the screen is connected to, null when none. */
    private String wifiNetwerk() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            android.net.NetworkInfo n = cm.getActiveNetworkInfo();
            if (n == null || !n.isConnected() || n.getType() != android.net.ConnectivityManager.TYPE_WIFI) return null;
            return String.valueOf(n.getExtraInfo());
        } catch (Exception e) { return null; }
    }

    private final Runnable wifiCheck = new Runnable() {
        @Override public void run() {
            if (!instellingenOpen || !wifiLijst) return;
            String nu = wifiNetwerk();
            if (nu != null && !nu.equals(wifiBij)) {
                Log.i(TAG, "Wifi verbonden, terug naar Dagwijzer");
                hand.postDelayed(() -> { if (instellingenOpen) terugUitInstellingen(); }, 1500);  // let "Connected" show for a moment
                return;
            }
            hand.postDelayed(this, 2000);
        }
    };

    private final Runnable instellingenKlaar = () -> { if (instellingenOpen) terugUitInstellingen(); };

    private void terugUitInstellingen() {
        instellingenOpen = false;
        hand.removeCallbacks(wifiCheck);
        hand.removeCallbacks(instellingenKlaar);
        verbergTerugKnop();
        // singleTask + CLEAR_TOP: the settings above Dagwijzer in this task close
        startActivity(new Intent(this, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }

    /** Back to the frame and lock it again right away (maintenance ends). */
    private void terugNaarDagwijzer() {
        verbergTerugKnop();
        prefs().edit().putLong("onderhoudTot", 0).apply();
        if (dpm.isDeviceOwnerApp(getPackageName())) richtApparaatIn();
        startActivity(new Intent(this, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
    }

    /** Host and path of a URL, without query, for short error messages. */
    static String kort(String u) {
        if (u == null) return "?";
        int q = u.indexOf('?'); if (q >= 0) u = u.substring(0, q);
        if (u.startsWith("file://")) { int w = u.lastIndexOf('/'); return u.substring(w + 1); }
        return u.replaceFirst("^https?://", "");
    }
}
