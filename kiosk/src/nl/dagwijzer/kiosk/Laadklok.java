package nl.dagwijzer.kiosk;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;

/**
 * The start screen while Dagwijzer loads: the same clock logo as the start window (res/drawable/logo.xml),
 * but alive. The minute hand sweeps round once every 2.4 s (easing in and out), the hour hand moves along,
 * so an hour passes on every turn. Frame 0 is exactly the still logo, so window → this view never jumps.
 * Same timing as the CSS animation in the pages (#opstart).
 */
class Laadklok extends View {
    static final long RONDE_MS = 2400;
    private static final float UUR_START = 116.57f;   // hour hand of the logo: from the centre to (136,118) in a 200 box

    private final Paint lijn = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint vlak = new Paint(Paint.ANTI_ALIAS_FLAG);
    private int achter;
    private long start = -1;

    Laadklok(Context ctx) {
        super(ctx);
        lijn.setStyle(Paint.Style.STROKE);
        lijn.setStrokeCap(Paint.Cap.ROUND);
        kleuren(Hoofd.opstartAchter(ctx), Hoofd.opstartLogo(ctx));
    }

    /** Colours of the chosen theme (the page passes them on through Kiosk.opstartKleur). */
    void kleuren(int achter, int logo) {
        this.achter = achter;
        lijn.setColor(logo);
        vlak.setColor(logo);
        invalidate();
    }

    /** Back to frame 0 (the still logo); the animation runs while the view is visible. */
    void opnieuw() { start = -1; invalidate(); }

    @Override
    protected void onDraw(Canvas c) {
        c.drawColor(achter);
        if (start < 0) start = SystemClock.uptimeMillis();
        long t = SystemClock.uptimeMillis() - start;
        long ronde = t / RONDE_MS;
        float f = (t % RONDE_MS) / (float) RONDE_MS;
        float zacht = (float) ((1 - Math.cos(Math.PI * f)) / 2);   // ease in and out, like CSS ease-in-out
        float minuut = 360f * zacht;
        float uur = UUR_START + 30f * (ronde + f);                  // steady: one hour per turn

        // 112dp logo in the middle; all sizes in the 200-unit box of the vector drawable
        float s = 112f * getResources().getDisplayMetrics().density / 200f;
        c.save();
        c.translate(getWidth() / 2f, getHeight() / 2f);
        c.scale(s, s);
        lijn.setStrokeWidth(14);
        c.drawCircle(0, 0, 80, lijn);
        wijzer(c, minuut, 46);
        wijzer(c, uur, 40.25f);
        c.drawCircle(0, 0, 11, vlak);
        c.restore();
        if (getVisibility() == VISIBLE && getAlpha() > 0) postInvalidateOnAnimation();
    }

    private void wijzer(Canvas c, float graden, float lengte) {
        double r = Math.toRadians(graden);
        c.drawLine(0, 0, (float) (Math.sin(r) * lengte), (float) (-Math.cos(r) * lengte), lijn);
    }
}
