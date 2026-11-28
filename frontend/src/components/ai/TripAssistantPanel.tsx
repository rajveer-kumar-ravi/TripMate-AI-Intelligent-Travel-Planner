"use client";

import React, { useEffect, useState } from "react";
import { Bot, Loader2, MapPin, Plus, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type {
  ChatSession,
  ItineraryDay,
  SuggestedActivity,
  SuggestedDestination,
} from "@/types";

const QUICK_PROMPTS = [
  "Plan a 3-day trip to Srinagar",
  "Suggest restaurants near Dal Lake",
  "Suggest budget-friendly places in Kashmir",
  "What should I visit on day 2?",
  "What should I pack for my trip?",
  "Suggest alternatives if it rains",
];

interface TripAssistantPanelProps {
  tripId?: string;
  currency?: string;
  days?: ItineraryDay[];
  onAddedToTrip?: () => Promise<void>;
}

export function TripAssistantPanel({
  tripId,
  currency = "USD",
  days = [],
  onAddedToTrip,
}: TripAssistantPanelProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const list = await api.listChatSessions(tripId);
      setSessions(list);
      if (list.length > 0 && !activeSession) {
        setActiveSession(list[0]);
      }
    } catch {
      // ignore
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const sendMessage = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || sending) return;
    if (!text) setInput("");
    setSending(true);
    try {
      const updated = await api.chat({
        message: content,
        trip_id: tripId || activeSession?.trip_id || null,
        session_id: activeSession?.id || null,
      });
      setActiveSession(updated);
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== updated.id);
        return [updated, ...filtered];
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to contact AI assistant");
    } finally {
      setSending(false);
    }
  };

  const handleAddActivity = async (act: SuggestedActivity) => {
    if (!tripId) {
      toast.error("Select a trip first to add this suggestion to its itinerary.");
      return;
    }
    try {
      let targetDay = days.find((d) => d.day_number === act.day_number) || days[0];
      if (!targetDay) {
        targetDay = await api.createDay(tripId, {
          day_number: act.day_number || 1,
          title: `Day ${act.day_number || 1}`,
        });
      }
      await api.createActivity(targetDay.id, {
        title: act.title,
        description: act.description,
        start_time: act.start_time,
        end_time: act.end_time,
        destination_name: act.destination_name,
        estimated_cost: act.estimated_cost,
        actual_cost: 0,
        expense_category: act.expense_category || "activities",
        currency,
        notes: "Added from TripMate AI Assistant",
      });
      toast.success(`Added "${act.title}" to Day ${targetDay.day_number}`);
      if (onAddedToTrip) await onAddedToTrip();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add activity");
    }
  };

  const handleAddDestination = async (dest: SuggestedDestination) => {
    if (!tripId) {
      toast.error("Select a trip first to add this destination.");
      return;
    }
    try {
      await api.addDestination(tripId, {
        name: dest.name,
        address: dest.address,
        latitude: dest.latitude,
        longitude: dest.longitude,
        category: dest.category,
        estimated_expense: dest.estimated_expense,
        notes: dest.description,
        source: "ai_assistant",
      });
      toast.success(`Added destination "${dest.name}"`);
      if (onAddedToTrip) await onAddedToTrip();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add destination");
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await api.deleteChatSession(id);
      const remaining = sessions.filter((s) => s.id !== id);
      setSessions(remaining);
      if (activeSession?.id === id) {
        setActiveSession(remaining[0] || null);
      }
    } catch {
      toast.error("Failed to delete chat");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
      {/* Sidebar: Past Chat Sessions */}
      <Card className="p-3 lg:col-span-1">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Conversations
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => setActiveSession(null)}
          >
            <Plus className="h-3 w-3" /> New
          </Button>
        </div>

        <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
          {loadingSessions ? (
            <p className="py-6 text-center text-xs text-slate-400">Loading history…</p>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No saved chats yet. Ask a question!
            </p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => setActiveSession(s)}
                className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors ${
                  activeSession?.id === s.id
                    ? "bg-teal-50 font-semibold text-teal-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span className="truncate pr-2">{s.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteSession(s.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Main Chat Pane */}
      <Card className="flex h-[560px] flex-col overflow-hidden lg:col-span-3">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-900">TripMate AI Travel Assistant</h4>
              <p className="text-[11px] text-slate-500">
                Recommendations never overwrite your itinerary without confirmation.
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="text-[11px]">
            {activeSession?.ai_provider === "gemini" ? "Gemini Connected" : "Smart Assistant"}
          </Badge>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/50 p-4">
          {!activeSession || activeSession.messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Sparkles className="h-8 w-8 text-teal-600" />
              <h5 className="mt-2 text-sm font-semibold text-slate-800">
                Ask anything about your trip
              </h5>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Get day-wise suggestions, nearby restaurants, packing checklists, or budget-conscious alternatives.
              </p>
              <div className="mt-4 flex max-w-xl flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:border-teal-400 hover:text-teal-700"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-teal-600 text-white"
                      : "border border-slate-200 bg-white text-slate-800 shadow-xs"
                  }`}
                >
                  {msg.content}
                </div>

                {msg.role === "assistant" &&
                  (msg.suggested_activities.length > 0 || msg.suggested_destinations.length > 0) && (
                    <div className="mt-2.5 w-full max-w-[90%] space-y-2">
                      {msg.suggested_activities.map((act, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200/70 bg-teal-50/40 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900">
                              Day {act.day_number} • {act.start_time}–{act.end_time} — {act.title}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {act.description} ({formatCurrency(act.estimated_cost, currency)})
                            </p>
                          </div>
                          {tripId && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 border-teal-300 bg-white text-xs text-teal-700 hover:bg-teal-50"
                              onClick={() => handleAddActivity(act)}
                            >
                              <Plus className="h-3 w-3" /> Add to Itinerary
                            </Button>
                          )}
                        </div>
                      ))}

                      {msg.suggested_destinations.map((dest, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/70 bg-sky-50/40 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1 text-xs font-semibold text-slate-900">
                              <MapPin className="h-3.5 w-3.5 text-sky-600" />
                              {dest.name} ({dest.category})
                            </p>
                            <p className="text-[11px] text-slate-600">{dest.description}</p>
                          </div>
                          {tripId && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 border-sky-300 bg-white text-xs text-sky-700 hover:bg-sky-50"
                              onClick={() => handleAddDestination(dest)}
                            >
                              <Plus className="h-3 w-3" /> Add Destination
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            ))
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-slate-100 bg-white p-3"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask TripMate AI (e.g. 'Suggest restaurants near Dal Lake')…"
            disabled={sending}
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </Card>
    </div>
  );
}
