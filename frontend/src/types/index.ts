export interface User {
  id: string;
  name: string;
  email: string;
  default_currency: string;
  travel_preferences: string[];
  notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Trip {
  id: string;
  user_id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  budget: number;
  currency: string;
  preferences: string[];
  companions: string[];
  cover_image: string;
  primary_location: string;
  status: "planning" | "upcoming" | "ongoing" | "completed";
  is_demo: boolean;
  destinations_count: number;
  days_count: number;
  total_estimated: number;
  total_actual: number;
  remaining_budget: number;
  budget_utilization: number;
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  total_trips: number;
  upcoming_trips: number;
  completed_trips: number;
  ongoing_trips: number;
  total_planned_budget: number;
  total_actual_spending: number;
  total_estimated_spending: number;
  recent_trips: Trip[];
  upcoming_activities: UpcomingActivityItem[];
  budget_chart_data: {
    name: string;
    budget: number;
    estimated: number;
    actual: number;
  }[];
}

export interface UpcomingActivityItem {
  id: string;
  trip_id: string;
  trip_name: string;
  title: string;
  start_time: string;
  end_time: string;
  day_number: number;
  date?: string | null;
  destination_name: string;
  estimated_cost: number;
  actual_cost: number;
  currency: string;
}

export interface Destination {
  id: string;
  trip_id: string;
  user_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  rating?: number | null;
  user_rating?: number | null;
  notes: string;
  estimated_expense: number;
  photo_url: string;
  external_place_id?: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  trip_id: string;
  day_id: string;
  user_id: string;
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  destination_id?: string | null;
  destination_name: string;
  estimated_cost: number;
  actual_cost: number;
  expense_category: string;
  currency: string;
  notes: string;
  order: number;
  created_at: string;
  updated_at: string;
}

export interface ItineraryDay {
  id: string;
  trip_id: string;
  user_id: string;
  day_number: number;
  date?: string | null;
  title: string;
  notes: string;
  activities: Activity[];
  day_estimated_cost: number;
  day_actual_cost: number;
  created_at: string;
  updated_at: string;
}

export interface ItineraryResponse {
  trip_id: string;
  days: ItineraryDay[];
}

export interface BudgetSummary {
  trip_id: string;
  currency: string;
  trip_budget: number;
  total_estimated: number;
  total_actual: number;
  remaining_budget: number;
  budget_utilization: number;
  estimated_utilization: number;
  is_over_budget: boolean;
  warning_level: "safe" | "caution" | "exceeded";
  warning_message: string;
}

export interface CategoryBreakdown {
  category: string;
  estimated: number;
  actual: number;
  variance: number;
  activities_count: number;
}

export interface DailyExpense {
  day_id: string;
  day_number: number;
  date?: string | null;
  title: string;
  estimated: number;
  actual: number;
}

export interface BudgetAnalyticsResponse {
  summary: BudgetSummary;
  category_breakdown: CategoryBreakdown[];
  daily_expenses: DailyExpense[];
}

export interface GlobalAnalyticsResponse {
  total_budget: number;
  total_estimated: number;
  total_actual: number;
  remaining_budget: number;
  utilization: number;
  category_breakdown: CategoryBreakdown[];
  trip_comparisons: {
    trip_id: string;
    name: string;
    currency: string;
    budget: number;
    estimated: number;
    actual: number;
    utilization: number;
  }[];
}

export interface TravelDocument {
  id: string;
  trip_id: string;
  user_id: string;
  file_name: string;
  original_name: string;
  document_type: string;
  content_type: string;
  file_size: number;
  notes: string;
  is_demo: boolean;
  uploaded_at: string;
  download_url: string;
  trip_name?: string | null;
}

export interface PlaceSearchResult {
  place_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  rating?: number | null;
  photo_url: string;
  provider: "google_places" | "openstreetmap_nominatim" | "offline_fallback" | string;
}

export interface SuggestedActivity {
  title: string;
  description: string;
  day_number: number;
  start_time: string;
  end_time: string;
  expense_category: string;
  estimated_cost: number;
  destination_name: string;
}

export interface SuggestedDestination {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  estimated_expense: number;
  description: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  suggested_activities: SuggestedActivity[];
  suggested_destinations: SuggestedDestination[];
  ai_provider: string;
  created_at: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  trip_id?: string | null;
  title: string;
  ai_provider: string;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
}

export interface OptimizedActivityPreview {
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  destination_id?: string | null;
  destination_name: string;
  estimated_cost: number;
  actual_cost: number;
  expense_category: string;
  notes: string;
}

export interface OptimizedDayPreview {
  day_number: number;
  date?: string | null;
  title: string;
  rationale: string;
  activities: OptimizedActivityPreview[];
}

export interface OptimizePreviewResponse {
  trip_id: string;
  ai_provider: string;
  optimizations_summary: string[];
  conflicts_detected: string[];
  alternative_suggestions: string[];
  distance_notes: string;
  optimized_days: OptimizedDayPreview[];
}
