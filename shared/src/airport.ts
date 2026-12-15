// Airport runway geometry, drawn on the ceiling at true geographic position
// so departures and arrivals visibly line up with the runways. O.R. Tambo
// (FAOR) ships as the default; any other airport can be imported from the control panel by
// ICAO/IATA code (the server resolves it from the OurAirports dataset).

import { llToMeters } from "./geo.js";

export interface Runway {
  leIdent: string;
  heIdent: string;
  le: [number, number]; // [lat, lon]
  he: [number, number];
  widthFt: number;
}

export interface Airport {
  icao: string;
  /** Short label drawn at the runway centroid (IATA code when known). */
  name: string;
  /** Official name, shown in the control panel. */
  fullName?: string;
  lat: number;
  lon: number;
  /** Field elevation above mean sea level, ft. Absent on airports saved before
   *  it was recorded, which then count as sea level. */
  elevationFt?: number;
  runways: Runway[];
}

/**
 * Height of an aircraft above the home airport, ft. ADS-B altitudes are not
 * heights above ground, so at a high field (FAOR is at 5558 ft) anything
 * reasoning about "low" or "up" needs the elevation taken off. GNSS altitude is
 * preferred: barometric is referenced to 1013 hPa, not the local pressure.
 */
export function heightAboveAirportFt(
  ac: { altGeom?: number | null; altBaro?: number | null },
  airport?: Pick<Airport, "elevationFt">,
): number | null {
  const alt = ac.altGeom ?? ac.altBaro;
  return alt == null ? null : Math.max(0, alt - (airport?.elevationFt ?? 0));
}

/** Half-width of a square diagram around the airport's reference point that
 *  holds every runway end with room for the taxiways beside it, m. */
export function groundExtentM(airport: Airport): number {
  const ends = airport.runways.flatMap((r) => [r.le, r.he]);
  const reach = ends.map(([lat, lon]) => {
    const m = llToMeters(lat, lon, airport.lat, airport.lon);
    return Math.max(Math.abs(m.east), Math.abs(m.north));
  });
  return Math.max(1000, ...reach) * 1.15;
}

/** Coordinates from OurAirports (FAOR). */
export const FAOR_AIRPORT: Airport = {
  icao: "FAOR",
  name: "JNB",
  fullName: "O.R. Tambo International Airport",
  lat: -26.140081,
  lon: 28.246801,
  elevationFt: 5558,
  runways: [
    { leIdent: "03L", heIdent: "21R", le: [-26.146299, 28.234301], he: [-26.108, 28.2463], widthFt: 200 },
    { leIdent: "03R", heIdent: "21L", le: [-26.1647, 28.248199], he: [-26.135201, 28.257299], widthFt: 197 },
  ],
};

/** Coordinates from OurAirports (KSFO). */
export const SFO_AIRPORT: Airport = {
  icao: "KSFO",
  name: "SFO",
  fullName: "San Francisco International Airport",
  lat: 37.6213,
  lon: -122.379,
  elevationFt: 13,
  runways: [
    { leIdent: "10L", heIdent: "28R", le: [37.628742, -122.39341], he: [37.613538, -122.35716], widthFt: 200 },
    { leIdent: "10R", heIdent: "28L", le: [37.626298, -122.393124], he: [37.61172, -122.358367], widthFt: 200 },
    { leIdent: "1L", heIdent: "19R", le: [37.607898, -122.38295], he: [37.626476, -122.37063], widthFt: 200 },
    { leIdent: "1R", heIdent: "19L", le: [37.606333, -122.381061], he: [37.627346, -122.367124], widthFt: 200 },
  ],
};
