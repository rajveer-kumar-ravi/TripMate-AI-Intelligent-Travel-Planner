"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Edit2, MapPin, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { TripFormModal } from "@/components/trips/TripFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress-tabs";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateRange } from "@/lib/utils";
import { api } from "@/services/api";
import type { Trip } from "@/types";

export default function MyTripsPage() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);

  const loadTrips = useCallback(async () => {
    try {
      const data = await api.getTrips(search);
      setTrips(data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load trips");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    if (user) loadTrips();
  }, [user, loadTrips]);

  const handleDelete = async (tripId: string, name: string) => {
    if (!confirm(`Delete "${name}" and all its destinations and itinerary?`)) return;
    try {
      await api.deleteTrip(tripId);
      toast.success("Trip deleted");
      await loadTrips();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete trip");
    }
  };

  const handleLoadDemo = async () => {
    try {
      await api.createDemoTrip();
      toast.success("Kashmir demo trip added!");
      await loadTrips();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add demo trip");
    }
  };

  const filtered = trips.filter((t) => statusFilter === "all" || t.status === statusFilter);

  return (
    <AppShell onTripCreated={() => loadTrips()}>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Trips</h1>
            <p className="text-sm text-slate-500">
              Manage all your upcoming, ongoing, and completed travel plans.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleLoadDemo}>
              <Sparkles className="h-4 w-4 text-teal-600" />
              Add Kashmir Sample
            </Button>
            <Button
              onClick={() => {
                setEditingTrip(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> New Trip
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter trips by name or location…"
              className="pl-9"
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {["all", "upcoming", "ongoing", "completed"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === st
                    ? "bg-teal-600 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-xl bg-white border border-slate-200" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-12 text-center">
            <MapPin className="mx-auto h-10 w-10 text-teal-600/70" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">No matching trips</h3>
            <p className="mt-1 text-sm text-slate-500">
              Create a new trip or adjust your filter criteria.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((trip) => (
              <Card key={trip.id} className="overflow-hidden flex flex-col justify-between">
                <div>
                  <Link href={`/trips/${trip.id}`} className="block relative h-40 bg-gradient-to-br from-teal-600 to-sky-700">
                    {trip.cover_image && (
                      <img
                        src={trip.cover_image}
                        alt={trip.name}
                        className="h-full w-full object-cover opacity-90 hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    <div className="absolute left-3 top-3 flex gap-1.5">
                      <Badge variant="secondary" className="bg-white/90 capitalize">
                        {trip.status}
                      </Badge>
                      {trip.is_demo && (
                        <Badge className="bg-teal-600 text-white border-none">Sample Demo</Badge>
                      )}
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <h3 className="truncate text-base font-bold">{trip.name}</h3>
                      <p className="truncate text-xs text-slate-200">
                        {trip.primary_location || "Custom Itinerary"}
                      </p>
                    </div>
                  </Link>

                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDateRange(trip.start_date, trip.end_date)}
                      </span>
                      <span>
                        {trip.destinations_count} stops • {trip.days_count}d
                      </span>
                    </div>

                    {trip.description && (
                      <p className="line-clamp-2 text-xs text-slate-600">{trip.description}</p>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Actual vs Budget</span>
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(trip.total_actual, trip.currency)} /{" "}
                          {formatCurrency(trip.budget, trip.currency)}
                        </span>
                      </div>
                      <Progress
                        value={trip.budget_utilization}
                        indicatorClassName={
                          trip.budget_utilization > 100
                            ? "bg-rose-600"
                            : trip.budget_utilization >= 80
                            ? "bg-amber-500"
                            : "bg-teal-600"
                        }
                      />
                    </div>
                  </CardContent>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
                  <Link
                    href={`/trips/${trip.id}`}
                    className="text-xs font-semibold text-teal-600 hover:underline"
                  >
                    Open Planner →
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTrip(trip);
                        setModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-teal-700"
                      title="Edit trip"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(trip.id, trip.name)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete trip"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <TripFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        existingTrip={editingTrip}
        defaultCurrency={user?.default_currency}
        onSaved={() => loadTrips()}
      />
    </AppShell>
  );
}
