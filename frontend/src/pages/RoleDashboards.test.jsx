import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import AdminDashboard from "./AdminDashboard";
import CaregiverDashboard from "./CaregiverDashboard";

vi.mock("../api", () => ({ default: { get: vi.fn() } }));
vi.mock("../api/patients", () => ({ loadAccessiblePatients: vi.fn() }));
vi.mock("../auth/AuthContext", () => ({ useAuth: vi.fn() }));

describe("role dashboards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads each selected caregiver patient using patient-scoped API requests", async () => {
    useAuth.mockReturnValue({
      user: { id: 8, role: "caregiver", full_name: "Caregiver" },
    });
    loadAccessiblePatients.mockResolvedValue([
      { id: 21, full_name: "Patient One" },
      { id: 22, full_name: "Patient Two" },
    ]);
    api.get.mockImplementation((path) => {
      if (path === "/dashboard") {
        return Promise.resolve({
          data: {
            total_medicines: 1,
            reminders_today: 2,
            missed_today: 1,
            upcoming_reminders: [],
          },
        });
      }
      if (path === "/medicines") return Promise.resolve({ data: [] });
      if (path === "/reminders") return Promise.resolve({ data: [] });
      if (path === "/analytics/adherence") {
        return Promise.resolve({ data: { adherence_percentage: 75 } });
      }
      if (path === "/refills") return Promise.resolve({ data: [] });
      throw new Error(`Unexpected API request: ${path}`);
    });

    render(
      <MemoryRouter>
        <CaregiverDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Patient One" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Select assigned patient"), {
      target: { value: "22" },
    });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith("/dashboard", {
        params: { patient_id: 22 },
      });
    });
    expect(await screen.findByRole("heading", { name: "Patient Two" })).toBeInTheDocument();
  });

  it("builds the admin overview from the admin directory and system dashboard APIs", async () => {
    api.get.mockImplementation((path) => {
      if (path === "/admin/users") {
        return Promise.resolve({
          data: [
            { id: 1, full_name: "Patient One", role: "patient" },
            { id: 2, full_name: "Caregiver One", role: "caregiver" },
            { id: 3, full_name: "Administrator", role: "admin" },
          ],
        });
      }
      if (path === "/admin/summary") {
        return Promise.resolve({
          data: {
            total_users: 3,
            patients: 1,
            caregivers: 1,
            administrators: 1,
            active_users: 3,
          },
        });
      }
      if (path === "/admin/assignments") {
        return Promise.resolve({
          data: [{ id: 7, caregiver_id: 2, patient_id: 1, status: "pending" }],
        });
      }
      if (path === "/dashboard") {
        return Promise.resolve({
          data: {
            total_medicines: 4,
            reminders_today: 6,
            taken_today: 3,
            missed_today: 1,
            low_stock_count: 2,
          },
        });
      }
      throw new Error(`Unexpected API request: ${path}`);
    });

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Admin dashboard" })).toBeInTheDocument();
    expect(screen.getByText(/requests access to Patient One/)).toBeInTheDocument();
    expect(screen.getByText("Medicines on file").parentElement).toHaveTextContent("4");
    expect(api.get).toHaveBeenCalledWith("/dashboard");
  });
});
