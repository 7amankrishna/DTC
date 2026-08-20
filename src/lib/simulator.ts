import type { Bus, Incident } from "@/db/schema";
import { lerp, seededRandom, type LatLng } from "./geo";
import { hourFactor } from "./demand";

// ---------------------------------------------------------------------------
// Deterministic real-time bus simulator.
// Every bus progresses along its route's ordered stops as a function of wall
// clock time (plus a per-bus phase offset). Traffic incidents and time-of-day
// modulate speed, which stretches the effective route duration and produces
// realistic "delays" without requiring a background process or live GPS feed.
// ---------------------------------------------------------------------------

export type TrafficLevel = "LOW" | "MEDIUM" | "HIGH" | "SEVERE";

export const TRAFFIC_SPEED: Record<TrafficLevel, number> = {
  LOW: 30,
  MEDIUM: 22,
  HIGH: 14,
  SEVERE: 7,
};

const NOMINAL_SPEED = 30; // km/h

function speedMultiplier(level: TrafficLevel): number {
  return TRAFFIC_SPEED[level] / NOMINAL_SPEED;
}

const RANKS: Record<TrafficLevel, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, SEVERE: 3 };
const LEVELS: TrafficLevel[] = ["LOW", "MEDIUM", "HIGH", "SEVERE"];

export function trafficLevelForRoute(
  routeId: number,
  hour: number,
  trafficIncidents: Incident[],
): TrafficLevel {
  // Base congestion from time of day (moderate baseline; incidents escalate it).
  const base: TrafficLevel =
    (hour >= 7 && hour <= 10) || (hour >= 16 && hour <= 20) ? "MEDIUM" : "LOW";

  // Deterministic route-level variation so corridors aren't uniformly jammed.
  const rng = seededRandom(routeId * 131 + hour * 17 + 5);
  const roll = rng();
  let rank = RANKS[base];
  if (roll > 0.82) rank = Math.min(3, rank + 1);
  else if (roll < 0.28) rank = Math.max(0, rank - 1);

  const relevant = trafficIncidents.filter(
    (i) => i.type === "TRAFFIC" && i.status === "active" && i.routeId === routeId,
  );
  if (relevant.length > 0) {
    const worstRank = Math.max(
      ...relevant.map((i) => RANKS[i.severity.toUpperCase() as TrafficLevel] ?? 2),
    );
    rank = Math.max(rank, Math.min(3, worstRank));
  }

  return LEVELS[rank];
}

export interface RouteGeometry {
  points: LatLng[];
  offsetsSec: number[]; // cumulative seconds at each stop
  totalDurationSec: number;
}

export function computePosition(
  bus: Bus,
  geometry: RouteGeometry,
  trafficLevel: TrafficLevel,
  surgeMultiplier: number,
  nowMs: number,
): { lat: number; lng: number; speed: number; occupancy: number; delayMin: number; heading: number } {
  const mult = speedMultiplier(trafficLevel);
  const effectiveDuration = geometry.totalDurationSec / mult;
  const t =
    (((nowMs / 1000 + bus.startOffsetSec) % effectiveDuration) + effectiveDuration) %
    effectiveDuration;

  const offsets = geometry.offsetsSec;
  const points = geometry.points;
  let seg = 0;
  for (let i = 0; i < offsets.length - 1; i++) {
    if (t >= offsets[i] && t < offsets[i + 1]) {
      seg = i;
      break;
    }
  }
  const a = points[seg];
  const b = points[Math.min(seg + 1, points.length - 1)];
  const span = Math.max(1, offsets[seg + 1] - offsets[seg]);
  const frac = (t - offsets[seg]) / span;
  const pos = lerp(a, b, frac);

  const heading =
    (Math.atan2(b.lng - a.lng, b.lat - a.lat) * 180) / Math.PI;

  const speed = Math.max(2, NOMINAL_SPEED * mult * bus.speedFactor);
  const hour = new Date(nowMs).getHours();
  const baseOcc = Math.round(22 + 55 * hourFactor(hour) * surgeMultiplier);
  const occupancy = Math.max(5, Math.min(100, baseOcc));

  // Realistic, calibrated delay (minutes) instead of the raw slowdown ratio.
  const baseDelay =
    trafficLevel === "LOW" ? 0 : trafficLevel === "MEDIUM" ? 5 : trafficLevel === "HIGH" ? 12 : 18;
  const jitter = 0.85 + seededRandom(bus.id * 7919 + 11)() * 0.3;
  const progress = Math.min(1, t / Math.max(1, geometry.totalDurationSec));
  const delayMin = Math.round(baseDelay * (0.4 + 0.6 * progress) * jitter);

  return {
    lat: pos.lat,
    lng: pos.lng,
    speed: Math.round(speed),
    occupancy,
    delayMin,
    heading,
  };
}

export function buildGeometry(points: LatLng[], offsetsSec: number[]): RouteGeometry {
  return {
    points,
    offsetsSec,
    totalDurationSec: offsetsSec[offsetsSec.length - 1] ?? 3600,
  };
}
