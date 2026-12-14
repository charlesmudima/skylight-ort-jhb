// SKOJ-9: the click card says how high an aircraft is above the home airport,
// in the units chosen.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, type Aircraft } from "@shared/index.js";
import { heightUp } from "../src/display/PlaneCard.js";
import sample from "../../shared/test/fixtures/adsbfi-faor-2026-12-14.json";

const sfr = sample.ac.find((a) => a.flight?.trim() === "SFR205")!;
const ac: Aircraft = { hex: sfr.hex, altBaro: sfr.alt_baro as number, altGeom: sfr.alt_geom };
// The thousands separator follows the machine's locale.
const digits = (s: string | null) => s!.replace(/(\d)\D(?=\d{3})/g, "$1");

describe("click card height", () => {
  it("reads in feet above the field", () => {
    expect(digits(heightUp(ac, DEFAULT_CONFIG))).toBe("about 3415 ft");
  });

  it("follows the altitude unit", () => {
    expect(digits(heightUp(ac, { ...DEFAULT_CONFIG, altitudeUnit: "m" }))).toBe("about 1040 m");
  });
});
