export type StatTone = "default" | "good" | "warn" | "danger" | "accent";

const TONES: Record<StatTone, string> = {
  default: "text-slate-900",
  good: "text-emerald-600",
  warn: "text-amber-600",
  danger: "text-rose-600",
  accent: "text-indigo-600",
};

export default function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: string;
  tone?: StatTone;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        {icon ? <span className="text-lg">{icon}</span> : null}
      </div>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</p>
      {sub ? <p className="mt-1 text-xs text-slate-400">{sub}</p> : null}
    </div>
  );
}
