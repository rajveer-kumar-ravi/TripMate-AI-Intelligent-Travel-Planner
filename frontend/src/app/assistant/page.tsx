"use client";

import React, { useCallback, useEffect, useState } from "react";
import { TripAssistantPanel } from "@/components/ai/TripAssistantPanel";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { ItineraryDay, Trip } from "@/types";

export default function AssistantPage() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [days, setDays] = useState<ItineraryDay[]>([]);

  useEffect(() => {
    if (!user) return;
    api.getTrips().then((list) => {
      setTrips(list);
      if (list.length > 0) setSelectedTripId(list[0].id);
    });
  }, [user]);

  const loadDays = useCallback(async () => {
    if (!selectedTripId) {
      setDays([]);
      return;
    }
    try {
      const itin = await api.getItinerary(selectedTripId);
      setDays(itin.days);
    } catch {
      setDays([]);
    }
  }, [selectedTripId]);

  useEffect(() => {
    loadDays();
  }, [loadDays]);

  const activeTrip = trips.find((t) => t.id === selectedTripId);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Travel Assistant
            </h1>
            <p className="text-sm text-slate-500">
              Conversational Gemini travel concierge with persistent MongoDB chat history and one-click itinerary additions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Trip Context:</span>
            <select
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">General Travel Advice</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <TripAssistantPanel
          tripId={selectedTripId || undefined}
          currency={activeTrip?.currency || user?.default_currency || "USD"}
          days={days}
          onAddedToTrip={loadDays}
        />
      </div>
    </AppShell>
  );
}
