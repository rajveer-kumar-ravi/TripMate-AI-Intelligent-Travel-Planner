"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Compass, Loader2, MapPin, Plus, Search, Star } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { Destination, PlaceSearchResult, Trip } from "@/types";

const TripMap = dynamic(
  () => import("@/components/map/TripMap").then((mod) => mod.TripMap),
  { ssr: false }
);

function ExploreContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "Kashmir";
  const { user } = useAuth();

  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [provider, setProvider] = useState("");
  const [searching, setSearching] = useState(false);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [targetTripId, setTargetTripId] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setSearching(true);
    try {
      const res = await api.searchPlaces(q.trim(), 9);
      setResults(res.results);
      setProvider(res.provider);
    } catch (err: any) {
      toast.error(err?.message || "Failed to search places");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    api.getTrips().then((list) => {
      setTrips(list);
      if (list.length > 0) setTargetTripId(list[0].id);
    });
    runSearch(initialQ);
  }, [user, initialQ, runSearch]);

  const handleAddToTrip = async (place: PlaceSearchResult) => {
    if (!targetTripId) {
      toast.error("Create a trip first to add destinations.");
      return;
    }
    try {
      await api.addDestination(targetTripId, {
        name: place.name,
        address: place.address,
        latitude: place.latitude,
        longitude: place.longitude,
        category: place.category,
        rating: place.rating,
        photo_url: place.photo_url,
        external_place_id: place.place_id,
        source: place.provider,
      });
      toast.success(`Added "${place.name}" to trip!`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to add destination");
    }
  };

  const mapDestinations: Destination[] = results.map((r) => ({
    id: r.place_id,
    trip_id: targetTripId || "explore",
    user_id: user?.id || "",
    name: r.name,
    address: r.address,
    latitude: r.latitude,
    longitude: r.longitude,
    category: r.category,
    rating: r.rating,
    user_rating: null,
    notes: "",
    estimated_expense: 0,
    photo_url: r.photo_url,
    external_place_id: r.place_id,
    source: r.provider,
    created_at: "",
    updated_at: "",
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Explore Destinations
          </h1>
          <p className="text-sm text-slate-500">
            Discover cities, natural landmarks, and attractions, preview coordinates, and pin them to your trips.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Add to trip:</span>
          <select
            value={targetTripId}
            onChange={(e) => setTargetTripId(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            {trips.length === 0 ? (
              <option value="">No trips created</option>
            ) : (
              trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(query);
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cities, landmarks, restaurants (e.g. Srinagar, Paris, Tokyo)…"
            className="pl-9"
          />
        </div>
        <Button type="submit" disabled={searching}>
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
          Search Places
        </Button>
      </form>

      <TripMap
        destinations={mapDestinations}
        selectedDestinationId={selectedId}
        onSelectDestination={(d) => setSelectedId(d.id)}
        heightClass="h-[380px]"
      />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Search Results ({results.length})
          </h2>
          {provider && <Badge variant="secondary">Source: {provider}</Badge>}
        </div>

        {results.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            Search for a city or landmark to explore destinations.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {results.map((place) => (
              <Card
                key={place.place_id}
                onClick={() => setSelectedId(place.place_id)}
                className={`cursor-pointer transition-all ${
                  selectedId === place.place_id ? "ring-2 ring-teal-500" : "hover:shadow-sm"
                }`}
              >
                <CardContent className="p-4 flex flex-col justify-between h-full space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{place.name}</h3>
                      <Badge className="capitalize shrink-0">{place.category}</Badge>
                    </div>
                    <p className="line-clamp-2 text-xs text-slate-500">{place.address}</p>
                    <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1 font-mono">
                        <MapPin className="h-3 w-3 text-teal-600" />
                        {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                      </span>
                      {place.rating && (
                        <span className="flex items-center gap-0.5 font-semibold text-amber-600">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {place.rating}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToTrip(place);
                    }}
                    disabled={!targetTripId}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add to Selected Trip
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading explorer…</div>}>
        <ExploreContent />
      </Suspense>
    </AppShell>
  );
}
