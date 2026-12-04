// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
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
// Los módulos nuevos importan `rtdb` (que inicializa Firebase al importarse): se simulan, igual que la presencia.
vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));
let quickCounts = { pregunta: 0, perdido: 2, listo: 1 };
const quickCountsHook = vi.fn();
vi.mock("../../../src/features/presenter/useQuickStatusCounts", () => ({
  useQuickStatusCounts: (...a: unknown[]) => {
    quickCountsHook(...a);
    return quickCounts;
  },
}));
const clearQuickStatus = vi.fn();
const clearLiveNodes = vi.fn();
vi.mock("../../../src/features/presenter/liveCleanup", () => ({
  clearQuickStatus: (...a: unknown[]) => clearQuickStatus(...a),
  clearLiveNodes: (...a: unknown[]) => clearLiveNodes(...a),
}));
// El medidor (y su pico) existe solo en el proyector: si el panel lo montara, este espía lo vería.
const cheerMeterHook = vi.fn();
vi.mock("../../../src/features/projector/useCheerMeter", () => ({
  useCheerMeter: (...a: unknown[]) => {
    cheerMeterHook(...a);
    return null;
  },
}));
let members: unknown[] = [];
let quizResponses: unknown[] = [];
const membersHook = vi.fn();
vi.mock("../../../src/features/presenter/useMembers", () => ({
  useMembers: (...a: unknown[]) => {
    membersHook(...a);
    return { members, error: null, loaded: true, retry: () => undefined };
  },
}));
vi.mock("../../../src/features/presenter/useQuizResponses", () => ({
  useQuizResponses: () => ({ responses: quizResponses, error: null, loaded: true, retry: () => undefined }),
}));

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
  reactionsEnabled: true,
  cheer: null,
  effect: null,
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
    members = [];
    quizResponses = [];
    membersHook.mockReset();
    responsesError = null;
    retrySession.mockReset();
    retryVersion.mockReset();
    retryResponses.mockReset();
    quickCounts = { pregunta: 0, perdido: 2, listo: 1 };
    quickCountsHook.mockReset();
    clearQuickStatus.mockReset();
    clearQuickStatus.mockResolvedValue(undefined);
    clearLiveNodes.mockReset();
    cheerMeterHook.mockReset();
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
      // En texto libre la moderación ya muestra todo: sin resultados privados aparte.
      expect(screen.queryByText("Resultados (privados)")).toBeNull();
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

  it("en lobby solo Iniciar, Finalizar y el cronómetro están habilitados", () => {
    show({ status: "lobby", currentSlideId: null });
    setup();
    const enabled = screen
      .getAllByRole("button")
      .filter((b) => !(b as HTMLButtonElement).disabled)
      .map((b) => b.textContent);
    expect(enabled.sort()).toEqual(["1 min", "10 min", "2 min", "5 min", "Finalizar", "Iniciar"]);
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
  describe("panel de la Entrega 3", () => {
    const teams = [
      { id: "t1", name: "Jaguares", mission: "m1" },
      { id: "t2", name: "Quetzales", mission: "m2" },
    ];
    const withSlides = (extra: Slide[], settings?: object) => {
      versionHook = { version: { title: "Demo", slides: [...slides, ...extra], settings }, error: null, retry: retryVersion };
    };

    it("navegar desde la lista envía navigate con el slide elegido", async () => {
      const u = setup();
      const nav = screen.getByRole("navigation", { name: "Slides" });
      expect(within(nav).getByRole("button", { name: /^1\. Intro/ }).getAttribute("aria-current")).toBe("true");
      await u.click(within(nav).getByRole("button", { name: /^3\. Cierre/ }));
      expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "navigate", targetSlideId: "s3" });
    });

    it("la lista está deshabilitada fuera de la sesión en vivo", () => {
      show({ status: "lobby", currentSlideId: null });
      setup();
      const nav = screen.getByRole("navigation", { name: "Slides" });
      for (const b of within(nav).getAllByRole("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
    });

    it("inicia el cronómetro sugerido y los preajustes; detener", async () => {
      withSlides([{ id: "s4", h: 3, v: 0, title: "Reto", interaction: null, timerSeconds: 300 } as unknown as Slide]);
      show({ currentSlideId: "s4" });
      const u = setup();
      await u.click(screen.getByRole("button", { name: "Iniciar cronómetro de 5:00" }));
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "startTimer", seconds: 300 });
      await waitFor(() => expect((screen.getByRole("button", { name: "2 min" }) as HTMLButtonElement).disabled).toBe(false));
      await u.click(screen.getByRole("button", { name: "2 min" }));
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "startTimer", seconds: 120 });
      cleanup();
      show({ currentSlideId: "s4", timer: { endsAtMs: Date.now() + 60_000, totalSec: 120 } });
      const u2 = setup();
      expect(screen.getAllByRole("timer").length).toBeGreaterThan(0);
      await u2.click(screen.getByRole("button", { name: "Detener" }));
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "stopTimer" });
    });

    it("formar equipos llama a formTeams, aplica el estado y luego muestra tamaños", async () => {
      withSlides([], { teams });
      callFunction.mockResolvedValueOnce({ revision: 5, publicState: { ...base, revision: 5, currentSlideId: "s2", teams }, teamSizes: { t1: 1, t2: 1 } });
      const u = setup();
      await u.click(screen.getByRole("button", { name: "Formar equipos" }));
      expect(callFunction).toHaveBeenCalledWith("formTeams", { sessionId: "S1", expectedRevision: 4 });
      await screen.findByRole("button", { name: "Volver a repartir" });
      expect(screen.getByText("Equipo 1 · Jaguares:").closest("li")!.textContent).toBe("Equipo 1 · Jaguares: 1");
      // El estado devuelto se aplicó: el siguiente comando usa su revisión.
      await u.click(screen.getByRole("button", { name: "Siguiente" }));
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", expect.objectContaining({ expectedRevision: 5, targetSlideId: "s3" }));
    });

    it("sin equipos en la presentación no hay tarjeta de equipos", () => {
      setup();
      expect(screen.queryByRole("button", { name: "Formar equipos" })).toBeNull();
    });

    it("reloj de ritmo con atraso", () => {
      withSlides([{ id: "s4", h: 3, v: 0, title: "Reto", interaction: null, plannedMinute: 35 } as unknown as Slide]);
      sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), startedAtMs: Date.now() - 37 * 60_000 - 5_000 } };
      show({ currentSlideId: "s4" });
      setup();
      expect(screen.getByText("Vas en 37 min · plan 35 (+2 min)")).toBeTruthy();
      expect(screen.getByText("Vas atrasado")).toBeTruthy();
    });

    it("reloj de ritmo: adelantado, en tiempo, sin plan, antes de iniciar y sesión antigua", () => {
      withSlides([{ id: "s4", h: 3, v: 0, title: "Reto", interaction: null, plannedMinute: 40 } as unknown as Slide]);
      const started = (min: number) => (sessionHook = { ...sessionHook, session: { joinCode: "ABC234", presentationId: "p1", versionId: "v1", hostId: "u1", startedAtMs: Date.now() - min * 60_000 - 5_000 } });
      started(37);
      show({ currentSlideId: "s4" });
      setup();
      expect(screen.getByText("Vas en 37 min · plan 40 (\u2212" + "3 min)")).toBeTruthy();
      expect(screen.getByText("Vas adelantado")).toBeTruthy();
      cleanup();
      started(39);
      setup();
      expect(screen.getByText("Vas en 39 min · plan 40")).toBeTruthy();
      expect(screen.queryByText(/Vas (atrasado|adelantado)/)).toBeNull();
      cleanup();
      show({ currentSlideId: "s1" });
      setup();
      expect(screen.getByText("Vas en 39 min")).toBeTruthy();
      cleanup();
      show({ status: "lobby", currentSlideId: null });
      setup();
      expect(screen.getByText("Aún no empieza")).toBeTruthy();
      cleanup();
      sessionHook = { ...sessionHook, session: { joinCode: "ABC234", presentationId: "p1", versionId: "v1", hostId: "u1" } };
      show();
      setup();
      expect(screen.queryByText(/^Vas en/)).toBeNull();
      expect(screen.queryByText("Aún no empieza")).toBeNull();
    });

    it("flechas navegan; no si el foco está en un input", async () => {
      const u = setup();
      await u.keyboard("{ArrowRight}");
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", expect.objectContaining({ command: "navigate", targetSlideId: "s2" }));
      cleanup();
      callFunction.mockClear();
      show({ currentSlideId: "s2" });
      const u2 = setup();
      await u2.keyboard("{ArrowLeft}");
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", expect.objectContaining({ command: "navigate", targetSlideId: "s1" }));
      callFunction.mockClear();
      await waitFor(() => expect((screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement).disabled).toBe(false));
      // Con modificadores no.
      await u2.keyboard("{Alt>}{ArrowRight}{/Alt}");
      await u2.keyboard("{Control>}{ArrowRight}{/Control}");
      await u2.keyboard("{Shift>}{ArrowRight}{/Shift}");
      await u2.keyboard("{Meta>}{ArrowRight}{/Meta}");
      // Con el foco en un campo de texto no (una casilla sí navega: ver la prueba siguiente).
      const field = document.createElement("input");
      field.type = "text";
      document.body.appendChild(field);
      field.focus();
      await u2.keyboard("{ArrowRight}");
      field.remove();
      const area = document.createElement("textarea");
      document.body.appendChild(area);
      area.focus();
      await u2.keyboard("{ArrowRight}");
      area.remove();
      const editable = document.createElement("div");
      editable.setAttribute("contenteditable", "true");
      editable.tabIndex = 0;
      document.body.appendChild(editable);
      editable.focus();
      await u2.keyboard("{ArrowRight}");
      editable.remove();
      expect(callFunction).not.toHaveBeenCalled();
      expect(screen.getByText("Atajos: ← →")).toBeTruthy();
    });

    it("flechas: una casilla con el foco (tras pulsarla) no bloquea la navegación; un campo de rango sí", async () => {
      show({ currentSlideId: "s2", horizontalIndex: 1 });
      const u = setup();
      // Lo que pasa en vivo: el presentador desmarca «Reacciones en el proyector» y luego pulsa →.
      await u.click(screen.getByRole("checkbox", { name: "Reacciones en el proyector" }));
      await waitFor(() => expect((screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement).disabled).toBe(false));
      callFunction.mockClear();
      (screen.getByRole("checkbox", { name: "Resultados en vivo en el proyector" }) as HTMLInputElement).focus();
      await u.keyboard("{ArrowRight}");
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", expect.objectContaining({ command: "navigate", targetSlideId: "s3" }));
      await waitFor(() => expect((screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement).disabled).toBe(false));
      callFunction.mockClear();
      // Un control de rango usa las flechas para su valor: ahí no se navega.
      const range = document.createElement("input");
      range.type = "range";
      document.body.appendChild(range);
      range.focus();
      await u.keyboard("{ArrowLeft}");
      range.remove();
      expect(callFunction).not.toHaveBeenCalled();
      // Un botón de opción también usa las flechas: se mueve por su grupo.
      const radio = document.createElement("input");
      radio.type = "radio";
      document.body.appendChild(radio);
      radio.focus();
      await u.keyboard("{ArrowRight}");
      radio.remove();
      expect(callFunction).not.toHaveBeenCalled();
    });

    it("flechas: nada en sala de espera ni con un comando en curso", async () => {
      show({ status: "lobby", currentSlideId: null });
      const u = setup();
      await u.keyboard("{ArrowRight}");
      expect(callFunction).not.toHaveBeenCalled();
      cleanup();
      show();
      callFunction.mockReturnValue(new Promise(() => undefined));
      const u2 = setup();
      await u2.keyboard("{ArrowRight}");
      await u2.keyboard("{ArrowRight}");
      expect(callFunction).toHaveBeenCalledTimes(1);
    });

    it("modera nube de palabras y entregas", async () => {
      const wc = { id: "w1", type: "word-cloud", prompt: "Una palabra", config: { maxWords: 3, maxWordLength: 20 }, resultMode: "word-cloud", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      const tl = { id: "l1", type: "team-link", prompt: "Su póster", config: { noteMaxLength: 80 }, resultMode: "gallery", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      withSlides(
        [
          { id: "s4", h: 3, v: 0, title: "Nube", interaction: wc } as unknown as Slide,
          { id: "s5", h: 4, v: 0, title: "Entrega", interaction: tl } as unknown as Slide,
        ],
        { teams },
      );
      records = [
        { id: "r1", value: { words: ["agente", "futuro"] }, moderation: "pending", updatedAtMs: 2, teamId: null },
        { id: "r2", value: { words: ["agente"] }, moderation: "approved", updatedAtMs: 1, teamId: null },
      ];
      show({ currentSlideId: "s4", activityId: "w1", activityPhase: "open", activity: { id: "w1", type: "word-cloud", prompt: "Una palabra", config: wc.config, resultMode: "word-cloud" } as never });
      const u = setup();
      expect(screen.getByRole("heading", { name: "Pendientes (1)" })).toBeTruthy();
      expect(screen.getByText("agente, futuro")).toBeTruthy();
      expect(screen.getByLabelText("Aprobar textos automáticamente")).toBeTruthy();
      // Resultados privados además de la moderación (solo cuentan las aprobadas).
      const priv = screen.getByRole("region", { name: "Resultados (privados)" });
      expect(priv.textContent).toContain("agente");
      expect(priv.textContent).not.toContain("futuro");
      await u.click(within(screen.getByText("agente, futuro").closest("li")!).getByRole("button", { name: "Aprobar" }));
      expect(callFunction).toHaveBeenCalledWith("moderateResponse", { sessionId: "S1", responseId: "r1", decision: "approve" });
      cleanup();

      records = [
        { id: "e1", value: { url: "https://canva.com/p", note: "Afiche" }, moderation: "pending", updatedAtMs: 3, teamId: "t2" },
        { id: "e2", value: { url: "javascript:alert(1)", note: "" }, moderation: "pending", updatedAtMs: 2, teamId: "t1" },
      ];
      show({ currentSlideId: "s5", activityId: "l1", activityPhase: "open", activity: { id: "l1", type: "team-link", prompt: "Su póster", config: tl.config, resultMode: "gallery" } as never });
      setup();
      expect(screen.getByRole("heading", { name: "Pendientes (2)" })).toBeTruthy();
      const good = screen.getByText("https://canva.com/p — Afiche").closest("li")!;
      expect(good.textContent).toContain("Equipo 2 · Quetzales");
      const link = within(good).getByRole("link", { name: "Abrir" });
      expect(link.getAttribute("href")).toBe("https://canva.com/p");
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      const bad = screen.getByText("javascript:alert(1)").closest("li")!;
      expect(bad.textContent).toContain("Equipo 1 · Jaguares");
      expect(within(bad).queryByRole("link")).toBeNull();
      expect(screen.getByLabelText("Aprobar textos automáticamente")).toBeTruthy();
      expect(screen.getByRole("region", { name: "Resultados (privados)" })).toBeTruthy();
    });

    it("escala con compareWith: los resultados privados llevan el baseline de la instantánea publicada", () => {
      const sc = { id: "sc2", type: "scale", prompt: "¿Confianza ahora?", config: { min: 1, max: 5, step: 1, minLabel: "poca", maxLabel: "mucha", compareWith: "sc1" }, resultMode: "distribution", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      withSlides([{ id: "s4", h: 3, v: 0, title: "Después", interaction: sc } as unknown as Slide]);
      records = [{ id: "r1", value: { value: 5 }, moderation: null, updatedAtMs: 1, teamId: null }];
      const baseline = { respondents: 2, distribution: { "1": 0, "2": 1, "3": 1, "4": 0, "5": 0 }, mean: 2.5 };
      show({
        currentSlideId: "s4", activityId: "sc2", activityPhase: "open", resultsVisible: true,
        activity: { id: "sc2", type: "scale", prompt: sc.prompt, config: sc.config, resultMode: "distribution" } as never,
        results: { type: "scale", respondents: 1, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 1 }, mean: 5, baseline } as never,
      });
      setup();
      const priv = screen.getByRole("region", { name: "Resultados (privados)" });
      expect(within(priv).getByText("Media 5 (antes 2,5)")).toBeTruthy();
      expect(within(priv).getByText("+2,5")).toBeTruthy();
      // Sin resultados publicados no hay baseline (como el proyector).
      cleanup();
      show({
        currentSlideId: "s4", activityId: "sc2", activityPhase: "open",
        activity: { id: "sc2", type: "scale", prompt: sc.prompt, config: sc.config, resultMode: "distribution" } as never,
      });
      setup();
      expect(within(screen.getByRole("region", { name: "Resultados (privados)" })).queryByText(/antes/)).toBeNull();
    });

    it("quiz: indica la respuesta correcta junto a los resultados privados", () => {
      const qz = { id: "q1", type: "quiz", prompt: "¿Qué hace un LLM?", config: { options: [{ id: "a", label: "Busca en internet" }, { id: "b", label: "Predice la siguiente palabra" }], correctOptionId: "b", points: 100 }, resultMode: "quiz", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      withSlides([{ id: "s4", h: 3, v: 0, title: "Quiz", interaction: qz } as unknown as Slide]);
      records = [{ id: "r1", value: { optionIds: ["b"] }, moderation: null, updatedAtMs: 1, teamId: null }];
      show({ currentSlideId: "s4", activityId: "q1", activityPhase: "open", activity: { id: "q1", type: "quiz", prompt: qz.prompt, config: { options: qz.config.options, points: 100 }, resultMode: "quiz" } as never });
      setup();
      expect(screen.getByText("Respuesta correcta: Predice la siguiente palabra")).toBeTruthy();
      expect(screen.getByRole("region", { name: "Resultados (privados)" }).textContent).toContain("1 · 100 %");
    });

    it("actividad con límite de tiempo: el panel muestra la cuenta atrás que ve la sala mientras está abierta", () => {
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      // Un cronómetro vencido no tapa la cuenta atrás de la actividad (misma regla que proyector y teléfono).
      show({ currentSlideId: "s2", activityId: "a1", activityPhase: "open", activityEndsAtMs: 1_045_000, timer: { endsAtMs: 999_000, totalSec: 60 }, activity: mcInteraction as never });
      setup();
      const room = screen.getByRole("region", { name: "Slide actual" });
      expect(within(room).getByRole("timer").textContent).toContain("0:45");
      expect(within(room).getByRole("timer").textContent).toContain("Actividad");
      cleanup();
      show({ currentSlideId: "s2", activityId: "a1", activityPhase: "closed", activityEndsAtMs: null, activity: mcInteraction as never });
      setup();
      expect(within(screen.getByRole("region", { name: "Slide actual" })).queryByRole("timer")).toBeNull();
      now.mockRestore();
    });

    it("slide de tabla de puntos: «Actualizar tabla» envía refreshResults", async () => {
      withSlides([{ id: "s4", h: 3, v: 0, title: "Puntos", interaction: null, scoreboard: true } as unknown as Slide]);
      show({ currentSlideId: "s4" });
      const u = setup();
      await u.click(screen.getByRole("button", { name: "Actualizar tabla" }));
      expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "refreshResults" });
      cleanup();
      show();
      setup();
      expect(screen.queryByRole("button", { name: "Actualizar tabla" })).toBeNull();
    });

    describe("alias en la tabla de puntos", () => {
      const qz = { id: "q1", type: "quiz", prompt: "¿?", config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: "b", points: 100 }, resultMode: "quiz", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      const boardSlides = [
        { id: "s4", h: 3, v: 0, title: "Quiz", interaction: qz } as unknown as Slide,
        { id: "s5", h: 4, v: 0, title: "Puntos", interaction: null, scoreboard: true } as unknown as Slide,
      ];
      beforeEach(() => {
        withSlides(boardSlides, { teams });
        sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), teamsFormed: true } };
        members = [
          { uid: "u1", alias: "Ana <b>", admittedAtMs: 1, teamId: "t1" },
          { uid: "u2", alias: null, admittedAtMs: 2, teamId: "t2" },
        ];
        quizResponses = [
          { uid: "u1", activityId: "q1", value: { optionIds: ["b"] } },
          { uid: "u2", activityId: "q1", value: { optionIds: ["b"] } },
        ];
        // La tabla que ve la sala (sin alias), para comprobar que la vista previa no la usa.
        show({ currentSlideId: "s5", scoreboard: { individuals: [{ name: "Participante 1", points: 100 }], teams: null, maxPoints: 100 } });
      });

      it("muestra una vista previa privada con los alias reales calculada en el cliente", () => {
        setup();
        const preview = screen.getByRole("region", { name: "Vista previa de la tabla (privada)" });
        expect(within(preview).getByText("Ana <b>")).toBeTruthy();
        expect(within(preview).getByText("Participante 2")).toBeTruthy();
        expect(within(preview).getByText(/Jaguares/)).toBeTruthy();
        expect(membersHook).toHaveBeenCalledWith("S1", true);
      });

      it("el interruptor está apagado por defecto y envía setScoreboardNames", async () => {
        const u = setup();
        const toggle = screen.getByRole("checkbox", { name: "Mostrar alias en la tabla del proyector" }) as HTMLInputElement;
        expect(toggle.checked).toBe(false);
        expect(screen.getByText("Revisa los nombres antes de mostrarlos.")).toBeTruthy();
        await u.click(toggle);
        expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setScoreboardNames", enabled: true });
      });

      it("encendido en el documento de sesión: marcado y lo apaga", async () => {
        sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), scoreboardNames: true } };
        const u = setup();
        const toggle = screen.getByRole("checkbox", { name: "Mostrar alias en la tabla del proyector" }) as HTMLInputElement;
        expect(toggle.checked).toBe(true);
        await u.click(toggle);
        expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setScoreboardNames", enabled: false });
      });

      it("fuera del slide de la tabla no hay vista previa, interruptor ni lectura de miembros", () => {
        show({ currentSlideId: "s1" });
        setup();
        expect(screen.queryByRole("region", { name: "Vista previa de la tabla (privada)" })).toBeNull();
        expect(screen.queryByRole("checkbox", { name: "Mostrar alias en la tabla del proyector" })).toBeNull();
        expect(membersHook).not.toHaveBeenCalledWith("S1", true);
      });
    });
  });

  describe("panel de la Entrega 4", () => {
    const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
    const reactionsBox = () => screen.getByRole("checkbox", { name: "Reacciones en el proyector" }) as HTMLInputElement;
    const cheerOn = () => ({ id: 3, endsAtMs: Date.now() + 60_000, totalSec: 10 });
    const openActivity = {
      currentSlideId: "s2",
      horizontalIndex: 1,
      activityId: "a1",
      activity: { id: "a1", type: "multiple-choice", prompt: "¿Cuál prefieres?", config: mcInteraction.config, resultMode: "bar-chart" } as never,
    };
    const MOMENTS = ["Aplausómetro 10 s", "Aplausómetro 20 s", "Terminar ahora", "Quitar medidor", "Celebrar"];

    it("casilla «Reacciones en el proyector»: marcada por defecto (también sin el campo), envía setReactions con el valor contrario, vale en la sala de espera y en vivo", async () => {
      const u = setup();
      expect(reactionsBox().checked).toBe(true);
      expect(reactionsBox().disabled).toBe(false);
      // Vive en la tarjeta de actividad, dentro de un <label>, junto a los otros interruptores.
      expect(reactionsBox().closest("label")).not.toBeNull();
      expect(reactionsBox().closest("label")!.parentElement).toBe(screen.getByLabelText("Resultados en vivo en el proyector").closest("label")!.parentElement);
      await u.click(reactionsBox());
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setReactions", enabled: false });
      cleanup();

      // Un estado público escrito por la versión anterior no trae el campo: cuenta como encendidas.
      const old: Partial<PublicState> = { ...base };
      delete old.reactionsEnabled;
      hookValue = { state: old as PublicState, connection: "live", error: null, retry: () => undefined };
      const u2 = setup();
      expect(reactionsBox().checked).toBe(true);
      await u2.click(reactionsBox());
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setReactions", enabled: false });
      cleanup();

      show({ reactionsEnabled: false });
      const u3 = setup();
      expect(reactionsBox().checked).toBe(false);
      await u3.click(reactionsBox());
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setReactions", enabled: true });
      cleanup();

      // En la sala de espera también se puede apagar antes de empezar.
      callFunction.mockClear();
      show({ status: "lobby", currentSlideId: null });
      const u4 = setup();
      expect(reactionsBox().checked).toBe(true);
      expect(reactionsBox().disabled).toBe(false);
      await u4.click(reactionsBox());
      expect(callFunction).toHaveBeenCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, command: "setReactions", enabled: false });
      cleanup();

      // Finalizada: ya no hace nada.
      show({ status: "ended" });
      setup();
      expect(reactionsBox().disabled).toBe(true);
    });

    it("«Momentos» y «Estado de la sala» solo se dibujan con la sesión en vivo", () => {
      show({ horizontalIndex: 2, verticalIndex: 1 });
      setup();
      const heading = (name: string) => screen.getByRole("heading", { name });
      const follows = (a: HTMLElement, b: HTMLElement) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      // Dos tramos laterales, en este orden: tras «Cronómetro» y antes de «Slides».
      expect(follows(heading("Cronómetro"), heading("Momentos"))).toBe(true);
      expect(follows(heading("Momentos"), heading("Estado de la sala"))).toBe(true);
      expect(follows(heading("Estado de la sala"), heading("Slides"))).toBe(true);
      for (const name of MOMENTS) expect(button(name)).toBeTruthy();
      const list = screen.getByRole("list", { name: "Estado de la sala" });
      expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Tengo una pregunta: 0", "Me perdí: 2", "Listo: 1"]);
      expect(button("Limpiar").disabled).toBe(false);
      // Los conteos son los del slide que la sala está viendo.
      expect(quickCountsHook).toHaveBeenLastCalledWith("S1", 2, 1, true);

      for (const over of [{ status: "lobby" as const, currentSlideId: null }, { status: "ended" as const }]) {
        cleanup();
        quickCountsHook.mockClear();
        show(over);
        setup();
        expect(screen.queryByRole("heading", { name: "Momentos" })).toBeNull();
        expect(screen.queryByRole("heading", { name: "Estado de la sala" })).toBeNull();
        expect(screen.queryByRole("list", { name: "Estado de la sala" })).toBeNull();
        for (const name of [...MOMENTS, "Limpiar"]) expect(screen.queryByRole("button", { name })).toBeNull();
        // Fuera del vivo el panel ni siquiera escucha el estado rápido.
        expect(quickCountsHook).not.toHaveBeenCalled();
      }
    });

    it("en pantalla estrecha van tras «Cronómetro»: cada tarjeta tiene un puesto propio y creciente", () => {
      const ft = { id: "w1", type: "word-cloud", prompt: "Una palabra", config: { maxWords: 3, maxWordLength: 20 }, resultMode: "word-cloud", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      versionHook = {
        version: { title: "Demo", slides: [...slides, { id: "s4", h: 3, v: 0, title: "Nube", notes: "Nota", interaction: ft } as unknown as Slide], settings: { teams: [{ id: "t1", name: "Jaguares", mission: "m1" }] } },
        error: null,
        retry: retryVersion,
      };
      sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), startedAtMs: Date.now() - 60_000 } };
      records = [{ id: "r1", value: { words: ["agente"] }, moderation: "approved", updatedAtMs: 1, teamId: null }];
      show({ currentSlideId: "s4", activityId: "w1", activityPhase: "open", activity: { id: "w1", type: "word-cloud", prompt: "Una palabra", config: ft.config, resultMode: "word-cloud" } as never });
      setup();
      const orderOf = (name: string) => {
        const section = screen.getByRole("heading", { name }).closest("section")!;
        const cls = section.className.split(" ").find((c) => /^order-\d+$/.test(c));
        expect(section.className.split(" ")).toContain("lg:order-none");
        return Number(cls?.slice("order-".length));
      };
      const names = ["Slide actual", "Notas privadas", "Nube de palabras", "Ritmo", "Cronómetro", "Momentos", "Estado de la sala", "Palabras recibidas", "Resultados (privados)", "Slides", "Equipos", "Código para unirse"];
      const orders = names.map(orderOf);
      expect(orders).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });

    it("desde el panel, cada control de «Momentos» llama a controlSession con su comando y la revisión actual", async () => {
      show({ cheer: cheerOn() });
      const u = setup();
      const expected: [string, Record<string, unknown>][] = [
        ["Aplausómetro 10 s", { command: "startCheer", seconds: 10 }],
        ["Aplausómetro 20 s", { command: "startCheer", seconds: 20 }],
        ["Terminar ahora", { command: "stopCheer" }],
        ["Quitar medidor", { command: "clearCheer" }],
        ["Celebrar", { command: "celebrate" }],
      ];
      for (const [name, command] of expected) {
        await waitFor(() => expect(button(name).disabled).toBe(false));
        await u.click(button(name));
        expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 4, ...command });
      }
      expect(callFunction).toHaveBeenCalledTimes(5);
    });

    it("«Momentos» usa la revisión que devolvió el comando anterior", async () => {
      callFunction.mockResolvedValueOnce({ revision: 5, publicState: { ...base, revision: 5, cheer: { id: 5, endsAtMs: Date.now() + 10_000, totalSec: 10 } } });
      const u = setup();
      expect(button("Terminar ahora").disabled).toBe(true);
      await u.click(button("Aplausómetro 10 s"));
      // El estado devuelto trae la ronda: «Terminar ahora» se habilita y aparece la cuenta.
      await waitFor(() => expect(button("Terminar ahora").disabled).toBe(false));
      expect(screen.getByText(/^Quedan (9|10) s$/)).toBeTruthy();
      await u.click(button("Terminar ahora"));
      expect(callFunction).toHaveBeenLastCalledWith("controlSession", { sessionId: "S1", expectedRevision: 5, command: "stopCheer" });
    });

    it("«Aplausómetro 10 s» está deshabilitado con la actividad abierta", () => {
      show({ ...openActivity, activityPhase: "open" });
      setup();
      expect(button("Aplausómetro 10 s").disabled).toBe(true);
      expect(button("Aplausómetro 20 s").disabled).toBe(true);
      // «Celebrar» vale en cualquier fase.
      expect(button("Celebrar").disabled).toBe(false);
      cleanup();
      show({ ...openActivity, activityPhase: "closed" });
      setup();
      expect(button("Aplausómetro 10 s").disabled).toBe(false);
      expect(button("Aplausómetro 20 s").disabled).toBe(false);
    });

    it("sin medidor, «Terminar ahora» y «Quitar medidor» están deshabilitados; con la ronda terminada solo queda «Quitar medidor»", () => {
      setup();
      expect(button("Terminar ahora").disabled).toBe(true);
      expect(button("Quitar medidor").disabled).toBe(true);
      cleanup();
      show({ cheer: { id: 3, endsAtMs: Date.now() - 5_000, totalSec: 10 } });
      setup();
      expect(button("Terminar ahora").disabled).toBe(true);
      expect(button("Quitar medidor").disabled).toBe(false);
      expect(screen.getByText("Aplausómetro en pantalla")).toBeTruthy();
    });

    describe("limpieza final", () => {
      it("limpieza final: al pasar a ended desde lobby o desde live se llama a clearLiveNodes(sessionId); también al resolverse con éxito el comando end, aunque la instantánea con ended aún no haya llegado; nunca al cargar una sesión ya finalizada", async () => {
        // Desde el vivo, por una instantánea (otra pestaña finalizó la sesión).
        setup();
        expect(clearLiveNodes).not.toHaveBeenCalled();
        act(() => pushSnapshot({ ...base, revision: 5, status: "ended" }));
        expect(clearLiveNodes).toHaveBeenCalledTimes(1);
        expect(clearLiveNodes).toHaveBeenCalledWith("S1");
        // Las instantáneas siguientes de la sesión ya finalizada no vuelven a limpiar.
        act(() => pushSnapshot({ ...base, revision: 6, status: "ended" }));
        expect(clearLiveNodes).toHaveBeenCalledTimes(1);
        cleanup();

        // Desde la sala de espera.
        clearLiveNodes.mockClear();
        show({ status: "lobby", currentSlideId: null });
        setup();
        expect(clearLiveNodes).not.toHaveBeenCalled();
        act(() => pushSnapshot({ ...base, revision: 5, status: "ended", currentSlideId: null }));
        expect(clearLiveNodes).toHaveBeenCalledTimes(1);
        expect(clearLiveNodes).toHaveBeenCalledWith("S1");
        cleanup();

        // El comando `end` tuvo éxito, pero ni la respuesta ni Firestore han traído aún el estado finalizado.
        clearLiveNodes.mockClear();
        show();
        vi.spyOn(window, "confirm").mockReturnValue(true);
        callFunction.mockResolvedValueOnce({ revision: 5 });
        const u = setup();
        await u.click(button("Finalizar"));
        await waitFor(() => expect(clearLiveNodes).toHaveBeenCalledTimes(1));
        expect(clearLiveNodes).toHaveBeenCalledWith("S1");
        expect(document.querySelector("header [data-chip]")?.textContent).toBe("En vivo");
        // Cuando por fin llega la instantánea, no se limpia otra vez.
        act(() => pushSnapshot({ ...base, revision: 5, status: "ended" }));
        expect(document.querySelector("header [data-chip]")?.textContent).toBe("Finalizada");
        expect(clearLiveNodes).toHaveBeenCalledTimes(1);
        cleanup();

        // Cargar una sesión que ya estaba finalizada: la primera instantánea no cuenta.
        clearLiveNodes.mockClear();
        show({ status: "ended" });
        setup();
        act(() => pushSnapshot({ ...base, revision: 9, status: "ended" }));
        expect(clearLiveNodes).not.toHaveBeenCalled();
      });

      it("el comando end que trae el estado finalizado en su respuesta limpia una sola vez", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(true);
        callFunction.mockResolvedValueOnce({ revision: 5, publicState: { ...base, revision: 5, status: "ended" } });
        const u = setup();
        await u.click(button("Finalizar"));
        await waitFor(() => expect(document.querySelector("header [data-chip]")?.textContent).toBe("Finalizada"));
        expect(clearLiveNodes).toHaveBeenCalledTimes(1);
        expect(clearLiveNodes).toHaveBeenCalledWith("S1");
      });

      it("una segunda pasada ~5 s después borra lo que los teléfonos escribieron antes de enterarse del final; sigue aunque el panel se desmonte", () => {
        vi.useFakeTimers();
        try {
          setup();
          act(() => pushSnapshot({ ...base, revision: 5, status: "ended" }));
          expect(clearLiveNodes).toHaveBeenCalledTimes(1);
          act(() => void vi.advanceTimersByTime(4_999));
          expect(clearLiveNodes).toHaveBeenCalledTimes(1);
          act(() => void vi.advanceTimersByTime(1));
          expect(clearLiveNodes).toHaveBeenCalledTimes(2);
          expect(clearLiveNodes).toHaveBeenLastCalledWith("S1");
          // Solo dos pasadas en total, por muchas instantáneas que lleguen después.
          act(() => pushSnapshot({ ...base, revision: 6, status: "ended" }));
          act(() => void vi.advanceTimersByTime(60_000));
          expect(clearLiveNodes).toHaveBeenCalledTimes(2);
          cleanup();

          // Tras «Finalizar» lo habitual es pulsar «Ver reporte» enseguida: el panel se desmonta, pero la segunda
          // pasada corre igual (un borrado en RTDB no toca la página) y sigue siendo una sola.
          clearLiveNodes.mockClear();
          show();
          setup();
          act(() => pushSnapshot({ ...base, revision: 5, status: "ended" }));
          expect(clearLiveNodes).toHaveBeenCalledTimes(1);
          cleanup();
          act(() => void vi.advanceTimersByTime(60_000));
          expect(clearLiveNodes).toHaveBeenCalledTimes(2);
          expect(clearLiveNodes).toHaveBeenLastCalledWith("S1");
        } finally {
          vi.useRealTimers();
        }
      });

      it("no limpia si end falla, si se cancela la confirmación ni con otros comandos", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
        const u = setup();
        await u.click(button("Finalizar"));
        expect(clearLiveNodes).not.toHaveBeenCalled();
        rejectWith = new AppError("REVISION_CONFLICT", { currentRevision: 6 });
        await u.click(button("Finalizar"));
        await screen.findByRole("alert");
        expect(confirm).toHaveBeenCalledTimes(2);
        rejectWith = null;
        await u.click(button("Siguiente"));
        await waitFor(() => expect(button("Siguiente").disabled).toBe(false));
        await u.click(button("Celebrar"));
        await waitFor(() => expect(button("Celebrar").disabled).toBe(false));
        // Pasar de la sala de espera al vivo tampoco.
        act(() => pushSnapshot({ ...base, revision: 7 }));
        expect(clearLiveNodes).not.toHaveBeenCalled();
      });
    });

    it("un fallo de «Limpiar» aparece en el ErrorBanner de fallos del panel", async () => {
      clearQuickStatus.mockRejectedValueOnce(new Error("PERMISSION_DENIED"));
      const u = setup();
      expect(screen.queryByRole("alert")).toBeNull();
      await u.click(button("Limpiar"));
      expect(clearQuickStatus).toHaveBeenCalledWith("S1");
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(new AppError("UNAVAILABLE").message);
      expect(alert.textContent).toBe(messageFor("UNAVAILABLE"));
      // No es un comando de la sesión: no pasa por controlSession ni bloquea el resto del panel.
      expect(callFunction).not.toHaveBeenCalled();
      expect(button("Siguiente").disabled).toBe(false);
      // Reintentar con éxito retira el aviso.
      await waitFor(() => expect(button("Limpiar").disabled).toBe(false));
      await u.click(button("Limpiar"));
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(clearQuickStatus).toHaveBeenCalledTimes(2);
    });

    it("el panel no monta Geeky animado ni llama a useCheerMeter", () => {
      for (const over of [{ cheer: cheerOn() }, { cheer: { id: 3, endsAtMs: Date.now() - 1_000, totalSec: 10 } }, { status: "lobby" as const, currentSlideId: null }, { status: "ended" as const }]) {
        show(over);
        setup();
        expect(document.querySelector("[data-geeky]")).toBeNull();
        expect(document.querySelector("[data-live]")).toBeNull();
        expect(screen.queryByRole("meter")).toBeNull();
        cleanup();
      }
      expect(cheerMeterHook).not.toHaveBeenCalled();
    });

    it("la isla «Slide actual» sigue siendo theme-dark con fondo canvas y cinta para el kicker", () => {
      versionHook = {
        version: { title: "Demo", slides: [{ id: "s1", h: 0, v: 0, title: "Intro", kicker: "Parte 1 · Arranque", interaction: null } as Slide, ...slides.slice(1)] },
        error: null,
        retry: retryVersion,
      };
      setup();
      const island = screen.getByRole("region", { name: "Slide actual" });
      const classes = island.className.split(" ");
      expect(classes).toContain("theme-dark");
      expect(classes).toContain("bg-canvas");
      expect(classes).toContain("text-fg");
      expect(island.className).not.toMatch(/\bbg-ink\b/);
      const kicker = within(island).getByText("Parte 1 · Arranque");
      expect(kicker.hasAttribute("data-ribbon")).toBe(true);
      // El título sigue entero en su elemento y el contador «n de N» en la isla.
      expect(within(island).getByText("Intro")).toBeTruthy();
      expect(island.textContent).toContain("1 de 3");
      // Sin kicker no hay cinta vacía.
      cleanup();
      versionHook = { version: { title: "Demo", slides }, error: null, retry: retryVersion };
      setup();
      expect(screen.getByRole("region", { name: "Slide actual" }).querySelector("[data-ribbon]")).toBeNull();
    });

    it("el reloj de la isla va en una ficha surface-2 con borde line-strong que solo se pinta en el estado ok", () => {
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      show({ ...openActivity, activityPhase: "open", activityEndsAtMs: 1_000_000 + 300_000 });
      setup();
      const island = screen.getByRole("region", { name: "Slide actual" });
      const timer = within(island).getByRole("timer");
      expect(timer.getAttribute("data-state")).toBe("ok");
      const chip = timer.parentElement!;
      expect(chip.className).toContain("has-[[data-state=ok]]:bg-surface-2");
      expect(chip.className).toContain("has-[[data-state=ok]]:border-line-strong");
      // Nada nuevo entra en role="timer": la etiqueta y la hora, como antes.
      expect(timer.textContent).toBe("Actividad5:00");
      now.mockRestore();
    });

    it("pastilla de estado: una ficha con el texto de cada estado", () => {
      const chip = () => document.querySelector("header [data-chip]");
      show({ status: "lobby", currentSlideId: null });
      setup();
      expect(chip()?.textContent).toBe("Sala de espera");
      expect(chip()?.className).toContain("bg-surface-2");
      cleanup();
      show();
      setup();
      expect(chip()?.textContent).toBe("En vivo");
      expect(chip()?.className).toContain("bg-success");
      cleanup();
      show({ status: "ended" });
      setup();
      expect(chip()?.textContent).toBe("Finalizada");
      expect(chip()?.className).toContain("bg-inverse");
    });

    it("tarjeta de actividad: la acción siguiente es la única tecla primaria", () => {
      const primary = (name: string) => button(name).className.split(" ").includes("bg-primary");
      // Recién llegado al slide, cerrada y sin respuestas: toca abrir.
      show({ ...openActivity, activityPhase: "closed" });
      setup();
      expect(primary("Abrir actividad")).toBe(true);
      expect(primary("Publicar resultados")).toBe(false);
      cleanup();
      // Abierta: toca cerrar.
      show({ ...openActivity, activityPhase: "open" });
      setup();
      expect(primary("Cerrar actividad")).toBe(true);
      expect(primary("Publicar resultados")).toBe(false);
      cleanup();
      // Cerrada con respuestas: toca publicar.
      records = [{ id: "r1", value: { optionIds: ["o1"] }, moderation: null, updatedAtMs: 1 }];
      show({ ...openActivity, activityPhase: "closed" });
      setup();
      expect(primary("Publicar resultados")).toBe(true);
      expect(primary("Abrir actividad")).toBe(false);
      cleanup();
      // Publicados: lo siguiente es «Siguiente», que ya es primaria en la isla.
      show({ ...openActivity, activityPhase: "closed", resultsVisible: true });
      setup();
      expect(primary("Abrir actividad")).toBe(false);
      expect(primary("Ocultar resultados")).toBe(false);
      expect(primary("Actualizar resultados")).toBe(false);
      expect(primary("Siguiente")).toBe(true);
    });

    it("en todo el panel hay una sola tecla primaria: la próxima acción (con la actividad abierta, «Siguiente» queda quieta)", () => {
      const primaries = () =>
        [...document.querySelectorAll<HTMLElement>("button, a")].filter((el) => el.className.split(" ").includes("bg-primary")).map((el) => el.textContent);
      // s2 sugiere un cronómetro: «Iniciar 2:00» nunca compite con la acción siguiente.
      versionHook = {
        version: { title: "Demo", slides: [slides[0]!, { ...slides[1]!, timerSeconds: 120 } as Slide, slides[2]!, { id: "s4", h: 3, v: 0, title: "Puntos", interaction: null, scoreboard: true } as unknown as Slide] },
        error: null,
        retry: retryVersion,
      };
      // Sala de espera: «Iniciar».
      show({ status: "lobby", currentSlideId: null });
      setup();
      expect(primaries()).toEqual(["Iniciar"]);
      cleanup();
      // Slide sin actividad: «Siguiente».
      show();
      setup();
      expect(primaries()).toEqual(["Siguiente"]);
      cleanup();
      // Actividad abierta: «Cerrar actividad»; «Siguiente» e «Iniciar 2:00» son teclas quietas.
      show({ ...openActivity, activityPhase: "open" });
      setup();
      expect(primaries()).toEqual(["Cerrar actividad"]);
      expect(button("Siguiente").className.split(" ")).toContain("bg-surface-2");
      expect(button("Iniciar cronómetro de 2:00").className.split(" ")).toContain("bg-surface-2");
      cleanup();
      // Cerrada con respuestas: «Publicar resultados».
      records = [{ id: "r1", value: { optionIds: ["o1"] }, moderation: null, updatedAtMs: 1 }];
      show({ ...openActivity, activityPhase: "closed" });
      setup();
      expect(primaries()).toEqual(["Publicar resultados"]);
      cleanup();
      // Publicados: otra vez «Siguiente».
      show({ ...openActivity, activityPhase: "closed", resultsVisible: true });
      setup();
      expect(primaries()).toEqual(["Siguiente"]);
      cleanup();
      // Tabla de puntos: «Actualizar tabla» es una tecla quieta.
      records = [];
      show({ currentSlideId: "s4", horizontalIndex: 3 });
      setup();
      expect(primaries()).toEqual(["Siguiente"]);
      expect(button("Actualizar tabla").className.split(" ")).toContain("bg-surface-2");
      cleanup();

      // Con equipos (el mazo de la charla trae `settings.teams`), la tarjeta «Equipos» del lateral sale siempre: sus
      // teclas son quietas, antes y después de formarlos, y nunca compiten con la acción siguiente.
      const teams = [
        { id: "t1", name: "Jaguares", mission: "m1" },
        { id: "t2", name: "Quetzales", mission: "m2" },
      ];
      versionHook = { version: { ...(versionHook.version as object), settings: { teams } }, error: null, retry: retryVersion };
      show({ status: "lobby", currentSlideId: null });
      setup();
      expect(button("Formar equipos").className.split(" ")).toContain("bg-surface-2");
      expect(primaries()).toEqual(["Iniciar"]);
      cleanup();
      show({ ...openActivity, activityPhase: "open" });
      setup();
      expect(primaries()).toEqual(["Cerrar actividad"]);
      cleanup();
      sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), teamsFormed: true, teamSizes: { t1: 2, t2: 1 } } };
      for (const [over, expected] of [
        [{ ...openActivity, activityPhase: "open" as const }, "Cerrar actividad"],
        [{}, "Siguiente"],
      ] as const) {
        show(over);
        setup();
        expect(button("Asignar a quienes no tienen equipo").className.split(" ")).toContain("bg-surface-2");
        expect(primaries()).toEqual([expected]);
        cleanup();
      }
    });

    it("con resultados privados, en laptop van en dos columnas: sin moderación, actividad (con sus casillas) a la izquierda y resultados y notas a la derecha", () => {
      const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      /** La columna de la rejilla de dos columnas (`data-split`) que contiene `el`. */
      const columnOf = (el: Element) => {
        const split = el.closest("[data-split]");
        expect(split).not.toBeNull();
        expect(split!.className.split(" ")).toContain("lg:grid-cols-2");
        return [...split!.children].find((col) => col.contains(el));
      };
      versionHook = {
        version: { title: "Demo", slides: [slides[0]!, { ...slides[1]!, notes: "Pausa para comentar" } as Slide, slides[2]!] },
        error: null,
        retry: retryVersion,
      };
      records = [{ id: "r1", value: { optionIds: ["o1"] }, moderation: null, updatedAtMs: 1 }];
      show({ ...openActivity, activityPhase: "open" });
      setup();
      const activity = screen.getByRole("region", { name: "Opción múltiple" });
      const results = screen.getByRole("region", { name: "Resultados (privados)" });
      const notes = screen.getByRole("region", { name: "Notas privadas" });
      const toggle = screen.getByRole("checkbox", { name: "Resultados en vivo en el proyector" });
      // Sin moderación, los votos encabezan la columna derecha, a la altura de la tarjeta de actividad: a 1440 × 900 la
      // tarjeta de resultados entera entra en la primera pantalla (antes empezaba bajo la actividad y se cortaba en el
      // pliegue). Las notas (el guion de ese momento) van justo debajo, en la misma columna.
      expect(columnOf(results)).toBe(columnOf(notes));
      expect(columnOf(activity)).not.toBe(columnOf(results));
      expect(follows(results, notes)).toBe(true);
      // Las casillas vuelven a la tarjeta de actividad, como sin resultados: la columna izquierda no queda corta.
      expect(activity.contains(toggle)).toBe(true);
      expect(columnOf(toggle)).toBe(columnOf(activity));
      // En pantalla estrecha conservan su puesto: las notas tras la isla, las casillas con la actividad y los
      // resultados tras el lateral.
      expect(notes.className.split(" ")).toContain("order-2");
      expect(toggle.closest("[class~='order-3']")).toBeTruthy();
      expect(results.className.split(" ")).toContain("order-9");
      cleanup();

      // Sin notas, la columna derecha lleva solo los resultados; las casillas siguen en la tarjeta.
      versionHook = { version: { title: "Demo", slides }, error: null, retry: retryVersion };
      show({ ...openActivity, activityPhase: "open" });
      setup();
      expect(screen.queryByRole("region", { name: "Notas privadas" })).toBeNull();
      expect(columnOf(screen.getByRole("checkbox", { name: "Reacciones en el proyector" }))).not.toBe(columnOf(screen.getByRole("region", { name: "Resultados (privados)" })));
      expect(screen.getByRole("region", { name: "Opción múltiple" }).contains(screen.getByRole("checkbox", { name: "Reacciones en el proyector" }))).toBe(true);
      cleanup();

      // Nube de palabras con muchas palabras pendientes: aprobar es la tarea en vivo. La moderación va justo tras la
      // actividad, con alto acotado en laptop, y los resultados (que crecen con cada aprobación) debajo (I3).
      const wc = { id: "w1", type: "word-cloud", prompt: "Una palabra", config: { maxWords: 3, maxWordLength: 20 }, resultMode: "word-cloud", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      versionHook = {
        version: { title: "Demo", slides: [...slides, { id: "s4", h: 3, v: 0, title: "Nube", notes: "Aprueba 4–6 palabras variadas", interaction: wc } as unknown as Slide] },
        error: null,
        retry: retryVersion,
      };
      records = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, value: { words: [`palabra${i}`] }, moderation: i < 2 ? "approved" : "pending", updatedAtMs: i, teamId: null }));
      show({ currentSlideId: "s4", horizontalIndex: 3, activityId: "w1", activityPhase: "open", activity: { id: "w1", type: "word-cloud", prompt: "Una palabra", config: wc.config, resultMode: "word-cloud" } as never });
      setup();
      const cloudResults = screen.getByRole("region", { name: "Resultados (privados)" });
      const moderation = screen.getByRole("region", { name: "Palabras recibidas" });
      const cloudNotes = screen.getByRole("region", { name: "Notas privadas" });
      const cloudActivity = screen.getByRole("region", { name: "Nube de palabras" });
      expect(follows(cloudActivity, moderation)).toBe(true);
      expect(follows(moderation, cloudResults)).toBe(true);
      expect(columnOf(cloudResults)).toBe(columnOf(moderation));
      expect(columnOf(cloudActivity)).toBe(columnOf(moderation));
      expect(columnOf(cloudNotes)).not.toBe(columnOf(moderation));
      // Con moderación las casillas siguen fuera de la tarjeta (junto a las notas): la lista queda justo tras las teclas.
      const cloudToggle = screen.getByRole("checkbox", { name: "Reacciones en el proyector" });
      expect(cloudActivity.contains(cloudToggle)).toBe(false);
      expect(columnOf(cloudToggle)).toBe(columnOf(cloudNotes));
      // En laptop la lista de la moderación tiene alto acotado y se desplaza dentro.
      const scroll = moderation.querySelector("[data-moderation-scroll]")!;
      expect(scroll.className.split(" ")).toEqual(expect.arrayContaining(["lg:max-h-[24rem]", "lg:overflow-y-auto"]));
      expect(scroll.contains(screen.getByRole("heading", { name: "Pendientes (18)" }))).toBe(true);
      // En pantalla estrecha, el orden de siempre: moderación (8) y después resultados (9).
      expect(moderation.className.split(" ")).toContain("order-8");
      expect(cloudResults.className.split(" ")).toContain("order-9");
      cleanup();

      // Entrega por equipos con 8 equipos: la galería de resultados apila 8 tarjetas; la moderación va antes que ella.
      const eight = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, name: `Equipo${i + 1}`, mission: "m" }));
      const tl = { id: "l1", type: "team-link", prompt: "Su póster", config: { noteMaxLength: 80 }, resultMode: "gallery", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      versionHook = {
        version: { title: "Demo", slides: [...slides, { id: "s5", h: 3, v: 0, title: "Entrega", notes: "Aprueba cada entrega", interaction: tl } as unknown as Slide], settings: { teams: eight } },
        error: null,
        retry: retryVersion,
      };
      records = eight.map((t, i) => ({ id: `e${i}`, value: { url: `https://canva.com/p${i}`, note: "" }, moderation: i < 3 ? "approved" : "pending", updatedAtMs: i, teamId: t.id }));
      show({ currentSlideId: "s5", horizontalIndex: 3, activityId: "l1", activityPhase: "open", activity: { id: "l1", type: "team-link", prompt: "Su póster", config: tl.config, resultMode: "gallery" } as never });
      setup();
      const linkActivity = screen.getByRole("region", { name: "Entrega por equipo" });
      const deliveries = screen.getByRole("region", { name: "Entregas recibidas" });
      const gallery = screen.getByRole("region", { name: "Resultados (privados)" });
      expect(follows(linkActivity, deliveries)).toBe(true);
      expect(follows(deliveries, gallery)).toBe(true);
      expect(columnOf(deliveries)).toBe(columnOf(gallery));
      expect(columnOf(screen.getByRole("region", { name: "Notas privadas" }))).not.toBe(columnOf(deliveries));
      expect(within(gallery).getAllByRole("listitem")).toHaveLength(8);
      cleanup();
      // Sin actividad: las notas siguen justo debajo de la isla y las casillas dentro de la tarjeta.
      show();
      setup();
      const island = screen.getByRole("region", { name: "Slide actual" });
      const notes2 = screen.getByRole("region", { name: "Notas privadas" });
      const card = screen.getByRole("region", { name: "Actividad" });
      expect(follows(island, notes2)).toBe(true);
      expect(follows(notes2, card)).toBe(true);
      expect(card.contains(screen.getByRole("checkbox", { name: "Reacciones en el proyector" }))).toBe(true);
    });

    it("cabecera e isla: la ficha de la sala de espera lleva punto; «n de N» se lee de un vistazo", () => {
      show({ status: "lobby", currentSlideId: null });
      setup();
      const chip = document.querySelector("header [data-chip]")!;
      expect(chip.querySelector("[aria-hidden='true']")?.className).toContain("bg-warning");
      expect(chip.textContent).toBe("Sala de espera");
      cleanup();
      show({ currentSlideId: "s2", horizontalIndex: 1 });
      setup();
      const position = within(screen.getByRole("region", { name: "Slide actual" })).getByText((_, el) => el?.tagName === "P" && el.textContent === "2 de 3");
      expect(position.className.split(" ")).toEqual(expect.arrayContaining(["numerals", "text-lg", "font-semibold"]));
    });

    it("en la sala de espera el código va primero en el lateral; en vivo, al final", () => {
      const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      const heading = (name: string) => screen.getByRole("heading", { name });
      show({ status: "lobby", currentSlideId: null });
      setup();
      expect(follows(heading("Código para unirse"), heading("Ritmo"))).toBe(true);
      expect(follows(heading("Código para unirse"), heading("Cronómetro"))).toBe(true);
      cleanup();
      show();
      setup();
      expect(follows(heading("Slides"), heading("Código para unirse"))).toBe(true);
    });

    it("«Conectados (aprox.)» sigue en un solo nodo de texto, dentro del tramo del código", () => {
      setup();
      const p = screen.getByText("Conectados (aprox.): 2");
      expect(p.childNodes.length).toBe(1);
      expect(p.closest("section")).toBe(screen.getByRole("heading", { name: "Código para unirse" }).closest("section"));
    });

    it("el código de unión no usa la fuente de los numerales (va en Atkinson 800)", () => {
      setup();
      const code = screen.getByLabelText("Código de la sesión");
      const classes = code.className.split(" ");
      expect(classes).toContain("font-sans");
      expect(classes).toContain("font-extrabold");
      expect(classes).not.toContain("numerals");
    });

    it("ninguna clase de la paleta por defecto queda en el panel", () => {
      const tl = { id: "l1", type: "team-link", prompt: "Su póster", config: { noteMaxLength: 80 }, resultMode: "gallery", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
      const teams = [{ id: "t1", name: "Jaguares", mission: "m1" }];
      versionHook = {
        version: { title: "Demo", slides: [...slides, { id: "s4", h: 3, v: 0, title: "Entrega", kicker: "Parte 2", notes: "Nota", plannedMinute: 1, timerSeconds: 60, interaction: tl } as unknown as Slide], settings: { teams } },
        error: null,
        retry: retryVersion,
      };
      sessionHook = { ...sessionHook, session: { ...(sessionHook.session as object), startedAtMs: Date.now() - 10 * 60_000, teamsFormed: true, teamSizes: { t1: 3 } } };
      records = [{ id: "e1", value: { url: "https://canva.com/p", note: "Afiche" }, moderation: "pending", updatedAtMs: 3, teamId: "t1" }];
      show({ currentSlideId: "s4", activityId: "l1", activityPhase: "open", timer: { endsAtMs: Date.now() + 30_000, totalSec: 60 }, cheer: cheerOn(), activity: { id: "l1", type: "team-link", prompt: "Su póster", config: tl.config, resultMode: "gallery" } as never });
      const { container } = render(
        <MemoryRouter initialEntries={["/control/S1"]}>
          <Routes>
            <Route path="/control/:sessionId" element={<ControlPage />} />
          </Routes>
        </MemoryRouter>,
      );
      const stale = [...container.querySelectorAll<HTMLElement>("[class]")]
        .map((el) => el.getAttribute("class") ?? "")
        .filter((cls) => /\b(?:slate|amber|red|emerald|violet|indigo)-\d{2,3}\b|\b(?:bg|ring|text|border)-white\b|ring-secondary|focus-visible:outline-none|\b(?:duration|delay)-\d+\b/.test(cls));
      expect(stale).toEqual([]);
      // Los puntos de equipo llevan el contorno de 2 px en edge (moderación y lista de equipos).
      const moderation = screen.getByRole("heading", { name: "Entregas recibidas" }).closest("section")!;
      const teamList = screen.getByRole("heading", { name: "Equipos" }).closest("section")!;
      const dots = [moderation, teamList].map((part) => part.querySelector<HTMLElement>("span[aria-hidden='true'][style*='background-color']")!);
      for (const dot of dots) {
        expect(dot).not.toBeNull();
        expect(dot.className.split(" ")).toContain("border-2");
        expect(dot.className.split(" ")).toContain("border-edge");
      }
    });
  });
});
