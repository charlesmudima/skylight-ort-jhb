// Skylight has no password, so by default only
// this computer reaches it, and a web page from elsewhere cannot write to it.
// These start the real server and tracker and talk to them over the network.

import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { createServer, connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { DEFAULT_CONFIG, type Config } from "@shared/index.js";

const ROOT = resolve(__dirname, "../..");
const FOREIGN = "http://evil.example";
const JSON_BODY = { "content-type": "application/json" };
/** A page on another device: allowlisted by address, cross-site to this one. */
const LAN_PAGE = { origin: "http://192.168.1.20", "sec-fetch-site": "cross-site" };
/** Pages served by other devices, as Edge 159 sends them on a WebSocket
 *  upgrade: Origin only, no Sec-Fetch-Site to mark them cross-site. */
const UNMARKED_LAN_PAGES = ["http://192.168.1.20", "http://10.0.0.7:8080", "http://printer.local"];
/** This computer's address as another device on the network would dial it. */
const LAN_IP = Object.values(networkInterfaces())
  .flat()
  .find((a) => a && a.family === "IPv4" && !a.internal)?.address;

const children: ChildProcess[] = [];
let dataDir: string;
let server: number;
let tracker: number;
/** Started with HOST / TRACKER_HOST=0.0.0.0, the Wi-Fi opt-in. */
let openServer: number;
let openTracker: number;

function freePort(): Promise<number> {
  return new Promise((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });
}

/** Run a workspace's entry point as `pnpm start` does, with the shipped network
 *  defaults: nothing from the caller's environment may widen them. */
async function start(pkg: string, env: Record<string, string>, health: string): Promise<void> {
  const inherited = { ...process.env };
  for (const k of ["HOST", "TRACKER_HOST", "ALLOWED_HOSTS", "ALLOW_PRIVATE_LAN", "TRACKER_REPLAY"]) {
    delete inherited[k];
  }
  const child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: join(ROOT, pkg),
    env: { ...inherited, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  children.push(child);
  const deadline = Date.now() + 30_000;
  for (;;) {
    const res = await fetch(health).catch(() => null);
    if (res?.ok) return;
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`${pkg} did not start`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

/** fetch() refuses to set Host, so requests go through node:http. */
function send(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: string,
): Promise<Reply> {
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
      let text = "";
      res.on("data", (c) => (text += c));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: text }));
    });
    req.on("error", fail);
    req.end(body);
  });
}

async function savedConfig(): Promise<Config> {
  return JSON.parse((await send(server, "GET", "/api/config")).body) as Config;
}

/** Resolves "open", or the refusal the upgrade got. */
function upgrade(port: number, path: string, headers: Record<string, string>): Promise<WebSocket | number> {
  return new Promise((done, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    ws.on("open", () => done(ws));
    ws.on("unexpected-response", (_req, res) => done(res.statusCode ?? 0));
    ws.on("error", fail);
  });
}

function reachable(host: string, port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port, timeout: 2000 });
    const end = (ok: boolean) => {
      socket.destroy();
      done(ok);
    };
    socket.on("connect", () => end(true));
    socket.on("error", () => end(false));
    socket.on("timeout", () => end(false));
  });
}

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "skylight-lockdown-"));
  server = await freePort();
  tracker = await freePort();
  // No outside traffic: the feed, the ping and the pass archive point nowhere.
  await start(
    "server",
    {
      PORT: String(server),
      SKYLIGHT_DATA_DIR: dataDir,
      SKYLIGHT_TELEMETRY: "0",
      API_URL: "http://127.0.0.1:9/{lat}/{lon}/{r}",
    },
    `http://127.0.0.1:${server}/api/health`,
  );
  await start(
    "tracker",
    {
      TRACKER_PORT: String(tracker),
      SERVER_WS: `ws://127.0.0.1:${server}/ws`,
      PASS_ARCHIVE_URL: "http://127.0.0.1:9",
    },
    `http://127.0.0.1:${tracker}/api/tracker/health`,
  );
  openServer = await freePort();
  openTracker = await freePort();
  await start(
    "server",
    {
      HOST: "0.0.0.0",
      PORT: String(openServer),
      SKYLIGHT_DATA_DIR: join(dataDir, "open"),
      SKYLIGHT_TELEMETRY: "0",
      API_URL: "http://127.0.0.1:9/{lat}/{lon}/{r}",
    },
    `http://127.0.0.1:${openServer}/api/health`,
  );
  await start(
    "tracker",
    {
      TRACKER_HOST: "0.0.0.0",
      TRACKER_PORT: String(openTracker),
      SERVER_WS: `ws://127.0.0.1:${openServer}/ws`,
      PASS_ARCHIVE_URL: "http://127.0.0.1:9",
    },
    `http://127.0.0.1:${openTracker}/api/tracker/health`,
  );
}, 120_000);

afterAll(async () => {
  for (const child of children) {
    const gone = new Promise((r) => child.once("exit", r));
    if (child.exitCode === null && child.kill()) await gone;
  }
  await rm(dataDir, { recursive: true, force: true });
});

describe("listening address", () => {
  it.skipIf(!LAN_IP)("answers on loopback but not on the network address", async () => {
    for (const port of [server, tracker]) {
      expect(await reachable("127.0.0.1", port)).toBe(true);
      expect(await reachable(LAN_IP!, port)).toBe(false);
    }
  });
});

describe("server writes", () => {
  const post = (path: string, headers: Record<string, string>, body = "{}") =>
    send(server, "POST", path, headers, body);

  it("refuses POSTs from another site and leaves the settings alone", async () => {
    expect((await post("/api/config", JSON_BODY, '{"locationName":"Mine"}')).status).toBe(200);
    for (const path of ["/api/config", "/api/config/reset", "/api/source"]) {
      for (const origin of UNMARKED_LAN_PAGES) {
        expect((await post(path, { ...JSON_BODY, origin })).status, `${path} ${origin}`).toBe(403);
      }
      expect((await post(path, { ...JSON_BODY, origin: FOREIGN })).status, path).toBe(403);
      expect((await post(path, { ...JSON_BODY, origin: "null" })).status, path).toBe(403);
      expect((await post(path, { ...JSON_BODY, "sec-fetch-site": "cross-site" })).status, path).toBe(403);
    }
    expect((await savedConfig()).locationName).toBe("Mine");
  });

  it("refuses bodies a form could send", async () => {
    expect((await post("/api/config", JSON_BODY, '{"locationName":"Kept"}')).status).toBe(200);
    for (const type of ["application/x-www-form-urlencoded", "text/plain", "multipart/form-data"]) {
      for (const path of ["/api/config", "/api/config/reset", "/api/source"]) {
        expect((await post(path, { "content-type": type })).status, `${path} ${type}`).toBe(415);
      }
    }
    expect((await savedConfig()).locationName).toBe("Kept");
  });

  it("accepts JSON from a page on this computer", async () => {
    const res = await post(
      "/api/config",
      {
        "content-type": "application/json; charset=utf-8",
        origin: `http://localhost:${server}`,
        "sec-fetch-site": "same-origin",
      },
      '{"locationName":"Saved here"}',
    );
    expect(res.status).toBe(200);
    expect((await savedConfig()).locationName).toBe("Saved here");
  });
});

describe("server WebSocket", () => {
  it("refuses a socket from another site, which could change or reset settings", async () => {
    expect(await upgrade(server, "/ws", { origin: FOREIGN })).toBe(403);
    expect(await upgrade(server, "/ws", LAN_PAGE)).toBe(403);
  });

  it("refuses a LAN or .local page that the browser leaves unmarked", async () => {
    for (const origin of UNMARKED_LAN_PAGES) {
      expect(await upgrade(server, "/ws", { origin }), origin).toBe(403);
    }
  });

  it("saves a setting sent by the control panel", async () => {
    const ws = (await upgrade(server, "/ws", {
      origin: `http://localhost:${server}`,
      "sec-fetch-site": "same-origin",
    })) as WebSocket;
    expect(ws).toBeInstanceOf(WebSocket);
    ws.send(JSON.stringify({ type: "patchConfig", patch: { locationName: "From the panel" } }));
    await expect.poll(async () => (await savedConfig()).locationName).toBe("From the panel");
    ws.close();
  });
});

describe("tracker", () => {
  const page = "http://localhost:3000";

  it("refuses a foreign Host or Origin, and cross-site writes", async () => {
    const state = (headers: Record<string, string>) => send(tracker, "GET", "/api/tracker/config", headers);
    expect((await state({ host: "evil.example" })).status).toBe(403);
    const foreign = await state({ origin: FOREIGN });
    expect(foreign.status).toBe(403);
    expect(foreign.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await send(tracker, "OPTIONS", "/api/record/video", { origin: FOREIGN });
    expect(preflight.status).toBe(403);
    expect((await send(tracker, "DELETE", "/api/recordings/x", { origin: FOREIGN })).status).toBe(403);
    expect(
      (await send(tracker, "POST", "/api/record/video", { "sec-fetch-site": "cross-site" })).status,
    ).toBe(403);
  });

  it("still answers the control pages served from this computer", async () => {
    const res = await send(tracker, "GET", "/api/tracker/config", {
      host: `localhost:${tracker}`,
      origin: page,
      "sec-fetch-site": "same-site",
    });
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe(page);
  });

  it("refuses foreign WebSockets on both endpoints", async () => {
    for (const path of ["/tracker-ws", "/video-ws"]) {
      expect(await upgrade(tracker, path, { origin: FOREIGN }), path).toBe(403);
      expect(await upgrade(tracker, path, { host: "evil.example" }), path).toBe(403);
      expect(await upgrade(tracker, path, LAN_PAGE), path).toBe(403);
      for (const origin of UNMARKED_LAN_PAGES) {
        expect(await upgrade(tracker, path, { origin }), `${path} ${origin}`).toBe(403);
      }
    }
  });

  it("saves a setting sent by a page on this computer", async () => {
    const before = DEFAULT_CONFIG.tracker.home.azDeg;
    const azDeg = before + 7;
    const headers = { origin: page, "sec-fetch-site": "same-site" };
    const video = await upgrade(tracker, "/video-ws", headers);
    expect(video).toBeInstanceOf(WebSocket);
    (video as WebSocket).close();
    const ws = (await upgrade(tracker, "/tracker-ws", headers)) as WebSocket;
    expect(ws).toBeInstanceOf(WebSocket);
    ws.send(JSON.stringify({ type: "patchTracker", patch: { home: { azDeg } } }));
    // The tracker forwards the patch to the server, which owns the settings.
    await expect.poll(async () => (await savedConfig()).tracker.home.azDeg).toBe(azDeg);
    ws.close();
  });
});

describe("Wi-Fi opt-in (HOST / TRACKER_HOST=0.0.0.0)", () => {
  // A phone's control panel, served by this computer at its LAN address.
  const phone = { host: "192.168.1.20:3000", origin: "http://192.168.1.20:3000", "sec-fetch-site": "same-origin" };

  it("lets a phone on the network save settings over the server socket", async () => {
    const ws = await upgrade(openServer, "/ws", phone);
    expect(ws).toBeInstanceOf(WebSocket);
    (ws as WebSocket).send(JSON.stringify({ type: "patchConfig", patch: { locationName: "From the phone" } }));
    await expect
      .poll(async () => (JSON.parse((await send(openServer, "GET", "/api/config")).body) as Config).locationName)
      .toBe("From the phone");
    (ws as WebSocket).close();
  });

  it("lets a phone on the network open both tracker sockets", async () => {
    const headers = { ...phone, host: "192.168.1.20:3001", "sec-fetch-site": "same-site" };
    for (const path of ["/tracker-ws", "/video-ws"]) {
      const ws = await upgrade(openTracker, path, headers);
      expect(ws, path).toBeInstanceOf(WebSocket);
      (ws as WebSocket).close();
    }
  });

  it("still refuses pages marked cross-site and foreign origins", async () => {
    expect(await upgrade(openServer, "/ws", LAN_PAGE)).toBe(403);
    expect(await upgrade(openServer, "/ws", { origin: FOREIGN })).toBe(403);
    expect(await upgrade(openTracker, "/tracker-ws", LAN_PAGE)).toBe(403);
  });
});
