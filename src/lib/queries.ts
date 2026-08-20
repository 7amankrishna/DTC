import { db } from "@/db";
import {
  buses,
  depots,
  drivers,
  incidents,
  routeStops,
  routes,
  stops,
  type Bus,
  type Depot,
  type Incident,
  type Route,
} from "@/db/schema";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { buildGeometry, computePosition, trafficLevelForRoute, type RouteGeometry } from "./simulator";
import {
  forecastPassengers,
  requiredBuses,
  type SurgeInput,
} from "./demand";
import { generateAllocation, recommendReplacement } from "./optimizer";
import type {
  LiveBus,
  Overview,
  ReplacementRec,
  RouteSummary,
} from "./types";
import { haversineKm } from "./geo";

export function dayOfWeekIndex(d: Date): number {
  return (d.getDay() + 6) % 7; // 0 = Monday
}

export function severitySurgeMultiplier(severity: string): number {
  switch (severity.toLowerCase()) {
    case "severe":
      return 1.6;
    case "high":
      return 1.4;
    case "medium":
      return 1.23;
    case "low":
      return 1.1;
    default:
      return 1.1;
  }
}

// ---------------------------------------------------------------------------
// Loaders
// ---------------------------------------------------------------------------

export async function loadActiveIncidents(): Promise<Incident[]> {
  return db
    .select()
    .from(incidents)
    .where(eq(incidents.status, "active"))
    .orderBy(desc(incidents.createdAt));
}

export async function loadAllIncidents(): Promise<Incident[]> {
  return db.select().from(incidents).orderBy(desc(incidents.createdAt));
}

export async function loadRoutes(): Promise<Route[]> {
  return db.select().from(routes).orderBy(asc(routes.routeNumber));
}

export async function loadDepots(): Promise<Depot[]> {
  return db.select().from(depots);
}

export async function loadGeometries(): Promise<Map<number, RouteGeometry>> {
  const rsRows = await db.select().from(routeStops).orderBy(asc(routeStops.routeId), asc(routeStops.sequence));
  const stopIds = rsRows.map((r) => r.stopId);
  const stopRows = stopIds.length ? await db.select().from(stops).where(inArray(stops.id, stopIds)) : [];
  const stopById = new Map(stopRows.map((s) => [s.id, s]));

  const byRoute = new Map<number, { point: { lat: number; lng: number }; offsetSec: number }[]>();
  for (const r of rsRows) {
    const s = stopById.get(r.stopId);
    if (!s) continue;
    const list = byRoute.get(r.routeId) ?? [];
    list.push({ point: { lat: s.latitude, lng: s.longitude }, offsetSec: r.offsetMin * 60 });
    byRoute.set(r.routeId, list);
  }

  const out = new Map<number, RouteGeometry>();
  for (const [routeId, list] of byRoute.entries()) {
    list.sort((a, b) => a.offsetSec - b.offsetSec);
    out.set(
      routeId,
      buildGeometry(
        list.map((x) => x.point),
        list.map((x) => x.offsetSec),
      ),
    );
  }
  return out;
}

export function trafficIncidents(all: Incident[]): Incident[] {
  return all.filter((i) => i.type === "TRAFFIC" && i.status === "active");
}

export function surgeInputs(all: Incident[]): SurgeInput[] {
  return all
    .filter((i) => i.type === "SURGE" && i.status === "active" && i.routeId != null)
    .map((i) => ({ routeId: i.routeId!, multiplier: severitySurgeMultiplier(i.severity) }));
}

// ---------------------------------------------------------------------------
// Live fleet
// ---------------------------------------------------------------------------

export async function computeLiveBuses(nowMs: number = Date.now()): Promise<LiveBus[]> {
  const [busRows, routeRows, geometries, activeIncidents] = await Promise.all([
    db.select().from(buses),
    db.select().from(routes),
    loadGeometries(),
    loadActiveIncidents(),
  ]);
  const routeById = new Map(routeRows.map((r) => [r.id, r]));
  const traffic = trafficIncidents(activeIncidents);
  const surges = surgeInputs(activeIncidents);

  const hour = new Date(nowMs).getHours();
  const live: LiveBus[] = [];

  for (const bus of busRows) {
    const route = bus.assignedRouteId != null ? routeById.get(bus.assignedRouteId) : undefined;
    if (!route) continue;
    const geom = geometries.get(route.id);
    if (!geom) continue;

    const broken = bus.status === "broken";
    const surge = surges.find((s) => s.routeId === route.id)?.multiplier ?? 1;
    const level = broken ? "LOW" : trafficLevelForRoute(route.id, hour, traffic);

    if (broken) {
      live.push({
        bus,
        routeNumber: route.routeNumber,
        routeName: route.name,
        lat: bus.currentLat,
        lng: bus.currentLng,
        speed: 0,
        occupancy: bus.occupancy,
        heading: 0,
        status: "broken",
        delayMin: 0,
      });
      continue;
    }

    const pos = computePosition(bus, geom, level, surge, nowMs);
    live.push({
      bus,
      routeNumber: route.routeNumber,
      routeName: route.name,
      lat: pos.lat,
      lng: pos.lng,
      speed: pos.speed,
      occupancy: pos.occupancy,
      heading: pos.heading,
      status: "active",
      delayMin: pos.delayMin,
    });
  }

  return live;
}

// ---------------------------------------------------------------------------
// Route summaries & demand
// ---------------------------------------------------------------------------

export async function computeRouteSummaries(now: Date = new Date()): Promise<RouteSummary[]> {
  const [routeRows, busRows, activeIncidents] = await Promise.all([
    loadRoutes(),
    db.select().from(buses),
    loadActiveIncidents(),
  ]);
  const traffic = trafficIncidents(activeIncidents);
  const surges = surgeInputs(activeIncidents);
  const hour = now.getHours();
  const day = dayOfWeekIndex(now);

  const activeByRoute = new Map<number, number>();
  for (const b of busRows) {
    if (b.status === "active" && b.assignedRouteId != null) {
      activeByRoute.set(b.assignedRouteId, (activeByRoute.get(b.assignedRouteId) ?? 0) + 1);
    }
  }

  return routeRows.map((route) => {
    const predicted = forecastPassengers(route, hour, day, surges);
    const capacity = 52;
    const req = requiredBuses(predicted, capacity);
    const active = activeByRoute.get(route.id) ?? 0;
    const level = trafficLevelForRoute(route.id, hour, traffic);
    const delayMin = level === "LOW" ? 0 : level === "MEDIUM" ? 4 : level === "HIGH" ? 10 : 16;

    return {
      id: route.id,
      routeNumber: route.routeNumber,
      name: route.name,
      origin: route.origin,
      destination: route.destination,
      distanceKm: route.distanceKm,
      avgDurationMin: route.avgDurationMin,
      activeBuses: active,
      predictedDemand: predicted,
      requiredBuses: req,
      shortage: Math.max(0, req - active),
      delayMin,
      traffic: level,
    };
  });
}

// ---------------------------------------------------------------------------
// Overview (dashboard KPIs + recommendations)
// ---------------------------------------------------------------------------

export async function computeOverview(now: Date = new Date()): Promise<Overview> {
  const [busRows, routeRows, depotRows, driverRows, activeIncidents, summaries, live] = await Promise.all([
    db.select().from(buses),
    loadRoutes(),
    loadDepots(),
    db.select().from(drivers),
    loadActiveIncidents(),
    computeRouteSummaries(now),
    computeLiveBuses(now.getTime()),
  ]);

  const activeBuses = busRows.filter((b) => b.status === "active").length;
  const brokenBuses = busRows.filter((b) => b.status === "broken").length;
  const activeLive = live.filter((b) => b.status === "active");
  const delayedBuses = activeLive.filter((b) => b.delayMin >= 5).length;
  const onDutyDrivers = driverRows.filter((d) => d.status === "on_duty").length;

  const recommendations = await computeRecommendations(now, busRows, routeRows, depotRows, driverRows);

  return {
    activeBuses,
    totalBuses: busRows.length,
    delayedBuses,
    brokenBuses,
    totalRoutes: routeRows.length,
    totalStops: await countStops(),
    totalDepots: depotRows.length,
    totalDrivers: driverRows.length,
    onDutyDrivers,
    activeIncidents: activeIncidents.length,
    criticalIncidents: activeIncidents.filter((i) => i.severity === "critical" || i.severity === "high").length,
    totalDemandNow: summaries.reduce((s, x) => s + x.predictedDemand, 0),
    fleetUtilization: busRows.length ? Math.round((activeBuses / busRows.length) * 100) : 0,
    avgDelayMin: activeLive.length
      ? Math.round(activeLive.reduce((s, b) => s + b.delayMin, 0) / activeLive.length)
      : 0,
    recentIncidents: activeIncidents.slice(0, 6),
    recommendations,
  };
}

async function countStops(): Promise<number> {
  const r = await db.select().from(stops);
  return r.length;
}

export async function computeRecommendations(
  now: Date,
  busRows: Bus[],
  routeRows: Route[],
  depotRows: Depot[],
  driverRows: { id: number; depotId: number; status: string }[],
) {
  const activeIncidents = await loadActiveIncidents();
  const surges = surgeInputs(activeIncidents);
  const hour = now.getHours();
  const day = dayOfWeekIndex(now);

  const geometries = await loadGeometries();

  const activeByRoute = new Map<number, number>();
  for (const b of busRows) {
    if (b.status === "active" && b.assignedRouteId != null) {
      activeByRoute.set(b.assignedRouteId, (activeByRoute.get(b.assignedRouteId) ?? 0) + 1);
    }
  }

  const depotInputs = depotRows.map((d) => {
    const availableDrivers = driverRows.filter((dr) => dr.depotId === d.id && dr.status === "available").length;
    return { depot: d, spareBuses: d.spareBuses, availableDrivers };
  });

  const routeInputs = routeRows.map((route) => {
    const geom = geometries.get(route.id);
    const origin = geom && geom.points.length > 0 ? geom.points[0] : { lat: 28.61, lng: 77.21 };
    const predicted = forecastPassengers(route, hour, day, surges);
    const req = requiredBuses(predicted, 52);
    return {
      route,
      origin,
      currentBuses: activeByRoute.get(route.id) ?? 0,
      requiredBuses: req,
      capacity: 52,
      predictedDemand: predicted,
    };
  });

  const result = generateAllocation({
    routes: routeInputs,
    depots: depotInputs,
    totalBuses: busRows.length,
    activeBuses: busRows.filter((b) => b.status === "active").length,
  });
  return result.routes;
}

export async function computeOptimizeResult(now: Date = new Date()): Promise<ReturnType<typeof generateAllocation>> {
  const [busRows, routeRows, depotRows, driverRows, activeIncidents, geometries] = await Promise.all([
    db.select().from(buses),
    loadRoutes(),
    loadDepots(),
    db.select().from(drivers),
    loadActiveIncidents(),
    loadGeometries(),
  ]);
  const surges = surgeInputs(activeIncidents);
  const hour = now.getHours();
  const day = dayOfWeekIndex(now);

  const activeByRoute = new Map<number, number>();
  for (const b of busRows) {
    if (b.status === "active" && b.assignedRouteId != null) {
      activeByRoute.set(b.assignedRouteId, (activeByRoute.get(b.assignedRouteId) ?? 0) + 1);
    }
  }

  const depotInputs = depotRows.map((d) => {
    const availableDrivers = driverRows.filter((dr) => dr.depotId === d.id && dr.status === "available").length;
    return { depot: d, spareBuses: d.spareBuses, availableDrivers };
  });

  const routeInputs = routeRows.map((route) => {
    const geom = geometries.get(route.id);
    const origin = geom && geom.points.length > 0 ? geom.points[0] : { lat: 28.61, lng: 77.21 };
    const predicted = forecastPassengers(route, hour, day, surges);
    const req = requiredBuses(predicted, 52);
    return {
      route,
      origin,
      currentBuses: activeByRoute.get(route.id) ?? 0,
      requiredBuses: req,
      capacity: 52,
      predictedDemand: predicted,
    };
  });

  return generateAllocation({
    routes: routeInputs,
    depots: depotInputs,
    totalBuses: busRows.length,
    activeBuses: busRows.filter((b) => b.status === "active").length,
  });
}

// ---------------------------------------------------------------------------
// Breakdown replacement
// ---------------------------------------------------------------------------

export async function computeReplacement(incident: Incident): Promise<ReplacementRec | null> {
  if (incident.latitude == null || incident.longitude == null) return null;
  const [depotRows, driverRows] = await Promise.all([
    loadDepots(),
    db.select().from(drivers),
  ]);
  const ctx = {
    incidentLocation: { lat: incident.latitude, lng: incident.longitude },
    depots: depotRows.map((d) => {
      const availableDrivers = driverRows.filter((dr) => dr.depotId === d.id && dr.status === "available").length;
      return { depot: d, spareBuses: d.spareBuses, availableDrivers, spareCapacity: 52 };
    }),
  };
  return recommendReplacement(ctx);
}

export function depotDistanceKm(depot: Depot, loc: { lat: number; lng: number }): number {
  return haversineKm({ lat: depot.latitude, lng: depot.longitude }, loc);
}
