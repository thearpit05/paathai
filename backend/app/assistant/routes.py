from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import EnvironmentalMetric, SavedLocation, Trip, TrustedContact

assistant_bp = Blueprint("assistant", __name__, url_prefix="/api/v1/assistant")


class InterpretSchema(BaseModel):
    utterance: str = Field(min_length=1, max_length=400)
    language: str = Field(default="auto", pattern="^(auto|en|hi)$")
    current_lat: float | None = None
    current_lng: float | None = None


@assistant_bp.post("/interpret")
@require_auth
def interpret_command():
    """
    Modular bilingual (Hindi + English) mobility assistant.
    Safety rule: never triggers SOS automatically from ambiguous speech;
    sensitive actions always require explicit user confirmation.
    """
    try:
        body = InterpretSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid assistant command", 422, "validation_error", exc.errors())

    text = body.utterance.strip()
    lowered = text.lower()
    is_hindi = body.language == "hi" or any(
        w in lowered for w in ("mujhe", "ghar", "batao", "jaana", "kitna", "hospital", "madad", "shuru", "bachao")
    )

    # Safety guard: NEVER auto-trigger SOS from speech
    if any(w in lowered for w in ("sos", "emergency", "help me", "bachao", "madad", "danger", "police")):
        return api_response(
            {
                "intent": "safety_assistance_prompt",
                "requires_confirmation": True,
                "auto_triggered_sos": False,
                "reply": (
                    "Main aapke liye SOS screen khol sakta hoon, lekin bina aapki confirmation ke SOS trigger nahi karunga. Emergency mein turant 112 dial karein."
                    if is_hindi
                    else "I can open the SOS screen for you, but I will never trigger SOS automatically from speech. Dial 112 directly if in immediate danger."
                ),
                "speech_text": (
                    "Opening safety options. Confirm on screen to send SOS or dial 112."
                    if not is_hindi
                    else "Safety screen kholne ke liye confirm karein, ya turant 112 dial karein."
                ),
                "action": {"type": "open_screen", "route": "/safety/sos"},
            }
        )

    # 1. Go home ("Mujhe ghar jaana hai" / "take me home")
    if any(w in lowered for w in ("ghar", "home")):
        home = SavedLocation.query.filter_by(user_id=g.user_id, category="home").first()
        if not home:
            return api_response(
                {
                    "intent": "go_home",
                    "requires_confirmation": False,
                    "reply": (
                        "Aapka Home address abhi saved nahi hai. Plan Trip mein apna ghar save karein."
                        if is_hindi
                        else "You have not saved a Home location yet. Save your Home address in Trip Planner."
                    ),
                    "speech_text": "No saved Home address found. Opening Trip Planner.",
                    "action": {"type": "open_screen", "route": "/trips/plan"},
                }
            )
        return api_response(
            {
                "intent": "go_home",
                "requires_confirmation": True,
                "reply": (
                    f"Aapke saved Home ({home.address}) ke liye route options dekhein?"
                    if is_hindi
                    else f"Ready to plan routes to your saved Home ({home.address}). Confirm to view alternatives."
                ),
                "speech_text": f"Found your Home address at {home.label}. Confirm to open route options.",
                "action": {
                    "type": "plan_destination",
                    "route": "/trips/results",
                    "destination": {"name": home.address, "latitude": home.latitude, "longitude": home.longitude},
                },
            }
        )

    # 2. Nearest hospital / police / safe place
    if any(w in lowered for w in ("hospital", "clinic", "police", "pharmacy", "petrol", "safe place", "aspatal")):
        cat = "hospital" if ("hospital" in lowered or "aspatal" in lowered) else (
            "police" if "police" in lowered else ("pharmacy" if "pharmacy" in lowered else "all")
        )
        return api_response(
            {
                "intent": "nearby_safe_places",
                "requires_confirmation": False,
                "reply": (
                    f"Nazdeeki {cat} aur safe places dikha raha hoon."
                    if is_hindi
                    else f"Opening Nearby Safe Places filtered to {cat}."
                ),
                "speech_text": f"Opening nearby {cat} locations.",
                "action": {"type": "open_screen", "route": "/safety/places", "params": {"category": cat}},
            }
        )

    # 3. Safest route
    if any(w in lowered for w in ("safest", "safe route", "surakshit")):
        return api_response(
            {
                "intent": "safest_route",
                "requires_confirmation": False,
                "reply": (
                    "Trip Planner khol raha hoon jahan aap Safest Route filter chunn sakte hain."
                    if is_hindi
                    else "Opening Trip Planner so you can compare and pick the Safest Route."
                ),
                "speech_text": "Opening Trip Planner for safest route comparison.",
                "action": {"type": "open_screen", "route": "/trips/plan", "params": {"preference": "safest"}},
            }
        )

    # 4. CO2 savings summary
    if any(w in lowered for w in ("co2", "carbon", "save", "bachat", "green")):
        total_saved = (
            db.session.query(db.func.coalesce(db.func.sum(EnvironmentalMetric.estimated_co2_saved_kg), 0.0))
            .filter(EnvironmentalMetric.user_id == g.user_id)
            .scalar()
            or 0.0
        )
        trips_count = Trip.query.filter_by(user_id=g.user_id, status="completed").count()
        return api_response(
            {
                "intent": "co2_estimate",
                "requires_confirmation": False,
                "reply": (
                    f"Ab tak {trips_count} verified trips mein aapne lagbhag {total_saved:.2f} kg CO2 bachaya hai."
                    if is_hindi
                    else f"Across {trips_count} verified trips, you have saved an estimated {total_saved:.2f} kg of CO2."
                ),
                "speech_text": f"You have saved an estimated {total_saved:.2f} kilograms of carbon dioxide across {trips_count} trips.",
                "action": {"type": "open_screen", "route": "/(tabs)/dashboard"},
            }
        )

    # 5. Share trip with trusted contact (requires confirmation)
    if any(w in lowered for w in ("share", "contact", "guardian")):
        active_trip = Trip.query.filter_by(user_id=g.user_id, status="active").first()
        contacts_count = TrustedContact.query.filter_by(user_id=g.user_id).count()
        if not active_trip:
            return api_response(
                {
                    "intent": "share_trip",
                    "requires_confirmation": False,
                    "reply": "Abhi koi active trip nahi chal rahi hai. Pehle trip start karein." if is_hindi else "No active trip is currently running. Start a trip first to share live location.",
                    "speech_text": "No active trip found.",
                    "action": {"type": "open_screen", "route": "/trips/plan"},
                }
            )
        return api_response(
            {
                "intent": "share_trip",
                "requires_confirmation": True,
                "reply": (
                    f"Active trip ko aapke {contacts_count} trusted contacts ke saath share karne ke liye confirm karein."
                    if is_hindi
                    else f"Confirm to generate a live share link for your active trip ({contacts_count} trusted contacts configured)."
                ),
                "speech_text": "Please confirm on screen to share your live journey.",
                "action": {"type": "share_active_trip", "trip_id": active_trip.id, "route": "/trips/tracking"},
            }
        )

    # 6. Start journey (requires confirmation)
    if any(w in lowered for w in ("start", "shuru", "begin")):
        return api_response(
            {
                "intent": "start_journey",
                "requires_confirmation": True,
                "reply": (
                    "Journey shuru karne ke liye Trip Planner mein apna route confirm karein."
                    if is_hindi
                    else "Confirm your destination and route in Trip Planner to start GPS tracking."
                ),
                "speech_text": "Opening Trip Planner to confirm and start your journey.",
                "action": {"type": "open_screen", "route": "/trips/plan"},
            }
        )

    return api_response(
        {
            "intent": "help",
            "requires_confirmation": False,
            "reply": (
                "Aap pooch sakte hain: 'Mujhe ghar jaana hai', 'Find the safest route', 'Nearest hospital batao', ya 'How much CO2 will I save?'"
            ),
            "speech_text": "Try asking for your safest route, nearest hospital, or CO2 savings.",
            "action": None,
        }
    )
