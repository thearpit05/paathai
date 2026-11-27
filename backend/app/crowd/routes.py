import os
import uuid
from datetime import datetime, timedelta, timezone
from flask import Blueprint, current_app, g, request
from pydantic import BaseModel, Field, ValidationError
from werkzeug.utils import secure_filename
from app.common.geo import haversine_km, is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import HazardImage, HazardReport, ReportVote

crowd_bp = Blueprint("crowd", __name__, url_prefix="/api/v1/reports")

ALLOWED_CATEGORIES = {
    "accident",
    "pothole",
    "construction",
    "traffic_congestion",
    "poor_lighting",
    "waterlogging",
    "unsafe_road",
    "other",
}
ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
CATEGORY_EXPIRY_HOURS = {
    "traffic_congestion": 4,
    "accident": 12,
    "waterlogging": 24,
    "construction": 168,
    "pothole": 336,
    "poor_lighting": 336,
    "unsafe_road": 168,
    "other": 72,
}


class ReportCreateSchema(BaseModel):
    category: str
    severity: str = Field(default="medium", pattern="^(low|medium|high)$")
    description: str = Field(min_length=5, max_length=600)
    latitude: float
    longitude: float
    ai_suggested_category: str | None = None
    ai_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    ai_user_confirmed: bool = False


class DraftClassifySchema(BaseModel):
    description: str = Field(default="", max_length=600)
    image_hint: str | None = Field(default=None, max_length=120)


class VoteSchema(BaseModel):
    vote_type: str = Field(pattern="^(confirm|dispute)$")


def _serialize_report(r: HazardReport) -> dict:
    imgs = HazardImage.query.filter_by(report_id=r.id).all()
    return {
        "id": r.id,
        "reporter_id": r.reporter_id,
        "category": r.category,
        "severity": r.severity,
        "description": r.description,
        "latitude": r.latitude,
        "longitude": r.longitude,
        "verification_status": r.verification_status,
        "is_verified": r.verification_status == "verified",
        "confirmations_count": r.confirmations_count,
        "disputes_count": r.disputes_count,
        "ai_suggested_category": r.ai_suggested_category,
        "ai_confidence": r.ai_confidence,
        "ai_user_confirmed": r.ai_user_confirmed,
        "images": [{"id": i.id, "storage_path": i.storage_path, "mime_type": i.mime_type} for i in imgs],
        "expires_at": r.expires_at.isoformat(),
        "created_at": r.created_at.isoformat(),
    }


@crowd_bp.get("")
@crowd_bp.get("/nearby")
@require_auth
def list_reports():
    now = datetime.now(timezone.utc)
    lat_str = request.args.get("lat")
    lng_str = request.args.get("lng")
    radius_km = min(50.0, max(0.5, float(request.args.get("radius_km", 10.0))))
    status_filter = request.args.get("status")
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(50, max(1, int(request.args.get("per_page", 20))))

    q = HazardReport.query.filter(HazardReport.expires_at > now)
    if status_filter in {"pending", "under_review", "verified"}:
        q = q.filter(HazardReport.verification_status == status_filter)
    else:
        q = q.filter(HazardReport.verification_status.in_(["pending", "under_review", "verified"]))

    all_rows = q.order_by(HazardReport.created_at.desc()).all()

    if lat_str is not None and lng_str is not None:
        try:
            clat, clng = float(lat_str), float(lng_str)
        except ValueError:
            return api_error("Invalid lat/lng query parameters", 422, "invalid_coordinates")
        if not is_valid_coordinate(clat, clng):
            return api_error("Coordinates out of bounds", 422, "invalid_coordinates")
        filtered = [
            r for r in all_rows if haversine_km(clat, clng, r.latitude, r.longitude) <= radius_km
        ]
    else:
        filtered = all_rows

    total = len(filtered)
    paged = filtered[(page - 1) * per_page : page * per_page]
    return api_response(
        [_serialize_report(r) for r in paged],
        meta={"page": page, "per_page": per_page, "total": total},
    )


@crowd_bp.post("")
@require_auth
@rate_limit("hazard_report", max_requests=8, window_seconds=300)
def create_report():
    if request.content_type and "multipart/form-data" in request.content_type:
        raw_payload = {
            "category": request.form.get("category"),
            "severity": request.form.get("severity", "medium"),
            "description": request.form.get("description"),
            "latitude": request.form.get("latitude"),
            "longitude": request.form.get("longitude"),
        }
        upload_file = request.files.get("image")
    else:
        raw_payload = request.get_json(silent=True) or {}
        upload_file = None

    try:
        body = ReportCreateSchema.model_validate(raw_payload)
    except ValidationError as exc:
        return api_error("Invalid hazard report data", 422, "validation_error", exc.errors())

    if body.category not in ALLOWED_CATEGORIES:
        return api_error("Unsupported hazard category", 422, "invalid_category")
    if not is_valid_coordinate(body.latitude, body.longitude):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    # Validate optional image upload before writing DB row
    saved_image_meta = None
    if upload_file and upload_file.filename:
        mime = (upload_file.mimetype or "").lower()
        if mime not in ALLOWED_MIME:
            return api_error("Only JPEG, PNG, or WebP images are permitted", 422, "invalid_file_type")
        data = upload_file.read()
        size_bytes = len(data)
        if size_bytes == 0 or size_bytes > current_app.config["MAX_UPLOAD_BYTES"]:
            return api_error("Image must be between 1 byte and 5 MB", 422, "invalid_file_size")
        ext = ".jpg" if mime == "image/jpeg" else (".png" if mime == "image/png" else ".webp")
        safe_name = f"{uuid.uuid4()}_{secure_filename(upload_file.filename)[:40]}{ext}"
        upload_dir = os.path.join(current_app.instance_path, current_app.config["UPLOAD_LOCAL_DIR"])
        os.makedirs(upload_dir, exist_ok=True)
        local_path = os.path.join(upload_dir, safe_name)
        with open(local_path, "wb") as f:
            f.write(data)
        saved_image_meta = {"storage_path": f"local://{safe_name}", "mime_type": mime, "size_bytes": size_bytes}

    # Duplicate report proximity check (same category within 100m in last 2 hours)
    now = datetime.now(timezone.utc)
    recent_cutoff = now - timedelta(hours=2)
    recent_same = HazardReport.query.filter(
        HazardReport.category == body.category,
        HazardReport.created_at >= recent_cutoff,
        HazardReport.verification_status.in_(["pending", "under_review", "verified"]),
    ).all()
    duplicate_candidate = next(
        (r for r in recent_same if haversine_km(body.latitude, body.longitude, r.latitude, r.longitude) <= 0.1),
        None,
    )

    expiry_hours = CATEGORY_EXPIRY_HOURS.get(body.category, 72)
    report = HazardReport(
        reporter_id=g.user_id,
        category=body.category,
        severity=body.severity,
        description=body.description.strip(),
        latitude=body.latitude,
        longitude=body.longitude,
        verification_status="pending",
        ai_suggested_category=body.ai_suggested_category,
        ai_confidence=body.ai_confidence,
        ai_user_confirmed=body.ai_user_confirmed,
        expires_at=now + timedelta(hours=expiry_hours),
    )
    db.session.add(report)
    db.session.flush()

    if saved_image_meta:
        db.session.add(HazardImage(report_id=report.id, **saved_image_meta))

    db.session.commit()
    res = _serialize_report(report)
    res["possible_duplicate_id"] = duplicate_candidate.id if duplicate_candidate else None
    return api_response(res, message="Hazard report submitted for review", status_code=201)


@crowd_bp.get("/<report_id>")
@require_auth
def get_report(report_id: str):
    report = db.session.get(HazardReport, report_id)
    if not report:
        return api_error("Report not found", 404, "not_found")
    return api_response(_serialize_report(report))


@crowd_bp.post("/<report_id>/vote")
@require_auth
@rate_limit("report_vote", max_requests=20, window_seconds=120)
def vote_report(report_id: str):
    report = db.session.get(HazardReport, report_id)
    if not report:
        return api_error("Report not found", 404, "not_found")
    if report.reporter_id == g.user_id:
        return api_error("Reporters cannot confirm or dispute their own report", 403, "self_vote_forbidden")

    try:
        body = VoteSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid vote payload", 422, "validation_error", exc.errors())

    existing = ReportVote.query.filter_by(report_id=report.id, user_id=g.user_id).first()
    if existing:
        if existing.vote_type == body.vote_type:
            return api_response(_serialize_report(report), message="Vote already recorded")
        # Switch vote
        if existing.vote_type == "confirm":
            report.confirmations_count = max(0, report.confirmations_count - 1)
        else:
            report.disputes_count = max(0, report.disputes_count - 1)
        existing.vote_type = body.vote_type
    else:
        db.session.add(ReportVote(report_id=report.id, user_id=g.user_id, vote_type=body.vote_type))

    if body.vote_type == "confirm":
        report.confirmations_count += 1
        if report.verification_status == "pending" and report.confirmations_count >= 2:
            report.verification_status = "under_review"
    else:
        report.disputes_count += 1

    db.session.commit()
    return api_response(_serialize_report(report), message="Community feedback recorded")


@crowd_bp.post("/classify-draft")
@require_auth
def classify_report_draft():
    """Suggests hazard category/severity from draft text or image metadata; user confirmation required."""
    try:
        body = DraftClassifySchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid draft classification request", 422, "validation_error", exc.errors())

    text = f"{body.description} {body.image_hint or ''}".lower()
    rules = [
        ("waterlogging", ("water", "flood", "drain", "puddle", "rain", "jal")),
        ("pothole", ("pothole", "crater", "pit", "gadda", "broken road", "damage")),
        ("poor_lighting", ("dark", "light", "lamp", "andhera", "streetlight")),
        ("construction", ("construction", "barricade", "digging", "metro work", "repair")),
        ("traffic_congestion", ("traffic", "jam", "blocked", "obstruction", "congestion")),
        ("accident", ("accident", "crash", "collision", "injured")),
        ("unsafe_road", ("unsafe", "slippery", "missing rail", "landslide")),
    ]
    suggested = "other"
    confidence = 0.45
    for cat, kws in rules:
        if any(k in text for k in kws):
            suggested = cat
            confidence = 0.78
            break
    sev = "high" if any(w in text for w in ("accident", "deep", "dark", "flood", "blocked", "severe")) else "medium"
    return api_response(
        {
            "suggested_category": suggested,
            "suggested_severity": sev,
            "confidence": confidence,
            "requires_user_confirmation": True,
            "note": "AI suggestion is assistive only. Please confirm or adjust before submitting.",
        }
    )
