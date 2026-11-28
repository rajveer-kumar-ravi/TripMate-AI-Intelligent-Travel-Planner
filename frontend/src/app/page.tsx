"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { TripFormModal } from "@/components/trips/TripFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress-tabs";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateRange } from "@/lib/utils";
import { api } from "@/services/api";
import type { DashboardSummary } from "@/types";

export default function OverviewDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setSummary(data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
  }, [user, loadDashboard]);

  const handleLoadDemoTrip = async () => {
    setSeedingDemo(true);
    try {
      await api.createDemoTrip();
      toast.success("Sample Kashmir Valley Escape added to your trips!");
      await loadDashboard();
    } catch (err: any) {
      toast.error(err?.message || "Failed to generate demo trip");
    } finally {
      setSeedingDemo(false);
    }
  };

  const currency = user?.default_currency || "USD";

  return (
    <AppShell onTripCreated={() => loadDashboard()}>
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Welcome Header */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
        >
          <div>
            <div className="flex items-center gap-2">
              <Badge>Overview</Badge>
              <span className="text-xs text-slate-400">Live MongoDB Analytics</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Welcome back, {user?.name?.split(" ")[0] || "Traveler"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track your itineraries, destinations, budgets, and AI recommendations in one workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" onClick={handleLoadDemoTrip} disabled={seedingDemo}>
              <Sparkles className="h-4 w-4 text-teal-600" />
              {seedingDemo ? "Loading Demo…" : "Load Kashmir Demo Trip"}
            </Button>
            <Button onClick={() => setCreateOpen(true)} size="lg" className="shadow-sm">
              <Plus className="h-4 w-4" />
              Create New Trip
            </Button>
          </div>
        </motion.div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-white border border-slate-200" />
            ))}
          </div>
        ) : summary ? (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Total Trips</span>
                    <Plane className="h-4 w-4 text-teal-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total_trips}</p>
                  <p className="mt-1 text-xs text-slate-400">All planned journeys</p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Upcoming Trips</span>
                    <Calendar className="h-4 w-4 text-sky-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary.upcoming_trips}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {summary.ongoing_trips} ongoing now
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Completed Trips</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary.completed_trips}</p>
                  <p className="mt-1 text-xs text-slate-400">Travel archive</p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Planned Budget</span>
                    <Wallet className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {formatCurrency(summary.total_planned_budget, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Est: {formatCurrency(summary.total_estimated_spending, currency)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Actual Spending</span>
                    <DollarSign className="h-4 w-4 text-teal-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {formatCurrency(summary.total_actual_spending, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">Server-calculated total</p>
                </CardContent>
              </Card>
            </div>

            {/* Chart + Upcoming Activities */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Budget vs Estimated vs Actual</CardTitle>
                    <CardDescription>Spending comparison across your trips</CardDescription>
                  </div>
                  <Link href="/analytics" className="text-xs font-semibold text-teal-600 hover:underline">
                    Full Analytics →
                  </Link>
                </CardHeader>
                <CardContent className="h-72">
                  {summary.budget_chart_data.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <p className="text-sm font-medium text-slate-600">No trip budget data yet</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Create a trip or load the Kashmir demo trip to inspect charts.
                      </p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.budget_chart_data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 12, fill: "#64748b" }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #e2e8f0",
                            boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                          }}
                        />
                        <Bar dataKey="budget" name="Trip Budget" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="estimated" name="Estimated" fill="#0284c7" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="actual" name="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Upcoming Activities</CardTitle>
                  <CardDescription>Next scheduled timeline stops</CardDescription>
                </CardHeader>
                <CardContent>
                  {summary.upcoming_activities.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No itinerary activities scheduled yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {summary.upcoming_activities.slice(0, 5).map((act) => (
                        <Link
                          key={act.id}
                          href={`/trips/${act.trip_id}`}
                          className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition-colors hover:bg-slate-100/80"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">{act.title}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                              <Clock className="h-3 w-3 text-teal-600" />
                              Day {act.day_number} • {act.start_time}–{act.end_time}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{act.trip_name}</p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-700">
                            {formatCurrency(act.estimated_cost, act.currency)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Recent Trips */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Recent Trips</h2>
                <Link
                  href="/trips"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline"
                >
                  View all trips <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {summary.recent_trips.length === 0 ? (
                <Card className="p-10 text-center">
                  <MapPin className="mx-auto h-10 w-10 text-teal-600/70" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">No trips yet</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Create your first itinerary or load the sample Kashmir Valley trip.
                  </p>
                  <div className="mt-5 flex justify-center gap-3">
                    <Button variant="outline" onClick={handleLoadDemoTrip} disabled={seedingDemo}>
                      Load Kashmir Demo
                    </Button>
                    <Button onClick={() => setCreateOpen(true)}>Create Trip</Button>
                  </div>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {summary.recent_trips.map((trip) => (
                    <Link key={trip.id} href={`/trips/${trip.id}`} className="group">
                      <Card className="overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md">
                        <div className="relative h-36 w-full bg-gradient-to-br from-teal-600 to-sky-700">
                          {trip.cover_image && (
                            <img
                              src={trip.cover_image}
                              alt={trip.name}
                              className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-105"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                          <div className="absolute left-3 top-3 flex gap-1.5">
                            <Badge variant="secondary" className="bg-white/90 text-slate-800 capitalize">
                              {trip.status}
                            </Badge>
                            {trip.is_demo && (
                              <Badge className="bg-teal-600 text-white border-none">Sample Demo</Badge>
                            )}
                          </div>
                          <div className="absolute bottom-3 left-3 right-3 text-white">
                            <h3 className="truncate text-base font-bold">{trip.name}</h3>
                            <p className="truncate text-xs text-slate-200">
                              {trip.primary_location || formatDateRange(trip.start_date, trip.end_date)}
                            </p>
                          </div>
                        </div>
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>{formatDateRange(trip.start_date, trip.end_date)}</span>
                            <span>
                              {trip.destinations_count} stops • {trip.days_count}d
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-500">Budget used</span>
                              <span className="font-semibold text-slate-800">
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
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      <TripFormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultCurrency={currency}
        onSaved={() => loadDashboard()}
      />
    </AppShell>
  );
}
