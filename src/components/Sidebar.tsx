"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Operations Dashboard", icon: "📊" },
  { href: "/fleet", label: "Live Fleet", icon: "🚌" },
  { href: "/demand", label: "Demand Forecast", icon: "📈" },
  { href: "/optimizer", label: "Schedule Optimizer", icon: "🧠" },
  { href: "/incidents", label: "Incident Center", icon: "🚨" },
  { href: "/routes", label: "Routes", icon: "🗺️" },
  { href: "/assistant", label: "AI Assistant", icon: "💬" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-800 bg-slate-950 text-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-bold text-white">
          DTC
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-white">DTC Ops AI</p>
          <p className="text-[11px] text-slate-400">Fleet Optimization Suite</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                active
                  ? "bg-indigo-500/15 font-medium text-white ring-1 ring-inset ring-indigo-500/40"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
              }`}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-5 py-4 text-[11px] text-slate-500">
        <p className="font-medium text-slate-400">Deterministic + Explainable</p>
        <p className="mt-1 leading-relaxed">
          Prediction → Optimization → Recommendation → Approval.
        </p>
      </div>
    </aside>
  );
}
