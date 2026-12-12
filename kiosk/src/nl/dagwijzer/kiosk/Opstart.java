package nl.dagwijzer.kiosk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Start Dagwijzer direct nadat de tablet is opgestart (bijvoorbeeld na een stroomstoring). */
public class Opstart extends BroadcastReceiver {
    static final String GEINSTALLEERD = "nl.dagwijzer.kiosk.GEINSTALLEERD";
    static final String WEKKER = "nl.dagwijzer.kiosk.WEKKER";   // morning: switch the screen back on after the night

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (WEKKER.equals(a)) {
            android.os.PowerManager pm = (android.os.PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            @SuppressWarnings("deprecation")
            android.os.PowerManager.WakeLock wl = pm.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP, "dagwijzer:wekker");
            wl.acquire(5000);   // after that the activity's keep-screen-on flag holds it
            ctx.startActivity(new Intent(ctx, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return;
        }
        if (GEINSTALLEERD.equals(a)) {
            android.util.Log.i(Hoofd.TAG, "Installatie-status: " + intent.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -99)
                    + " " + intent.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE));
            return;
        }
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            ctx.startActivity(new Intent(ctx, Hoofd.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
    }
}
