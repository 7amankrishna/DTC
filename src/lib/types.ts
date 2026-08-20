import type { Bus, Route, Stop, Incident, Depot } from "@/db/schema";

export interface LiveBus {
  bus: Bus;
  routeNumber: string;
  routeName: string;
  lat: number;
  lng: number;
  speed: number;
  occupancy: number;
  heading: number;
  status: string;
  delayMin: number;
}

export interface RouteSummary {
  id: number;
  routeNumber: string;
  name: string;
  origin: string;
  destination: string;
  distanceKm: number;
  avgDurationMin: number;
  activeBuses: number;
  predictedDemand: number;
  requiredBuses: number;
  shortage: number;
  delayMin: number;
  traffic: string;
}

export interface DemandPoint {
  routeId: number;
  routeNumber: string;
  hour: number;
  dayOfWeek: number;
  predicted: number;
  historical: number;
  requiredBuses: number;
}

export interface AllocationRecommendation {
  routeId: number;
  routeNumber: string;
  routeName: string;
  currentBuses: number;
  requiredBuses: number;
  delta: number; // + add / - remove
  reason: string;
  deployments: Deployment[];
}

export interface Deployment {
  fromDepot: string;
  busCount: number;
  driverCount: number;
  distanceKm: number;
  rationale: string;
}

export interface ReplacementRec {
  busId: number;
  registration: string;
  fromDepot: string;
  capacity: number;
  distanceKm: number;
  etaMin: number;
  driverAvailable: boolean;
  reason: string;
  alternatives: ReplacementRec[];
}

export interface OptimizeResult {
  status: "success" | "error";
  generatedAt: string;
  routes: AllocationRecommendation[];
  metrics: {
    totalBusesDeployed: number;
    fleetUtilizationBefore: number;
    fleetUtilizationAfter: number;
    avgWaitingTimeBefore: number;
    avgWaitingTimeAfter: number;
    waitingTimeReductionPct: number;
    totalDelaysBefore: number;
    totalDelaysAfter: number;
  };
}

export interface Overview {
  activeBuses: number;
  totalBuses: number;
  delayedBuses: number;
  brokenBuses: number;
  totalRoutes: number;
  totalStops: number;
  totalDepots: number;
  totalDrivers: number;
  onDutyDrivers: number;
  activeIncidents: number;
  criticalIncidents: number;
  totalDemandNow: number;
  fleetUtilization: number;
  avgDelayMin: number;
  recentIncidents: Incident[];
  recommendations: AllocationRecommendation[];
}
