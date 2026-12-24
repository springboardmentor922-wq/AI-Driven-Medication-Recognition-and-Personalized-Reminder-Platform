from datetime import date, datetime
from typing import List, Tuple


def _pdf_escape(text: str) -> str:
    """Escape characters special to PDF literal strings and normalize non-ASCII safely."""
    safe = (text or "").encode("latin-1", "replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_line(text: str, max_chars: int = 86) -> List[str]:
    words = (text or "").split()
    if not words:
        return [""]
    lines: List[str] = []
    cur = words[0]
    for w in words[1:]:
        if len(cur) + 1 + len(w) <= max_chars:
            cur += " " + w
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


def build_clinical_pdf_bytes(
    *,
    patient_name: str,
    patient_email: str,
    emergency_contact: str,
    blood_group: str,
    conditions: List[str],
    medicines: List[dict],
    adherence_pct: float,
    interactions: List[dict],
    approved_care_plans: List[dict],
) -> bytes:
    """
    Generate a clean, standards-compliant PDF-1.4 Physician Consultation Report
    using standard Helvetica Type1 fonts (zero external C-library dependencies).
    """
    styled_lines: List[Tuple[str, bool, int]] = []  # (text, is_bold, font_size)

    def add_heading(title: str):
        styled_lines.append(("", False, 8))
        styled_lines.append((title, True, 12))
        styled_lines.append(("-" * 78, False, 9))

    def add_text(line: str, bold: bool = False, size: int = 10):
        for wrapped in _wrap_line(line, max_chars=88):
            styled_lines.append((wrapped, bold, size))

    styled_lines.append(("PILLSYNC PHYSICIAN CONSULTATION CLINICAL REPORT", True, 15))
    styled_lines.append((f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}  |  Date: {date.today().isoformat()}", False, 9))

    add_heading("1. PATIENT DEMOGRAPHICS & CLINICAL PROFILE")
    add_text(f"Patient Name: {patient_name}    Email: {patient_email}", bold=True)
    add_text(f"Blood Group: {blood_group or 'N/A'}    Emergency Contact: {emergency_contact or 'Not set'}")
    cond_str = ", ".join(conditions) if conditions else "None documented"
    add_text(f"Chronic Conditions: {cond_str}")
    add_text(f"Observed 30-Day Adherence Rate: {round(adherence_pct, 1)}%", bold=True)

    add_heading(f"2. ACTIVE MEDICATIONS ({len(medicines)})")
    if not medicines:
        add_text("No active medications recorded.")
    else:
        for idx, m in enumerate(medicines, 1):
            add_text(
                f"{idx}. {m.get('name')} ({m.get('dosage')}) - {m.get('form', 'Tablet')} | "
                f"{m.get('frequency')} | {m.get('meal_relation')} | Stock: {m.get('current_stock', 0)} left"
            )

    add_heading(f"3. CLINICAL DRUG & FOOD INTERACTION FLAGS ({len(interactions)})")
    if not interactions:
        add_text("No high or moderate contraindications detected in active regimen.")
    else:
        for inter in interactions:
            add_text(
                f"[{inter.get('severity')}] {inter.get('primary_drug')} + {inter.get('interacting_with')}: "
                f"{inter.get('clinical_effect')} -> Advice: {inter.get('recommendation')}"
            )

    add_heading(f"4. CLINICIAN-APPROVED CARE PLANS ({len(approved_care_plans)})")
    if not approved_care_plans:
        add_text("No approved post-consultation care plans on file yet.")
    else:
        for cp in approved_care_plans[:3]:
            add_text(
                f"* {cp.get('title')} (Approved by {cp.get('approved_by_email') or 'Clinician'} | "
                f"Follow-up: {cp.get('follow_up_date') or 'TBD'})",
                bold=True,
            )
            add_text(f"  Summary: {cp.get('patient_summary', '')}")
            if cp.get("lifestyle"):
                add_text(f"  Lifestyle: {'; '.join(cp['lifestyle'][:4])}")

    # Paginate into Letter-size pages (612 x 792 pt)
    pages_lines: List[List[Tuple[str, bool, int]]] = []
    cur_page: List[Tuple[str, bool, int]] = []
    y = 752
    for item in styled_lines:
        step = item[2] + 5
        if y - step < 48 and cur_page:
            pages_lines.append(cur_page)
            cur_page = []
            y = 752
        cur_page.append(item)
        y -= step
    if cur_page:
        pages_lines.append(cur_page)

    # Assemble PDF objects cleanly
    # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5..N: pairs of (Page, Content)
    objects: List[bytes] = []
    total_pages = len(pages_lines)
    page_obj_ids = [5 + i * 2 for i in range(total_pages)]

    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"<< /Type /Pages /Kids [{kids_str}] /Count {total_pages} >>".encode("ascii"))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    for i, plines in enumerate(pages_lines):
        content_id = 5 + i * 2 + 1
        page_dict = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>"
        ).encode("ascii")

        stream_cmds = ["BT"]
        cur_y = 752
        for text, is_bold, fsize in plines:
            font_tag = "/F2" if is_bold else "/F1"
            if text:
                stream_cmds.append(f"{font_tag} {fsize} Tf 1 0 0 1 44 {cur_y} Tm ({_pdf_escape(text)}) Tj")
            cur_y -= fsize + 5
        stream_cmds.append("ET")
        stream_bytes = "\n".join(stream_cmds).encode("latin-1", "replace")
        content_obj = (
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        objects.append(page_dict)
        objects.append(content_obj)

    # Write final PDF with accurate xref offsets
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj_num, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out.extend(f"{obj_num} 0 obj\n".encode("ascii"))
        out.extend(body)
        out.extend(b"\nendobj\n")

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)
