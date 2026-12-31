from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import ADMIN_EMAIL, ADMIN_PASSWORD
from .models import ROLE_ADMIN, ROLE_CAREGIVER, ROLE_PATIENT, Role, User
from .security import hash_password


def seed(db: Session) -> None:
    """Create the three roles and one admin account if they do not exist yet."""
    for name in (ROLE_PATIENT, ROLE_CAREGIVER, ROLE_ADMIN):
        if not db.scalar(select(Role).where(Role.name == name)):
            db.add(Role(name=name))
    db.commit()
    if not db.scalar(select(User).where(User.email == ADMIN_EMAIL.lower())):
        admin_role = db.scalar(select(Role).where(Role.name == ROLE_ADMIN))
        db.add(
            User(
                full_name="PillSync Admin",
                email=ADMIN_EMAIL.lower(),
                password_hash=hash_password(ADMIN_PASSWORD),
                role=admin_role,
            )
        )
        db.commit()
