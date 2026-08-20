"use client";

import { useState } from "react";
import type { ReplacementRec } from "@/lib/types";
import Badge from "./Badge";

export interface EnrichedIncident {
  id: number;
  type: string;
  severity: string;
  status: string;
  description: string | null;
  createdAt: string;
  routeNumber: string | null;
  routeName: string | null;
  registration: string | null;
  latitude: number | null;
  longitude: number | null;
}

export default function IncidentCard({
  incident,
  replacement,
  onResolved,
}: {
  incident: EnrichedIncident;
  replacement?: ReplacementRec | null;
  onResolved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [deployed, setDeployed] = useState(false);

  const resolve = async (action: string) => {
    setBusy(true);
    try {
      await fetch(`/api/incidents/${incident.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (action === "deploy") setDeployed(true);
      onResolved();
    } finally {
      setBusy(false);
    }
  };

  const isBreakdown = incident.type === "BREAKDOWN";
  const icon = incident.type === "BREAKDOWN" ? "🚨" : incident.type === "TRAFFIC" ? "🚦" : "📈";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-xl">
            {icon}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">
                {isBreakdown && incident.registration ? `${incident.registration}` : incident.type}
              </span>
              <Badge value={incident.type} />
              <Badge value={incident.severity} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {incident.routeNumber ? `Route ${incident.routeNumber}` : ""}
              {incident.routeName ? ` · ${incident.routeName}` : ""}
            </p>
          </div>
        </div>
        <Badge value={incident.status} />
      </div>

      {incident.description ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{incident.description}</p>
      ) : null}

      {isBreakdown && replacement ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            ✓ Recommended replacement
          </p>
          <div className="mt-2 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Spare bus from {replacement.fromDepot}
              </p>
              <p className="text-xs text-slate-600">
                {replacement.distanceKm} km away · ETA ~{replacement.etaMin} min · capacity{" "}
                {replacement.capacity}
              </p>
            </div>
            <button
              onClick={() => resolve("deploy")}
              disabled={busy || deployed}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                deployed
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              }`}
            >
              {deployed ? "✓ Deployed" : "Deploy"}
            </button>
          </div>
          {replacement.alternatives.length > 0 ? (
            <div className="mt-2 border-t border-emerald-200 pt-2 text-xs text-slate-500">
              Alternatives:{" "}
              {replacement.alternatives.map((a) => `${a.fromDepot} (${a.etaMin} min)`).join(", ")}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => resolve("resolve")}
            disabled={busy}
            className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
          >
            {isBreakdown ? "Acknowledge" : "Resolve"}
          </button>
        </div>
      )}
    </div>
  );
}
