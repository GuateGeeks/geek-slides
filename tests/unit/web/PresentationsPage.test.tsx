// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { readFileSync } from "node:fs";

const callFunction = vi.fn();
// Los rechazos pasan por una función simple: un vi.fn que rechaza hace fallar la prueba en vitest 5.
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
vi.mock("../../../src/features/auth/useAuthUser", () => ({
  useAuthUser: () => ({ user: { uid: "u1", isAnonymous: false }, loading: false }),
}));
vi.mock("../../../src/features/presentations/usePresentations", () => ({
  usePresentations: () => ({
    loading: false,
    error: null,
    items: [{ id: "p1", title: "IA en la educación", slug: "ia", latestVersionId: "v1", label: "Versión 1" }],
  }),
}));

import { PresentationsPage } from "../../../src/features/presentations/PresentationsPage";
import { AppError } from "../../../src/lib/errors";

function setup() {
  render(
    <MemoryRouter initialEntries={["/presentations"]}>
      <Routes>
        <Route path="/presentations" element={<PresentationsPage />} />
        <Route path="/control/:sessionId" element={<p>Panel S1</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
const upload = (u: ReturnType<typeof userEvent.setup>, content: string, name = "p.json") =>
  u.upload(screen.getByLabelText("Importar presentación (JSON)"), new File([content], name, { type: "application/json" }));

describe("PresentationsPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    rejectWith = null;
  });
  afterEach(cleanup);

  it("JSON inválido: muestra error y no llama al servidor", async () => {
    const u = setup();
    await upload(u, "{no es json");
    expect(await screen.findByText("El archivo no es JSON válido")).toBeTruthy();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("schemaVersion 2: lista los issues", async () => {
    const u = setup();
    await upload(u, JSON.stringify({ schemaVersion: 2 }));
    const alert = await screen.findByRole("alert");
    expect(alert.querySelectorAll("li").length).toBeGreaterThan(0);
    expect(alert.textContent).toContain("schemaVersion");
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("archivo de más de 1 MB", async () => {
    const u = setup();
    await upload(u, "x".repeat(1_000_001));
    expect(await screen.findByText("El archivo supera 1 MB")).toBeTruthy();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("ejemplo válido: llama importPresentation con {presentation}", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const raw = readFileSync("examples/presentacion-demo.json", "utf8");
    const u = setup();
    await upload(u, raw);
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(1));
    expect(callFunction).toHaveBeenCalledWith("importPresentation", { presentation: JSON.parse(raw) });
    expect(await screen.findByText("Presentación importada")).toBeTruthy();
  });

  it("errores del servidor: lista details.issues", async () => {
    rejectWith = new AppError("INVALID_ARGUMENT", { issues: ["slides[0]: mal"] });
    const u = setup();
    await upload(u, readFileSync("examples/presentacion-demo.json", "utf8"));
    expect(await screen.findByText("slides[0]: mal")).toBeTruthy();
  });

  it("Crear sesión llama createSession con latestVersionId y navega a /control", async () => {
    callFunction.mockResolvedValue({ sessionId: "S1", joinCode: "ABC234", expiresAt: 1 });
    const u = setup();
    expect(screen.getByText("IA en la educación")).toBeTruthy();
    expect(screen.getByText("Versión 1")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: /Crear sesión/ }));
    expect(callFunction).toHaveBeenCalledWith("createSession", { presentationId: "p1", versionId: "v1" });
    expect(await screen.findByText("Panel S1")).toBeTruthy();
  });
});
