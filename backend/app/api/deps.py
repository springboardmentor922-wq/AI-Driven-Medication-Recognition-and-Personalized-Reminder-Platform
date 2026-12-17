from typing import List, Optional, Tuple
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import or_
from sqlalchemy.orm import Session
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import decode_access_token
from backend.app.models.user import User
from backend.app.models.patient import FamilyMember
from backend.app.models.medicine import Medicine

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login", auto_error=False)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    """Validate Bearer token and return active User instance."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_email = payload["sub"]
    user = db.query(User).filter(User.email == user_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User associated with this token does not exist",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated",
        )

    return user


def require_role(allowed_roles: List[str]):
    """Enforce Role-Based Access Control (RBAC)."""
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        user_role = current_user.role.name.upper() if current_user.role else ""
        allowed_upper = [r.upper() for r in allowed_roles]
        if user_role not in allowed_upper:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Requires one of roles {allowed_roles}, but you are '{user_role}'",
            )
        return current_user
    return role_checker


def get_family_member_header(
    x_family_member_id: Optional[str] = Header(default=None, alias="X-Family-Member-Id"),
) -> Optional[int]:
    """Parse optional X-Family-Member-Id header cleanly."""
    if not x_family_member_id or not str(x_family_member_id).strip():
        return None
    try:
        val = int(str(x_family_member_id).strip())
        return val if val > 0 else None
    except ValueError:
        return None


def resolve_family_member(
    target_user_id: int,
    family_member_id: Optional[int],
    db: Session,
) -> Tuple[Optional[FamilyMember], Optional[int]]:
    """
    Validate and return (FamilyMember, effective_id_to_stamp_on_create).
    Returns (None, None) when no family profile filter is active.
    """
    if family_member_id is None:
        return None, None
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == family_member_id, FamilyMember.user_id == target_user_id)
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family member profile not found for this patient account.",
        )
    return member, member.id


def apply_medicine_family_filter(query, member: Optional[FamilyMember]):
    """Scope Medicine query to the selected family member (primary includes legacy NULL rows)."""
    if member is None:
        return query
    if member.is_primary:
        return query.filter(
            or_(Medicine.family_member_id.is_(None), Medicine.family_member_id == member.id)
        )
    return query.filter(Medicine.family_member_id == member.id)

