from app.models import EmissionFactor


def calculate_environmental_impact(transport_mode: str, distance_km: float) -> dict:
    """
    Calculates estimated CO2 emissions and savings against the documented
    single-occupancy passenger car baseline using versioned emission factors.
    """
    factor = (
        EmissionFactor.query.filter_by(transport_mode=transport_mode, is_active=True)
        .order_by(EmissionFactor.version.desc())
        .first()
    )
    if not factor:
        raise ValueError(f"No active emission factor configured for mode '{transport_mode}'")

    safe_dist = max(0.0, float(distance_km))
    estimated_co2_kg = round(safe_dist * factor.co2_kg_per_pkm, 3)
    baseline_co2_kg = round(safe_dist * factor.baseline_car_kg_per_pkm, 3)
    estimated_co2_saved_kg = round(max(0.0, baseline_co2_kg - estimated_co2_kg), 3)

    return {
        "emission_factor_id": factor.id,
        "transport_mode": transport_mode,
        "distance_km": round(safe_dist, 2),
        "estimated_co2_kg": estimated_co2_kg,
        "baseline_car_co2_kg": baseline_co2_kg,
        "estimated_co2_saved_kg": estimated_co2_saved_kg,
        "is_estimate": True,
        "factor_version": factor.version,
        "factor_source": factor.source_name,
        "reference_date": factor.reference_date.isoformat(),
        "calculation_method": factor.calculation_method,
        "unit": factor.unit,
    }
