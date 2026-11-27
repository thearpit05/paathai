from datetime import datetime, timedelta, timezone
from flask import Blueprint, g
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import ChallengeParticipant, EnvironmentalMetric, MobilityChallenge, Trip
from app.rewards.service import award_points_idempotent

challenges_bp = Blueprint("challenges", __name__, url_prefix="/api/v1/challenges")


def _compute_challenge_progress(user_id: str, ch: MobilityChallenge) -> float:
    cutoff = datetime.now(timezone.utc) - timedelta(days=ch.duration_days)
    trips = Trip.query.filter(
        Trip.user_id == user_id,
        Trip.status == "completed",
        Trip.completed_at >= cutoff,
    ).all()

    if ch.challenge_type == "walking_km":
        return round(sum(t.actual_distance_km for t in trips if t.transport_mode == "walking"), 2)
    if ch.challenge_type == "cycling_km":
        return round(sum(t.actual_distance_km for t in trips if t.transport_mode == "cycling"), 2)
    if ch.challenge_type == "transit_trips":
        return float(sum(1 for t in trips if t.transport_mode == "public_transit"))
    if ch.challenge_type == "co2_saved_kg":
        saved = (
            db.session.query(db.func.coalesce(db.func.sum(EnvironmentalMetric.estimated_co2_saved_kg), 0.0))
            .filter(EnvironmentalMetric.user_id == user_id, EnvironmentalMetric.created_at >= cutoff)
            .scalar()
            or 0.0
        )
        return round(float(saved), 2)
    if ch.challenge_type == "streak_days":
        unique_days = {
            (t.completed_at if t.completed_at.tzinfo else t.completed_at.replace(tzinfo=timezone.utc)).date()
            for t in trips
            if t.completed_at and t.transport_mode in ("walking", "cycling", "public_transit")
        }
        return float(len(unique_days))
    return 0.0


@challenges_bp.get("")
@require_auth
def list_challenges():
    challenges = MobilityChallenge.query.filter_by(is_active=True).order_by(MobilityChallenge.reward_points.asc()).all()
    participants = {
        cp.challenge_id: cp
        for cp in ChallengeParticipant.query.filter_by(user_id=g.user_id).all()
    }
    output = []
    for ch in challenges:
        part = participants.get(ch.id)
        progress = _compute_challenge_progress(g.user_id, ch)
        output.append(
            {
                "id": ch.id,
                "code": ch.code,
                "title": ch.title,
                "description": ch.description,
                "challenge_type": ch.challenge_type,
                "target_value": ch.target_value,
                "reward_points": ch.reward_points,
                "duration_days": ch.duration_days,
                "joined": part is not None,
                "progress_value": progress,
                "progress_pct": min(100, int(round((progress / ch.target_value) * 100))) if ch.target_value > 0 else 0,
                "eligible_to_claim": bool(part and progress >= ch.target_value and part.reward_claimed_at is None),
                "claimed": bool(part and part.reward_claimed_at is not None),
            }
        )
    return api_response(output, message="Mobility challenges loaded")


@challenges_bp.post("/<challenge_id>/join")
@require_auth
def join_challenge(challenge_id: str):
    ch = db.session.get(MobilityChallenge, challenge_id)
    if not ch or not ch.is_active:
        return api_error("Challenge not found", 404, "not_found")
    existing = ChallengeParticipant.query.filter_by(challenge_id=ch.id, user_id=g.user_id).first()
    if existing:
        return api_response({"joined": True}, message="Already joined challenge")
    db.session.add(ChallengeParticipant(challenge_id=ch.id, user_id=g.user_id))
    db.session.commit()
    return api_response({"joined": True}, message=f"Joined challenge: {ch.title}", status_code=201)


@challenges_bp.post("/<challenge_id>/claim")
@require_auth
def claim_challenge_reward(challenge_id: str):
    ch = db.session.get(MobilityChallenge, challenge_id)
    if not ch or not ch.is_active:
        return api_error("Challenge not found", 404, "not_found")

    part = ChallengeParticipant.query.filter_by(challenge_id=ch.id, user_id=g.user_id).first()
    if not part:
        return api_error("Join the challenge before claiming rewards", 400, "not_joined")
    if part.reward_claimed_at is not None:
        return api_response(
            {"claimed": True, "points_awarded": 0, "points_balance": g.current_user.points_balance},
            message="Challenge reward already claimed",
        )

    progress = _compute_challenge_progress(g.user_id, ch)
    if progress < ch.target_value:
        return api_error(
            f"Challenge target not yet reached ({progress}/{ch.target_value})",
            400,
            "target_not_met",
        )

    _, awarded = award_points_idempotent(
        user_id=g.user_id,
        transaction_type="challenge_bonus",
        points=ch.reward_points,
        reference_type="challenge",
        reference_id=ch.id,
        description=f"Completed eco challenge: {ch.title}",
    )
    now = datetime.now(timezone.utc)
    part.completed_at = now
    part.reward_claimed_at = now
    db.session.commit()

    return api_response(
        {
            "claimed": True,
            "points_awarded": ch.reward_points if awarded else 0,
            "points_balance": g.current_user.points_balance,
        },
        message="Challenge reward credited!",
    )
