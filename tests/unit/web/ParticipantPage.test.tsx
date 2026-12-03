// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicState } from "@geek-slides/shared";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));

const retry = vi.fn();
let hookValue: { state: PublicState | null; connection: "connecting" | "live" | "offline"; error: unknown; retry: () => void } = {
  state: null,
  connection: "live",
  error: null,
  retry,
};
vi.mock("../../../src/features/sessions/usePublicState", () => ({ usePublicState: () => hookValue }));
let own: unknown = null;
let ownTeamId: string | null = null;
vi.mock("../../../src/features/participant/useOwnMember", () => ({ useOwnMember: () => ({ teamId: ownTeamId }) }));
vi.mock("../../../src/features/participant/useOwnResponse", () => ({ useOwnResponse: () => own }));
const stopPresence = vi.fn();
const startPresence = vi.fn(() => stopPresence);
vi.mock("../../../src/features/participant/presence", () => ({ startPresence: (...a: unknown[]) => (startPresence as (...x: unknown[]) => unknown)(...a) }));
vi.mock("../../../src/features/auth/useAuthUser", () => ({ useAuthUser: () => ({ user: { uid: "u1" }, loading: false }) }));

import { ParticipantPage } from "../../../src/features/participant/ParticipantPage";
import { AppError, messageFor } from "../../../src/lib/errors";

const base: PublicState = {
  sessionId: "S1",
  status: "live",
  currentSlideId: "sl1",
  horizontalIndex: 0,
  verticalIndex: 0,
  fragmentIndex: -1,
  activityId: null,
  activityPhase: "none",
  revision: 1,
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
const mc = (id = "a1", allowUpdate = false): NonNullable<PublicState["activity"]> => ({
  id,
  type: "multiple-choice",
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
  resultMode: "bar-chart",
  revealPolicy: "presenter-controlled",
  allowUpdate,
  timeLimitSeconds: null,
});
const open = (over: Partial<PublicState> = {}): PublicState => ({
  ...base,
  activityId: "a1",
  activityPhase: "open",
  activity: mc(),
  ...over,
});

function setup() {
  const view = render(
    <MemoryRouter initialEntries={["/s/S1"]}>
      <Routes>
        <Route path="/s/:sessionId" element={<ParticipantPage />} />
        <Route path="/join" element={<p>Pantalla unirse</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { u: userEvent.setup(), view };
}
const show = (state: PublicState | null, connection: "connecting" | "live" | "offline" = "live") => {
  hookValue = { state, connection, error: null, retry };
};

describe("ParticipantPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    startPresence.mockClear();
    stopPresence.mockClear();
    rejectWith = null;
    own = null;
    ownTeamId = null;
    show(null);
  });
  afterEach(cleanup);

  it("lobby", () => {
    show({ ...base, status: "lobby" });
    setup();
    expect(screen.getByText("Esperando a que empiece la presentación")).toBeTruthy();
  });

  it("slide sin actividad", () => {
    show(base);
    setup();
    expect(screen.getByText("Mira la pantalla principal")).toBeTruthy();
  });

  it("sesión terminada", () => {
    show({ ...base, status: "ended" });
    setup();
    expect(screen.getByText("La sesión terminó. ¡Gracias por participar!")).toBeTruthy();
  });

  it("texto libre abierto muestra la entrada, no «disponible pronto»", () => {
    show(open({ activity: { ...mc(), type: "free-text", config: { maxLength: 100 }, resultMode: "moderated-list" } as never }));
    setup();
    expect(screen.getByLabelText("¿Cuál prefieres?")).toBeTruthy();
    expect(screen.queryByText("Este tipo de actividad estará disponible pronto")).toBeNull();
  });

  it("voto entre equipos: recibe teams y el equipo propio, y envía el teamId", async () => {
    const teams = [{ id: "t1", name: "Jade", mission: "m" }, { id: "t2", name: "Maíz", mission: "m" }];
    ownTeamId = "t1";
    show(open({ teams, activity: { ...mc(), type: "team-vote", config: { allowOwnTeam: false }, resultMode: "bar-chart" } as never }));
    callFunction.mockResolvedValue({});
    const { u } = setup();
    expect((screen.getByRole("button", { name: /Equipo 1 · Jade/ }) as HTMLButtonElement).disabled).toBe(true);
    await u.click(screen.getByRole("button", { name: /Equipo 2 · Maíz/ }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(callFunction.mock.calls[0]?.[1]).toMatchObject({ value: { teamId: "t2" } });
    ownTeamId = null;
  });

  it("escala: envía el número exacto", async () => {
    show(open({ activity: { ...mc(), type: "scale", config: { min: -2, max: 2, step: 0.5, minLabel: "a", maxLabel: "b" }, resultMode: "distribution" } as never }));
    callFunction.mockResolvedValue({});
    const { u } = setup();
    await u.click(screen.getByRole("radio", { name: "-1,5" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(callFunction.mock.calls[0]?.[1]).toMatchObject({ value: { value: -1.5 } });
  });

  it("SESSION_ENDED muestra «La sesión ya no existe» sin redirigir", () => {
    hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry };
    setup();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
    expect(screen.queryByText("Pantalla unirse")).toBeNull();
  });

  it("presencia: arranca una vez y limpia al desmontar", () => {
    show(base);
    const { view } = setup();
    expect(startPresence).toHaveBeenCalledTimes(1);
    expect(startPresence).toHaveBeenCalledWith("S1", "u1");
    view.unmount();
    expect(stopPresence).toHaveBeenCalledTimes(1);
  });

  it("FORBIDDEN redirige a /join", () => {
    hookValue = { state: null, connection: "offline", error: new AppError("FORBIDDEN"), retry };
    setup();
    expect(screen.getByText("Pantalla unirse")).toBeTruthy();
  });

  it("Enviar deshabilitado hasta elegir; pendiente deshabilita; confirma solo al resolver", async () => {
    show(open());
    let resolve!: (v: unknown) => void;
    callFunction.mockReturnValue(new Promise((r) => (resolve = r)));
    const { u } = setup();
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(screen.getByRole("group", { name: "¿Cuál prefieres?" })).toBeTruthy();
    await u.click(screen.getByRole("radio", { name: "Azul" }));
    expect(send.disabled).toBe(false);
    await u.click(send);
    expect(callFunction).toHaveBeenCalledWith("submitResponse", {
      sessionId: "S1",
      expectedActivityId: "a1",
      value: { optionIds: ["o2"] },
    }, { requestId: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/) });
    expect(send.disabled).toBe(true);
    expect(screen.queryByText("Respuesta recibida")).toBeNull();
    resolve({ activityId: "a1" });
    expect(await screen.findByText("Respuesta recibida")).toBeTruthy();
  });

  it("ACTIVITY_CLOSED muestra el mensaje y no confirma", async () => {
    show(open());
    rejectWith = new AppError("ACTIVITY_CLOSED");
    const { u } = setup();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(messageFor("ACTIVITY_CLOSED"))).toBeTruthy();
    expect(screen.queryByText("Respuesta recibida")).toBeNull();
  });

  it("offline: Reconectando… y Enviar deshabilitado", async () => {
    show(open(), "offline");
    const { u } = setup();
    expect(screen.getByText("Reconectando…")).toBeTruthy();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("respuesta previa: Ya respondiste", () => {
    show(open());
    own = { optionIds: ["o1"] };
    setup();
    expect(screen.getByText("Ya respondiste")).toBeTruthy();
  });

  it("cerrada con resultados", () => {
    show(
      open({
        activityPhase: "closed",
        resultsVisible: true,
        results: { type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } },
      }),
    );
    setup();
    expect(screen.getByText("La actividad se cerró")).toBeTruthy();
    expect(screen.getByText(/75\s?%/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
  });

  it("al cambiar activityId se borra la selección", async () => {
    show(open());
    const { u, view } = setup();
    await u.click(screen.getByRole("radio", { name: "Azul" }));
    expect((screen.getByRole("radio", { name: "Azul" }) as HTMLInputElement).checked).toBe(true);
    show(open({ activityId: "a2", activity: mc("a2"), revision: 2 }));
    view.rerender(
      <MemoryRouter initialEntries={["/s/S1"]}>
        <Routes>
          <Route path="/s/:sessionId" element={<ParticipantPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect((screen.getByRole("radio", { name: "Azul" }) as HTMLInputElement).checked).toBe(false));
  });

  it("tras un fallo, reintentar el mismo valor reutiliza requestId; otro valor genera uno nuevo", async () => {
    show(open());
    callFunction.mockReset();
    callFunction.mockRejectedValueOnce(new AppError("UNAVAILABLE")).mockRejectedValueOnce(new AppError("UNAVAILABLE"));
    const { u } = setup();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(messageFor("UNAVAILABLE"));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(2));
    await u.click(screen.getByRole("radio", { name: "Azul" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(3));
    const ids = callFunction.mock.calls.map((c) => (c[2] as { requestId: string }).requestId);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it("ALREADY_SUBMITTED no muestra Respuesta recibida", async () => {
    show(open());
    rejectWith = new AppError("ALREADY_SUBMITTED");
    const { u } = setup();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(messageFor("ALREADY_SUBMITTED"))).toBeTruthy();
    expect(screen.queryByText("Respuesta recibida")).toBeNull();
  });

  it("error del listener: banner y Reintentar", async () => {
    hookValue = { state: null, connection: "offline", error: new AppError("UNAVAILABLE"), retry };
    const { u } = setup();
    await u.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retry).toHaveBeenCalled();
  });
});
