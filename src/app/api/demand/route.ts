import { db } from "@/db";
import { demand } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { forecastPassengers, requiredBuses } from "@/lib/demand";
import { dayOfWeekIndex, loadActiveIncidents, loadRoutes, surgeInputs } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const now = new Date();
  const day = dayOfWeekIndex(now);
  const [routeRows, activeIncidents, demandRows] = await Promise.all([
    loadRoutes(),
    loadActiveIncidents(),
    db.select().from(demand),
  ]);
  const surges = surgeInputs(activeIncidents);

  const points: {
    routeId: number;
    routeNumber: string;
    hour: number;
    predicted: number;
    historical: number;
    requiredBuses: number;
  }[] = [];

  for (const route of routeRows) {
    for (let hour = 0; hour < 24; hour++) {
      const predicted = forecastPassengers(route, hour, day, surges);
      const hist = demandRows.filter(
        (d) => d.routeId === route.id && d.hour === hour && d.dayOfWeek === day,
      );
      const historical = hist.length
        ? Math.round(hist.reduce((s, d) => s + d.passengers, 0) / hist.length)
        : 0;
      points.push({
        routeId: route.id,
        routeNumber: route.routeNumber,
        hour,
        predicted,
        historical,
        requiredBuses: requiredBuses(predicted, 52),
      });
    }
  }

  return Response.json(points);
}
