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
let ownAlias: string | null = null;
vi.mock("../../../src/features/participant/useOwnMember", () => ({ useOwnMember: () => ({ teamId: ownTeamId, alias: ownAlias }) }));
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
  reactionsEnabled: true,
  cheer: null,
  effect: null,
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
const missionSummary = () => screen.getByText("Tu misión").closest("summary")!;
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
    ownAlias = null;
    show(null);
  });
  afterEach(cleanup);

  it("lobby", () => {
    show({ ...base, status: "lobby" });
    setup();
    expect(screen.getByRole("heading", { name: "¡Ya estás dentro!" })).toBeTruthy();
    expect(screen.getByText("Esperando a que empiece la presentación")).toBeTruthy();
    expect(screen.queryByText(/Entraste como/)).toBeNull();
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("lobby con alias y cronómetro: «Entraste como» y «Empezamos en»", () => {
    ownAlias = "Ana";
    show({ ...base, status: "lobby", timer: { endsAtMs: Date.now() + 300_000, totalSec: 300 } });
    setup();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText(/Entraste como/).textContent).toBe("Entraste como Ana");
    expect(screen.getByRole("timer").textContent).toContain("Empezamos en");
  });

  it("muestra título, instrucciones y enlaces del slide", () => {
    show({
      ...base,
      slide: {
        title: "Dibuja con la IA",
        layout: "content",
        kicker: "Reto 1",
        phone: {
          body: "Abre **Quick, Draw!** y dibuja:\n\n- un gato\n- una casa\n\n```\nActúa como un tutor\n```",
          links: [
            { label: "Quick, Draw!", url: "https://quickdraw.withgoogle.com/" },
            { label: "Raro", url: "javascript:alert(1)" },
          ],
        },
        geeky: null,
      },
    });
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Dibuja con la IA" })).toBeTruthy();
    expect(screen.getByText("Reto 1")).toBeTruthy();
    expect(screen.getByText("Quick, Draw!", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("un gato", { selector: "li" })).toBeTruthy();
    expect(screen.getByText("Actúa como un tutor", { selector: "pre code" })).toBeTruthy();
    const link = screen.getByRole("link", { name: "Quick, Draw! (se abre en otra pestaña)" });
    expect(link.getAttribute("href")).toBe("https://quickdraw.withgoogle.com/");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.textContent).toBe("Quick, Draw! ↗");
    expect(link.querySelector('[aria-hidden="true"]')?.textContent).toBe("↗");
    // Solo https: el enlace «Raro» no se pinta.
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByText(/Raro/)).toBeNull();
    // Hay contenido para el teléfono: no se manda a mirar la pantalla.
    expect(screen.queryByText("Mira la pantalla principal")).toBeNull();
  });

  it("slide sin phone: «Mira la pantalla principal» bajo el título", () => {
    show({ ...base, slide: { title: "Bienvenida", layout: "title", kicker: null, phone: null, geeky: null } });
    setup();
    const title = screen.getByRole("heading", { level: 1, name: "Bienvenida" });
    const hint = screen.getByText("Mira la pantalla principal");
    expect(title.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("slide con phone vacío (sin texto ni enlaces https) se trata como sin phone", () => {
    for (const phone of [{ body: null, links: [] }, { body: "  \n ", links: [{ label: "Inseguro", url: "http://example.com" }] }]) {
      show({ ...base, slide: { title: "Bienvenida", layout: "title", kicker: null, phone, geeky: null } });
      setup();
      expect(screen.getByText("Mira la pantalla principal")).toBeTruthy();
      expect(screen.queryByRole("link")).toBeNull();
      cleanup();
    }
  });

  it("estado público antiguo sin slide muestra «Mira la pantalla principal» (Review Focus 1)", () => {
    const old = { ...base } as Partial<PublicState>;
    delete old.slide;
    delete old.timer;
    delete old.activityEndsAtMs;
    delete old.teams;
    delete old.scoreboard;
    delete old.reactionsEnabled;
    delete old.cheer;
    delete old.effect;
    ownTeamId = "t1";
    show(old as PublicState);
    const { view } = setup();
    expect(screen.getByText("Mira la pantalla principal")).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.queryByText("Tu misión")).toBeNull();
    // Con actividad abierta, el estado antiguo también pinta la entrada.
    show({ ...(old as PublicState), activityId: "a1", activityPhase: "open", activity: mc() });
    view.rerender(
      <MemoryRouter initialEntries={["/s/S1"]}>
        <Routes>
          <Route path="/s/:sessionId" element={<ParticipantPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("group", { name: "¿Cuál prefieres?" })).toBeTruthy();
  });

  it("muestra equipo y misión cuando hay equipos", async () => {
    const teams = [
      { id: "t1", name: "Jade", mission: "Dibujar un gato" },
      { id: "t2", name: "Maíz", mission: "Escribir un poema" },
    ];
    ownTeamId = "t2";
    show({ ...base, teams });
    const { u, view } = setup();
    expect(screen.getByText("Equipo 2 · Maíz")).toBeTruthy();
    const details = missionSummary().closest("details")!;
    expect(details.open).toBe(true);
    expect(screen.getByText("Escribir un poema")).toBeTruthy();
    expect(screen.queryByText("Dibujar un gato")).toBeNull();
    // Se recuerda el cierre aunque cambie la actividad.
    await u.click(missionSummary());
    await waitFor(() => expect(details.open).toBe(false));
    show(open({ teams, revision: 2 }));
    view.rerender(
      <MemoryRouter initialEntries={["/s/S1"]}>
        <Routes>
          <Route path="/s/:sessionId" element={<ParticipantPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((missionSummary().closest("details") as HTMLDetailsElement).open).toBe(false);
  });

  it("sin equipo propio en state.teams no hay insignia ni misión", () => {
    ownTeamId = "t9";
    show({ ...base, teams: [{ id: "t1", name: "Jade", mission: "m" }] });
    setup();
    expect(screen.queryByText(/Equipo 1/)).toBeNull();
    expect(screen.queryByText("Tu misión")).toBeNull();
  });

  it("muestra el cronómetro", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    show({ ...base, timer: { endsAtMs: 1_065_000, totalSec: 120 } });
    const { view } = setup();
    expect(screen.getByRole("timer").textContent).toBe("1:05");
    // Sin timer, usa la cuenta atrás de la actividad.
    show(open({ activityEndsAtMs: 1_030_000 }));
    view.rerender(
      <MemoryRouter initialEntries={["/s/S1"]}>
        <Routes>
          <Route path="/s/:sessionId" element={<ParticipantPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("timer").textContent).toBe("0:30");
    now.mockRestore();
  });

  it("un cronómetro vencido no tapa la cuenta atrás de la actividad", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    show(open({ timer: { endsAtMs: 999_000, totalSec: 60 }, activityEndsAtMs: 1_030_000 }));
    setup();
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(screen.getByRole("timer").textContent).toBe("0:30");
    now.mockRestore();
  });

  it("phone.body con HTML peligroso se sanea", () => {
    show({
      ...base,
      slide: {
        title: "T",
        layout: "content",
        kicker: null,
        phone: { body: 'Hola <img src="x" onerror="alert(1)"><script>alert(2)</script>\n\n<div onclick="alert(3)">mundo</div>', links: [] },
        geeky: null,
      },
    });
    const { view } = setup();
    expect(view.container.querySelector("script")).toBeNull();
    expect(view.container.querySelector("img")).toBeNull();
    const handlers = [...view.container.querySelectorAll("*")].flatMap((el) => el.getAttributeNames().filter((n) => n.startsWith("on")));
    expect(handlers).toEqual([]);
    expect(screen.getByText(/mundo/)).toBeTruthy();
  });

  it("pasa la respuesta propia a los resultados del quiz", () => {
    own = { optionIds: ["o1"] };
    show(
      open({
        activityPhase: "closed",
        activity: { ...mc(), type: "quiz", config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }] }, resultMode: "bar-chart" } as never,
        resultsVisible: true,
        results: { type: "quiz", respondents: 2, counts: { o1: 1, o2: 1 }, correctOptionId: "o1", correctCount: 1 } as never,
      }),
    );
    setup();
    expect(screen.getByText("¡Correcto!")).toBeTruthy();
  });

  it("confirmación con icono y role=status", async () => {
    show(open());
    callFunction.mockResolvedValue({ activityId: "a1" });
    const { u } = setup();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    const msg = await screen.findByText("Respuesta recibida");
    const status = msg.closest('[role="status"]')!;
    expect(status).toBeTruthy();
    expect(status.querySelector('[aria-hidden="true"]')?.textContent).toBe("✓");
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
