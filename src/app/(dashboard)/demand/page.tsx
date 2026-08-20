"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { usePolling } from "@/hooks/usePolling";

interface DemandPoint {
  routeId: number;
  routeNumber: string;
  hour: number;
  predicted: number;
  historical: number;
  requiredBuses: number;
}

const HOUR_LABEL = (h: number) => `${String(h).padStart(2, "0")}:00`;

export default function DemandPage() {
  const { data } = usePolling<DemandPoint[]>("/api/demand", 10000);
  const [selected, setSelected] = useState<string>("all");

  const routeNumbers = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.map((d) => d.routeNumber))).sort();
  }, [data]);

  const chartData = useMemo(() => {
    if (!data) return [];
    const filtered = selected === "all" ? data : data.filter((d) => d.routeNumber === selected);
    const byHour = new Map<number, { predicted: number; historical: number; requiredBuses: number }>();
    for (const p of filtered) {
      const cur = byHour.get(p.hour) ?? { predicted: 0, historical: 0, requiredBuses: 0 };
      cur.predicted += p.predicted;
      cur.historical += p.historical;
      cur.requiredBuses += p.requiredBuses;
      byHour.set(p.hour, cur);
    }
    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: HOUR_LABEL(hour),
      predicted: Math.round(byHour.get(hour)?.predicted ?? 0),
      historical: Math.round(byHour.get(hour)?.historical ?? 0),
      requiredBuses: byHour.get(hour)?.requiredBuses ?? 0,
    }));
  }, [data, selected]);

  const peak = useMemo(() => {
    const p = [...chartData].sort((a, b) => b.predicted - a.predicted)[0];
    return p;
  }, [chartData]);

  const totalDaily = useMemo(
    () => chartData.reduce((s, c) => s + c.predicted, 0),
    [chartData],
  );

  if (!data) {
    return <div className="grid h-[60vh] place-items-center text-slate-400">Loading demand model…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Demand Forecast</h1>
          <p className="mt-1 text-sm text-slate-500">
            Predicted vs historical passenger demand, translated into required buses.
          </p>
        </div>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none"
        >
          <option value="all">All routes</option>
          {routeNumbers.map((r) => (
            <option key={r} value={r}>
              Route {r}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Peak demand hour</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{peak?.label ?? "—"}</p>
          <p className="text-xs text-slate-400">{peak?.predicted.toLocaleString() ?? 0} passengers</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Projected daily demand</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{totalDaily.toLocaleString()}</p>
          <p className="text-xs text-slate-400">{selected === "all" ? "network-wide" : `Route ${selected}`}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Peak required buses</p>
          <p className="mt-1 text-2xl font-semibold text-indigo-600">{peak?.requiredBuses ?? 0}</p>
          <p className="text-xs text-slate-400">at ~80% target occupancy</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Passenger demand by hour</h2>
        <div className="mt-4 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="pred" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={2} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="historical" name="Historical" stroke="#94a3b8" fill="transparent" strokeDasharray="4 4" />
              <Area type="monotone" dataKey="predicted" name="Predicted" stroke="#6366f1" fill="url(#pred)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Required buses (prediction → allocation)</h2>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={2} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="requiredBuses" name="Buses required" fill="#6366f1" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
