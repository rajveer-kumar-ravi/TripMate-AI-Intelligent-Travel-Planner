"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";

const PREFS = [
  "Nature",
  "Culture",
  "Food & Dining",
  "Adventure",
  "Budget-Friendly",
  "Luxury",
  "Photography",
];

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [prefs, setPrefs] = useState<string[]>([]);
  const [notifications, setNotifications] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sysHealth, setSysHealth] = useState<{
    db_mode: string;
    gemini_configured: boolean;
    google_places_configured: boolean;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setCurrency(user.default_currency || "USD");
      setPrefs(user.travel_preferences || []);
      setNotifications(user.notifications_enabled ?? true);
    }
    api.health().then(setSysHealth).catch(() => {});
  }, [user]);

  const togglePref = (p: string) => {
    setPrefs((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateMe({
        name: name.trim(),
        default_currency: currency,
        travel_preferences: prefs,
        notifications_enabled: notifications,
      });
      await refreshUser();
      toast.success("Profile settings updated");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
          <p className="text-sm text-slate-500">
            Manage your profile preferences, default currency, and integration status.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Profile & Travel Preferences</CardTitle>
            <CardDescription>Customize how TripMate AI formats budgets and recommendations.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input value={user?.email || ""} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label>Default Currency</Label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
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
                <Label>Default Travel Interests</Label>
                <div className="flex flex-wrap gap-1.5">
                  {PREFS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePref(p)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        prefs.includes(p)
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifications}
                  onChange={(e) => setNotifications(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600"
                />
                Enable budget threshold and upcoming trip notifications
              </label>

              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Settings
              </Button>
            </form>
          </CardContent>
        </Card>

        {sysHealth && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-teal-600" />
                Backend Integration Status
              </CardTitle>
              <CardDescription>Live provider configuration reported by FastAPI</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="text-xs text-slate-500">Database Engine</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  <span className="text-sm font-semibold capitalize">{sysHealth.db_mode}</span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="text-xs text-slate-500">Gemini AI</p>
                <div className="mt-1">
                  <Badge variant={sysHealth.gemini_configured ? "success" : "secondary"}>
                    {sysHealth.gemini_configured ? "API Key Configured" : "Fallback Engine Active"}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="text-xs text-slate-500">Maps & Places</p>
                <div className="mt-1">
                  <Badge variant={sysHealth.google_places_configured ? "success" : "info"}>
                    {sysHealth.google_places_configured ? "Google Places" : "OpenStreetMap / Nominatim"}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
