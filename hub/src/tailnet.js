// The admin page only via Tailscale (BEHEER_ALLEEN_TAILSCALE=aan, off by default; see TAILSCALE.md).
// When it is on, the session login (password or Google) and every use of the admin session cookie only work
// from an address in the tailnet. Phones (dwa_), screens and the publisher (UPDATE_TOKEN) are not affected:
// they keep working from anywhere.
//
// The address comes from clientIp(): the last X-Forwarded-For value, which Traefik (Coolify) appends itself.
// A client can not forge that last value as long as the hub is only reachable through Traefik.
import { config } from './config.js';
import { clientIp } from './http.js';

// Tailscale hands out 100.64.0.0/10 (IPv4) and fd7a:115c:a1e0::/48 (IPv6)
export function isTailnetAddress(ip) {
  let a = String(ip || '').trim().toLowerCase();
  if (a.startsWith('::ffff:')) a = a.slice(7);  // IPv4 written as IPv6 by Node
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (v4) {
    const [first, second, ...rest] = v4.slice(1).map(Number);
    if ([first, second, ...rest].some((n) => n > 255)) return false;
    return first === 100 && second >= 64 && second <= 127;
  }
  return a.startsWith('fd7a:115c:a1e0:');
}

export const viaTailnet = (req) => isTailnetAddress(clientIp(req));

// May this request sign in to, or use, the admin page?
export const adminReachable = (req) => !config.adminTailnetOnly || viaTailnet(req);
