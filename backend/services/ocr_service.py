import io
import os
import re
import shutil

import pymupdf
import pytesseract

from PIL import (
    Image,
    ImageEnhance,
    ImageOps,
    UnidentifiedImageError
)


# Detect Tesseract on Windows or Linux.
TESSERACT_CMD = os.getenv("TESSERACT_CMD") or shutil.which("tesseract")

if not TESSERACT_CMD and os.name == "nt":
    windows_tesseract = (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    )
    if os.path.isfile(windows_tesseract):
        TESSERACT_CMD = windows_tesseract

if TESSERACT_CMD:
    pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
elif os.name == "nt":
    pytesseract.pytesseract.tesseract_cmd = (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    )

OCR_LANGUAGE = "eng"

MAX_IMAGE_PIXELS = 20_000_000
MAX_PDF_PAGES = 10


def preprocess_image(image):
    """Prepare an image for better printed-text recognition."""

    image = ImageOps.exif_transpose(image)
    image = image.convert("L")
    image = ImageOps.autocontrast(image)
    image = ImageEnhance.Contrast(image).enhance(1.5)

    return image


def create_ocr_result(extracted_text, source_type, pages_processed=1):
    """Prepare a consistent OCR response."""

    extracted_text = extracted_text.strip()

    extracted_lines = [
        line.strip()
        for line in extracted_text.splitlines()
        if line.strip()
    ]

    strength_pattern = (
        r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|μg|ug|g|ml|%|IU|units?)\b"
    )

    detected_strengths = list(
        dict.fromkeys(
            re.findall(
                strength_pattern,
                extracted_text,
                flags=re.IGNORECASE
            )
        )
    )

    return {
        "success": True,
        "message": (
            "Text extracted successfully. "
            "Please verify all information manually."
            if extracted_text
            else "No readable text detected. Try a clearer document."
        ),
        "extracted_text": extracted_text,
        "extracted_lines": extracted_lines,
        "detected_strengths": detected_strengths,
        "source_type": source_type,
        "pages_processed": pages_processed
    }


def extract_medicine_text(image_bytes: bytes) -> dict:
    """Extract printed text from JPG, PNG, or WEBP images."""

    try:
        image_stream = io.BytesIO(image_bytes)

        with Image.open(image_stream) as uploaded_image:

            if uploaded_image.format not in ("JPEG", "PNG", "WEBP"):
                raise ValueError(
                    "Unsupported image format. "
                    "Upload a JPG, PNG, or WEBP image."
                )

            if uploaded_image.width * uploaded_image.height > MAX_IMAGE_PIXELS:
                raise ValueError(
                    "Image resolution is too large. "
                    "Please upload a smaller image."
                )

            uploaded_image.verify()

        image_stream.seek(0)

        with Image.open(image_stream) as uploaded_image:
            image = preprocess_image(uploaded_image)

            extracted_text = pytesseract.image_to_string(
                image,
                lang=OCR_LANGUAGE,
                config="--oem 3 --psm 6"
            )

        return create_ocr_result(
            extracted_text,
            source_type="image"
        )

    except (UnidentifiedImageError, OSError):
        raise ValueError(
            "Unable to read the uploaded image. "
            "Please upload a valid JPG, PNG, or WEBP image."
        )


def extract_pdf_text(pdf_bytes: bytes) -> dict:
    """
    Extract text from digital PDFs.
    Use Tesseract on pages that contain little or no selectable text.
    """

    if not pdf_bytes.startswith(b"%PDF-"):
        raise ValueError("The uploaded file is not a valid PDF.")

    try:
        extracted_pages = []

        with pymupdf.open(
            stream=pdf_bytes,
            filetype="pdf"
        ) as document:

            if document.needs_pass:
                raise ValueError(
                    "Password-protected PDFs are not supported."
                )

            if document.page_count == 0:
                raise ValueError("The PDF contains no pages.")

            if document.page_count > MAX_PDF_PAGES:
                raise ValueError(
                    f"PDF cannot contain more than {MAX_PDF_PAGES} pages."
                )

            page_count = document.page_count

            for page_number, page in enumerate(document):

                page_text = page.get_text("text").strip()

                if len(page_text) < 20:

                    pixmap = page.get_pixmap(
                        matrix=pymupdf.Matrix(2, 2),
                        alpha=False
                    )

                    page_image_bytes = pixmap.tobytes("png")

                    with Image.open(
                        io.BytesIO(page_image_bytes)
                    ) as page_image:

                        if (
                            page_image.width * page_image.height
                            > MAX_IMAGE_PIXELS
                        ):
                            raise ValueError(
                                "A PDF page has excessive image resolution."
                            )

                        processed_image = preprocess_image(page_image)

                        page_text = pytesseract.image_to_string(
                            processed_image,
                            lang=OCR_LANGUAGE,
                            config="--oem 3 --psm 6"
                        ).strip()

                if page_text:
                    extracted_pages.append(
                        f"Page {page_number + 1}\n{page_text}"
                    )

        combined_text = "\n\n".join(extracted_pages)

        return create_ocr_result(
            combined_text,
            source_type="pdf",
            pages_processed=page_count
        )

    except ValueError:
        raise

    except Exception as error:
        raise ValueError(
            "Unable to process this PDF. "
            "Please upload a valid, readable PDF."
        ) from error
