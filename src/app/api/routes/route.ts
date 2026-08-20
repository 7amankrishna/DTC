import { ensureSeeded } from "@/db/seed";
import { computeRouteSummaries } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const summaries = await computeRouteSummaries();
  return Response.json(summaries);
}
