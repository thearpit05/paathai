-- PAATHAI Seed Reference Data: Documented Emission Factors, Badges & Initial Rewards
-- Migration: 0003_seed_reference_data.sql

INSERT INTO emission_factors (transport_mode, co2_kg_per_pkm, baseline_car_kg_per_pkm, source_name, reference_date, calculation_method, unit, version, is_active)
VALUES
    ('walking', 0.000, 0.171, 'UK DESNZ / DEFRA GHG Conversion Factors & IPCC AR6 Urban Transport Baseline', '2024-06-01', 'Well-to-Wheel passenger-km factor; zero tailpipe/propulsion fuel emissions vs average passenger car baseline (0.171 kg CO2e/pkm)', 'kg CO2e / passenger-km', '2024.1', TRUE),
    ('cycling', 0.000, 0.171, 'UK DESNZ / DEFRA GHG Conversion Factors & IPCC AR6 Urban Transport Baseline', '2024-06-01', 'Well-to-Wheel human-powered bicycle; zero propulsion emissions vs average passenger car baseline (0.171 kg CO2e/pkm)', 'kg CO2e / passenger-km', '2024.1', TRUE),
    ('public_transit', 0.041, 0.171, 'India GHG Program Urban Bus & Metro Rail Average + UK DESNZ Reference', '2024-06-01', 'Blended urban bus/metro occupancy-weighted factor (0.041 kg CO2e/pkm) compared against average single-occupancy passenger car (0.171 kg CO2e/pkm)', 'kg CO2e / passenger-km', '2024.1', TRUE),
    ('two_wheeler', 0.058, 0.171, 'India GHG Program Road Transport Emission Factors (Two-Wheeler Petrol <150cc)', '2024-06-01', 'Distance-based tailpipe + upstream fuel factor for typical Indian commuter motorcycle/scooter vs passenger car baseline', 'kg CO2e / passenger-km', '2024.1', TRUE),
    ('car', 0.171, 0.171, 'UK DESNZ / DEFRA Average Petrol/Diesel Passenger Car (Unknown Fuel)', '2024-06-01', 'Reference baseline passenger car emission factor (0.171 kg CO2e/pkm); savings = 0 against baseline', 'kg CO2e / passenger-km', '2024.1', TRUE)
ON CONFLICT (transport_mode, version) DO NOTHING;

INSERT INTO badges (code, name, description, criteria_type, criteria_threshold)
VALUES
    ('first_green_trip', 'First Green Step', 'Complete your first verified sustainable trip.', 'completed_trips', 1),
    ('carbon_saver_10', '10 kg CO2 Saver', 'Save an estimated 10 kg of CO2 through sustainable commutes.', 'co2_saved_kg', 10),
    ('safety_guardian', 'Community Spotter', 'Submit 3 verified community road hazard reports.', 'verified_reports', 3),
    ('eco_centurion', 'Eco Centurion', 'Earn 500 Eco Points in your PAATHAI ledger.', 'total_points_earned', 500)
ON CONFLICT (code) DO NOTHING;

INSERT INTO rewards (title, category, partner_name, description, points_cost, stock_remaining, is_active, terms)
VALUES
    ('Metro Transit Day Pass Credit', 'Transit', 'PAATHAI Mobility Partners', 'Redeem for a digital transit pass voucher code applicable on participating metro/bus networks.', 250, 100, TRUE, 'Valid for 30 days after issuance. Non-transferable.'),
    ('Cycle Share 60-Min Ride Voucher', 'Micromobility', 'GreenPedal Urban Bikes', 'Unlock 60 minutes of docked e-bike or cycle share riding.', 150, 200, TRUE, 'Single-use voucher code. Subject to local city availability.'),
    ('1 Native Sapling Plantation Certificate', 'Sustainability', 'Urban Canopy Initiative', 'Sponsors 1 native sapling planted in an urban green corridor with batch tracking.', 400, 500, TRUE, 'Planting conducted in monthly verified batches.')
ON CONFLICT DO NOTHING;
