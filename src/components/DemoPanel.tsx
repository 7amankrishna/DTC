"use client";

import { useState } from "react";

const ACTIONS = [
  { action: "surge", label: "Demand surge", desc: "Route 764 +23%", icon: "📈" },
  { action: "breakdown", label: "Bus breakdown", desc: "DTC bus on 764", icon: "🚨" },
  { action: "traffic", label: "Traffic jam", desc: "Congestion on 874", icon: "🚦" },
];

export default function DemoPanel({ onTriggered }: { onTriggered: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const trigger = async (action: string) => {
    setBusy(action);
    setMsg(null);
    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      setMsg(json.error ? `Error: ${json.error}` : `${json.incident?.description ?? "Triggered"} ✓`);
      onTriggered();
    } catch {
      setMsg("Request failed");
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    setBusy("reset");
    setMsg(null);
    try {
      await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      setMsg("All scenarios reset to normal operation ✓");
      onTriggered();
    } catch {
      setMsg("Reset failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-indigo-900">🎬 Live demo scenarios</p>
          <p className="mt-0.5 text-xs text-indigo-500">
            Trigger real operational events and watch the system respond.
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {ACTIONS.map((a) => (
          <button
            key={a.action}
            onClick={() => trigger(a.action)}
            disabled={busy !== null}
            className="flex flex-col items-center gap-1 rounded-xl border border-indigo-200 bg-white px-2 py-3 text-center shadow-sm transition hover:border-indigo-400 hover:shadow disabled:opacity-50"
          >
            <span className="text-xl">{a.icon}</span>
            <span className="text-xs font-semibold text-slate-800">{a.label}</span>
            <span className="text-[10px] text-slate-400">{a.desc}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <button
          onClick={reset}
          disabled={busy !== null}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          ↺ Reset scenarios
        </button>
        {msg ? <p className="truncate text-xs text-indigo-700">{msg}</p> : null}
      </div>
    </div>
  );
}
