import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import DashboardPage from "./DashboardPage";

vi.mock("../api", () => ({
  default: { get: vi.fn() },
}));

vi.mock("../api/patients", () => ({
  loadAccessiblePatients: vi.fn().mockResolvedValue([
    { id: 8, full_name: "Samuel String" },
  ]),
}));

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 8, role: "patient", full_name: "Samuel String" },
  }),
}));

describe("patient dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const now = new Date();
    const today = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      8,
    ).toISOString();
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      8,
    ).toISOString();

    api.get.mockImplementation((path) => {
      if (path === "/dashboard") {
        return Promise.resolve({
          data: {
            total_medicines: 3,
            reminders_today: 2,
            taken_today: 1,
            missed_today: 0,
            adherence_percentage: 100,
            upcoming_reminders: [
              {
                id: 21,
                patient_id: 8,
                medicine_id: 4,
                scheduled_for: today,
                dose_quantity: 1,
                status: "pending",
              },
            ],
            low_stock_count: 1,
            refill_predictions: [
              {
                medicine_id: 5,
                medicine_name: "Amoxicillin",
                quantity_remaining: 5,
                stock_unit: "tablet",
                estimated_days_remaining: 3,
                low_stock: true,
              },
            ],
          },
        });
      }
      if (path === "/medicines") {
        return Promise.resolve({
          data: [
            {
              id: 4,
              patient_id: 8,
              name: "Paracetamol",
              dosage: "500 mg",
            },
            {
              id: 5,
              patient_id: 8,
              name: "Amoxicillin",
              dosage: "250 mg",
            },
          ],
        });
      }
      if (path === "/schedules") {
        return Promise.resolve({
          data: [
            {
              id: 9,
              medicine_id: 4,
              is_active: true,
              days_of_week: [0, 1, 2, 3, 4, 5, 6],
            },
          ],
        });
      }
      if (path === "/medication-logs") {
        return Promise.resolve({
          data: [
            {
              id: 1,
              scheduled_for: today,
              status: "taken",
            },
            {
              id: 2,
              scheduled_for: yesterday,
              status: "missed",
            },
          ],
        });
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  it("renders dashboard metrics, reminders, weekly logs, and low-stock data from APIs", async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Samuel!/ })).toBeInTheDocument();
    expect(screen.getByText("Total Medicines")).toBeInTheDocument();
    expect(screen.getByText("Paracetamol")).toBeInTheDocument();
    expect(screen.getByText(/500 mg/)).toBeInTheDocument();
    expect(screen.getByText(/Once daily/)).toBeInTheDocument();
    expect(screen.getByText("Medication Progress")).toBeInTheDocument();
    expect(screen.getByText("Weekly Adherence")).toBeInTheDocument();
    expect(screen.getByText("Amoxicillin")).toBeInTheDocument();
    expect(screen.getByText("5 tablet left")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Upload & Scan/ })).toHaveAttribute(
      "href",
      "/medicines/recognize",
    );
    expect(api.get).toHaveBeenCalledWith("/medication-logs");
    expect(api.get).toHaveBeenCalledWith("/schedules");
  });
});
