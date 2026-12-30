from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.revoked_token import RevokedToken
from app.models.user import User, UserRole

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


@dataclass(frozen=True)
class AccessTokenClaims:
    user_id: int
    token_id: str
    expires_at: datetime


def _credentials_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_token_claims(
    token: str = Depends(oauth2_scheme),
) -> AccessTokenClaims:
    credentials_error = _credentials_error()
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=["HS256"],
        )
        subject = payload.get("sub")
        token_id = payload.get("jti")
        expires_at = payload.get("exp")
        if (
            not isinstance(subject, str)
            or not isinstance(token_id, str)
            or not isinstance(expires_at, (int, float))
            or isinstance(expires_at, bool)
        ):
            raise credentials_error
        user_id = int(subject)
        token_expiration = datetime.fromtimestamp(expires_at, timezone.utc)
    except jwt.InvalidTokenError:
        raise credentials_error from None
    except (OSError, OverflowError, ValueError):
        raise credentials_error from None

    return AccessTokenClaims(
        user_id=user_id,
        token_id=token_id,
        expires_at=token_expiration,
    )


def get_current_user(
    claims: AccessTokenClaims = Depends(get_current_token_claims),
    db: Session = Depends(get_db),
) -> User:
    credentials_error = _credentials_error()
    if db.get(RevokedToken, claims.token_id) is not None:
        raise credentials_error

    user = db.get(User, claims.user_id)
    if user is None:
        raise credentials_error
    return user


def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    return current_user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    def role_checker(
        current_user: User = Depends(get_current_active_user),
    ) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return current_user

    return role_checker
