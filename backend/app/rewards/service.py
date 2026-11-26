import secrets
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from app.extensions import db
from app.models import (
    Badge,
    EnvironmentalMetric,
    HazardReport,
    PointTransaction,
    Profile,
    Reward,
    RewardRedemption,
    Trip,
    UserBadge,
)


class InsufficientPointsError(Exception):
    pass


class RewardUnavailableError(Exception):
    pass


def award_points_idempotent(
    user_id: str,
    transaction_type: str,
    points: int,
    reference_type: str,
    reference_id: str,
    description: str,
) -> tuple[PointTransaction, bool]:
    """
    Records an immutable point credit/debit and atomically updates profiles.points_balance.
    Returns (transaction, created_new_bool). Idempotent via unique constraint on
    (user_id, transaction_type, reference_type, reference_id).
    """
    existing = PointTransaction.query.filter_by(
        user_id=user_id,
        transaction_type=transaction_type,
        reference_type=reference_type,
        reference_id=reference_id,
    ).first()
    if existing:
        return existing, False

    tx = PointTransaction(
        user_id=user_id,
        transaction_type=transaction_type,
        points=points,
        reference_type=reference_type,
        reference_id=reference_id,
        status="posted",
        description=description,
    )
    db.session.add(tx)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        existing = PointTransaction.query.filter_by(
            user_id=user_id,
            transaction_type=transaction_type,
            reference_type=reference_type,
            reference_id=reference_id,
        ).first()
        return existing, False

    stmt = (
        update(Profile)
        .where(Profile.id == user_id)
        .values(points_balance=Profile.points_balance + points)
    )
    db.session.execute(stmt)
    return tx, True


def evaluate_user_badges(user_id: str) -> list[str]:
    """Checks badge criteria server-side and awards newly earned badges idempotently."""
    completed_trips = Trip.query.filter_by(user_id=user_id, status="completed").count()
    co2_saved_total = (
        db.session.query(db.func.coalesce(db.func.sum(EnvironmentalMetric.estimated_co2_saved_kg), 0.0))
        .filter(EnvironmentalMetric.user_id == user_id)
        .scalar()
        or 0.0
    )
    verified_reports = HazardReport.query.filter_by(
        reporter_id=user_id, verification_status="verified"
    ).count()
    total_earned = (
        db.session.query(db.func.coalesce(db.func.sum(PointTransaction.points), 0))
        .filter(PointTransaction.user_id == user_id, PointTransaction.points > 0)
        .scalar()
        or 0
    )

    stats_map = {
        "completed_trips": float(completed_trips),
        "co2_saved_kg": float(co2_saved_total),
        "verified_reports": float(verified_reports),
        "total_points_earned": float(total_earned),
    }

    already_owned = {
        ub.badge_id for ub in UserBadge.query.filter_by(user_id=user_id).all()
    }
    newly_awarded: list[str] = []
    for badge in Badge.query.all():
        if badge.id in already_owned:
            continue
        current_val = stats_map.get(badge.criteria_type, 0.0)
        if current_val >= badge.criteria_threshold:
            db.session.add(UserBadge(user_id=user_id, badge_id=badge.id))
            newly_awarded.append(badge.name)
    return newly_awarded


def redeem_reward_atomically(user_id: str, reward_id: str, idempotency_key: str) -> tuple[RewardRedemption, bool]:
    """
    Atomically validates reward availability, stock, and user balance,
    deducting points and stock inside a single DB transaction.
    """
    existing = RewardRedemption.query.filter_by(idempotency_key=idempotency_key).first()
    if existing:
        if existing.user_id != user_id:
            raise RewardUnavailableError("Idempotency key belongs to another user")
        return existing, False

    reward = db.session.get(Reward, reward_id)
    if not reward or not reward.is_active:
        raise RewardUnavailableError("Reward is inactive or does not exist")

    # Conditional atomic balance deduction prevents negative balance and race conditions
    balance_res = db.session.execute(
        update(Profile)
        .where(Profile.id == user_id, Profile.points_balance >= reward.points_cost)
        .values(points_balance=Profile.points_balance - reward.points_cost)
    )
    if balance_res.rowcount == 0:
        raise InsufficientPointsError("Insufficient Eco Points balance for this reward")

    if reward.stock_remaining is not None:
        stock_res = db.session.execute(
            update(Reward)
            .where(Reward.id == reward_id, Reward.stock_remaining > 0)
            .values(stock_remaining=Reward.stock_remaining - 1)
        )
        if stock_res.rowcount == 0:
            db.session.rollback()
            raise RewardUnavailableError("Reward is out of stock")

    voucher_code = f"PAATHAI-{secrets.token_hex(4).upper()}"
    redemption = RewardRedemption(
        user_id=user_id,
        reward_id=reward_id,
        points_spent=reward.points_cost,
        voucher_code=voucher_code,
        status="issued",
        idempotency_key=idempotency_key,
    )
    db.session.add(redemption)
    db.session.flush()

    tx = PointTransaction(
        user_id=user_id,
        transaction_type="reward_redemption",
        points=-reward.points_cost,
        reference_type="redemption",
        reference_id=redemption.id,
        status="posted",
        description=f"Redeemed reward: {reward.title}",
    )
    db.session.add(tx)
    db.session.commit()
    return redemption, True
