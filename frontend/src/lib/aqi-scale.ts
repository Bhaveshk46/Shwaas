import { AqiScale, India_NAQICategory } from "../types";

type BreakpointRow = readonly [number, number, number, number];

const INDIA_NAQI_PM25_BREAKPOINTS: readonly BreakpointRow[] = [
  [0.0, 30.0, 0, 50],
  [30.1, 60.0, 51, 100],
  [60.1, 90.0, 101, 200],
  [90.1, 120.0, 201, 300],
  [120.1, 250.0, 301, 400],
  [250.1, 500.0, 401, 500],
];

const INDIA_NAQI_PM10_BREAKPOINTS: readonly BreakpointRow[] = [
  [0.0, 50.0, 0, 50],
  [50.1, 100.0, 51, 100],
  [100.1, 250.0, 101, 200],
  [250.1, 350.0, 201, 300],
  [350.1, 430.0, 301, 400],
  [430.1, 600.0, 401, 500],
];

function linearSubindex(conc: number, table: readonly BreakpointRow[], capAbove: number): number {
  if (conc <= 0) return 0;
  const c = Math.round(conc * 10) / 10;
  for (const [cLow, cHigh, iLow, iHigh] of table) {
    if (cLow <= c && c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return Math.min(Math.round(500 + (c - capAbove)), 999);
}

/**
 * Computes official CPCB India National Air Quality Index (NAQI) from PM2.5 and PM10.
 * Used as a fallback when rendering snapshots created without server-computed india_naqi.
 */
export function computeIndiaNaqiFromParticulates(pm25: number, pm10: number): number {
  return Math.max(
    linearSubindex(pm25, INDIA_NAQI_PM25_BREAKPOINTS, 500),
    linearSubindex(pm10, INDIA_NAQI_PM10_BREAKPOINTS, 600)
  );
}

export function getIndiaNaqiCategory(naqi: number): India_NAQICategory {
  if (naqi <= 50) return "Good";
  if (naqi <= 100) return "Satisfactory";
  if (naqi <= 200) return "Moderately Polluted";
  if (naqi <= 300) return "Poor";
  if (naqi <= 400) return "Very Poor";
  return "Severe";
}

export function getScaleLabel(scale: AqiScale): string {
  return scale === "india" ? "India NAQI (CPCB)" : "US EPA AQI";
}

const US_METER_BANDS: readonly (readonly [number, number])[] = [
  [0, 50],
  [50, 100],
  [100, 150],
  [150, 200],
  [200, 300],
  [300, 500],
];

const INDIA_METER_BANDS: readonly (readonly [number, number])[] = [
  [0, 50],
  [50, 100],
  [100, 200],
  [200, 300],
  [300, 400],
  [400, 500],
];

/**
 * Maps an AQI/NAQI value onto the 6 equal-width color segments of the visual gauge
 * so the indicator dot always lands inside the color band matching its category.
 */
export function getMeterPercent(value: number, scale: AqiScale): number {
  const bands = scale === "india" ? INDIA_METER_BANDS : US_METER_BANDS;
  const segWidth = 100 / bands.length;
  const clamped = Math.max(0, value);
  for (let i = 0; i < bands.length; i++) {
    const [low, high] = bands[i];
    if (clamped <= high || i === bands.length - 1) {
      const ratio = Math.min(Math.max((clamped - low) / (high - low), 0), 1);
      const pct = i * segWidth + ratio * segWidth;
      return Math.min(Math.max(pct, 2), 98);
    }
  }
  return 98;
}
