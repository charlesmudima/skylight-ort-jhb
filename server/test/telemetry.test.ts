import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG, mergeConfig, type Config } from "@shared/index.js";
import { buildPing, ensureInstallId, startTelemetry, type TelemetryStore } from "../src/telemetry.js";

function fakeStore(initial: Partial<Config> = {}): TelemetryStore & { patches: Partial<Config>[] } {
  let cfg = mergeConfig(DEFAULT_CONFIG, initial);
  const patches: Partial<Config>[] = [];
  return {
    patches,
    get: () => cfg,
    patch(p) {
      patches.push(p);
      cfg = mergeConfig(cfg, p);
      return cfg;
    },
  };
}

// A tick asks git for the version and the Pi for its model. Both answer at once
// here, so a tick reaches its fetch before the faked clock moves on.
vi.mock("node:child_process", () => ({
  execFile: (_cmd: string, _args: string[], _opts: object, done: (err: null, out: string) => void) =>
    done(null, "78f7bd0\n"),
}));
vi.mock("node:fs/promises", () => ({ readFile: async () => "Raspberry Pi 5 Model B Rev 1.1\0" }));

const FIRST_PING_MS = 90_000;
const DAY_MS = 24 * 3600_000;

/** Start the ping against a stand-in service that offers a new feed address. */
function run(on: boolean) {
  const fetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({ apiUrl: "https://example.org/v9/{lat}/{lon}/{r}", notice: "moved" }),
  }));
  vi.stubGlobal("fetch", fetch);
  const store = fakeStore(on ? { telemetry: true } : {});
  const lines: string[] = [];
  const stop = startTelemetry({ store, source: "api", log: (l) => lines.push(l) });
  return { fetch, store, lines, stop };
}

describe("telemetry ping", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("contains only the agreed fields and never a location", () => {
    const ping = buildPing("11111111-2222-4333-8444-555555555555", "abc1234", "radio", "Raspberry Pi 5 Model B Rev 1.1");
    expect(Object.keys(ping).sort()).toEqual(["arch", "id", "model", "source", "version"]);
    expect(JSON.stringify(ping)).not.toMatch(/lat|lon|centre|center/i);
  });

  it("creates the install id once and persists it", () => {
    const store = fakeStore();
    const a = ensureInstallId(store);
    const b = ensureInstallId(store);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(b).toBe(a);
    expect(store.patches).toHaveLength(1);
  });

  it("sends nothing and makes no install id until the ping is switched on", async () => {
    const { fetch, store, stop } = run(false);
    await vi.advanceTimersByTimeAsync(DAY_MS);
    stop();
    expect(fetch).not.toHaveBeenCalled();
    expect(store.patches).toHaveLength(0);
  });

  it("leaves the feed address alone when a reply offers another one", async () => {
    const { fetch, store, lines, stop } = run(true);
    await vi.advanceTimersByTimeAsync(FIRST_PING_MS);
    stop();
    // The notice is logged after the reply was handled.
    expect(lines).toContain("notice: moved");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.get().apiUrl).toBe(DEFAULT_CONFIG.apiUrl);
  });
});
