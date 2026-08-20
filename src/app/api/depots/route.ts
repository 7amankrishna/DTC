import { db } from "@/db";
import { buses, depots, drivers } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [depotRows, busRows, driverRows] = await Promise.all([
    db.select().from(depots).orderBy(asc(depots.name)),
    db.select().from(buses),
    db.select().from(drivers),
  ]);

  return Response.json(
    depotRows.map((d) => ({
      ...d,
      housedBuses: busRows.filter((b) => b.depotId === d.id).length,
      availableDrivers: driverRows.filter((dr) => dr.depotId === d.id && dr.status === "available").length,
    })),
  );
}
