package nl.dagwijzer.kiosk;

import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.util.Log;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Updates zonder USB, via de hub:
 *  • Dagwijzer zelf (www.zip): handtekening checken (als de app een update-sleutel heeft), downloaden,
 *    controlesom checken, uitpakken in de app, herladen.
 *  • De app zelf (kiosk.apk): als device owner stil installeren.
 * Lukt iets niet (geen internet, verkeerde controlesom), dan blijft de huidige versie gewoon draaien.
 */
class Bijwerker {
    private final Hoofd app;
    private final String hub, token, sleutel;
    private volatile boolean bezig = false;
    private String geweigerd = "";   // last refused page version, so the log says it once

    /** sleutel: public key for page updates (hex, from config.json); empty = take unsigned pages, as before. */
    Bijwerker(Hoofd app, String hub, String token, String sleutel) {
        this.app = app; this.hub = hub; this.token = token; this.sleutel = sleutel == null ? "" : sleutel;
    }

    /** Pad naar de pagina: een bijgewerkte versie als die er is, anders de versie die in de app zit. */
    static String startUrl(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences("dagwijzer", Context.MODE_PRIVATE);
        String map = p.getString("wwwMap", null);
        if (map != null && new File(map, Hoofd.pagina).exists()) return "file://" + map + "/" + Hoofd.pagina;
        return "file:///android_asset/www/" + Hoofd.pagina;
    }

    void zoek() {
        if (bezig || hub.isEmpty()) return;
        bezig = true;
        new Thread(() -> {
            try {
                JSONObject info = new JSONObject(tekst(hub + "/api/tablet/update"));
                JSONObject www = info.optJSONObject("www");
                String huidig = app.prefs().getString("wwwVersie", app.bundelVersie());
                if (www != null && !www.optString("versie").isEmpty() && !www.optString("versie").equals(huidig)
                        && magWebBij(www, huidig)) {
                    werkWebBij(www.getString("versie"), www.getString("sha256"));
                }
                JSONObject apk = info.optJSONObject("apk");
                int eigen = app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionCode;
                if (apk != null && apk.optInt("versieCode", 0) > eigen) {
                    werkAppBij(apk.getInt("versieCode"), apk.getString("sha256"));
                }
            } catch (Exception e) {
                Log.i(Hoofd.TAG, "Geen update opgehaald: " + e.getMessage());
            } finally {
                bezig = false;
            }
        }).start();
    }

    /**
     * With a key in the app, only a page signed with that key goes on the screen. Anything else is skipped and the
     * current page stays; the next round checks again, so a signed page later on still comes through.
     */
    private boolean magWebBij(JSONObject www, String huidig) {
        if (sleutel.isEmpty()) return true;
        String versie = www.optString("versie");
        String reden = Handtekening.weigering(sleutel, versie, www.optString("sha256"), www.optString("handtekening"), huidig);
        if (reden == null) return true;
        if (!versie.equals(geweigerd)) {
            geweigerd = versie;
            Log.w(Hoofd.TAG, "Pagina-update " + versie + " geweigerd: " + reden + "; de huidige pagina (" + huidig + ") blijft");
            Afstand.paginaFout("Update " + versie + " geweigerd: " + reden);
        }
        return false;
    }

    private void werkWebBij(String versie, String sha256) throws Exception {
        File zip = new File(app.getCacheDir(), "www.zip");
        download(hub + "/api/tablet/update/www.zip", zip);
        if (!sha256.equalsIgnoreCase(sha256(zip))) throw new Exception("controlesom www.zip klopt niet");
        File doel = new File(app.getFilesDir(), "www-" + versie.replaceAll("[^A-Za-z0-9._-]", "_"));
        verwijder(doel);
        pakUit(zip, doel);
        if (!new File(doel, Hoofd.pagina).exists()) throw new Exception(Hoofd.pagina + " ontbreekt in de update");
        String oud = app.prefs().getString("wwwMap", null);
        app.prefs().edit().putString("wwwMap", doel.getAbsolutePath()).putString("wwwVersie", versie).apply();
        if (oud != null && !oud.equals(doel.getAbsolutePath())) verwijder(new File(oud));
        zip.delete();
        Log.i(Hoofd.TAG, "Dagwijzer bijgewerkt naar " + versie);
        app.opUi(app::laadPagina);
    }

    private void werkAppBij(int code, String sha256) throws Exception {
        DevicePolicyManager dpm = (DevicePolicyManager) app.getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (!dpm.isDeviceOwnerApp(app.getPackageName())) { Log.w(Hoofd.TAG, "App-update overgeslagen: geen device owner"); return; }
        File apk = new File(app.getFilesDir(), "kiosk-" + code + ".apk");
        download(hub + "/api/tablet/update/kiosk.apk", apk);
        if (!sha256.equalsIgnoreCase(sha256(apk))) { apk.delete(); throw new Exception("controlesom kiosk.apk klopt niet"); }
        PackageInstaller pi = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(app.getPackageName());
        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (OutputStream o = s.openWrite("kiosk", 0, apk.length()); InputStream in = new FileInputStream(apk)) {
                kopieer(in, o);
                s.fsync(o);
            }
            Intent klaar = new Intent(app, Opstart.class).setAction(Opstart.GEINSTALLEERD);
            s.commit(PendingIntent.getBroadcast(app, id, klaar, 0).getIntentSender());
        }
        apk.delete();
        Log.i(Hoofd.TAG, "App-update " + code + " aangeboden aan installer");
    }

    // ── hulpfuncties ──
    private HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setRequestProperty("Authorization", "Bearer " + token);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode() + " voor " + url);
        return c;
    }

    private String tekst(String url) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream()) {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            kopieer(in, b);
            return b.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    private void download(String url, File naar) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(naar)) { kopieer(in, o); }
        finally { c.disconnect(); }
    }

    private static void pakUit(File zip, File doel) throws Exception {
        String basis = doel.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(zip))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                File f = new File(doel, e.getName());
                if (!f.getCanonicalPath().startsWith(basis)) throw new Exception("ongeldig pad in zip: " + e.getName());
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(f)) { kopieer(z, o); }
            }
        }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void kopieer(InputStream in, OutputStream o) throws java.io.IOException {
        byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
    }

    private static void verwijder(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) verwijder(k);
        f.delete();
    }
}
