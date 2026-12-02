from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base, SessionLocal
from . import models, auth, profile

Base.metadata.create_all(bind=engine)

def seed_roles():
    db = SessionLocal()
    try:
        for name in ("patient", "caregiver"):
            if not db.query(models.Role).filter(models.Role.name == name).first():
                db.add(models.Role(name=name))
        db.commit()
    finally:
        db.close()

seed_roles()

app = FastAPI(title="PillSync API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(profile.router)

@app.get("/")
def home():
    return {"message": "PillSync backend is running"}