
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from .database import get_db
from .models import Profile, User
from .schemas import (
    ProfileCreate,
    ProfileUpdate,
    ProfileResponse
)
from .auth import get_current_user


router = APIRouter(
    prefix="/profiles",
    tags=["Profiles"]
)


def get_user_profile(db: Session, user_id: int):
    return (
        db.query(Profile)
        .options(joinedload(Profile.user))
        .filter(Profile.user_id == user_id)
        .first()
    )


def prepare_profile_response(profile):
    if not profile:
        return None

    return {
        "id": profile.id,
        "user_id": profile.user_id,
        "full_name": (
            profile.user.full_name
            or profile.user.name
            if profile.user
            else None
        ),
        "date_of_birth": profile.date_of_birth,
        "gender": profile.gender,
        "phone": profile.phone,
        "address": profile.address,
    }


@router.post("/", response_model=ProfileResponse)
def create_profile(
    profile_data: ProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    existing = get_user_profile(db, current_user.id)

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Profile already exists"
        )

    data = profile_data.model_dump(exclude_unset=True)

    full_name = data.pop("full_name", None)

    if full_name is not None:
        current_user.full_name = full_name
        current_user.name = full_name

    profile = Profile(
        user_id=current_user.id,
        **data
    )

    db.add(profile)
    db.commit()
    db.refresh(profile)

    profile = get_user_profile(db, current_user.id)

    return prepare_profile_response(profile)


@router.get("/me", response_model=ProfileResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    profile = get_user_profile(db, current_user.id)

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Profile not found"
        )

    return prepare_profile_response(profile)


@router.put("/me", response_model=ProfileResponse)
def update_profile(
    profile_data: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    profile = get_user_profile(db, current_user.id)

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Profile not found"
        )

    updates = profile_data.model_dump(exclude_unset=True)

    full_name = updates.pop("full_name", None)

    if full_name is not None:
        current_user.full_name = full_name
        current_user.name = full_name

    for key, value in updates.items():
        setattr(profile, key, value)

    db.commit()
    db.refresh(profile)

    profile = get_user_profile(db, current_user.id)

    return prepare_profile_response(profile)


@router.delete("/me")
def delete_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    profile = get_user_profile(db, current_user.id)

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Profile not found"
        )

    db.delete(profile)
    db.commit()

    return {
        "message": "Profile deleted successfully"
    }
