import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import RefillsPage from "./RefillsPage";

vi.mock("../api", () => ({
  default: { get: vi.fn() },
}));

describe("refill estimate page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders estimates from the API and explains their limits", async () => {
    api.get.mockResolvedValue({
      data: [
        {
          medicine_id: 3,
          medicine_name: "Medicine from API",
          quantity_remaining: 4,
          stock_unit: "tablet",
          estimated_daily_consumption: 2,
          estimated_days_remaining: 2,
          estimated_depletion_date: "2026-12-01",
          low_stock: true,
          disclaimer: "Estimate only; not a prescription.",
        },
      ],
    });

    render(
      <MemoryRouter>
        <RefillsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Medicine from API")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01")).toBeInTheDocument();
    expect(screen.getByText("Estimate only; not a prescription.")).toBeInTheDocument();
  });
});
