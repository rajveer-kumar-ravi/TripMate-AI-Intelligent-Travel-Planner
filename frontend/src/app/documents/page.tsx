"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { DocumentVaultPanel } from "@/components/documents/DocumentVaultPanel";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { TravelDocument, Trip } from "@/types";

export default function DocumentsPage() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<TravelDocument[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [filterTripId, setFilterTripId] = useState("");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [docs, tripList] = await Promise.all([
        api.getAllDocuments(filterTripId || undefined),
        api.getTrips(),
      ]);
      setDocuments(docs);
      setTrips(tripList);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, [filterTripId]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Travel Document Vault
            </h1>
            <p className="text-sm text-slate-500">
              Securely store flight tickets, hotel bookings, train/bus passes, and identity documents.
            </p>
          </div>
          <select
            value={filterTripId}
            onChange={(e) => setFilterTripId(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">All Trips</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded-xl bg-white border border-slate-200" />
        ) : (
          <DocumentVaultPanel documents={documents} trips={trips} onRefresh={loadData} />
        )}
      </div>
    </AppShell>
  );
}
