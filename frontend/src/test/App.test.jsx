import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import App from "../App";
import api from "../api/client";

vi.mock("../api/client", () => {
  return {
    default: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    },
  };
});

describe("PillSync Frontend UI", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/");
  });

  it("renders three role selection cards first and navigates to dedicated role login pages", async () => {
    render(<App />);

    // First page shows updated Welcome copy and clickable 3 role cards (no old buttons or form)
    expect(screen.getByText("Welcome to PillSync")).toBeInTheDocument();
    expect(screen.getByText("Choose how you'd like to sign in")).toBeInTheDocument();
    expect(screen.queryByText("Role-Based Healthcare Access")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Login as Patient" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Login as Caregiver" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Login as Admin" })).not.toBeInTheDocument();

    const patientCard = screen.getByRole("button", { name: "Patient Login" });
    const caregiverCard = screen.getByRole("button", { name: "Caregiver Login" });
    const adminCard = screen.getByRole("button", { name: "Admin Login" });
    expect(patientCard).toBeInTheDocument();
    expect(caregiverCard).toBeInTheDocument();
    expect(adminCard).toBeInTheDocument();
    expect(screen.queryByLabelText("Email Address")).not.toBeInTheDocument();

    // Navigate to Patient Login page by clicking the card
    fireEvent.click(patientCard);
    expect(window.location.pathname).toBe("/login/patient");
    expect(screen.getByLabelText("Email Address")).toBeInTheDocument();
    const pwdInput = screen.getByLabelText("Password");
    expect(pwdInput).toHaveAttribute("type", "password");

    // Show/Hide password toggle
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(pwdInput).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(pwdInput).toHaveAttribute("type", "password");

    // Role mismatch check on Patient Login page
    api.post.mockResolvedValueOnce({
      data: {
        access_token: "tok",
        refresh_token: "ref",
        user: { id: 2, email: "cg@example.com", role: "caregiver" },
      },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "cg@example.com" },
    });
    fireEvent.change(pwdInput, { target: { value: "Secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /please sign in using the caregiver login page/i
    );

    // Back to Role Selection -> Caregiver -> Admin
    fireEvent.click(screen.getByRole("button", { name: /Back to Role Selection/i }));
    expect(window.location.pathname).toBe("/");
    expect(screen.queryByLabelText("Email Address")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Caregiver Login" }));
    expect(window.location.pathname).toBe("/login/caregiver");
    expect(screen.getByRole("heading", { name: "Caregiver Login" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Back to Role Selection/i }));
    fireEvent.click(screen.getByRole("button", { name: "Admin Login" }));
    expect(window.location.pathname).toBe("/login/admin");
    expect(screen.getByRole("heading", { name: "Admin Login" })).toBeInTheDocument();

    // Continue with Google displays backend config error clearly when OAuth credentials are unset
    api.get.mockRejectedValueOnce({
      response: {
        data: {
          detail: "Google OAuth 2.0 is not configured on the server. Missing environment variable(s): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.",
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/GOOGLE_CLIENT_ID/i);
  });

  it("renders authenticated dashboard with patient profile switcher and KPIs", async () => {
    localStorage.setItem("pillsync_access_token", "demo-token");
    api.get.mockImplementation((url) => {
      if (url === "/auth/me") {
        return Promise.resolve({
          data: { id: 1, full_name: "Aarav Sharma", email: "patient@pillsync.health", role: "patient" },
        });
      }
      if (url === "/profiles") {
        return Promise.resolve({
          data: [{ id: 10, full_name: "Aarav Sharma", relationship_label: "Self" }],
        });
      }
      if (url.startsWith("/notifications")) {
        return Promise.resolve({ data: [] });
      }
      if (url.startsWith("/analytics/dashboard")) {
        return Promise.resolve({
          data: {
            active_medicines_count: 4,
            pending_reminders_count: 2,
            low_stock_count: 1,
            weekly_adherence_percentage: 92.5,
            monthly_adherence_percentage: 94.0,
            consistency_streak_days: 9,
            low_stock_alerts: [
              { alert_message: "Your Blood Pressure medicine (Amlodipine 5mg) finishes in 5 days." },
            ],
            disease_distribution: [{ disease_category: "Blood Pressure", count: 1 }],
            prescription_expiry_alerts: [],
          },
        });
      }
      if (url.startsWith("/reminders")) {
        return Promise.resolve({
          data: [
            {
              id: 101,
              medicine_name: "Amlodipine",
              dosage: "5mg",
              disease_category: "Blood Pressure",
              time_slot: "morning",
              scheduled_time: "08:00",
              quantity_per_dose: 1,
              status: "pending",
            },
          ],
        });
      }
      if (url.startsWith("/calendar/events")) {
        return Promise.resolve({
          data: {
            events: [
              {
                id: "dose-1-today",
                event_type: "dose",
                date: new Date().toISOString().slice(0, 10),
                time: "08:00",
                time_slot: "morning",
                title: "Take Amlodipine (5mg)",
                medicine_id: 1,
                medicine_name: "Amlodipine",
                dosage: "5mg",
                disease_category: "Blood Pressure",
                status: "pending",
                reminder_id: 101,
                google_calendar_url: "https://calendar.google.com/calendar/render?action=TEMPLATE",
              },
            ],
          },
        });
      }
      if (url.startsWith("/adherence/summary")) {
        return Promise.resolve({
          data: {
            adherence_percentage: 94.0,
            taken_doses: 15,
            missed_doses: 1,
            consistency_streak_days: 9,
            daily_trend: [{ date: "2026-12-15", taken: 2, missed: 0, adherence_percentage: 100 }],
            by_disease_category: [{ disease_category: "Blood Pressure", adherence_percentage: 95 }],
            missed_by_time_slot: [{ time_slot: "morning", missed_count: 1 }],
          },
        });
      }
      if (url.startsWith("/adherence/history")) {
        return Promise.resolve({ data: { history: [] } });
      }
      if (url.startsWith("/refill/predictions")) {
        return Promise.resolve({
          data: {
            predictions: [
              {
                medicine_id: 1,
                medicine_name: "Amlodipine",
                dosage: "5mg",
                remaining_stock: 5,
                days_remaining: 5,
                recommended_refill_date: "2026-12-16",
                needs_refill: true,
                risk_level: "low",
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(<App />);
    expect(await screen.findByText("Medication Dashboard")).toBeInTheDocument();
    expect(await screen.findByText("94%")).toBeInTheDocument();
    expect(await screen.findByText("Amlodipine")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Medication Calendar"));
    expect(await screen.findByText("Medication & Refill Calendar")).toBeInTheDocument();
    expect(await screen.findByText("Take Amlodipine (5mg)")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Adherence & Reports"));
    expect(
      await screen.findByText("Adherence, Refill & Health Analytics Dashboard")
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Refill Prediction Analytics (Days Remaining per Medicine)")
    ).toBeInTheDocument();
  });
});
