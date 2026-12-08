from app.services.extraction_service import extract_medicine_fields

ocr_text = """
Name: Ashvika
Age: 4 years
Weight: 13.25 kg

Syp CALPOL 250 mg/5 ml
4 ml Q6H x 3d

Syp DELCON
3 ml TDS x 5d

Syp Levolin
3 ml TDS x 5d
"""

result = extract_medicine_fields(ocr_text)

print(result.model_dump_json(indent=2))