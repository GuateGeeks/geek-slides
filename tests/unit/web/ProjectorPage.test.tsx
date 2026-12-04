// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicState, Slide } from "@geek-slides/shared";

vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAAA" } }));
vi.mock("../../../src/features/projector/RevealDeck", () => ({
  RevealDeck: ({ slides, h, v }: { slides: Slide[]; h: number; v: number }) => (
    <div data-testid="deck" data-h={h} data-v={v}>
      {slides.map((s) => (
        <p key={s.id}>{s.title}</p>
      ))}
    </div>
  ),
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
vi.mock("../../../src/features/presenter/usePresenceCount", () => ({ usePresenceCount: () => connected }));

import { ProjectorPage } from "../../../src/features/projector/ProjectorPage";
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

beforeEach(() => {
  records = [];
  responsesError = null;
  connected = 0;
  loaded = true;
  useResponses.mockClear();
  sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
  versionHook = { version: { title: "Demo", slides }, error: null, retry: () => undefined };
  show();
});
afterEach(() => {
  cleanup();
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
