package nl.dagwijzer.kiosk;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;

/**
 * The start screen while the screen loads: the nu en zo symbol of the start window (res/drawable/logo.xml),
 * but alive. The sun-yellow rays stand still. The minute hand sweeps round once every 2.4 s (easing in and out), the hour hand moves along,
 * so an hour passes on every turn. Frame 0 is exactly the still logo, so window → this view never jumps.
 * Same timing as the CSS animation in the pages (#opstart).
 */
class Laadklok extends View {
    static final long RONDE_MS = 2400;
    private static final float UUR_START = 120f;      // hour hand of the logo: from the centre to (209.98,197.3) in a 360 box
    private static final float BOX = 360f, MAAT_DP = 202f;
    // The seven rays (no ray at the bottom), as in logo.xml: from 118.2 to 162.9 units out from the centre
    private static final float[] STRALEN = {0, 45, 90, 135, 225, 270, 315};

    private final Paint lijn = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint straal = new Paint(Paint.ANTI_ALIAS_FLAG);
    private int achter;
    private long start = -1;

    Laadklok(Context ctx) {
        super(ctx);
        lijn.setStyle(Paint.Style.STROKE);
        lijn.setStrokeCap(Paint.Cap.ROUND);
        straal.setStyle(Paint.Style.STROKE);
        straal.setStrokeCap(Paint.Cap.ROUND);
        straal.setStrokeWidth(20);
        straal.setColor(ctx.getResources().getColor(R.color.straal, ctx.getTheme()));
        kleuren(Hoofd.opstartAchter(ctx), Hoofd.opstartLogo(ctx));
    }

    /** Colours of the chosen theme (the page passes them on through Kiosk.opstartKleur). */
    void kleuren(int achter, int logo) {
        this.achter = achter;
        lijn.setColor(logo);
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

        // 202dp logo in the middle; all sizes in the 360-unit box of the vector drawable
        float s = MAAT_DP * getResources().getDisplayMetrics().density / BOX;
        c.save();
        c.translate(getWidth() / 2f, getHeight() / 2f);
        c.scale(s, s);
        for (float g : STRALEN) {
            double r = Math.toRadians(g);
            float x = (float) Math.sin(r), y = (float) -Math.cos(r);
            c.drawLine(x * 118.2f, y * 118.2f, x * 162.88f, y * 162.88f, straal);
        }
        lijn.setStrokeWidth(13);
        c.drawCircle(0, 0, 80, lijn);
        lijn.setStrokeWidth(10.8f);
        wijzer(c, minuut, 44.68f);
        wijzer(c, uur, 34.6f);
        c.restore();
        if (getVisibility() == VISIBLE && getAlpha() > 0) postInvalidateOnAnimation();
    }

    private void wijzer(Canvas c, float graden, float lengte) {
        double r = Math.toRadians(graden);
        c.drawLine(0, 0, (float) (Math.sin(r) * lengte), (float) (-Math.cos(r) * lengte), lijn);
    }
}
