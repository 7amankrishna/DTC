import { db } from "@/db";
import { buses, incidents, routes } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { and, eq } from "drizzle-orm";
import { computeLiveBuses } from "@/lib/queries";

export const dynamic = "force-dynamic";

// One-click demo scenario triggers. Mirrors the live control-room events.
export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json().catch(() => ({}));
  const action: string = body.action ?? "breakdown";

  if (action === "reset") {
    await db.update(incidents).set({ status: "resolved" }).where(eq(incidents.status, "active"));
    await db.update(buses).set({ status: "active" }).where(eq(buses.status, "broken"));
    return Response.json({ ok: true, action: "reset" });
  }

  const route764 = (
    await db.select().from(routes).where(eq(routes.routeNumber, "764")).limit(1)
  )[0];
  const route874 = (
    await db.select().from(routes).where(eq(routes.routeNumber, "874")).limit(1)
  )[0];

  if (action === "breakdown") {
    if (!route764) return Response.json({ error: "route not found" }, { status: 500 });
    const bus = (
      await db
        .select()
        .from(buses)
        .where(and(eq(buses.assignedRouteId, route764.id), eq(buses.status, "active")))
        .limit(1)
    )[0];
    if (!bus) return Response.json({ error: "no active bus on route 764" }, { status: 500 });

    const live = await computeLiveBuses();
    const liveBus = live.find((l) => l.bus.id === bus.id);
    const lat = liveBus?.lat ?? bus.currentLat;
    const lng = liveBus?.lng ?? bus.currentLng;

    await db
      .update(buses)
      .set({ status: "broken", currentLat: lat, currentLng: lng, occupancy: liveBus?.occupancy ?? 0 })
      .where(eq(buses.id, bus.id));

    const inc = await db
      .insert(incidents)
      .values({
        busId: bus.id,
        routeId: route764.id,
        type: "BREAKDOWN",
        severity: "critical",
        latitude: lat,
        longitude: lng,
        status: "active",
        description: "Engine failure reported by driver. Bus immobilized on Route 764.",
      })
      .returning();
    return Response.json({ ok: true, incident: inc[0], bus: bus.registration });
  }

  if (action === "surge") {
    const inc = await db
      .insert(incidents)
      .values({
        routeId: route764.id,
        type: "SURGE",
        severity: "medium",
        latitude: 28.6315,
        longitude: 77.2167,
        status: "active",
        description: "Passenger demand surge detected on Route 764 (+23% vs forecast).",
      })
      .returning();
    return Response.json({ ok: true, incident: inc[0] });
  }

  if (action === "traffic") {
    const inc = await db
      .insert(incidents)
      .values({
        routeId: route874.id,
        type: "TRAFFIC",
        severity: "high",
        latitude: 28.59,
        longitude: 77.18,
        status: "active",
        description: "Severe congestion between Dwarka and Dhaula Kuan slowing Route 874.",
      })
      .returning();
    return Response.json({ ok: true, incident: inc[0] });
  }

  return Response.json({ error: "unknown action" }, { status: 400 });
}
