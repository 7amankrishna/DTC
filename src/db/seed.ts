import { db } from "@/db";
import {
  buses,
  demand,
  depots,
  drivers,
  incidents,
  routeStops,
  routes,
  schedules,
  stops,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { haversineKm, lerp, seededRandom } from "@/lib/geo";
import { dayFactor, hourFactor } from "@/lib/demand";
import { pathToFileURL } from "node:url";

// ---------------------------------------------------------------------------
// Seed the DTC demo dataset: 5 depots, 10 routes, ~100 stops, 50 buses,
// 100 drivers, schedules, and 7×24 historical demand per route.
// ---------------------------------------------------------------------------

const DEPOT_DEFS = [
  { name: "Anand Vihar", latitude: 28.647, longitude: 77.315, capacity: 60, spareBuses: 8 },
  { name: "Rohini", latitude: 28.7355, longitude: 77.1146, capacity: 55, spareBuses: 5 },
  { name: "Dwarka", latitude: 28.5921, longitude: 77.046, capacity: 50, spareBuses: 3 },
  { name: "Mayur Vihar", latitude: 28.61, longitude: 77.3, capacity: 45, spareBuses: 2 },
  { name: "Saket", latitude: 28.5245, longitude: 77.2066, capacity: 40, spareBuses: 4 },
];

const ROUTE_DEFS = [
  { routeNumber: "764", name: "Connaught Place–Nehru Place", origin: "Connaught Place", destination: "Nehru Place", start: { lat: 28.6315, lng: 77.2167 }, end: { lat: 28.5505, lng: 77.2509 }, baseRidership: 4850, capacity: 52, stops: 10 },
  { routeNumber: "740", name: "Uttam Nagar–Anand Vihar", origin: "Uttam Nagar", destination: "Anand Vihar", start: { lat: 28.6207, lng: 77.0638 }, end: { lat: 28.647, lng: 77.315 }, baseRidership: 4365, capacity: 52, stops: 11 },
  { routeNumber: "874", name: "Dwarka–Noida Sector 62", origin: "Dwarka", destination: "Noida Sec 62", start: { lat: 28.5566, lng: 77.054 }, end: { lat: 28.6275, lng: 77.364 }, baseRidership: 3880, capacity: 70, stops: 12 },
  { routeNumber: "511", name: "Rohini–IGI Airport", origin: "Rohini Sec 18", destination: "IGI Airport", start: { lat: 28.74, lng: 77.14 }, end: { lat: 28.5562, lng: 77.1 }, baseRidership: 3395, capacity: 40, stops: 10 },
  { routeNumber: "623", name: "Karol Bagh–Saket", origin: "Karol Bagh", destination: "Saket", start: { lat: 28.6519, lng: 77.1907 }, end: { lat: 28.5245, lng: 77.2066 }, baseRidership: 2910, capacity: 40, stops: 9 },
  { routeNumber: "534", name: "Azadpur–Sarojini Nagar", origin: "Azadpur", destination: "Sarojini Nagar", start: { lat: 28.711, lng: 77.186 }, end: { lat: 28.575, lng: 77.197 }, baseRidership: 2425, capacity: 52, stops: 10 },
  { routeNumber: "816", name: "Wazirpur–Hauz Khas", origin: "Wazirpur", destination: "Hauz Khas", start: { lat: 28.706, lng: 77.173 }, end: { lat: 28.549, lng: 77.207 }, baseRidership: 2425, capacity: 40, stops: 9 },
  { routeNumber: "429", name: "Mori Gate–Dhaula Kuan", origin: "Mori Gate", destination: "Dhaula Kuan", start: { lat: 28.667, lng: 77.22 }, end: { lat: 28.593, lng: 77.163 }, baseRidership: 1940, capacity: 52, stops: 10 },
  { routeNumber: "348", name: "Seelampur–Delhi Gate", origin: "Seelampur", destination: "Delhi Gate", start: { lat: 28.666, lng: 77.26 }, end: { lat: 28.643, lng: 77.232 }, baseRidership: 1940, capacity: 40, stops: 8 },
  { routeNumber: "901", name: "Mehrauli–Old Delhi Rly Stn", origin: "Mehrauli", destination: "Old Delhi Rly Stn", start: { lat: 28.519, lng: 77.179 }, end: { lat: 28.661, lng: 77.227 }, baseRidership: 1455, capacity: 52, stops: 9 },
];

const LOCALITIES = [
  "Karol Bagh", "Paharganj", "ITO", "Kashmere Gate", "Lajpat Nagar", "Hauz Khas",
  "Okhla", "Sarojini Nagar", "Munirka", "Dhaula Kuan", "AIIMS", "Green Park",
  "Defence Colony", "Nizamuddin", "Chanakyapuri", "Moti Bagh", "Rohini", "Dwarka",
  "Saket", "Nehru Place",
];

const DRIVER_NAMES = [
  "Amit Sharma", "Ramesh Kumar", "Suresh Yadav", "Vijay Singh", "Rahul Verma",
  "Sanjay Gupta", "Deepak Sharma", "Manoj Tiwari", "Arun Mishra", "Pawan Jha",
  "Kiran Pal", "Naveen Kumar", "Dinesh Rawat", "Rajesh Yadav", "Sunil Kumar",
  "Mukesh Singh", "Anil Kumar", "Vikash Singh", "Ravi Shankar", "Praveen Kumar",
  "Gopal Sharma", "Harish Chandra", "Jitendra Singh", "Nitin Kumar", "Sandeep Gupta",
  "Ashok Kumar", "Mahesh Yadav", "Vinod Kumar", "Satish Kumar", "Rakesh Kumar",
];

const BUS_TYPES: Record<string, number> = {
  AC: 40,
  "Non-AC": 52,
  Standard: 52,
  Articulated: 70,
};
const BUS_TYPE_KEYS = ["AC", "Non-AC", "Standard", "Articulated"];

export async function seed(): Promise<void> {
  // 1. Depots
  await db.insert(depots).values(DEPOT_DEFS).onConflictDoNothing();
  const depotRows = await db.select().from(depots);
  const depotByName = new Map(depotRows.map((d) => [d.name, d]));

  // 2. Routes
  for (const rd of ROUTE_DEFS) {
    const distanceKm = Math.round(haversineKm(rd.start, rd.end) * 1.55 * 10) / 10;
    const avgDurationMin = Math.round((distanceKm / 18) * 60);
    await db
      .insert(routes)
      .values({
        routeNumber: rd.routeNumber,
        name: rd.name,
        origin: rd.origin,
        destination: rd.destination,
        distanceKm,
        avgDurationMin,
        baseRidership: rd.baseRidership,
      })
      .onConflictDoNothing();
  }
  const routeRows = await db.select().from(routes);
  const routeByNumber = new Map(routeRows.map((r) => [r.routeNumber, r]));

  // 3. Stops + route_stops (per route)
  const allStops = new Map<string, number>(); // code -> id
  let localityCursor = 0;
  for (const rd of ROUTE_DEFS) {
    const route = routeByNumber.get(rd.routeNumber)!;
    const rng = seededRandom(route.id * 7919);
    const distanceKm = route.distanceKm;
    const durationMin = route.avgDurationMin;
    const n = rd.stops;
    const stopIds: number[] = [];

    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const base = lerp(rd.start, rd.end, t);
      // gentle curve + jitter
      const dx = rd.end.lng - rd.start.lng;
      const dy = rd.end.lat - rd.start.lat;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const curve = Math.sin(t * Math.PI) * 0.012;
      const lat = base.lat + nx * curve + (rng() - 0.5) * 0.008;
      const lng = base.lng + ny * curve + (rng() - 0.5) * 0.008;

      const code = `R${rd.routeNumber}-${String(k + 1).padStart(2, "0")}`;
      const name =
        k === 0
          ? rd.origin
          : k === n - 1
            ? rd.destination
            : LOCALITIES[(localityCursor++) % LOCALITIES.length];

      await db
        .insert(stops)
        .values({ code, name, latitude: lat, longitude: lng })
        .onConflictDoNothing();
      const stopRow = await db.select().from(stops).where(eq(stops.code, code)).limit(1);
      const stopId = stopRow[0].id;
      allStops.set(code, stopId);
      stopIds.push(stopId);
    }

    // route_stops
    for (let k = 0; k < stopIds.length; k++) {
      const offsetMin = Math.round((durationMin * k) / Math.max(1, stopIds.length - 1));
      await db
        .insert(routeStops)
        .values({
          routeId: route.id,
          stopId: stopIds[k],
          sequence: k,
          offsetMin,
        })
        .onConflictDoNothing();
    }
  }

  // 4. Drivers
  const driverIds: number[] = [];
  for (let i = 0; i < 100; i++) {
    const depot = depotRows[i % depotRows.length];
    const name = DRIVER_NAMES[i % DRIVER_NAMES.length] + (i >= DRIVER_NAMES.length ? ` ${Math.floor(i / DRIVER_NAMES.length) + 1}` : "");
    const status = i < 50 ? "on_duty" : i < 90 ? "available" : "off_duty";
    const rng = seededRandom(i * 31 + 7);
    const workingHours = Math.round(4 + rng() * 6);
    await db
      .insert(drivers)
      .values({
        name,
        employeeCode: `EMP-${String(1001 + i)}`,
        status,
        depotId: depot.id,
        workingHours,
      })
      .onConflictDoNothing();
    const dr = await db.select().from(drivers).where(eq(drivers.employeeCode, `EMP-${String(1001 + i)}`)).limit(1);
    driverIds.push(dr[0].id);
  }

  // 5. Buses
  const busIds: number[] = [];
  for (let i = 0; i < 50; i++) {
    const route = routeByNumber.get(ROUTE_DEFS[i % ROUTE_DEFS.length].routeNumber)!;
    const depot = depotRows[i % depotRows.length];
    const typeKey = BUS_TYPE_KEYS[i % BUS_TYPE_KEYS.length];
    const rng = seededRandom(i * 1009 + 13);
    const speedFactor = 0.85 + rng() * 0.3;
    const startOffsetSec = rng() * (route.avgDurationMin * 60);
    const rd = ROUTE_DEFS[i % ROUTE_DEFS.length];

    await db
      .insert(buses)
      .values({
        registration: `DTC-${String(1001 + i)}`,
        busType: typeKey,
        capacity: BUS_TYPES[typeKey],
        depotId: depot.id,
        status: "active",
        fuelLevel: Math.round(50 + rng() * 50),
        currentLat: rd.start.lat,
        currentLng: rd.start.lng,
        speedKmh: 0,
        occupancy: 0,
        assignedRouteId: route.id,
        driverId: driverIds[i],
        startOffsetSec,
        speedFactor,
      })
      .onConflictDoNothing();
    const b = await db.select().from(buses).where(eq(buses.registration, `DTC-${String(1001 + i)}`)).limit(1);
    busIds.push(b[0].id);
  }

  // 6. Schedules
  for (let i = 0; i < 50; i++) {
    const route = routeByNumber.get(ROUTE_DEFS[i % ROUTE_DEFS.length].routeNumber)!;
    const rng = seededRandom(i * 503 + 29);
    const departureMin = Math.round(360 + rng() * 480); // 06:00–14:00
    await db.insert(schedules).values({
      routeId: route.id,
      busId: busIds[i],
      driverId: driverIds[i],
      departureMin,
      status: "active",
    });
  }

  // 7. Demand (7 days × 24 hours per route)
  const demandValues: { routeId: number; hour: number; dayOfWeek: number; passengers: number }[] = [];
  for (const rd of ROUTE_DEFS) {
    const route = routeByNumber.get(rd.routeNumber)!;
    const rng = seededRandom(route.id * 104729 + 3);
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const passengers = Math.round(
          route.baseRidership * hourFactor(hour) * dayFactor(day) * (0.88 + rng() * 0.24),
        );
        demandValues.push({ routeId: route.id, hour, dayOfWeek: day, passengers });
      }
    }
  }
  await db.insert(demand).values(demandValues).onConflictDoNothing();

  // 8. One ambient traffic incident so the live view has motion immediately.
  const rt874 = routeByNumber.get("874")!;
  const existing = await db.select().from(incidents).limit(1);
  if (existing.length === 0) {
    await db.insert(incidents).values({
      routeId: rt874.id,
      type: "TRAFFIC",
      severity: "high",
      latitude: 28.59,
      longitude: 77.18,
      status: "active",
      description: "Heavy congestion reported between Dwarka and Dhaula Kuan.",
    });
  }
}

// ---------------------------------------------------------------------------
// Idempotent seeding guard used by API routes.
// ---------------------------------------------------------------------------
let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const existing = await db.select({ id: buses.id }).from(buses).limit(1);
      if (existing.length === 0) {
        await seed();
      }
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

// Allow direct execution: `npx tsx src/db/seed.ts`
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  seed()
    .then(() => {
      console.log("Seeded DTC dataset successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
