// SKOJ-9: the server works from the configured home airport, FAOR by default.
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG, FAOR_AIRPORT } from "@shared/index.js";
import { lookupAirport } from "../src/airports.js";
import { AggregatorGate } from "../src/datasource.js";
import { checkRoute } from "../src/enrich/route-check.js";
import { GroundPoller } from "../src/ground.js";
import sample from "../../shared/test/fixtures/adsbfi-faor-2026-12-14.json";

afterEach(() => vi.unstubAllGlobals());

describe("runway import", () => {
  it("reads the elevation, and matches the built-in FAOR", async () => {
    const dir = await mkdtemp(join(tmpdir(), "faor-"));
    try {
      // A fresh copy counts as a current download, so nothing is fetched.
      await cp(join(__dirname, "fixtures/ourairports"), join(dir, "ourairports"), { recursive: true });
      const a = await lookupAirport("JNB", dir);
      expect(a).toMatchObject({ icao: "FAOR", name: "JNB", elevationFt: 5558 });
      expect(a.runways.map((r) => [r.leIdent, r.widthFt])).toEqual(
        FAOR_AIRPORT.runways.map((r) => [r.leIdent, r.widthFt]),
      );
      a.runways.forEach((r, i) => {
        const built = FAOR_AIRPORT.runways[i];
        [...r.le, ...r.he].forEach((v, n) => expect(v).toBeCloseTo([...built.le, ...built.he][n], 5));
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("server route check at a high field", () => {
  const k = sample.ac.find((a) => a.flight?.trim() === "KLM591")!;
  const plane = {
    lat: k.lat, lon: k.lon, altBaro: k.alt_baro as number, altGeom: k.alt_geom,
    track: k.track, baroRate: k.baro_rate, gs: k.gs,
  };
  const ams = { code: "AMS", lat: 52.308601, lon: 4.76389 };
  const jnb = { code: "JNB", lat: FAOR_AIRPORT.lat, lon: FAOR_AIRPORT.lon };
  const route = (o: typeof ams, d: typeof ams) => ({
    origin: o.code, destination: d.code, originLat: o.lat, originLon: o.lon, destLat: d.lat, destLon: d.lon,
  });

  // 26.6 nm out and 17,475 ft GNSS: only above the field is it under 15,000 ft.
  it("judges a descent near FAOR as arriving there", () => {
    expect(checkRoute(plane, route(jnb, ams), FAOR_AIRPORT)).toMatchObject({ ok: false, reason: "arriving" });
    expect(checkRoute(plane, route(ams, jnb), FAOR_AIRPORT)).toEqual({ ok: true });
  });
});

describe("ground poller", () => {
  it("asks the aggregator about the configured airport", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(sample));
    });
    await new Promise<void>((done) => {
      const poller = new GroundPoller(
        () => {
          poller.stop();
          done();
        },
        () => DEFAULT_CONFIG.apiUrl,
        () => FAOR_AIRPORT,
        new AggregatorGate(),
      );
      poller.start();
    });
    expect(urls[0]).toContain("/lat/-26.140081/lon/28.246801/");
  });
});
