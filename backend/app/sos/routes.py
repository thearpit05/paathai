import secrets
from datetime import datetime, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.geo import is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import Notification, SosIncident, SosNotification, TrustedContact

sos_bp = Blueprint("sos", __name__, url_prefix="/api/v1/sos")


class TriggerSosSchema(BaseModel):
    latitude: float
    longitude: float
    trip_id: str | None = None
    trigger_source: str = Field(default="manual_button", max_length=40)
    notes: str | None = Field(default=None, max_length=500)


def _serialize_incident(inc: SosIncident) -> dict:
    notifs = SosNotification.query.filter_by(incident_id=inc.id).all()
    return {
        "id": inc.id,
        "status": inc.status,
        "latitude": inc.latitude,
        "longitude": inc.longitude,
        "trip_id": inc.trip_id,
        "trigger_source": inc.trigger_source,
        "share_token": inc.share_token,
        "notes": inc.notes,
        "created_at": inc.created_at.isoformat(),
        "updated_at": inc.updated_at.isoformat(),
        "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else None,
        "notifications": [
            {
                "id": n.id,
                "recipient_label": n.recipient_label,
                "channel": n.channel,
                "delivery_status": n.delivery_status,
                "error_detail": n.error_detail,
            }
            for n in notifs
        ],
        "emergency_services_notice": "PAATHAI notifies your configured trusted contacts and logs the incident. Local emergency dispatch (112) is NOT automatically contacted.",
    }


@sos_bp.get("")
@require_auth
def list_sos():
    rows = SosIncident.query.filter_by(user_id=g.user_id).order_by(SosIncident.created_at.desc()).all()
    return api_response([_serialize_incident(r) for r in rows])


@sos_bp.post("")
@require_auth
@rate_limit("sos_trigger", max_requests=5, window_seconds=120)
def trigger_sos():
    try:
        body = TriggerSosSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid SOS coordinates or payload", 422, "validation_error", exc.errors())

    if not is_valid_coordinate(body.latitude, body.longitude):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    incident = SosIncident(
        user_id=g.user_id,
        trip_id=body.trip_id,
        status="created",
        latitude=body.latitude,
        longitude=body.longitude,
        trigger_source=body.trigger_source,
        share_token=secrets.token_urlsafe(24),
        notes=body.notes,
    )
    db.session.add(incident)
    db.session.flush()

    contacts = TrustedContact.query.filter_by(user_id=g.user_id, notify_on_sos=True).all()
    if not contacts:
        incident.status = "notification_pending"
        db.session.add(
            SosNotification(
                incident_id=incident.id,
                recipient_label="No trusted contacts configured",
                channel="sms",
                delivery_status="not_configured",
                error_detail="User has no trusted contacts with SOS notifications enabled.",
            )
        )
    else:
        # Honest delivery tracking: SMS gateway is not configured in beta unless external provider env is wired.
        # Record 'not_configured' honestly instead of fabricating SMS delivery!
        incident.status = "notification_pending"
        for c in contacts:
            db.session.add(
                SosNotification(
                    incident_id=incident.id,
                    contact_id=c.id,
                    recipient_label=f"{c.name} ({c.relationship})",
                    channel="sms",
                    delivery_status="not_configured",
                    error_detail="External SMS gateway not configured; share link generated for direct OS SMS/WhatsApp dispatch.",
                )
            )

    db.session.add(
        Notification(
            user_id=g.user_id,
            category="safety",
            title="SOS Incident Created",
            body="Your SOS incident was logged with live coordinates. Call 112 directly if in immediate danger.",
        )
    )
    db.session.commit()
    return api_response(_serialize_incident(incident), message="SOS incident recorded", status_code=201)


@sos_bp.get("/<incident_id>")
@require_auth
def get_sos(incident_id: str):
    inc = SosIncident.query.filter_by(id=incident_id, user_id=g.user_id).first()
    if not inc:
        return api_error("SOS incident not found", 404, "not_found")
    return api_response(_serialize_incident(inc))


@sos_bp.post("/<incident_id>/cancel")
@require_auth
def cancel_sos(incident_id: str):
    inc = SosIncident.query.filter_by(id=incident_id, user_id=g.user_id).first()
    if not inc:
        return api_error("SOS incident not found", 404, "not_found")
    if inc.status in ("resolved", "cancelled"):
        return api_response(_serialize_incident(inc), message="Incident already closed")
    inc.status = "cancelled"
    inc.resolved_at = datetime.now(timezone.utc)
    db.session.commit()
    return api_response(_serialize_incident(inc), message="SOS incident cancelled")


@sos_bp.post("/<incident_id>/resolve")
@require_auth
def resolve_sos(incident_id: str):
    inc = SosIncident.query.filter_by(id=incident_id, user_id=g.user_id).first()
    if not inc:
        return api_error("SOS incident not found", 404, "not_found")
    inc.status = "resolved"
    inc.resolved_at = datetime.now(timezone.utc)
    db.session.commit()
    return api_response(_serialize_incident(inc), message="SOS incident marked resolved")
