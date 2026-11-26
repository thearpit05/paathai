from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, request
from sqlalchemy import desc, func
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import PointTransaction, Profile, UserBadge, UserPrivacySetting

leaderboard_bp = Blueprint("leaderboard", __name__, url_prefix="/api/v1/leaderboard")


@leaderboard_bp.get("")
@require_auth
def get_leaderboard():
    period = request.args.get("period", "weekly")
    if period not in {"weekly", "monthly", "all_time"}:
        return api_error("Period must be weekly, monthly, or all_time", 422, "invalid_period")

    page = max(1, int(request.args.get("page", 1)))
    per_page = min(50, max(1, int(request.args.get("per_page", 20))))

    now = datetime.now(timezone.utc)
    cutoff = None
    if period == "weekly":
        cutoff = now - timedelta(days=7)
    elif period == "monthly":
        cutoff = now - timedelta(days=30)

    # Only include active users who explicitly opted into the public leaderboard
    tx_query = (
        db.session.query(
            Profile.id.label("user_id"),
            Profile.display_name.label("display_name"),
            Profile.avatar_url.label("avatar_url"),
            func.coalesce(func.sum(PointTransaction.points), 0).label("period_points"),
        )
        .join(UserPrivacySetting, UserPrivacySetting.user_id == Profile.id)
        .outerjoin(
            PointTransaction,
            (PointTransaction.user_id == Profile.id)
            & (PointTransaction.points > 0)
            & (PointTransaction.status == "posted")
            & ((PointTransaction.created_at >= cutoff) if cutoff is not None else True),
        )
        .filter(Profile.account_status == "active", UserPrivacySetting.leaderboard_opt_in.is_(True))
        .group_by(Profile.id, Profile.display_name, Profile.avatar_url)
        .order_by(desc("period_points"), Profile.display_name.asc())
    )

    all_rows = tx_query.all()
    total = len(all_rows)
    start_idx = (page - 1) * per_page
    paged = all_rows[start_idx : start_idx + per_page]

    user_ids = [r.user_id for r in paged]
    badge_counts = {}
    if user_ids:
        for uid, cnt in (
            db.session.query(UserBadge.user_id, func.count(UserBadge.id))
            .filter(UserBadge.user_id.in_(user_ids))
            .group_by(UserBadge.user_id)
            .all()
        ):
            badge_counts[uid] = cnt

    entries = [
        {
            "rank": start_idx + idx + 1,
            "user_id": r.user_id,
            "display_name": r.display_name,
            "avatar_url": r.avatar_url,
            "eco_points": int(r.period_points or 0),
            "badge_count": badge_counts.get(r.user_id, 0),
            "is_current_user": r.user_id == g.user_id,
        }
        for idx, r in enumerate(paged)
    ]

    my_privacy = db.session.get(UserPrivacySetting, g.user_id)
    return api_response(
        {
            "period": period,
            "entries": entries,
            "current_user_opted_in": bool(my_privacy and my_privacy.leaderboard_opt_in),
        },
        meta={"page": page, "per_page": per_page, "total": total},
    )
