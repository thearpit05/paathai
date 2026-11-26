from datetime import date
from app.extensions import db
from app.models import Badge, EmissionFactor, Reward


def ensure_reference_data() -> None:
    """Seed documented emission factors, badges, and starter rewards idempotently."""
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

    db.session.commit()
