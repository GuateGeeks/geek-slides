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
      // Con el foco en un campo no.
      (screen.getByLabelText("Resultados en vivo en el proyector") as HTMLInputElement).focus();
      await u2.keyboard("{ArrowRight}");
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
});
