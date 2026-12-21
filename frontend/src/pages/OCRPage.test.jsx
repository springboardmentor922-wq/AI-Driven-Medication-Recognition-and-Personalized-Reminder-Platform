import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../api";
import OCRPage from "./OCRPage";

vi.mock("../api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("../api/patients", () => ({
  loadAccessiblePatients: vi.fn().mockResolvedValue([
    { id: 11, full_name: "Patient Example" },
  ]),
}));

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 11, full_name: "Patient Example", role: "patient" },
  }),
}));

describe("OCR medicine review", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("only saves the OCR draft after the user reviews and confirms it", async () => {
    const user = userEvent.setup();
    api.post
      .mockResolvedValueOnce({
        data: {
          extracted_text: "ExampleMed\n20 mg",
          suggested_name: "ExampleMed",
          suggested_dosage: "20 mg",
          details_confirmed_by_user: false,
          instructions: "OCR output is unverified.",
        },
      })
      .mockResolvedValueOnce({ data: { id: 7 } });

    render(
      <MemoryRouter>
        <OCRPage />
      </MemoryRouter>,
    );
    const file = new File(["image bytes"], "label.png", { type: "image/png" });
    const fileInput = screen.getByLabelText("Medicine image");
    fireEvent.change(fileInput, { target: { files: [file] } });
    expect(fileInput.files[0]).toBe(file);
    fireEvent.submit(fileInput.closest("form"));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("OCR output is unverified.")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledTimes(1);
    await user.type(screen.getByLabelText("Quantity"), "30");
    await user.type(screen.getByLabelText("Frequency / schedule notes"), "Twice daily");
    await user.clear(screen.getByLabelText("Prescription details"));
    await user.type(screen.getByLabelText("Prescription details"), "Take with food");
    await user.click(
      screen.getByLabelText(
        "I reviewed and corrected these details against the medicine packaging.",
      ),
    );
    await user.click(screen.getByRole("button", { name: "Save reviewed details" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(api.post.mock.calls[1][0]).toBe("/medicines");
    expect(api.post.mock.calls[1][1]).toMatchObject({
      name: "ExampleMed",
      dosage: "20 mg",
      quantity: 30,
      source: "ocr",
      details_confirmed_by_user: true,
      description: "Frequency / schedule notes: Twice daily\n\nTake with food",
    });
  });
});
