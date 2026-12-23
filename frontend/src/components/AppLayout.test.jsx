import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import { useAuth } from "../auth/AuthContext";
import AppLayout from "./AppLayout";

vi.mock("../api", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("../auth/AuthContext", () => ({ useAuth: vi.fn() }));

describe("dashboard application layout", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      user: { id: 4, role: "patient", full_name: "Sam Patient" },
      logout: vi.fn(),
    });
    api.get.mockImplementation((path) => {
      if (path === "/notifications") {
        return Promise.resolve({ data: [{ id: 1 }, { id: 2 }] });
      }
      if (path === "/medicines") {
        return Promise.resolve({
          data: [{ id: 9, name: "Paracetamol", dosage: "500 mg" }],
        });
      }
      if (path === "/reminders") {
        return Promise.resolve({ data: [] });
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  function renderLayout() {
    return render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<AppLayout />}>
            <Route index element={<p>Dashboard content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it("shows a notification count only from unread notification API results", async () => {
    renderLayout();

    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/notifications", {
      params: { unread_only: true },
    });
  });

  it("searches live medicine and reminder results", async () => {
    renderLayout();
    const search = screen.getByRole("searchbox", {
      name: "Search medicines and reminders",
    });

    fireEvent.change(search, { target: { value: "para" } });

    expect(await screen.findByRole("option", { name: /Paracetamol/ }))
      .toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/medicines");
    expect(api.get).toHaveBeenCalledWith("/reminders");
  });

  it("shows navigation supported for the authenticated role", () => {
    useAuth.mockReturnValue({
      user: { id: 5, role: "caregiver", full_name: "Caregiver User" },
      logout: vi.fn(),
    });

    renderLayout();

    expect(screen.getByRole("link", { name: /My Patients/ })).toHaveAttribute("href", "/care-team");
    expect(screen.getByRole("link", { name: /Patient Medicines/ })).toHaveAttribute("href", "/medicines");
    expect(screen.queryByRole("link", { name: /OCR Scan/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Notifications/ })).not.toBeInTheDocument();
  });
});
