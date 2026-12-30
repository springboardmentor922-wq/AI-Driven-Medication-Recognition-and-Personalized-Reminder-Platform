from getpass import getpass

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import Role, User


def main() -> None:
    email_input = input("Admin email: ").strip().lower()
    try:
        email = str(TypeAdapter(EmailStr).validate_python(email_input))
    except ValidationError:
        raise SystemExit("Enter a valid email address.") from None
    if len(email) > 150:
        raise SystemExit("Email address must be 150 characters or fewer.")

    full_name = input("Admin full name: ").strip()
    if not full_name:
        raise SystemExit("Full name cannot be blank.")
    if len(full_name) > 100:
        raise SystemExit("Full name must be 100 characters or fewer.")

    password = getpass("Admin password (at least 8 characters): ")
    if len(password) < 8:
        raise SystemExit("Password must contain at least 8 characters.")
    if password != getpass("Confirm admin password: "):
        raise SystemExit("Passwords do not match.")

    try:
        hashed_password = hash_password(password)
    except ValueError as error:
        raise SystemExit(str(error)) from None

    db = SessionLocal()
    try:
        if db.scalar(select(User).where(User.email == email)) is not None:
            raise SystemExit("An account with this email already exists.")

        admin_role = db.scalar(
            select(Role).where(func.lower(Role.role_name) == "admin")
        )
        if admin_role is None:
            raise SystemExit("The Admin role is not configured in the database.")

        db.add(
            User(
                email=email,
                full_name=full_name,
                hashed_password=hashed_password,
                role_record=admin_role,
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise SystemExit("An account with this email already exists.") from None
    finally:
        db.close()

    print(f"Admin account created for {email}.")


if __name__ == "__main__":
    main()
