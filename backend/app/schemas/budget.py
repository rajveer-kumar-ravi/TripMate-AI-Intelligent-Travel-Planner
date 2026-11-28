from typing import List

from pydantic import BaseModel


class BudgetSummary(BaseModel):
    trip_id: str
    currency: str
    trip_budget: float
    total_estimated: float
    total_actual: float
    remaining_budget: float
    budget_utilization: float
    estimated_utilization: float
    is_over_budget: bool
    warning_level: str  # safe | caution | exceeded
    warning_message: str


class CategoryBreakdown(BaseModel):
    category: str
    estimated: float
    actual: float
    variance: float
    activities_count: int


class DailyExpense(BaseModel):
    day_id: str
    day_number: int
    date: str | None = None
    title: str
    estimated: float
    actual: float


class BudgetAnalyticsResponse(BaseModel):
    summary: BudgetSummary
    category_breakdown: List[CategoryBreakdown]
    daily_expenses: List[DailyExpense]
