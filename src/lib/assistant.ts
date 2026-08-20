import type { AllocationRecommendation, Overview, RouteSummary } from "./types";
import type { Incident } from "@/db/schema";

// ---------------------------------------------------------------------------
// AI Assistant — a natural-language interface over the deterministic engine.
// (The optimizer decides; the assistant explains in plain language.)
// ---------------------------------------------------------------------------

export interface AssistantContext {
  overview: Overview;
  recommendations: AllocationRecommendation[];
  incidents: (Incident & { routeNumber?: string | null; registration?: string | null })[];
  routeSummaries: RouteSummary[];
}

export interface AssistantReply {
  text: string;
  sources: string[];
}

const CAPABILITIES =
  "I can answer questions about your fleet, passenger demand, schedule optimization, incidents and delays. " +
  "Try: “Where should I deploy buses?”, “Why is Route 764 short?”, “Any breakdowns?”, “What's my fleet utilization?”, or “How bad is traffic?”.";

export function answerAssistant(message: string, ctx: AssistantContext): AssistantReply {
  const m = message.toLowerCase();

  const routeNum = extractRouteNumber(message);

  // Greeting / help
  if (/\b(hi|hello|hey|help|what can you do|capabilities)\b/.test(m) && m.length < 40) {
    return { text: CAPABILITIES, sources: ["assistant"] };
  }

  // Breakdown / incident
  if (/\b(breakdowns?|incidents?|accidents?|broken|replacement|replace)\b/.test(m)) {
    const breakdowns = ctx.incidents.filter((i) => i.type === "BREAKDOWN" && i.status === "active");
    if (breakdowns.length === 0) {
      return {
        text: "No active breakdowns right now. All tracked buses are operating normally.",
        sources: ["incidents"],
      };
    }
    const lines = breakdowns.map((b) => {
      const tag = b.registration ? `${b.registration}` : `Bus #${b.busId ?? "?"}`;
      const route = b.routeNumber ? ` on Route ${b.routeNumber}` : "";
      return `• ${tag}${route} — ${b.description ?? "breakdown"} (severity: ${b.severity}).`;
    });
    return {
      text:
        `${breakdowns.length} active breakdown${breakdowns.length > 1 ? "s" : ""}:\n${lines.join("\n")}\n\n` +
        "Open the Incident Center to see recommended replacement buses and deploy one.",
      sources: ["incidents"],
    };
  }

  // Traffic / delay / ETA
  if (/\b(traffic|congestion|delay|eta|late|slow)\b/.test(m)) {
    const delayed = ctx.overview.delayedBuses;
    const congested = ctx.routeSummaries.filter((r) => r.traffic === "HIGH" || r.traffic === "SEVERE");
    if (routeNum) {
      const r = ctx.routeSummaries.find((x) => x.routeNumber === routeNum);
      if (r) {
        return {
          text: `Route ${r.routeNumber} (${r.name}) is currently experiencing ${r.traffic} traffic, adding ~${r.delayMin} min to the average trip. ${r.activeBuses} buses are on this corridor.`,
          sources: ["routes", "traffic"],
        };
      }
    }
    return {
      text:
        `${delayed} buses are currently delayed across the network, with an average delay of ${ctx.overview.avgDelayMin} min. ` +
        (congested.length > 0
          ? `Congested corridors: ${congested.map((c) => `Route ${c.routeNumber}`).join(", ")}.`
          : "No severe congestion detected on major corridors."),
      sources: ["traffic", "routes"],
    };
  }

  // Why / explain a specific route's shortage
  if (/\b(why|explain|reason)\b/.test(m) && routeNum) {
    const rec = ctx.recommendations.find((r) => r.routeNumber === routeNum);
    if (rec && rec.delta > 0) {
      return {
        text: `${rec.reason}\n\nRecommended: add ${rec.delta} bus${rec.delta > 1 ? "es" : ""} to Route ${rec.routeNumber} (${rec.deployments.map((d) => `${d.busCount} from ${d.fromDepot}`).join(", ")}).`,
        sources: ["optimizer"],
      };
    }
    if (rec) {
      return { text: `Route ${rec.routeNumber}: ${rec.reason}`, sources: ["optimizer"] };
    }
    return { text: `I don't have a current shortage for Route ${routeNum}.`, sources: ["optimizer"] };
  }

  // Demand / surge / passengers
  if (/\b(demands?|passengers?|surge|ridership|occupancy|load)\b/.test(m)) {
    if (routeNum) {
      const r = ctx.routeSummaries.find((x) => x.routeNumber === routeNum);
      if (r) {
        return {
          text: `Route ${r.routeNumber} is predicted to see ~${r.predictedDemand.toLocaleString()} passengers in the current hour, requiring ~${r.requiredBuses} buses. ${r.activeBuses} are currently assigned, leaving a ${r.shortage > 0 ? `shortage of ${r.shortage}` : "balanced"} fleet.`,
          sources: ["demand-model", "routes"],
        };
      }
    }
    const top = [...ctx.routeSummaries].sort((a, b) => b.shortage - a.shortage).slice(0, 3);
    return {
      text: `Highest demand pressure right now:\n${top
        .map((t) => `• Route ${t.routeNumber} — ${t.predictedDemand.toLocaleString()} pax/hr, ${t.shortage > 0 ? `needs +${t.shortage} bus(es)` : "covered"}.`)
        .join("\n")}`,
      sources: ["demand-model"],
    };
  }

  // Fleet / utilization / buses
  if (/\b(fleet|utilization|bus count|how many buses|active buses|available)\b/.test(m)) {
    return {
      text: `${ctx.overview.activeBuses} of ${ctx.overview.totalBuses} buses are in service (${ctx.overview.fleetUtilization}% utilization). ${ctx.overview.onDutyDrivers} drivers are on duty.`,
      sources: ["fleet"],
    };
  }

  // Deploy / optimize / schedule / allocate
  if (/\b(deploy|allocate|optimize|schedule|add buses|dispatch)\b/.test(m)) {
    const positive = ctx.recommendations.filter((r) => r.delta > 0);
    if (positive.length === 0) {
      return { text: "The current schedule already matches predicted demand. No additional buses required.", sources: ["optimizer"] };
    }
    const total = positive.reduce((s, r) => s + r.delta, 0);
    const top = positive.sort((a, b) => b.delta - a.delta).slice(0, 3);
    return {
      text:
        `The optimizer recommends deploying ${total} additional bus${total > 1 ? "es" : ""} across ${positive.length} route${positive.length > 1 ? "s" : ""}. ` +
        `Top priorities:\n${top
          .map((t) => `• Route ${t.routeNumber}: +${t.delta} bus(es) — ${t.deployments.map((d) => `${d.busCount}×${d.fromDepot}`).join(", ")}.`)
          .join("\n")}\n\nApprove these in the Schedule Optimizer to execute.`,
      sources: ["optimizer"],
    };
  }

  // Default
  const route = routeNum ? ctx.routeSummaries.find((x) => x.routeNumber === routeNum) : undefined;
  if (route) {
    return {
      text: `Route ${route.routeNumber} (${route.name}): ${route.origin} → ${route.destination}, ${route.distanceKm} km, ~${route.avgDurationMin} min. ${route.activeBuses} buses active, predicted demand ${route.predictedDemand.toLocaleString()} pax/hr (${route.shortage > 0 ? `short of ${route.shortage} bus(es)` : "covered"}).`,
      sources: ["routes", "demand-model"],
    };
  }

  return { text: CAPABILITIES, sources: ["assistant"] };
}

function extractRouteNumber(msg: string): string | null {
  const m = msg.match(/\b(\d{3})\b/);
  return m ? m[1] : null;
}
