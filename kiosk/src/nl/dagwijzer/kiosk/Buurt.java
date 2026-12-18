package nl.dagwijzer.kiosk;

import android.util.Log;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Nearby on the home wifi. The hub finds screens by their public address; the app then checks on the wifi itself that
 * it really sees this screen (on iOS that is the "Lokaal netwerk" question). For that the frame answers one tiny
 * request on its own address: GET /nuenzo gives the id the hub gave the screen while it waits to be paired.
 * The page passes that id through the bridge; without one (the screen does not wait) every request gets a 404.
 */
final class Buurt {
    static final int POORT = 8467;
    private static volatile String id = "";
    private static boolean gestart;

    private Buurt() {}

    /** The id the hub gave this wait ("" when the screen stops waiting). */
    static void zetId(String nieuw) {
        id = nieuw == null ? "" : nieuw.replaceAll("[^A-Za-z0-9_-]", "");
    }

    /** This frame's address on the home network, like "192.168.1.20:8467"; "" without wifi or without the server. */
    static String adres() {
        if (!gestart) return "";
        try {
            String reserve = "";
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String s = a.getHostAddress() + ":" + POORT;
                    if (n.getName().startsWith("wlan")) return s;
                    if (reserve.isEmpty()) reserve = s;  // ethernet, or a name this device gives its wifi
                }
            }
            return reserve;
        } catch (Exception e) {
            return "";
        }
    }

    /** Starts the server once per process, on a background thread. */
    static synchronized void start() {
        if (gestart) return;
        gestart = true;
        Thread t = new Thread(Buurt::luister, "buurt");
        t.setDaemon(true);
        t.start();
    }

    private static void luister() {
        try (ServerSocket server = new ServerSocket(POORT)) {
            while (true) {
                try (Socket s = server.accept()) {
                    s.setSoTimeout(1500);
                    beantwoord(s);
                } catch (Exception e) {
                    // a phone that hung up or never sent anything: next one
                }
            }
        } catch (Exception e) {
            gestart = false;  // the port is taken: the app then counts on the public address alone
            Log.w("Dagwijzer", "Buurt-server niet gestart: " + e);
        }
    }

    private static void beantwoord(Socket s) throws Exception {
        // Read the request head (up to an empty line); only its first line matters
        InputStream in = s.getInputStream();
        StringBuilder kop = new StringBuilder();
        int c;
        while ((c = in.read()) != -1 && kop.length() < 4096) {
            kop.append((char) c);
            if (kop.length() >= 4 && kop.substring(kop.length() - 4).equals("\r\n\r\n")) break;
        }
        String regel = kop.toString().split("\r\n", 2)[0];
        String nu = id;
        boolean ok = (regel.startsWith("GET /nuenzo ") || regel.startsWith("GET /nuenzo?")) && !nu.isEmpty();
        String body = ok ? "{\"id\":\"" + nu + "\"}" : "{}";
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        String antwoord = (ok ? "HTTP/1.1 200 OK" : "HTTP/1.1 404 Not Found") + "\r\n"
                + "Content-Type: application/json\r\n"
                + "Content-Length: " + b.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "Access-Control-Allow-Origin: *\r\n"  // the web version of the app checks from a browser
                + "Connection: close\r\n\r\n";
        OutputStream out = s.getOutputStream();
        out.write(antwoord.getBytes(StandardCharsets.US_ASCII));
        out.write(b);
        out.flush();
    }
}
