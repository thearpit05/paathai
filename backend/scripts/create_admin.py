"""
Safe, interactive PAATHAI Admin Account provisioning utility.
- Prompts for password via getpass (never logged or passed as CLI argument).
- Preserves all existing user accounts and data.
- Creates a new super_admin/admin user or promotes an existing profile.
"""
import argparse
import getpass
import sys
from werkzeug.security import generate_password_hash

from app import create_app
from app.auth.routes import ensure_user_defaults
from app.extensions import db
from app.models import AdminRole, Profile


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or promote a PAATHAI admin account safely.")
    parser.add_argument("--email", required=True, help="Admin login email")
    parser.add_argument("--name", default="PAATHAI Admin", help="Full name if creating a new account")
    parser.add_argument(
        "--role",
        default="super_admin",
        choices=["moderator", "admin", "super_admin"],
        help="Admin privilege level",
    )
    args = parser.parse_args()

    email_norm = args.email.strip().lower()
    if "@" not in email_norm:
        print("Error: invalid email address.", file=sys.stderr)
        return 1

    app = create_app()
    with app.app_context():
        profile = Profile.query.filter_by(email=email_norm).first()
        if profile is None:
            pw = getpass.getpass("Enter new admin password (min 8 chars): ")
            if len(pw) < 8:
                print("Error: password must be at least 8 characters.", file=sys.stderr)
                return 1
            confirm = getpass.getpass("Confirm admin password: ")
            if pw != confirm:
                print("Error: passwords do not match.", file=sys.stderr)
                return 1

            profile = Profile(
                email=email_norm,
                password_hash=generate_password_hash(pw),
                full_name=args.name.strip(),
                display_name=args.name.strip().split()[0],
                home_city="Bengaluru",
                account_status="active",
                email_verified=True,
            )
            db.session.add(profile)
            db.session.flush()
            ensure_user_defaults(profile)
            action = "Created"
        else:
            reset_pw = input(f"Profile '{email_norm}' already exists. Reset password? [y/N]: ").strip().lower()
            if reset_pw == "y":
                pw = getpass.getpass("Enter new password (min 8 chars): ")
                if len(pw) < 8:
                    print("Error: password must be at least 8 characters.", file=sys.stderr)
                    return 1
                confirm = getpass.getpass("Confirm password: ")
                if pw != confirm:
                    print("Error: passwords do not match.", file=sys.stderr)
                    return 1
                profile.password_hash = generate_password_hash(pw)
            profile.account_status = "active"
            profile.email_verified = True
            action = "Promoted existing"

        role_row = db.session.get(AdminRole, profile.id)
        if role_row is None:
            db.session.add(AdminRole(user_id=profile.id, role=args.role))
        else:
            role_row.role = args.role

        db.session.commit()
        verified = db.session.get(AdminRole, profile.id)
        print(f"{action} admin account: email={profile.email}, role={verified.role}, status={profile.account_status}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
