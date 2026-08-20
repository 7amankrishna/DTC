import { db } from "@/db";
import { buses, incidents, routes } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { computeReplacement } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [incidentRows, routeRows, busRows] = await Promise.all([
    db.select().from(incidents),
    db.select().from(routes),
    db.select().from(buses),
  ]);
  const routeById = new Map(routeRows.map((r) => [r.id, r]));
  const busById = new Map(busRows.map((b) => [b.id, b]));

  const enriched = await Promise.all(
    incidentRows.map(async (i) => {
      let replacement = null;
      if (i.type === "BREAKDOWN" && i.status === "active") {
        replacement = await computeReplacement(i);
      }
      return {
        ...i,
        routeNumber: i.routeId != null ? routeById.get(i.routeId)?.routeNumber ?? null : null,
        routeName: i.routeId != null ? routeById.get(i.routeId)?.name ?? null : null,
        registration: i.busId != null ? busById.get(i.busId)?.registration ?? null : null,
        replacement,
      };
    }),
  );

  enriched.sort((a, b) => (a.status === "active" ? -1 : 1) - (b.status === "active" ? -1 : 1));

  return Response.json(enriched);
}

export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json().catch(() => ({}));
  const inserted = await db
    .insert(incidents)
    .values({
      busId: body.busId ?? null,
      routeId: body.routeId ?? null,
      type: body.type ?? "BREAKDOWN",
      severity: body.severity ?? "medium",
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      status: "active",
      description: body.description ?? null,
    })
    .returning();
  return Response.json(inserted[0], { status: 201 });
}
