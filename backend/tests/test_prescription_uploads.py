import io
from uuid import uuid4
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from backend.routes import medicines


DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def create_docx() -> bytes:
    content = io.BytesIO()
    with ZipFile(content, "w", ZIP_DEFLATED) as document:
        document.writestr("[Content_Types].xml", "<Types/>")
        document.writestr("word/document.xml", "<document/>")
    return content.getvalue()


def upload_file(contents: bytes, filename: str, content_type: str) -> UploadFile:
    return UploadFile(
        filename=filename,
        file=io.BytesIO(contents),
        headers=Headers({"content-type": content_type}),
    )


def test_stores_valid_docx_prescription(tmp_path, monkeypatch):
    monkeypatch.setattr(medicines, "UPLOAD_ROOT", tmp_path)
    patient_id = uuid4()
    contents = create_docx()

    storage_name = medicines.store_upload(
        upload_file(contents, "prescription.docx", DOCX_CONTENT_TYPE),
        patient_id,
        "prescription",
    )

    assert storage_name.endswith(".docx")
    assert (tmp_path / str(patient_id) / storage_name).read_bytes() == contents


def test_rejects_invalid_docx_archive(tmp_path, monkeypatch):
    monkeypatch.setattr(medicines, "UPLOAD_ROOT", tmp_path)
    invalid_docx = io.BytesIO()
    with ZipFile(invalid_docx, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("not-a-word-document.xml", "<document/>")

    with pytest.raises(HTTPException) as error:
        medicines.store_upload(
            upload_file(invalid_docx.getvalue(), "prescription.docx", DOCX_CONTENT_TYPE),
            uuid4(),
            "prescription",
        )

    assert error.value.status_code == 415
