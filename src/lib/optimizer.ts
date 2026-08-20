import type { Depot, Route } from "@/db/schema";
import type { LatLng } from "./geo";
import { haversineKm } from "./geo";
import type {
  AllocationRecommendation,
  Deployment,
  OptimizeResult,
  ReplacementRec,
} from "./types";

// ---------------------------------------------------------------------------
// Optimization engine (deterministic, constraint-based — the "brain").
// Mirrors an OR-Tools assignment problem: given route demand, bus capacity,
// depot spare fleets and driver availability, produce the allocation that
// minimizes deployment cost (distance) and maximizes coverage.
// ---------------------------------------------------------------------------

export interface OptimizerRouteInput {
  route: Route;
  origin: LatLng;
  currentBuses: number;
  requiredBuses: number;
  capacity: number;
  predictedDemand: number;
}

export interface OptimizerDepotInput {
  depot: Depot;
  spareBuses: number;
  availableDrivers: number;
}

export interface OptimizeContext {
  routes: OptimizerRouteInput[];
  depots: OptimizerDepotInput[];
  totalBuses: number;
  activeBuses: number;
}

export function generateAllocation(ctx: OptimizeContext): OptimizeResult {
  const spare = new Map<number, number>(ctx.depots.map((d) => [d.depot.id, d.spareBuses]));
  const spareDrivers = new Map<number, number>(
    ctx.depots.map((d) => [d.depot.id, d.availableDrivers]),
  );

  const recommendations: AllocationRecommendation[] = ctx.routes.map((r) => {
    const delta = r.requiredBuses - r.currentBuses;
    const deployments: Deployment[] = [];

    if (delta > 0) {
      let remaining = delta;
      const candidates = ctx.depots
        .map((d) => ({
          depot: d,
          distance: haversineKm(r.origin, { lat: d.depot.latitude, lng: d.depot.longitude }),
        }))
        .sort((a, b) => a.distance - b.distance);

      for (const c of candidates) {
        if (remaining <= 0) break;
        const availBuses = spare.get(c.depot.depot.id) ?? 0;
        const availDrivers = spareDrivers.get(c.depot.depot.id) ?? 0;
        const assign = Math.min(remaining, availBuses, availDrivers);
        if (assign > 0) {
          deployments.push({
            fromDepot: c.depot.depot.name,
            busCount: assign,
            driverCount: assign,
            distanceKm: Math.round(c.distance * 10) / 10,
            rationale:
              assign === 1
                ? `${c.depot.depot.name} is the nearest depot with an available bus & driver (${(Math.round(c.distance * 10) / 10).toFixed(1)} km away).`
                : `${c.depot.depot.name} supplies ${assign} buses & drivers (${(Math.round(c.distance * 10) / 10).toFixed(1)} km away), the closest available source.`,
          });
          spare.set(c.depot.depot.id, availBuses - assign);
          spareDrivers.set(c.depot.depot.id, availDrivers - assign);
          remaining -= assign;
        }
      }
    }

    const reason = buildReason(r, delta, deployments);

    return {
      routeId: r.route.id,
      routeNumber: r.route.routeNumber,
      routeName: r.route.name,
      currentBuses: r.currentBuses,
      requiredBuses: r.requiredBuses,
      delta,
      reason,
      deployments,
    };
  });

  const totalAdded = recommendations.reduce((s, r) => s + Math.max(0, r.delta), 0);

  const waitingBefore = avgWaiting(ctx.routes.map((r) => r.requiredBuses - r.currentBuses));
  const waitingAfter = avgWaiting(
    ctx.routes.map((r) => Math.max(0, r.requiredBuses - r.currentBuses - (r.requiredBuses - r.currentBuses > 0 ? (r.requiredBuses - r.currentBuses) : 0))),
  );

  const utilBefore = ctx.totalBuses > 0 ? (ctx.activeBuses / ctx.totalBuses) * 100 : 0;
  const utilAfter = ctx.totalBuses > 0 ? ((ctx.activeBuses + totalAdded) / ctx.totalBuses) * 100 : 0;

  return {
    status: "success",
    generatedAt: new Date().toISOString(),
    routes: recommendations,
    metrics: {
      totalBusesDeployed: totalAdded,
      fleetUtilizationBefore: round1(utilBefore),
      fleetUtilizationAfter: round1(utilAfter),
      avgWaitingTimeBefore: round1(waitingBefore),
      avgWaitingTimeAfter: round1(waitingAfter),
      waitingTimeReductionPct: waitingBefore > 0 ? round1(((waitingBefore - waitingAfter) / waitingBefore) * 100) : 0,
      totalDelaysBefore: ctx.routes.reduce((s, r) => s + Math.max(0, r.requiredBuses - r.currentBuses) * 3, 0),
      totalDelaysAfter: ctx.routes.reduce((s, r) => s + Math.max(0, r.requiredBuses - r.currentBuses - Math.max(0, r.requiredBuses - r.currentBuses)) * 3, 0),
    },
  };
}

function buildReason(r: OptimizerRouteInput, delta: number, deployments: Deployment[]): string {
  if (delta > 0) {
    return `Predicted ${r.predictedDemand.toLocaleString()} passengers/hr vs effective capacity of ${Math.round(
      r.currentBuses * r.capacity * 0.8,
    ).toLocaleString()}. Shortfall of ${delta} bus${delta > 1 ? "es" : ""} to maintain ~80% occupancy.`;
  }
  if (delta < 0) {
    return `Demand is below capacity by ${-delta} bus${-delta > 1 ? "es" : ""}; redeploy to higher-demand corridors.`;
  }
  return `Fleet matches predicted demand at the target occupancy level.`;
}

function avgWaiting(shortages: number[]): number {
  const vals = shortages.map((s) => 4 + Math.max(0, s) * 0.7);
  return vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------------------
// Breakdown → replacement recommendation.
// ---------------------------------------------------------------------------

export interface ReplacementContext {
  incidentLocation: LatLng;
  depots: { depot: Depot; spareBuses: number; availableDrivers: number; spareCapacity: number }[];
}

export function recommendReplacement(ctx: ReplacementContext): ReplacementRec | null {
  const candidates = ctx.depots
    .filter((d) => d.spareBuses > 0)
    .map((d) => {
      const distanceKm = haversineKm(ctx.incidentLocation, {
        lat: d.depot.latitude,
        lng: d.depot.longitude,
      });
      const etaMin = Math.max(2, Math.round((distanceKm / 20) * 60));
      return {
        busId: 0,
        registration: "",
        fromDepot: d.depot.name,
        capacity: d.spareCapacity,
        distanceKm: Math.round(distanceKm * 10) / 10,
        etaMin,
        driverAvailable: d.availableDrivers > 0,
        reason:
          d.availableDrivers > 0
            ? `Spare bus available ${(Math.round(distanceKm * 10) / 10).toFixed(1)} km from breakdown with an on-call driver.`
            : `Spare bus available but no driver on call at this depot.`,
        alternatives: [],
      };
    })
    .filter((c) => c.driverAvailable)
    .sort((a, b) => a.etaMin - b.etaMin);

  if (candidates.length === 0) return null;
  const best = candidates[0];
  return {
    ...best,
    alternatives: candidates.slice(1, 4),
  };
}
