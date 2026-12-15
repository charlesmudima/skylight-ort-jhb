// Host / Origin allowlist shared by the server and the tracker: the HTTP
// DNS-rebinding gate, the cross-site write gate and the WebSocket upgrades.
//
// Always allowed: localhost / 127.0.0.0/8 / [::1].
// Allowed only while Skylight listens beyond loopback (HOST=0.0.0.0, the
// phone-on-Wi-Fi opt-in), or when ALLOW_PRIVATE_LAN=1 says so:
//   - RFC1918 LAN IPs, IPv4 link-local
//   - IPv6 unique-local + link-local
//   - *.local                        (mDNS, e.g. skylight.local)
// On loopback no other device can be the page's server, so a LAN or .local
// Origin can only be some other device's page open in this computer's browser.
// Browsers do not all send Sec-Fetch-Site on WebSocket upgrades, so the
// address list is the only thing that refuses such a page there.
//
// Operators that expose Skylight on a public hostname can add it via the
// ALLOWED_HOSTS env var (comma-separated). Hostnames are matched
// case-insensitively; a leading "*." marks a single-level wildcard.

import type { IncomingHttpHeaders } from "node:http";

export interface HostMatcher {
  test(host: string | undefined): boolean;
  describe(): string;
}

const IPV4_SHAPE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const LOOPBACK_V6 = /^::1$/;
const ULA_V6 = /^f[cd][0-9a-f]{2}:/i;          // fc00::/7
const LINK_LOCAL_V6 = /^fe80:/i;
const MDNS = /\.local$/i;

function parseIPv4(host: string): [number, number, number, number] | null {
  const m = IPV4_SHAPE.exec(host);
  if (!m) return null;
  const parts: number[] = [];
  for (let i = 1; i <= 4; i++) {
    const n = Number(m[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    parts.push(n);
  }
  return parts as [number, number, number, number];
}

function isPrivateOrLoopbackV4(host: string): boolean {
  const ip = parseIPv4(host);
  if (!ip) return false;
  const [a, b] = ip;
  if (a === 127) return true;                       // loopback /8
  if (a === 10) return true;                        // RFC1918 /8
  if (a === 192 && b === 168) return true;          // RFC1918 /16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 /12
  if (a === 169 && b === 254) return true;          // link-local /16
  return false;
}

function isLoopbackV4(host: string): boolean {
  const ip = parseIPv4(host);
  return ip !== null && ip[0] === 127;
}

function stripPort(rawHost: string): string {
  if (rawHost.startsWith("[")) {
    const end = rawHost.indexOf("]");
    return end > 0 ? rawHost.slice(1, end) : rawHost;
  }
  const colon = rawHost.lastIndexOf(":");
  return colon > -1 && !rawHost.includes(":", colon + 1)
    ? rawHost.slice(0, colon)
    : rawHost;
}

function hostnameFromOrigin(origin: string): string | null {
  try {
    const u = new URL(origin);
    if (u.hostname.startsWith("[") && u.hostname.endsWith("]")) {
      return u.hostname.slice(1, -1).toLowerCase();
    }
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

function matchExtra(host: string, extras: string[]): boolean {
  for (const e of extras) {
    if (e === host) return true;
    if (e.startsWith("*.") && host.endsWith(e.slice(1)) && host !== e.slice(2)) {
      return true;
    }
  }
  return false;
}

/** True when a server bound to `listenHost` accepts connections from this
 *  computer only. Wildcards ("0.0.0.0", "::"), LAN addresses and names other
 *  than localhost all open it to the network. */
export function listensOnLoopbackOnly(listenHost: string): boolean {
  const h = listenHost.trim().replace(/^\[(.*)\]$/, "$1").toLowerCase();
  return h === "localhost" || isLoopbackV4(h) || LOOPBACK_V6.test(h);
}

/** `listenHost` is the address the caller's socket is bound to. */
export function buildHostMatcher(env: NodeJS.ProcessEnv, listenHost: string): HostMatcher {
  const extras = (env.ALLOWED_HOSTS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const allowPrivateLan =
    env.ALLOW_PRIVATE_LAN === undefined || env.ALLOW_PRIVATE_LAN === ""
      ? !listensOnLoopbackOnly(listenHost)
      : env.ALLOW_PRIVATE_LAN !== "0";

  function testHostname(host: string): boolean {
    const h = host.toLowerCase();
    if (h === "localhost") return true;
    if (isLoopbackV4(h)) return true;
    if (LOOPBACK_V6.test(h)) return true;
    if (allowPrivateLan) {
      if (MDNS.test(h)) return true;
      if (isPrivateOrLoopbackV4(h)) return true;
      if (ULA_V6.test(h)) return true;
      if (LINK_LOCAL_V6.test(h)) return true;
    }
    return matchExtra(h, extras);
  }

  return {
    test(rawHost: string | undefined): boolean {
      if (!rawHost) return false;
      const host = stripPort(rawHost).toLowerCase();
      if (!host) return false;
      return testHostname(host);
    },
    describe(): string {
      const parts = ["localhost / 127.0.0.0/8 / [::1]"];
      if (allowPrivateLan) {
        parts.push("*.local (mDNS)");
        parts.push("RFC1918 (10/8, 172.16/12, 192.168/16, 169.254/16)");
        parts.push("IPv6 ULA (fc00::/7) + link-local (fe80::/10)");
      }
      if (extras.length) parts.push(`extras: ${extras.join(", ")}`);
      return parts.join(" | ");
    },
  };
}

export function originHostname(origin: string | undefined): string | null {
  if (!origin) return null;
  return hostnameFromOrigin(origin);
}

/** A missing Origin is a script or curl, not a browser: cross-site attacks
 *  need a browser, and browsers send Origin on every write and WebSocket. */
export function isOriginAllowed(matcher: HostMatcher, origin: string | undefined): boolean {
  if (!origin) return true;
  const host = originHostname(origin);
  return host !== null && matcher.test(host);
}

/** Gate for requests that change state, WebSocket upgrades included since a
 *  socket carries writes. Sec-Fetch-Site catches a page on an allowlisted
 *  address (say another LAN device) reaching this one. Not every browser sends
 *  it on a WebSocket upgrade (Edge 159 does not), where only Origin is left:
 *  with the LAN opted in, such a page still gets a socket. */
export function isWriteAllowed(matcher: HostMatcher, headers: IncomingHttpHeaders): boolean {
  return headers["sec-fetch-site"] !== "cross-site" && isOriginAllowed(matcher, headers.origin);
}

export { stripPort };
