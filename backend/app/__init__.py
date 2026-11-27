import os
from flask import Flask
from flask_cors import CORS
from werkzeug.exceptions import HTTPException
from app.common.logging import configure_logging
from app.common.responses import api_error, api_response
from app.common.seed import ensure_reference_data, ensure_v1_1_columns
from app.config import Config
from app.extensions import db
from app.middleware.request_context import register_request_context


def create_app(config_object=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_object)

    configure_logging(app.config.get("LOG_LEVEL", "INFO"))
    os.makedirs(app.instance_path, exist_ok=True)

    raw_origins = (app.config.get("CORS_ORIGINS") or "*").strip()
    if raw_origins == "*":
        cors_value = "*"
    else:
        cors_value = [o.strip() for o in raw_origins.split(",") if o.strip()] or "*"
    CORS(app, resources={r"/api/*": {"origins": cors_value}})

    db.init_app(app)
    register_request_context(app)

    # Register modular blueprints
    from app.auth.routes import auth_bp
    from app.users.routes import users_bp
    from app.routes.routes import routes_bp
    from app.trips.routes import trips_bp
    from app.safety.routes import safety_bp
    from app.sos.routes import sos_bp
    from app.crowd.routes import crowd_bp
    from app.rewards.routes import rewards_bp
    from app.leaderboard.routes import leaderboard_bp
    from app.analytics.routes import analytics_bp
    from app.notifications.routes import notifications_bp
    from app.admin.routes import admin_bp
    from app.locations.routes import locations_bp
    from app.places.routes import places_bp
    from app.sync.routes import sync_bp
    from app.assistant.routes import assistant_bp
    from app.budget.routes import budget_bp
    from app.challenges.routes import challenges_bp

    for bp in (
        auth_bp,
        users_bp,
        routes_bp,
        trips_bp,
        safety_bp,
        sos_bp,
        crowd_bp,
        rewards_bp,
        leaderboard_bp,
        analytics_bp,
        notifications_bp,
        admin_bp,
        locations_bp,
        places_bp,
        sync_bp,
        assistant_bp,
        budget_bp,
        challenges_bp,
    ):
        app.register_blueprint(bp)

    @app.get("/api/v1/health")
    def health():
        return api_response(
            {
                "service": "paathai-api",
                "version": app.config.get("API_VERSION", "v1"),
                "environment": app.config.get("FLASK_ENV", "development"),
                "demo_mode": bool(app.config.get("DEMO_MODE", False)),
            },
            message="PAATHAI API is healthy",
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        return api_error(exc.description or "HTTP error", status_code=exc.code or 500, code=exc.name.lower().replace(" ", "_"))

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception):
        app.logger.exception("Unhandled server exception")
        return api_error("An unexpected internal error occurred", status_code=500, code="internal_error")

    with app.app_context():
        from sqlalchemy.exc import IntegrityError
        ensure_v1_1_columns()
        db.create_all()
        try:
            ensure_reference_data()
        except IntegrityError:
            db.session.rollback()

    return app
