import Link from "next/link";
import { ensureSeeded } from "@/db/seed";
import { computeRouteSummaries } from "@/lib/queries";
import Badge from "@/components/Badge";

export const dynamic = "force-dynamic";

export default async function RoutesPage() {
  await ensureSeeded();
  const summaries = await computeRouteSummaries();

  const totalDemand = summaries.reduce((s, r) => s + r.predictedDemand, 0);
  const totalShortage = summaries.reduce((s, r) => s + r.shortage, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Routes</h1>
          <p className="mt-1 text-sm text-slate-500">
            {summaries.length} corridors · {totalDemand.toLocaleString()} passengers/hr · {totalShortage} buses short
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Route</th>
              <th className="px-4 py-3">Corridor</th>
              <th className="px-4 py-3">Distance</th>
              <th className="px-4 py-3">Buses</th>
              <th className="px-4 py-3">Demand (hr)</th>
              <th className="px-4 py-3">Shortage</th>
              <th className="px-4 py-3">Traffic</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {summaries.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-900">{r.routeNumber}</td>
                <td className="px-4 py-3">
                  <p className="text-slate-700">{r.name}</p>
                  <p className="text-xs text-slate-400">
                    {r.origin} → {r.destination}
                  </p>
                </td>
                <td className="px-4 py-3 tabular-nums text-slate-600">{r.distanceKm} km</td>
                <td className="px-4 py-3 tabular-nums text-slate-600">{r.activeBuses}</td>
                <td className="px-4 py-3 tabular-nums text-slate-600">{r.predictedDemand.toLocaleString()}</td>
                <td className="px-4 py-3">
                  {r.shortage > 0 ? (
                    <span className="font-semibold text-rose-600">+{r.shortage}</span>
                  ) : (
                    <span className="text-emerald-600">Covered</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge value={r.traffic} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/routes/${r.id}`} className="font-medium text-indigo-600 hover:text-indigo-700">
                    View →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
