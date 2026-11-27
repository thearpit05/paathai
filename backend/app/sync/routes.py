from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.exc import IntegrityError
from app.common.geo import is_valid_coordinate
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import HazardReport, OfflineSyncEvent, TravelExpense, Trip, TripEvent

sync_bp = Blueprint("sync", __name__, url_prefix="/api/v1/sync")


class SyncItemSchema(BaseModel):
    client_event_id: str = Field(min_length=4, max_length=120)
    event_type: str = Field(pattern="^(hazard_report|trip_event|expense)$")
    payload: dict


class BatchSyncSchema(BaseModel):
    events: list[SyncItemSchema] = Field(min_length=1, max_length=50)


@sync_bp.post("/batch")
@require_auth
def sync_offline_batch():
    """
    Idempotently synchronizes queued offline mobile actions once connectivity returns.
    Duplicate client_event_id entries return the previously synced result without duplicating writes.
    """
    try:
        body = BatchSyncSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid offline sync batch", 422, "validation_error", exc.errors())

    results = []
    for item in body.events:
        existing = OfflineSyncEvent.query.filter_by(
            user_id=g.user_id, client_event_id=item.client_event_id
        ).first()
        if existing:
            results.append(
                {
                    "client_event_id": item.client_event_id,
                    "status": "already_synced",
                    "result_id": existing.result_id,
                }
            )
            continue

        result_id = None
        status = "synced"
        p = item.payload

        try:
            if item.event_type == "hazard_report":
                lat = float(p["latitude"])
                lng = float(p["longitude"])
                if not is_valid_coordinate(lat, lng):
                    raise ValueError("Invalid coordinates")
                report = HazardReport(
                    reporter_id=g.user_id,
                    category=str(p.get("category", "other")),
                    severity=str(p.get("severity", "medium")),
                    description=str(p.get("description", "Offline hazard report"))[:600],
                    latitude=lat,
                    longitude=lng,
                    verification_status="pending",
                    expires_at=datetime.now(timezone.utc) + timedelta(hours=72),
                )
                db.session.add(report)
                db.session.flush()
                result_id = report.id

            elif item.event_type == "trip_event":
                trip_id = str(p.get("trip_id", ""))
                trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
                if not trip:
                    raise ValueError("Trip not found")
                ev = TripEvent(
                    trip_id=trip.id,
                    event_type=str(p.get("event_type", "offline_checkpoint"))[:50],
                    payload=p.get("meta") if isinstance(p.get("meta"), dict) else {},
                )
                db.session.add(ev)
                db.session.flush()
                result_id = ev.id

            elif item.event_type == "expense":
                exp = TravelExpense(
                    user_id=g.user_id,
                    trip_id=p.get("trip_id"),
                    category=str(p.get("category", "other")),
                    description=str(p.get("description", "Offline travel expense"))[:200],
                    estimated_cost_inr=p.get("estimated_cost_inr"),
                    actual_cost_inr=max(0.0, float(p.get("actual_cost_inr", 0.0))),
                )
                db.session.add(exp)
                db.session.flush()
                result_id = exp.id

            sync_row = OfflineSyncEvent(
                user_id=g.user_id,
                client_event_id=item.client_event_id,
                event_type=item.event_type,
                status="synced",
                result_id=result_id,
            )
            db.session.add(sync_row)
            db.session.commit()
            results.append(
                {"client_event_id": item.client_event_id, "status": status, "result_id": result_id}
            )
        except (KeyError, ValueError, TypeError, IntegrityError) as exc:
            db.session.rollback()
            results.append(
                {"client_event_id": item.client_event_id, "status": "failed", "reason": str(exc)}
            )

    return api_response({"results": results}, message="Offline sync processed")
