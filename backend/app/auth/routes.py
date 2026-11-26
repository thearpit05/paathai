from datetime import datetime, timezone
import jwt
from flask import Blueprint, current_app, g, request
from pydantic import BaseModel, EmailStr, Field, ValidationError
from werkzeug.security import check_password_hash, generate_password_hash
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import decode_bearer_token, issue_local_token, require_auth
from app.models import (
    AdminRole,
    NotificationPreference,
    Profile,
    UserPreference,
    UserPrivacySetting,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


class RegisterSchema(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    display_name: str | None = Field(default=None, min_length=2, max_length=80)
    home_city: str = Field(default="Bengaluru", min_length=2, max_length=80)
    dpdp_consent: bool = True


class LoginSchema(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshSchema(BaseModel):
    refresh_token: str = Field(min_length=10)


class ResetRequestSchema(BaseModel):
    email: EmailStr


def _serialize_profile(profile: Profile) -> dict:
    role_row = db.session.get(AdminRole, profile.id)
    return {
        "id": profile.id,
        "email": profile.email,
        "full_name": profile.full_name,
        "display_name": profile.display_name,
        "phone_number": profile.phone_number,
        "avatar_url": profile.avatar_url,
        "home_city": profile.home_city,
        "account_status": profile.account_status,
        "email_verified": profile.email_verified,
        "points_balance": profile.points_balance,
        "role": role_row.role if role_row else "user",
        "created_at": profile.created_at.isoformat(),
    }


def ensure_user_defaults(profile: Profile) -> None:
    if not db.session.get(UserPreference, profile.id):
        db.session.add(UserPreference(user_id=profile.id))
    if not db.session.get(UserPrivacySetting, profile.id):
        db.session.add(UserPrivacySetting(user_id=profile.id))
    if not db.session.get(NotificationPreference, profile.id):
        db.session.add(NotificationPreference(user_id=profile.id))


@auth_bp.post("/register")
@rate_limit("auth_register", max_requests=10, window_seconds=300)
def register():
    if not current_app.config.get("ALLOW_LOCAL_AUTH"):
        return api_error(
            "Direct local registration is disabled; register via Supabase Auth and sync /api/v1/auth/profile.",
            status_code=403,
            code="local_auth_disabled",
        )
    try:
        body = RegisterSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid registration input", 422, "validation_error", exc.errors())

    if not body.dpdp_consent:
        return api_error("Privacy policy and DPDP consent are required to register.", 400, "consent_required")

    email_norm = body.email.lower().strip()
    if Profile.query.filter_by(email=email_norm).first():
        return api_error("An account with this email already exists.", 409, "email_exists")

    profile = Profile(
        email=email_norm,
        password_hash=generate_password_hash(body.password),
        full_name=body.full_name.strip(),
        display_name=(body.display_name or body.full_name.split()[0]).strip(),
        home_city=body.home_city.strip(),
        email_verified=False,
    )
    db.session.add(profile)
    db.session.flush()
    ensure_user_defaults(profile)
    db.session.commit()

    access_token = issue_local_token(profile.id, profile.email, "access")
    refresh_token = issue_local_token(profile.id, profile.email, "refresh")
    return api_response(
        {
            "user": _serialize_profile(profile),
            "access_token": access_token,
            "refresh_token": refresh_token,
            "verification_required": not profile.email_verified,
        },
        message="Account registered. Please verify your email address.",
        status_code=201,
    )


@auth_bp.post("/login")
@rate_limit("auth_login", max_requests=15, window_seconds=300)
def login():
    if not current_app.config.get("ALLOW_LOCAL_AUTH"):
        return api_error("Direct local login is disabled; authenticate via Supabase Auth.", 403, "local_auth_disabled")
    try:
        body = LoginSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid login credentials format", 422, "validation_error", exc.errors())

    profile = Profile.query.filter_by(email=body.email.lower().strip()).first()
    if not profile or not profile.password_hash or not check_password_hash(profile.password_hash, body.password):
        return api_error("Invalid email or password", 401, "invalid_credentials")
    if profile.account_status != "active":
        return api_error("Account is suspended or deleted", 403, "account_inactive")

    ensure_user_defaults(profile)
    db.session.commit()

    return api_response(
        {
            "user": _serialize_profile(profile),
            "access_token": issue_local_token(profile.id, profile.email, "access"),
            "refresh_token": issue_local_token(profile.id, profile.email, "refresh"),
        },
        message="Login successful",
    )


@auth_bp.post("/refresh")
def refresh_session():
    if not current_app.config.get("ALLOW_LOCAL_AUTH"):
        return api_error("Use Supabase Auth refresh flow", 400, "local_auth_disabled")
    try:
        body = RefreshSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid refresh payload", 422, "validation_error", exc.errors())

    try:
        claims = decode_bearer_token(body.refresh_token)
    except jwt.PyJWTError:
        return api_error("Invalid or expired refresh token", 401, "invalid_refresh_token")

    if claims.get("type") != "refresh":
        return api_error("Token is not a refresh token", 401, "invalid_token_type")

    profile = db.session.get(Profile, claims.get("sub"))
    if not profile or profile.account_status != "active":
        return api_error("User account unavailable", 401, "account_inactive")

    return api_response(
        {
            "access_token": issue_local_token(profile.id, profile.email, "access"),
            "refresh_token": issue_local_token(profile.id, profile.email, "refresh"),
        },
        message="Session refreshed",
    )


@auth_bp.post("/verify-email")
@require_auth
def verify_email_local():
    if not current_app.config.get("ALLOW_LOCAL_AUTH"):
        return api_error("Email verification is managed by Supabase Auth.", 400, "managed_externally")
    g.current_user.email_verified = True
    g.current_user.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return api_response({"user": _serialize_profile(g.current_user)}, message="Email verified")


@auth_bp.post("/forgot-password")
@rate_limit("auth_reset", max_requests=5, window_seconds=300)
def forgot_password():
    try:
        ResetRequestSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Valid email is required", 422, "validation_error", exc.errors())
    # Never leak whether an email exists
    return api_response(
        {"dispatched": False, "note": "Password reset email requires configured SMTP / Supabase Auth provider."},
        message="If an account matches this email, password reset instructions have been queued.",
    )


@auth_bp.get("/profile")
@require_auth
def get_auth_profile():
    ensure_user_defaults(g.current_user)
    db.session.commit()
    return api_response({"user": _serialize_profile(g.current_user)}, message="Profile loaded")


@auth_bp.post("/logout")
@require_auth
def logout():
    return api_response({"logged_out": True}, message="Logged out cleanly")
