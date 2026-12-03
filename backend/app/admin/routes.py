from datetime import datetime, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_admin
from app.models import (
    AuditLog,
    EnvironmentalMetric,
    HazardReport,
    HazardVerification,
    ModerationAction,
    Notification,
    PointTransaction,
    Profile,
    Reward,
    RewardRedemption,
    SosIncident,
    Trip,
)
from app.rewards.service import award_points_idempotent, evaluate_user_badges

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")


class UserStatusSchema(BaseModel):
    account_status: str = Field(pattern="^(active|suspended)$")
    reason: str = Field(min_length=3, max_length=300)


class ModerateReportSchema(BaseModel):
    decision: str = Field(pattern="^(under_review|verified|rejected|expired)$")
    reason: str = Field(min_length=3, max_length=400)


class PointsAdjustSchema(BaseModel):
    points: int = Field(ge=-5000, le=5000)
    reason: str = Field(min_length=5, max_length=300)


class RewardCreateSchema(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    partner_name: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=5, max_length=600)
    points_cost: int = Field(ge=10, le=100000)
    stock_remaining: int | None = Field(default=None, ge=0)
    is_active: bool = True
    terms: str | None = Field(default=None, max_length=500)


class SosStatusSchema(BaseModel):
    status: str = Field(pattern="^(acknowledged|resolved)$")
    notes: str | None = Field(default=None, max_length=300)


def _record_audit(action: str, target_type: str, target_id: str, reason: str, meta: dict | None = None):
    db.session.add(
        AuditLog(
            actor_id=g.user_id,
            actor_role=g.admin_role,
            action=action,
            target_type=target_type,
            target_id=target_id,
            reason=reason,
            meta=meta or {},
        )
    )


@admin_bp.get("/analytics")
@require_admin()
def admin_analytics():
    total_users = Profile.query.count()
    active_users = Profile.query.filter_by(account_status="active").count()
    total_trips = Trip.query.count()
    completed_trips = Trip.query.filter_by(status="completed").count()
    total_reports = HazardReport.query.count()
    pending_reports = HazardReport.query.filter(
        HazardReport.verification_status.in_(["pending", "under_review"])
    ).count()
    verified_reports = HazardReport.query.filter_by(verification_status="verified").count()
    active_sos = SosIncident.query.filter(
        SosIncident.status.in_(["created", "notification_pending", "notification_sent", "acknowledged"])
    ).count()
    points_awarded = (
        db.session.query(db.func.coalesce(db.func.sum(PointTransaction.points), 0))
        .filter(PointTransaction.points > 0)
        .scalar()
        or 0
    )
    redemptions_count = RewardRedemption.query.count()
    total_co2_saved = (
        db.session.query(db.func.coalesce(db.func.sum(EnvironmentalMetric.estimated_co2_saved_kg), 0.0))
        .scalar()
        or 0.0
    )
    ai_assisted_reports = HazardReport.query.filter(HazardReport.ai_user_confirmed.is_(True)).count()

    mode_rows = (
        db.session.query(Trip.transport_mode, db.func.count(Trip.id))
        .filter(Trip.status == "completed")
        .group_by(Trip.transport_mode)
        .all()
    )
    hazard_rows = (
        db.session.query(HazardReport.category, db.func.count(HazardReport.id))
        .group_by(HazardReport.category)
        .all()
    )
    sos_rows = (
        db.session.query(SosIncident.status, db.func.count(SosIncident.id))
        .group_by(SosIncident.status)
        .all()
    )

    return api_response(
        {
            "total_users": total_users,
            "active_users": active_users,
            "total_trips": total_trips,
            "completed_trips": completed_trips,
            "total_reports": total_reports,
            "pending_reports": pending_reports,
            "verified_reports": verified_reports,
            "ai_assisted_reports": ai_assisted_reports,
            "active_sos_incidents": active_sos,
            "total_points_awarded": int(points_awarded),
            "rewards_redeemed": redemptions_count,
            "total_co2_saved_kg": round(float(total_co2_saved), 3),
            "mode_breakdown": {m: c for m, c in mode_rows},
            "hazard_categories": {cat: c for cat, c in hazard_rows},
            "sos_by_status": {st: c for st, c in sos_rows},
            "service_health": "healthy",
        }
    )


@admin_bp.get("/users")
@require_admin(("admin", "super_admin"))
def list_users():
    rows = Profile.query.order_by(Profile.created_at.desc()).limit(100).all()
    return api_response(
        [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "display_name": u.display_name,
                "home_city": u.home_city,
                "account_status": u.account_status,
                "email_verified": u.email_verified,
                "points_balance": u.points_balance,
                "created_at": u.created_at.isoformat(),
            }
            for u in rows
        ]
    )


@admin_bp.patch("/users/<user_id>/status")
@require_admin(("admin", "super_admin"))
def update_user_status(user_id: str):
    user = db.session.get(Profile, user_id)
    if not user:
        return api_error("User not found", 404, "not_found")
    try:
        body = UserStatusSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid user status payload", 422, "validation_error", exc.errors())

    user.account_status = body.account_status
    _record_audit("user_status_updated", "profile", user.id, body.reason, {"status": body.account_status})
    db.session.commit()
    return api_response({"id": user.id, "account_status": user.account_status}, message="User status updated")


@admin_bp.post("/users/<user_id>/points")
@require_admin(("admin", "super_admin"))
def adjust_user_points(user_id: str):
    user = db.session.get(Profile, user_id)
    if not user:
        return api_error("User not found", 404, "not_found")
    try:
        body = PointsAdjustSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid points adjustment", 422, "validation_error", exc.errors())
    if body.points == 0:
        return api_error("Adjustment must be non-zero", 422, "invalid_points")
    if user.points_balance + body.points < 0:
        return api_error("Adjustment would cause negative balance", 400, "negative_balance")

    audit = AuditLog(
        actor_id=g.user_id,
        actor_role=g.admin_role,
        action="points_adjusted",
        target_type="profile",
        target_id=user.id,
        reason=body.reason,
        meta={"points": body.points},
    )
    db.session.add(audit)
    db.session.flush()

    award_points_idempotent(
        user_id=user.id,
        transaction_type="admin_adjustment",
        points=body.points,
        reference_type="audit_log",
        reference_id=audit.id,
        description=f"Admin adjustment: {body.reason}",
    )
    db.session.commit()
    return api_response({"user_id": user.id, "points_balance": user.points_balance}, message="Points adjusted")


@admin_bp.get("/reports")
@require_admin()
def list_admin_reports():
    status = request.args.get("status")
    q = HazardReport.query
    if status:
        q = q.filter_by(verification_status=status)
    rows = q.order_by(HazardReport.created_at.desc()).limit(100).all()
    return api_response(
        [
            {
                "id": r.id,
                "reporter_id": r.reporter_id,
                "category": r.category,
                "severity": r.severity,
                "description": r.description,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "verification_status": r.verification_status,
                "confirmations_count": r.confirmations_count,
                "disputes_count": r.disputes_count,
                "ai_suggested_category": r.ai_suggested_category,
                "ai_confidence": r.ai_confidence,
                "ai_user_confirmed": r.ai_user_confirmed,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    )


@admin_bp.post("/reports/<report_id>/moderate")
@require_admin()
def moderate_report(report_id: str):
    report = db.session.get(HazardReport, report_id)
    if not report:
        return api_error("Report not found", 404, "not_found")
    try:
        body = ModerateReportSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid moderation decision", 422, "validation_error", exc.errors())

    prev_status = report.verification_status
    report.verification_status = body.decision
    action_map = {"under_review": "under_review", "verified": "verify", "rejected": "reject", "expired": "expire"}

    db.session.add(
        HazardVerification(
            report_id=report.id,
            reviewer_id=g.user_id,
            decision=body.decision,
            notes=body.reason,
        )
    )
    db.session.add(
        ModerationAction(
            report_id=report.id,
            admin_id=g.user_id,
            action=action_map[body.decision],
            reason=body.reason,
        )
    )
    _record_audit(
        "report_moderated",
        "hazard_report",
        report.id,
        body.reason,
        {"from": prev_status, "to": body.decision},
    )

    if body.decision == "verified":
        _, awarded = award_points_idempotent(
            user_id=report.reporter_id,
            transaction_type="hazard_verified",
            points=25,
            reference_type="hazard_report",
            reference_id=report.id,
            description=f"Verified community hazard report ({report.category})",
        )
        if awarded:
            evaluate_user_badges(report.reporter_id)
            db.session.add(
                Notification(
                    user_id=report.reporter_id,
                    category="community",
                    title="Hazard Report Verified",
                    body="Your community hazard report was verified. 25 Eco Points credited.",
                )
            )

    db.session.commit()
    return api_response(
        {"id": report.id, "verification_status": report.verification_status},
        message="Report moderation recorded",
    )


@admin_bp.get("/rewards")
@require_admin(("admin", "super_admin"))
def admin_list_rewards():
    rows = Reward.query.order_by(Reward.created_at.desc()).all()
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
                "is_active": r.is_active,
            }
            for r in rows
        ]
    )


@admin_bp.post("/rewards")
@require_admin(("admin", "super_admin"))
def admin_create_reward():
    try:
        body = RewardCreateSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid reward payload", 422, "validation_error", exc.errors())

    reward = Reward(**body.model_dump())
    db.session.add(reward)
    db.session.flush()
    _record_audit("reward_created", "reward", reward.id, "Admin created reward", {"title": reward.title})
    db.session.commit()
    return api_response({"id": reward.id, "title": reward.title}, message="Reward created", status_code=201)


@admin_bp.get("/sos")
@require_admin()
def admin_list_sos():
    rows = SosIncident.query.order_by(SosIncident.created_at.desc()).limit(100).all()
    return api_response(
        [
            {
                "id": s.id,
                "user_id": s.user_id,
                "status": s.status,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "trigger_source": s.trigger_source,
                "notes": s.notes,
                "created_at": s.created_at.isoformat(),
            }
            for s in rows
        ]
    )


@admin_bp.post("/sos/<incident_id>/status")
@require_admin()
def admin_update_sos(incident_id: str):
    inc = db.session.get(SosIncident, incident_id)
    if not inc:
        return api_error("SOS incident not found", 404, "not_found")
    try:
        body = SosStatusSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid SOS status update", 422, "validation_error", exc.errors())

    inc.status = body.status
    if body.status == "resolved":
        inc.resolved_at = datetime.now(timezone.utc)
    _record_audit("sos_status_updated", "sos_incident", inc.id, body.notes or body.status, {"status": body.status})
    db.session.commit()
    return api_response({"id": inc.id, "status": inc.status}, message="SOS incident updated")


@admin_bp.get("/audit-logs")
@require_admin(("admin", "super_admin"))
def list_audit_logs():
    rows = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(100).all()
    return api_response(
        [
            {
                "id": a.id,
                "actor_id": a.actor_id,
                "actor_role": a.actor_role,
                "action": a.action,
                "target_type": a.target_type,
                "target_id": a.target_id,
                "reason": a.reason,
                "metadata": a.meta,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows
        ]
    )
