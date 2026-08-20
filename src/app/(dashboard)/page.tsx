"use client";

import { useState } from "react";
import { usePolling } from "@/hooks/usePolling";
import type { Overview } from "@/lib/types";
import StatCard from "@/components/StatCard";
import RecommendationCard from "@/components/RecommendationCard";
import DemoPanel from "@/components/DemoPanel";
import Badge from "@/components/Badge";

export default function DashboardPage() {
  const { data, refresh } = usePolling<Overview>("/api/overview", 5000);
  const [approved, setApproved] = useState<Set<number>>(new Set());

  const approve = (routeId: number) =>
    setApproved((prev) => new Set(prev).add(routeId));

  if (!data) {
    return (
      <div className="grid h-[60vh] place-items-center text-slate-400">
        Initializing operations center…
      </div>
    );
  }

  const topRecs = data.recommendations
    .filter((r) => r.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Operations Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time command center for the Delhi bus network.
          </p>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          Live
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Active buses" value={data.activeBuses} sub={`of ${data.totalBuses} fleet`} icon="🚌" tone="good" />
        <StatCard label="Delayed buses" value={data.delayedBuses} sub="≥ 5 min behind" icon="⏱️" tone={data.delayedBuses > 0 ? "warn" : "default"} />
        <StatCard label="Demand (now)" value={data.totalDemandNow.toLocaleString()} sub="passengers / hour" icon="👥" tone="accent" />
        <StatCard label="Active incidents" value={data.activeIncidents} sub={`${data.criticalIncidents} high/critical`} icon="🚨" tone={data.activeIncidents > 0 ? "danger" : "default"} />
        <StatCard label="Fleet utilization" value={`${data.fleetUtilization}%`} sub={`${data.onDutyDrivers} drivers on duty`} icon="⚙️" />
        <StatCard label="Avg. delay" value={`${data.avgDelayMin}m`} sub="network wide" icon="🕑" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">AI Recommendations</h2>
            <span className="text-xs text-slate-400">
              {data.recommendations.filter((r) => r.delta > 0).reduce((s, r) => s + r.delta, 0)} buses recommended
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {topRecs.length > 0 ? (
              topRecs.map((rec) => (
                <RecommendationCard
                  key={rec.routeId}
                  rec={rec}
                  approved={approved.has(rec.routeId)}
                  onApprove={() => approve(rec.routeId)}
                />
              ))
            ) : (
              <p className="col-span-2 rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                The fleet is currently balanced against predicted demand. No reallocations needed.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <DemoPanel onTriggered={refresh} />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Recent activity</h3>
            {data.recentIncidents.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {data.recentIncidents.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 text-sm">
                    <Badge value={i.type} />
                    <span className="truncate text-slate-600">{i.description ?? "Incident"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No active incidents. Network operating normally.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
