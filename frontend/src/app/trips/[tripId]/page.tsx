"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import {
  Bot,
  Calendar,
  Compass,
  Edit2,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Route,
  Search,
  Star,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { ItineraryOptimizerPanel } from "@/components/ai/ItineraryOptimizerPanel";
import { TripAssistantPanel } from "@/components/ai/TripAssistantPanel";
import { TripBudgetCharts, TripBudgetHeader } from "@/components/budget/TripBudgetPanel";
import { DocumentVaultPanel } from "@/components/documents/DocumentVaultPanel";
import { ItineraryTimeline } from "@/components/itinerary/ItineraryTimeline";
import { AppShell } from "@/components/layout/AppShell";
import { TripFormModal } from "@/components/trips/TripFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/progress-tabs";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateRange } from "@/lib/utils";
import { api } from "@/services/api";
import type {
  BudgetAnalyticsResponse,
  Destination,
  ItineraryDay,
  PlaceSearchResult,
  TravelDocument,
  Trip,
} from "@/types";

const TripMap = dynamic(
  () => import("@/components/map/TripMap").then((mod) => mod.TripMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
        Loading interactive map…
      </div>
    ),
  }
);

export default function TripDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const tripId = String(params?.tripId || "");

  const [trip, setTrip] = useState<Trip | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [analytics, setAnalytics] = useState<BudgetAnalyticsResponse | null>(null);
  const [documents, setDocuments] = useState<TravelDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDestId, setSelectedDestId] = useState<string | null>(null);
  const [editTripOpen, setEditTripOpen] = useState(false);

  // Place search & manual destination modal
  const [placeQuery, setPlaceQuery] = useState("");
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searchProvider, setSearchProvider] = useState("");

  // Edit/Add Destination modal
  const [destModalOpen, setDestModalOpen] = useState(false);
  const [editingDest, setEditingDest] = useState<Destination | null>(null);
  const [dName, setDName] = useState("");
  const [dAddress, setDAddress] = useState("");
  const [dLat, setDLat] = useState("34.1106");
  const [dLng, setDLng] = useState("74.8683");
  const [dCategory, setDCategory] = useState("attraction");
  const [dExpense, setDExpense] = useState("0");
  const [dRating, setDRating] = useState("4.5");
  const [dNotes, setDNotes] = useState("");

  const loadAll = useCallback(async () => {
    if (!tripId) return;
    try {
      const [t, dests, itin, budAnalytics, docs] = await Promise.all([
        api.getTrip(tripId),
        api.getDestinations(tripId),
        api.getItinerary(tripId),
        api.getTripAnalytics(tripId),
        api.getTripDocuments(tripId),
      ]);
      setTrip(t);
      setDestinations(dests);
      setDays(itin.days);
      setAnalytics(budAnalytics);
      setDocuments(docs);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load trip");
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    if (user && tripId) {
      loadAll();
    }
  }, [user, tripId, loadAll]);

  const handleSearchPlaces = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setSearchingPlaces(true);
    try {
      const res = await api.searchPlaces(placeQuery.trim(), 6);
      setSearchResults(res.results);
      setSearchProvider(res.provider);
      if (res.results.length === 0) {
        toast.info("No matching places found. Try a broader query or add coordinates manually.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Place search failed");
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleAddPlaceFromSearch = async (place: PlaceSearchResult) => {
    try {
      const added = await api.addDestination(tripId, {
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
      toast.success(`Added "${added.name}" to trip`);
      setSelectedDestId(added.id);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add destination");
    }
  };

  const openDestModal = (dest?: Destination) => {
    if (dest) {
      setEditingDest(dest);
      setDName(dest.name);
      setDAddress(dest.address || "");
      setDLat(String(dest.latitude));
      setDLng(String(dest.longitude));
      setDCategory(dest.category || "attraction");
      setDExpense(String(dest.estimated_expense || 0));
      setDRating(dest.user_rating ? String(dest.user_rating) : "");
      setDNotes(dest.notes || "");
    } else {
      setEditingDest(null);
      setDName("");
      setDAddress("");
      setDLat("34.1106");
      setDLng("74.8683");
      setDCategory("attraction");
      setDExpense("0");
      setDRating("4.5");
      setDNotes("");
    }
    setDestModalOpen(true);
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: dName.trim(),
        address: dAddress.trim(),
        latitude: Number(dLat),
        longitude: Number(dLng),
        category: dCategory,
        estimated_expense: Math.max(0, Number(dExpense) || 0),
        user_rating: dRating ? Math.min(5, Math.max(0, Number(dRating))) : null,
        notes: dNotes.trim(),
      };
      if (editingDest) {
        await api.updateDestination(editingDest.id, payload);
        toast.success("Destination updated");
      } else {
        const added = await api.addDestination(tripId, { ...payload, source: "manual" });
        setSelectedDestId(added.id);
        toast.success("Destination added");
      }
      setDestModalOpen(false);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save destination");
    }
  };

  const handleRemoveDestination = async (destId: string) => {
    try {
      await api.deleteDestination(destId);
      if (selectedDestId === destId) setSelectedDestId(null);
      toast.success("Destination removed");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove destination");
    }
  };

  const handleDeleteTrip = async () => {
    if (!trip || !confirm(`Delete "${trip.name}" permanently?`)) return;
    try {
      await api.deleteTrip(trip.id);
      toast.success("Trip deleted");
      router.push("/trips");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete trip");
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      </AppShell>
    );
  }

  if (!trip) {
    return (
      <AppShell>
        <Card className="p-10 text-center">
          <p className="text-base font-semibold text-slate-800">Trip not found</p>
          <Button className="mt-4" onClick={() => router.push("/trips")}>
            Back to My Trips
          </Button>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Trip Header Banner */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="relative h-44 bg-gradient-to-r from-slate-900 via-teal-900 to-sky-900">
            {trip.cover_image && (
              <img
                src={trip.cover_image}
                alt={trip.name}
                className="h-full w-full object-cover opacity-55"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />

            <div className="absolute right-4 top-4 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditTripOpen(true)}>
                <Edit2 className="h-3.5 w-3.5" /> Edit Trip
              </Button>
              <Button size="sm" variant="destructive" onClick={handleDeleteTrip}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="absolute bottom-4 left-5 right-5 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-teal-500 text-white border-none capitalize">{trip.status}</Badge>
                {trip.is_demo && (
                  <Badge variant="secondary" className="bg-white/90 text-slate-900">
                    Sample Demo Data
                  </Badge>
                )}
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{trip.name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-200">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDateRange(trip.start_date, trip.end_date)}
                </span>
                {trip.primary_location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {trip.primary_location}
                  </span>
                )}
                {trip.companions.length > 0 && (
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {trip.companions.join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(trip.description || trip.preferences.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100">
              <p className="text-xs text-slate-600 max-w-2xl">{trip.description}</p>
              <div className="flex flex-wrap gap-1.5">
                {trip.preferences.map((pref) => (
                  <Badge key={pref} variant="secondary">
                    {pref}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mandatory Authoritative Server-Side Budget Summary */}
        {analytics && <TripBudgetHeader analytics={analytics} />}

        {/* Main Workspace Tabs */}
        <Tabs defaultValue="destinations" className="w-full">
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="destinations" className="gap-1.5">
              <Compass className="h-4 w-4" /> Map & Destinations ({destinations.length})
            </TabsTrigger>
            <TabsTrigger value="itinerary" className="gap-1.5">
              <Calendar className="h-4 w-4" /> Itinerary ({days.length}d)
            </TabsTrigger>
            <TabsTrigger value="budget" className="gap-1.5">
              <Wallet className="h-4 w-4" /> Budget Analytics
            </TabsTrigger>
            <TabsTrigger value="assistant" className="gap-1.5">
              <Bot className="h-4 w-4" /> AI Assistant
            </TabsTrigger>
            <TabsTrigger value="optimizer" className="gap-1.5">
              <Route className="h-4 w-4" /> AI Optimizer
            </TabsTrigger>
            <TabsTrigger value="documents" className="gap-1.5">
              <FileText className="h-4 w-4" /> Documents ({documents.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Interactive Map + Destination Search + Cards */}
          <TabsContent value="destinations" className="space-y-6">
            <TripMap
              destinations={destinations}
              selectedDestinationId={selectedDestId}
              onSelectDestination={(dest) => setSelectedDestId(dest.id)}
              currency={trip.currency}
            />

            {/* Search & Add Destinations */}
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Discover & Add Destinations
                    </h3>
                    <p className="text-xs text-slate-500">
                      Search cities, landmarks, or restaurants via Google Places / OpenStreetMap Nominatim, or add coordinates manually.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openDestModal()}>
                    <Plus className="h-4 w-4" /> Add Custom Pin
                  </Button>
                </div>

                <form onSubmit={handleSearchPlaces} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      placeholder="Search places (e.g. Dal Lake, Gulmarg, Eiffel Tower, Tokyo)…"
                      className="pl-9"
                    />
                  </div>
                  <Button type="submit" disabled={searchingPlaces}>
                    {searchingPlaces ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
                  </Button>
                </form>

                {searchResults.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Results ({searchResults.length})</span>
                      <Badge variant="secondary" className="text-[11px]">
                        Provider: {searchProvider}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {searchResults.map((place) => (
                        <div
                          key={place.place_id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-sm font-semibold text-slate-900">{place.name}</h4>
                              <Badge variant="secondary" className="capitalize text-[10px]">
                                {place.category}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{place.address}</p>
                            <p className="mt-1 text-[11px] font-mono text-slate-400">
                              {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                              {place.rating ? ` • ★ ${place.rating}` : ""}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            className="mt-3 w-full"
                            onClick={() => handleAddPlaceFromSearch(place)}
                          >
                            <Plus className="h-3.5 w-3.5" /> Add to Trip Map
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Saved Destination Cards (Bidirectionally synced with map) */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {destinations.map((dest) => {
                const isSelected = dest.id === selectedDestId;
                return (
                  <Card
                    key={dest.id}
                    onClick={() => setSelectedDestId(dest.id)}
                    className={`cursor-pointer transition-all ${
                      isSelected
                        ? "ring-2 ring-teal-500 border-teal-500 shadow-md"
                        : "hover:border-slate-300 hover:shadow-sm"
                    }`}
                  >
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{dest.name}</h4>
                          <p className="line-clamp-1 text-xs text-slate-500">{dest.address}</p>
                        </div>
                        <Badge className="capitalize shrink-0">{dest.category}</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="font-mono text-[11px] text-slate-400">
                          {dest.latitude.toFixed(4)}, {dest.longitude.toFixed(4)}
                        </span>
                        {(dest.user_rating || dest.rating) && (
                          <span className="flex items-center gap-1 font-semibold text-amber-600">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {dest.user_rating || dest.rating}
                          </span>
                        )}
                        <span className="font-semibold text-teal-700">
                          Est: {formatCurrency(dest.estimated_expense, trip.currency)}
                        </span>
                      </div>

                      {dest.notes && (
                        <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
                          {dest.notes}
                        </p>
                      )}

                      <div
                        className="flex justify-end gap-1 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button size="sm" variant="ghost" onClick={() => openDestModal(dest)}>
                          <Edit2 className="h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => handleRemoveDestination(dest.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* TAB 2: Chronological Itinerary */}
          <TabsContent value="itinerary">
            <ItineraryTimeline
              tripId={trip.id}
              currency={trip.currency}
              days={days}
              destinations={destinations}
              onRefresh={loadAll}
            />
          </TabsContent>

          {/* TAB 3: Budget Analytics */}
          <TabsContent value="budget">
            {analytics && <TripBudgetCharts analytics={analytics} />}
          </TabsContent>

          {/* TAB 4: AI Travel Assistant */}
          <TabsContent value="assistant">
            <TripAssistantPanel
              tripId={trip.id}
              currency={trip.currency}
              days={days}
              onAddedToTrip={loadAll}
            />
          </TabsContent>

          {/* TAB 5: AI Itinerary Optimizer */}
          <TabsContent value="optimizer">
            <ItineraryOptimizerPanel
              tripId={trip.id}
              currency={trip.currency}
              onApplied={loadAll}
            />
          </TabsContent>

          {/* TAB 6: Travel Document Vault */}
          <TabsContent value="documents">
            <DocumentVaultPanel
              documents={documents}
              fixedTripId={trip.id}
              onRefresh={loadAll}
            />
          </TabsContent>
        </Tabs>
      </div>

      <TripFormModal
        open={editTripOpen}
        onOpenChange={setEditTripOpen}
        existingTrip={trip}
        onSaved={() => loadAll()}
      />

      {/* Add / Edit Destination Modal */}
      <Dialog open={destModalOpen} onOpenChange={setDestModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingDest ? "Edit Destination" : "Add Custom Destination"}</DialogTitle>
            <DialogDescription>
              Save geographical coordinates, personal rating, estimated cost, and travel notes.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDestination} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input value={dName} onChange={(e) => setDName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input value={dAddress} onChange={(e) => setDAddress(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Latitude *</Label>
                <Input
                  type="number"
                  step="any"
                  value={dLat}
                  onChange={(e) => setDLat(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Longitude *</Label>
                <Input
                  type="number"
                  step="any"
                  value={dLng}
                  onChange={(e) => setDLng(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <select
                  value={dCategory}
                  onChange={(e) => setDCategory(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                >
                  <option value="attraction">Attraction</option>
                  <option value="nature">Nature</option>
                  <option value="adventure">Adventure</option>
                  <option value="landmark">Landmark</option>
                  <option value="culture">Culture</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Est. Expense</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={dExpense}
                  onChange={(e) => setDExpense(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Your Rating (0-5)</Label>
                <Input
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  value={dRating}
                  onChange={(e) => setDRating(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Personal Notes</Label>
              <Textarea value={dNotes} onChange={(e) => setDNotes(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDestModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingDest ? "Save Changes" : "Add Destination"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
