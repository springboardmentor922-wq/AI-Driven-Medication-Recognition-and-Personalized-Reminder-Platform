import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverMock;
if (typeof window !== "undefined") {
  window.URL.createObjectURL = vi.fn(() => "blob:mock");
}
