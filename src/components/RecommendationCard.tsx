import type { AllocationRecommendation } from "@/lib/types";

export default function RecommendationCard({
  rec,
  onApprove,
  approved,
}: {
  rec: AllocationRecommendation;
  onApprove?: () => void;
  approved?: boolean;
}) {
  const isAdd = rec.delta > 0;
  const isRemove = rec.delta < 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold text-slate-900">Route {rec.routeNumber}</span>
            <span className="text-xs text-slate-400">{rec.routeName}</span>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{rec.reason}</p>
        </div>
        <span
          className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold tabular-nums ${
            isAdd
              ? "bg-rose-50 text-rose-600"
              : isRemove
                ? "bg-sky-50 text-sky-600"
                : "bg-emerald-50 text-emerald-600"
          }`}
        >
          {isAdd ? `+${rec.delta}` : isRemove ? rec.delta : "0"}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-50 py-2">
          <p className="text-lg font-semibold text-slate-900">{rec.currentBuses}</p>
          <p className="text-[11px] text-slate-500">Current</p>
        </div>
        <div className="rounded-lg bg-slate-50 py-2">
          <p className="text-lg font-semibold text-slate-900">{rec.requiredBuses}</p>
          <p className="text-[11px] text-slate-500">Required</p>
        </div>
        <div className="rounded-lg bg-indigo-50 py-2">
          <p className="text-lg font-semibold text-indigo-600">
            {rec.requiredBuses - rec.currentBuses >= 0 ? `${rec.requiredBuses - rec.currentBuses}` : rec.currentBuses - rec.requiredBuses}
          </p>
          <p className="text-[11px] text-indigo-500">Gap</p>
        </div>
      </div>

      {rec.deployments.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          {rec.deployments.map((d, i) => (
            <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span className="font-medium text-slate-700">
                {d.busCount}× {d.fromDepot}
              </span>
              <span className="text-slate-500">{d.distanceKm} km</span>
            </div>
          ))}
        </div>
      ) : null}

      {onApprove ? (
        <button
          onClick={onApprove}
          disabled={approved}
          className={`mt-3 w-full rounded-lg px-3 py-2 text-sm font-medium transition ${
            approved
              ? "bg-emerald-100 text-emerald-700"
              : "bg-slate-900 text-white hover:bg-slate-800"
          }`}
        >
          {approved ? "✓ Deployment approved" : isAdd ? "Deploy buses" : isRemove ? "Apply reallocation" : "No action needed"}
        </button>
      ) : null}
    </div>
  );
}
