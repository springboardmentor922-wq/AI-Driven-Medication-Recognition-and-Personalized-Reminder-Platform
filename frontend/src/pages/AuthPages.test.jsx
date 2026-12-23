import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

const { loginMock, registerMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  registerMock: vi.fn(),
}));

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    login: loginMock,
    register: registerMock,
    token: null,
  }),
}));

describe("authentication pages", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    loginMock.mockResolvedValue(undefined);
    registerMock.mockResolvedValue(undefined);
  });

  it("submits login credentials and retains the password visibility control", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<p>Dashboard route</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(
      screen.getByPlaceholderText("Enter your email address"),
      "patient@example.test",
    );
    const password = screen.getByPlaceholderText("Enter your password");
    await user.type(password, "safe-test-password");
    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(password).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(loginMock).toHaveBeenCalledWith(
      "patient@example.test",
      "safe-test-password",
    );
    expect(await screen.findByText("Dashboard route")).toBeInTheDocument();
  });

  it("registers as the selected supported role and navigates to the dashboard", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/register"]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<p>Dashboard route</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(screen.getByPlaceholderText("Enter your full name"), "Taylor Patient");
    await user.type(
      screen.getByPlaceholderText("Enter your email address"),
      "taylor@example.test",
    );
    await user.type(screen.getByPlaceholderText("Create a password"), "safe-test-password");
    await user.selectOptions(screen.getByRole("combobox"), "caregiver");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(registerMock).toHaveBeenCalledWith({
      full_name: "Taylor Patient",
      email: "taylor@example.test",
      password: "safe-test-password",
      role: "caregiver",
    });
    expect(await screen.findByText("Dashboard route")).toBeInTheDocument();
  });
});
