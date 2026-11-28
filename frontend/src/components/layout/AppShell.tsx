"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Bot,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plane,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";

import { TripFormModal } from "@/components/trips/TripFormModal";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { cn, formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type { Trip } from "@/types";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/trips", label: "My Trips", icon: Plane },
  { href: "/explore", label: "Explore Destinations", icon: Compass },
  { href: "/assistant", label: "AI Travel Assistant", icon: Bot },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/analytics", label: "Budget Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface AppShellProps {
  children: React.ReactNode;
  onTripCreated?: (trip: Trip) => void;
}

export function AppShell({ children, onTripCreated }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alerts, setAlerts] = useState<{ id: string; title: string; subtitle: string; href: string }[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    api
      .getTrips()
      .then((trips) => {
        const items: { id: string; title: string; subtitle: string; href: string }[] = [];
        trips.forEach((t) => {
          if (t.budget > 0 && t.total_actual > t.budget) {
            items.push({
              id: `over-${t.id}`,
              title: `Over budget on ${t.name}`,
              subtitle: `Spent ${formatCurrency(t.total_actual, t.currency)} of ${formatCurrency(t.budget, t.currency)}`,
              href: `/trips/${t.id}`,
            });
          } else if (t.status === "upcoming") {
            items.push({
              id: `up-${t.id}`,
              title: `Upcoming: ${t.name}`,
              subtitle: `Starts ${t.start_date} • ${t.destinations_count} destination(s)`,
              href: `/trips/${t.id}`,
            });
          }
        });
        setAlerts(items.slice(0, 5));
      })
      .catch(() => {});
  }, [user, pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading TripMate AI…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/explore?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-sky-600 text-white shadow-sm">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">TripMate</span>
            <span className="ml-1 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
              AI
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-teal-50/90 text-teal-700 shadow-xs"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                )}
              >
                <Icon className={cn("h-4 w-4", active ? "text-teal-600" : "text-slate-400")} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-3.5 text-white">
            <p className="text-xs font-semibold text-teal-300">Smart Concierge</p>
            <p className="mt-1 text-xs text-slate-300">
              Ask TripMate AI for personalized plans or optimize routes with one click.
            </p>
            <Button
              size="sm"
              className="mt-3 w-full bg-teal-500 text-white hover:bg-teal-400"
              onClick={() => router.push("/assistant")}
            >
              <Bot className="h-3.5 w-3.5" />
              Open Assistant
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
                  <MapPin className="h-4 w-4" />
                </div>
                <span className="font-bold text-slate-900">TripMate AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                      active ? "bg-teal-50 text-teal-700" : "text-slate-600 hover:bg-slate-100"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleGlobalSearch} className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search destinations, cities, attractions…"
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button onClick={() => setCreateOpen(true)} size="sm" className="gap-1.5 rounded-xl">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create Trip</span>
            </Button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Trip Alerts
                  </p>
                  {alerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      All budgets & schedules look great.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {alerts.map((a) => (
                        <Link
                          key={a.id}
                          href={a.href}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg p-2 hover:bg-slate-50"
                        >
                          <p className="text-xs font-semibold text-slate-800">{a.title}</p>
                          <p className="text-[11px] text-slate-500">{a.subtitle}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-sky-600 text-xs font-semibold text-white">
                  {initials || "TM"}
                </span>
                <span className="hidden text-xs font-medium text-slate-700 md:inline">
                  {user.name}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <p className="text-sm font-semibold text-slate-900">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                  </div>
                  <Link
                    href="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Account Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      router.replace("/login");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      <TripFormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultCurrency={user.default_currency}
        onSaved={(trip) => {
          if (onTripCreated) {
            onTripCreated(trip);
          } else {
            router.push(`/trips/${trip.id}`);
          }
        }}
      />
    </div>
  );
}
