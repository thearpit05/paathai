from datetime import date
from sqlalchemy import inspect, text
from app.extensions import db
from app.models import Badge, EmissionFactor, MobilityChallenge, Reward


def ensure_v1_1_columns() -> None:
    """Safely adds v1.1 columns to pre-existing SQLite/dev tables without losing user data."""
    inspector = inspect(db.engine)
    table_names = set(inspector.get_table_names())
    alter_statements = {
        "saved_locations": {
            "place_type": "ALTER TABLE saved_locations ADD COLUMN place_type VARCHAR(40) NOT NULL DEFAULT 'general'",
            "locality": "ALTER TABLE saved_locations ADD COLUMN locality VARCHAR(120)",
            "city": "ALTER TABLE saved_locations ADD COLUMN city VARCHAR(120)",
            "is_favourite": "ALTER TABLE saved_locations ADD COLUMN is_favourite BOOLEAN NOT NULL DEFAULT 1",
        },
        "user_preferences": {
            "avoid_stairs": "ALTER TABLE user_preferences ADD COLUMN avoid_stairs BOOLEAN NOT NULL DEFAULT 0",
            "wheelchair_friendly": "ALTER TABLE user_preferences ADD COLUMN wheelchair_friendly BOOLEAN NOT NULL DEFAULT 0",
            "prefer_accessible_transit": "ALTER TABLE user_preferences ADD COLUMN prefer_accessible_transit BOOLEAN NOT NULL DEFAULT 0",
            "prefer_footpaths": "ALTER TABLE user_preferences ADD COLUMN prefer_footpaths BOOLEAN NOT NULL DEFAULT 0",
            "reduce_walking": "ALTER TABLE user_preferences ADD COLUMN reduce_walking BOOLEAN NOT NULL DEFAULT 0",
        },
        "journey_alerts": {
            "requires_check_in": "ALTER TABLE journey_alerts ADD COLUMN requires_check_in BOOLEAN NOT NULL DEFAULT 0",
            "user_confirmed_safe_at": "ALTER TABLE journey_alerts ADD COLUMN user_confirmed_safe_at DATETIME",
            "escalated_at": "ALTER TABLE journey_alerts ADD COLUMN escalated_at DATETIME",
            "dedupe_key": "ALTER TABLE journey_alerts ADD COLUMN dedupe_key VARCHAR(120)",
        },
        "hazard_reports": {
            "ai_suggested_category": "ALTER TABLE hazard_reports ADD COLUMN ai_suggested_category VARCHAR(40)",
            "ai_confidence": "ALTER TABLE hazard_reports ADD COLUMN ai_confidence FLOAT",
            "ai_user_confirmed": "ALTER TABLE hazard_reports ADD COLUMN ai_user_confirmed BOOLEAN NOT NULL DEFAULT 0",
        },
    }
    for tbl, cols in alter_statements.items():
        if tbl not in table_names:
            continue
        existing = {c["name"] for c in inspector.get_columns(tbl)}
        for col_name, ddl in cols.items():
            if col_name not in existing:
                db.session.execute(text(ddl))
    db.session.commit()


def ensure_reference_data() -> None:
    """Seed documented emission factors, badges, starter rewards, and eco challenges idempotently."""
    factors = [
        {
            "transport_mode": "walking",
            "co2_kg_per_pkm": 0.0,
            "baseline_car_kg_per_pkm": 0.171,
            "source_name": "UK DESNZ / DEFRA GHG Conversion Factors & IPCC AR6 Urban Transport Baseline",
            "reference_date": date(2024, 6, 1),
            "calculation_method": "Zero tailpipe/propulsion emissions vs average single-occupancy passenger car (0.171 kg CO2e/pkm).",
            "unit": "kg CO2e / passenger-km",
            "version": "2024.1",
        },
        {
            "transport_mode": "cycling",
            "co2_kg_per_pkm": 0.0,
            "baseline_car_kg_per_pkm": 0.171,
            "source_name": "UK DESNZ / DEFRA GHG Conversion Factors & IPCC AR6 Urban Transport Baseline",
            "reference_date": date(2024, 6, 1),
            "calculation_method": "Human-powered bicycle; zero propulsion emissions vs average passenger car (0.171 kg CO2e/pkm).",
            "unit": "kg CO2e / passenger-km",
            "version": "2024.1",
        },
        {
            "transport_mode": "public_transit",
            "co2_kg_per_pkm": 0.041,
            "baseline_car_kg_per_pkm": 0.171,
            "source_name": "India GHG Program Urban Bus & Metro Average + UK DESNZ Reference",
            "reference_date": date(2024, 6, 1),
            "calculation_method": "Occupancy-weighted urban bus & metro rail average (0.041 kg CO2e/pkm) vs passenger car (0.171 kg CO2e/pkm).",
            "unit": "kg CO2e / passenger-km",
            "version": "2024.1",
        },
        {
            "transport_mode": "two_wheeler",
            "co2_kg_per_pkm": 0.058,
            "baseline_car_kg_per_pkm": 0.171,
            "source_name": "India GHG Program Road Transport Emission Factors (Two-Wheeler Petrol <150cc)",
            "reference_date": date(2024, 6, 1),
            "calculation_method": "Distance-based petrol two-wheeler commuter factor (0.058 kg CO2e/pkm) vs passenger car (0.171 kg CO2e/pkm).",
            "unit": "kg CO2e / passenger-km",
            "version": "2024.1",
        },
        {
            "transport_mode": "car",
            "co2_kg_per_pkm": 0.171,
            "baseline_car_kg_per_pkm": 0.171,
            "source_name": "UK DESNZ / DEFRA Average Passenger Car (Unknown Fuel)",
            "reference_date": date(2024, 6, 1),
            "calculation_method": "Reference baseline passenger car emission factor (0.171 kg CO2e/pkm); savings = 0 against baseline.",
            "unit": "kg CO2e / passenger-km",
            "version": "2024.1",
        },
    ]
    for row in factors:
        existing = EmissionFactor.query.filter_by(
            transport_mode=row["transport_mode"], version=row["version"]
        ).first()
        if not existing:
            db.session.add(EmissionFactor(**row, is_active=True))

    badges = [
        ("first_green_trip", "First Green Step", "Complete your first verified sustainable trip.", "completed_trips", 1),
        ("carbon_saver_10", "10 kg CO2 Saver", "Save an estimated 10 kg of CO2 through sustainable commutes.", "co2_saved_kg", 10),
        ("safety_guardian", "Community Spotter", "Submit 3 verified community road hazard reports.", "verified_reports", 3),
        ("eco_centurion", "Eco Centurion", "Earn 500 Eco Points in your PAATHAI ledger.", "total_points_earned", 500),
    ]
    for code, name, desc, ctype, thresh in badges:
        if not Badge.query.filter_by(code=code).first():
            db.session.add(
                Badge(
                    code=code,
                    name=name,
                    description=desc,
                    criteria_type=ctype,
                    criteria_threshold=thresh,
                )
            )

    rewards = [
        (
            "Metro Transit Day Pass Credit",
            "Transit",
            "PAATHAI Mobility Partners",
            "Redeem for a digital transit pass voucher code applicable on participating metro/bus networks.",
            250,
            100,
            "Valid for 30 days after issuance. Non-transferable.",
        ),
        (
            "Cycle Share 60-Min Ride Voucher",
            "Micromobility",
            "GreenPedal Urban Bikes",
            "Unlock 60 minutes of docked e-bike or cycle share riding.",
            150,
            200,
            "Single-use voucher code. Subject to local city availability.",
        ),
        (
            "1 Native Sapling Plantation Certificate",
            "Sustainability",
            "Urban Canopy Initiative",
            "Sponsors 1 native sapling planted in an urban green corridor with batch tracking.",
            400,
            500,
            "Planting conducted in monthly verified batches.",
        ),
    ]
    for title, cat, partner, desc, cost, stock, terms in rewards:
        if not Reward.query.filter_by(title=title).first():
            db.session.add(
                Reward(
                    title=title,
                    category=cat,
                    partner_name=partner,
                    description=desc,
                    points_cost=cost,
                    stock_remaining=stock,
                    is_active=True,
                    terms=terms,
                )
            )

    challenges = [
        ("weekly_walk_10km", "Weekly 10 km Walker", "Log 10 km of verified walking trips within 7 days.", "walking_km", 10.0, 80, 7),
        ("weekly_cycle_15km", "Cycle Commuter 15 km", "Complete 15 km of verified cycling trips in 7 days.", "cycling_km", 15.0, 120, 7),
        ("transit_5_rides", "Public Transit Champion", "Take 5 verified public transit trips this week.", "transit_trips", 5.0, 100, 7),
        ("co2_milestone_5kg", "5 kg Carbon Saver", "Save an estimated 5 kg of CO2 compared to solo car travel.", "co2_saved_kg", 5.0, 150, 30),
    ]
    for code, title, desc, ctype, target, pts, days in challenges:
        if not MobilityChallenge.query.filter_by(code=code).first():
            db.session.add(
                MobilityChallenge(
                    code=code,
                    title=title,
                    description=desc,
                    challenge_type=ctype,
                    target_value=target,
                    reward_points=pts,
                    duration_days=days,
                    is_active=True,
                )
            )

    db.session.commit()
