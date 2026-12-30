# PillSync — Figma Wireframe Specifications

These are original low-fidelity handoff specifications. The live application now includes medication schedules, dose tracking, inventory, caregiver monitoring, and adherence reports beyond the initial profile-management scope. Use a 12-column desktop grid (1440 × 1000 frame, 80 px margins, 24 px gutters) and a 4-column mobile grid (390 × 844, 16 px margins, 16 px gutters). Use Auto Layout, named components, and variants for default/focus/error/disabled/loading states.

## Shared visual system
- Healthcare palette: white canvas; deep navy text; soft blue primary; teal success/accent; muted purple secondary; pale neutral card backgrounds; clear red error state. Verify accessible contrast.
- Typography: one modern sans-serif family; semantic heading/body/caption scale; consistent line height.
- Desktop authenticated shell: 240 px left navigation, compact top bar with page title and account/logout menu, scrollable content area. Mobile: compact header, menu drawer or bottom navigation with accessible labels.
- Reusable components: Button (primary/secondary/quiet/destructive), TextField, Select, TextArea, Card, StatusBadge, Avatar/initials, Table, EmptyState, Alert, Modal/confirm dialog, FormSection, Loading skeleton.
- Keep prescription instructions patient-entered and do not imply medical advice or calculate a clinical dose.

## Screen specifications

### 1. Landing page — `Landing / Desktop`, `Landing / Mobile`
Header with PillSync mark, concise purpose statement, Log in and Create account CTAs. Hero uses calm abstract healthcare illustration (not real patient data), one-sentence scope statement, three feature cards: secure profiles, role-aware access, caregiver connections. Footer with privacy/scope note. Mobile stacks hero and cards; CTA remains obvious.

### 2. Registration — `Auth / Register`
Centered form card with full name, email, password, confirm password, role selector limited to Patient/Caregiver, consent/privacy text, submit, and login link. No admin option. Include inline validation, password visibility toggle, duplicate-email and server-error feedback. Mobile card fills available width with safe padding.

### 3. Login — `Auth / Login`
Email/password fields, show-password control, submit, registration link, generic invalid-credentials message. No password reset flow in Milestone 1 unless separately approved. Responsive single-column form.

### 4. Patient dashboard — `Patient / Dashboard`
Personal greeting and profile-completion guidance. Prioritize today's dose status, next medicine, chronological schedule, weekly adherence, recent dose actions, medicine stock, refill warnings, and quick actions to add a medicine, review history, or open reports. Provide explicit first-medicine and no-dose empty states.

### 5. Caregiver dashboard — `Caregiver / Dashboard`
Personalized greeting and real assigned-patient, taken, pending, missed, and low-stock totals. Include upcoming reminders, recent patient dose activity, missed/low-stock alerts, and patient cards with adherence/stock summaries. Every patient link and data request must stay inside the current assignment boundary. Provide a clear empty state when no assignments exist.

### 6. Admin dashboard — `Admin / Dashboard`
Overview cards for registered users, patients, caregivers, and inactive accounts; recent management activity with timestamp/action/target. Link to user/role management and caregiver assignment creation/removal. Do not include clinical analytics.

### 7. Patient profile — `Patient / Profile`
Profile header and editable form sections for full name/email (account fields), date of birth, contact number, and health-condition entries (name/description). Save/cancel, field validation, confirmation and error states. Separate authorized caregivers section, read-only. Mobile stacks sections and buttons.

### 8. Caregiver profile — `Caregiver / Profile`
Editable full name/email/contact details and save/cancel feedback. Assigned patients section is read-only and links to assigned details. Empty state for no current assignments.

### 9. Admin user management — `Admin / Users`
Search by name/email, role/status filters, paginated responsive table, user detail side panel or route, active/inactive badge, account activate/deactivate action with confirmation. On mobile, render each record as a stacked card. Audit-impact action feedback.

### 10. Caregiver assignment — `Admin / Assignments`
Two validated searchable selectors: caregiver and patient; assignment summary and confirmation action. Existing assignments list/table with assigned date and caregiver/patient names. Duplicate and not-found server errors mapped to clear messages. Mobile stacks selectors and list cards.

## Navigation / prototype links
- Landing → Register / Login.
- Register → Login (then role landing); Login → role-specific dashboard.
- Patient shell: Dashboard ↔ My Profile; caregiver information reached from patient dashboard/profile.
- Caregiver shell: Dashboard ↔ My Profile; assigned patient card → authorized patient detail.
- Admin shell: Dashboard ↔ User Management ↔ Caregiver Assignments.
- Unauthorized role navigation returns to that user's dashboard; expired/revoked session returns to Login with a neutral session-expired notice.

## Figma organization and handoff checklist
Pages: `00 Foundations`, `01 Components`, `02 Auth`, `03 Patient`, `04 Caregiver`, `05 Admin`, `06 Prototype`. Name frames as listed above; create desktop and mobile variants for every screen. Include empty, loading, validation-error, server-error, and success states for forms/lists. Prototype primary journeys for patient signup/profile update, caregiver assigned-patient view, and admin assignment. Use synthetic data only. This document specifies the wireframes; a Figma file/link must be created or supplied separately if a shareable Figma artifact is required.
