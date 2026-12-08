import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.routers import prescription

app = FastAPI(
    title="PillSync AI OCR & Extraction Service",
    description="Python FastAPI Microservice for Prescription Text Recognition and Field Structuring",
    version="1.0.0",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health endpoint (Section 9.4)
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "PillSync AI OCR Microservice",
        "version": "1.0.0",
    }

# Mount prescription router
app.include_router(prescription.router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=settings.debug)
