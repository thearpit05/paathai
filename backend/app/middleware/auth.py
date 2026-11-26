from datetime import datetime, timedelta, timezone
from functools import wraps
import jwt
from flask import current_app, g, request
from app.common.responses import api_error
from app.extensions import db
from app.models import AdminRole, Profile


def issue_local_token(user_id: str, email: str, token_type: str = "access") -> str:
    secret = current_app.config["LOCAL_JWT_SECRET"]
    ttl = current_app.config["JWT_EXPIRY_SECONDS"] if token_type == "access" else 7 * 86400
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "type": token_type,
        "iss": "paathai-local",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def decode_bearer_token(token: str) -> dict:
    supabase_secret = current_app.config.get("SUPABASE_JWT_SECRET") or ""
    allow_local = current_app.config.get("ALLOW_LOCAL_AUTH", False)
    local_secret = current_app.config.get("LOCAL_JWT_SECRET") or ""

    # Try Supabase JWT first if configured
    if supabase_secret and supabase_secret != "your-supabase-jwt-secret":
        try:
            return jwt.decode(
                token,
                supabase_secret,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
        except jwt.PyJWTError:
            if not allow_local:
                raise

    if allow_local and local_secret:
        return jwt.decode(token, local_secret, algorithms=["HS256"])

    raise jwt.InvalidTokenError("No valid JWT verification configuration available")


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return api_error("Authentication required", status_code=401, code="unauthorized")

        token = auth_header[7:].strip()
        if not token:
            return api_error("Empty bearer token", status_code=401, code="unauthorized")

        try:
            claims = decode_bearer_token(token)
        except jwt.ExpiredSignatureError:
            return api_error("Session expired. Please refresh or log in again.", status_code=401, code="token_expired")
        except jwt.PyJWTError:
            return api_error("Invalid authentication token", status_code=401, code="invalid_token")

        user_id = claims.get("sub")
        if not user_id:
            return api_error("Token missing subject", status_code=401, code="invalid_token")

        profile = db.session.get(Profile, user_id)
        if profile is None:
            return api_error("Authenticated user profile not found", status_code=401, code="profile_not_found")
        if profile.account_status != "active":
            return api_error("Account is suspended or deleted", status_code=403, code="account_inactive")

        g.user_id = profile.id
        g.current_user = profile
        g.jwt_claims = claims
        return fn(*args, **kwargs)

    return wrapper


def require_admin(allowed_roles: tuple[str, ...] = ("moderator", "admin", "super_admin")):
    def decorator(fn):
        @wraps(fn)
        @require_auth
        def wrapper(*args, **kwargs):
            role_row = db.session.get(AdminRole, g.user_id)
            if role_row is None or role_row.role not in allowed_roles:
                return api_error("Administrator privileges required", status_code=403, code="forbidden")
            g.admin_role = role_row.role
            return fn(*args, **kwargs)

        return wrapper

    return decorator
