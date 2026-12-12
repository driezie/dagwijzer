package nl.dagwijzer.kiosk;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Point;
import android.graphics.drawable.Drawable;
import android.util.Log;
import android.view.Display;
import android.view.Surface;
import android.view.WindowManager;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Replaces the manufacturer's boot animation (Denver, Samsung, Android) with Dagwijzer's own start screen.
 *
 * The animation is drawn here from the same drawable as the app's start window (res/drawable/opstart.xml),
 * at the exact screen size, so boot animation → app → page show the same picture without any shift.
 * Installing it needs root (writing /system/media). Without root nothing happens and nothing breaks:
 * a missing or broken boot animation only means Android shows its default one.
 */
class Opstartanimatie {
    private static final String DOEL = "/system/media/bootanimation.zip";
    private static final String BACKUP = "/data/local/bootanimation-origineel.zip";
    private static final String[] SU = {"/system/xbin/su", "/system/bin/su", "/sbin/su", "/su/bin/su"};

    /** Runs on a background thread: draws, compares with what is installed and installs when different. */
    static void bijwerken(final Context ctx) {
        Thread t = new Thread(() -> {
            try { installeer(ctx); } catch (Throwable e) { Log.w(Hoofd.TAG, "Opstartanimatie niet geplaatst", e); }
        }, "opstartanimatie");
        t.setPriority(Thread.MIN_PRIORITY);
        t.start();
    }

    private static boolean heeftRoot() {
        for (String s : SU) if (new File(s).exists()) return true;
        return false;
    }

    private static void installeer(Context ctx) throws Exception {
        if (!heeftRoot()) { Log.i(Hoofd.TAG, "Opstartanimatie: geen root, fabrieksanimatie blijft"); return; }
        byte[] zip = maak(ctx);
        String nieuw = sha(zip);
        File huidig = new File(DOEL);
        if (huidig.canRead() && nieuw.equals(sha(lees(huidig)))) return;   // already ours, nothing to do

        File tmp = new File(ctx.getFilesDir(), "bootanimation.zip");
        try (FileOutputStream uit = new FileOutputStream(tmp)) { uit.write(zip); }
        tmp.setReadable(true, false);
        ctx.getFilesDir().setExecutable(true, false);

        // Back up the original once, then swap atomically (copy next to it, then rename)
        String script = "mount -o remount,rw /system"
                + " && ( [ -f " + BACKUP + " ] || [ ! -f " + DOEL + " ] || cp " + DOEL + " " + BACKUP + " )"
                + " && cp " + tmp.getAbsolutePath() + " " + DOEL + ".nieuw"
                + " && chmod 644 " + DOEL + ".nieuw && chown root:root " + DOEL + ".nieuw"
                + " && mv " + DOEL + ".nieuw " + DOEL
                + "; r=$?; mount -o remount,ro /system; exit $r";
        Process p = new ProcessBuilder("su", "-c", script).redirectErrorStream(true).start();
        String uitvoer = new String(leesStroom(p.getInputStream()), "UTF-8").trim();
        int code = p.waitFor();
        tmp.delete();
        Log.i(Hoofd.TAG, "Opstartanimatie geplaatst: code " + code + (uitvoer.isEmpty() ? "" : " (" + uitvoer + ")"));
    }

    /** One still frame at the screen's natural size (the boot animation is not rotated), looping until Android is ready. */
    private static byte[] maak(Context ctx) throws Exception {
        Display d = ((WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay();
        Point p = new Point();
        d.getRealSize(p);
        int rot = d.getRotation();
        int b = p.x, h = p.y;
        if (rot == Surface.ROTATION_90 || rot == Surface.ROTATION_270) { b = p.y; h = p.x; }

        Bitmap bmp = Bitmap.createBitmap(b, h, Bitmap.Config.ARGB_8888);
        Drawable beeld = ctx.getResources().getDrawable(R.drawable.opstart, ctx.getTheme());
        beeld.setBounds(0, 0, b, h);
        beeld.draw(new Canvas(bmp));
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.PNG, 100, png);
        bmp.recycle();

        // desc.txt: width height fps, then "p <count> <pause> <folder>"; count 0 = loop until boot is done
        String kleur = String.format("#%06X", ctx.getResources().getColor(R.color.opstart, ctx.getTheme()) & 0xFFFFFF);
        byte[] desc = (b + " " + h + " 10\np 0 0 part0 " + kleur + "\n").getBytes("UTF-8");

        ByteArrayOutputStream uit = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(uit)) {
            bewaar(z, "desc.txt", desc);       // the boot animation only reads uncompressed (stored) entries
            bewaar(z, "part0/000.png", png.toByteArray());
        }
        return uit.toByteArray();
    }

    private static void bewaar(ZipOutputStream z, String naam, byte[] data) throws Exception {
        ZipEntry e = new ZipEntry(naam);
        e.setMethod(ZipEntry.STORED);
        e.setSize(data.length);
        e.setCompressedSize(data.length);
        CRC32 crc = new CRC32(); crc.update(data);
        e.setCrc(crc.getValue());
        e.setTime(0);   // fixed time, so the same picture always gives the same file (and the same checksum)
        z.putNextEntry(e);
        z.write(data);
        z.closeEntry();
    }

    private static byte[] lees(File f) throws Exception { try (InputStream in = new FileInputStream(f)) { return leesStroom(in); } }

    private static byte[] leesStroom(InputStream in) throws Exception {
        ByteArrayOutputStream uit = new ByteArrayOutputStream();
        byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) uit.write(buf, 0, n);
        return uit.toByteArray();
    }

    private static String sha(byte[] data) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(data)) s.append(String.format("%02x", x));
        return s.toString();
    }
}
