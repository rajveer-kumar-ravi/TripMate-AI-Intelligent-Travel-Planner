import type {
  AuthResponse,
  BudgetAnalyticsResponse,
  BudgetSummary,
  ChatSession,
  DashboardSummary,
  Destination,
  GlobalAnalyticsResponse,
  ItineraryDay,
  ItineraryResponse,
  OptimizePreviewResponse,
  OptimizedDayPreview,
  PlaceSearchResult,
  TravelDocument,
  Trip,
  User,
  Activity,
} from "@/types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TOKEN_STORAGE_KEY = "tripmate_access_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      detail = errBody.detail || errBody.message || detail;
    } catch {
      // ignore JSON parse failure
    }
    if (res.status === 401 && typeof window !== "undefined") {
      // Do not clear token on login/register attempts
      if (!path.startsWith("/api/auth/login") && !path.startsWith("/api/auth/register")) {
        setStoredToken(null);
      }
    }
    throw new ApiError(detail, res.status);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // System
  health: () =>
    request<{
      status: string;
      db_mode: string;
      gemini_configured: boolean;
      google_places_configured: boolean;
    }>("/api/health"),

  // Auth
  register: (data: {
    name: string;
    email: string;
    password: string;
    default_currency?: string;
    travel_preferences?: string[];
  }) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  me: () => request<User>("/api/auth/me"),

  updateMe: (data: {
    name?: string;
    default_currency?: string;
    travel_preferences?: string[];
    notifications_enabled?: boolean;
  }) =>
    request<User>("/api/auth/me", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  // Dashboard
  getDashboard: () => request<DashboardSummary>("/api/dashboard"),

  // Trips
  getTrips: (search?: string) =>
    request<Trip[]>(`/api/trips${search ? `?search=${encodeURIComponent(search)}` : ""}`),

  createTrip: (data: {
    name: string;
    description?: string;
    start_date: string;
    end_date: string;
    budget: number;
    currency: string;
    preferences?: string[];
    companions?: string[];
    cover_image?: string;
    primary_location?: string;
  }) =>
    request<Trip>("/api/trips", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  createDemoTrip: () =>
    request<Trip>("/api/trips/demo", {
      method: "POST",
    }),

  getTrip: (tripId: string) => request<Trip>(`/api/trips/${tripId}`),

  updateTrip: (tripId: string, data: Partial<Trip>) =>
    request<Trip>(`/api/trips/${tripId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteTrip: (tripId: string) =>
    request<{ deleted: boolean }>(`/api/trips/${tripId}`, {
      method: "DELETE",
    }),

  // Destinations
  getDestinations: (tripId: string) =>
    request<Destination[]>(`/api/trips/${tripId}/destinations`),

  addDestination: (
    tripId: string,
    data: {
      name: string;
      address?: string;
      latitude: number;
      longitude: number;
      category?: string;
      rating?: number | null;
      user_rating?: number | null;
      notes?: string;
      estimated_expense?: number;
      photo_url?: string;
      external_place_id?: string | null;
      source?: string;
    }
  ) =>
    request<Destination>(`/api/trips/${tripId}/destinations`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateDestination: (destinationId: string, data: Partial<Destination>) =>
    request<Destination>(`/api/destinations/${destinationId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteDestination: (destinationId: string) =>
    request<{ deleted: boolean }>(`/api/destinations/${destinationId}`, {
      method: "DELETE",
    }),

  // Itinerary
  getItinerary: (tripId: string) =>
    request<ItineraryResponse>(`/api/trips/${tripId}/itinerary`),

  createDay: (
    tripId: string,
    data: { day_number?: number; date?: string; title?: string; notes?: string }
  ) =>
    request<ItineraryDay>(`/api/trips/${tripId}/days`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateDay: (dayId: string, data: { title?: string; date?: string; notes?: string }) =>
    request<ItineraryDay>(`/api/days/${dayId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteDay: (dayId: string) =>
    request<{ deleted: boolean }>(`/api/days/${dayId}`, {
      method: "DELETE",
    }),

  createActivity: (
    dayId: string,
    data: {
      title: string;
      description?: string;
      start_time: string;
      end_time: string;
      destination_id?: string | null;
      destination_name?: string;
      estimated_cost: number;
      actual_cost: number;
      expense_category: string;
      currency?: string;
      notes?: string;
    }
  ) =>
    request<Activity>(`/api/days/${dayId}/activities`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateActivity: (activityId: string, data: Partial<Activity>) =>
    request<Activity>(`/api/activities/${activityId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  reorderDayActivities: (dayId: string, activityIds: string[]) =>
    request<Activity[]>(`/api/days/${dayId}/reorder`, {
      method: "PUT",
      body: JSON.stringify({ activity_ids: activityIds }),
    }),

  deleteActivity: (activityId: string) =>
    request<{ deleted: boolean }>(`/api/activities/${activityId}`, {
      method: "DELETE",
    }),

  // Budget & Analytics
  getTripBudget: (tripId: string) => request<BudgetSummary>(`/api/trips/${tripId}/budget`),

  getTripAnalytics: (tripId: string) =>
    request<BudgetAnalyticsResponse>(`/api/trips/${tripId}/analytics`),

  getGlobalAnalytics: () => request<GlobalAnalyticsResponse>("/api/analytics"),

  // Places Search
  searchPlaces: (query: string, limit = 8) =>
    request<{ query: string; provider: string; results: PlaceSearchResult[] }>(
      `/api/places/search?q=${encodeURIComponent(query)}&limit=${limit}`
    ),

  // AI Assistant & Optimizer
  listChatSessions: (tripId?: string) =>
    request<ChatSession[]>(
      `/api/ai/sessions${tripId ? `?trip_id=${encodeURIComponent(tripId)}` : ""}`
    ),

  deleteChatSession: (sessionId: string) =>
    request<{ deleted: boolean }>(`/api/ai/sessions/${sessionId}`, {
      method: "DELETE",
    }),

  chat: (data: { message: string; trip_id?: string | null; session_id?: string | null }) =>
    request<ChatSession>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  optimizeItinerary: (data: {
    trip_id: string;
    preferences_override?: string[];
    focus?: string;
  }) =>
    request<OptimizePreviewResponse>("/api/ai/optimize-itinerary", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  applyOptimizedItinerary: (data: {
    trip_id: string;
    confirmed: boolean;
    optimized_days: OptimizedDayPreview[];
  }) =>
    request<{ applied: boolean; days_created: number; activities_created: number }>(
      "/api/ai/optimize-itinerary/apply",
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    ),

  // Documents
  getAllDocuments: (tripId?: string) =>
    request<TravelDocument[]>(
      `/api/documents${tripId ? `?trip_id=${encodeURIComponent(tripId)}` : ""}`
    ),

  getTripDocuments: (tripId: string) =>
    request<TravelDocument[]>(`/api/trips/${tripId}/documents`),

  uploadDocument: (tripId: string, file: File, documentType: string, notes: string) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", documentType);
    formData.append("notes", notes);
    return request<TravelDocument>(`/api/trips/${tripId}/documents`, {
      method: "POST",
      body: formData,
    });
  },

  deleteDocument: (documentId: string) =>
    request<{ deleted: boolean }>(`/api/documents/${documentId}`, {
      method: "DELETE",
    }),

  downloadDocumentBlob: async (documentId: string, filename: string) => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/api/documents/${documentId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError("Failed to download document", res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
