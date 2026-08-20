import { ensureSeeded } from "@/db/seed";
import { loadDepots, loadGeometries, loadRoutes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [routes, geometries, depots] = await Promise.all([
    loadRoutes(),
    loadGeometries(),
    loadDepots(),
  ]);

  return Response.json({
    routes: routes
      .map((r) => {
        const g = geometries.get(r.id);
        return { id: r.id, routeNumber: r.routeNumber, points: g?.points ?? [] };
      })
      .filter((r) => r.points.length > 0),
    depots: depots.map((d) => ({ id: d.id, name: d.name, lat: d.latitude, lng: d.longitude })),
  });
}
