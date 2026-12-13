from getpass import getpass

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from pydantic import EmailStr, TypeAdapter, ValidationError

from app.database import SessionLocal
from app.models.user import User
from app.models.role import Role
from app.core.security import hash_password


def create_admin():
    full_name = input("Enter admin name: ").strip()
    email = input("Enter admin email: ").strip().lower()

    if not 2 <= len(full_name) <= 100:
        print("Invalid admin name.")
        return

    try:
        email = TypeAdapter(EmailStr).validate_python(email)
    except ValidationError:
        print("Invalid email address.")
        return

    password = getpass("Enter admin password: ")
    confirm_password = getpass("Confirm admin password: ")

    if not 12 <= len(password) <= 128:
        print("Password must contain 12 to 128 characters.")
        return

    if password != confirm_password:
        print("Passwords do not match.")
        return

    with SessionLocal() as db:

        existing_user = db.scalar(
            select(User).where(User.email == email)
        )

        if existing_user:
            print("Email already registered.")
            return

        admin_role = db.scalar(
            select(Role).where(Role.name == "admin")
        )

        if admin_role is None:
            print("Admin role not found.")
            return

        admin = User(
            full_name=full_name,
            email=email,
            password_hash=hash_password(password),
            role_id=admin_role.id,
            is_active=True
        )

        try:
            db.add(admin)
            db.commit()
            print("Admin account created successfully.")

        except IntegrityError:
            db.rollback()
            print("Unable to create admin account.")


if __name__ == "__main__":
    create_admin()