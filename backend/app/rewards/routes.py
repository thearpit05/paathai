import uuid
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.responses import api_error, api_response
from app.middleware.auth import require_auth
from app.models import Badge, PointTransaction, Reward, RewardRedemption, UserBadge
from app.rewards.service import (
    InsufficientPointsError,
    RewardUnavailableError,
    redeem_reward_atomically,
)

rewards_bp = Blueprint("rewards", __name__, url_prefix="/api/v1/rewards")


class RedeemSchema(BaseModel):
    reward_id: str = Field(min_length=10, max_length=60)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=80)


@rewards_bp.get("")
@require_auth
def list_rewards():
    category = request.args.get("category")
    query = Reward.query.filter_by(is_active=True)
    if category:
        query = query.filter_by(category=category)
    rows = query.order_by(Reward.points_cost.asc()).all()
    return api_response(
        [
            {
                "id": r.id,
                "title": r.title,
                "category": r.category,
                "partner_name": r.partner_name,
                "description": r.description,
                "points_cost": r.points_cost,
                "stock_remaining": r.stock_remaining,
                "terms": r.terms,
            }
            for r in rows
        ],
        message="Rewards catalogue loaded",
    )


@rewards_bp.get("/balance")
@require_auth
def get_balance():
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(50, max(1, int(request.args.get("per_page", 20))))
    tx_query = PointTransaction.query.filter_by(user_id=g.user_id).order_by(
        PointTransaction.created_at.desc()
    )
    total = tx_query.count()
    items = tx_query.offset((page - 1) * per_page).limit(per_page).all()
    return api_response(
        {
            "points_balance": g.current_user.points_balance,
            "transactions": [
                {
                    "id": t.id,
                    "transaction_type": t.transaction_type,
                    "points": t.points,
                    "reference_type": t.reference_type,
                    "reference_id": t.reference_id,
                    "status": t.status,
                    "description": t.description,
                    "created_at": t.created_at.isoformat(),
                }
                for t in items
            ],
        },
        meta={"page": page, "per_page": per_page, "total": total},
    )


@rewards_bp.post("/redeem")
@require_auth
def redeem():
    try:
        body = RedeemSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid redemption request", 422, "validation_error", exc.errors())

    idem_key = body.idempotency_key or str(uuid.uuid4())
    try:
        redemption, created = redeem_reward_atomically(g.user_id, body.reward_id, idem_key)
    except InsufficientPointsError as exc:
        return api_error(str(exc), 400, "insufficient_points")
    except RewardUnavailableError as exc:
        return api_error(str(exc), 400, "reward_unavailable")

    return api_response(
        {
            "id": redemption.id,
            "reward_id": redemption.reward_id,
            "points_spent": redemption.points_spent,
            "voucher_code": redemption.voucher_code,
            "status": redemption.status,
            "points_balance": g.current_user.points_balance,
            "created_at": redemption.created_at.isoformat(),
        },
        message="Reward redeemed successfully" if created else "Existing redemption returned",
        status_code=201 if created else 200,
    )


@rewards_bp.get("/history")
@require_auth
def redemption_history():
    rows = (
        RewardRedemption.query.filter_by(user_id=g.user_id)
        .order_by(RewardRedemption.created_at.desc())
        .all()
    )
    reward_map = {r.id: r.title for r in Reward.query.all()}
    return api_response(
        [
            {
                "id": r.id,
                "reward_id": r.reward_id,
                "reward_title": reward_map.get(r.reward_id, "Reward"),
                "points_spent": r.points_spent,
                "voucher_code": r.voucher_code,
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        message="Redemption history loaded",
    )


@rewards_bp.get("/badges")
@require_auth
def list_badges():
    earned_map = {
        ub.badge_id: ub.earned_at.isoformat()
        for ub in UserBadge.query.filter_by(user_id=g.user_id).all()
    }
    return api_response(
        [
            {
                "id": b.id,
                "code": b.code,
                "name": b.name,
                "description": b.description,
                "criteria_type": b.criteria_type,
                "criteria_threshold": b.criteria_threshold,
                "earned": b.id in earned_map,
                "earned_at": earned_map.get(b.id),
            }
            for b in Badge.query.all()
        ]
    )
