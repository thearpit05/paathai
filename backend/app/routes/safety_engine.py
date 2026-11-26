from datetime import datetime, timezone
from app.common.geo import haversine_km
from app.models import HazardReport

SEVERITY_PENALTY = {"low": 4.0, "medium": 9.0, "high": 16.0}
STATUS_WEIGHT = {"verified": 1.0, "under_review": 0.55, "pending": 0.35}
CATEGORY_WEIGHT = {
    "accident": 1.3,
    "unsafe_road": 1.3,
    "poor_lighting": 1.15,
    "waterlogging": 1.1,
    "pothole": 0.9,
    "construction": 0.8,
    "traffic_congestion": 0.65,
    "other": 0.75,
}


def score_route_safety(geometry: list[list[float]], corridor_radius_km: float = 0.6) -> dict:
    """
    Transparent, explainable route safety estimate derived from active community reports
    within `corridor_radius_km` of sampled route vertices.
    Never claims safety without data; explicitly reports confidence and caveats.
    """
    now = datetime.now(timezone.utc)
    if not geometry:
        return {
            "safety_score": None,
            "risk_category": "insufficient_data",
            "data_confidence": "none",
            "factors": ["No route geometry available to evaluate corridor hazards."],
            "nearby_verified_incidents": 0,
            "nearby_unverified_reports": 0,
            "disclaimer": "Route safety score could not be computed due to missing geometry.",
            "last_updated": now.isoformat(),
        }

    # Sample up to 25 points evenly along the route for predictable latency
    step = max(1, len(geometry) // 25)
    sampled = geometry[::step]
    if geometry[-1] not in sampled:
        sampled.append(geometry[-1])

    active_reports = HazardReport.query.filter(
        HazardReport.verification_status.in_(["verified", "under_review", "pending"]),
        HazardReport.expires_at > now,
    ).all()

    matched_verified = []
    matched_unverified = []
    total_penalty = 0.0

    for report in active_reports:
        min_dist = min(haversine_km(pt[0], pt[1], report.latitude, report.longitude) for pt in sampled)
        if min_dist <= corridor_radius_km:
            created = report.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            age_hours = max(0.0, (now - created).total_seconds() / 3600.0)
            recency_decay = max(0.35, 1.0 - (age_hours / 168.0))  # 7-day decay floor
            sev = SEVERITY_PENALTY.get(report.severity, 8.0)
            stat = STATUS_WEIGHT.get(report.verification_status, 0.35)
            cat = CATEGORY_WEIGHT.get(report.category, 0.8)
            total_penalty += sev * stat * cat * recency_decay

            if report.verification_status == "verified":
                matched_verified.append(report)
            else:
                matched_unverified.append(report)

    total_matched = len(matched_verified) + len(matched_unverified)

    # Without historical municipal/crime feeds, data coverage is strictly bounded by community report coverage
    if total_matched == 0:
        data_confidence = "low"
        factors = [
            "No active community hazard reports found along this corridor.",
            "Caution: Zero reports may reflect sparse community coverage rather than confirmed safety.",
        ]
        score = 78.0  # Conservative baseline instead of claiming 100/100 "guaranteed safe"
    else:
        data_confidence = "medium" if len(matched_verified) > 0 else "low"
        score = round(max(15.0, min(95.0, 88.0 - total_penalty)), 1)
        factors = []
        if matched_verified:
            cats = ", ".join(sorted({r.category.replace("_", " ") for r in matched_verified}))
            factors.append(f"{len(matched_verified)} verified hazard(s) nearby: {cats}.")
        if matched_unverified:
            factors.append(f"{len(matched_unverified)} unverified community report(s) pending review.")

    if score >= 75:
        risk_category = "lower_reported_risk"
    elif score >= 50:
        risk_category = "moderate_caution"
    else:
        risk_category = "elevated_caution"

    return {
        "safety_score": score,
        "risk_category": risk_category,
        "data_confidence": data_confidence,
        "factors": factors,
        "nearby_verified_incidents": len(matched_verified),
        "nearby_unverified_reports": len(matched_unverified),
        "disclaimer": "Safety score is an estimate based on available community reports and does not guarantee personal safety.",
        "last_updated": now.isoformat(),
    }
