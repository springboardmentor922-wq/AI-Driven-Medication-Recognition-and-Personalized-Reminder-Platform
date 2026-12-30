from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User


def apply_account_identity_updates(
    db: Session,
    user: User,
    updates: dict[str, Any],
) -> None:
    email = updates.pop("email", None)
    if email is not None:
        normalized_email = str(email)
        existing = db.scalar(
            select(User).where(
                User.email == normalized_email,
                User.id != user.id,
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        user.email = normalized_email

    full_name = updates.pop("full_name", None)
    if full_name is not None:
        user.full_name = full_name
