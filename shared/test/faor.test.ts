// SKOJ-9: a fresh install starts on O.R. Tambo (FAOR), 5558 ft above sea level.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  FAOR_AIRPORT,
  groundExtentM,
  heightAboveAirportFt,
  llToMeters,
  mergeConfig,
  routePlausible,
  type Aircraft,
} from "@shared/index.js";
import sample from "./fixtures/adsbfi-faor-2026-12-14.json";

const reading = (flight: string) => sample.ac.find((a) => a.flight?.trim() === flight)!;

describe("fresh install", () => {
  it("starts on O.R. Tambo", () => {
    expect(DEFAULT_CONFIG.airport).toBe(FAOR_AIRPORT);
    expect([DEFAULT_CONFIG.centerLat, DEFAULT_CONFIG.centerLon]).toEqual([-26.140081, 28.246801]);
    expect(DEFAULT_CONFIG.locationName).toBe("O.R. Tambo International");
  });

  it("loads a saved \"sfo\" home mode as \"airport\"", () => {
    const saved = JSON.parse('{"tracker":{"home":{"mode":"sfo"}}}');
    expect(mergeConfig(DEFAULT_CONFIG, saved).tracker.home.mode).toBe("airport");
  });
});

describe("height above the home airport", () => {
  const sfr = reading("SFR205");

  it("takes the field elevation off the GNSS altitude", () => {
    expect(heightAboveAirportFt({ altGeom: sfr.alt_geom, altBaro: sfr.alt_baro as number }, FAOR_AIRPORT)).toBe(3417);
  });

  it("falls back to the barometric altitude", () => {
    expect(heightAboveAirportFt({ altBaro: sfr.alt_baro as number }, FAOR_AIRPORT)).toBe(2867);
  });

  it("is never below zero", () => {
    // OurAirports' elevation of the 21R threshold, lower than the field's.
    expect(heightAboveAirportFt({ altGeom: 5501 }, FAOR_AIRPORT)).toBe(0);
  });
});

describe("ground panel", () => {
  it("holds every FAOR runway end", () => {
    const extent = groundExtentM(FAOR_AIRPORT);
    for (const [lat, lon] of FAOR_AIRPORT.runways.flatMap((r) => [r.le, r.he])) {
      const m = llToMeters(lat, lon, FAOR_AIRPORT.lat, FAOR_AIRPORT.lon);
      expect(Math.max(Math.abs(m.east), Math.abs(m.north))).toBeLessThan(extent);
    }
  });
});

describe("display route check at a high field", () => {
  // KLM591 at 16,400 ft, descending south-east: about 11,900 ft above FAOR, so
  // it is judged as local traffic. The view is centred on Lanseria, 13 km off.
  const k = reading("KLM591");
  const ams = { lat: 52.308601, lon: 4.76389 };
  const jnb = { lat: FAOR_AIRPORT.lat, lon: FAOR_AIRPORT.lon };
  const cfg = { ...DEFAULT_CONFIG, centerLat: -25.9385, centerLon: 27.9261 };
  const klm = (from: typeof ams, to: typeof ams): Aircraft => ({
    hex: k.hex, lat: k.lat, lon: k.lon, altBaro: k.alt_baro as number, altGeom: k.alt_geom,
    track: k.track, baroRate: k.baro_rate, origin: "from", destination: "to",
    originLat: from.lat, originLon: from.lon, destLat: to.lat, destLon: to.lon,
  });

  it("drops the reverse leg of an arrival", () => {
    expect(routePlausible(klm(jnb, ams), cfg)).toBe(false);
  });

  it("keeps the arriving leg", () => {
    expect(routePlausible(klm(ams, jnb), cfg)).toBe(true);
  });
});
