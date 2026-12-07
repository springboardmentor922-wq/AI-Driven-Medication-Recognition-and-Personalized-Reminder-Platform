from datetime import date, datetime, timezone
from typing import Optional

from pydantic import BaseModel
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Column, Integer, String, inspect, text
from sqlalchemy.orm import Session

from . import models, schemas, auth
from .database import engine, get_db
from .email_endpoint import router as email_router
import io
import os
import re
import spacy
from PIL import Image, ImageOps, ImageEnhance
from fastapi import UploadFile, File
import pytesseract
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

# ---------------------------------------------------------------------------
# Database setup
# ---------------------------------------------------------------------------
# New medicine columns used by the course / frequency / daily-status features.
#   durationDays : length of the course in days (None = ongoing / long-term)
#   startDate    : "YYYY-MM-DD" the course started
#   frequency    : "daily", "alternate" or "days:0,3,5" (0 = Sunday)
#   statusDate   : the day the current Taken/Missed status was set (resets daily)
# If models.py already defines them, nothing happens. Otherwise they are added to
# the model here, and added to an existing pillsync.db automatically below.
# (Tip: you can also copy these 4 columns into models.py and delete this block.)
NEW_MED_COLUMNS = {
    "durationDays": (Column(Integer, nullable=True), "INTEGER"),
    "startDate": (Column(String, nullable=True), "VARCHAR"),
    "frequency": (Column(String, default="daily"), "VARCHAR"),
    "statusDate": (Column(String, nullable=True), "VARCHAR"),
}
for _name, (_column, _sql_type) in NEW_MED_COLUMNS.items():
    if not hasattr(models.Medication, _name):
        setattr(models.Medication, _name, _column)

# Automatically creates the tables inside pillsync.db
models.Base.metadata.create_all(bind=engine)


def add_missing_medication_columns():
    """create_all() never alters existing tables, so add any missing columns ourselves."""
    table = models.Medication.__tablename__
    existing = {col["name"] for col in inspect(engine).get_columns(table)}
    with engine.begin() as conn:
        for name, (_column, sql_type) in NEW_MED_COLUMNS.items():
            if name not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {sql_type}"))


add_missing_medication_columns()

app = FastAPI(title="PillSync: Intelligent Medicine Reminder API")
app.include_router(email_router)


# Allows our React frontend (port 5173) to communicate with this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Email reminders: POST /notifications/email
app.include_router(email_router)
from .dashboard_routes import router as dashboard_router
app.include_router(dashboard_router)

# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------
class UserUpdate(BaseModel):
    full_name: str
    role: str


class MedicationCreate(BaseModel):
    user_id: int
    name: str
    dosage: str
    category: str = "General"
    timeSlot: str
    scheduledTime: str
    instructions: str = "As prescribed"
    stock: int = 30
    durationDays: Optional[int] = None  # None = ongoing / long-term medicine
    startDate: Optional[str] = None     # "YYYY-MM-DD"
    frequency: str = "daily"            # "daily", "alternate" or "days:0,3,5"


class DoseStatusUpdate(BaseModel):
    status: str  # "Taken", "Missed", or "Pending"


# ---------------------------------------------------------------------------
# Basic + auth routes
# ---------------------------------------------------------------------------
@app.get("/")
def read_root():
    return {"message": "PillSync Backend is running!"}


# 1. Register a New User (Patient, Caregiver, or Admin)
@app.post("/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    if user.role not in ["patient", "caregiver", "admin"]:
        raise HTTPException(status_code=400, detail="Role must be patient, caregiver, or admin")

    existing_user = db.query(models.User).filter(models.User.email == user.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = models.User(
        full_name=user.full_name,
        email=user.email,
        hashed_password=auth.hash_password(user.password),
        role=user.role,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Automatically create an empty health profile if the user is a patient
    if new_user.role == "patient":
        new_profile = models.PatientProfile(user_id=new_user.id)
        db.add(new_profile)
        db.commit()

    return new_user


# 2. Login & Receive JWT Token
@app.post("/login", response_model=schemas.Token)
def login_user(credentials: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == credentials.email).first()
    if not user or not auth.verify_password(credentials.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    access_token = auth.create_access_token(data={"sub": user.email, "role": user.role})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "full_name": user.full_name,
    }


# 3. Get Current Logged-in User Info
@app.get("/users/me", response_model=schemas.UserResponse)
def get_my_info(current_user: models.User = Depends(auth.get_current_user)):
    return current_user


# 4. View & Update Patient Profile
@app.get("/profile", response_model=schemas.ProfileResponse)
def get_my_profile(
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@app.put("/profile", response_model=schemas.ProfileResponse)
def update_my_profile(
    profile_data: schemas.ProfileUpdate,
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    profile = db.query(models.PatientProfile).filter(models.PatientProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if profile_data.age is not None:
        profile.age = profile_data.age
    if profile_data.medical_conditions is not None:
        profile.medical_conditions = profile_data.medical_conditions
    if profile_data.emergency_contact is not None:
        profile.emergency_contact = profile_data.emergency_contact

    db.commit()
    db.refresh(profile)
    return profile
# Link a caregiver to the logged-in patient
@app.post("/caregiver/link")
def link_caregiver(
    link_data: schemas.CaregiverLinkCreate,
    current_user: models.User = Depends(auth.require_role(["patient"])),
    db: Session = Depends(get_db),
):
    # Find caregiver using their email
    caregiver = db.query(models.User).filter(
        models.User.email == link_data.caregiver_email
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=404,
            detail="Caregiver not found"
        )

    if caregiver.role != "caregiver":
        raise HTTPException(
            status_code=400,
            detail="This user is not registered as a caregiver"
        )

    # Check whether the link already exists
    existing_link = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == caregiver.id,
        models.CaregiverPatient.patient_id == current_user.id
    ).first()

    if existing_link:
        raise HTTPException(
            status_code=400,
            detail="Caregiver is already linked to this patient"
        )

    # Create the relationship
    new_link = models.CaregiverPatient(
        caregiver_id=caregiver.id,
        patient_id=current_user.id
    )

    db.add(new_link)
    db.commit()
    db.refresh(new_link)

    return {
        "success": True,
        "message": "Caregiver linked successfully",
        "caregiver_name": caregiver.full_name,
        "caregiver_email": caregiver.email
    }
# Get all patients linked to the logged-in caregiver
@app.get("/caregiver/patients")
def get_linked_patients(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    patients = []

    for link in links:
        patients.append({
            "id": link.patient.id,
            "full_name": link.patient.full_name,
            "email": link.patient.email
        })

    return {
        "success": True,
        "patients": patients
    }

# Get medication overview for patients linked to the caregiver
@app.get("/caregiver/medications")
def get_caregiver_medications(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    # Get patients linked to this caregiver
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []

    for link in links:
        patient = db.query(models.User).filter(
            models.User.id == link.patient_id
        ).first()

        if not patient:
            continue

        medications = db.query(models.Medication).filter(
            models.Medication.user_id == patient.id
        ).all()

        medication_list = []

        for med in medications:
            medication_list.append({
                "id": med.id,
                "name": med.name,
                "dosage": med.dosage,
                "timeSlot": med.timeSlot,
                "scheduledTime": med.scheduledTime,
                "instructions": med.instructions,
                "stock": med.stock,
                "status": med.status
            })

        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "medications": medication_list
        })

    return {
        "success": True,
        "patients": result
    }


# Get dose monitoring information for linked patients
@app.get("/caregiver/doses")
def get_caregiver_doses(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    today = date.today().isoformat()
    current_time = datetime.now().strftime("%I:%M %p")

    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []

    for link in links:
        patient = db.query(models.User).filter(
            models.User.id == link.patient_id
        ).first()

        if not patient:
            continue

        medications = db.query(models.Medication).filter(
            models.Medication.user_id == patient.id
        ).all()

        doses = []

        for med in medications:
            status = (
                med.status
                if med.statusDate == today
                else "Pending"
            )

            # Determine whether a pending dose is overdue
            if status == "Pending":
                try:
                    scheduled = datetime.strptime(
                        med.scheduledTime, "%I:%M %p"
                    )
                    current = datetime.strptime(
                        current_time, "%I:%M %p"
                    )

                    if scheduled.time() < current.time():
                        status = "Missed"

                except (ValueError, TypeError):
                    pass

            doses.append({
                "medication_id": med.id,
                "medicine_name": med.name,
                "dosage": med.dosage,
                "scheduled_time": med.scheduledTime,
                "status": status
            })

        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "doses": doses
        })

    return {
        "success": True,
        "patients": result
    }

@app.get("/caregiver/dose-history")
def get_caregiver_dose_history(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    from datetime import timedelta

    today = date.today()
    start_date = today - timedelta(days=6)

    # Get only patients linked to this caregiver
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []

    for link in links:
        patient = db.query(models.User).filter(
            models.User.id == link.patient_id
        ).first()

        if not patient:
            continue

        # Fetch saved dose records for the last 7 days
        records = db.query(models.DoseHistory).filter(
            models.DoseHistory.patient_id == patient.id,
            models.DoseHistory.dose_date >= start_date,
            models.DoseHistory.dose_date <= today
        ).order_by(
            models.DoseHistory.dose_date.desc()
        ).all()

        taken = sum(1 for record in records if record.status == "Taken")
        missed = sum(1 for record in records if record.status == "Missed")

        total_recorded = taken + missed

        adherence = (
            round((taken / total_recorded) * 100, 1)
            if total_recorded > 0
            else None
        )

        history = [
            {
                "medication_id": record.medication_id,
                "dose_date": record.dose_date.isoformat(),
                "status": record.status
            }
            for record in records
        ]

        result.append({
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "period": "Last 7 days",
            "taken": taken,
            "missed": missed,
            "total_recorded": total_recorded,
            "adherence_percentage": adherence,
            "history": history
        })

    return {
        "success": True,
        "patients": result
    }

# Get medication stock and refill alerts for linked patients
@app.get("/caregiver/stock-alerts")
def get_caregiver_stock_alerts(
    current_user: models.User = Depends(auth.require_role(["caregiver"])),
    db: Session = Depends(get_db)
):
    links = db.query(models.CaregiverPatient).filter(
        models.CaregiverPatient.caregiver_id == current_user.id
    ).all()

    result = []

    for link in links:
        patient = db.query(models.User).filter(
            models.User.id == link.patient_id
        ).first()

        if not patient:
            continue

        medications = db.query(models.Medication).filter(
            models.Medication.user_id == patient.id
        ).all()

        for med in medications:
            stock = med.stock if med.stock is not None else 0

            if stock <= 3:
                alert_level = "Critical"
            elif stock <= 7:
                alert_level = "Low"
            else:
                continue

            result.append({
                "patient_id": patient.id,
                "patient_name": patient.full_name,
                "medication_id": med.id,
                "medicine_name": med.name,
                "dosage": med.dosage,
                "stock": stock,
                "alert_level": alert_level
            })

    return {
        "success": True,
        "total_alerts": len(result),
        "alerts": result
    }

# 5. Admin-Only Endpoint (Demonstrates Role-Based Access Control)
@app.get("/admin/users", response_model=list[schemas.UserResponse])
def list_all_users(
    current_user: models.User = Depends(auth.require_role(["admin"])),
    db: Session = Depends(get_db),
):
    return db.query(models.User).all()


# 6. Update a user's name / role
@app.put("/users/{user_id}")
def update_user_profile(user_id: int, user_data: UserUpdate, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.full_name = user_data.full_name
    user.role = user_data.role
    db.commit()
    db.refresh(user)
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
    }


# ---------------------------------------------------------------------------
# Medication routes
# ---------------------------------------------------------------------------
# 1. Get all medications for a user
@app.get("/users/{user_id}/medications")
def get_medications(user_id: int, db: Session = Depends(get_db)):
    return db.query(models.Medication).filter(models.Medication.user_id == user_id).all()


# 2. Add a new medication
@app.post("/medications")
def create_medication(med: MedicationCreate, db: Session = Depends(get_db)):
    db_med = models.Medication(**med.dict())
    db.add(db_med)
    db.commit()
    db.refresh(db_med)
    return db_med


# 2b. Edit an existing medication (name, dosage, time, frequency, course length, stock...)
@app.put("/medications/{med_id}")
def update_medication(med_id: int, med: MedicationCreate, db: Session = Depends(get_db)):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")

    db_med.name = med.name
    db_med.dosage = med.dosage
    db_med.category = med.category
    db_med.timeSlot = med.timeSlot
    db_med.scheduledTime = med.scheduledTime
    db_med.instructions = med.instructions
    db_med.stock = med.stock
    db_med.durationDays = med.durationDays
    db_med.startDate = med.startDate
    db_med.frequency = med.frequency
    # user_id and status are left unchanged on purpose

    db.commit()
    db.refresh(db_med)
    return db_med


# 3. Update dose status (Taken / Missed / Pending) and adjust stock


@app.patch("/medications/{med_id}/status")
def update_medication_status(
    med_id: int,
    payload: DoseStatusUpdate,
    db: Session = Depends(get_db)
):
    db_med = (
        db.query(models.Medication)
        .filter(models.Medication.id == med_id)
        .first()
    )

    if not db_med:
        raise HTTPException(
            status_code=404,
            detail="Medication not found"
        )

    if payload.status not in ["Taken", "Missed", "Pending"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid dose status"
        )

    today_date = date.today()
    today = today_date.isoformat()

    previous = (
        db_med.status
        if db_med.statusDate == today
        else "Pending"
    )

    # Update medicine stock
    if payload.status == "Taken" and previous != "Taken":
        if db_med.stock > 0:
            db_med.stock -= 1

    elif payload.status != "Taken" and previous == "Taken":
        db_med.stock += 1

    # Find today's history record
    history = (
        db.query(models.DoseHistory)
        .filter(
            models.DoseHistory.medication_id == med_id,
            models.DoseHistory.dose_date == today_date
        )
        .first()
    )

    if payload.status == "Pending":
        if history:
            db.delete(history)
    else:
        if history:
            history.status = payload.status
            history.updated_at = datetime.now(timezone.utc)
        else:
            history = models.DoseHistory(
                medication_id=med_id,
                patient_id=db_med.user_id,
                dose_date=today_date,
                status=payload.status,
                recorded_by_user_id=None,
                updated_at=datetime.now(timezone.utc)
            )
            db.add(history)

    db_med.status = payload.status
    db_med.statusDate = today

    db.commit()
    db.refresh(db_med)

    return db_med


# 4. Delete a medication
@app.delete("/medications/{med_id}")
def delete_medication(med_id: int, db: Session = Depends(get_db)):
    db_med = db.query(models.Medication).filter(models.Medication.id == med_id).first()
    if not db_med:
        raise HTTPException(status_code=404, detail="Medication not found")
    db.delete(db_med)
    db.commit()
    return {"message": "Deleted"}


# Prescription OCR

try:
    nlp = spacy.load("en_core_web_sm")
except OSError:
    nlp = spacy.blank("en")
    nlp.add_pipe("sentencizer")



import re





def extract_medicine_details(ocr_words, ocr_lines):

    right_lines = ocr_lines["right_column"]

    medicine_entries = []

    # Find numbered medicine entries using individual OCR words.
    for word in ocr_words:

        if word["x"] < 450 or word["x"] > 650:
            continue

        match = re.match(r"^(\d+)[.)]$", word["text"])

        if match:
            medicine_entries.append({
                "number": match.group(1),
                "y": word["y"]
            })

    medicine_entries.sort(key=lambda item: item["y"])

    medicines = []

    for index, entry in enumerate(medicine_entries):

        start_y = entry["y"]

        if index + 1 < len(medicine_entries):
            end_y = medicine_entries[index + 1]["y"] - 25
        else:
            end_y = start_y + 160

        # Collect words belonging to the medicine's left-side area.
        related_words = [
            word for word in ocr_words
            if 500 <= word["x"] <= 900
            and start_y - 10 <= word["y"] < end_y
        ]

        # Build the medicine name from words near the numbered entry.
        name_words = [
                    word for word in related_words
                    if abs(word["y"] - start_y) <= 25
                    and not re.match(r"^\d+[.)]$", word["text"])
]

        name_words.sort(key=lambda item: item["x"])

        medicine_name = " ".join(
            word["text"] for word in name_words
        )

        raw_details = " ".join(
            word["text"] for word in related_words
        )

        # Extract strength without relying on a word boundary after %.
        strength_match = re.search(
            r"(?<!\d)\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%)",
            medicine_name,
            re.IGNORECASE
        )

        strength = (
            strength_match.group(0)
            if strength_match else None
        )

        forms = [
            "Tablet", "Capsule", "Cream", "Syrup",
            "Injection", "Drops", "Ointment", "Gel"
        ]

        form = next(
            (
                possible_form
                for possible_form in forms
                if re.search(
                    rf"\b{possible_form}\b",
                    raw_details,
                    re.IGNORECASE
                )
            ),
            None
        )

        # Collect nearby instructions from the right column.
        instructions = [
            line["text"]
            for line in right_lines
            if start_y - 25 <= line["y"] < end_y
        ]

        medicines.append({
            "number": entry["number"],
            "medicine_name": medicine_name,
            "strength": strength,
            "form": form,
            "instructions": instructions,
            "raw_details": raw_details,
            "requires_review": True
        })

    return medicines

def group_ocr_words_into_lines(ocr_words):

    # Separate the left and right columns
    left_column = []
    right_column = []

    for word in ocr_words:
        if word["x"] < 900:
            left_column.append(word)
        else:
            right_column.append(word)

    def make_lines(words):

        grouped_lines = []

        for word in sorted(words, key=lambda item: item["y"]):

            matched_line = None

            for line in grouped_lines:
                if abs(line["y"] - word["y"]) <= 20:
                    matched_line = line
                    break

            if matched_line:
                matched_line["words"].append(word)
            else:
                grouped_lines.append({
                    "y": word["y"],
                    "words": [word]
                })

        result = []

        for line in grouped_lines:

            sorted_words = sorted(
                line["words"],
                key=lambda item: item["x"]
            )

            result.append({
                "y": line["y"],
                "x": min(word["x"] for word in sorted_words),
                "text": " ".join(
                    word["text"] for word in sorted_words
                )
            })

        return result

    return {
        "left_column": make_lines(left_column),
        "right_column": make_lines(right_column)
    }


def extract_instruction_candidates(ocr_text):

    lines = [
        line.strip()
        for line in ocr_text.splitlines()
        if line.strip()
    ]

    instruction_keywords = [
        "daily",
        "weekly",
        "once",
        "twice",
        "night",
        "morning",
        "afternoon",
        "food",
        "avoid",
        "month",
        "months",
        "weeks",
        "days",
        "times"
    ]

    instructions = []

    for line in lines:

        lower_line = line.lower()

        if any(
            re.search(rf"\b{re.escape(keyword)}\b", lower_line)
            for keyword in instruction_keywords
        ):
            instructions.append({
                "text": line,
                "assigned_medicine": None,
                "requires_review": True
            })

    return instructions


@app.post("/prescriptions/analyze")
async def analyze_prescription(file: UploadFile = File(...)):

    allowed_types = ["image/jpeg", "image/png", "image/webp"]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Please upload a JPG, PNG, or WEBP image."
        )

    try:
        # Read uploaded image
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded image is empty."
            )

        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="Image must be smaller than 10 MB."
            )

        # Open and correct image orientation
        image = Image.open(io.BytesIO(contents))
        image = ImageOps.exif_transpose(image)

        # Convert to grayscale
        image = ImageOps.grayscale(image)

        # Increase image resolution
        width, height = image.size

        image = image.resize(
            (width * 2, height * 2),
            Image.Resampling.LANCZOS
        )

        # Improve contrast and brightness
        image = ImageOps.autocontrast(image)
        image = ImageEnhance.Contrast(image).enhance(1.5)

        # Extract printed text using Tesseract
        extracted_text = pytesseract.image_to_string(
    image,
    lang="eng",
    config="--oem 3 --psm 3"
) 
        ocr_data = pytesseract.image_to_data(
    image,
    lang="eng",
    config="--oem 3 --psm 3",
    output_type=pytesseract.Output.DICT
)
        ocr_words = []

        for i in range(len(ocr_data["text"])):

                 word = ocr_data["text"][i].strip()

                 if word:

                    ocr_words.append({
                        "text": word,
                        "x": ocr_data["left"][i],
                        "y": ocr_data["top"][i],
                        "width": ocr_data["width"][i],
                        "height": ocr_data["height"][i],
                        "confidence": ocr_data["conf"][i]
                    })
        ocr_lines = group_ocr_words_into_lines(ocr_words)
        if not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail="No readable text found. Please upload a clearer image."
            )

        # Process extracted text using spaCy
        doc = nlp(extracted_text)

        # Extract individual non-empty lines
        detected_lines = [
            line.strip()
            for line in extracted_text.splitlines()
            if line.strip()
        ]

       # Extract possible medicine details
        medicines = extract_medicine_details(ocr_words, ocr_lines)
        instruction_candidates = extract_instruction_candidates(
    extracted_text
)
        return {
       "success": True,
        "message": "Prescription text extracted successfully.",
        "ocr_text": extracted_text,
        "ocr_words": ocr_words,
        "ocr_lines": ocr_lines,
        "detected_lines": detected_lines,
        "medicines": medicines,
        "instruction_candidates": instruction_candidates,
        "requires_review": True
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Prescription analysis failed: {str(error)}"
        )

    finally:
        await file.close()
