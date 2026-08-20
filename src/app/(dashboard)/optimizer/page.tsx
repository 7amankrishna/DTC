"use client";

import { useState } from "react";
import { usePolling } from "@/hooks/usePolling";
import type { OptimizeResult } from "@/lib/types";
import RecommendationCard from "@/components/RecommendationCard";
import DemoPanel from "@/components/DemoPanel";

function Metric({ label, before, after, unit }: { label: string; before: string; after: string; unit: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <div className="mt-2 flex items-end justify-between">
        <div className="text-center">
          <p className="text-[11px] uppercase tracking-wide text-slate-400">Before</p>
          <p className="text-2xl font-semibold text-slate-400 tabular-nums">
            {before}
            <span className="text-sm">{unit}</span>
          </p>
        </div>
        <div className="text-center">
          <p className="text-[11px] uppercase tracking-wide text-indigo-500">After</p>
          <p className="text-2xl font-semibold text-indigo-600 tabular-nums">
            {after}
            <span className="text-sm">{unit}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function OptimizerPage() {
  const { data, refresh, loading } = usePolling<OptimizeResult>("/api/optimize", 8000);
  const [running, setRunning] = useState(false);
  const [approved, setApproved] = useState<Set<number>>(new Set());

  const run = async () => {
    setRunning(true);
    try {
      await fetch("/api/optimize", { method: "POST" });
      await refresh();
    } finally {
      setRunning(false);
    }
  };

  const approve = (routeId: number) => setApproved((p) => new Set(p).add(routeId));

  if (!data) {
    return <div className="grid h-[60vh] place-items-center text-slate-400">Loading optimizer…</div>;
  }

  const m = data.metrics;
  const changes = data.routes.filter((r) => r.delta !== 0).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">AI Schedule Optimizer</h1>
          <p className="mt-1 text-sm text-slate-500">
            Constraint-based allocation: demand → required buses → optimal depot deployment.
          </p>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {running ? "Optimizing…" : "⚡ Re-run optimization"}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Metric label="Avg. passenger waiting time" before={String(m.avgWaitingTimeBefore)} after={String(m.avgWaitingTimeAfter)} unit="m" />
        <Metric label="Fleet utilization" before={String(m.fleetUtilizationBefore)} after={String(m.fleetUtilizationAfter)} unit="%" />
        <Metric label="Expected delays" before={String(m.totalDelaysBefore)} after={String(m.totalDelaysAfter)} unit="" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Allocation plan</h2>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              +{m.totalBusesDeployed} buses · −{m.waitingTimeReductionPct}% waiting time
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {changes.length > 0 ? (
              changes.map((rec) => (
                <RecommendationCard
                  key={rec.routeId}
                  rec={rec}
                  approved={approved.has(rec.routeId)}
                  onApprove={() => approve(rec.routeId)}
                />
              ))
            ) : (
              <p className="col-span-2 rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                Fleet is optimally allocated. No changes required.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <DemoPanel onTriggered={refresh} />
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Full fleet plan</h3>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-1">Route</th>
                  <th className="py-1 text-right">Cur</th>
                  <th className="py-1 text-right">Req</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.routes.map((r) => (
                  <tr key={r.routeId}>
                    <td className="py-1.5 font-medium text-slate-700">{r.routeNumber}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-600">{r.currentBuses}</td>
                    <td className={`py-1.5 text-right tabular-nums ${r.requiredBuses > r.currentBuses ? "font-semibold text-rose-600" : "text-slate-600"}`}>
                      {r.requiredBuses}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
