import { db } from "@/db";
import { buses, incidents, routes } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { answerAssistant } from "@/lib/assistant";
import { computeOptimizeResult, computeOverview, computeRouteSummaries, loadActiveIncidents } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json().catch(() => ({}));
  const message: string = typeof body.message === "string" ? body.message : "";

  if (!message.trim()) {
    return Response.json({ text: "Ask me anything about your fleet, demand, or schedule.", sources: [] });
  }

  const [overview, optResult, summaries, activeIncidents, routeRows, busRows] = await Promise.all([
    computeOverview(),
    computeOptimizeResult(),
    computeRouteSummaries(),
    loadActiveIncidents(),
    db.select().from(routes),
    db.select().from(buses),
  ]);

  const routeById = new Map(routeRows.map((r) => [r.id, r]));
  const busById = new Map(busRows.map((b) => [b.id, b]));

  const enriched = activeIncidents.map((i) => ({
    ...i,
    routeNumber: i.routeId != null ? routeById.get(i.routeId)?.routeNumber ?? null : null,
    registration: i.busId != null ? busById.get(i.busId)?.registration ?? null : null,
  }));

  const reply = answerAssistant(message, {
    overview,
    recommendations: optResult.routes,
    incidents: enriched,
    routeSummaries: summaries,
  });

  return Response.json(reply);
}
