import { db } from "@/db";
import { buses, incidents } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const { id } = await params;
  const incidentId = Number(id);
  if (!Number.isFinite(incidentId)) {
    return Response.json({ error: "Invalid id" }, { status: 400 });
  }

  const rows = await db.select().from(incidents).where(eq(incidents.id, incidentId)).limit(1);
  if (rows.length === 0) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const incident = rows[0];

  const body = await req.json().catch(() => ({}));
  const action = body.action ?? "resolve";

  await db.update(incidents).set({ status: "resolved" }).where(eq(incidents.id, incidentId));

  if (action === "deploy" && incident.type === "BREAKDOWN" && incident.busId != null) {
    // Restore the broken bus to active (replacement dispatched).
    await db.update(buses).set({ status: "active" }).where(eq(buses.id, incident.busId));
  }

  return Response.json({ ok: true, action, incidentId });
}
