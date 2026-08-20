"use client";

import { use } from "react";
import { usePolling } from "@/hooks/usePolling";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Badge from "@/components/Badge";

interface RouteDetail {
  route: { id: number; routeNumber: string; name: string; origin: string; destination: string; distanceKm: number; avgDurationMin: number; baseRidership: number };
  stops: { sequence: number; offsetMin: number; name: string; latitude: number; longitude: number }[];
  buses: { bus: { id: number; registration: string; busType: string; occupancy: number; speedKmh: number }; routeNumber: string; speed: number; occupancy: number; status: string; delayMin: number }[];
  demandCurve: { hour: number; predicted: number; historical: number; requiredBuses: number }[];
}

export default function RouteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data } = usePolling<RouteDetail>(`/api/routes/${id}`, 5000);

  if (!data) {
    return <div className="grid h-[60vh] place-items-center text-slate-400">Loading route…</div>;
  }

  const { route, stops, buses, demandCurve } = data;
  const onTime = buses.filter((b) => b.status === "active" && b.delayMin < 5).length;

  return (
    <div className="space-y-6">
      <div>
        <a href="/routes" className="text-sm text-indigo-600 hover:text-indigo-700">← All routes</a>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Route {route.routeNumber}
              <span className="ml-2 text-base font-normal text-slate-400">{route.name}</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {route.origin} → {route.destination} · {route.distanceKm} km · ~{route.avgDurationMin} min
            </p>
          </div>
          <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
            {buses.length} buses live
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Buses on route", value: buses.length },
          { label: "On time", value: onTime },
          { label: "Delayed", value: buses.filter((b) => b.status === "active" && b.delayMin >= 5).length },
          { label: "Broken down", value: buses.filter((b) => b.status === "broken").length },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Demand today</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={demandCurve} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rpred" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} tickFormatter={(h) => `${String(h).padStart(2, "0")}h`} interval={2} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="historical" name="Historical" stroke="#94a3b8" fill="transparent" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="predicted" name="Predicted" stroke="#6366f1" fill="url(#rpred)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Stops ({stops.length})</h2>
          <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
            {stops.map((s) => (
              <li key={s.sequence} className="flex items-center gap-3 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                  {s.sequence + 1}
                </span>
                <span className="flex-1 text-slate-700">{s.name}</span>
                <span className="text-xs tabular-nums text-slate-400">
                  +{s.offsetMin} min
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Bus</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Speed</th>
              <th className="px-4 py-3">Occupancy</th>
              <th className="px-4 py-3">Delay</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {buses.map((b) => (
              <tr key={b.bus.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-medium text-slate-900">{b.bus.registration}</td>
                <td className="px-4 py-2.5"><Badge value={b.bus.busType} /></td>
                <td className="px-4 py-2.5 tabular-nums text-slate-600">{b.speed} km/h</td>
                <td className="px-4 py-2.5 tabular-nums text-slate-600">{b.occupancy}%</td>
                <td className="px-4 py-2.5 tabular-nums text-slate-600">{b.delayMin > 0 ? `+${b.delayMin}m` : "—"}</td>
                <td className="px-4 py-2.5">
                  <Badge value={b.status === "broken" ? "broken" : b.delayMin >= 5 ? "delayed" : "active"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
