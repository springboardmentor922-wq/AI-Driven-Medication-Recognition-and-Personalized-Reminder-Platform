from typing import Annotated
import json

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.health_condition import HealthCondition
from app.models.medicine import Medicine
from app.models.medicine_scan import MedicineScan
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.schemas.medicine_scans import (
    MedicineScanConfirmationRequest,
    MedicineScanConfirmationResponse,
    MedicineScanHistoryResponse,
    MedicineScanTextExtractionRequest,
)
from app.schemas.medicines import MedicineResponse
from app.services.medicine_ocr import extract_medicine_details

router = APIRouter(
    prefix="/patients/me/medicine-scans",
    tags=["medicine scans"],
)


def _require_tables(db: Session) -> None:
    bind = db.get_bind()
    for table_name in (Medicine.__tablename__, MedicineScan.__tablename__):
        if not inspect(bind).has_table(table_name):
            raise HTTPException(
                status_code=status.HTTP_501_NOT_IMPLEMENTED,
                detail=(
                    "The medicines and medicine_scans tables must be created "
                    "before scanner records can be stored."
                ),
            )


def _require_patient_profile(db: Session, patient_id: int) -> None:
    if db.get(PatientProfile, patient_id) is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The authenticated patient profile does not exist.",
        )


def _require_owned_health_condition(
    db: Session,
    patient_id: int,
    condition_id: int | None,
) -> None:
    if condition_id is None:
        return
    owned_condition = db.scalar(
        select(HealthCondition.id).where(
            HealthCondition.id == condition_id,
            HealthCondition.patient_id == patient_id,
        )
    )
    if owned_condition is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Health condition was not found for this patient.",
        )


def _get_patient_medicine(
    db: Session,
    medicine_id: int,
    patient_id: int,
) -> Medicine:
    medicine = db.get(Medicine, medicine_id)
    if medicine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medicine was not found.",
        )
    if medicine.patient_id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this medicine.",
        )
    return medicine


def _matching_medicine(
    db: Session,
    patient_id: int,
    medicine_name: str,
    dosage: str,
) -> Medicine | None:
    return db.scalar(
        select(Medicine).where(
            Medicine.patient_id == patient_id,
            Medicine.is_active.is_(True),
            func.lower(Medicine.medicine_name) == medicine_name.casefold(),
            func.lower(Medicine.dosage) == dosage.casefold(),
        )
    )


@router.post("/extract")
def extract_scanned_text(
    payload: MedicineScanTextExtractionRequest,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
) -> dict[str, object]:
    return extract_medicine_details(payload.raw_text)


@router.post(
    "",
    response_model=MedicineScanConfirmationResponse,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "A possible duplicate was found; nothing was saved."}},
)
def confirm_medicine_scan(
    scan_data: MedicineScanConfirmationRequest,
    response: Response,
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
) -> MedicineScanConfirmationResponse:
    _require_tables(db)
    _require_patient_profile(db, current_user.id)

    if scan_data.existing_medicine_id is not None:
        medicine = _get_patient_medicine(
            db,
            scan_data.existing_medicine_id,
            current_user.id,
        )
        if (
            medicine.medicine_name.casefold()
            != scan_data.medicine.medicine_name.casefold()
            or medicine.dosage.casefold() != scan_data.medicine.dosage.casefold()
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    "The selected medicine must match the confirmed name and "
                    "strength."
                ),
            )
    else:
        duplicate = _matching_medicine(
            db,
            current_user.id,
            scan_data.medicine.medicine_name,
            scan_data.medicine.dosage,
        )
        if duplicate is not None and not scan_data.allow_duplicate:
            response.status_code = status.HTTP_200_OK
            return MedicineScanConfirmationResponse(
                medicine=MedicineResponse.model_validate(duplicate),
                existing_medicine=MedicineResponse.model_validate(duplicate),
                duplicate_detected=True,
                message=(
                    "A medicine with the same name and strength already exists. "
                    "Choose whether to attach this scan to it or save separately."
                ),
            )

        _require_owned_health_condition(
            db,
            current_user.id,
            scan_data.medicine.health_condition,
        )
        medicine = Medicine(
            patient_id=current_user.id,
            **scan_data.medicine.model_dump(),
        )
        db.add(medicine)
    try:
        if scan_data.existing_medicine_id is None:
            db.flush()
        scan = MedicineScan(
            patient_id=current_user.id,
            medicine_id=medicine.id,
            medicine_name_snapshot=medicine.medicine_name,
            medicine_type_snapshot=medicine.medicine_type,
            strength_snapshot=medicine.dosage,
            brand_name=scan_data.brand_name,
            expiry_date=scan_data.expiry_date,
            batch_number=scan_data.batch_number,
            manufacturer=scan_data.manufacturer,
            generic_name=scan_data.generic_name,
            dosage_form=scan_data.dosage_form,
            total_quantity=scan_data.medicine.total_quantity,
            manufacturing_date=scan_data.manufacturing_date,
            storage_instructions=scan_data.storage_instructions,
            usage_instructions=scan_data.usage_instructions,
            indications=scan_data.indications,
            raw_ocr_text=scan_data.raw_ocr_text,
            confidence=json.dumps(scan_data.confidence)
            if scan_data.confidence is not None
            else None,
            scan_source=scan_data.scan_source,
        )
        db.add(scan)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "The confirmed medicine scan could not be saved because one of "
                "its related records is invalid."
            ),
        ) from None
    db.refresh(medicine)
    db.refresh(scan)

    return MedicineScanConfirmationResponse(
        medicine=MedicineResponse.model_validate(medicine),
        scan=MedicineScanHistoryResponse.model_validate(scan),
        message="Confirmed medicine details were saved.",
    )


@router.get("", response_model=list[MedicineScanHistoryResponse])
def list_medicine_scans(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[MedicineScan]:
    _require_tables(db)
    return list(
        db.scalars(
            select(MedicineScan)
            .where(MedicineScan.patient_id == current_user.id)
            .order_by(MedicineScan.scanned_at.desc(), MedicineScan.id.desc())
            .limit(limit)
        )
    )
