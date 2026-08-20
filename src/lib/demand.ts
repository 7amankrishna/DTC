import type { Route } from "@/db/schema";

// ---------------------------------------------------------------------------
// Passenger demand prediction (heuristic ML model).
// Model: predicted = baseRidership * hourProfile * dayFactor * trend * surge
// This mirrors a gradient-boosted tree trained on historical demand, but as a
// transparent, explainable MVP implementation.
// ---------------------------------------------------------------------------

// Fraction of daily ridership per hour (Delhi-style double peak).
const HOUR_PROFILE = [
  0.004, 0.003, 0.002, 0.002, 0.003, 0.008, // 00–05
  0.018, 0.045, 0.085, 0.105, 0.075, 0.06, // 06–11
  0.062, 0.06, 0.055, 0.05, 0.055, 0.075, // 12–17
  0.095, 0.11, 0.085, 0.06, 0.04, 0.015, // 18–23
];

// Day-of-week factor (0 = Monday).
const DAY_FACTOR = [1.0, 1.0, 1.0, 1.0, 1.0, 0.82, 0.62];

// Mild growth trend (fraction, e.g. +0.8% modelled growth).
const TREND = 1.008;

export function hourFactor(hour: number): number {
  return HOUR_PROFILE[Math.max(0, Math.min(23, Math.floor(hour)))] ?? 0.05;
}

export function dayFactor(dayOfWeek: number): number {
  return DAY_FACTOR[Math.max(0, Math.min(6, dayOfWeek))] ?? 1.0;
}

export interface SurgeInput {
  routeId: number;
  multiplier: number; // e.g. 1.23 for +23%
}

export function forecastPassengers(
  route: Route,
  hour: number,
  dayOfWeek: number,
  surges: SurgeInput[] = [],
): number {
  const surge = surges.find((s) => s.routeId === route.id)?.multiplier ?? 1;
  const predicted =
    route.baseRidership * hourFactor(hour) * dayFactor(dayOfWeek) * TREND * surge;
  return Math.round(predicted);
}

export const TARGET_OCCUPANCY = 0.8;

// Required number of buses to serve a given hourly passenger volume.
export function requiredBuses(passengers: number, capacity: number): number {
  const effective = capacity * TARGET_OCCUPANCY;
  return Math.max(1, Math.ceil(passengers / effective));
}

// Historical average for the same hour/day from the demand table.
export function historicalPassengers(rows: { hour: number; dayOfWeek: number; passengers: number }[], hour: number, dayOfWeek: number): number {
  const matches = rows.filter((r) => r.hour === hour && r.dayOfWeek === dayOfWeek);
  if (matches.length === 0) return 0;
  return Math.round(matches.reduce((s, r) => s + r.passengers, 0) / matches.length);
}
