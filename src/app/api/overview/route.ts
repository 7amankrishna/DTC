import { ensureSeeded } from "@/db/seed";
import { computeOverview } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const overview = await computeOverview();
  return Response.json(overview);
}
