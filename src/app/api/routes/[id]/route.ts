import { db } from "@/db";
import { buses, demand, routeStops, routes, stops } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { asc, eq, inArray } from "drizzle-orm";
import { forecastPassengers, requiredBuses } from "@/lib/demand";
import { computeLiveBuses, dayOfWeekIndex, loadActiveIncidents, surgeInputs } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const { id } = await params;
  const routeId = Number(id);
  if (!Number.isFinite(routeId)) return Response.json({ error: "Invalid id" }, { status: 400 });

  const route = (await db.select().from(routes).where(eq(routes.id, routeId)).limit(1))[0];
  if (!route) return Response.json({ error: "Not found" }, { status: 404 });

  const rsRows = await db
    .select()
    .from(routeStops)
    .where(eq(routeStops.routeId, routeId))
    .orderBy(asc(routeStops.sequence));
  const stopIds = rsRows.map((r) => r.stopId);
  const stopRows = stopIds.length ? await db.select().from(stops).where(inArray(stops.id, stopIds)) : [];
  const stopById = new Map(stopRows.map((s) => [s.id, s]));
  const orderedStops = rsRows.map((r) => ({
    sequence: r.sequence,
    offsetMin: r.offsetMin,
    name: stopById.get(r.stopId)?.name ?? "?",
    latitude: stopById.get(r.stopId)?.latitude ?? 0,
    longitude: stopById.get(r.stopId)?.longitude ?? 0,
  }));

  const now = new Date();
  const day = dayOfWeekIndex(now);
  const [liveBuses, activeIncidents, demandRows] = await Promise.all([
    computeLiveBuses(),
    loadActiveIncidents(),
    db.select().from(demand).where(eq(demand.routeId, routeId)),
  ]);

  const busesOnRoute = liveBuses.filter((b) => b.bus.assignedRouteId === routeId);
  const surges = surgeInputs(activeIncidents);

  const demandCurve = Array.from({ length: 24 }, (_, hour) => {
    const predicted = forecastPassengers(route, hour, day, surges);
    const hist = demandRows.filter((d) => d.hour === hour && d.dayOfWeek === day);
    const historical = hist.length
      ? Math.round(hist.reduce((s, d) => s + d.passengers, 0) / hist.length)
      : 0;
    return { hour, predicted, historical, requiredBuses: requiredBuses(predicted, 52) };
  });

  return Response.json({
    route,
    stops: orderedStops,
    buses: busesOnRoute,
    demandCurve,
  });
}
