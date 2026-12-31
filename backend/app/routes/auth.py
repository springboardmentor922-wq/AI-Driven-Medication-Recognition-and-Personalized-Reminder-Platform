
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User, Role
from app.schemas import UserRegister, UserResponse
from app.security import hash_password
from app.models.patient_profile import PatientProfile
from app.models.caregiver_profile import CaregiverProfile
router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def register_user(
    user_data: UserRegister,
    db: Session = Depends(get_db)
):
    # Allow only Patient and Caregiver registration
    role_name = user_data.role.strip().capitalize()

    if role_name not in ["Patient", "Caregiver"]:
        raise HTTPException(
            status_code=400,
            detail="Only Patient and Caregiver registration is allowed."
        )

    # Normalize email
    email = str(user_data.email).strip().lower()

    # Check whether email already exists
    existing_user = db.query(User).filter(
        User.email == email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="This email is already registered."
        )

    # Find the selected role
    role = db.query(Role).filter(
        Role.role_name == role_name
    ).first()

    if not role:
        raise HTTPException(
            status_code=500,
            detail="User role is not configured in the database."
        )

    # Create new user
    new_user = User(
        full_name=user_data.full_name.strip(),
        email=email,
        password_hash=hash_password(user_data.password),
        role_id=role.role_id
    )
    try:
        db.add(new_user)
        db.flush()
        if role_name == "Patient":
            new_profile = PatientProfile(
                  user_id=new_user.user_id
            )
            db.add(new_profile)
        elif role_name == "Caregiver":
             new_profile = CaregiverProfile(
                  user_id=new_user.user_id
            )
        db.add(new_profile)
        db.commit()
        db.refresh(new_user)

        return {
            "user_id": new_user.user_id,
            "full_name": new_user.full_name,
            "email": new_user.email,
            "role": role.role_name
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to register user. Please try again."
        )

from app.schemas import UserLogin, TokenResponse
from app.security import verify_password, create_access_token


@router.post("/login", response_model=TokenResponse)
def login_user(
    login_data: UserLogin,
    db: Session = Depends(get_db)
):
    # Normalize email
    email = str(login_data.email).strip().lower()

    # Find user
    user = db.query(User).filter(
        User.email == email
    ).first()

    # Check email and password
    if not user or not verify_password(
        login_data.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )

    # Check whether account is active
    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="This account is inactive."
        )

    # Find user's role
    role = db.query(Role).filter(
        Role.role_id == user.role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=500,
            detail="User role configuration error."
        )

    # Generate JWT access token
    access_token = create_access_token(
        user_id=user.user_id,
        role=role.role_name
    )
    return {
    "access_token": access_token,
    "token_type": "bearer",
    "role": role.role_name
}
