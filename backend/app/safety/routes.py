import secrets
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, EmailStr, Field, ValidationError
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import JourneyAlert, JourneyShare, Trip, TripLocation, TrustedContact

safety_bp = Blueprint("safety", __name__, url_prefix="/api/v1/safety")


class ContactSchema(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone_number: str = Field(min_length=7, max_length=30)
    email: EmailStr | None = None
    relationship: str = Field(min_length=2, max_length=50)
    is_primary: bool = False
    notify_on_sos: bool = True
    notify_on_journey_start: bool = False


class ShareJourneySchema(BaseModel):
    trip_id: str = Field(min_length=10, max_length=60)
    expires_hours: int = Field(default=6, ge=1, le=24)


def _serialize_contact(c: TrustedContact) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "phone_number": c.phone_number,
        "email": c.email,
        "relationship": c.relationship,
        "is_primary": c.is_primary,
        "notify_on_sos": c.notify_on_sos,
        "notify_on_journey_start": c.notify_on_journey_start,
        "verification_status": c.verification_status,
        "created_at": c.created_at.isoformat(),
    }


@safety_bp.get("/contacts")
@require_auth
def list_contacts():
    rows = (
        TrustedContact.query.filter_by(user_id=g.user_id)
        .order_by(TrustedContact.is_primary.desc(), TrustedContact.created_at.asc())
        .all()
    )
    return api_response([_serialize_contact(c) for c in rows])


@safety_bp.post("/contacts")
@require_auth
def create_contact():
    try:
        body = ContactSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid trusted contact details", 422, "validation_error", exc.errors())

    if TrustedContact.query.filter_by(user_id=g.user_id).count() >= 5:
        return api_error("Maximum of 5 trusted contacts allowed", 400, "contact_limit_reached")

    if body.is_primary:
        TrustedContact.query.filter_by(user_id=g.user_id, is_primary=True).update({"is_primary": False})

    contact = TrustedContact(user_id=g.user_id, **body.model_dump())
    db.session.add(contact)
    db.session.commit()
    return api_response(_serialize_contact(contact), message="Trusted contact added", status_code=201)


@safety_bp.patch("/contacts/<contact_id>")
@require_auth
def update_contact(contact_id: str):
    contact = TrustedContact.query.filter_by(id=contact_id, user_id=g.user_id).first()
    if not contact:
        return api_error("Trusted contact not found", 404, "not_found")
    try:
        body = ContactSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid contact update", 422, "validation_error", exc.errors())

    if body.is_primary:
        TrustedContact.query.filter_by(user_id=g.user_id, is_primary=True).update({"is_primary": False})

    for field, val in body.model_dump().items():
        setattr(contact, field, val)
    db.session.commit()
    return api_response(_serialize_contact(contact), message="Trusted contact updated")


@safety_bp.delete("/contacts/<contact_id>")
@require_auth
def delete_contact(contact_id: str):
    contact = TrustedContact.query.filter_by(id=contact_id, user_id=g.user_id).first()
    if not contact:
        return api_error("Trusted contact not found", 404, "not_found")
    db.session.delete(contact)
    db.session.commit()
    return api_response({"deleted": True}, message="Trusted contact removed")


@safety_bp.post("/journeys")
@require_auth
def start_journey_share():
    try:
        body = ShareJourneySchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid journey share payload", 422, "validation_error", exc.errors())

    trip = Trip.query.filter_by(id=body.trip_id, user_id=g.user_id).first()
    if not trip or trip.status not in ("active", "paused"):
        return api_error("Active trip required to share journey", 404, "trip_not_active")

    existing = JourneyShare.query.filter_by(trip_id=trip.id, is_active=True).first()
    if existing:
        return api_response(
            {
                "id": existing.id,
                "share_token": existing.share_token,
                "expires_at": existing.expires_at.isoformat(),
                "is_active": existing.is_active,
            },
            message="Active journey share returned",
        )

    share = JourneyShare(
        trip_id=trip.id,
        user_id=g.user_id,
        share_token=secrets.token_urlsafe(24),
        is_active=True,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=body.expires_hours),
    )
    db.session.add(share)
    db.session.commit()
    return api_response(
        {
            "id": share.id,
            "share_token": share.share_token,
            "expires_at": share.expires_at.isoformat(),
            "is_active": share.is_active,
        },
        message="Journey live share link created",
        status_code=201,
    )


@safety_bp.get("/journeys/<share_token>")
def view_shared_journey(share_token: str):
    """Authorized token-scoped view for trusted contacts without exposing full account profile."""
    share = JourneyShare.query.filter_by(share_token=share_token, is_active=True).first()
    if not share:
        return api_error("Shared journey link is invalid or inactive", 404, "not_found")
    exp = share.expires_at if share.expires_at.tzinfo else share.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        return api_error("Shared journey link has expired", 410, "share_expired")

    trip = db.session.get(Trip, share.trip_id)
    latest_loc = (
        TripLocation.query.filter_by(trip_id=share.trip_id)
        .order_by(TripLocation.recorded_at.desc())
        .first()
    )
    alerts = JourneyAlert.query.filter_by(trip_id=share.trip_id).order_by(JourneyAlert.created_at.desc()).all()
    return api_response(
        {
            "trip_status": trip.status if trip else "unknown",
            "transport_mode": trip.transport_mode if trip else None,
            "latest_location": {
                "latitude": latest_loc.latitude,
                "longitude": latest_loc.longitude,
                "recorded_at": latest_loc.recorded_at.isoformat(),
            }
            if latest_loc
            else None,
            "alerts": [{"type": a.alert_type, "severity": a.severity, "message": a.message} for a in alerts],
            "expires_at": exp.isoformat(),
        }
    )


@safety_bp.post("/journeys/<share_id>/stop")
@require_auth
def stop_journey_share(share_id: str):
    share = JourneyShare.query.filter_by(id=share_id, user_id=g.user_id).first()
    if not share:
        return api_error("Journey share not found", 404, "not_found")
    share.is_active = False
    db.session.commit()
    return api_response({"is_active": False}, message="Journey sharing stopped")
