// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
vi.mock("../../../src/features/auth/signIn", () => ({ ensureAnonymous: async () => ({ uid: "u1" }) }));

import { JoinPage } from "../../../src/features/participant/JoinPage";
import { AppError } from "../../../src/lib/errors";

function setup(url = "/join") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/join" element={<JoinPage />} />
        <Route path="/s/:sessionId" element={<p>Sesión S1</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe("JoinPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    rejectWith = null;
  });
  afterEach(cleanup);

  it("prellena el código desde ?code= en mayúsculas y muestra el aviso", () => {
    setup("/join?code=abc123");
    expect((screen.getByLabelText("Código de sesión") as HTMLInputElement).value).toBe("ABC123");
    expect(screen.getByText("Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión. Si das un alias, puede aparecer en la tabla de puntos.")).toBeTruthy();
  });

  it("al unirse navega a /s/{sessionId}", async () => {
    callFunction.mockResolvedValue({ sessionId: "S1", role: "participant" });
    const u = setup();
    await u.type(screen.getByLabelText("Código de sesión"), "abc 123");
    await u.type(screen.getByLabelText("Alias (opcional)"), "Ana");
    await u.click(screen.getByRole("button", { name: "Unirme" }));
    expect(await screen.findByText("Sesión S1")).toBeTruthy();
    expect(callFunction).toHaveBeenCalledWith("joinSession", { code: "ABC 123", alias: "Ana" });
  });

  it("INVALID_CODE muestra el mensaje y conserva lo escrito", async () => {
    rejectWith = new AppError("INVALID_CODE");
    const u = setup();
    await u.type(screen.getByLabelText("Código de sesión"), "zzz999");
    await u.type(screen.getByLabelText("Alias (opcional)"), "Ana");
    await u.click(screen.getByRole("button", { name: "Unirme" }));
    expect(await screen.findByText(/Ese código no es válido o ya caducó/)).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText("Código de sesión") as HTMLInputElement).value).toBe("ZZZ999"));
    expect((screen.getByLabelText("Alias (opcional)") as HTMLInputElement).value).toBe("Ana");
  });
});
