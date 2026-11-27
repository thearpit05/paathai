from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import TravelBudget, TravelExpense

budget_bp = Blueprint("budget", __name__, url_prefix="/api/v1")


class BudgetSchema(BaseModel):
    period: str = Field(pattern="^(weekly|monthly)$")
    budget_inr: float = Field(ge=0, le=1000000)


class ExpenseCreateSchema(BaseModel):
    trip_id: str | None = None
    category: str = Field(pattern="^(fuel|public_transit|toll|parking|other)$")
    description: str = Field(min_length=2, max_length=200)
    estimated_cost_inr: float | None = Field(default=None, ge=0, le=100000)
    actual_cost_inr: float = Field(ge=0, le=100000)


def _get_or_create_budget(user_id: str) -> TravelBudget:
    b = db.session.get(TravelBudget, user_id)
    if not b:
        b = TravelBudget(user_id=user_id, period="monthly", budget_inr=2000.0)
        db.session.add(b)
        db.session.flush()
    return b


@budget_bp.get("/budget")
@require_auth
def get_budget_summary():
    budget = _get_or_create_budget(g.user_id)
    now = datetime.now(timezone.utc)
    week_cutoff = now - timedelta(days=7)
    month_cutoff = now - timedelta(days=30)

    all_expenses = TravelExpense.query.filter_by(user_id=g.user_id).order_by(TravelExpense.incurred_at.desc()).all()
    weekly_actual = 0.0
    monthly_actual = 0.0
    weekly_est = 0.0
    monthly_est = 0.0

    for e in all_expenses:
        ts = e.incurred_at if e.incurred_at.tzinfo else e.incurred_at.replace(tzinfo=timezone.utc)
        if ts >= month_cutoff:
            monthly_actual += e.actual_cost_inr
            if e.estimated_cost_inr is not None:
                monthly_est += e.estimated_cost_inr
        if ts >= week_cutoff:
            weekly_actual += e.actual_cost_inr
            if e.estimated_cost_inr is not None:
                weekly_est += e.estimated_cost_inr

    active_spent = weekly_actual if budget.period == "weekly" else monthly_actual
    db.session.commit()
    return api_response(
        {
            "period": budget.period,
            "budget_inr": budget.budget_inr,
            "active_period_spent_inr": round(active_spent, 2),
            "remaining_inr": round(budget.budget_inr - active_spent, 2),
            "weekly": {"actual_inr": round(weekly_actual, 2), "estimated_inr": round(weekly_est, 2)},
            "monthly": {"actual_inr": round(monthly_actual, 2), "estimated_inr": round(monthly_est, 2)},
        }
    )


@budget_bp.put("/budget")
@require_auth
def update_budget():
    try:
        body = BudgetSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid budget configuration", 422, "validation_error", exc.errors())

    budget = _get_or_create_budget(g.user_id)
    budget.period = body.period
    budget.budget_inr = body.budget_inr
    db.session.commit()
    return api_response({"period": budget.period, "budget_inr": budget.budget_inr}, message="Travel budget updated")


@budget_bp.get("/expenses")
@require_auth
def list_expenses():
    rows = (
        TravelExpense.query.filter_by(user_id=g.user_id)
        .order_by(TravelExpense.incurred_at.desc())
        .limit(50)
        .all()
    )
    return api_response(
        [
            {
                "id": e.id,
                "trip_id": e.trip_id,
                "category": e.category,
                "description": e.description,
                "estimated_cost_inr": e.estimated_cost_inr,
                "actual_cost_inr": e.actual_cost_inr,
                "incurred_at": e.incurred_at.isoformat(),
            }
            for e in rows
        ]
    )


@budget_bp.post("/expenses")
@require_auth
def create_expense():
    try:
        body = ExpenseCreateSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid expense payload", 422, "validation_error", exc.errors())

    row = TravelExpense(user_id=g.user_id, **body.model_dump())
    db.session.add(row)
    db.session.commit()
    return api_response(
        {
            "id": row.id,
            "category": row.category,
            "description": row.description,
            "estimated_cost_inr": row.estimated_cost_inr,
            "actual_cost_inr": row.actual_cost_inr,
            "incurred_at": row.incurred_at.isoformat(),
        },
        message="Expense recorded",
        status_code=201,
    )


@budget_bp.delete("/expenses/<expense_id>")
@require_auth
def delete_expense(expense_id: str):
    row = TravelExpense.query.filter_by(id=expense_id, user_id=g.user_id).first()
    if not row:
        return api_error("Expense not found", 404, "not_found")
    db.session.delete(row)
    db.session.commit()
    return api_response({"deleted": True}, message="Expense removed")
