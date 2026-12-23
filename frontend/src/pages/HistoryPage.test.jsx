import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import HistoryPage from "./HistoryPage";

vi.mock("../api", () => ({
  default: { get: vi.fn() },
}));

vi.mock("../api/patients", () => ({
  loadAccessiblePatients: vi.fn().mockResolvedValue([]),
}));

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 5, role: "patient", full_name: "Test Patient" },
  }),
}));

describe("medication history page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((path) => {
      if (path === "/medication-logs") {
        return Promise.resolve({
          data: [
            {
              id: 1,
              reminder_id: 11,
              medicine_id: 3,
              scheduled_for: "2026-11-24T08:00:00Z",
              dose_quantity: 1,
              status: "taken",
            },
            {
              id: 2,
              reminder_id: 12,
              medicine_id: 3,
              scheduled_for: "2026-11-23T08:00:00Z",
              dose_quantity: 1,
              status: "missed",
            },
          ],
        });
      }
      if (path === "/reminders") {
        return Promise.resolve({
          data: [
            {
              id: 11,
              medicine_id: 3,
              scheduled_for: "2026-11-24T08:00:00Z",
              status: "taken",
            },
            {
              id: 13,
              medicine_id: 3,
              scheduled_for: "2026-11-22T08:00:00Z",
              snoozed_until: "2026-11-22T08:15:00Z",
              dose_quantity: 1,
              status: "snoozed",
            },
          ],
        });
      }
      return Promise.resolve({
        data: [
          {
            id: 3,
            name: "API Medicine",
            dosage: "2 mg",
            stock_unit: "tablet",
          },
        ],
      });
    });
  });

  it("renders API dose history and current snoozed reminders without duplicates", async () => {
    render(<HistoryPage />);

    expect(await screen.findAllByText("API Medicine")).toHaveLength(3);
    expect(screen.getAllByText("2 mg")).toHaveLength(3);
    expect(screen.getByText("taken")).toBeInTheDocument();
    expect(screen.getByText("missed")).toBeInTheDocument();
    expect(screen.getByText("snoozed")).toBeInTheDocument();
    expect(screen.getByText(/Snoozed until/)).toBeInTheDocument();
  });
});
