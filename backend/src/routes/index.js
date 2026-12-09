const express = require("express");
const multer = require("multer");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorizeRoles");
const validateRequest = require("../middleware/validateRequest");
const {
  authController,
  medicineController,
  prescriptionController,
  scheduleController,
  refillController,
  caregiverController,
  adminController,
} = require("../controllers");

const router = express.Router();

// Configure Multer for in-memory file buffering during prescription upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/") || file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only image formats (PNG, JPG, JPEG, WebP) are supported."));
    }
  },
});

// ----------------------------------------------------
// Authentication Routes (Section 3.1 & 8.3)
// ----------------------------------------------------
router.post("/auth/register", validateRequest(["name", "email", "password"]), authController.register);
router.post("/auth/login", validateRequest(["email", "password"]), authController.login);
router.post("/auth/logout", authController.logout);
router.get("/auth/me", authenticate, authController.getMe);

// ----------------------------------------------------
// Patient Profile Routes (Section 3.2 & 8.3)
// ----------------------------------------------------
router.get("/patients/me", authenticate, authController.getMe);
router.patch("/patients/me", authenticate, authController.updateProfile);

// ----------------------------------------------------
// Medicine CRUD Routes (Section 3.3 & 8.3)
// ----------------------------------------------------
router.get("/medicines", authenticate, medicineController.getAll);
router.get("/medicines/:id", authenticate, medicineController.getById);
router.post("/medicines", authenticate, validateRequest(["name"]), medicineController.create);
router.patch("/medicines/:id", authenticate, medicineController.update);
router.delete("/medicines/:id", authenticate, medicineController.archive);
router.patch("/medicines/:id/stock", authenticate, medicineController.updateStock);
router.get("/medicines/:id/refill-estimate", authenticate, refillController.getRefillEstimate);

// ----------------------------------------------------
// Prescription OCR Routes (Section 3.4 & 8.3)
// ----------------------------------------------------
router.post("/prescriptions/upload", authenticate, upload.single("file"), prescriptionController.upload);
router.get("/prescriptions", authenticate, prescriptionController.getAll);
router.get("/prescriptions/:id", authenticate, prescriptionController.getById);
router.post("/prescriptions/:id/process", authenticate, prescriptionController.process);
router.post("/prescriptions/:id/confirm", authenticate, prescriptionController.confirm);
router.delete("/prescriptions/:id", authenticate, prescriptionController.delete);

// ----------------------------------------------------
// Schedules & Dose Routes (Section 3.5, 3.6 & 8.3)
// ----------------------------------------------------
router.get("/schedules", authenticate, scheduleController.getAll);
router.post("/schedules", authenticate, validateRequest(["medicineId"]), scheduleController.create);
router.get("/schedules/today", authenticate, scheduleController.getToday);
router.patch("/schedules/:id", authenticate, scheduleController.update);
router.post("/doses/:id/taken", authenticate, scheduleController.recordTaken);
router.post("/doses/:id/missed", authenticate, scheduleController.recordMissed);
router.post("/doses/:id/snooze", authenticate, scheduleController.snooze);
router.get("/doses/history", authenticate, scheduleController.getHistory);

// ----------------------------------------------------
// Refill & Inventory Projections (Section 3.7 & 8.3)
// ----------------------------------------------------
router.get("/refills", authenticate, refillController.getAll);

// ----------------------------------------------------
// Caregiver Authorization & Oversight (Section 3.8 & 8.3)
// ----------------------------------------------------
router.get("/caregiver/invitations", authenticate, caregiverController.getInvitations);
router.post("/caregiver/invitations", authenticate, validateRequest(["email"]), caregiverController.invite);
router.post("/caregiver/invitations/:id/accept", authenticate, caregiverController.accept);
router.post("/caregiver/invitations/:id/revoke", authenticate, caregiverController.revoke);
router.get("/caregiver/patients", authenticate, authorizeRoles("caregiver", "admin"), caregiverController.getPatients);
router.get(
  "/caregiver/patients/:patientId/medications",
  authenticate,
  authorizeRoles("caregiver", "admin"),
  caregiverController.getPatientMedications
);
router.get(
  "/caregiver/patients/:patientId/adherence",
  authenticate,
  authorizeRoles("caregiver", "admin"),
  caregiverController.getPatientAdherence
);

// ----------------------------------------------------
// Administrative Console Routes (Section 3.9 & 8.3)
// ----------------------------------------------------
router.get("/admin/overview", authenticate, authorizeRoles("admin"), adminController.getOverview);
router.get("/admin/users", authenticate, authorizeRoles("admin"), adminController.getUsers);
router.get("/admin/users/:id", authenticate, authorizeRoles("admin"), adminController.getUserById);
router.patch("/admin/users/:id/status", authenticate, authorizeRoles("admin"), adminController.updateUserStatus);
router.get("/admin/assignments", authenticate, authorizeRoles("admin"), adminController.getAssignments);
router.post(
  "/admin/assignments",
  authenticate,
  authorizeRoles("admin"),
  validateRequest(["patientId", "caregiverId"]),
  adminController.createAssignment
);
router.patch("/admin/assignments/:id", authenticate, authorizeRoles("admin"), adminController.updateAssignment);
router.get("/admin/activity", authenticate, authorizeRoles("admin"), adminController.getActivity);
router.get("/admin/reports", authenticate, authorizeRoles("admin"), adminController.getAnalytics);
router.get("/admin/analytics", authenticate, authorizeRoles("admin"), adminController.getAnalytics);
router.get("/admin/settings", authenticate, authorizeRoles("admin"), adminController.getSettings);
router.patch("/admin/settings", authenticate, authorizeRoles("admin"), adminController.updateSettings);

module.exports = router;
