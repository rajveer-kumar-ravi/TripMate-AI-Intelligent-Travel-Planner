"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress-tabs";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type { GlobalAnalyticsResponse } from "@/types";

const COLORS = ["#0d9488", "#0284c7", "#6366f1", "#f59e0b", "#e11d48", "#64748b"];

export default function BudgetAnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<GlobalAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    api
      .getGlobalAnalytics()
      .then(setData)
      .catch((err: any) => toast.error(err?.message || "Failed to load analytics"))
      .finally(() => setLoading(false));
  }, [user]);

  const currency = user?.default_currency || "USD";

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Budget Analytics</h1>
          <p className="text-sm text-slate-500">
            Authoritative server-side expense breakdown, estimated vs actual comparisons, and budget utilization.
          </p>
        </div>

        {loading || !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-white border border-slate-200" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">Total Planned Budget</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {formatCurrency(data.total_budget, currency)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">Total Estimated</p>
                  <p className="mt-1 text-xl font-bold text-sky-700">
                    {formatCurrency(data.total_estimated, currency)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">Total Actual Spending</p>
                  <p className="mt-1 text-xl font-bold text-teal-700">
                    {formatCurrency(data.total_actual, currency)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">Remaining Budget</p>
                  <p
                    className={`mt-1 text-xl font-bold ${
                      data.remaining_budget < 0 ? "text-rose-600" : "text-slate-900"
                    }`}
                  >
                    {formatCurrency(data.remaining_budget, currency)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Overall Utilization</span>
                    <span className="font-bold text-slate-800">{data.utilization.toFixed(1)}%</span>
                  </div>
                  <Progress
                    className="mt-3"
                    value={data.utilization}
                    indicatorClassName={
                      data.utilization > 100
                        ? "bg-rose-600"
                        : data.utilization >= 80
                        ? "bg-amber-500"
                        : "bg-teal-600"
                    }
                  />
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Estimated vs Actual by Trip</CardTitle>
                  <CardDescription>Compare planned budgets and real spending per trip</CardDescription>
                </CardHeader>
                <CardContent className="h-80">
                  {data.trip_comparisons.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      Create trips and log activities to view spending comparisons.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.trip_comparisons}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip />
                        <Bar dataKey="budget" name="Budget" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="estimated" name="Estimated" fill="#0284c7" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="actual" name="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Category Spending Distribution</CardTitle>
                  <CardDescription>Actual expenses grouped by category</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
                  <div className="h-64">
                    {data.category_breakdown.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        No categorized expenses yet.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.category_breakdown}
                            dataKey="actual"
                            nameKey="category"
                            innerRadius={50}
                            outerRadius={85}
                            paddingAngle={3}
                          >
                            {data.category_breakdown.map((_, idx) => (
                              <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  <div className="space-y-2">
                    {data.category_breakdown.map((c, idx) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                          />
                          <span className="font-medium capitalize text-slate-700">{c.category}</span>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-slate-900">
                            {formatCurrency(c.actual, currency)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Est {formatCurrency(c.estimated, currency)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Trip Budget Ledger</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-4">Trip</th>
                        <th className="py-2.5 px-4">Budget</th>
                        <th className="py-2.5 px-4">Estimated</th>
                        <th className="py-2.5 px-4">Actual</th>
                        <th className="py-2.5 pl-4">Utilization</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.trip_comparisons.map((t) => (
                        <tr key={t.trip_id} className="hover:bg-slate-50/60">
                          <td className="py-3 pr-4 font-semibold text-teal-700">
                            <Link href={`/trips/${t.trip_id}`} className="hover:underline">
                              {t.name}
                            </Link>
                          </td>
                          <td className="py-3 px-4">{formatCurrency(t.budget, t.currency)}</td>
                          <td className="py-3 px-4">{formatCurrency(t.estimated, t.currency)}</td>
                          <td className="py-3 px-4 font-semibold">{formatCurrency(t.actual, t.currency)}</td>
                          <td className="py-3 pl-4">
                            <span
                              className={`font-semibold ${
                                t.utilization > 100 ? "text-rose-600" : "text-slate-800"
                              }`}
                            >
                              {t.utilization.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
