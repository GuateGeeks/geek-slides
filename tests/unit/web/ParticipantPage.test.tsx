// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicState } from "@geek-slides/shared";
import { REDUCED_MOTION_QUERY, installMatchMedia } from "../helpers/domShims";

// Los módulos nuevos importan `rtdb` de `src/lib/firebase`, que inicializa Firebase al importarse (spec 15).
vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));
const sendReaction = vi.fn(() => true);
vi.mock("../../../src/features/participant/reactions", () => ({ createReactionSender: () => ({ send: sendReaction, stop: () => undefined }) }));
const setQuickStatus = vi.fn();
let ownQuickStatus: { s: "pregunta" | "perdido" | "listo" | "ninguno"; h: number; v: number } | null = null;
vi.mock("../../../src/features/participant/quickStatus", () => ({
  createQuickStatusSender: () => ({ set: setQuickStatus, stop: () => undefined, cancel: () => undefined }),
  useOwnQuickStatus: () => ownQuickStatus,
}));
const tapClap = vi.fn();
vi.mock("../../../src/features/participant/claps", () => ({ createClapSender: () => ({ tap: tapClap, stop: () => undefined }) }));
const buzz = vi.fn();
vi.mock("../../../src/lib/haptics", () => ({ buzz: (kind: string) => buzz(kind) }));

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
vi.mock("../../../src/features/participant/useOwnMember", () => ({ useOwnMember: () => ({ teamId: ownTeamId, alias: ownAlias, loaded: true }) }));
vi.mock("../../../src/features/participant/useOwnResponse", () => ({ useOwnResponse: () => own }));
const stopPresence = vi.fn();
const startPresence = vi.fn(() => stopPresence);
vi.mock("../../../src/features/participant/presence", () => ({ startPresence: (...a: unknown[]) => (startPresence as (...x: unknown[]) => unknown)(...a) }));
vi.mock("../../../src/features/auth/useAuthUser", () => ({ useAuthUser: () => ({ user: { uid: "u1" }, loading: false }) }));

import { ParticipantPage } from "../../../src/features/participant/ParticipantPage";
import { AppError, messageFor } from "../../../src/lib/errors";
import { GEEKY_LINES, type GeekyLineKey } from "../../../src/lib/geeky/lines";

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

/*
 * Página en vivo del teléfono con Geeky, el sistema «Tablero» y la interactividad nueva (spec 9.8, 9.10, 10.3–10.8
 * y 11.1). En jsdom no hay IntersectionObserver: se ve el Geeky estático y su intención se lee en `data-action`.
 * La frase del globo se comprueba por pertenencia a `GEEKY_LINES[momento]`, nunca por su texto literal.
 */
describe("ParticipantPage: Geeky, «Tablero» e interactividad", () => {
  const tree = () => (
    <MemoryRouter initialEntries={["/s/S1"]}>
      <Routes>
        <Route path="/s/:sessionId" element={<ParticipantPage />} />
        <Route path="/join" element={<p>Pantalla unirse</p>} />
      </Routes>
    </MemoryRouter>
  );
  const mount = () => render(tree());
  const geekys = () => [...document.querySelectorAll<HTMLElement>("[data-geeky]")];
  const geeky = () => {
    expect(geekys()).toHaveLength(1);
    return geekys()[0]!;
  };
  const balloon = () => document.querySelector<HTMLElement>("[data-geeky-balloon]")!;
  const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];
  const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const region = () => document.querySelector<HTMLElement>('section[aria-live="polite"]')!;

  const teams = [
    { id: "t1", name: "Jade", mission: "Dibujar un gato" },
    { id: "t2", name: "Maíz", mission: "Escribir un poema" },
  ];
  const slide = (title = "Bienvenida"): NonNullable<PublicState["slide"]> => ({ title, layout: "title", kicker: null, phone: null, geeky: null });
  const quizActivity = (allowUpdate = false) =>
    ({
      ...mc("a1", allowUpdate),
      type: "quiz",
      config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], points: 100 },
      resultMode: "quiz",
    }) as never as NonNullable<PublicState["activity"]>;
  const quizResults = { type: "quiz", respondents: 2, counts: { o1: 1, o2: 1 }, correctOptionId: "o1", correctCount: 1 } as const;
  const cheerNow = (ms = 10_000) => ({ id: 4, endsAtMs: Date.now() + ms, totalSec: 10 });

  const restores: Array<() => void> = [];
  /** jsdom no trae `scrollIntoView`: se instala uno que anota sobre qué elemento y con qué opciones se llamó. */
  function installScrollIntoView() {
    const scroll = vi.fn();
    const previous = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, writable: true, value: scroll });
    restores.push(() => {
      if (previous) Object.defineProperty(Element.prototype, "scrollIntoView", previous);
      else Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    });
    return scroll;
  }

  beforeEach(() => {
    callFunction.mockReset();
    startPresence.mockClear();
    stopPresence.mockClear();
    sendReaction.mockClear();
    setQuickStatus.mockClear();
    tapClap.mockClear();
    buzz.mockClear();
    retry.mockClear();
    rejectWith = null;
    own = null;
    ownTeamId = null;
    ownAlias = null;
    ownQuickStatus = null;
    show(null);
  });
  afterEach(() => {
    cleanup();
    for (const restore of restores.splice(0).reverse()) restore();
    vi.useRealTimers();
  });

  it("conectando, sala de espera, fin y sesión borrada: un solo [data-geeky] con running, waving, waving y shrug", () => {
    show(null, "connecting");
    mount();
    expect(geeky().dataset.action).toBe("running");
    expect(geeky().dataset.size).toBe("lg");
    expect(classes(balloon())).toContain("geeky-balloon--below");
    // héroe: sobre el texto, y el texto sigue siendo un role=status
    const connecting = screen.getByText("Conectando…");
    expect(connecting.getAttribute("role")).toBe("status");
    expect(before(geeky(), connecting)).toBe(true);
    expect(connecting.contains(geeky())).toBe(false);
    cleanup();

    show({ ...base, status: "lobby" });
    mount();
    expect(geeky().dataset.action).toBe("waving");
    expect(geeky().dataset.size).toBe("xl");
    expect(geeky().dataset.mood).toBe("happy");
    cleanup();

    show({ ...base, status: "ended" });
    mount();
    expect(geeky().dataset.action).toBe("waving");
    expect(geeky().dataset.size).toBe("lg");
    expect(geeky().dataset.mood).toBe("love");
    // héroe sobre la tarjeta del texto, con dos bloques de escenografía
    expect(before(geeky(), screen.getByText("La sesión terminó. ¡Gracias por participar!"))).toBe(true);
    // dos bloques con el héroe y un tercero al pie, junto al logo (spec 7.5: como mucho tres)
    expect(document.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(3);
    cleanup();

    hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry };
    mount();
    expect(geeky().dataset.action).toBe("shrug");
    expect(geeky().dataset.size).toBe("lg");
    const goneText = screen.getByText("La sesión ya no existe");
    expect(before(geeky(), goneText)).toBe(true);
    expect(goneText.contains(geeky())).toBe(false);
    cleanup();

    // Sin acceso no hay Geeky: la página redirige.
    hookValue = { state: null, connection: "offline", error: new AppError("FORBIDDEN"), retry };
    mount();
    expect(screen.getByText("Pantalla unirse")).toBeTruthy();
    expect(geekys()).toHaveLength(0);
  });

  it("sala de espera: Geeky xl tocable «Saludar a Geeky», ficha «Conectado» solo con conexión, pista «Mientras tanto, toca a Geeky.», sin animate-pulse", () => {
    vi.useFakeTimers();
    show({ ...base, status: "lobby" });
    const { container } = mount();
    const poke = screen.getByRole("button", { name: "Saludar a Geeky" });
    expect(geeky().contains(poke)).toBe(true);
    expect(geeky().dataset.size).toBe("xl");
    expect(classes(balloon())).toContain("geeky-balloon--below");
    // el globo se monta sobre el 16 % inferior vacío de la caja (spec 9.10)
    expect(geeky().className).toContain("[&>.geeky-stage]:mb-[calc(var(--geeky-xl)*-0.16)]");
    // primer bloque de la sala: sobre el título
    expect(before(geeky(), screen.getByRole("heading", { level: 1, name: "¡Ya estás dentro!" }))).toBe(true);
    // ficha de conexión con punto success, como texto normal dentro de la región viva
    const chip = screen.getByText("Conectado");
    expect(chip.hasAttribute("data-chip")).toBe(true);
    expect(classes(chip.querySelector('[aria-hidden="true"]'))).toContain("bg-success");
    expect(region().contains(chip)).toBe(true);
    expect(screen.getByText("Mientras tanto, toca a Geeky.")).toBeTruthy();
    // indicador de tres pasos estático: un punto success y dos line-strong, sin pulso
    const steps = [...screen.getByText("Esperando a que empiece la presentación").querySelectorAll('[aria-hidden="true"] > *')];
    expect(steps.map((step) => classes(step).find((c) => c.startsWith("bg-")))).toEqual(["bg-success", "bg-line-strong", "bg-line-strong"]);
    expect(container.innerHTML).not.toContain("animate-pulse");
    // escenografía: dos bloques y tres piezas de confeti quietas
    expect(container.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-scenery] [data-bit]")).toHaveLength(3);
    // sin reacciones, sin estado rápido y sin botón de aplauso en la sala de espera
    expect(screen.queryByRole("navigation", { name: "Reacciones" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Avisar al presentador" })).toBeNull();

    // Tocar a Geeky: reacciona y responde con una frase `poke`, la única que oye un lector de pantalla.
    act(() => vi.advanceTimersByTime(4000));
    expect(geeky().dataset.action).toBe("idle");
    fireEvent.click(poke);
    expect(["giggle", "nod", "surprised"]).toContain(geeky().dataset.action);
    expect(linesOf("poke")).toContain(balloon().textContent);
    expect(balloon().hasAttribute("aria-hidden")).toBe(false);
    cleanup();

    // Sin conexión no hay ficha «Conectado»: manda el aviso «Reconectando…».
    show({ ...base, status: "lobby" }, "offline");
    mount();
    expect(screen.queryByText("Conectado")).toBeNull();
    expect(screen.getByText("Reconectando…")).toBeTruthy();
  });

  it("sala de espera con equipo: tarjeta «Tu equipo» con la pegatina y la misión", () => {
    ownTeamId = "t2";
    ownAlias = "Ana";
    show({ ...base, status: "lobby", teams });
    mount();
    const label = screen.getByText("Tu equipo");
    const badge = screen.getByText("Equipo 2 · Maíz");
    const mission = screen.getByText("Escribir un poema");
    const card = label.parentElement!.parentElement!;
    expect(card.contains(badge)).toBe(true);
    expect(card.contains(mission)).toBe(true);
    expect(classes(card)).toContain("bg-surface");
    expect(screen.queryByText("Dibujar un gato")).toBeNull();
    // el alias va en `fg` 700 dentro del mismo párrafo
    expect(screen.getByText(/Entraste como/).textContent).toBe("Entraste como Ana");
    expect(classes(screen.getByText("Ana"))).toContain("text-fg");
    // en la sala de espera no hay «Tu misión» plegable: la misión está en la tarjeta
    expect(screen.queryByText("Tu misión")).toBeNull();
    cleanup();

    // Sin equipo (o con un equipo que no está en la lista) no hay tarjeta.
    ownTeamId = "t9";
    show({ ...base, status: "lobby", teams });
    mount();
    expect(screen.queryByText("Tu equipo")).toBeNull();
  });

  it("en vivo sin nada que hacer: Geeky lg en el escenario bajo la tarjeta, con escenografía; con actividad abierta sin responder: ninguno", () => {
    // Revisión visual (V-telefono-3/4): la fila md dentro de la tarjeta dejaba un hueco muerto arriba y 650 px vacíos
    // abajo. Geeky pasa al escenario que ocupa ese alto, grande y con su globo debajo, entre bloques de color.
    ownTeamId = "t1";
    show({ ...base, slide: slide(), teams });
    const view = mount();
    expect(geeky().dataset.size).toBe("lg");
    expect(classes(balloon())).toContain("geeky-balloon--below");
    // decorativo, bajo la tarjeta del slide (no dentro) y bajo la pista
    expect(geeky().querySelector('[role="button"], [role="img"], img')).toBeNull();
    const title = screen.getByRole("heading", { level: 1, name: "Bienvenida" });
    const hint = screen.getByText("Mira la pantalla principal");
    expect(before(hint, geeky())).toBe(true);
    expect(hint.contains(geeky())).toBe(false);
    expect(title.contains(geeky())).toBe(false);
    const card = title.closest(".bg-surface")!;
    expect(card.contains(geeky())).toBe(false);
    const stage = geeky().closest<HTMLElement>('[data-geeky-slot="stage"]')!;
    expect(card.nextElementSibling).toBe(stage);
    expect(classes(stage)).toEqual(expect.arrayContaining(["flex-1", "place-items-center"]));
    // dos bloques de escenografía quietos, en una capa propia del escenario (nunca dentro de Geeky)
    expect(stage.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    expect(geeky().querySelector("[data-scenery]")).toBeNull();
    // el escenario va antes de «Avisar al presentador» y de «Tu misión»
    expect(before(stage, screen.getByRole("group", { name: "Avisar al presentador" }))).toBe(true);
    expect(before(stage, missionSummary())).toBe(true);
    // cargar a mitad de sesión no es un evento: reposo
    expect(geeky().dataset.action).toBe("idle");

    // Pasar a otro slide sin nada que hacer: señala hacia arriba, y sigue siendo el mismo Geeky.
    const same = geeky();
    show({ ...base, slide: slide("Agenda"), currentSlideId: "sl2", revision: 2 });
    view.rerender(tree());
    expect(geeky()).toBe(same);
    expect(geeky().dataset.action).toBe("point");
    expect(linesOf("slideHint")).toContain(balloon().textContent);

    // Con la actividad abierta y sin responder la pantalla es la pregunta, las opciones y «Enviar».
    show(open({ slide: slide("Pregunta"), currentSlideId: "sl3", revision: 3 }));
    view.rerender(tree());
    expect(geekys()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Enviar" })).toBeTruthy();
  });

  it("al resolverse el envío: Geeky sm en la fila de estado con nod, hermano del role=status y nunca dentro; vibra y trae la confirmación a la vista", async () => {
    const scroll = installScrollIntoView();
    show(open());
    callFunction.mockResolvedValue({ activityId: "a1" });
    const u = userEvent.setup();
    mount();
    expect(geekys()).toHaveLength(0);
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    expect(buzz).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    const status = (await screen.findByText("Respuesta recibida")).closest<HTMLElement>('[role="status"]')!;
    expect(geeky().dataset.size).toBe("sm");
    expect(geeky().dataset.action).toBe("nod");
    expect(classes(balloon())).toContain("geeky-balloon--end");
    // hermano siguiente de la línea de estado, nunca dentro
    expect(status.contains(geeky())).toBe(false);
    expect(status.nextElementSibling?.contains(geeky())).toBe(true);
    // la entrada no contiene a Geeky
    expect(screen.getByRole("group", { name: "¿Cuál prefieres?" }).closest("form")!.contains(geeky())).toBe(false);
    // bloque success con ✓ en disco de tinta
    expect(classes(status)).toContain("bg-success");
    expect(classes(status)).toContain("text-on-success");
    // vibración corta, una vez
    expect(buzz.mock.calls).toEqual([["sent"]]);
    // la confirmación se trae a la vista
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(status);
    expect(scroll.mock.calls[0]).toEqual([{ block: "nearest", behavior: "smooth" }]);
    cleanup();

    // Con movimiento reducido el desplazamiento es instantáneo.
    restores.push(installMatchMedia({ [REDUCED_MOTION_QUERY]: true }).restore);
    scroll.mockClear();
    show(open());
    mount();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Respuesta recibida");
    expect(scroll.mock.calls).toEqual([[{ block: "nearest", behavior: "auto" }]]);
  });

  it("el globo, si hay texto, pertenece a GEEKY_LINES del momento", async () => {
    const cases: { name: string; set(): void; line: GeekyLineKey }[] = [
      { name: "conectando", set: () => show(null, "connecting"), line: "connecting" },
      { name: "sala de espera", set: () => show({ ...base, status: "lobby" }), line: "lobby" },
      { name: "fin", set: () => show({ ...base, status: "ended" }), line: "sessionEnded" },
      { name: "sesión borrada", set: () => (hookValue = { state: null, connection: "live", error: new AppError("SESSION_ENDED"), retry }), line: "sessionGone" },
      { name: "error", set: () => (hookValue = { state: null, connection: "offline", error: new AppError("UNAVAILABLE"), retry }), line: "error" },
    ];
    for (const c of cases) {
      c.set();
      mount();
      expect(balloon().textContent, c.name).not.toBe("");
      expect(linesOf(c.line), c.name).toContain(balloon().textContent);
      // decorativo: la frase no se anuncia (el texto de estado vecino ya lo dice)
      expect(balloon().getAttribute("aria-hidden"), c.name).toBe("true");
      cleanup();
    }

    // Confirmación de envío: la frase depende de si la respuesta se puede cambiar.
    const u = userEvent.setup();
    for (const [allowUpdate, line] of [[false, "responseAccepted"], [true, "responseAcceptedEditable"]] as const) {
      show(open({ activity: mc("a1", allowUpdate) }));
      callFunction.mockResolvedValue({});
      mount();
      await u.click(screen.getByRole("radio", { name: "Rojo" }));
      await u.click(screen.getByRole("button", { name: "Enviar" }));
      await screen.findByText("Respuesta recibida");
      expect(linesOf(line)).toContain(balloon().textContent);
      cleanup();
    }
  });

  it("el teléfono ignora slide.geeky", () => {
    show({ ...base, slide: slide() });
    const view = mount();
    show({
      ...base,
      currentSlideId: "sl2",
      revision: 2,
      slide: { title: "Con señal", layout: "content", kicker: null, phone: { body: "Texto para el teléfono", links: [] }, geeky: { action: "celebrate", say: "Frase del deck" } },
    });
    const { container } = view;
    view.rerender(tree());
    expect(screen.getByRole("heading", { level: 1, name: "Con señal" })).toBeTruthy();
    expect(geeky().dataset.action).not.toBe("celebrate");
    expect(geeky().dataset.action).toBe("idle");
    expect(container.textContent).not.toContain("Frase del deck");
    cleanup();

    // Tampoco al cargar directamente en ese slide, ni en uno sin contenido para el teléfono.
    show({ ...base, slide: { title: "Con señal", layout: "content", kicker: null, phone: null, geeky: { action: "tech-deploy", say: "Frase del deck" } } });
    const again = mount();
    expect(geeky().dataset.action).toBe("idle");
    expect(again.container.textContent).not.toContain("Frase del deck");
  });

  it("veredicto del quiz con la respuesta recién enviada: celebrate si acertó, adjust si falló; cinta «Quiz · respuesta revelada»", async () => {
    const u = userEvent.setup();
    const revealed = open({ activity: quizActivity(), activityPhase: "closed", resultsVisible: true, results: quizResults, revision: 2 });
    for (const c of [
      { pick: "Rojo", action: "celebrate", line: "quizCorrect", verdict: "¡Correcto!" },
      { pick: "Azul", action: "adjust", line: "quizWrong", verdict: "La respuesta era Rojo" },
    ] as const) {
      show(open({ activity: quizActivity() }));
      callFunction.mockResolvedValue({});
      const view = mount();
      // cinta con el tipo y los puntos mientras está abierta
      const open100 = screen.getByText("Quiz · 100 puntos");
      expect(open100.hasAttribute("data-ribbon")).toBe(true);
      expect(classes(open100)).toContain("bg-accent");
      await u.click(screen.getByRole("radio", { name: c.pick }));
      await u.click(screen.getByRole("button", { name: "Enviar" }));
      await screen.findByText("Respuesta recibida");
      // la instantánea de la respuesta propia aún no llegó (`own` sigue en null): el veredicto no depende de ella
      show(revealed);
      view.rerender(tree());
      expect(geeky().dataset.size).toBe("sm");
      expect(geeky().dataset.action, c.pick).toBe(c.action);
      expect(linesOf(c.line), c.pick).toContain(balloon().textContent);
      const ribbon = screen.getByText("Quiz · respuesta revelada");
      expect(ribbon.hasAttribute("data-ribbon")).toBe(true);
      expect(classes(ribbon)).toContain("bg-success");
      expect(screen.queryByText("Quiz · 100 puntos")).toBeNull();
      // el veredicto escrito usa la misma respuesta, y Geeky no está dentro de los resultados
      const verdict = screen.getByText(c.verdict);
      expect(verdict.getAttribute("role")).toBe("status");
      expect(verdict.parentElement!.contains(geeky())).toBe(false);
      expect(before(ribbon, geeky())).toBe(true);
      expect(before(geeky(), verdict)).toBe(true);
      cleanup();
    }
  });

  it("recargar con los resultados ya visibles no da veredicto de Geeky", () => {
    own = { optionIds: ["o1"] };
    show(open({ activity: quizActivity(), activityPhase: "closed", resultsVisible: true, results: quizResults, revision: 9 }));
    const view = mount();
    expect(screen.getByText("¡Correcto!")).toBeTruthy();
    expect(geeky().dataset.size).toBe("sm");
    expect(geeky().dataset.action).toBe("idle");
    expect(balloon().textContent).toBe("");
    // otro comando reescribe el estado con los mismos resultados: sigue sin veredicto
    show(open({ activity: quizActivity(), activityPhase: "closed", resultsVisible: true, results: quizResults, revision: 10 }));
    view.rerender(tree());
    expect(geeky().dataset.action).toBe("idle");
    expect(buzz).not.toHaveBeenCalled();
    expect(document.querySelector('[data-effect="confetti"]')).toBeNull();
  });

  it("barra «Reacciones»: solo en vivo, encendidas, sin actividad abierta y sin aplausómetro; nunca en la sala de espera ni al terminar", () => {
    const bar = () => screen.queryByRole("navigation", { name: "Reacciones" });
    show({ ...base, slide: slide() });
    const view = mount();
    const nav = bar()!;
    expect(within(nav).getAllByRole("button")).toHaveLength(5);
    expect(within(nav).getByRole("button", { name: "Enviar reacción: Aplauso" })).toBeTruthy();
    expect(nav.getAttribute("aria-live")).toBe("off");
    // es el último elemento de la vista
    expect(region().lastElementChild).toBe(nav);
    expect(nav.querySelector("[data-geeky]")).toBeNull();
    fireEvent.click(within(nav).getByRole("button", { name: "Enviar reacción: Me encanta" }));
    expect(sendReaction).toHaveBeenCalledWith(1);

    const cases: { name: string; state: PublicState; shown: boolean }[] = [
      { name: "apagadas", state: { ...base, reactionsEnabled: false }, shown: false },
      { name: "actividad abierta", state: open(), shown: false },
      { name: "actividad cerrada", state: open({ activityPhase: "closed" }), shown: true },
      { name: "aplausómetro en curso", state: { ...base, cheer: cheerNow() }, shown: false },
      { name: "aplausómetro terminado", state: { ...base, cheer: cheerNow(-1) }, shown: true },
      { name: "sala de espera", state: { ...base, status: "lobby" }, shown: false },
      { name: "sesión terminada", state: { ...base, status: "ended" }, shown: false },
    ];
    let revision = 1;
    for (const c of cases) {
      revision += 1;
      show({ ...c.state, revision });
      view.rerender(tree());
      expect(bar() !== null, c.name).toBe(c.shown);
    }
  });

  it("con la actividad abierta hay un único botón cuyo nombre contiene «Enviar»", () => {
    ownTeamId = "t1";
    show(open({ slide: slide(), teams, timer: { endsAtMs: Date.now() + 60_000, totalSec: 60 } }));
    mount();
    expect(screen.getAllByRole("button", { name: /Enviar/ })).toHaveLength(1);
    // y sigue siendo así después de responder con cambios permitidos
    cleanup();
    own = { optionIds: ["o1"] };
    show(open({ activity: mc("a1", true) }));
    mount();
    expect(screen.getAllByRole("button", { name: /Enviar/ })).toHaveLength(1);
  });

  it("«Avisar al presentador» solo en vivo, después de la tarjeta y antes de «Tu misión»", () => {
    const group = () => screen.queryByRole("group", { name: "Avisar al presentador" });
    ownTeamId = "t1";
    show({ ...base, slide: slide(), teams, horizontalIndex: 3, verticalIndex: 1 });
    const view = mount();
    const row = group()!;
    expect(row.getAttribute("aria-live")).toBe("off");
    expect(before(screen.getByRole("heading", { level: 1, name: "Bienvenida" }), row)).toBe(true);
    expect(before(row, missionSummary())).toBe(true);
    // el toque lleva los índices del slide actual, no su id
    fireEvent.click(within(row).getByRole("button", { name: "Me perdí" }));
    expect(setQuickStatus).toHaveBeenCalledWith("perdido", 3, 1);

    // con actividad: después de la entrada
    show(open({ slide: slide(), teams, revision: 2 }));
    view.rerender(tree());
    expect(before(screen.getByRole("group", { name: "¿Cuál prefieres?" }), group()!)).toBe(true);
    expect(before(group()!, missionSummary())).toBe(true);

    // con la tabla de puntos: después de la tabla
    show({ ...base, slide: slide(), teams, scoreboard: { individuals: [{ name: "Ana", points: 100 }], teams: null, maxPoints: 100 }, revision: 3 });
    view.rerender(tree());
    expect(before(screen.getByRole("region", { name: "Mejores puntajes" }), group()!)).toBe(true);

    for (const status of ["lobby", "ended"] as const) {
      show({ ...base, status, teams, revision: status === "lobby" ? 4 : 5 });
      view.rerender(tree());
      expect(group(), status).toBeNull();
    }
  });

  it("estado rápido: marcado en su (h, v), suelto al cambiar de slide y otra vez marcado al volver", () => {
    // Recargar con un estado rápido marcado lo conserva: es lo que cuenta el panel (Review Focus 4).
    ownQuickStatus = { s: "perdido", h: 2, v: 0 };
    const pressed = () => (screen.getByRole("button", { name: "Me perdí" }) as HTMLButtonElement).getAttribute("aria-pressed");
    show({ ...base, horizontalIndex: 2, verticalIndex: 0 });
    const view = mount();
    expect(pressed()).toBe("true");
    show({ ...base, horizontalIndex: 3, verticalIndex: 0, currentSlideId: "sl2", revision: 2 });
    view.rerender(tree());
    expect(pressed()).toBe("false");
    show({ ...base, horizontalIndex: 2, verticalIndex: 0, revision: 3 });
    view.rerender(tree());
    expect(pressed()).toBe("true");
    expect(setQuickStatus).not.toHaveBeenCalled();
  });

  it("botón «Aplaudir» solo con la ronda en curso, presente en el primer render si ya corría, encima de todo lo demás", () => {
    const clap = () => screen.queryByRole("button", { name: "Aplaudir" });
    ownTeamId = "t1";
    show({ ...base, slide: slide(), teams, cheer: cheerNow() });
    const view = mount();
    // recargar durante una ronda muestra el botón: es estado, no evento
    const button = clap()!;
    expect(button).toBeTruthy();
    const card = button.closest<HTMLElement>('[aria-live="off"]')!;
    expect(before(card, screen.getByRole("heading", { level: 1, name: "Bienvenida" }))).toBe(true);
    expect(before(card, missionSummary())).toBe(true);
    // el único Geeky de la pantalla va en la fila del aplauso, sobre el botón
    expect(geeky().dataset.size).toBe("md");
    expect(card.contains(geeky())).toBe(true);
    expect(before(geeky(), button)).toBe(true);
    expect(button.contains(geeky())).toBe(false);
    // ni cronómetro ni «¡Tiempo!» aquí
    expect(within(card).queryByRole("timer")).toBeNull();
    fireEvent.click(button);
    expect(tapClap).toHaveBeenCalledTimes(1);

    const cases: { name: string; state: PublicState; shown: boolean }[] = [
      { name: "ronda terminada", state: { ...base, slide: slide(), cheer: cheerNow(-1) }, shown: false },
      { name: "sin medidor", state: { ...base, slide: slide(), cheer: null }, shown: false },
      { name: "otra ronda", state: { ...base, slide: slide(), cheer: { ...cheerNow(), id: 9 } }, shown: true },
      { name: "sala de espera", state: { ...base, status: "lobby", cheer: cheerNow() }, shown: false },
      { name: "sesión terminada", state: { ...base, status: "ended", cheer: cheerNow() }, shown: false },
    ];
    let revision = 1;
    for (const c of cases) {
      revision += 1;
      show({ ...c.state, revision });
      view.rerender(tree());
      expect(clap() !== null, c.name).toBe(c.shown);
      expect(geekys(), c.name).toHaveLength(1);
    }
  });

  it("confeti (24 piezas) al llegar effect con la página abierta; no al cargar con él", () => {
    const confetti = () => document.querySelector('[data-effect="confetti"]');
    // cargar (o recargar) con un efecto reciente en el estado no lo repite
    show({ ...base, slide: slide(), effect: { id: 5, kind: "confetti", atMs: Date.now() } });
    const view = mount();
    expect(confetti()).toBeNull();
    expect(geeky().dataset.action).toBe("idle");

    // otro comando reescribe el estado con el mismo efecto: nada
    show({ ...base, slide: slide(), effect: { id: 5, kind: "confetti", atMs: Date.now() }, revision: 6 });
    view.rerender(tree());
    expect(confetti()).toBeNull();

    // llega uno nuevo con la página abierta: confeti y Geeky celebran una vez
    show({ ...base, slide: slide(), effect: { id: 7, kind: "confetti", atMs: Date.now() }, revision: 7 });
    view.rerender(tree());
    const layer = confetti()!;
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.querySelectorAll("[data-piece]")).toHaveLength(24);
    expect(document.querySelectorAll('[data-effect="confetti"]')).toHaveLength(1);
    expect(geeky().dataset.action).toBe("celebrate");
    expect(linesOf("celebrate")).toContain(balloon().textContent);
    // la capa no desplaza la barra de reacciones del final de la vista
    expect(region().lastElementChild).toBe(screen.getByRole("navigation", { name: "Reacciones" }));

    // un efecto viejo (teléfono que vuelve de estar sin red) no suena tarde
    cleanup();
    show({ ...base, slide: slide() });
    const late = mount();
    show({ ...base, slide: slide(), effect: { id: 8, kind: "confetti", atMs: Date.now() - 180_000 }, revision: 8 });
    late.rerender(tree());
    expect(confetti()).toBeNull();
    expect(geeky().dataset.action).toBe("idle");
  });

  it("slide de tabla: tarjeta aria-live=off con la tabla y una sola fila data-own", () => {
    ownTeamId = "t2";
    const scoreboard = {
      individuals: [{ name: "Ana", points: 200 }, { name: "Beto", points: 100 }],
      teams: [{ teamId: "t1", average: 100, members: 1 }, { teamId: "t2", average: 200, members: 1 }],
      maxPoints: 200,
    };
    show({ ...base, slide: slide("Tabla de puntos"), teams, scoreboard });
    mount();
    const best = screen.getByRole("region", { name: "Mejores puntajes" });
    const card = best.closest<HTMLElement>('[aria-live="off"]')!;
    expect(card).toBeTruthy();
    expect(region().contains(card)).toBe(true);
    expect(card.querySelectorAll('[data-own="true"]')).toHaveLength(1);
    expect(card.querySelector('[data-own="true"]')!.textContent).toContain("Maíz");
    // bajo la tarjeta del slide, y Geeky en la fila de slide (nunca dentro de la tabla)
    expect(before(screen.getByRole("heading", { level: 1, name: "Tabla de puntos" }), card)).toBe(true);
    expect(geeky().dataset.size).toBe("md");
    expect(card.contains(geeky())).toBe(false);
    expect(before(geeky(), card)).toBe(true);
    // la tabla está en el propio teléfono: no se manda a mirar la pantalla principal (ni hay escenario)
    expect(screen.queryByText("Mira la pantalla principal")).toBeNull();
    expect(geeky().closest('[data-geeky-slot="row"]')).toBeTruthy();
    cleanup();

    // sin equipo propio no hay fila resaltada; sin puntos, el texto de siempre
    ownTeamId = null;
    show({ ...base, slide: slide("Tabla de puntos"), teams, scoreboard });
    mount();
    expect(document.querySelectorAll('[data-own="true"]')).toHaveLength(0);
    cleanup();
    show({ ...base, slide: slide("Tabla de puntos"), scoreboard: { individuals: [], teams: null, maxPoints: 0 } });
    mount();
    expect(screen.getByText("Aún no hay puntos").closest('[aria-live="off"]')).toBeTruthy();
  });

  it("cabecera: surface opaca sin backdrop-blur, un solo role=timer y la mecha debajo solo cuando hay total", () => {
    ownTeamId = "t1";
    show({ ...base, slide: slide(), teams, timer: { endsAtMs: Date.now() + 300_000, totalSec: 300 } });
    const view = mount();
    const timer = screen.getByRole("timer");
    const header = timer.closest("header")!;
    expect(classes(header)).toEqual(expect.arrayContaining(["sticky", "top-0", "bg-surface"]));
    expect(header.getAttribute("aria-live")).toBe("off");
    expect(header.className).not.toMatch(/backdrop-blur|bg-ink\/|opacity/);
    expect(header.contains(screen.getByText("Equipo 1 · Jade"))).toBe(true);
    expect(header.querySelector("[data-geeky]")).toBeNull();
    // la ficha del reloj la pone la cabecera: surface-2 con borde line-strong mientras el reloj está en calma
    const chip = timer.parentElement!;
    expect(chip.className).toContain("has-[[data-state=ok]]:bg-surface-2");
    expect(chip.className).toContain("has-[[data-state=ok]]:border-line-strong");
    // la mecha: hermana decorativa bajo la fila, fuera del role=timer
    const fuse = header.querySelector<HTMLElement>("[data-fuse]")!;
    expect(fuse.getAttribute("aria-hidden")).toBe("true");
    expect(timer.contains(fuse)).toBe(false);
    expect(before(timer, fuse)).toBe(true);
    expect(header.lastElementChild).toBe(fuse);
    expect(screen.getAllByRole("timer")).toHaveLength(1);

    // cuenta atrás de una actividad sin límite conocido: reloj sin mecha
    show(open({ teams, activityEndsAtMs: Date.now() + 30_000, revision: 2 }));
    view.rerender(tree());
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(document.querySelector("[data-fuse]")).toBeNull();
    // con su límite: mecha con ese total
    show(open({ teams, activity: { ...mc(), timeLimitSeconds: 30 }, activityEndsAtMs: Date.now() + 30_000, revision: 3 }));
    view.rerender(tree());
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(document.querySelectorAll("[data-fuse]")).toHaveLength(1);
    // sin reloj: la cabecera solo lleva la pegatina, sin ficha ni mecha
    show({ ...base, slide: slide(), teams, revision: 4 });
    view.rerender(tree());
    expect(screen.queryByRole("timer")).toBeNull();
    expect(document.querySelector("[data-fuse]")).toBeNull();
    expect(screen.getByText("Equipo 1 · Jade").closest("header")).toBeTruthy();
  });

  it("pantalla de error (sin estado y con error del oyente): Geeky lg con failed sobre el ErrorBanner y la tecla «Reintentar»", async () => {
    hookValue = { state: null, connection: "offline", error: new AppError("UNAVAILABLE"), retry };
    mount();
    expect(geeky().dataset.size).toBe("lg");
    expect(geeky().dataset.action).toBe("failed");
    expect(geeky().dataset.mood).toBe("worried");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(messageFor("UNAVAILABLE"));
    expect(before(geeky(), alert)).toBe(true);
    expect(alert.contains(geeky())).toBe(false);
    const again = screen.getByRole("button", { name: "Reintentar" });
    expect(before(alert, again)).toBe(true);
    // tecla quieta
    expect(classes(again)).toContain("bg-surface-2");
    expect(screen.queryByText("Conectando…")).toBeNull();
    await userEvent.setup().click(again);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("a los 1500 ms de un envío pendiente Geeky pasa a thinking en la fila de estado; si el envío falla, failed junto al ErrorBanner y nunca dentro", async () => {
    vi.useFakeTimers();
    show(open());
    let reject!: (error: unknown) => void;
    callFunction.mockReturnValue(
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
    );
    mount();
    fireEvent.click(screen.getByRole("radio", { name: "Rojo" }));
    expect(geekys()).toHaveLength(0);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    });
    // enviando: línea de estado y, a su lado, la fila de Geeky
    const sending = screen.getByText("Enviando…");
    expect(sending.getAttribute("role")).toBe("status");
    expect(geeky().dataset.size).toBe("sm");
    expect(geeky().dataset.action).toBe("idle");
    expect(sending.contains(geeky())).toBe(false);
    expect(sending.nextElementSibling?.contains(geeky())).toBe(true);
    act(() => vi.advanceTimersByTime(1499));
    expect(geeky().dataset.action).toBe("idle");
    act(() => vi.advanceTimersByTime(1));
    expect(geeky().dataset.action).toBe("thinking");
    expect(geeky().dataset.mood).toBe("focused");
    expect(linesOf("sendingSlow")).toContain(balloon().textContent);

    await act(async () => {
      reject(new AppError("UNAVAILABLE"));
    });
    expect(geeky().dataset.action).toBe("failed");
    expect(linesOf("error")).toContain(balloon().textContent);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(messageFor("UNAVAILABLE"));
    expect(alert.contains(geeky())).toBe(false);
    expect(geeky().contains(alert)).toBe(false);
    // junto al aviso: comparten bloque
    expect(alert.parentElement!.contains(geeky())).toBe(true);
    expect(screen.queryByText("Respuesta recibida")).toBeNull();
    expect(buzz).not.toHaveBeenCalled();
    cleanup();

    // Un envío que se resuelve antes de los 1500 ms no llega a «pensar».
    show(open());
    callFunction.mockReset();
    callFunction.mockResolvedValue({});
    mount();
    fireEvent.click(screen.getByRole("radio", { name: "Rojo" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    });
    expect(screen.getByText("Respuesta recibida")).toBeTruthy();
    expect(geeky().dataset.action).toBe("nod");
    act(() => vi.advanceTimersByTime(6000));
    expect(geeky().dataset.action).toBe("idle");
  });

  it("estado público sin slide: no hay SlideCard y el escenario de Geeky es el hermano siguiente del párrafo «Mira la pantalla principal»", () => {
    show(base);
    mount();
    const hint = screen.getByText("Mira la pantalla principal");
    expect(hint.tagName).toBe("P");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(hint.contains(geeky())).toBe(false);
    expect(hint.nextElementSibling?.contains(geeky())).toBe(true);
    // el mismo escenario que con slide (V-telefono-3/4): lg con el globo debajo
    expect(geeky().dataset.size).toBe("lg");
    expect(classes(balloon())).toContain("geeky-balloon--below");
  });

  it("slide con contenido para el teléfono: fila compacta [Geeky md][globo] bajo la tarjeta, sin el hueco muerto de la caja", () => {
    show({ ...base, slide: { title: "Cómo participar", layout: "content", kicker: "Parte 1 · Arranque", phone: { body: "1. Deja esta página abierta.", links: [] }, geeky: null } });
    mount();
    expect(geeky().dataset.size).toBe("md");
    expect(classes(balloon())).toContain("geeky-balloon--end");
    const row = geeky().closest<HTMLElement>('[data-geeky-slot="row"]')!;
    const card = screen.getByRole("heading", { level: 1, name: "Cómo participar" }).closest(".bg-surface")!;
    expect(card.contains(geeky())).toBe(false);
    expect(card.nextElementSibling).toBe(row);
    expect(row.querySelector("[data-scenery]")).toBeNull();
    // la caja cuadrada se recorta arriba y abajo y el globo reserva dos líneas, no cuatro
    expect(classes(geeky())).toEqual(
      expect.arrayContaining(["[&>.geeky-stage]:my-[calc(var(--geeky-md)*-0.25)]", "[&>.geeky-balloon-slot]:[min-block-size:calc(2*1.3em+1.25rem)]"]),
    );
    // la cinta del slide sigue: no hay actividad
    expect(screen.getByText("Parte 1 · Arranque").hasAttribute("data-ribbon")).toBe(true);
  });

  it("teléfono bajo (max-height: 700px): el escenario lleva a Geeky md en fila y sin escenografía", () => {
    restores.push(installMatchMedia({ "(max-height: 700px)": true }).restore);
    show({ ...base, slide: slide() });
    mount();
    expect(geeky().dataset.size).toBe("md");
    expect(classes(balloon())).toContain("geeky-balloon--end");
    expect(geeky().closest('[data-geeky-slot="stage"]')).toBeTruthy();
    expect(document.querySelector("[data-scenery]")).toBeNull();
  });

  it("con actividad y un slide sin contenido para el teléfono no hay tarjeta del slide: una sola cinta y un solo titular", () => {
    const quizSlide = { title: "¿Verdadero o falso?", layout: "content" as const, kicker: "Quiz · 30 segundos", phone: null, geeky: null };
    show(open({ slide: quizSlide, activity: quizActivity() }));
    const view = mount();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.queryByText("Quiz · 30 segundos")).toBeNull();
    expect(document.querySelectorAll("[data-ribbon]")).toHaveLength(1);
    expect(screen.getByText("Quiz · 100 puntos").hasAttribute("data-ribbon")).toBe(true);
    // con instrucciones para el teléfono la tarjeta vuelve, pero sin su cinta
    show(open({ slide: { ...quizSlide, phone: { body: "Piensa antes de responder.", links: [] } }, activity: quizActivity(), revision: 2 }));
    view.rerender(tree());
    expect(screen.getByRole("heading", { level: 1, name: "¿Verdadero o falso?" })).toBeTruthy();
    expect(screen.queryByText("Quiz · 30 segundos")).toBeNull();
    expect(document.querySelectorAll("[data-ribbon]")).toHaveLength(1);
  });

  it("veredicto del quiz arriba: sin «La actividad se cerró» ni la pregunta como titular; Geeky justo bajo la cinta y la pregunta en pequeño en la tarjeta, entre el veredicto y las barras", () => {
    own = { optionIds: ["o1"] };
    show(open({ activity: quizActivity(), activityPhase: "closed", resultsVisible: true, results: quizResults, revision: 9 }));
    mount();
    const ribbon = screen.getByText("Quiz · respuesta revelada");
    expect(screen.queryByText("La actividad se cerró")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(ribbon.nextElementSibling?.contains(geeky())).toBe(true);
    const verdict = screen.getByText("¡Correcto!");
    const prompt = screen.getByText("¿Cuál prefieres?");
    expect(prompt.tagName).toBe("P");
    expect(classes(prompt)).toContain("text-muted");
    expect(before(geeky(), verdict)).toBe(true);
    // el veredicto primero y la pregunta debajo, antes de las barras (V-telefono-2: el veredicto sube)
    expect(before(verdict, prompt)).toBe(true);
    expect(before(prompt, screen.getAllByRole("listitem")[0]!)).toBe(true);
    // la pregunta va en la misma tarjeta que los resultados
    expect(prompt.parentElement!.contains(verdict)).toBe(true);
  });

  it("si el envío falla, el aviso se trae a la vista (la barra fija de «Enviar» lo dejaría debajo)", async () => {
    const scroll = installScrollIntoView();
    show(open());
    rejectWith = new AppError("UNAVAILABLE");
    const u = userEvent.setup();
    mount();
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    const alert = await screen.findByRole("alert");
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(alert);
    expect(scroll.mock.calls[0]).toEqual([{ block: "nearest", behavior: "smooth" }]);
  });

  it("ya respondida sin cambios posibles: «Enviar» sigue presente y deshabilitado, pero compacto y quieto", async () => {
    // Quieta de verdad (V-telefono-11, 2.ª pasada): la barra pasa a una fila con la nota a la izquierda y una tecla
    // pequeña sin relleno ni caída a la derecha, con el texto apagado; sigue midiendo 44 px de alto.
    const settled = [
      "[&_[data-submit-bar]]:flex",
      "[&_[data-submit-bar]]:items-center",
      "[&_[data-submit-bar]_button]:min-h-11",
      "[&_[data-submit-bar]_button]:w-auto",
      "[&_[data-submit-bar]_button]:bg-transparent",
      "[&_[data-submit-bar]_button]:border-line",
      "[&_[data-submit-bar]_button]:text-muted",
      "[&_[data-submit-bar]_button]:shadow-none",
      "[&_[data-submit-bar]_button]:translate-y-0",
    ];
    const u = userEvent.setup();
    show(open());
    callFunction.mockResolvedValue({});
    mount();
    const section = () => screen.getByRole("button", { name: "Enviar" }).closest("section")!;
    expect(classes(section())).not.toEqual(expect.arrayContaining(settled));
    await u.click(screen.getByRole("radio", { name: "Rojo" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Respuesta recibida");
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(classes(section())).toEqual(expect.arrayContaining(settled));
    cleanup();
    // con cambios permitidos «Enviar» sigue siendo una acción: tamaño normal
    own = { optionIds: ["o1"] };
    show(open({ activity: mc("a1", true) }));
    mount();
    expect(classes(section())).not.toEqual(expect.arrayContaining(settled));
  });

  it("sala de espera: la ficha «Conectado» (o «Reconectando…») va en la línea de la barra, fuera del flujo; el héroe se ancla arriba y la escenografía lo sigue", () => {
    show({ ...base, status: "lobby" });
    mount();
    const chip = screen.getByText("Conectado").parentElement!;
    expect(classes(chip)).toEqual(expect.arrayContaining(["absolute", "-top-12", "right-4"]));
    const hero = geeky().parentElement!.parentElement!;
    expect(classes(hero)).toContain("relative");
    expect(hero.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    // arriba, como en la maqueta: el aire sobrante queda abajo, antes de la pista (N3, 2.ª pasada visual)
    expect(classes(hero.parentElement)).toContain("justify-start");
    expect(classes(hero.parentElement)).not.toContain("justify-center-safe");
    // globo con líneas parejas y ajustado a su texto
    expect(classes(geeky().parentElement)).toContain("[&_[data-geeky-balloon]]:text-balance");
    // la cruz menta no se pinta a menos de 380 px (quedaría bajo el globo)
    expect(hero.querySelector("[data-scenery]")!.parentElement!.className).toContain("max-[380px]:[&_[data-scenery]>:nth-child(4)]:hidden");
    // con el globo a la vista, la cruz menta y la barra rosa (las piezas de la franja del globo) se apartan:
    // ninguna asoma por detrás como una mancha
    expect(classes(hero)).toContain("has-[[data-geeky-balloon][data-visible=true]]:[&_[data-scenery]>:nth-child(n+4)]:opacity-0");
    const bits = [...hero.querySelectorAll("[data-scenery] > *")].slice(3);
    expect(bits).toHaveLength(2);
    for (const bit of bits) expect(bit.hasAttribute("data-bit")).toBe(true);
    cleanup();
    show({ ...base, status: "lobby" }, "offline");
    mount();
    const status = screen.getByText("Reconectando…").closest<HTMLElement>('[role="status"]')!;
    expect(classes(status)).toEqual(expect.arrayContaining(["absolute", "-top-12", "right-4"]));
  });

  it("sesión terminada: el bloque se centra en el alto libre y la escenografía va con el héroe", () => {
    show({ ...base, status: "ended" });
    mount();
    const hero = geeky().parentElement!;
    expect(classes(hero)).toContain("relative");
    expect(hero.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(2);
    // globo con líneas parejas y ajustado a su texto, como en la sala de espera
    expect(classes(hero)).toContain("[&_[data-geeky-balloon]]:text-balance");
    const block = hero.parentElement!;
    expect(classes(block)).toEqual(expect.arrayContaining(["flex-1", "justify-center-safe"]));
    expect(block.contains(screen.getByText("La sesión terminó. ¡Gracias por participar!"))).toBe(true);
  });

  it("sesión terminada: es un cierre (V-telefono-15, 2.ª pasada): titular grande sobre el tablero, logo de GuateGeeks y un tercer bloque de color al pie", async () => {
    show({ ...base, status: "ended" });
    const { container } = mount();
    // el texto sigue siendo uno solo, ahora titular en Bricolage sobre el tablero (sin la tarjeta lisa)
    const text = screen.getByText("La sesión terminó. ¡Gracias por participar!");
    expect(text.tagName).toBe("P");
    expect(classes(text)).toEqual(expect.arrayContaining(["font-display", "font-extrabold", "text-center", "text-pretty"]));
    expect(text.closest(".bg-surface")).toBeNull();
    // logo (spec 7.9: svg en línea con nombre, nunca <img>) bajo el texto, en el mismo bloque centrado
    // el logo llega en su propio chunk (fuera de la entrada, spec 14): se espera a que aparezca
    const logo = await screen.findByRole("img", { name: "GuateGeeks" });
    expect(logo.tagName.toLowerCase()).toBe("svg");
    expect(before(text, logo)).toBe(true);
    expect(container.querySelector("img")).toBeNull();
    const block = geeky().parentElement!.parentElement!;
    expect(block.contains(logo)).toBe(true);
    // escenografía: los dos bloques del héroe y uno más al pie de la pantalla (como mucho tres por pantalla, spec
    // 7.5), con confeti quieto; capas decorativas, sin animación
    expect(classes(block)).toContain("relative");
    // el pie es la variante `phone-ended-foot` de Scenery, en una franja que es el último hijo del bloque
    const foot = block.lastElementChild!.firstElementChild!;
    expect(foot.hasAttribute("data-scenery")).toBe(true);
    expect(block.lastElementChild!.childElementCount).toBe(1);
    expect(foot.contains(logo)).toBe(false);
    expect(container.querySelectorAll("[data-scenery] [data-block]")).toHaveLength(3);
    expect(foot.querySelectorAll("[data-block]")).toHaveLength(1);
    expect(foot.querySelectorAll("[data-bit]").length).toBeGreaterThan(0);
    for (const layer of container.querySelectorAll("[data-scenery]")) {
      expect(layer.getAttribute("aria-hidden")).toBe("true");
      expect(layer.className).not.toMatch(/animate-/);
    }
    expect(foot.contains(geeky())).toBe(false);
  });

  it("la pegatina de la cabecera y la de la tarjeta «Tu equipo» son TeamBadge: /^Equipo [1-8] · / sigue encontrando un solo elemento por pegatina", () => {
    ownTeamId = "t2";
    const isBadge = (text: HTMLElement) => {
      const sticker = text.parentElement!;
      expect(classes(sticker)).toContain("rounded-sticker");
      const number = sticker.querySelector('b[aria-hidden="true"]')!;
      expect(number.textContent).toBe("2");
      expect(text.textContent).toBe("Equipo 2 · Maíz");
    };
    // cabecera de la vista en vivo
    show({ ...base, slide: slide(), teams });
    mount();
    const live = screen.getAllByText(/^Equipo [1-8] · /);
    expect(live).toHaveLength(1);
    isBadge(live[0]!);
    expect(live[0]!.closest("header")).toBeTruthy();
    cleanup();
    // tarjeta «Tu equipo» de la sala de espera
    show({ ...base, status: "lobby", teams });
    mount();
    const lobby = screen.getAllByText(/^Equipo [1-8] · /);
    expect(lobby).toHaveLength(1);
    isBadge(lobby[0]!);
    expect(lobby[0]!.closest("header")).toBeNull();
  });

  it("«Reconectando…» es una ficha warning con role=status y el Geeky del hueco actual no está dentro", () => {
    for (const state of [{ ...base, slide: slide() }, { ...base, status: "lobby" as const }, open({ activityPhase: "closed" as const }), null]) {
      show(state, "offline");
      mount();
      const text = screen.getByText("Reconectando…");
      const status = text.closest<HTMLElement>('[role="status"]')!;
      expect(status).toBeTruthy();
      const chip = text.closest<HTMLElement>("[data-chip]")!;
      expect(classes(chip)).toEqual(expect.arrayContaining(["bg-warning", "text-on-warning"]));
      // el glifo sigue quieto y es decorativo
      const glyph = chip.querySelector('[aria-hidden="true"]')!;
      expect(glyph.textContent).toBe("⟳");
      expect(glyph.className).not.toMatch(/animate|transition/);
      expect(status.contains(geeky())).toBe(false);
      // en reposo el ánimo es de preocupación (en la sala de espera suena antes el saludo de entrada, con el suyo)
      if (geeky().dataset.action === "idle") expect(geeky().dataset.mood).toBe("worried");
      else expect(state?.status).toBe("lobby");
      if (state === null) expect(screen.queryByText("Conectando…")).toBeNull();
      cleanup();
    }
  });
});
