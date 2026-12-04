import type { GeekyActionId, GeekyMood } from "../../components/geeky/catalog";
import { GEEKY_TIMING } from "../../components/geeky/timing";
import type { GeekyLineKey } from "./lines";

/**
 * Director de Geeky (spec 9.8): decide qué hace Geeky ante lo que pasa en la sala. Función pura
 * `evento → señal`; quién suena y cuándo lo resuelve la cola (`cueQueue.ts`).
 */
export type Surface = "phone" | "projector" | "presenter";

/** Lo que pasó en la sala o en este dispositivo. Nunca lleva nombres de personas, texto libre ni id de respuesta (D7). */
export type RoomEvent =
  | { type: "appEntered" }
  | { type: "joinPending" }
  | { type: "joinFailed" }
  | { type: "connecting" }
  | { type: "lobbyEntered" }
  | { type: "arrival" }
  | { type: "sessionStarted"; slideHasGeeky: boolean }
  | { type: "slideChanged"; slideId: string; hint: boolean; geeky: { action: GeekyActionId; say?: string } | null }
  | { type: "sendingSlow" }
  | { type: "responseAccepted"; editable: boolean }
  | { type: "responsesArriving" }
  | { type: "activityClosed" }
  | { type: "resultsPublished"; activityId: string; quizRatio: number | null }
  | { type: "quizVerdict"; correct: boolean }
  | { type: "timerLast10"; relevant: boolean }
  | { type: "timeUp" }
  | { type: "teamsFormed" }
  | { type: "ownTeamAssigned" }
  | { type: "scoreboardShown"; slideId: string; hasPoints: boolean }
  | { type: "celebrate" }
  | { type: "cheerStarted" }
  | { type: "cheerEnded" }
  | { type: "connectionLost" }
  | { type: "connectionRestored" }
  | { type: "error" }
  | { type: "sessionEnded" }
  | { type: "sessionGone" }
  | { type: "poked"; count: number; total: number };

export type GeekyCue = {
  /** Identidad para enfriamiento y fusión; por defecto el tipo de evento. */
  key: string;
  action: GeekyActionId;
  then?: GeekyActionId;
  params?: { angle?: number; dir?: 1 | -1 };
  /** Ánimo mientras dura la señal; después vuelve el de fondo (`baseMood`). */
  mood: GeekyMood;
  /** Momento del banco, o el texto literal de un slide. */
  say?: { line: GeekyLineKey } | { text: string };
  /** Solo las filas `poked`: la respuesta a un toque sí la oye el lector de pantalla. */
  announce?: true;
  /** 5 fin de sesión · 4 lo que debe verse ya · 3 acción propia y equipo · 2 transiciones · 1 entradas, pistas y toques · 0 ambiente. */
  priority: 0 | 1 | 2 | 3 | 4 | 5;
  /** No se repite la misma `key` antes de este tiempo. */
  cooldownMs: number;
  /** Vigencia desde que ocurrió el evento. */
  ttlMs: number;
  /** La PANTALLA (o el slide) a la que pertenece la señal: salir de ella la cancela. */
  scope?: string;
  /** Claves que esta señal retira al ofrecerse. */
  cancels?: readonly string[];
};

/** `screen`: pantalla actual de la superficie. `controlsNearby`: hay controles junto a Geeky (solo en el teléfono). */
export type DirectorContext = { screen: string; controlsNearby: boolean };

type Row = Omit<GeekyCue, "key"> & { key?: string };
type Table = { [K in RoomEvent["type"]]: (event: Extract<RoomEvent, { type: K }>, ctx: DirectorContext) => Row | null };

/** Fila con los valores por defecto de las tablas: enfriamiento 0 y `ttl` de 4 s. */
function row(action: GeekyActionId, mood: GeekyMood, priority: GeekyCue["priority"], line?: GeekyLineKey | null, extra: Partial<Row> = {}): Row {
  return { action, mood, ...(line ? { say: { line } } : {}), priority, cooldownMs: 0, ttlMs: GEEKY_TIMING.cueTtlMs, ...extra };
}

/** Ámbito de las señales de slide: el mismo `scope` que calcula cada superficie en vivo. */
const slideScope = (slideId: string) => `slide:${slideId}`;
const ENTER_TTL = GEEKY_TIMING.enterTtlMs;
const POKE_ACTIONS = ["giggle", "nod", "surprised"] as const satisfies readonly GeekyActionId[];

/**
 * Teléfono. Con `controlsNearby` (actividad abierta editable o Aplausómetro en curso) las acciones con
 * partículas (`celebrate`, `jumping`) se cambian por una contenida. Ninguna fila usa utilería (`tech-*`, `gg-*`).
 */
const PHONE: Table = {
  appEntered: (_e, ctx) => row("greet", "happy", 1, "greet", { ttlMs: ENTER_TTL, scope: ctx.screen }),
  joinPending: (_e, ctx) => row("thinking", "focused", 1, "joinPending", { scope: ctx.screen }),
  joinFailed: (_e, ctx) => row("shake", "worried", 4, "joinError", { scope: ctx.screen }),
  connecting: (_e, ctx) => row("running", "curious", 1, "connecting", { ttlMs: ENTER_TTL, scope: ctx.screen }),
  lobbyEntered: (_e, ctx) => row("waving", "happy", 1, "lobby", { ttlMs: ENTER_TTL, scope: ctx.screen }),
  arrival: () => null,
  sessionStarted: (_e, ctx) => row(ctx.controlsNearby ? "nod" : "jumping", "joy", 2, "sessionStarted"),
  // El `geeky` del slide es cosa del proyector: aquí solo cuenta si hay algo que hacer en el teléfono.
  slideChanged: (e) =>
    e.hint ? row("point", "curious", 1, "slideHint", { params: { angle: 90 }, cooldownMs: 12_000, scope: slideScope(e.slideId) }) : null,
  // Señal de espera: su ámbito es la pantalla, y en vivo cualquier cambio de slide la retira.
  sendingSlow: (_e, ctx) => row("thinking", "focused", 1, "sendingSlow", { scope: ctx.screen }),
  responseAccepted: (e) => row("nod", "happy", 3, e.editable ? "responseAcceptedEditable" : "responseAccepted"),
  responsesArriving: () => null,
  activityClosed: () => row("adjust", "curious", 2, "activityClosed"),
  resultsPublished: (e) => row("review", "curious", 2, "resultsPublished", { key: `results:${e.activityId}`, cooldownMs: 30_000 }),
  // Fallar es `adjust` («déjame ver otra vez»), no `failed`: ese queda para errores reales.
  quizVerdict: (e, ctx) =>
    e.correct ? row(ctx.controlsNearby ? "giggle" : "celebrate", "joy", 4, "quizCorrect") : row("adjust", "neutral", 4, "quizWrong"),
  timerLast10: (e) => (e.relevant ? row("get-attention", "focused", 2, "timerLast10") : null),
  timeUp: () => row("surprised", "neutral", 4, "timeUp"),
  teamsFormed: () => null,
  ownTeamAssigned: (_e, ctx) => row(ctx.controlsNearby ? "nod" : "waving", "happy", 3, "ownTeamAssigned"),
  scoreboardShown: (e) => row("review", "curious", 2, "scoreboardShown", { key: `scoreboard:${e.slideId}`, cooldownMs: 60_000 }),
  celebrate: (_e, ctx) => row(ctx.controlsNearby ? "giggle" : "celebrate", "joy", 4, "celebrate", { cooldownMs: 3000, ttlMs: 5000 }),
  cheerStarted: () => row("listen", "happy", 3, "cheer"),
  cheerEnded: () => row("giggle", "happy", 2),
  connectionLost: () => row("searching", "worried", 4, "connectionLost", { cooldownMs: 10_000 }),
  connectionRestored: () => row("nod", "happy", 3, "connectionRestored", { cooldownMs: 10_000, cancels: ["connectionLost"] }),
  error: () => row("failed", "worried", 4, "error", { cooldownMs: 5000 }),
  sessionEnded: () => row("waving", "love", 5, "sessionEnded", { ttlMs: ENTER_TTL }),
  sessionGone: () => row("shrug", "neutral", 5, "sessionGone", { ttlMs: ENTER_TTL }),
  poked: (e) =>
    e.count >= 5
      ? row("dizzy", "surprised", 2, "poke", { key: "poked:dizzy", announce: true, cooldownMs: 3200 })
      : row(POKE_ACTIONS[Math.abs(Math.trunc(e.total)) % POKE_ACTIONS.length] ?? "giggle", "happy", 1, "poke", { announce: true, cooldownMs: 700 }),
};

/**
 * Proyector. Calla en los cambios de slide corrientes: Geeky se mueve cuando el autor del deck lo pidió o
 * cuando la sala hizo algo. Ninguna fila lleva `announce`; `controlsNearby` es siempre `false` aquí.
 */
const PROJECTOR: Table = {
  appEntered: () => null,
  joinPending: () => null,
  joinFailed: () => null,
  connecting: (_e, ctx) => row("tech-network", "curious", 1, null, { ttlMs: ENTER_TTL, scope: ctx.screen }),
  lobbyEntered: (_e, ctx) => row("greet", "happy", 1, "projectorLobby", { ttlMs: ENTER_TTL, scope: ctx.screen }),
  arrival: () => row("waving", "happy", 0, "projectorArrival", { cooldownMs: 10_000 }),
  // Si el primer slide trae su propia señal, manda esa.
  sessionStarted: (e) => (e.slideHasGeeky ? null : row("jumping", "joy", 2)),
  slideChanged: (e) =>
    e.geeky
      ? row(e.geeky.action, "neutral", 2, null, {
          ...(e.geeky.action === "point" ? { params: { angle: 160 } } : {}),
          // el `say` del slide sale tal cual: es texto del presentador
          ...(e.geeky.say ? { say: { text: e.geeky.say } } : {}),
          ttlMs: 6000,
          scope: slideScope(e.slideId),
        })
      : null,
  sendingSlow: () => null,
  responseAccepted: () => null,
  responsesArriving: () => row("nod", "happy", 0, null, { cooldownMs: 8000 }),
  activityClosed: () => null,
  resultsPublished: (e) => {
    const extra = { key: `results:${e.activityId}`, cooldownMs: 30_000 };
    if (e.quizRatio === null) return row("review", "curious", 2, null, extra);
    return e.quizRatio >= 0.6 ? row("celebrate", "joy", 3, null, extra) : row("nod", "happy", 3, null, extra);
  },
  quizVerdict: () => null,
  timerLast10: () => row("get-attention", "focused", 2),
  timeUp: () => row("surprised", "neutral", 4, "projectorTimeUp"),
  // En barra o panel (`size="md"`) el envoltorio la baja a `nod` con `fitAction`; aquí se pide siempre `tech-connect`.
  teamsFormed: () => row("tech-connect", "joy", 3),
  ownTeamAssigned: () => null,
  scoreboardShown: (e) => {
    const extra = { key: `scoreboard:${e.slideId}`, cooldownMs: 60_000 };
    return e.hasPoints ? row("celebrate", "joy", 3, null, extra) : row("look-around", "curious", 3, null, extra);
  },
  celebrate: () => row("celebrate", "joy", 4, null, { cooldownMs: 3000, ttlMs: 5000 }),
  cheerStarted: () => row("listen", "happy", 3, "projectorCheer"),
  cheerEnded: () => row("celebrate", "joy", 3),
  // El proyector no muestra texto de conexión y Geeky no puede ser el único portador del mensaje.
  connectionLost: () => null,
  connectionRestored: () => null,
  error: () => row("failed", "worried", 4, null, { cooldownMs: 5000 }),
  sessionEnded: () => row("waving", "love", 5, null, { ttlMs: ENTER_TTL }),
  sessionGone: () => row("shrug", "neutral", 5, null, { ttlMs: ENTER_TTL }),
  poked: () => null,
};

/** Evento de la sala → señal para Geeky, o `null`. El panel del presentador nunca anima a Geeky. */
export function directGeeky(surface: Surface, event: RoomEvent, ctx: DirectorContext): GeekyCue | null {
  if (surface === "presenter") return null;
  const table = surface === "phone" ? PHONE : PROJECTOR;
  const found = (table[event.type] as (event: RoomEvent, ctx: DirectorContext) => Row | null)(event, ctx);
  return found ? { key: event.type, ...found } : null;
}

/**
 * Ánimo del reposo (primera coincidencia), derivado del estado y no de eventos. En la sala de espera del teléfono
 * reposa `curious` (una ceja arriba, atento) y no `happy`: el párpado inferior de `happy`, quieto y a tamaño de
 * teléfono, se lee como cansancio. En el proyector la sala sigue `happy`.
 */
export function baseMood(
  surface: Surface,
  s: { offline: boolean; lobby: boolean; ended: boolean; activityOpen: boolean; answered: boolean },
): GeekyMood {
  if (surface === "presenter") return "neutral";
  if (s.ended) return "love";
  if (surface === "phone" && s.offline) return "worried";
  if (s.lobby) return surface === "phone" ? "curious" : "happy";
  if (surface === "phone" && s.activityOpen && !s.answered) return "curious";
  return "neutral";
}
