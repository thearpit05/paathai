from flask import Blueprint, g, request
from pydantic import BaseModel, ValidationError
from app.auth.routes import ensure_user_defaults
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import Notification, NotificationPreference

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/v1/notifications")


class NotificationPrefsSchema(BaseModel):
    trip_updates: bool | None = None
    safety_alerts: bool | None = None
    community_updates: bool | None = None
    reward_updates: bool | None = None


@notifications_bp.get("")
@require_auth
def list_notifications():
    rows = (
        Notification.query.filter_by(user_id=g.user_id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return api_response(
        [
            {
                "id": n.id,
                "category": n.category,
                "title": n.title,
                "body": n.body,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ]
    )


@notifications_bp.post("/<notification_id>/read")
@require_auth
def mark_read(notification_id: str):
    n = Notification.query.filter_by(id=notification_id, user_id=g.user_id).first()
    if not n:
        return api_error("Notification not found", 404, "not_found")
    n.is_read = True
    db.session.commit()
    return api_response({"is_read": True})


@notifications_bp.get("/preferences")
@require_auth
def get_preferences():
    ensure_user_defaults(g.current_user)
    db.session.commit()
    pref = db.session.get(NotificationPreference, g.user_id)
    return api_response(
        {
            "trip_updates": pref.trip_updates,
            "safety_alerts": pref.safety_alerts,
            "community_updates": pref.community_updates,
            "reward_updates": pref.reward_updates,
        }
    )


@notifications_bp.put("/preferences")
@require_auth
def update_preferences():
    try:
        body = NotificationPrefsSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid notification preferences", 422, "validation_error", exc.errors())

    ensure_user_defaults(g.current_user)
    pref = db.session.get(NotificationPreference, g.user_id)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(pref, k, v)
    db.session.commit()
    return api_response(
        {
            "trip_updates": pref.trip_updates,
            "safety_alerts": pref.safety_alerts,
            "community_updates": pref.community_updates,
            "reward_updates": pref.reward_updates,
        },
        message="Notification preferences updated",
    )
