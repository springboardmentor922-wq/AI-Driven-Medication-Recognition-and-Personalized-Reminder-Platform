
from datetime import datetime, timedelta, timezone
import hashlib
import os
import secrets

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from .database import get_db
from .models import User, RefreshToken, Role
from .schemas import (
    UserCreate,
    UserLogin,
    UserResponse,
    TokenResponse,
    RefreshTokenRequest,
)

load_dotenv()

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
)

REFRESH_TOKEN_EXPIRE_DAYS = int(
    os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7")
)

if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is missing from backend/.env")

if len(SECRET_KEY) < 32:
    raise RuntimeError(
        "SECRET_KEY must contain at least 32 characters"
    )

if ACCESS_TOKEN_EXPIRE_MINUTES <= 0:
    raise RuntimeError("Access token expiry must be positive")

if REFRESH_TOKEN_EXPIRE_DAYS <= 0:
    raise RuntimeError("Refresh token expiry must be positive")


password_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

# Missing bearer tokens are handled manually as 401.
bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_ROLES = {"patient", "caregiver", "admin"}




def hash_password(password: str) -> str:
    return password_context.hash(password)


def verify_password(
    password: str,
    hashed_password: str
) -> bool:
    if not password or not hashed_password:
        return False

    try:
        return password_context.verify(
            password,
            hashed_password
        )
    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


def create_access_token(
    user_id: int,
    role: str
) -> str:
    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(
            minutes=ACCESS_TOKEN_EXPIRE_MINUTES
        )
    }

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def create_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def save_refresh_token(
    db: Session,
    user_id: int,
    token: str
):
    record = RefreshToken(
        user_id=user_id,
        token_hash=hash_token(token),
        expires_at=(
            datetime.now(timezone.utc)
            + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
        ),
        revoked=False
    )

    db.add(record)


def create_tokens(
    db: Session,
    user: User
) -> dict:
    access_token = create_access_token(
        user.id,
        user.role
    )

    refresh_token = create_refresh_token()

    save_refresh_token(
        db,
        user.id,
        refresh_token
    )

    db.commit()

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }




def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(
        bearer_scheme
    ),
    db: Session = Depends(get_db)
):
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"}
    )

    if credentials is None:
        raise credentials_error

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if (
            not user_id
            or payload.get("type") != "access"
        ):
            raise credentials_error

        user_id = int(user_id)

        user = db.query(User).filter(
            User.id == user_id
        ).first()

        if not user or not user.is_active:
            raise credentials_error

        return user

    except (
        JWTError,
        ValueError,
        TypeError,
        AttributeError
    ):
        raise credentials_error




def require_roles(*roles):
    allowed_roles = {
        role.lower() for role in roles
    }

    def role_checker(
        current_user: User = Depends(get_current_user)
    ):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action"
            )

        return current_user

    return role_checker




@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def register(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    email = user_data.email.strip().lower()
    role_name = user_data.role.strip().lower()
    name = user_data.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Name cannot be empty"
        )

    # Public registration is only for patients and caregivers.
    if role_name not in {"patient", "caregiver"}:
        raise HTTPException(
            status_code=400,
            detail="Public registration is allowed only for patients and caregivers"
        )

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=400,
            detail="Email is already registered"
        )

    # Find the role in the database.
    role_record = db.query(Role).filter(
        Role.name == role_name
    ).first()

    if not role_record:
        raise HTTPException(
            status_code=500,
            detail=f"Role '{role_name}' is missing from the database"
        )

    user = User(
        name=name,
        full_name=name,
        email=email,
        password_hash=hash_password(user_data.password),
        role_record=role_record,
        is_active=True
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create user account"
        )

    return user



@router.post(
    "/login",
    response_model=TokenResponse
)
def login(
    login_data: UserLogin,
    db: Session = Depends(get_db)
):
    email = login_data.email.strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if (
        not user
        or not verify_password(
            login_data.password,
            user.password_hash
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive"
        )

    try:
        return create_tokens(db, user)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create login session"
        )





@router.post(
    "/refresh",
    response_model=TokenResponse
)
def refresh_access_token(
    request: RefreshTokenRequest,
    db: Session = Depends(get_db)
):
    token_hash = hash_token(request.refresh_token)

    record = db.query(RefreshToken).filter(
        RefreshToken.token_hash == token_hash,
        RefreshToken.revoked.is_(False)
    ).first()

    if not record:
        raise HTTPException(
            status_code=401,
            detail="Invalid refresh token"
        )

    now = datetime.now(timezone.utc)
    expiry = record.expires_at

    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)

    if expiry <= now:
        record.revoked = True
        db.commit()

        raise HTTPException(
            status_code=401,
            detail="Refresh token has expired"
        )

    user = db.query(User).filter(
        User.id == record.user_id
    ).first()

    if not user or not user.is_active:
        record.revoked = True
        db.commit()

        raise HTTPException(
            status_code=401,
            detail="User account is unavailable"
        )

    try:
        # Revoke the old token before issuing a replacement.
        record.revoked = True

        access_token = create_access_token(
            user.id,
            user.role
        )

        new_refresh_token = create_refresh_token()

        save_refresh_token(
            db,
            user.id,
            new_refresh_token
        )

        db.commit()

        return {
            "access_token": access_token,
            "refresh_token": new_refresh_token,
            "token_type": "bearer"
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not refresh authentication session"
        )




@router.get("/me", response_model=UserResponse)
def get_my_account(
    current_user: User = Depends(get_current_user)
):
    if not current_user.name:
        current_user.name = current_user.full_name or "User"

    if not current_user.full_name:
        current_user.full_name = current_user.name

    return current_user




@router.post("/logout")
def logout(
    request: RefreshTokenRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    record = db.query(RefreshToken).filter(
        RefreshToken.user_id == current_user.id,
        RefreshToken.token_hash == hash_token(
            request.refresh_token
        ),
        RefreshToken.revoked.is_(False)
    ).first()

    if record:
        record.revoked = True
        db.commit()

    return {
        "message": "Logged out successfully"
    }
