"use client";

import { usePolling } from "@/hooks/usePolling";
import IncidentCard, { type EnrichedIncident } from "@/components/IncidentCard";
import DemoPanel from "@/components/DemoPanel";
import type { ReplacementRec } from "@/lib/types";

interface IncidentWithReplacement extends EnrichedIncident {
  replacement?: ReplacementRec | null;
}

export default function IncidentsPage() {
  const { data, refresh } = usePolling<IncidentWithReplacement[]>("/api/incidents", 5000);

  if (!data) {
    return <div className="grid h-[60vh] place-items-center text-slate-400">Loading incident center…</div>;
  }

  const active = data.filter((i) => i.status === "active");
  const resolved = data.filter((i) => i.status === "resolved");
  const breakdowns = active.filter((i) => i.type === "BREAKDOWN");
  const traffic = active.filter((i) => i.type === "TRAFFIC");
  const surges = active.filter((i) => i.type === "SURGE");

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Incident Center</h1>
          <p className="mt-1 text-sm text-slate-500">
            Disruption management — breakdowns trigger automated replacement recommendations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Active", value: active.length, tone: "text-slate-900" },
          { label: "Breakdowns", value: breakdowns.length, tone: "text-rose-600" },
          { label: "Traffic", value: traffic.length, tone: "text-amber-600" },
          { label: "Demand surges", value: surges.length, tone: "text-violet-600" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">
            Active incidents {active.length > 0 ? `(${active.length})` : ""}
          </h2>
          {active.length > 0 ? (
            active.map((i) => (
              <IncidentCard key={i.id} incident={i} replacement={i.replacement} onResolved={refresh} />
            ))
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              No active incidents. Use the demo panel to trigger a breakdown, traffic jam, or demand surge.
            </p>
          )}
        </div>

        <div className="space-y-4">
          <DemoPanel onTriggered={refresh} />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Recently resolved</h3>
            {resolved.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {resolved.slice(0, 6).map((i) => (
                  <li key={i.id} className="flex items-center justify-between text-sm">
                    <span className="truncate text-slate-600">{i.description ?? i.type}</span>
                    <span className="ml-2 shrink-0 text-xs text-slate-400">
                      {new Date(i.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-400">Nothing resolved yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
