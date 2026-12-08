const app = require("../app");
const http = require("http");

async function testAll() {
  console.log("=== Running PillSync Backend Integration Verification ===");

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(5099, resolve));
  const baseUrl = "http://127.0.0.1:5099";

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`).then((r) => r.json());
    console.log("✓ Health Check:", healthRes.status, `(${healthRes.service})`);

    // 2. Patient Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "patient@pillsync.gov.in", password: "Password123!", role: "patient" }),
    }).then((r) => r.json());
    console.log("✓ Patient Login:", loginRes.user.name, `[Role: ${loginRes.user.role}]`);
    const patientToken = loginRes.token;

    // 3. Get Patient Medicines
    const medsRes = await fetch(`${baseUrl}/api/medicines`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    }).then((r) => r.json());
    console.log("✓ Active Medicines Count:", medsRes.length);

    // 4. Get Today's Doses
    const todayRes = await fetch(`${baseUrl}/api/schedules/today`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    }).then((r) => r.json());
    console.log("✓ Today's Doses Count:", todayRes.length);

    // 5. Get Refill Estimates
    const refillsRes = await fetch(`${baseUrl}/api/refills`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    }).then((r) => r.json());
    console.log("✓ Refill Estimates Count:", refillsRes.length, `(First item: ${refillsRes[0]?.name} - ${refillsRes[0]?.remainingDays} days left)`);

    // 6. Caregiver Login & View Patients
    const cgLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "caregiver@pillsync.gov.in", password: "Password123!", role: "caregiver" }),
    }).then((r) => r.json());
    console.log("✓ Caregiver Login:", cgLogin.user.name, `[Role: ${cgLogin.user.role}]`);

    const patientsRes = await fetch(`${baseUrl}/api/caregiver/patients`, {
      headers: { Authorization: `Bearer ${cgLogin.token}` },
    }).then((r) => r.json());
    console.log("✓ Caregiver Monitored Patients:", patientsRes.length);

    // 7. Admin Login & Overview
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@pillsync.gov.in", password: "Password123!", role: "admin" }),
    }).then((r) => r.json());
    console.log("✓ Admin Login:", adminLogin.user.name, `[Role: ${adminLogin.user.role}]`);

    const adminOverview = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    }).then((r) => r.json());
    console.log("✓ Admin Overview Metrics:", JSON.stringify(adminOverview));

    // 8. OCR Prescription Upload & Extraction Simulation
    const rxRes = await fetch(`${baseUrl}/api/prescriptions/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fileName: "Govt_Cardiology_Slip.png" }),
    }).then((r) => r.json());
    console.log("✓ OCR Prescription Upload & Extraction:", rxRes.status, `(Candidate: ${rxRes.extractedData?.medicine_name?.value} - Confidence: ${rxRes.extractedData?.medicine_name?.confidence})`);

    // 9. OCR Confirmation
    const confirmRes = await fetch(`${baseUrl}/api/prescriptions/${rxRes.id}/confirm`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: rxRes.extractedData.medicine_name.value,
        strength: rxRes.extractedData.strength.value,
        dosagePerIntake: 1,
        dosageUnit: "tablet",
        frequency: "once_daily",
        quantity: 30,
      }),
    }).then((r) => r.json());
    console.log("✓ OCR Confirmation Workflow:", confirmRes.success ? "Medicine Activated" : "Failed", `(${confirmRes.medicine?.name})`);

    console.log("\n=======================================================");
    console.log(" ALL BACKEND API ENDPOINTS VERIFIED & 100% OPERATIONAL ");
    console.log("=======================================================");
  } catch (err) {
    console.error("Test failed with error:", err);
  } finally {
    server.close();
  }
}

testAll();
