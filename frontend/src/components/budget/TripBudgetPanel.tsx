"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, TrendingUp } from "lucide-react";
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

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress-tabs";
import { formatCurrency } from "@/lib/utils";
import type { BudgetAnalyticsResponse } from "@/types";

const PIE_COLORS = ["#0d9488", "#0284c7", "#6366f1", "#f59e0b", "#e11d48", "#64748b"];

export function TripBudgetHeader({ analytics }: { analytics: BudgetAnalyticsResponse }) {
  const { summary } = analytics;
  const currency = summary.currency;

  const warningStyles =
    summary.warning_level === "exceeded"
      ? "border-rose-200 bg-rose-50 text-rose-800"
      : summary.warning_level === "caution"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-emerald-200 bg-emerald-50 text-emerald-800";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Trip Budget</p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {formatCurrency(summary.trip_budget, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Estimated</p>
            <p className="mt-1 text-lg font-bold text-sky-700">
              {formatCurrency(summary.total_estimated, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Actual</p>
            <p className="mt-1 text-lg font-bold text-teal-700">
              {formatCurrency(summary.total_actual, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Remaining Budget</p>
            <p
              className={`mt-1 text-lg font-bold ${
                summary.remaining_budget < 0 ? "text-rose-600" : "text-slate-900"
              }`}
            >
              {formatCurrency(summary.remaining_budget, currency)}
            </p>
          </CardContent>
        </Card>
        <Card className="col-span-2 lg:col-span-1">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Utilization</p>
              <span className="text-xs font-bold text-slate-800">
                {summary.budget_utilization.toFixed(1)}%
              </span>
            </div>
            <Progress
              className="mt-2.5"
              value={summary.budget_utilization}
              indicatorClassName={
                summary.is_over_budget
                  ? "bg-rose-600"
                  : summary.budget_utilization >= 80
                  ? "bg-amber-500"
                  : "bg-teal-600"
              }
            />
          </CardContent>
        </Card>
      </div>

      <div className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs font-medium ${warningStyles}`}>
        {summary.warning_level === "safe" ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <AlertTriangle className="h-4 w-4 shrink-0" />
        )}
        <span>{summary.warning_message}</span>
      </div>
    </div>
  );
}

export function TripBudgetCharts({ analytics }: { analytics: BudgetAnalyticsResponse }) {
  const { summary, category_breakdown, daily_expenses } = analytics;
  const currency = summary.currency;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-600" />
            Estimated vs Actual by Day
          </CardTitle>
          <CardDescription>Daily server-computed spending summary ({currency})</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {daily_expenses.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              No daily expense records yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily_expenses.map((d) => ({ ...d, label: `Day ${d.day_number}` }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Bar dataKey="estimated" name="Estimated" fill="#0284c7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="actual" name="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Category Expense Breakdown</CardTitle>
          <CardDescription>Estimated vs actual across expense categories</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
          <div className="h-56">
            {category_breakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No category expenses yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={category_breakdown}
                    dataKey="actual"
                    nameKey="category"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {category_breakdown.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="space-y-2">
            {category_breakdown.map((cat, idx) => (
              <div
                key={cat.category}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span className="font-medium capitalize text-slate-700">{cat.category}</span>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-900">
                    {formatCurrency(cat.actual, currency)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Est {formatCurrency(cat.estimated, currency)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
