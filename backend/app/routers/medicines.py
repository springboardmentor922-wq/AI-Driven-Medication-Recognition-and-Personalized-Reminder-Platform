from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..models import ROLE_PATIENT, DoseLog, Medicine, Schedule, User
from ..schemas import MedicineIn, MedicineOut
from ..services import refill
from ..models import StockEvent
from ..timeutil import utcnow

router = APIRouter(prefix="/medicines", tags=["medicines"])


def out(m: Medicine, db: Session | None = None) -> MedicineOut:
    info = refill.refill_info(db, m) if db is not None else {}
    return MedicineOut(
        id=m.id, name=m.name, medicine_type=m.medicine_type, dosage=m.dosage, total_quantity=m.total_quantity,
        frequency=m.frequency, health_condition=m.health_condition, start_date=m.start_date, end_date=m.end_date,
        instructions=m.instructions, status=m.status, schedule_count=len(m.schedules),
        remaining=info.get('remaining'), days_left=info.get('days_left'), refill_status=info.get('status'),
    )


def own_medicine(db: Session, user: User, medicine_id: int) -> Medicine:
    """Loads a medicine only if it belongs to the logged-in patient. Others get 404 (nothing leaks)."""
    m = db.get(Medicine, medicine_id)
    if m is None or m.patient_id != user.patient_profile.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medicine not found")
    return m


@router.get("", response_model=list[MedicineOut])
def list_medicines(
    q: str | None = Query(default=None, max_length=100),
    status_: str | None = Query(default=None, alias="status", pattern="^(active|discontinued)$"),
    user: User = Depends(require_roles(ROLE_PATIENT)),
    db: Session = Depends(get_db),
):
    stmt = select(Medicine).where(Medicine.patient_id == user.patient_profile.id)
    if q:
        stmt = stmt.where(func.lower(Medicine.name).contains(q.strip().lower()))
    if status_:
        stmt = stmt.where(Medicine.status == status_)
    return [out(m, db) for m in db.scalars(stmt.order_by(Medicine.name))]


@router.post("", response_model=MedicineOut, status_code=status.HTTP_201_CREATED)
def add_medicine(data: MedicineIn, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    m = Medicine(patient_id=user.patient_profile.id, **data.model_dump())
    db.add(m)
    db.flush()
    refill.ensure_stock(db, m)
    db.commit()
    db.refresh(m)
    return out(m, db)


@router.get("/{medicine_id}", response_model=MedicineOut)
def get_medicine(medicine_id: int, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    return out(own_medicine(db, user, medicine_id), db)


@router.put("/{medicine_id}", response_model=MedicineOut)
def update_medicine(
    medicine_id: int, data: MedicineIn, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)
):
    m = own_medicine(db, user, medicine_id)
    old_qty = m.total_quantity
    for k, v in data.model_dump().items():
        setattr(m, k, v)
    if data.total_quantity != old_qty:  # a new quantity typed into the form is a new stock count
        refill.set_count(db, m, data.total_quantity, "count", "Quantity edited")
    db.commit()
    db.refresh(m)
    return out(m, db)


@router.delete("/{medicine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_medicine(medicine_id: int, user: User = Depends(require_roles(ROLE_PATIENT)), db: Session = Depends(get_db)):
    m = own_medicine(db, user, medicine_id)
    if db.scalar(select(DoseLog.id).where(DoseLog.medicine_id == m.id).limit(1)):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This medicine has dose history, so it cannot be deleted. Mark it as discontinued instead.",
        )
    db.delete(m)
    db.commit()
