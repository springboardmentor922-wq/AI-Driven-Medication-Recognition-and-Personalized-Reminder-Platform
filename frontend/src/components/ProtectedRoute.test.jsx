import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "../auth/AuthContext";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("../auth/AuthContext", () => ({ useAuth: vi.fn() }));

function Dashboard() {
  const location = useLocation();
  return (
    <main>
      <h1>Permitted dashboard</h1>
      {location.state?.accessDenied && <p role="alert">Access denied: {location.state.attemptedPath}</p>}
    </main>
  );
}

function renderProtectedPath(role, path) {
  useAuth.mockReturnValue({
    token: "verified-token",
    loading: false,
    user: { role },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={["patient"]} />}>
          <Route path="/admin/users" element={<h1>Admin users</h1>} />
          <Route path="/medicines" element={<h1>My medicines</h1>} />
        </Route>
        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("role-protected routes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects unauthorized roles to their dashboard with an access-denied message", () => {
    renderProtectedPath("caregiver", "/admin/users");

    expect(screen.getByRole("heading", { name: "Permitted dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("/admin/users");
    expect(screen.queryByRole("heading", { name: "Admin users" })).not.toBeInTheDocument();
  });

  it("allows an authenticated user whose role is permitted", () => {
    renderProtectedPath("patient", "/medicines");

    expect(screen.getByRole("heading", { name: "My medicines" })).toBeInTheDocument();
  });
});
