// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
const useResponses = vi.fn((_sid: string, _aid: string | null) => ({ records, loaded, error: null, retry: () => undefined }));
vi.mock("../../../src/features/sessions/usePublicState", () => ({ usePublicState: () => hookValue }));
vi.mock("../../../src/features/sessions/useSessionDoc", () => ({ useSessionDoc: () => sessionHook }));
vi.mock("../../../src/features/sessions/useVersion", () => ({ useVersion: () => versionHook }));
vi.mock("../../../src/features/presenter/useResponses", () => ({
  useResponses: (sid: string, aid: string | null) => useResponses(sid, aid),
}));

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
  activity, results: null, updatedAt: "x",
} as PublicState;
const rec = (id: string, value: unknown, moderation: string | null = null) => ({ id, value, moderation, updatedAtMs: 1 });
const published = { type: "multiple-choice", respondents: 5, counts: { o1: 5, o2: 0 } };
const show = (over: Partial<PublicState> = {}) => {
  hookValue = { state: { ...base, ...over }, connection: "live", error: null, retry: () => undefined };
};
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/present/S1"]}>
      <Routes>
        <Route path="/present/:sessionId" element={<ProjectorPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  records = [];
  loaded = true;
  useResponses.mockClear();
  sessionHook = { session: { joinCode: "ABC123", presentationId: "p", versionId: "v" }, error: null, retry: () => undefined };
  versionHook = { version: { title: "Demo", slides }, error: null, retry: () => undefined };
  show();
});
afterEach(cleanup);

describe("ProjectorPage", () => {
  it("con actividad abierta muestra instrucción y QR, sin notas", () => {
    renderPage();
    expect(screen.getByText(`Entra en ${joinUrl("ABC123")} con el código ABC123`)).toBeTruthy();
    expect(screen.getByAltText(/Código QR/)).toBeTruthy();
    expect(screen.queryByText(/Nota privada/)).toBeNull();
    expect(screen.getByTestId("deck").getAttribute("data-h")).toBe("1");
  });
  it("sin instrucción cuando la actividad no está abierta", () => {
    show({ activityPhase: "closed" });
    renderPage();
    expect(screen.queryByText(/Entra en/)).toBeNull();
  });
  it("resultsVisible sin en vivo usa state.results y no escucha respuestas", () => {
    records = [rec("r1", { optionIds: ["o2"] })];
    show({ resultsVisible: true, liveResults: false, results: published as never });
    renderPage();
    expect(screen.getByText("5 · 100 %")).toBeTruthy();
    expect(useResponses).toHaveBeenCalledWith("S1", null);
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
  it("en lobby muestra instrucción y QR", () => {
    show({ status: "lobby", currentSlideId: null, activityId: null, activityPhase: "none", activity: null });
    renderPage();
    expect(screen.getByText(`Entra en ${joinUrl("ABC123")} con el código ABC123`)).toBeTruthy();
    expect(screen.getByAltText(/Código QR/)).toBeTruthy();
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
    expect(cls).toContain("max-h-[calc(100vh-4rem)]");
    expect(cls).toContain("overflow-y-auto");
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
});
