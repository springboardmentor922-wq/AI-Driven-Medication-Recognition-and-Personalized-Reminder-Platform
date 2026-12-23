import argparse
from getpass import getpass

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.connection import SessionLocal
from app.models.user import Role, User


def provision_admin(
    db: Session, email: str, full_name: str, password: str
) -> User:
    try:
        normalized_email = validate_email(
            email, check_deliverability=False
        ).normalized.lower()
    except EmailNotValidError as error:
        raise ValueError("A valid email address is required") from error
    full_name = full_name.strip()
    if len(full_name) < 2 or len(full_name) > 100:
        raise ValueError("Full name must contain 2 to 100 characters")
    if len(password) < 14 or len(password) > 128:
        raise ValueError("Admin password must contain 14 to 128 characters")
    if db.get(Role, "admin") is None:
        raise RuntimeError("The admin role is missing; apply database migrations")
    user = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if user is None:
        user = User(
            full_name=full_name,
            email=normalized_email,
            hashed_password=hash_password(password),
            role="admin",
        )
        db.add(user)
    else:
        user.full_name = full_name
        user.email = normalized_email
        user.hashed_password = hash_password(password)
        user.role = "admin"
        user.is_active = True
        user.token_version += 1
    db.commit()
    db.refresh(user)
    return user


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create an admin account or promote an existing account."
    )
    parser.add_argument("--email", required=True)
    parser.add_argument("--full-name", required=True)
    args = parser.parse_args()
    password = getpass("Admin password (minimum 14 characters): ")
    confirmation = getpass("Confirm admin password: ")
    if password != confirmation:
        parser.error("Passwords do not match")
    with SessionLocal() as db:
        provision_admin(db, args.email, args.full_name, password)
    print("Admin account provisioned.")


if __name__ == "__main__":
    main()
