import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// DTC (Delhi Transport Corporation) decision-support & optimization schema
// ---------------------------------------------------------------------------

export const depots = pgTable("depots", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  capacity: integer("capacity").notNull(),
  spareBuses: integer("spare_buses").notNull().default(0),
});

export const routes = pgTable("routes", {
  id: serial("id").primaryKey(),
  routeNumber: text("route_number").notNull().unique(),
  name: text("name").notNull(),
  origin: text("origin").notNull(),
  destination: text("destination").notNull(),
  distanceKm: doublePrecision("distance_km").notNull(),
  avgDurationMin: integer("avg_duration_min").notNull(),
  baseRidership: integer("base_ridership").notNull(),
});

export const stops = pgTable("stops", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
});

export const routeStops = pgTable(
  "route_stops",
  {
    id: serial("id").primaryKey(),
    routeId: integer("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    stopId: integer("stop_id")
      .notNull()
      .references(() => stops.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    offsetMin: integer("offset_min").notNull(),
  },
  (t) => [
    index("route_stops_route_idx").on(t.routeId),
    uniqueIndex("route_stops_route_stop_uq").on(t.routeId, t.stopId),
  ],
);

export const buses = pgTable("buses", {
  id: serial("id").primaryKey(),
  registration: text("registration").notNull().unique(),
  busType: text("bus_type").notNull(),
  capacity: integer("capacity").notNull(),
  depotId: integer("depot_id")
    .notNull()
    .references(() => depots.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"),
  fuelLevel: doublePrecision("fuel_level").notNull().default(100),
  currentLat: doublePrecision("current_lat").notNull(),
  currentLng: doublePrecision("current_lng").notNull(),
  speedKmh: doublePrecision("speed_kmh").notNull().default(0),
  occupancy: integer("occupancy").notNull().default(0),
  assignedRouteId: integer("assigned_route_id").references(() => routes.id, {
    onDelete: "set null",
  }),
  driverId: integer("driver_id").references(() => drivers.id, {
    onDelete: "set null",
  }),
  // simulation-only fields (deterministic real-time movement)
  startOffsetSec: doublePrecision("start_offset_sec").notNull().default(0),
  speedFactor: doublePrecision("speed_factor").notNull().default(1),
});

export const drivers = pgTable("drivers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  employeeCode: text("employee_code").notNull().unique(),
  status: text("status").notNull().default("available"),
  depotId: integer("depot_id")
    .notNull()
    .references(() => depots.id, { onDelete: "cascade" }),
  workingHours: integer("working_hours").notNull().default(0),
});

export const schedules = pgTable(
  "schedules",
  {
    id: serial("id").primaryKey(),
    routeId: integer("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    busId: integer("bus_id")
      .notNull()
      .references(() => buses.id, { onDelete: "cascade" }),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    departureMin: integer("departure_min").notNull(),
    status: text("status").notNull().default("scheduled"),
  },
  (t) => [index("schedules_route_idx").on(t.routeId)],
);

export const demand = pgTable(
  "demand",
  {
    id: serial("id").primaryKey(),
    routeId: integer("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    hour: integer("hour").notNull(),
    dayOfWeek: integer("day_of_week").notNull(),
    passengers: integer("passengers").notNull(),
  },
  (t) => [
    index("demand_route_idx").on(t.routeId),
    uniqueIndex("demand_route_hour_day_uq").on(t.routeId, t.hour, t.dayOfWeek),
  ],
);

export const incidents = pgTable("incidents", {
  id: serial("id").primaryKey(),
  busId: integer("bus_id").references(() => buses.id, { onDelete: "set null" }),
  routeId: integer("route_id").references(() => routes.id, {
    onDelete: "set null",
  }),
  type: text("type").notNull(), // BREAKDOWN | TRAFFIC | SURGE
  severity: text("severity").notNull().default("medium"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  status: text("status").notNull().default("active"),
  description: text("description"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Convenience type exports
export type Depot = typeof depots.$inferSelect;
export type Route = typeof routes.$inferSelect;
export type Stop = typeof stops.$inferSelect;
export type RouteStop = typeof routeStops.$inferSelect;
export type Bus = typeof buses.$inferSelect;
export type Driver = typeof drivers.$inferSelect;
export type Schedule = typeof schedules.$inferSelect;
export type Demand = typeof demand.$inferSelect;
export type Incident = typeof incidents.$inferSelect;
