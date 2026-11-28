"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Compass, MapPin, Navigation, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { CATEGORY_COLORS, formatCurrency } from "@/lib/utils";
import type { Destination } from "@/types";

interface TripMapProps {
  destinations: Destination[];
  selectedDestinationId: string | null;
  onSelectDestination: (destination: Destination) => void;
  currency?: string;
  heightClass?: string;
}

const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

function createCategoryIcon(category: string, isSelected: boolean): L.DivIcon {
  const color = CATEGORY_COLORS[category.toLowerCase()] || "#0d9488";
  const size = isSelected ? 34 : 26;
  const ring = isSelected ? "box-shadow:0 0 0 4px rgba(13,148,136,0.28),0 4px 12px rgba(15,23,42,0.25);" : "box-shadow:0 2px 8px rgba(15,23,42,0.22);";
  const label = (category || "A").slice(0, 1).toUpperCase();

  return L.divIcon({
    className: "tripmate-custom-marker",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${isSelected ? 13 : 11}px;${ring}">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function FitBoundsController({
  destinations,
  selectedDestinationId,
}: {
  destinations: Destination[];
  selectedDestinationId: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (destinations.length === 0) return;
    if (selectedDestinationId) {
      const target = destinations.find((d) => d.id === selectedDestinationId);
      if (target) {
        map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 12), {
          duration: 0.6,
        });
        return;
      }
    }
    if (destinations.length === 1) {
      map.setView([destinations[0].latitude, destinations[0].longitude], 12);
      return;
    }
    const bounds = L.latLngBounds(
      destinations.map((d) => [d.latitude, d.longitude] as [number, number])
    );
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13 });
  }, [destinations, selectedDestinationId, map]);

  return null;
}

function GoogleTripMap({
  destinations,
  selectedDestinationId,
  onSelectDestination,
  onErrorFallback,
}: {
  destinations: Destination[];
  selectedDestinationId: string | null;
  onSelectDestination: (d: Destination) => void;
  onErrorFallback: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    const w = window as any;

    const initGoogle = () => {
      if (cancelled || !containerRef.current || !w.google?.maps) return;
      if (!mapRef.current) {
        mapRef.current = new w.google.maps.Map(containerRef.current, {
          center: { lat: 34.0837, lng: 74.7973 },
          zoom: 9,
          mapTypeControl: false,
          streetViewControl: false,
        });
      }
      const map = mapRef.current;
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];

      const bounds = new w.google.maps.LatLngBounds();
      const infoWindow = new w.google.maps.InfoWindow();

      destinations.forEach((dest) => {
        const pos = { lat: dest.latitude, lng: dest.longitude };
        bounds.extend(pos);
        const marker = new w.google.maps.Marker({
          position: pos,
          map,
          title: dest.name,
        });
        marker.addListener("click", () => {
          onSelectDestination(dest);
          infoWindow.setContent(
            `<div style="font-family:sans-serif;max-width:220px;"><strong>${dest.name}</strong><br/><span style="font-size:12px;color:#475569;">${dest.category} • ${dest.address}</span></div>`
          );
          infoWindow.open(map, marker);
        });
        markersRef.current.push(marker);
      });

      if (selectedDestinationId) {
        const sel = destinations.find((d) => d.id === selectedDestinationId);
        if (sel) {
          map.panTo({ lat: sel.latitude, lng: sel.longitude });
          map.setZoom(13);
          return;
        }
      }
      if (destinations.length === 1) {
        map.setCenter({ lat: destinations[0].latitude, lng: destinations[0].longitude });
        map.setZoom(12);
      } else if (destinations.length > 1) {
        map.fitBounds(bounds);
      }
    };

    if (w.google?.maps) {
      initGoogle();
    } else {
      const scriptId = "tripmate-google-maps-sdk";
      let script = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = scriptId;
        script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_KEY}`;
        script.async = true;
        script.onerror = () => onErrorFallback();
        script.onload = initGoogle;
        document.head.appendChild(script);
      } else {
        script.addEventListener("load", initGoogle);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [destinations, selectedDestinationId, onSelectDestination, onErrorFallback]);

  return <div ref={containerRef} className="h-full w-full" />;
}

export function TripMap({
  destinations,
  selectedDestinationId,
  onSelectDestination,
  currency = "USD",
  heightClass = "h-[460px]",
}: TripMapProps) {
  const [googleFailed, setGoogleFailed] = useState(false);
  const useGoogle = Boolean(GOOGLE_MAPS_KEY) && !googleFailed;

  const defaultCenter: [number, number] = useMemo(() => {
    if (destinations.length > 0) {
      return [destinations[0].latitude, destinations[0].longitude];
    }
    return [34.0837, 74.7973]; // Srinagar fallback center when empty
  }, [destinations]);

  const categoriesPresent = useMemo(
    () => Array.from(new Set(destinations.map((d) => d.category.toLowerCase()))),
    [destinations]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-teal-600" />
          <span className="text-sm font-semibold text-slate-900">
            Interactive Destination Map
          </span>
          <Badge variant="secondary" className="text-[11px]">
            {destinations.length} pinned
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {categoriesPresent.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-600 border border-slate-200/70"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: CATEGORY_COLORS[cat] || "#0d9488" }}
              />
              {cat}
            </span>
          ))}
          <Badge variant={useGoogle ? "success" : "info"} className="text-[11px]">
            <Compass className="mr-1 h-3 w-3" />
            {useGoogle ? "Google Maps" : "OpenStreetMap (Leaflet)"}
          </Badge>
        </div>
      </div>

      <div className={`relative w-full ${heightClass}`}>
        {destinations.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center bg-slate-900/5">
            <div className="rounded-xl border border-slate-200 bg-white/95 px-5 py-4 text-center shadow-md backdrop-blur-sm">
              <MapPin className="mx-auto h-6 w-6 text-teal-600" />
              <p className="mt-1.5 text-sm font-semibold text-slate-800">
                No destinations pinned yet
              </p>
              <p className="text-xs text-slate-500">
                Search and add a destination below to visualize it on the map.
              </p>
            </div>
          </div>
        )}

        {useGoogle ? (
          <GoogleTripMap
            destinations={destinations}
            selectedDestinationId={selectedDestinationId}
            onSelectDestination={onSelectDestination}
            onErrorFallback={() => setGoogleFailed(true)}
          />
        ) : (
          <MapContainer
            center={defaultCenter}
            zoom={10}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBoundsController
              destinations={destinations}
              selectedDestinationId={selectedDestinationId}
            />
            {destinations.map((dest) => {
              const isSelected = dest.id === selectedDestinationId;
              return (
                <Marker
                  key={dest.id}
                  position={[dest.latitude, dest.longitude]}
                  icon={createCategoryIcon(dest.category, isSelected)}
                  eventHandlers={{
                    click: () => onSelectDestination(dest),
                  }}
                >
                  <Popup>
                    <div className="min-w-[190px] space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-semibold text-slate-900 text-sm leading-snug">
                          {dest.name}
                        </h4>
                        <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-teal-700">
                          {dest.category}
                        </span>
                      </div>
                      {dest.address && (
                        <p className="text-xs text-slate-500 leading-snug">{dest.address}</p>
                      )}
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="font-medium text-slate-700">
                          Est: {formatCurrency(dest.estimated_expense, currency)}
                        </span>
                        {(dest.user_rating || dest.rating) && (
                          <span className="flex items-center gap-0.5 font-medium text-amber-600">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {dest.user_rating || dest.rating}
                          </span>
                        )}
                      </div>
                      {dest.notes && (
                        <p className="border-t border-slate-100 pt-1 text-[11px] text-slate-600">
                          {dest.notes}
                        </p>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        )}
      </div>
    </div>
  );
}
