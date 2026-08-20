"use client";

import dynamic from "next/dynamic";
import { usePolling } from "@/hooks/usePolling";
import type { LiveBus } from "@/lib/types";
import Badge from "@/components/Badge";

const LiveMap = dynamic(() => import("@/components/LiveMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[540px] place-items-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-400">
      Loading map…
    </div>
  ),
});

interface Geometry {
  routes: { id: number; routeNumber: string; points: { lat: number; lng: number }[] }[];
  depots: { id: number; name: string; lat: number; lng: number }[];
}

export default function FleetPage() {
  const { data: buses } = usePolling<LiveBus[]>("/api/buses/live", 2500);
  const { data: geo } = usePolling<Geometry>("/api/geometry", 30000);

  if (!buses) {
    return <div className="grid h-[60vh] place-items-center text-slate-400">Loading fleet…</div>;
  }

  const active = buses.filter((b) => b.status === "active");
  const broken = buses.filter((b) => b.status === "broken");
  const delayed = active.filter((b) => b.delayMin >= 5);
  const avgSpeed = active.length ? Math.round(active.reduce((s, b) => s + b.speed, 0) / active.length) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Live Fleet</h1>
          <p className="mt-1 text-sm text-slate-500">
            {active.length} buses moving on the Delhi road network (updated every 2.5s).
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> On time
          </span>
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Delayed
          </span>
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Broken down
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Active", value: active.length, tone: "text-emerald-600" },
          { label: "Delayed", value: delayed.length, tone: "text-amber-600" },
          { label: "Broken down", value: broken.length, tone: "text-rose-600" },
          { label: "Avg speed", value: `${avgSpeed} km/h`, tone: "text-slate-900" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
        <LiveMap buses={buses} routes={geo?.routes} depots={geo?.depots} className="h-[540px] w-full" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Bus</th>
              <th className="px-4 py-3">Route</th>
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
                <td className="px-4 py-2.5">
                  <span className="font-medium text-slate-700">{b.routeNumber}</span>
                  <span className="ml-1 text-xs text-slate-400">{b.routeName}</span>
                </td>
                <td className="px-4 py-2.5"><Badge value={b.bus.busType} /></td>
                <td className="px-4 py-2.5 tabular-nums text-slate-600">{b.speed} km/h</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${b.occupancy}%` }}
                      />
                    </div>
                    <span className="text-xs text-slate-500">{b.occupancy}%</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 tabular-nums text-slate-600">
                  {b.delayMin > 0 ? `+${b.delayMin}m` : "—"}
                </td>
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
