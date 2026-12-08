# PillSync AI OCR & Extraction Service (Python & FastAPI)

FastAPI microservice for prescription document OCR and structured medicine field extraction.
Compliant with **PillSync MVP Requirements & Technical Specification v1.0 (Section 9)**.

---

## Features
- **Computer Vision Preprocessing:** OpenCV Gaussian blur, grayscale conversion, and adaptive thresholding to maximize OCR legibility on faint or noisy prescription scans.
- **Prescription Parsing & Extraction:** Extracts medicine name, strength, dosage, quantity, frequency, and administration instructions.
- **Confidence Scoring:** Computes realistic confidence percentages for candidate fields.
- **Safety Standard:** Flags all extractions with `requires_review: true` (Section 9.6: never activates unconfirmed OCR output directly as active medication).

---

## Endpoints
- `GET  /health` - Service health verification
- `POST /api/v1/prescription/extract` - Uploads prescription image (multipart/form-data) and returns structured JSON candidate fields.

---

## Running the Service

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Start FastAPI service
uvicorn app.main:app --reload --port 8000
```
Default URL: `http://localhost:8000`
Swagger Docs: `http://localhost:8000/docs`
