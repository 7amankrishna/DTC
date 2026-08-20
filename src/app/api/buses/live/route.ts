import { ensureSeeded } from "@/db/seed";
import { computeLiveBuses } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const live = await computeLiveBuses();
  return Response.json(live);
}
