
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import Medicine, User, Schedule, Dose
from .schemas import (
    MedicineCreate,
    MedicineUpdate,
    MedicineResponse
)
from .auth import get_current_user


router = APIRouter(
    prefix="/medicines",
    tags=["Medicine Management"]
)


# Add medicine
@router.post("/", response_model=MedicineResponse)
def add_medicine(
    medicine_data: MedicineCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    data = medicine_data.model_dump()

    stock = data.pop("quantity", 0)

    data["current_stock"] = stock
    data["total_quantity"] = int(stock)
    data["start_date"] = date.today()

    medicine = Medicine(
        patient_id=current_user.id,
        **data
    )

    try:
        db.add(medicine)
        db.commit()
        db.refresh(medicine)
        return medicine

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to add medicine."
        )


# Get all medicines belonging to current user
@router.get("/", response_model=list[MedicineResponse])
def get_medicines(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Medicine).filter(
        Medicine.user_id == current_user.id
    ).order_by(Medicine.id.desc()).all()


# Check low stock
@router.get("/low-stock", response_model=list[MedicineResponse])
def get_low_stock(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Medicine).filter(
        Medicine.user_id == current_user.id,
        Medicine.quantity <= 5
    ).all()


# Search medicines
@router.get("/search/{keyword}", response_model=list[MedicineResponse])
def search_medicines(
    keyword: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Medicine).filter(
        Medicine.user_id == current_user.id,
        Medicine.name.ilike(f"%{keyword}%")
    ).all()


# Filter medicines by disease
@router.get("/disease/{disease_name}", response_model=list[MedicineResponse])
def get_medicines_by_disease(
    disease_name: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Medicine).filter(
        Medicine.user_id == current_user.id,
        Medicine.disease.ilike(f"%{disease_name}%")
    ).all()


# Get one medicine

# Get active medicines belonging to current user
@router.get("/", response_model=list[MedicineResponse])
def get_medicines(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return db.query(Medicine).filter(
        Medicine.user_id == current_user.id,
        Medicine.status == "active"
    ).order_by(Medicine.id.desc()).all()



# Update medicine
@router.put("/{medicine_id}", response_model=MedicineResponse)
def update_medicine(
    medicine_id: int,
    medicine_data: MedicineUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicine = db.query(Medicine).filter(
        Medicine.id == medicine_id,
        Medicine.user_id == current_user.id
    ).first()

    if not medicine:
        raise HTTPException(
            status_code=404,
            detail="Medicine not found"
        )

    updates = medicine_data.model_dump(exclude_unset=True)

    for key, value in updates.items():
        setattr(medicine, key, value)

    try:
        db.commit()
        db.refresh(medicine)
        return medicine

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update medicine."
        )


# Delete medicine safely

# Delete medicine safely

# Archive medicine safely
@router.delete("/{medicine_id}")
def delete_medicine(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    medicine = db.query(Medicine).filter(
        Medicine.id == medicine_id,
        Medicine.user_id == current_user.id
    ).first()

    if not medicine:
        raise HTTPException(
            status_code=404,
            detail="Medicine not found"
        )

    # Archive instead of permanently deleting
    medicine.status = "archived"

    try:
        db.commit()
        db.refresh(medicine)

        return {
            "message": "Medicine archived successfully."
        }

    except Exception as e:
        db.rollback()
        print("MEDICINE ARCHIVE ERROR:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="Unable to archive medicine."
        )
