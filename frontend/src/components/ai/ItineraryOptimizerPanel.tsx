"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Route, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type { OptimizePreviewResponse } from "@/types";

interface ItineraryOptimizerPanelProps {
  tripId: string;
  currency: string;
  onApplied: () => Promise<void>;
}

export function ItineraryOptimizerPanel({
  tripId,
  currency,
  onApplied,
}: ItineraryOptimizerPanelProps) {
  const [focus, setFocus] = useState("proximity");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<OptimizePreviewResponse | null>(null);

  const handleGeneratePreview = async () => {
    setLoading(true);
    try {
      const res = await api.optimizeItinerary({ trip_id: tripId, focus });
      setPreview(res);
      toast.success("Generated optimized itinerary preview. Review before applying.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to optimize itinerary");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmApply = async () => {
    if (!preview) return;
    setApplying(true);
    try {
      await api.applyOptimizedItinerary({
        trip_id: tripId,
        confirmed: true,
        optimized_days: preview.optimized_days,
      });
      toast.success("Optimized itinerary applied!");
      setPreview(null);
      await onApplied();
    } catch (err: any) {
      toast.error(err?.message || "Failed to apply itinerary");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Route className="h-5 w-5 text-teal-600" />
              AI Itinerary Optimizer
            </CardTitle>
            <CardDescription>
              Clusters nearby coordinates, resolves overlapping times, and previews an optimized schedule before replacing anything.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="proximity">Minimize Travel Distance</option>
              <option value="balanced">Balanced Pacing</option>
              <option value="budget">Budget Optimization</option>
            </select>
            <Button onClick={handleGeneratePreview} disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate Preview
            </Button>
          </div>
        </CardHeader>
      </Card>

      {preview && (
        <Card className="border-teal-200 bg-teal-50/20">
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Optimization Preview</CardTitle>
                <Badge>{preview.ai_provider === "gemini" ? "Gemini AI" : "Coordinate Optimizer"}</Badge>
              </div>
              <CardDescription className="mt-1">{preview.distance_notes}</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPreview(null)}>
                Discard Preview
              </Button>
              <Button onClick={handleConfirmApply} disabled={applying}>
                {applying && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm & Replace Itinerary
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                  <CheckCircle2 className="h-4 w-4" /> Optimization Highlights
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {preview.optimizations_summary.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertCircle className="h-4 w-4" /> Conflicts & Alternatives
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {preview.conflicts_detected.length === 0 ? (
                    <li>No time overlaps detected in your current plan.</li>
                  ) : (
                    preview.conflicts_detected.map((c, i) => <li key={i}>{c}</li>)
                  )}
                  {preview.alternative_suggestions.map((alt, i) => (
                    <li key={`alt-${i}`}>{alt}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-3">
              {preview.optimized_days.map((day) => (
                <div key={day.day_number} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge>Day {day.day_number}</Badge>
                      <span className="text-sm font-semibold text-slate-900">{day.title}</span>
                    </div>
                    <span className="text-xs text-slate-500">{day.rationale}</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {day.activities.map((act, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-teal-700">
                            {act.start_time}–{act.end_time}
                          </span>{" "}
                          <span className="font-medium text-slate-900">{act.title}</span>
                          {act.destination_name && (
                            <span className="text-slate-500"> • {act.destination_name}</span>
                          )}
                        </div>
                        <span className="font-medium text-slate-700">
                          {formatCurrency(act.estimated_cost, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
