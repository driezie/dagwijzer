package nl.dagwijzer.kiosk;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Locale;

/**
 * Checks that a page update (www.zip) was signed with Jelte's own key (kiosk/updatesleutel.mjs).
 * The hub only passes the signature along, so whoever takes over the hub cannot put their own page on a screen.
 * ECDSA P-256 + SHA-256: available in Android 6.0.1 (API 23) without extra libraries. No android.* in here,
 * so kiosk/test/handtekening.mjs can run it on a plain JVM.
 */
final class Handtekening {
    private Handtekening() {}

    /** Must stay exactly the same as message() in updatesleutel.mjs. */
    static byte[] bericht(String versie, String sha256) {
        return ("nuenzo-www-1\n" + versie + "\n" + sha256.toLowerCase(Locale.ROOT)).getBytes(StandardCharsets.UTF_8);
    }

    /**
     * Why this update may not be installed, or null when it may.
     * @param sleutelHex   public key (X.509 SubjectPublicKeyInfo, hex) from config.json
     * @param versie       version from the hub's update info
     * @param sha256       SHA-256 of www.zip from the hub's update info (the download is checked against it after this)
     * @param teken        signature (DER, hex) from the hub's update info; empty when the bundle is unsigned
     * @param huidig       version of the page that runs now
     */
    static String weigering(String sleutelHex, String versie, String sha256, String teken, String huidig) {
        if (teken == null || teken.isEmpty()) return "niet ondertekend";
        if (sha256 == null || !sha256.matches("[0-9a-fA-F]{64}")) return "controlesom ontbreekt";
        if (ouderDan(versie, huidig)) return "ouder dan de huidige pagina (" + huidig + ")";
        try {
            PublicKey sleutel = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(hex(sleutelHex)));
            Signature s = Signature.getInstance("SHA256withECDSA");
            s.initVerify(sleutel);
            s.update(bericht(versie, sha256));
            return s.verify(hex(teken)) ? null : "handtekening klopt niet";
        } catch (Exception e) {
            return "handtekening klopt niet (" + e.getClass().getSimpleName() + ")";
        }
    }

    /**
     * True when "versie" was built on an earlier day than "huidig" (both look like 20261218-1a2b3c4d), so a hub cannot
     * roll a screen back to an old signed page. Same day or an unknown format: not older.
     */
    static boolean ouderDan(String versie, String huidig) {
        if (versie == null || huidig == null || !versie.matches("\\d{8}-.*") || !huidig.matches("\\d{8}-.*")) return false;
        return versie.substring(0, 8).compareTo(huidig.substring(0, 8)) < 0;
    }

    static byte[] hex(String s) {
        if (s == null || s.length() % 2 != 0) throw new IllegalArgumentException("hex");
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) {
            int hi = Character.digit(s.charAt(2 * i), 16), lo = Character.digit(s.charAt(2 * i + 1), 16);
            if (hi < 0 || lo < 0) throw new IllegalArgumentException("hex");
            b[i] = (byte) ((hi << 4) | lo);
        }
        return b;
    }
}
