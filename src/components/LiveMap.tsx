"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LiveBus } from "@/lib/types";

export interface MapRoute {
  id: number;
  routeNumber: string;
  points: { lat: number; lng: number }[];
}
export interface MapDepot {
  id: number;
  name: string;
  lat: number;
  lng: number;
}

export default function LiveMap({
  buses,
  routes,
  depots,
  className,
}: {
  buses: LiveBus[];
  routes?: MapRoute[];
  depots?: MapDepot[];
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: [28.6, 77.2], zoom: 11, zoomControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    overlayRef.current = L.layerGroup().addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setReady(true);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  // Draw static overlays (routes + depots) once
  useEffect(() => {
    if (!ready || !overlayRef.current) return;
    overlayRef.current.clearLayers();
    if (routes) {
      for (const r of routes) {
        L.polyline(
          r.points.map((p) => [p.lat, p.lng] as [number, number]),
          { color: "#94a3b8", weight: 2, opacity: 0.5 },
        ).addTo(overlayRef.current);
      }
    }
    if (depots) {
      for (const d of depots) {
        L.circleMarker([d.lat, d.lng], {
          radius: 7,
          color: "#1e293b",
          fillColor: "#1e293b",
          fillOpacity: 1,
          weight: 1,
        })
          .addTo(overlayRef.current)
          .bindTooltip(`🏭 ${d.name} depot`);
      }
    }
  }, [ready, routes, depots]);

  // Animate buses
  useEffect(() => {
    if (!ready || !layerRef.current) return;
    layerRef.current.clearLayers();
    for (const b of buses) {
      const color =
        b.status === "broken"
          ? "#e11d48"
          : b.delayMin >= 9
            ? "#f59e0b"
            : "#10b981";
      L.circleMarker([b.lat, b.lng], {
        radius: b.status === "broken" ? 8 : 6,
        color: "#ffffff",
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .addTo(layerRef.current)
        .bindTooltip(
          `<b>${b.routeNumber}</b> · ${b.bus.registration}<br/>${b.bus.busType} · ${b.speed} km/h · ${b.occupancy}% full`,
          { direction: "top" },
        );
    }
  }, [ready, buses]);

  return <div ref={containerRef} className={className} />;
}
