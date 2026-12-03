// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicState, Slide } from "@geek-slides/shared";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAAA" } }));

const retrySession = vi.fn();
const retryVersion = vi.fn();
const retryResponses = vi.fn();
let sessionHook: { session: unknown; loaded?: boolean; error: AppError | null; retry: () => void };
let versionHook: { version: unknown; error: AppError | null; retry: () => void };
let responsesError: AppError | null = null;
let hookValue: { state: PublicState | null; connection: "connecting" | "live" | "offline"; error: unknown; retry: () => void };
// Estado local como el hook real: apply solo avanza con revisión mayor; pushSnapshot simula un snapshot de Firestore.
let pushSnapshot: (s: PublicState) => void = () => undefined;
vi.mock("../../../src/features/sessions/usePublicState", () => ({
  usePublicState: () => {
    const [state, setState] = useState<PublicState | null>(hookValue.state);
    const advance = (next: PublicState) => setState((prev) => (prev === null || next.revision > prev.revision ? next : prev));
    pushSnapshot = advance;
    return { ...hookValue, state, apply: advance };
  },
}));
vi.mock("../../../src/features/sessions/useSessionDoc", () => ({
  useSessionDoc: () => sessionHook,
}));
vi.mock("../../../src/features/sessions/useVersion", () => ({ useVersion: () => versionHook }));
let records: unknown[] = [];
vi.mock("../../../src/features/presenter/useResponses", () => ({ useResponses: () => ({ records, error: responsesError, retry: retryResponses }) }));
vi.mock("../../../src/features/presenter/usePresenceCount", () => ({ usePresenceCount: () => 2 }));

import { ControlPage } from "../../../src/features/presenter/ControlPage";
import { AppError, messageFor } from "../../../src/lib/errors";
import { joinUrl } from "../../../src/lib/publicUrl";

const mcInteraction = {
  id: "a1",
  type: "multiple-choice" as const,
  prompt: "¿Cuál prefieres?",
  config: {
    options: [
      { id: "o1", label: "Rojo" },
      { id: "o2", label: "Azul" },
    ],
    multiple: false,
    minSelections: 1,
    maxSelections: 1,
  },
  resultMode: "bar-chart" as const,
  revealPolicy: "presenter-controlled" as const,
  allowUpdate: false,
  timeLimitSeconds: null,
};
const slides: Slide[] = [
  { id: "s1", h: 0, v: 0, title: "Intro", notes: "Nota privada", interaction: null } as Slide,
  { id: "s2", h: 1, v: 0, title: "Pregunta", interaction: mcInteraction } as Slide,
  { id: "s3", h: 2, v: 0, title: "Cierre", interaction: null } as Slide,
];
const base: PublicState = {
  sessionId: "S1",
  status: "live",
  currentSlideId: "s1",
  horizontalIndex: 0,
  verticalIndex: 0,
  fragmentIndex: -1,
  activityId: null,
  activityPhase: "none",
  revision: 4,
  resultsVisible: false,
  liveResults: false,
  slide: null,
  timer: null,
  activityEndsAtMs: null,
  activity: null,
  results: null,
  teams: null,
  scoreboard: null,
  updatedAt: "x",
};
const show = (over: Partial<PublicState> = {}) => {
  hookValue = { state: { ...base, ...over }, connection: "live", error: null, retry: () => undefined };
};
function setup() {
  render(
    <MemoryRouter initialEntries={["/control/S1"]}>
      <Routes>
        <Route path="/control/:sessionId" element={<ControlPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
const commandButtons = () =>
  screen.getAllByRole("button").concat(screen.queryAllByRole("switch")).concat(screen.queryAllByRole("checkbox"));

describe("ControlPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    callFunction.mockResolvedValue({ revision: 5 });
    rejectWith = null;
    records = [];
    responsesError = null;
    retrySession.mockReset();
    retryVersion.mockReset();
    retryResponses.mockReset();
    sessionHook = {
      session: { joinCode: "ABC234", presentationId: "p1", versionId: "v1", hostId: "u1" },
      error: null,
      retry: retrySession,
    };
    versionHook = { version: { title: "Demo", slides }, error: null, retry: retryVersion };
    show();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("muestra el código grande y un QR con la URL de unión", async () => {
    setup();
    expect(screen.getByText("ABC234")).toBeTruthy();
    const img = await screen.findByAltText(new RegExp(joinUrl("ABC234").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await waitFor(() => expect(img.getAttribute("src")).toMatch(/^data:image/));
  });

  it("muestra slide actual, siguiente y notas privadas", () => {
    setup();
    expect(screen.getByText("Intro")).toBeTruthy();
    expect(screen.getByText("Pregunta")).toBeTruthy();
    expect(screen.getByText("Nota privada")).toBeTruthy();
  });

  it("Siguiente llama controlSession con la revisión actual", async () => {
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(callFunction).toHaveBeenCalledWith("controlSession", {
      sessionId: "S1",
      expectedRevision: 4,
      command: "navigate",
      targetSlideId: "s2",
    });
  });

  it("mientras hay un comando pendiente todos los controles están deshabilitados", async () => {
    callFunction.mockReturnValue(new Promise(() => undefined));
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Finalizar" }) as HTMLButtonElement).disabled).toBe(true));
    for (const el of commandButtons()) expect((el as HTMLButtonElement).disabled).toBe(true);
    expect(callFunction).toHaveBeenCalledTimes(1);
  });

  it("tras un comando, el siguiente usa la revisión y el slide devueltos aunque no haya llegado el snapshot", async () => {
    callFunction.mockResolvedValueOnce({
      revision: 5,
      publicState: { ...base, revision: 5, currentSlideId: "s2", horizontalIndex: 1 },
    });
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement).disabled).toBe(false));
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(callFunction).toHaveBeenNthCalledWith(1, "controlSession", expect.objectContaining({ expectedRevision: 4, targetSlideId: "s2" }));
    expect(callFunction).toHaveBeenNthCalledWith(2, "controlSession", expect.objectContaining({ expectedRevision: 5, targetSlideId: "s3" }));
  });

  it("un snapshot más viejo no revierte lo aplicado desde la respuesta", async () => {
    callFunction.mockResolvedValueOnce({ revision: 5, publicState: { ...base, revision: 5, currentSlideId: "s2" } });
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("Cierre");
    act(() => pushSnapshot({ ...base, revision: 4 }));
    expect(screen.getByText("Cierre")).toBeTruthy();
  });

  it("el aviso de fallo desaparece cuando cambia la revisión", async () => {
    rejectWith = new AppError("REVISION_CONFLICT", { currentRevision: 6 });
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByRole("alert");
    act(() => pushSnapshot({ ...base, revision: 6 }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("sesión finalizada: sin código ni QR", () => {
    show({ status: "ended" });
    setup();
    expect(screen.getByText("Sesión finalizada")).toBeTruthy();
    expect(screen.queryByText("ABC234")).toBeNull();
    expect(screen.queryByAltText(/Código QR/)).toBeNull();
  });

  it("«Ver reporte» solo aparece con la sesión finalizada", () => {
    show({ status: "live" });
    const { unmount } = render(<MemoryRouter><ControlPage /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: "Ver reporte" })).toBeNull();
    unmount();
    show({ status: "ended" });
    setup();
    expect(screen.getByRole("link", { name: "Ver reporte" }).getAttribute("href")).toMatch(/^\/reports\//);
  });

  it("REVISION_CONFLICT avisa y rehabilita los botones", async () => {
    rejectWith = new AppError("REVISION_CONFLICT", { currentRevision: 6 });
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    expect((await screen.findByRole("alert")).textContent).toContain(messageFor("REVISION_CONFLICT"));
    expect((screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("Finalizar pide confirmación antes de llamar end", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const u = setup();
    await u.click(screen.getByRole("button", { name: "Finalizar" }));
    expect(callFunction).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Finalizar" }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "end" });
  });

  it("muestra conectados y respuestas", () => {
    records = ["o1", "o1", "o2"].map((o, i) => ({ id: `r${i}`, value: { optionIds: [o] }, moderation: null, updatedAtMs: 1 }));
    setup();
    expect(screen.getByText("Conectados (aprox.): 2")).toBeTruthy();
    expect(screen.getByText("Respuestas: 3")).toBeTruthy();
  });

  it("opción múltiple muestra barras privadas con los registros", () => {
    records = ["o1", "o1", "o2"].map((o, i) => ({ id: `r${i}`, value: { optionIds: [o] }, moderation: null, updatedAtMs: 1 }));
    show({
      currentSlideId: "s2",
      activityId: "a1",
      activityPhase: "open",
      activity: { id: "a1", type: "multiple-choice", prompt: "¿Cuál prefieres?", config: mcInteraction.config, resultMode: "bar-chart" } as never,
    });
    setup();
    expect(screen.getByText("Resultados (privados)")).toBeTruthy();
    expect(screen.getByText("2 · 67 %")).toBeTruthy();
  });

  it("el interruptor de resultados en vivo envía el valor contrario", async () => {
    const u = setup();
    await u.click(screen.getByLabelText("Resultados en vivo en el proyector"));
    expect(callFunction).toHaveBeenCalledWith("controlSession", {
      sessionId: "S1",
      expectedRevision: 4,
      command: "setLiveResults",
      enabled: true,
    });
  });

  describe("texto libre", () => {
    const ftInteraction = {
      id: "a2",
      type: "free-text" as const,
      prompt: "¿Ideas?",
      config: { maxLength: 2000 },
      resultMode: "text-list" as const,
      revealPolicy: "presenter-controlled" as const,
      allowUpdate: false,
      timeLimitSeconds: null,
    };
    const showFt = () => {
      versionHook = { version: { title: "Demo", slides: [...slides, { id: "s4", h: 3, v: 0, title: "Ideas", interaction: ftInteraction } as unknown as Slide] }, error: null, retry: retryVersion };
      show({ currentSlideId: "s4", activityId: "a2", activityPhase: "open", activity: { id: "a2", type: "free-text", prompt: "¿Ideas?", config: ftInteraction.config, resultMode: "text-list" } as never });
    };
    it("muestra el panel de moderación y el interruptor según session.autoApproveText", () => {
      showFt();
      records = [{ id: "r1", value: { text: "hola" }, moderation: "pending", updatedAtMs: 1 }];
      sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), autoApproveText: true } };
      setup();
      expect(screen.getByRole("heading", { name: "Pendientes (1)" })).toBeTruthy();
      expect((screen.getByLabelText("Aprobar textos automáticamente") as HTMLInputElement).checked).toBe(true);
    });
    it("el interruptor envía setAutoApprove con la revisión actual", async () => {
      showFt();
      const u = setup();
      await u.click(screen.getByLabelText("Aprobar textos automáticamente"));
      expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setAutoApprove", enabled: true });
    });
    it("el interruptor se deshabilita con un comando pendiente y con la sesión finalizada", async () => {
      showFt();
      callFunction.mockReturnValue(new Promise(() => undefined));
      const u = setup();
      await u.click(screen.getByRole("button", { name: "Cerrar actividad" }));
      await waitFor(() => expect((screen.getByLabelText("Aprobar textos automáticamente") as HTMLInputElement).disabled).toBe(true));
      cleanup();
      showFt();
      show({ ...(hookValue.state as PublicState), status: "ended" });
      setup();
      expect((screen.getByLabelText("Aprobar textos automáticamente") as HTMLInputElement).disabled).toBe(true);
    });
    it("moderar aplica el publicState devuelto", async () => {
      showFt();
      records = [{ id: "r1", value: { text: "hola" }, moderation: "pending", updatedAtMs: 1 }];
      callFunction.mockResolvedValueOnce({ responseId: "r1", moderation: "approved", revision: 9, publicState: { ...base, revision: 9, currentSlideId: "s1", activityId: null } });
      const u = setup();
      await u.click(screen.getByRole("button", { name: "Aprobar" }));
      await waitFor(() => expect(screen.getByText("Intro")).toBeTruthy());
    });
    it("en otros tipos no hay interruptor de aprobación", () => {
      setup();
      expect(screen.queryByLabelText("Aprobar textos automáticamente")).toBeNull();
    });
  });

  it("en lobby solo Iniciar y Finalizar están habilitados", () => {
    show({ status: "lobby", currentSlideId: null });
    setup();
    const enabled = screen
      .getAllByRole("button")
      .filter((b) => !(b as HTMLButtonElement).disabled)
      .map((b) => b.textContent);
    expect(enabled.sort()).toEqual(["Finalizar", "Iniciar"]);
  });

  it("SESSION_ENDED muestra «La sesión ya no existe»", () => {
    hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry: vi.fn() };
    setup();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
    expect(screen.queryByText("Conectando…")).toBeNull();
  });

  it("sesión cargada pero inexistente muestra «La sesión ya no existe»", () => {
    sessionHook = { session: null, loaded: true, error: null, retry: vi.fn() };
    setup();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
    expect(screen.queryByText("Conectando…")).toBeNull();
  });

  it.each([
    ["sesión", "No pudimos cargar la sesión.", retrySession, () => (sessionHook = { session: null, error: new AppError("UNAVAILABLE"), retry: retrySession })],
    ["presentación", "No pudimos cargar la presentación.", retryVersion, () => (versionHook = { version: null, error: new AppError("FORBIDDEN"), retry: retryVersion })],
    ["respuestas", "No pudimos cargar las respuestas.", retryResponses, () => (responsesError = new AppError("UNAVAILABLE"))],
  ])("error al cargar %s: aviso y Reintentar", async (_n, text, retryFn, arrange) => {
    arrange();
    const u = setup();
    expect((await screen.findByRole("alert")).textContent).toContain(text);
    await u.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retryFn).toHaveBeenCalledTimes(1);
  });
});
