const STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  delayed: "bg-amber-50 text-amber-700 ring-amber-600/20",
  broken: "bg-rose-50 text-rose-700 ring-rose-600/20",
  resolved: "bg-slate-100 text-slate-500 ring-slate-500/20",
  critical: "bg-rose-50 text-rose-700 ring-rose-600/20",
  high: "bg-amber-50 text-amber-700 ring-amber-600/20",
  medium: "bg-amber-50 text-amber-700 ring-amber-600/20",
  low: "bg-sky-50 text-sky-700 ring-sky-600/20",
  severe: "bg-rose-50 text-rose-700 ring-rose-600/20",
  BREAKDOWN: "bg-rose-50 text-rose-700 ring-rose-600/20",
  TRAFFIC: "bg-amber-50 text-amber-700 ring-amber-600/20",
  SURGE: "bg-violet-50 text-violet-700 ring-violet-600/20",
  AC: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  "Non-AC": "bg-slate-100 text-slate-600 ring-slate-500/20",
  Standard: "bg-slate-100 text-slate-600 ring-slate-500/20",
  Articulated: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  LOW: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  MEDIUM: "bg-amber-50 text-amber-700 ring-amber-600/20",
  HIGH: "bg-amber-50 text-amber-700 ring-amber-600/20",
  SEVERE: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export default function Badge({ value }: { value: string }) {
  const style = STYLES[value] ?? "bg-slate-100 text-slate-600 ring-slate-500/20";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style}`}>
      {value}
    </span>
  );
}
