// The tracker page on the Vite dev server lists, records and deletes clips
// through the tracker; before, those paths fell through to the server's 404.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer as createHttp, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { createServer as createVite, type ViteDevServer } from "vite";

// Each stand-in answers with its own name, so a reply says where vite sent it.
function standIn(name: string): Promise<Server> {
  return new Promise((done) => {
    const s = createHttp((req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ upstream: name, method: req.method, url: req.url }));
    });
    s.listen(0, "127.0.0.1", () => done(s));
  });
}
const urlOf = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;

let tracker: Server;
let server: Server;
let vite: ViteDevServer;
let base: string;

beforeAll(async () => {
  [tracker, server] = await Promise.all([standIn("tracker"), standIn("server")]);
  process.env.TRACKER_URL = urlOf(tracker);
  process.env.SERVER_URL = urlOf(server);
  vite = await createVite({
    configFile: resolve(__dirname, "../vite.config.ts"),
    root: resolve(__dirname, ".."),
    logLevel: "silent",
    server: { port: 0, hmr: false, watch: null },
  });
  await vite.listen();
  base = urlOf(vite.httpServer as Server);
});

afterAll(async () => {
  await vite?.close();
  tracker?.close();
  server?.close();
  delete process.env.TRACKER_URL;
  delete process.env.SERVER_URL;
});

async function upstreamOf(method: string, path: string): Promise<string> {
  const r = await fetch(base + path, { method });
  expect(r.status).toBe(200);
  const body = (await r.json()) as { upstream: string; method: string; url: string };
  expect(body.method).toBe(method);
  expect(body.url).toBe(path);
  return body.upstream;
}

describe("dev server proxy", () => {
  // The paths web/src/tracker/components/RecordPanel.tsx requests.
  it.each([
    ["GET", "/api/recordings"],
    ["POST", "/api/record/video"],
    ["DELETE", "/api/recordings/clip-2026-12-16T06-21-03-708.mp4"],
    ["GET", "/recordings/clip-2026-12-16T06-21-03-708.mp4"],
  ])("sends %s %s to the tracker", async (method, path) => {
    expect(await upstreamOf(method, path)).toBe("tracker");
  });

  it("still sends other /api paths to the server", async () => {
    expect(await upstreamOf("GET", "/api/config")).toBe("server");
  });
});
