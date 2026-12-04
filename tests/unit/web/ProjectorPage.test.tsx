// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicState, Slide } from "@geek-slides/shared";
import { installIntersectionObserver, installResizeObserver } from "../helpers/domShims";

vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAAA" } }));
// El deck simulado conserva la forma de Reveal (`.reveal > .slides`): es lo que mide `useDeckGutter`.
vi.mock("../../../src/features/projector/RevealDeck", () => ({
  RevealDeck: ({ slides, h, v }: { slides: Slide[]; h: number; v: number }) => (
    <div data-testid="deck" data-h={h} data-v={v} className="reveal">
      <div className="slides">
        {slides.map((s) => (
          <p key={s.id}>{s.title}</p>
        ))}
      </div>
    </div>
  ),
}));
// Los módulos que importan `rtdb` se simulan (regla 8 del plan): reloj de servidor, flujo de reacciones y medidor.
vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));
const stream = vi.hoisted(() => ({ calls: [] as { sessionId: string; active: boolean }[] }));
vi.mock("../../../src/features/projector/useReactionStream", () => ({
  useReactionStream: (sessionId: string, active: boolean) => {
    stream.calls.push({ sessionId, active });
  },
}));
let meterValue: { level: number; peak: number; running: boolean } | null = null;
const useCheerMeter = vi.fn((_sid: string, cheer: unknown, _audience: number) => (cheer ? meterValue : null));
vi.mock("../../../src/features/projector/useCheerMeter", () => ({
  useCheerMeter: (sid: string, cheer: unknown, audience: number) => useCheerMeter(sid, cheer, audience),
}));
// El chunk de Geeky Live nunca se importa en estas pruebas: se cuenta cuántas veces se pide.
const geekyLive = vi.hoisted(() => ({ load: vi.fn<() => Promise<unknown>>(() => new Promise(() => {})) }));
vi.mock("../../../src/components/geeky/loadGeekyLive", () => ({
  loadGeekyLive: geekyLive.load,
  isGeekyLiveLoaded: () => false,
}));

let hookValue: { state: PublicState | null; connection: string; error: unknown; retry: () => void };
let sessionHook: { session: unknown; loaded?: boolean; error: unknown; retry: () => void };
let versionHook: { version: unknown; error: unknown; retry: () => void };
let records: unknown[] = [];
let loaded = true;
let responsesError: AppError | null = null;
const useResponses = vi.fn((_sid: string, _aid: string | null) => ({ records, loaded, error: responsesError, retry: () => undefined }));
vi.mock("../../../src/features/sessions/usePublicState", () => ({ usePublicState: () => hookValue }));
vi.mock("../../../src/features/sessions/useSessionDoc", () => ({ useSessionDoc: () => sessionHook }));
vi.mock("../../../src/features/sessions/useVersion", () => ({ useVersion: () => versionHook }));
vi.mock("../../../src/features/presenter/useResponses", () => ({
  useResponses: (sid: string, aid: string | null) => useResponses(sid, aid),
}));
let connected = 0;
const usePresenceCount = vi.fn((_sid: string) => connected);
vi.mock("../../../src/features/presenter/usePresenceCount", () => ({ usePresenceCount: (sid: string) => usePresenceCount(sid) }));

import { Lobby } from "../../../src/features/projector/Lobby";
import { ProjectorPage } from "../../../src/features/projector/ProjectorPage";
import { GEEKY_LINES } from "../../../src/lib/geeky/lines";
import { AppError } from "../../../src/lib/errors";
import { joinUrl } from "../../../src/lib/publicUrl";

const mc = {
  id: "a1",
  type: "multiple-choice" as const,
  prompt: "¿Cuál?",
  config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], multiple: false, minSelections: 1, maxSelections: 1 },
  resultMode: "bar-chart" as const,
  revealPolicy: "presenter-controlled" as const,
  allowUpdate: false,
  timeLimitSeconds: null,
};
const slides: Slide[] = [
  { id: "s1", h: 0, v: 0, title: "Intro", content: { type: "markdown", body: "hola" }, notes: "Nota privada", interaction: null },
  { id: "s2", h: 1, v: 0, title: "Pregunta", content: { type: "markdown", body: "q" }, interaction: mc },
] as Slide[];
const activity = { id: "a1", type: "multiple-choice", prompt: "¿Cuál?", config: mc.config, resultMode: "bar-chart" } as unknown as PublicState["activity"];
const base: PublicState = {
  sessionId: "S1", status: "live", currentSlideId: "s2", horizontalIndex: 1, verticalIndex: 0, fragmentIndex: -1,
  activityId: "a1", activityPhase: "open", revision: 3, resultsVisible: false, liveResults: false,
  activity, results: null, reactionsEnabled: true, cheer: null, effect: null, updatedAt: "x",
} as PublicState;
const rec = (id: string, value: unknown, moderation: string | null = null) => ({ id, value, moderation, updatedAtMs: 1 });
const published = { type: "multiple-choice", respondents: 5, counts: { o1: 5, o2: 0 } };
const show = (over: Partial<PublicState> = {}) => {
  hookValue = { state: { ...base, ...over }, connection: "live", error: null, retry: () => undefined };
};
const tree = () => (
  <MemoryRouter initialEntries={["/present/S1"]}>
    <Routes>
      <Route path="/present/:sessionId" element={<ProjectorPage />} />
    </Routes>
  </MemoryRouter>
);
const renderPage = () => render(tree());
/** URL corta (sin protocolo ni query) que se lee en pantalla; el QR lleva la URL completa. */
const shortUrl = () => {
  const u = new URL(joinUrl("ABC123"));
  return `${u.host}${u.pathname}`;
};
/** Frase de unión completa aunque su marcado esté repartido en varios elementos. */
const joinSentence = () => `Entra en ${shortUrl()} con el código ABC123`;
const byWholeText = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === "P" && el.textContent?.replace(/\s+/g, " ").trim() === text;
const lobby = { status: "lobby", currentSlideId: null, activityId: null, activityPhase: "none", activity: null } as const;
const teams = [
  { id: "t1", name: "Jaguares", mission: "m1" },
  { id: "t2", name: "Quetzales", mission: "m2" },
];

let restores: (() => void)[] = [];
beforeEach(() => {
  records = [];
  responsesError = null;
  connected = 0;
  loaded = true;
  meterValue = null;
  stream.calls = [];
  useResponses.mockClear();
  useCheerMeter.mockClear();
  usePresenceCount.mockClear();
  geekyLive.load.mockReset();
  geekyLive.load.mockImplementation(() => new Promise(() => {}));
  sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
  versionHook = { version: { title: "Demo", slides }, error: null, retry: () => undefined };
  show();
});
afterEach(() => {
  cleanup();
  for (const restore of restores.splice(0)) restore();
  vi.useRealTimers();
});

describe("ProjectorPage", () => {
  it("con actividad abierta muestra instrucción y QR, sin notas", () => {
    renderPage();
    expect(screen.getByText(byWholeText(joinSentence()))).toBeTruthy();
    expect(screen.getByAltText(`Código QR para unirse: ${joinUrl("ABC123")}`)).toBeTruthy();
    expect(screen.queryByText(/Nota privada/)).toBeNull();
    expect(screen.getByTestId("deck").getAttribute("data-h")).toBe("1");
  });
  it("la barra de unión sigue visible en vivo y cuenta respuestas con la actividad abierta", () => {
    show({ activityPhase: "closed" });
    const { rerender } = renderPage();
    expect(screen.getByText(byWholeText(joinSentence()))).toBeTruthy();
    expect(screen.getByAltText(/Código QR/).getAttribute("width")).toBe("96");
    expect(screen.queryByText(/\d+ respuestas?$/)).toBeNull();
    // Se escucha la actividad actual aunque no haya resultados en vivo.
    expect(useResponses).toHaveBeenCalledWith("S1", "a1");

    records = [rec("r1", { optionIds: ["o1"] }), rec("r2", { optionIds: ["o2"] })];
    show({ activityPhase: "open" });
    rerender(tree());
    expect(screen.getByText("2 respuestas")).toBeTruthy();

    records = [rec("r1", { optionIds: ["o1"] })];
    show({ activityPhase: "open" });
    rerender(tree());
    expect(screen.getByText("1 respuesta")).toBeTruthy();
  });
  it("si fallan las respuestas sin resultados en vivo, se oculta el contador y el slide sigue", () => {
    records = [rec("r1", { optionIds: ["o1"] })];
    responsesError = new AppError("UNAVAILABLE");
    renderPage();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("deck")).toBeTruthy();
    expect(screen.getByText(byWholeText(joinSentence()))).toBeTruthy();
    expect(screen.queryByText("1 respuesta")).toBeNull();
  });
  it("si fallan las respuestas con resultados en vivo, muestra el error y Reintentar", () => {
    responsesError = new AppError("UNAVAILABLE");
    show({ resultsVisible: true, liveResults: true, results: published as never });
    renderPage();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
  it("sin actividad actual no escucha respuestas y la barra sigue visible", () => {
    show({ currentSlideId: "s1", horizontalIndex: 0, activityId: null, activityPhase: "none", activity: null });
    renderPage();
    expect(useResponses).toHaveBeenCalledWith("S1", null);
    expect(screen.getByText(byWholeText(joinSentence()))).toBeTruthy();
  });
  it("resultsVisible sin en vivo usa state.results aunque haya respuestas escuchadas", () => {
    records = [rec("r1", { optionIds: ["o2"] })];
    show({ resultsVisible: true, liveResults: false, results: published as never });
    renderPage();
    expect(screen.getByText("5 · 100 %")).toBeTruthy();
    expect(screen.queryByText("1 · 100 %")).toBeNull();
  });
  it("en vivo agrega las respuestas de useResponses", () => {
    records = [rec("r1", { optionIds: ["o2"] }), rec("r2", { optionIds: ["o2"] })];
    show({ resultsVisible: true, liveResults: true, results: published as never });
    renderPage();
    expect(useResponses).toHaveBeenCalledWith("S1", "a1");
    expect(screen.getByText("2 · 100 %")).toBeTruthy();
    expect(screen.queryByText("5 · 100 %")).toBeNull();
  });
  it("en vivo, hasta el primer snapshot se muestra state.results (sin parpadeo a 'sin respuestas')", () => {
    loaded = false;
    show({ resultsVisible: true, liveResults: true, results: published as never });
    renderPage();
    expect(screen.getByText("5 · 100 %")).toBeTruthy();
    expect(screen.queryByText(/Sin respuestas todavía/)).toBeNull();
  });
  it("lobby muestra QR, código y conectados", () => {
    connected = 12;
    show(lobby);
    const { rerender } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Demo" })).toBeTruthy();
    const qr = screen.getByAltText(`Código QR para unirse: ${joinUrl("ABC123")}`);
    expect(Number(qr.getAttribute("width"))).toBeGreaterThanOrEqual(320);
    expect(screen.getByText(shortUrl())).toBeTruthy();
    expect(screen.getByText("ABC123")).toBeTruthy();
    expect(screen.getByText("12 conectados")).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.queryByTestId("deck")).toBeNull();

    connected = 1;
    rerender(tree());
    expect(screen.getByText("1 conectado")).toBeTruthy();
  });
  it("lobby con cronómetro muestra «Empezamos en»", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ ...lobby, timer: { endsAtMs: 1_000_000 + 300_000, totalSec: 300 } });
    renderPage();
    const timer = screen.getByRole("timer");
    expect(timer.textContent).toContain("Empezamos en");
    expect(timer.textContent).toContain("5:00");
  });
  it("sin resultsVisible no hay barras", () => {
    show({ resultsVisible: false, results: published as never });
    renderPage();
    expect(screen.queryByText(/100 %/)).toBeNull();
  });
  it("SESSION_ENDED muestra «La sesión ya no existe»", () => {
    hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry: () => undefined };
    renderPage();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
  });
  it("elige Results por el tipo de la actividad pública aunque la versión no haya cargado", () => {
    versionHook = { version: null, error: null, retry: () => undefined };
    show({ resultsVisible: true, liveResults: false, results: published as never });
    renderPage();
    expect(screen.getByText("5 · 100 %")).toBeTruthy();
  });
  it("el aside de resultados permite desplazamiento vertical", () => {
    show({ resultsVisible: true, liveResults: false, results: published as never });
    renderPage();
    const cls = screen.getByRole("complementary", { name: "Resultados" }).className;
    expect(cls).toContain("max-h-full");
    expect(cls).toContain("min-h-0");
    expect(cls).toContain("overflow-y-auto");
  });
  it("estado público antiguo (sin slide/timer/teams/scoreboard) renderiza sin errores (Review Focus 1)", () => {
    const old = { ...base, resultsVisible: true, results: published } as Record<string, unknown>;
    for (const k of ["slide", "timer", "activityEndsAtMs", "teams", "scoreboard", "reactionsEnabled", "cheer", "effect"]) delete old[k];
    hookValue = { state: old as unknown as PublicState, connection: "live", error: null, retry: () => undefined };
    const { rerender } = renderPage();
    expect(screen.getByTestId("deck")).toBeTruthy();
    expect(screen.getByText("5 · 100 %")).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.queryByText("Mejores puntajes")).toBeNull();

    const oldLobby = { ...old, ...lobby } as unknown as PublicState;
    hookValue = { state: oldLobby, connection: "live", error: null, retry: () => undefined };
    rerender(tree());
    expect(screen.getByText("ABC123")).toBeTruthy();
  });
  it("muestra el cronómetro de state.timer y «¡Tiempo!» si ya venció (Review Focus 5)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ timer: { endsAtMs: 1_000_000 + 90_000, totalSec: 120 } });
    const { rerender } = renderPage();
    expect(screen.getByRole("timer").textContent).toBe("1:30");
    expect(screen.getByRole("timer").getAttribute("data-state")).toBe("warn");

    show({ timer: { endsAtMs: 1_000_000 - 1, totalSec: 120 } });
    rerender(tree());
    expect(screen.getByRole("timer").textContent).toBe("¡Tiempo!");
    expect(screen.getByRole("timer").getAttribute("data-state")).toBe("done");
  });
  it("la cuenta atrás de la actividad en curso gana al cronómetro, aunque este haya vencido", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ timer: { endsAtMs: 1_000_000 - 1, totalSec: 120 }, activityEndsAtMs: 1_000_000 + 30_000 });
    const { rerender } = renderPage();
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(screen.getByRole("timer").textContent).toBe("0:30");
    show({ timer: { endsAtMs: 1_000_000 + 90_000, totalSec: 120 }, activityEndsAtMs: 1_000_000 + 30_000 });
    rerender(tree());
    expect(screen.getByRole("timer").textContent).toBe("0:30");
    // Con la actividad vencida, vuelve el cronómetro.
    show({ timer: { endsAtMs: 1_000_000 + 90_000, totalSec: 120 }, activityEndsAtMs: 1_000_000 - 1 });
    rerender(tree());
    expect(screen.getByRole("timer").textContent).toBe("1:30");
  });
  it("usa activityEndsAtMs cuando no hay cronómetro", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ timer: null, activityEndsAtMs: 1_000_000 + 45_000 });
    renderPage();
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(screen.getByRole("timer").textContent).toBe("0:45");
  });
  it("resultados anchos para nube/pin/galería y laterales para barras", () => {
    show({ resultsVisible: true, liveResults: false, results: published as never });
    const { rerender } = renderPage();
    const side = screen.getByRole("complementary", { name: "Resultados" });
    expect(side.getAttribute("data-variant")).toBe("side");
    expect(screen.getByRole("heading", { level: 2, name: "¿Cuál?" })).toBeTruthy();

    const cases = [
      { type: "word-cloud", results: { type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "ia", count: 1 }] } },
      { type: "pin", results: { type: "pin", respondents: 0, points: [] } },
      { type: "team-link", results: { type: "team-link", respondents: 0, entries: [] } },
    ];
    for (const c of cases) {
      show({ resultsVisible: true, liveResults: false, activity: { ...activity, type: c.type, config: {} } as never, results: c.results as never });
      rerender(tree());
      expect(screen.getByRole("complementary", { name: "Resultados" }).getAttribute("data-variant"), c.type).toBe("wide");
    }
  });
  it("la galería proyectada recibe stage: sin enlaces, con QR", () => {
    const entries = [{ teamId: "t1", url: "https://canva.com/p", note: "" }];
    show({
      resultsVisible: true,
      liveResults: false,
      teams: [{ id: "t1", name: "Jade", mission: "m" }] as never,
      activity: { ...activity, type: "team-link", config: {} } as never,
      results: { type: "team-link", respondents: 1, entries } as never,
    });
    renderPage();
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(within(panel).queryAllByRole("link")).toHaveLength(0);
    expect(within(panel).getByRole("img", { name: "Código QR de la entrega de Jade" })).toBeTruthy();
  });
  it("en vivo con escala adjunta el baseline de la instantánea y pasa los equipos", () => {
    const sc = { id: "a1", type: "scale" as const, prompt: "¿Cuánto?", config: { min: 1, max: 3, step: 1, minLabel: "poco", maxLabel: "mucho", compareWith: "a0" }, resultMode: "distribution" as const, revealPolicy: "presenter-controlled" as const, allowUpdate: false, timeLimitSeconds: null };
    versionHook = { version: { title: "Demo", slides: [{ ...slides[1], interaction: sc }] }, error: null, retry: () => undefined };
    records = [rec("r1", { value: 3 })];
    const snapshot = { type: "scale", respondents: 9, distribution: { "1": 9, "2": 0, "3": 0 }, mean: 1, baseline: { respondents: 4, distribution: { "1": 4, "2": 0, "3": 0 }, mean: 1 } };
    show({
      resultsVisible: true,
      liveResults: true,
      teams,
      activity: { id: "a1", type: "scale", prompt: "¿Cuánto?", config: sc.config, resultMode: "distribution" } as never,
      results: snapshot as never,
    });
    renderPage();
    // Agregado local (1 respuesta) con la serie «Antes» de la instantánea.
    // En la comparación el recuento va en el texto accesible y la media en la línea «Media X (antes Y)».
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(within(panel).getByText("1 respuesta")).toBeTruthy();
    expect(within(panel).getByText("Media 3 (antes 1)")).toBeTruthy();
    expect(screen.getByText("Antes")).toBeTruthy();
  });
  it("muestra la tabla de puntos cuando state.scoreboard existe", () => {
    show({
      currentSlideId: "s1",
      horizontalIndex: 0,
      activityId: null,
      activityPhase: "none",
      activity: null,
      teams,
      slide: { title: "Tabla de puntos", layout: "content", kicker: null, phone: null, geeky: null },
      scoreboard: { individuals: [{ name: "Ana", points: 30 }], teams: [{ teamId: "t1", average: 30, members: 1 }], maxPoints: 30 },
    });
    renderPage();
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(panel.getAttribute("data-variant")).toBe("wide");
    expect(screen.getByRole("heading", { level: 2, name: "Tabla de puntos" })).toBeTruthy();
    expect(screen.getByText("Mejores puntajes")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Equipo 1 · Jaguares")).toBeTruthy();
  });
  it("franja «Equipos formados» solo cuando los equipos se forman con la página abierta y durante 20 s", () => {
    vi.useFakeTimers();
    show({ teams: null });
    const { rerender } = renderPage();
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeNull();
    show({ teams });
    rerender(tree());
    expect(screen.getByRole("status").textContent).toBe("Equipos formados: mira tu teléfono");
    act(() => vi.advanceTimersByTime(19_000));
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeTruthy();
    act(() => vi.advanceTimersByTime(1_500));
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeNull();
  });
  it("sin franja si la página carga con los equipos ya formados", () => {
    show({ teams });
    renderPage();
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeNull();
  });
  it("ended muestra Gracias", () => {
    show({ status: "ended" });
    renderPage();
    expect(screen.getByText("Gracias")).toBeTruthy();
  });
  it("sesión cargada pero inexistente muestra «La sesión ya no existe»", () => {
    sessionHook = { session: null, loaded: true, error: null, retry: () => undefined };
    renderPage();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
  });
  it("FORBIDDEN muestra aviso de cuenta", () => {
    sessionHook = { session: null, error: new AppError("FORBIDDEN"), retry: () => undefined };
    renderPage();
    expect(screen.getByText("Abre el proyector con la cuenta del presentador")).toBeTruthy();
  });
  it("otros errores muestran banner y Reintentar", () => {
    const retry = vi.fn();
    versionHook = { version: null, error: new AppError("UNAVAILABLE"), retry };
    renderPage();
    expect(screen.getByRole("alert")).toBeTruthy();
    screen.getByRole("button", { name: "Reintentar" }).click();
    expect(retry).toHaveBeenCalled();
  });
  it("texto libre en vivo: el texto pendiente no está en el DOM y el aprobado sí", () => {
    const ft = { id: "a1", type: "free-text" as const, prompt: "¿Algo?", config: { maxLength: 200 }, resultMode: "text-list" as const, revealPolicy: "presenter-controlled" as const, allowUpdate: false, timeLimitSeconds: null };
    versionHook = { version: { title: "Demo", slides: [{ ...slides[1], interaction: ft }] }, error: null, retry: () => undefined };
    records = [rec("r1", { text: "texto aprobado" }, "approved"), rec("r2", { text: "texto pendiente" }, "pending")];
    show({
      resultsVisible: true,
      liveResults: true,
      activity: { id: "a1", type: "free-text", prompt: "¿Algo?", config: ft.config, resultMode: "text-list" } as never,
      results: { type: "free-text", respondents: 0, approvedCount: 0, items: [] } as never,
    });
    renderPage();
    expect(screen.getByText("texto aprobado")).toBeTruthy();
    expect(screen.queryByText("texto pendiente")).toBeNull();
  });
  it("el cronómetro es un chip propio fuera de la tarjeta de resultados (lateral y ancho)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ resultsVisible: true, liveResults: false, results: published as never, timer: { endsAtMs: 1_000_000 + 60_000, totalSec: 60 } });
    const { rerender } = renderPage();
    const chip = document.querySelector("[data-clock-chip]")!;
    expect(chip.contains(screen.getByRole("timer"))).toBe(true);
    expect(screen.getByRole("timer").closest("aside")).toBeNull();

    show({
      resultsVisible: true,
      liveResults: false,
      timer: { endsAtMs: 1_000_000 + 60_000, totalSec: 60 },
      activity: { ...activity, type: "word-cloud", config: {} } as never,
      results: { type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "ia", count: 1 }] } as never,
    });
    rerender(tree());
    expect(screen.getByRole("complementary", { name: "Resultados" }).getAttribute("data-variant")).toBe("wide");
    expect(screen.getByRole("timer").closest("aside")).toBeNull();
    expect(document.querySelector("[data-clock-chip]")!.contains(screen.getByRole("timer"))).toBe(true);
  });
  it("los paneles fijan un tamaño base grande que escala con la pantalla y el ancho amplía la nube", () => {
    show({ resultsVisible: true, liveResults: false, results: published as never });
    const { rerender } = renderPage();
    expect(screen.getByRole("complementary", { name: "Resultados" }).className).toMatch(/text-\[clamp\([^)]*vw[^)]*\)\]/);
    show({
      resultsVisible: true,
      liveResults: false,
      activity: { ...activity, type: "word-cloud", config: {} } as never,
      results: { type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "ia", count: 1 }] } as never,
    });
    rerender(tree());
    const wide = screen.getByRole("complementary", { name: "Resultados" });
    expect(wide.className).toMatch(/text-\[clamp\([^)]*vw[^)]*\)\]/);
    expect(wide.style.getPropertyValue("--cloud-max")).not.toBe("");
  });
  it("el panel lateral queda centrado en vertical en su columna, con la ficha del reloj arriba (V-proyector-5)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ resultsVisible: true, liveResults: false, results: published as never });
    const { rerender } = renderPage();
    const aside = screen.getByRole("complementary", { name: "Resultados" });
    const room = aside.parentElement!;
    for (const c of ["flex", "flex-col", "justify-center", "flex-1", "min-h-0", "w-full"]) expect(room.className.split(/\s+/)).toContain(c);
    // con reloj, la ficha va encima de la columna centrada, fuera de ella
    show({ resultsVisible: true, liveResults: false, results: published as never, timer: { endsAtMs: 1_000_000 + 60_000, totalSec: 60 } });
    rerender(tree());
    const chip = document.querySelector("[data-clock-chip]")!;
    const column = screen.getByRole("complementary", { name: "Resultados" }).parentElement!;
    expect(column.contains(chip)).toBe(false);
    expect(chip.parentElement).toBe(column.parentElement);
    expect(chip.compareDocumentPosition(column) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("si las filas no caben, el panel lateral encoge su letra hasta caber en el alto (C6); si caben, no la toca", () => {
    restores.push(installResizeObserver().restore);
    const heights = { room: 700, aside: 1000, inner: 960 };
    const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.firstElementChild?.tagName === "ASIDE" ? heights.room : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        if (this.tagName === "ASIDE") return heights.aside;
        return this.hasAttribute("data-fit") ? heights.inner : 0;
      },
    });
    restores.push(() => {
      // jsdom los define en Element.prototype: se quita la sombra puesta en HTMLElement.prototype
      for (const [name, previous] of [["clientHeight", client], ["scrollHeight", scroll]] as const) {
        if (previous) Object.defineProperty(HTMLElement.prototype, name, previous);
        else Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    });
    const eight = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, name: `Nombre ${i + 1}`, mission: "m" }));
    const vote = { ...activity, id: "a1", type: "team-vote", prompt: "¿Qué propuesta te gustó más?", config: {} } as never;
    const votes = { type: "team-vote", respondents: 8, counts: Object.fromEntries(eight.map((t) => [t.id, 1])) } as never;
    show({ teams: eight, resultsVisible: true, liveResults: false, activity: vote, results: votes });
    renderPage();
    const aside = screen.getByRole("complementary", { name: "Resultados" });
    const inner = aside.querySelector<HTMLElement>("[data-fit]")!;
    // el título y las filas escalan juntos; el aside conserva su base en vw
    expect(inner.contains(screen.getByRole("heading", { level: 2 }))).toBe(true);
    expect(within(inner).getByText("Equipo 8 · Nombre 8")).toBeTruthy();
    const scale = Number.parseFloat(inner.style.fontSize);
    expect(inner.style.fontSize.endsWith("em")).toBe(true);
    // (700 − 40 de relleno) / 960 × 0.98 ≈ 0.674
    expect(scale).toBeGreaterThan(0.6);
    expect(scale).toBeLessThan(0.7);
    cleanup();

    // con sitio de sobra no hay estilo en línea: manda la clase del panel
    Object.assign(heights, { aside: 520, inner: 480 });
    show({ resultsVisible: true, liveResults: false, results: published as never });
    renderPage();
    expect(screen.getByRole("complementary", { name: "Resultados" }).querySelector<HTMLElement>("[data-fit]")!.style.fontSize).toBe("");
  });
  it("la tabla de puntos parte de la base de 38 px, encoge hasta caber en el alto (C5) y se alinea arriba (V-proyector-8)", () => {
    restores.push(installResizeObserver().restore);
    const heights = { body: 500, inner: 800 };
    const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.firstElementChild?.hasAttribute("data-fit") ? heights.body : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute("data-fit") ? heights.inner : 0;
      },
    });
    restores.push(() => {
      // jsdom los define en Element.prototype: se quita la sombra puesta en HTMLElement.prototype
      for (const [name, previous] of [["clientHeight", client], ["scrollHeight", scroll]] as const) {
        if (previous) Object.defineProperty(HTMLElement.prototype, name, previous);
        else Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    });
    show(withBoard);
    renderPage();
    const inner = screen.getByRole("complementary", { name: "Resultados" }).querySelector<HTMLElement>("[data-fit]")!;
    expect(inner.contains(screen.getByText("Mejores puntajes"))).toBe(true);
    // base: 0.826em del panel ancho (46 px → 38 px a 1920, la base a la que está medida la tabla)
    expect(inner.className.split(/\s+/)).toContain("text-[0.826em]");
    // 800 px a 0.826em no caben en 500: baja a ≈ 500 / (800 / 0.826) × 0.98 ≈ 0.506
    const scale = Number.parseFloat(inner.style.fontSize);
    expect(scale).toBeGreaterThan(0.45);
    expect(scale).toBeLessThan(0.55);
    const body = inner.parentElement!;
    expect(body.className).toContain("[align-content:start]");
    expect(body.className).not.toContain("safe_center");
    cleanup();

    Object.assign(heights, { inner: 300 });
    show(withBoard);
    renderPage();
    expect(screen.getByRole("complementary", { name: "Resultados" }).querySelector<HTMLElement>("[data-fit]")!.style.fontSize).toBe("");
  });
  it("la raíz en vivo dice qué panel hay en data-panel: none, side, wide o scoreboard", () => {
    show({ ...intro });
    const { rerender } = renderPage();
    expect(liveRoot()!.getAttribute("data-panel")).toBe("none");
    show({ resultsVisible: true, liveResults: false, results: published as never });
    rerender(tree());
    expect(liveRoot()!.getAttribute("data-panel")).toBe("side");
    show({
      resultsVisible: true,
      liveResults: false,
      activity: { ...activity, type: "word-cloud", config: {} } as never,
      results: { type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "ia", count: 1 }] } as never,
    });
    rerender(tree());
    expect(liveRoot()!.getAttribute("data-panel")).toBe("wide");
    show(withBoard);
    rerender(tree());
    expect(liveRoot()!.getAttribute("data-panel")).toBe("scoreboard");
  });
  it("la banda de puntos del tablero se apaga antes del texto del slide (spec 7.5, V-proyector-12)", () => {
    renderPage();
    const classes = liveRoot()!.className.split(/\s+/);
    expect(classes).toContain("board--left");
    // la banda de board--left (transparente al 40 %, unos 820 px) llegaba hasta detrás del texto; aquí, al 18 %
    expect(classes).toContain("[--board-mask:linear-gradient(100deg,black_0,transparent_18%)]");
  });
  it("la franja «Equipos formados» se va al cambiar de slide, sin esperar los 20 s (V-proyector-8)", () => {
    vi.useFakeTimers();
    show({ teams: null });
    const { rerender } = renderPage();
    show({ teams });
    rerender(tree());
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeTruthy();
    // mismo slide, otra revisión: sigue
    show({ teams, revision: 4 });
    rerender(tree());
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeTruthy();
    show({ ...intro, teams });
    rerender(tree());
    expect(screen.queryByText("Equipos formados: mira tu teléfono")).toBeNull();
  });
  it("sin panel, con reloj, el deck reserva a la derecha el ancho de la ficha: el slide no queda debajo (M10)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    show({ ...intro });
    const { rerender } = renderPage();
    const deckBox = () => screen.getByTestId("deck").parentElement!;
    expect(deckBox().className.split(/\s+/)).toContain("pe-[2vw]");
    show({ ...intro, timer: { endsAtMs: 1_000_000 + 600_000, totalSec: 600 } });
    rerender(tree());
    const classes = deckBox().className.split(/\s+/);
    expect(classes).not.toContain("pe-[2vw]");
    // ancho de «¡Tiempo!» (4.2 veces la cifra de 84 px a 1920) más el margen de la ficha
    expect(classes).toContain("pe-[calc(clamp(2.75rem,4.375vw,5.25rem)*4.2+3rem)]");
    // con panel la ficha va sobre el panel y el deck no reserva nada
    show({ resultsVisible: true, liveResults: false, results: published as never, timer: { endsAtMs: 1_000_000 + 600_000, totalSec: 600 } });
    rerender(tree());
    expect(deckBox().className.split(/\s+/)).toContain("pe-[2vw]");
  });
  it("contadores de la barra y de la sala de espera usan numerales", () => {
    records = [rec("r1", { optionIds: ["o1"] }), rec("r2", { optionIds: ["o2"] })];
    const { rerender } = renderPage();
    expect(screen.getByText("2 respuestas").className).toContain("numerals");
    connected = 3;
    show(lobby);
    rerender(tree());
    expect(screen.getByText("3 conectados").className).toContain("numerals");
  });
});

/*
 * Entrega 4: Geeky en su hueco, carril de reacciones, medidor del Aplausómetro, confeti y sistema «Tablero».
 * A Geeky se le comprueba por atributos y por pertenencia de su frase al banco, nunca por una frase literal.
 */
const intro = { currentSlideId: "s1", horizontalIndex: 0, activityId: null, activityPhase: "none", activity: null } as const;
const slideInfo = (geeky: { action: string; say: string | null } | null, title = "Intro") =>
  ({ title, layout: "content", kicker: null, phone: null, geeky }) as PublicState["slide"];
const board = { individuals: [{ name: "Ana", points: 30 }], teams: [{ teamId: "t1", average: 30, members: 1 }], maxPoints: 30 };
const withBoard = { ...intro, currentSlideId: "tabla", teams, slide: slideInfo(null, "Tabla de puntos"), scoreboard: board };
const geekys = () => [...document.querySelectorAll<HTMLElement>("[data-geeky]")];
/** El único Geeky de la pantalla. */
const geeky = () => {
  expect(geekys()).toHaveLength(1);
  return geekys()[0]!;
};
const balloon = () => document.querySelector<HTMLElement>("[data-geeky-balloon]");
const liveRoot = () => document.querySelector<HTMLElement>("[data-reactions]");
const connecting = () => {
  hookValue = { state: null, connection: "connecting", error: null, retry: () => undefined };
};

describe("ProjectorPage: Geeky, reacciones, Aplausómetro y «Tablero»", () => {
  it("conectando, sala de espera, fin, sesión borrada, cuenta equivocada y otro fallo: un solo [data-geeky][data-size=stage] con tech-network, greet, waving, shrug, idle (ánimo curious) y failed", () => {
    const expectStage = (action: string) => {
      expect(geeky().getAttribute("data-size")).toBe("stage");
      expect(geeky().getAttribute("data-action")).toBe(action);
      // decorativo: la caja va oculta a los lectores y no es una imagen
      expect(geeky().querySelector(".geeky-stage")!.getAttribute("aria-hidden")).toBe("true");
      expect(geeky().querySelector("img")).toBeNull();
    };

    connecting();
    renderPage();
    expectStage("tech-network");
    expect(screen.getByRole("status").textContent).toBe("Conectando…");
    expect(balloon()).toBeNull();
    cleanup();

    show(lobby);
    renderPage();
    expectStage("greet");
    expect(geeky().getAttribute("data-mood")).toBe("happy");
    // en la sala de espera sí habla: su frase es una de las del momento, en un globo decorativo
    expect(GEEKY_LINES.projectorLobby as readonly string[]).toContain(balloon()!.textContent);
    expect(balloon()!.getAttribute("aria-hidden")).toBe("true");
    cleanup();

    show({ status: "ended" });
    renderPage();
    expectStage("waving");
    expect(geeky().getAttribute("data-mood")).toBe("love");
    expect(balloon()).toBeNull();
    cleanup();

    hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry: () => undefined };
    renderPage();
    expectStage("shrug");
    expect(screen.getByRole("status").textContent).toBe("La sesión ya no existe");
    expect(balloon()).toBeNull();
    cleanup();

    show();
    sessionHook = { session: null, error: new AppError("FORBIDDEN"), retry: () => undefined };
    renderPage();
    expectStage("idle");
    expect(geeky().getAttribute("data-mood")).toBe("curious");
    expect(balloon()).toBeNull();
    cleanup();

    sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
    versionHook = { version: null, error: new AppError("UNAVAILABLE"), retry: () => undefined };
    renderPage();
    expectStage("failed");
    // sobre el aviso, nunca dentro
    const alert = screen.getByRole("alert");
    expect(alert.querySelector("[data-geeky]")).toBeNull();
    expect(geeky().compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(balloon()).toBeNull();
  });
  it("la sala de espera sin documento de sesión es la pantalla «Conectando…» con el mismo Geeky", () => {
    connecting();
    sessionHook = { session: null, loaded: false, error: null, retry: () => undefined };
    const { rerender } = renderPage();
    const first = geeky();
    expect(first.getAttribute("data-action")).toBe("tech-network");

    // Llega el estado (sala de espera) antes que el documento de sesión: misma pantalla, mismo nodo.
    show(lobby);
    rerender(tree());
    expect(screen.getByRole("status").textContent).toBe("Conectando…");
    expect(geeky()).toBe(first);
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().getAttribute("data-action")).toBe("tech-network");
    expect(document.querySelector("main")).toBeNull();
    expect(screen.queryByAltText(/Código QR/)).toBeNull();

    // Con el documento de sesión aparece la sala de espera y Geeky saluda.
    sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
    rerender(tree());
    expect(document.querySelector("main")).not.toBeNull();
    expect(screen.queryByText("Conectando…")).toBeNull();
    expect(geeky().getAttribute("data-action")).toBe("greet");
  });
  it("en vivo en jsdom (margen 0) Geeky va en la barra con data-size=md y sin globo; con tabla de puntos, en la cabecera del panel", () => {
    const { rerender } = renderPage();
    expect(geeky().getAttribute("data-size")).toBe("md");
    expect(geeky().closest("footer")).not.toBeNull();
    expect(balloon()).toBeNull();
    // entre el texto de unión y el QR
    const qr = screen.getByAltText(/Código QR/);
    expect(geeky().compareDocumentPosition(qr) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(byWholeText(joinSentence())).compareDocumentPosition(geeky()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    show(withBoard);
    rerender(tree());
    expect(geeky().getAttribute("data-size")).toBe("md");
    expect(geeky().closest("footer")).toBeNull();
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(panel.contains(geeky())).toBe(true);
    const heading = screen.getByRole("heading", { level: 2, name: "Tabla de puntos" });
    // en la cabecera, a la derecha del título, fuera del cuerpo de la tabla y de cualquier recorte
    expect(heading.parentElement!.contains(geeky())).toBe(true);
    expect(heading.compareDocumentPosition(geeky()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Mejores puntajes").closest("section")!.contains(geeky())).toBe(false);
    for (let el: HTMLElement | null = geeky().parentElement; el && el !== panel.parentElement; el = el.parentElement) {
      expect(el.className).not.toMatch(/overflow-(y-)?(auto|hidden|clip)/);
    }
    expect(balloon()).toBeNull();
  });
  it("con margen de 152 px o más Geeky va en el margen del slide con data-size=stage, globo arriba y su tamaño sale del margen", async () => {
    const resize = installResizeObserver();
    restores.push(resize.restore);
    const original = Element.prototype.getBoundingClientRect;
    const rect = (right: number) => ({ x: 0, y: 0, left: 0, top: 0, right, bottom: 700, width: right, height: 700, toJSON: () => ({}) }) as DOMRect;
    let slidesRight = 1050;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("slides")) return rect(slidesRight);
      if (this.querySelector(":scope > .reveal")) return rect(1280);
      return original.call(this);
    };
    restores.push(() => {
      Element.prototype.getBoundingClientRect = original;
    });
    const frame = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 60))));

    show({ ...intro, slide: slideInfo(null) });
    const { rerender } = renderPage();
    await frame();
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().closest("footer")).toBeNull();
    const slot = geeky().parentElement!;
    // dentro del contenedor del deck, fuera de Reveal, pegado al margen derecho y sin capturar el puntero
    expect(slot.parentElement!.querySelector(":scope > .reveal")).not.toBeNull();
    expect(geeky().closest(".reveal")).toBeNull();
    expect(slot.className).toContain("absolute");
    expect(slot.className).toContain("right-0");
    expect(slot.className).toContain("pointer-events-none");
    expect(slot.style.width).toBe("230px");
    // V-proyector-3: el globo no toca el borde físico (sobrebarrido) y no parte la frase en líneas de dos palabras
    expect(slot.className.split(/\s+/)).toContain("pe-[2vw]");
    for (const c of ["max-w-full", "[&_.geeky-balloon]:text-balance", "[&_.geeky-balloon]:text-[clamp(1.25rem,1.8vw,2.5rem)]"]) expect(geeky().className.split(/\s+/)).toContain(c);
    // --geeky-stage = min(margen − 24 px, tope): 16rem en `content`
    expect(slot.style.getPropertyValue("--geeky-stage")).toBe("min(206px, 16rem)");
    expect(balloon()!.className).toContain("geeky-balloon--above");

    // en portada, separador y frase el tope sube a 22.5rem
    for (const layout of ["title", "section", "statement"] as const) {
      show({ ...intro, slide: { ...slideInfo(null)!, layout } });
      rerender(tree());
      expect(geeky().parentElement!.style.getPropertyValue("--geeky-stage"), layout).toBe("min(206px, 22.5rem)");
    }

    // Se abre un panel lateral: el deck se encoge, ya no cabe y Geeky pasa a la barra.
    slidesRight = 1270;
    show({ resultsVisible: true, liveResults: false, results: published as never });
    rerender(tree());
    await frame();
    expect(geeky().getAttribute("data-size")).toBe("md");
    expect(geeky().closest("footer")).not.toBeNull();

    cleanup();

    // Con el panel abierto (Geeky en la barra) se pasa a un slide con `geeky`: el panel se cierra a la vez y el
    // margen se mide un fotograma después. La señal, nacida ya con el layout libre, sube al margen en cuanto
    // llega la medida, con su frase.
    show({ resultsVisible: true, liveResults: false, results: published as never });
    const next = renderPage();
    await frame();
    expect(geeky().closest("footer")).not.toBeNull();
    slidesRight = 1050;
    show({ ...intro, currentSlideId: "s3", slide: slideInfo({ action: "idea", say: "Una idea para el deck" }) });
    next.rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("idea");
    expect(geeky().closest("footer")).not.toBeNull();
    // el deck recupera su ancho: el navegador avisa al ResizeObserver
    act(() => resize.notify());
    await frame();
    expect(geeky().getAttribute("data-action")).toBe("idea");
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(balloon()!.textContent).toBe("Una idea para el deck");
    expect(balloon()!.getAttribute("aria-hidden")).toBe("true");
    // el `say` es un nodo de texto: nunca marcado
    expect(balloon()!.children).toHaveLength(0);
  });
  it("al empezar la sesión, la señal del primer slide suena en el margen aunque el deck se mida después", async () => {
    restores.push(installResizeObserver().restore);
    const original = Element.prototype.getBoundingClientRect;
    const rect = (right: number) => ({ x: 0, y: 0, left: 0, top: 0, right, bottom: 700, width: right, height: 700, toJSON: () => ({}) }) as DOMRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("slides")) return rect(1050);
      if (this.querySelector(":scope > .reveal")) return rect(1280);
      return original.call(this);
    };
    restores.push(() => {
      Element.prototype.getBoundingClientRect = original;
    });
    show(lobby);
    const { rerender } = renderPage();
    expect(geeky().getAttribute("data-action")).toBe("greet");
    show({ ...intro, slide: { ...slideInfo({ action: "waving", say: "Hola a toda la sala" })!, layout: "title" } });
    rerender(tree());
    // recién montada la vista en vivo aún no hay medida: Geeky empieza en la barra…
    expect(geeky().getAttribute("data-action")).toBe("waving");
    expect(geeky().closest("footer")).not.toBeNull();
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 60))));
    // …y en cuanto se mide el margen, la misma señal suena allí, con su frase.
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().getAttribute("data-action")).toBe("waving");
    expect(balloon()!.textContent).toBe("Hola a toda la sala");
    expect(geeky().parentElement!.style.getPropertyValue("--geeky-stage")).toBe("min(206px, 22.5rem)");
  });
  it("una frase que no llegó a verse en la barra no aparece después, cuando Geeky vuelve al margen en reposo", () => {
    vi.useFakeTimers();
    const resize = installResizeObserver();
    restores.push(resize.restore);
    const original = Element.prototype.getBoundingClientRect;
    const rect = (right: number) => ({ x: 0, y: 0, left: 0, top: 0, right, bottom: 700, width: right, height: 700, toJSON: () => ({}) }) as DOMRect;
    // Con un panel lateral el deck se encoge y el margen no alcanza.
    let slidesRight = 1270;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("slides")) return rect(slidesRight);
      if (this.querySelector(":scope > .reveal")) return rect(1280);
      return original.call(this);
    };
    restores.push(() => {
      Element.prototype.getBoundingClientRect = original;
    });
    /** El navegador avisa del nuevo tamaño y pasa el fotograma de la medida. */
    const measured = () => {
      act(() => resize.notify());
      act(() => vi.advanceTimersByTime(50));
    };
    const balloonText = () => balloon()?.textContent ?? "";

    // Resultados a la vista y el cronómetro a punto de vencer: Geeky está en la barra, sin globo.
    show({ resultsVisible: true, liveResults: false, results: published as never, timer: { endsAtMs: Date.now() + 2000, totalSec: 60 } });
    const { rerender } = renderPage();
    measured();
    expect(geeky().closest("footer")).not.toBeNull();
    act(() => vi.advanceTimersByTime(2000));
    expect(geeky().getAttribute("data-action")).toBe("surprised");
    expect(balloon()).toBeNull();
    act(() => vi.advanceTimersByTime(6000));
    expect(geeky().getAttribute("data-action")).toBe("idle");

    // Otro slide, sin reloj ni panel: Geeky vuelve al margen en reposo y la frase del reloj vencido se perdió.
    slidesRight = 1050;
    show({ ...intro, slide: slideInfo(null) });
    rerender(tree());
    measured();
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().getAttribute("data-action")).toBe("idle");
    expect(balloonText()).toBe("");
    expect(balloon()!.getAttribute("data-visible")).toBe("false");

    // Una señal nueva vuelve a hablar.
    show({ ...intro, currentSlideId: "s3", slide: slideInfo({ action: "idea", say: "Una idea para el deck" }) });
    rerender(tree());
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().getAttribute("data-action")).toBe("idea");
    expect(balloonText()).toBe("Una idea para el deck");
    expect(balloon()!.getAttribute("data-visible")).toBe("true");
    // …y se calla sola: frase fuera y Geeky en reposo.
    act(() => vi.advanceTimersByTime(8000));
    expect(geeky().getAttribute("data-action")).toBe("idle");
    expect(balloonText()).toBe("");

    // Una frase ya dicha tampoco se repite si Geeky sale del margen y vuelve sin señal nueva (la ventana se estrecha y se ensancha).
    slidesRight = 1270;
    measured();
    expect(geeky().closest("footer")).not.toBeNull();
    slidesRight = 1050;
    measured();
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(balloonText()).toBe("");
    expect(balloon()!.getAttribute("data-visible")).toBe("false");
  });
  it("en el Aplausómetro Geeky escucha en la franja del medidor y dice su frase; al quitar el medidor no la repite en el margen", () => {
    vi.useFakeTimers();
    const resize = installResizeObserver();
    restores.push(resize.restore);
    const original = Element.prototype.getBoundingClientRect;
    const rect = (right: number) => ({ x: 0, y: 0, left: 0, top: 0, right, bottom: 700, width: right, height: 700, toJSON: () => ({}) }) as DOMRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("slides")) return rect(1050);
      if (this.querySelector(":scope > .reveal")) return rect(1280);
      return original.call(this);
    };
    restores.push(() => {
      Element.prototype.getBoundingClientRect = original;
    });

    show({ ...intro, slide: slideInfo(null) });
    const { rerender } = renderPage();
    act(() => vi.advanceTimersByTime(50));
    expect(geeky().getAttribute("data-size")).toBe("stage");

    // Empieza una ronda: Geeky pasa a la franja del medidor (M29, V-proyector-13), a la izquierda del título, y habla.
    meterValue = { level: 10, peak: 10, running: true };
    show({ ...intro, slide: slideInfo(null), cheer: { id: 9, endsAtMs: Date.now() + 20_000, totalSec: 20 } });
    rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("listen");
    const meter = screen.getByRole("meter", { name: "Aplausómetro" });
    expect(meter.contains(geeky())).toBe(true);
    expect(geeky().closest("footer")).toBeNull();
    expect(geeky().getAttribute("data-size")).toBe("md");
    expect(geeky().compareDocumentPosition(within(meter).getByText("Aplausómetro")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(GEEKY_LINES.projectorCheer as readonly string[]).toContain(balloon()!.textContent);
    expect(balloon()!.className).toContain("geeky-balloon--end");
    expect(balloon()!.getAttribute("aria-hidden")).toBe("true");
    act(() => vi.advanceTimersByTime(6000));
    expect(geeky().getAttribute("data-action")).toBe("idle");

    // «Quitar medidor» con la ronda en curso: Geeky vuelve al margen callado.
    meterValue = null;
    show({ ...intro, slide: slideInfo(null) });
    rerender(tree());
    act(() => vi.advanceTimersByTime(50));
    expect(geeky().getAttribute("data-size")).toBe("stage");
    expect(geeky().getAttribute("data-action")).toBe("idle");
    expect(balloon()!.textContent).toBe("");
    expect(balloon()!.getAttribute("data-visible")).toBe("false");
  });
  it("Geeky nunca lleva role=img ni role=status, y sigue habiendo un solo role=status con la franja de equipos", () => {
    vi.useFakeTimers();
    show({ teams: null });
    const { rerender } = renderPage();
    show({ teams });
    rerender(tree());
    // equipos formados: Geeky reacciona en la barra (la utilería no cabe en `md`: asiente)
    expect(geeky().getAttribute("data-action")).toBe("nod");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("Equipos formados: mira tu teléfono");
    expect(screen.getByRole("status").querySelector("[data-geeky]")).toBeNull();
    expect(geeky().querySelector("[role]")).toBeNull();
    expect(geeky().getAttribute("role")).toBeNull();
    expect(geeky().querySelector("[aria-live]")).toBeNull();
    cleanup();

    for (const prepare of [() => show(lobby), () => show({ status: "ended" }), connecting]) {
      prepare();
      renderPage();
      expect(geeky().querySelector("[role]")).toBeNull();
      expect(geeky().getAttribute("role")).toBeNull();
      // el logo es la única imagen con nombre además del QR
      for (const img of screen.queryAllByRole("img")) expect(geeky().contains(img)).toBe(false);
      cleanup();
    }
  });
  it("un slide con geeky hace que data-action sea su acción; en un slide de tabla se ignora; un id desconocido no da señal", () => {
    show({ ...intro, slide: slideInfo(null) });
    const first = renderPage();
    expect(geeky().getAttribute("data-action")).toBe("idle");
    show({ ...intro, currentSlideId: "s3", slide: slideInfo({ action: "idea", say: "Una idea para el deck" }) });
    first.rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("idea");
    // en la barra no hay globo: el `say` no se pinta en ningún sitio
    expect(document.body.textContent).not.toContain("Una idea para el deck");
    cleanup();

    // Slide de tabla con `geeky`: manda la señal de la tabla (hay puntos: celebra), no la del slide.
    show({ ...intro, teams, slide: slideInfo(null) });
    const second = renderPage();
    show({ ...withBoard, slide: slideInfo({ action: "yawn", say: null }, "Tabla de puntos") });
    second.rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("celebrate");
    cleanup();

    // Un id que este bundle no conoce (deck importado con uno más nuevo) no da señal ni rompe nada.
    show({ ...intro, slide: slideInfo(null) });
    const third = renderPage();
    show({ ...intro, currentSlideId: "s5", slide: slideInfo({ action: "moonwalk", say: "Texto" }) });
    third.rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("idle");
    expect(screen.getByTestId("deck")).toBeTruthy();
    cleanup();

    // Cargar la página en un slide con `geeky` no es un evento: la primera instantánea no anuncia nada.
    show({ ...intro, slide: slideInfo({ action: "idea", say: null }) });
    renderPage();
    expect(geeky().getAttribute("data-action")).toBe("idle");
  });
  it("sala de espera: logo GuateGeeks en línea, «Apunta la cámara de tu teléfono», el conteo viene de usePresenceCount de la página y Lobby no lo llama", () => {
    connected = 7;
    show(lobby);
    const { rerender } = renderPage();
    const logo = screen.getByRole("img", { name: "GuateGeeks" });
    expect(logo.tagName.toLowerCase()).toBe("svg");
    // una sola imagen de verdad: el QR, con su loseta y sus dos bloques detrás
    expect(document.querySelectorAll("img")).toHaveLength(1);
    const qr = screen.getByAltText(/Código QR/);
    const stack = qr.parentElement!;
    expect(stack.className).toContain("relative");
    expect(stack.className).toContain("isolate");
    expect(stack.className).not.toMatch(/\bbg-/);
    expect(stack.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    expect(screen.getByText("Apunta la cámara de tu teléfono")).toBeTruthy();
    expect(screen.getByText("7 conectados")).toBeTruthy();

    // la página es la única que escucha la presencia (un oyente por pestaña): una llamada por pintado, no dos
    usePresenceCount.mockClear();
    rerender(tree());
    expect(usePresenceCount).toHaveBeenCalledTimes(1);
    expect(usePresenceCount).toHaveBeenCalledWith("S1");
    connected = 8;
    rerender(tree());
    expect(screen.getByText("8 conectados")).toBeTruthy();
    expect(screen.queryByText("7 conectados")).toBeNull();

    // <main> propio, el último de la página, con el código y el conteo dentro; Geeky al pie, con globo al lado
    const mains = document.querySelectorAll("main");
    const main = mains[mains.length - 1]!;
    expect(main.contains(screen.getByText("ABC123"))).toBe(true);
    expect(main.contains(screen.getByText("8 conectados"))).toBe(true);
    expect(main.contains(geeky())).toBe(true);
    expect(balloon()!.className).toContain("geeky-balloon--end");
    // el código va en teclas que caen escalonadas, una vez
    const keys = [...main.querySelectorAll<HTMLElement>("[data-join-key]")];
    expect(keys.map((key) => key.textContent).join("")).toBe("ABC123");
    keys.forEach((key, i) => {
      expect(key.className).toContain("motion-safe:animate-drop-in");
      expect(key.className).toContain("motion-safe:stagger");
      expect(key.style.getPropertyValue("--i")).toBe(String(i));
    });
    expect(keys[0]!.parentElement!.getAttribute("aria-hidden")).toBe("true");
    cleanup();

    // Lobby por sí solo no escucha nada: pinta el número que le dan.
    usePresenceCount.mockClear();
    render(<Lobby title="Demo" url={joinUrl("ABC123")} code="ABC123" timer={null} connected={3} />);
    expect(usePresenceCount).not.toHaveBeenCalled();
    expect(screen.getByText("3 conectados")).toBeTruthy();
    expect(document.querySelector("[data-geeky]")).toBeNull();
  });
  it("fin: «Gracias» entero en su h1, título y logo; en vivo no hay logo", () => {
    show({ status: "ended" });
    renderPage();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Gracias");
    expect(heading.childNodes).toHaveLength(1);
    expect(screen.getByText("Demo")).toBeTruthy();
    const logo = screen.getByRole("img", { name: "GuateGeeks" });
    expect(logo.tagName.toLowerCase()).toBe("svg");
    expect(document.querySelector("img")).toBeNull();
    // Geeky sobre la palabra; dos bloques de escenografía
    expect(geeky().compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    // sin barra de unión, deck ni carril
    expect(screen.queryByTestId("deck")).toBeNull();
    expect(screen.queryByText(byWholeText(joinSentence()))).toBeNull();
    cleanup();

    show();
    renderPage();
    expect(screen.queryByRole("img", { name: "GuateGeeks" })).toBeNull();
    expect(document.querySelector("[data-scenery]")).toBeNull();
  });
  it("data-reactions=on con reacciones activas y off si están apagadas; el carril solo existe en vivo", () => {
    const { rerender } = renderPage();
    expect(liveRoot()!.getAttribute("data-reactions")).toBe("on");
    expect(liveRoot()!.className).toContain("projector-root");
    const lane = document.querySelector("[data-reaction-lane]")!;
    expect(lane.getAttribute("aria-hidden")).toBe("true");
    expect(liveRoot()!.contains(lane)).toBe(true);
    // el carril está reservado: el deck se aparta y nada lo ocupa
    const deckArea = screen.getByTestId("deck").parentElement!;
    expect(deckArea.className).toContain("group-data-[reactions=on]/live:ps-(--reaction-lane)");

    show({ reactionsEnabled: false });
    rerender(tree());
    expect(liveRoot()!.getAttribute("data-reactions")).toBe("off");
    // el carril sigue montado (los discos que flotan terminan), pero ya no escucha
    expect(document.querySelector("[data-reaction-lane]")).not.toBeNull();

    // panel ancho: el mismo desplazamiento a la izquierda, solo con reacciones
    show({
      resultsVisible: true,
      liveResults: false,
      activity: { ...activity, type: "word-cloud", config: {} } as never,
      results: { type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "ia", count: 1 }] } as never,
    });
    rerender(tree());
    expect(screen.getByRole("complementary", { name: "Resultados" }).parentElement!.className).toContain("group-data-[reactions=on]/live:left-(--reaction-lane)");
    cleanup();

    // un estado público antiguo no trae el campo: cuenta como encendidas
    const old = { ...base } as Record<string, unknown>;
    delete old["reactionsEnabled"];
    hookValue = { state: old as unknown as PublicState, connection: "live", error: null, retry: () => undefined };
    renderPage();
    expect(liveRoot()!.getAttribute("data-reactions")).toBe("on");
    cleanup();

    for (const prepare of [() => show(lobby), () => show({ status: "ended" }), connecting]) {
      prepare();
      renderPage();
      expect(liveRoot()).toBeNull();
      expect(document.querySelector("[data-reaction-lane]")).toBeNull();
      cleanup();
    }
  });
  it("ReactionLane recibe active=false con las reacciones apagadas y no se monta en la sala de espera ni al terminar", () => {
    const { rerender } = renderPage();
    expect(stream.calls.at(-1)).toEqual({ sessionId: "S1", active: true });
    show({ reactionsEnabled: false });
    rerender(tree());
    expect(stream.calls.at(-1)).toEqual({ sessionId: "S1", active: false });
    cleanup();

    for (const prepare of [() => show(lobby), () => show({ ...lobby, reactionsEnabled: true }), () => show({ status: "ended" }), connecting]) {
      stream.calls = [];
      prepare();
      renderPage();
      expect(stream.calls).toEqual([]);
      cleanup();
    }
    // el proyector nunca monta nada del estado rápido
    show();
    renderPage();
    expect(document.querySelector("[aria-pressed]")).toBeNull();
  });
  it("con cheer en el estado hay medidor con los valores de useCheerMeter y Geeky pasa a su franja; sin cheer no hay medidor", () => {
    connected = 31;
    show(withBoard);
    const { rerender } = renderPage();
    expect(screen.queryByRole("meter")).toBeNull();
    expect(useCheerMeter).toHaveBeenLastCalledWith("S1", null, 31);
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(panel.contains(geeky())).toBe(true);

    const cheer = { id: 9, endsAtMs: Date.now() + 8000, totalSec: 10 };
    meterValue = { level: 40, peak: 70, running: true };
    show({ ...withBoard, cheer });
    rerender(tree());
    expect(useCheerMeter).toHaveBeenLastCalledWith("S1", cheer, 31);
    const meter = screen.getByRole("meter", { name: "Aplausómetro" });
    expect(meter.getAttribute("aria-valuenow")).toBe("40");
    expect(meter.getAttribute("data-peak")).toBe("70");
    expect(meter.getAttribute("data-running")).toBe("true");
    expect(meter.querySelectorAll("[data-cell]")).toHaveLength(24);
    expect(within(meter).getByText("Quedan 8 s")).toBeTruthy();
    // sobre la barra de unión, dentro del área en vivo y encima del panel, que sigue en pantalla
    expect(liveRoot()!.contains(meter)).toBe(true);
    expect(meter.closest("footer")).toBeNull();
    expect(screen.getByRole("complementary", { name: "Resultados" })).toBeTruthy();
    // con medidor Geeky va en la franja del medidor (ni en la barra ni en la cabecera de la tabla)
    expect(meter.contains(geeky())).toBe(true);
    expect(geeky().closest("footer")).toBeNull();
    expect(panel.contains(geeky())).toBe(false);
    expect(geeky().getAttribute("data-size")).toBe("md");

    // ronda terminada: el medidor sigue con su pico hasta que el presentador lo quita
    meterValue = { level: 0, peak: 70, running: false };
    show({ ...withBoard, cheer: { ...cheer, endsAtMs: Date.now() - 1 } });
    rerender(tree());
    expect(screen.getByRole("meter").getAttribute("data-running")).toBe("false");
    expect(within(screen.getByRole("meter")).getByText("Ronda terminada")).toBeTruthy();
    expect(within(screen.getByRole("meter")).getByText("Pico de esta ronda: 70")).toBeTruthy();

    show(withBoard);
    rerender(tree());
    expect(screen.queryByRole("meter")).toBeNull();
    cleanup();

    // fuera de la vista en vivo no se escucha ningún aplauso, aunque el estado traiga la marca
    for (const prepare of [() => show({ ...lobby, cheer }), () => show({ status: "ended", cheer })]) {
      useCheerMeter.mockClear();
      prepare();
      renderPage();
      expect(screen.queryByRole("meter")).toBeNull();
      for (const call of useCheerMeter.mock.calls) expect(call[1]).toBeNull();
      cleanup();
    }
  });
  it("confeti de 48 piezas al llegar effect con la página abierta; no al cargar con él", () => {
    vi.useFakeTimers();
    show(intro);
    const { rerender } = renderPage();
    expect(document.querySelector("[data-effect]")).toBeNull();
    show({ ...intro, effect: { id: 12, kind: "confetti", atMs: Date.now() } });
    rerender(tree());
    const layer = document.querySelector("[data-effect='confetti']")!;
    expect(layer.querySelectorAll("[data-piece]")).toHaveLength(48);
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    // otro comando reescribe el estado con el mismo efecto: no se repite
    show({ ...intro, teams, effect: { id: 12, kind: "confetti", atMs: Date.now() } });
    rerender(tree());
    expect(document.querySelectorAll("[data-effect='confetti']")).toHaveLength(1);
    // se quita sola
    act(() => vi.advanceTimersByTime(1500));
    expect(document.querySelector("[data-effect]")).toBeNull();
    cleanup();

    // Recargar justo después de celebrar no lo repite.
    show({ ...intro, effect: { id: 12, kind: "confetti", atMs: Date.now() } });
    renderPage();
    expect(document.querySelector("[data-effect]")).toBeNull();
    cleanup();

    // Un efecto viejo (el proyector estuvo sin conexión) tampoco.
    show(intro);
    const late = renderPage();
    show({ ...intro, effect: { id: 13, kind: "confetti", atMs: Date.now() - 60_000 } });
    late.rerender(tree());
    expect(document.querySelector("[data-effect]")).toBeNull();
  });
  it("un confeti que no pudo verse no sale tarde al volver de la pantalla de fallo", () => {
    vi.useFakeTimers();
    const liveResults = { resultsVisible: true, liveResults: true, results: published as never };
    const effect = { id: 12, kind: "confetti", atMs: Date.now() } as const;

    // «Celebrar» llega con la pantalla de fallo a la vista (las respuestas en vivo no se pueden leer).
    show(liveResults);
    const { rerender } = renderPage();
    responsesError = new AppError("UNAVAILABLE");
    rerender(tree());
    expect(screen.getByRole("alert")).toBeTruthy();
    show({ ...liveResults, effect });
    rerender(tree());
    expect(document.querySelector("[data-effect]")).toBeNull();
    // «Reintentar» diez segundos después: la vista en vivo vuelve sin confeti.
    act(() => vi.advanceTimersByTime(10_000));
    responsesError = null;
    rerender(tree());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(liveRoot()).not.toBeNull();
    expect(document.querySelector("[data-effect]")).toBeNull();
    cleanup();

    // El fallo llega con el confeti en pantalla: se corta y tampoco se repite al volver.
    show(liveResults);
    const cut = renderPage();
    show({ ...liveResults, effect: { ...effect, id: 13, atMs: Date.now() } });
    cut.rerender(tree());
    expect(document.querySelector("[data-effect='confetti']")).not.toBeNull();
    act(() => vi.advanceTimersByTime(300));
    responsesError = new AppError("UNAVAILABLE");
    cut.rerender(tree());
    expect(document.querySelector("[data-effect]")).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    responsesError = null;
    cut.rerender(tree());
    expect(liveRoot()).not.toBeNull();
    expect(document.querySelector("[data-effect]")).toBeNull();
  });
  it("al llegar effect con la página abierta Geeky pasa a data-action=celebrate; al cargar con él, no", () => {
    show(intro);
    const { rerender } = renderPage();
    expect(geeky().getAttribute("data-action")).toBe("idle");
    show({ ...intro, effect: { id: 12, kind: "confetti", atMs: Date.now() } });
    rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("celebrate");
    expect(geeky().getAttribute("data-mood")).toBe("joy");
    cleanup();

    show({ ...intro, effect: { id: 12, kind: "confetti", atMs: Date.now() } });
    renderPage();
    expect(geeky().getAttribute("data-action")).toBe("idle");
  });
  it("«N conectados» y «N respuestas» se remontan con key = valor, llevan motion-safe:animate-tick y siguen siendo un solo nodo de texto", () => {
    const single = (el: HTMLElement) => {
      expect(el.childNodes).toHaveLength(1);
      expect(el.firstChild!.nodeType).toBe(Node.TEXT_NODE);
      expect(el.className).toContain("motion-safe:animate-tick");
      expect(el.className).toContain("numerals");
    };
    records = [rec("r1", { optionIds: ["o1"] }), rec("r2", { optionIds: ["o2"] })];
    const { rerender } = renderPage();
    const two = screen.getByText("2 respuestas");
    single(two);
    // mismo valor: mismo nodo (no se vuelve a animar)
    rerender(tree());
    expect(screen.getByText("2 respuestas")).toBe(two);
    records = [...records, rec("r3", { optionIds: ["o1"] })];
    show();
    rerender(tree());
    const three = screen.getByText("3 respuestas");
    single(three);
    expect(three).not.toBe(two);
    // nunca el viejo y el nuevo a la vez
    expect(screen.queryByText("2 respuestas")).toBeNull();
    expect(document.body.contains(two)).toBe(false);
    cleanup();

    connected = 3;
    show(lobby);
    const waiting = renderPage();
    const before = screen.getByText("3 conectados");
    single(before);
    waiting.rerender(tree());
    expect(screen.getByText("3 conectados")).toBe(before);
    connected = 4;
    waiting.rerender(tree());
    const after = screen.getByText("4 conectados");
    single(after);
    expect(after).not.toBe(before);
    expect(screen.queryByText("3 conectados")).toBeNull();
  });
  it("pide el chunk de Geeky al montar solo si existe IntersectionObserver, y un rechazo no deja una promesa sin manejar", async () => {
    // jsdom no trae IntersectionObserver: la librería no se importa.
    expect(typeof IntersectionObserver).toBe("undefined");
    renderPage();
    expect(geekyLive.load).not.toHaveBeenCalled();
    cleanup();

    restores.push(installIntersectionObserver().restore);
    const { rerender } = renderPage();
    // Geeky aún no es visible: quien lo pide es la página, al montar, y una sola vez.
    expect(geekyLive.load).toHaveBeenCalledTimes(1);
    show({ activityPhase: "closed" });
    rerender(tree());
    expect(geekyLive.load).toHaveBeenCalledTimes(1);
    cleanup();

    // Wi-Fi de la sede: el chunk no llega. La pantalla sigue con el Geeky estático y nadie se queda sin manejar el rechazo.
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      geekyLive.load.mockReset();
      geekyLive.load.mockImplementation(() => Promise.reject(new Error("sin red")));
      renderPage();
      expect(geekyLive.load).toHaveBeenCalledTimes(1);
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
      expect(unhandled).not.toHaveBeenCalled();
      expect(geeky().querySelector("[data-geeky-still]")).not.toBeNull();
      expect(geeky().hasAttribute("data-live")).toBe(false);
      expect(screen.getByTestId("deck")).toBeTruthy();
      cleanup();

      // Un cargador que lanza en el acto tampoco rompe la página.
      geekyLive.load.mockReset();
      geekyLive.load.mockImplementation(() => {
        throw new Error("sin cargador");
      });
      renderPage();
      expect(screen.getByTestId("deck")).toBeTruthy();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });
  it("el hueco no cambia mientras direction.action no es idle: se aplica en el siguiente reposo", () => {
    vi.useFakeTimers();
    show({ ...intro, slide: slideInfo(null) });
    const { rerender } = renderPage();
    // Señal activa: un slide con `geeky`.
    show({ ...intro, currentSlideId: "s3", slide: slideInfo({ action: "idea", say: null }) });
    rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("idea");
    expect(geeky().closest("footer")).not.toBeNull();
    const inBar = geeky();

    // Se abre la tabla de puntos: el panel aparece, pero Geeky sigue en la barra mientras actúa.
    show({ ...withBoard, slide: slideInfo(null, "Tabla de puntos") });
    rerender(tree());
    const panel = screen.getByRole("complementary", { name: "Resultados" });
    expect(geeky().getAttribute("data-action")).not.toBe("idle");
    expect(geeky()).toBe(inBar);
    expect(geeky().closest("footer")).not.toBeNull();
    expect(panel.contains(geeky())).toBe(false);

    // Vuelve al reposo: ahora sí pasa a la cabecera del panel.
    act(() => vi.advanceTimersByTime(6000));
    expect(geeky().getAttribute("data-action")).toBe("idle");
    expect(geeky().closest("footer")).toBeNull();
    expect(screen.getByRole("complementary", { name: "Resultados" }).contains(geeky())).toBe(true);

    // Un hueco que deja de existir no puede esperar: si la tabla se cierra con una señal activa, Geeky vuelve a la barra ya.
    const effect = { id: 20, kind: "confetti", atMs: Date.now() } as const;
    show({ ...withBoard, slide: slideInfo(null, "Tabla de puntos"), effect });
    rerender(tree());
    expect(geeky().getAttribute("data-action")).toBe("celebrate");
    expect(screen.getByRole("complementary", { name: "Resultados" }).contains(geeky())).toBe(true);
    show({ ...intro, currentSlideId: "s4", teams, slide: slideInfo(null), effect });
    rerender(tree());
    expect(screen.queryByRole("complementary", { name: "Resultados" })).toBeNull();
    expect(geeky().getAttribute("data-action")).toBe("celebrate");
    expect(geeky().closest("footer")).not.toBeNull();
  });
  it("la ficha del reloj sigue en [data-clock-chip], fuera del aside, y no se dibuja mecha en el proyector", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_000_000);
    // sin panel: la ficha flota arriba a la derecha del área en vivo
    show({ ...intro, timer: { endsAtMs: 1_000_000 + 300_000, totalSec: 300 } });
    const { rerender } = renderPage();
    const chip = document.querySelector<HTMLElement>("[data-clock-chip]")!;
    expect(chip.contains(screen.getByRole("timer"))).toBe(true);
    expect(chip.className).toContain("absolute");
    expect(chip.className).toContain("right-6");
    expect(chip.className).toContain("top-6");
    // ficha surface-2 con borde line-strong mientras el reloj está en calma (spec 8.4): el reloj solo pinta la cifra
    expect(screen.getByRole("timer").getAttribute("data-state")).toBe("ok");
    expect(chip.className).toContain("has-[[data-state=ok]]:bg-surface-2");
    expect(chip.className).toContain("has-[[data-state=ok]]:border-line-strong");
    expect(chip.className).toContain("border-(length:--stroke-quiet)");
    expect(chip.querySelector("[data-geeky]")).toBeNull();
    expect(document.querySelector("[data-fuse]")).toBeNull();

    // con panel (lateral, ancho y tabla): fuera del aside; nunca hay mecha aunque el estado traiga el total
    const cases: Partial<PublicState>[] = [
      { resultsVisible: true, liveResults: false, results: published as never },
      { resultsVisible: true, liveResults: false, activity: { ...activity, type: "pin", config: {} } as never, results: { type: "pin", respondents: 0, points: [] } as never },
      withBoard,
    ];
    for (const over of cases) {
      show({ ...over, timer: { endsAtMs: 1_000_000 + 60_000, totalSec: 60 }, activityEndsAtMs: 1_000_000 + 30_000 });
      rerender(tree());
      expect(screen.getAllByRole("timer")).toHaveLength(1);
      expect(document.querySelector("[data-clock-chip]")!.contains(screen.getByRole("timer"))).toBe(true);
      expect(screen.getByRole("timer").closest("aside")).toBeNull();
      expect(document.querySelector("[data-fuse]")).toBeNull();
    }
    cleanup();

    // sala de espera: la misma ficha con «Empezamos en», primera pieza de la columna del QR
    show({ ...lobby, timer: { endsAtMs: 1_000_000 + 300_000, totalSec: 300 } });
    renderPage();
    const waiting = document.querySelector<HTMLElement>("[data-clock-chip]")!;
    expect(waiting.contains(screen.getByRole("timer"))).toBe(true);
    expect(waiting.className).toContain("has-[[data-state=ok]]:bg-surface-2");
    expect(waiting.className).not.toContain("absolute");
    expect(waiting.compareDocumentPosition(screen.getByAltText(/Código QR/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector("[data-fuse]")).toBeNull();
  });
  it("los contenedores a pantalla completa llevan projector-root y ninguno usa backdrop-blur", () => {
    const screens: Record<string, () => void> = {
      conectando: connecting,
      "sala de espera": () => show(lobby),
      "en vivo": () => show(),
      "en vivo con panel": () => show({ resultsVisible: true, liveResults: false, results: published as never }),
      "tabla de puntos": () => show(withBoard),
      fin: () => show({ status: "ended" }),
      "sesión borrada": () => {
        hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry: () => undefined };
      },
      "cuenta equivocada": () => {
        show();
        sessionHook = { session: null, error: new AppError("FORBIDDEN"), retry: () => undefined };
      },
      "otro fallo": () => {
        sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
        versionHook = { version: null, error: new AppError("UNAVAILABLE"), retry: () => undefined };
      },
    };
    for (const [name, prepare] of Object.entries(screens)) {
      prepare();
      renderPage();
      const full = [...document.querySelectorAll<HTMLElement>("*")].filter((el) => {
        const classes = (el.getAttribute("class") ?? "").split(/\s+/);
        return classes.includes("fixed") && classes.includes("inset-0");
      });
      expect(full.length, name).toBe(1);
      for (const el of full) {
        expect(el.className, name).toContain("projector-root");
        expect(el.className, name).toContain("theme-dark");
        expect(el.className, name).toContain("board");
        // ningún envoltorio recorta ni transforma la pantalla
        expect(el.className, name).not.toMatch(/overflow-hidden|transform|filter/);
      }
      for (const el of document.querySelectorAll("[class]")) {
        expect(el.getAttribute("class"), name).not.toMatch(/backdrop-blur|\bblur\b|bg-white\/|projector-bg/);
      }
      cleanup();
    }
  });
});
