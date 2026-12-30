"""Provision an administrator interactively; deliberately not an HTTP endpoint."""

import getpass

from backend.database import Base, SessionLocal, engine
from backend.models import Role, User
from backend.utils.security import hash_password


def create_admin() -> None:
    Base.metadata.create_all(bind=engine)
    email = input("Administrator email: ").strip().lower()
    full_name = input("Administrator full name: ").strip()
    password = getpass.getpass("Administrator password (minimum 10 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if not full_name or len(password) < 10 or password != confirmation:
        raise SystemExit("Name/password validation failed; no account was created.")

    with SessionLocal() as database:
        roles = {role.role_name: role for role in database.query(Role).all()}
        for role_name in ("patient", "caregiver", "admin"):
            if role_name not in roles:
                roles[role_name] = Role(role_name=role_name)
                database.add(roles[role_name])
        database.flush()
        if database.query(User).filter(User.email == email).first():
            raise SystemExit("An account with that email already exists.")
        account = User(full_name=full_name, email=email, password_hash=hash_password(password), role=roles["admin"])
        database.add(account)
        database.commit()
        print(f"Administrator account created: {account.email}")


if __name__ == "__main__":
    create_admin()