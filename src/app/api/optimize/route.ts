import { ensureSeeded } from "@/db/seed";
import { computeOptimizeResult } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  return Response.json(await computeOptimizeResult());
}

export async function POST() {
  await ensureSeeded();
  return Response.json(await computeOptimizeResult());
}
