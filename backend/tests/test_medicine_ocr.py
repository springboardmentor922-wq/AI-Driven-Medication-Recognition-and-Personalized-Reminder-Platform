from app.services.medicine_ocr import extract_medicine_details


def test_patient_header_lines_do_not_create_separate_medicines() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "Patient Name: John Doe",
                "Address: 123 Main Street, Cityville",
                "Age: 45",
                "Sex: Male",
                "Date: 01/12/2026",
                "Amoxicillin 500 mg tablet",
                "Take 1 tablet twice daily",
                "EXP 08/2028",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 1
    assert medicines[0]["fields"]["medicine_name"] == "Amoxicillin"
    assert medicines[0]["fields"]["strength"] == "500 mg"


def test_physician_signature_lines_do_not_create_separate_medicines() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "Metformin 500 mg tablet",
                "Take 1 tablet twice daily",
                "EXP 06/2029",
                "Dr. Sarah Johnson, MD",
                "License: MED12345",
                "Medical Council Registration",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 1
    assert medicines[0]["fields"]["medicine_name"] == "Metformin"
    assert medicines[0]["fields"]["strength"] == "500 mg"


def test_ruled_lines_do_not_create_separate_medicines() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "----------------------------------------",
                "Ciprofloxacin 250 mg tablet",
                "Take 1 tablet once daily",
                "EXP 12/2028",
                "========================================",
                "Batch No: CP250",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 1
    assert medicines[0]["fields"]["medicine_name"] == "Ciprofloxacin"
    assert medicines[0]["fields"]["strength"] == "250 mg"


def test_hospital_header_lines_do_not_create_separate_medicines() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "City General Hospital",
                "Department of Pharmacy",
                "Omeprazole 20 mg capsule",
                "Take 1 capsule once daily before food",
                "EXP 03/2030",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 1
    assert medicines[0]["fields"]["medicine_name"] == "Omeprazole"
    assert medicines[0]["fields"]["strength"] == "20 mg"


def test_multiple_genuine_medicines_still_split_correctly_with_patient_header() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "Patient Name: Jane Smith",
                "Age: 38",
                "1. Amlodipine 5 mg tablet - Take 1 tablet once daily at 08:00 AM",
                "2. Metformin 500 mg tablet - Take 1 tablet twice daily at 08:00 PM",
                "Dr. Robert Chen, MD",
                "License: MED67890",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 2
    assert medicines[0]["fields"]["medicine_name"] == "Amlodipine"
    assert medicines[0]["fields"]["strength"] == "5 mg"
    assert medicines[1]["fields"]["medicine_name"] == "Metformin"
    assert medicines[1]["fields"]["strength"] == "500 mg"


def test_single_medicine_with_patient_header_stays_one_medicine() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "Patient Name: Alice Brown",
                "Address: 456 Oak Avenue",
                "Loratadine 10 mg tablets",
                "EXP 11/2027",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 1
    assert medicines[0]["fields"]["medicine_name"] == "Loratadine"
    assert medicines[0]["fields"]["strength"] == "10 mg"
    result = extract_medicine_details(
        "\n".join(
            (
                "NEXA 20 mg tablet",
                "Generic Name: cetirizine",
                "Pack size: 30 tablets",
                "Marketed by: Example Healthcare Ltd.",
                "Manufactured by: Northstar Labs",
                "Batch No: NX123",
                "MFG: 05/2024",
                "EXP: 05/2027",
            )
        )
    )

    fields = result["fields"]
    assert fields["medicine_name"] == "NEXA"
    assert fields["brand_name"] is None
    assert fields["generic_name"] == "cetirizine"
    assert fields["strength"] == "20 mg"
    assert fields["medicine_type"] == "tablet"
    assert fields["total_quantity"] == "30 tablets"
    assert fields["manufacturer"] == "Northstar Labs"
    assert fields["batch_number"] == "NX123"
    assert fields["manufacturing_date"] == "2024-05-31"
    assert fields["expiry_date"] == "2027-05-31"


def test_extracts_multiple_medicines_with_separate_dosages_and_schedule_details() -> None:
    result = extract_medicine_details(
        "\n".join(
            (
                "1. Amlodipine 5 mg tablet - Take 1 tablet once daily at 08:00 AM",
                "2. Metformin 500 mg tablet - Take 1 tablet twice daily at 08:00 PM",
            )
        )
    )

    medicines = result["medicines"]
    assert len(medicines) == 2
    assert medicines[0]["fields"]["medicine_name"] == "Amlodipine"
    assert medicines[0]["fields"]["strength"] == "5 mg"
    assert medicines[0]["fields"]["frequency"] == "once daily"
    assert medicines[0]["fields"]["scheduled_times"] == ["08:00"]
    assert medicines[1]["fields"]["medicine_name"] == "Metformin"
    assert medicines[1]["fields"]["strength"] == "500 mg"
    assert medicines[1]["fields"]["frequency"] == "twice daily"
    assert medicines[1]["fields"]["scheduled_times"] == ["20:00"]


def test_leaves_unknown_frequency_and_reminder_time_empty() -> None:
    fields = extract_medicine_details("Loratadine 10 mg tablets")["fields"]

    assert fields["medicine_name"] == "Loratadine"
    assert fields["frequency"] is None
    assert fields["schedule_frequency"] is None
    assert fields["scheduled_times"] == []



def test_extracts_only_explicit_composition_indications_and_marketed_by() -> None:
    fields = extract_medicine_details(
        "\n".join(
            (
                "Brand Name: Example Syrup",
                "Composition: Ingredient A 2 mg/5 ml",
                "Dosage Form: Syrup",
                "Indications: For temporary relief of stated symptoms.",
                "Manufacturer: Example Labs",
                "Batch No: SYR-44",
            )
        )
    )["fields"]

    assert fields["brand_name"] == "Example Syrup"
    assert fields["active_ingredients"] == "Ingredient A 2 mg/5 ml"
    assert fields["indications"] == "For temporary relief of stated symptoms"
    assert fields["manufacturer"] == "Example Labs"
    assert fields["batch_number"] == "SYR-44"
