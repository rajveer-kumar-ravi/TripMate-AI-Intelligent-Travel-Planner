"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { api } from "@/services/api";
import type { Trip } from "@/types";

const PRESET_PREFERENCES = [
  "Nature",
  "Culture",
  "Food & Dining",
  "Adventure",
  "Budget-Friendly",
  "Luxury",
  "Photography",
  "Relaxation",
];

const COVER_PRESETS = [
  {
    label: "Kashmir Lake",
    url: "https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Alpine Peaks",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Coastal Escape",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "City Lights",
    url: "https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1200&q=80",
  },
];

interface TripFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingTrip?: Trip | null;
  defaultCurrency?: string;
  onSaved: (trip: Trip) => void;
}

export function TripFormModal({
  open,
  onOpenChange,
  existingTrip,
  defaultCurrency = "USD",
  onSaved,
}: TripFormModalProps) {
  const [name, setName] = useState("");
  const [primaryLocation, setPrimaryLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState("1500");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [companions, setCompanions] = useState("Solo");
  const [coverImage, setCoverImage] = useState(COVER_PRESETS[0].url);
  const [description, setDescription] = useState("");
  const [preferences, setPreferences] = useState<string[]>(["Nature", "Culture"]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (existingTrip) {
      setName(existingTrip.name);
      setPrimaryLocation(existingTrip.primary_location || "");
      setStartDate(existingTrip.start_date);
      setEndDate(existingTrip.end_date);
      setBudget(String(existingTrip.budget));
      setCurrency(existingTrip.currency || defaultCurrency);
      setCompanions((existingTrip.companions || []).join(", "));
      setCoverImage(existingTrip.cover_image || COVER_PRESETS[0].url);
      setDescription(existingTrip.description || "");
      setPreferences(existingTrip.preferences || []);
    } else if (open) {
      const today = new Date();
      const start = new Date(today.getTime() + 7 * 86400000).toISOString().slice(0, 10);
      const end = new Date(today.getTime() + 10 * 86400000).toISOString().slice(0, 10);
      setName("");
      setPrimaryLocation("");
      setStartDate(start);
      setEndDate(end);
      setBudget("1500");
      setCurrency(defaultCurrency);
      setCompanions("Partner");
      setCoverImage(COVER_PRESETS[0].url);
      setDescription("");
      setPreferences(["Nature", "Culture"]);
    }
  }, [existingTrip, open, defaultCurrency]);

  const togglePref = (pref: string) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter a trip name.");
      return;
    }
    if (endDate < startDate) {
      toast.error("End date cannot be earlier than start date.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        primary_location: primaryLocation.trim(),
        start_date: startDate,
        end_date: endDate,
        budget: Math.max(0, Number(budget) || 0),
        currency: currency.toUpperCase(),
        companions: companions
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
        cover_image: coverImage.trim(),
        description: description.trim(),
        preferences,
      };
      const saved = existingTrip
        ? await api.updateTrip(existingTrip.id, payload)
        : await api.createTrip(payload);

      toast.success(existingTrip ? "Trip updated" : "Trip created!");
      onSaved(saved);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save trip");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-600" />
            {existingTrip ? "Edit Trip Details" : "Create New Trip"}
          </DialogTitle>
          <DialogDescription>
            {existingTrip
              ? "Update dates, budget, or travel preferences for your itinerary."
              : "Set up your trip dates and budget. Daily itinerary slots are created automatically."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="trip-name">Trip Name *</Label>
              <Input
                id="trip-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Autumn in Kashmir Valley"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-location">Primary Destination</Label>
              <Input
                id="trip-location"
                value={primaryLocation}
                onChange={(e) => setPrimaryLocation(e.target.value)}
                placeholder="e.g. Srinagar, Kashmir"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-companions">Travel Companions</Label>
              <Input
                id="trip-companions"
                value={companions}
                onChange={(e) => setCompanions(e.target.value)}
                placeholder="e.g. Family, Alex, Sam"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-start">Start Date *</Label>
              <Input
                id="trip-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-end">End Date *</Label>
              <Input
                id="trip-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-budget">Total Trip Budget</Label>
              <Input
                id="trip-budget"
                type="number"
                min="0"
                step="0.01"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-currency">Currency</Label>
              <select
                id="trip-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/30"
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Travel Preferences</Label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_PREFERENCES.map((pref) => {
                const active = preferences.includes(pref);
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => togglePref(pref)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-teal-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {pref}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="trip-cover">Cover Image URL</Label>
            <Input
              id="trip-cover"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="https://..."
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCoverImage(preset.url)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="trip-desc">Trip Description</Label>
            <Textarea
              id="trip-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes, goals, or highlights for this trip..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {existingTrip ? "Save Changes" : "Create Trip"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
