"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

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
import { EXPENSE_CATEGORIES, formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type { Activity, Destination, ItineraryDay } from "@/types";

interface ItineraryTimelineProps {
  tripId: string;
  currency: string;
  days: ItineraryDay[];
  destinations: Destination[];
  onRefresh: () => Promise<void>;
}

export function ItineraryTimeline({
  tripId,
  currency,
  days,
  destinations,
  onRefresh,
}: ItineraryTimelineProps) {
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activeDayId, setActiveDayId] = useState<string>("");
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  // Activity form fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [destinationId, setDestinationId] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("0");
  const [actualCost, setActualCost] = useState("0");
  const [expenseCategory, setExpenseCategory] = useState("activities");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Add day modal
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayTitle, setDayTitle] = useState("");
  const [dayDate, setDayDate] = useState("");

  const toggleDay = (dayId: string) => {
    setCollapsedDays((prev) => ({ ...prev, [dayId]: !prev[dayId] }));
  };

  const openAddActivity = (dayId: string) => {
    setActiveDayId(dayId);
    setEditingActivity(null);
    setTitle("");
    setDescription("");
    setStartTime("09:30");
    setEndTime("11:30");
    setDestinationId("");
    setEstimatedCost("0");
    setActualCost("0");
    setExpenseCategory("activities");
    setNotes("");
    setActivityModalOpen(true);
  };

  const openEditActivity = (act: Activity) => {
    setActiveDayId(act.day_id);
    setEditingActivity(act);
    setTitle(act.title);
    setDescription(act.description || "");
    setStartTime(act.start_time);
    setEndTime(act.end_time);
    setDestinationId(act.destination_id || "");
    setEstimatedCost(String(act.estimated_cost));
    setActualCost(String(act.actual_cost));
    setExpenseCategory(act.expense_category || "activities");
    setNotes(act.notes || "");
    setActivityModalOpen(true);
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Activity title is required");
      return;
    }
    setSaving(true);
    try {
      const selectedDest = destinations.find((d) => d.id === destinationId);
      const payload = {
        title: title.trim(),
        description: description.trim(),
        start_time: startTime,
        end_time: endTime,
        destination_id: destinationId || null,
        destination_name: selectedDest?.name || "",
        estimated_cost: Math.max(0, Number(estimatedCost) || 0),
        actual_cost: Math.max(0, Number(actualCost) || 0),
        expense_category: expenseCategory,
        currency,
        notes: notes.trim(),
      };
      if (editingActivity) {
        await api.updateActivity(editingActivity.id, payload);
        toast.success("Activity updated");
      } else {
        await api.createActivity(activeDayId, payload);
        toast.success("Activity added");
      }
      setActivityModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save activity");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActivity = async (actId: string) => {
    try {
      await api.deleteActivity(actId);
      toast.success("Activity deleted");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete activity");
    }
  };

  const handleMoveActivity = async (day: ItineraryDay, idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= day.activities.length) return;
    const ids = day.activities.map((a) => a.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, moved);
    try {
      await api.reorderDayActivities(day.id, ids);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to reorder activities");
    }
  };

  const handleCreateDay = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createDay(tripId, {
        title: dayTitle.trim() || `Day ${days.length + 1}`,
        date: dayDate || undefined,
      });
      setDayModalOpen(false);
      setDayTitle("");
      setDayDate("");
      toast.success("Itinerary day added");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add day");
    }
  };

  const handleDeleteDay = async (dayId: string) => {
    try {
      await api.deleteDay(dayId);
      toast.success("Day removed");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove day");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Daily Chronological Itinerary</h3>
          <p className="text-xs text-slate-500">
            Activities are ordered chronologically and synced automatically with server-side budget tracking.
          </p>
        </div>
        <Button size="sm" onClick={() => setDayModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Itinerary Day
        </Button>
      </div>

      {days.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700">No itinerary days yet.</p>
          <p className="mt-1 text-xs text-slate-500">Add a day to start building your timeline.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {days.map((day) => {
            const isCollapsed = Boolean(collapsedDays[day.id]);
            return (
              <Card key={day.id} className="overflow-hidden">
                <div
                  onClick={() => toggleDay(day.id)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-2 bg-slate-50/80 px-5 py-3.5 hover:bg-slate-100/70 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    )}
                    <Badge>Day {day.day_number}</Badge>
                    <h4 className="text-sm font-semibold text-slate-900">{day.title}</h4>
                    {day.date && <span className="text-xs text-slate-400">({day.date})</span>}
                  </div>

                  <div
                    className="flex items-center gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-xs text-slate-500">
                      Est: <strong className="text-slate-700">{formatCurrency(day.day_estimated_cost, currency)}</strong>{" "}
                      • Act: <strong className="text-teal-700">{formatCurrency(day.day_actual_cost, currency)}</strong>
                    </span>
                    <Button size="sm" variant="outline" onClick={() => openAddActivity(day.id)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Activity
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDay(day.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete day"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <CardContent className="p-5">
                    {day.activities.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                        <p className="text-xs text-slate-500">
                          No activities scheduled for Day {day.day_number}.
                        </p>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mt-2 text-teal-600"
                          onClick={() => openAddActivity(day.id)}
                        >
                          <Plus className="h-3.5 w-3.5" /> Add first activity
                        </Button>
                      </div>
                    ) : (
                      <div className="relative space-y-4 pl-6 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-0.5 before:bg-teal-100">
                        {day.activities.map((act, idx) => (
                          <div key={act.id} className="relative">
                            <span className="absolute -left-[19px] top-4 h-3 w-3 rounded-full border-2 border-white bg-teal-600 shadow-xs" />

                            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
                              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                                      <Clock className="h-3 w-3" />
                                      {act.start_time} – {act.end_time}
                                    </span>
                                    <Badge variant="secondary" className="capitalize">
                                      {act.expense_category}
                                    </Badge>
                                    {act.destination_name && (
                                      <span className="inline-flex items-center gap-1 text-xs text-sky-700">
                                        <MapPin className="h-3 w-3" />
                                        {act.destination_name}
                                      </span>
                                    )}
                                  </div>
                                  <h5 className="text-sm font-semibold text-slate-900">
                                    {act.title}
                                  </h5>
                                  {act.description && (
                                    <p className="text-xs text-slate-600">{act.description}</p>
                                  )}
                                  {act.notes && (
                                    <p className="text-[11px] italic text-slate-400">
                                      Note: {act.notes}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                                  <div className="text-right">
                                    <p className="text-xs text-slate-500">
                                      Est: {formatCurrency(act.estimated_cost, currency)}
                                    </p>
                                    <p className="text-sm font-semibold text-slate-900">
                                      Act: {formatCurrency(act.actual_cost, currency)}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveActivity(day, idx, -1)}
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                      title="Move up"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === day.activities.length - 1}
                                      onClick={() => handleMoveActivity(day, idx, 1)}
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                      title="Move down"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditActivity(act)}
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-700"
                                      title="Edit activity"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteActivity(act.id)}
                                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                      title="Delete activity"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Activity Modal */}
      <Dialog open={activityModalOpen} onOpenChange={setActivityModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingActivity ? "Edit Activity" : "Add Itinerary Activity"}</DialogTitle>
            <DialogDescription>
              Include estimated and actual costs to update the trip budget automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveActivity} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Activity Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Shikara Boat Ride"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Linked Destination</Label>
                <select
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">None / General</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Expense Category</Label>
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm capitalize"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Estimated Cost ({currency})</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Actual Cost ({currency})</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={actualCost}
                  onChange={(e) => setActualCost(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Details about tickets, timings, or meeting point..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>Personal Notes</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Booking ref or reminders"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setActivityModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editingActivity ? "Update Activity" : "Add Activity"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Day Modal */}
      <Dialog open={dayModalOpen} onOpenChange={setDayModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Itinerary Day</DialogTitle>
            <DialogDescription>Create another day section in your trip timeline.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDay} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Day Title</Label>
              <Input
                value={dayTitle}
                onChange={(e) => setDayTitle(e.target.value)}
                placeholder={`Day ${days.length + 1}: Exploration`}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Date (optional)</Label>
              <Input type="date" value={dayDate} onChange={(e) => setDayDate(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDayModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Day</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
