import { db } from "@/db";
import { buses, depots, routes } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [busRows, routeRows, depotRows] = await Promise.all([
    db.select().from(buses).orderBy(asc(buses.registration)),
    db.select().from(routes),
    db.select().from(depots),
  ]);
  const routeById = new Map(routeRows.map((r) => [r.id, r]));
  const depotById = new Map(depotRows.map((d) => [d.id, d]));

  return Response.json(
    busRows.map((b) => ({
      ...b,
      routeNumber: b.assignedRouteId != null ? routeById.get(b.assignedRouteId)?.routeNumber ?? null : null,
      routeName: b.assignedRouteId != null ? routeById.get(b.assignedRouteId)?.name ?? null : null,
      depotName: depotById.get(b.depotId)?.name ?? null,
    })),
  );
}
