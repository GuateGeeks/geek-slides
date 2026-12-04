import { GEEKY_ACTIONS, type GeekyActionId, type GeekyActionMeta, type GeekyMood } from "./catalog";
import { GEEKY_TIMING as T } from "./timing";

/** Lo único que el controlador usa del actor real (subconjunto de `GeekyActor` 1.2.0, comprobado contra `src/live/actor.mjs` y `types/index.d.mts`). */
export interface GeekyActorLike {
  play(
    action: string,
    options?: { loop?: boolean; blend?: number; restart?: boolean; params?: object; then?: string },
  ): Promise<unknown>;
  stop(): Promise<unknown>;
  setMood(mood: string): unknown;
  setSpeed(rate: number): unknown;
  pause(): unknown;
  resume(): unknown;
  setReducedMotion(value: boolean | "system"): unknown;
  poke(x?: number, y?: number): unknown;
  /** Se usa "end": { id }. */
  on(type: string, listener: (data: any) => void): () => unknown;
  /** `particles` (número) viene en el resto. */
  getState(): { action: string; [key: string]: unknown };
  /** Parpadeo en curso ⇔ `blinkState.t >= 0`. */
  brain: { blinkState: { t: number }; blinkNow(): unknown };
  destroy(): void;
}

export type ControllerEnv = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  random(): number;
};

export type PlayCue = {
  action: GeekyActionId;
  then?: GeekyActionId;
  params?: { angle?: number; dir?: 1 | -1 };
  /** `Date.now()` del momento que originó la señal. */
  at: number;
  ttlMs: number;
};

type Gates = { visible: boolean; reduced: boolean };
type PlayOptions = NonNullable<Parameters<GeekyActorLike["play"]>[1]>;

const defaultEnv: ControllerEnv = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  random: () => Math.random(),
};

/** Gestos de ambiente (sala de espera): cortos y terminan solos. */
const FIDGETS: readonly GeekyActionId[] = ["look-around", "adjust", "polish"];
/** Medio lente en unidades del personaje: adónde apunta un toque a la izquierda o a la derecha. */
const POKE_OFFSET = 12.5;
/** Un bucle que vuelve a verse solo se retoma si le queda al menos esto de su tope. */
const LOOP_RESUME_MIN_MS = 1000;

function metaOf(action: string): GeekyActionMeta | null {
  return Object.hasOwn(GEEKY_ACTIONS, action) ? GEEKY_ACTIONS[action as GeekyActionId] : null;
}

function loopBudget(meta: GeekyActionMeta): number {
  return Math.min(meta.ms * T.loopCycles, T.loopBudgetMs);
}

/**
 * Reproduce señales en un actor de Geeky Live y garantiza que siempre termina en reposo (spec 9.5):
 * pose canónica, actor en pausa, sin `requestAnimationFrame` ni temporizadores dentro de la librería.
 * Nunca espera la promesa de `play()`: se guía por el evento `end` y por temporizadores propios.
 * Sin React ni DOM; nunca lanza hacia quien lo llama.
 */
export class GeekyController {
  private dead = false;
  private awake = false;
  /** Hay una acción sonando (entre `play` y su final): un toque no cambia entonces cuándo se asienta. */
  private acting = false;
  private gates: Gates = { visible: false, reduced: false };
  /** Único temporizador de la secuencia en curso (tope de bucle, seguro, asentado, pose quieta). */
  private timer: unknown = null;
  private ambientTimer: unknown = null;
  private ambient: "none" | "calm" = "none";
  private ambientUntil = 0;
  private nextFidgetAt = 0;
  /** Bucle recordado: se retoma al volver a verse si aún le queda tope. */
  private loop: { cue: PlayCue; startedAt: number } | null = null;
  /** Acciones de la cadena cuyo `end` falta por llegar. */
  private chain: string[] = [];
  private speed = 1;
  private readonly offEnd: () => unknown;

  constructor(
    private readonly actor: GeekyActorLike,
    private readonly env: ControllerEnv = defaultEnv,
    /** Aviso de despierto / en reposo (el envoltorio lo refleja en `data-awake`). */
    private readonly onState: (awake: boolean) => void = () => {},
  ) {
    // Sin protección a propósito: si el actor nace roto, el envoltorio lo destruye y se queda con el estático.
    actor.pause();
    actor.setReducedMotion(true);
    this.offEnd = actor.on("end", (data: { id?: unknown } | undefined) => this.onEnd(String(data?.id ?? "")));
  }

  /** Puertas: todas deben cumplirse para moverse; al cerrarse una, reposo inmediato. */
  setGates(next: { visible: boolean; reduced: boolean }): void {
    if (this.dead) return;
    const was = this.gates;
    if (was.visible === next.visible && was.reduced === next.reduced) return;
    this.gates = { visible: next.visible, reduced: next.reduced };
    const closed = (was.visible && !next.visible) || (!was.reduced && next.reduced);
    if (closed || (this.awake && (!next.visible || next.reduced))) this.rest();
    if (next.visible && !was.visible) {
      this.touchAmbient();
      if (this.resumeLoop()) return;
    }
    this.scheduleAmbient();
  }

  perform(cue: PlayCue): void {
    if (this.dead) return;
    if (cue.action === "idle") {
      this.loop = null;
      if (this.awake) this.blendBack();
      else if (this.timer !== null || this.currentAction() !== "idle") this.rest();
      return;
    }
    const meta = metaOf(cue.action);
    if (!meta) return;
    const now = this.env.now();
    // Señal vieja (Live que llega tarde): una celebración 6 s después es peor que ninguna.
    if (now - cue.at > cue.ttlMs) return;
    this.loop = meta.loop ? { cue, startedAt: now } : null;
    // No visible: la acción única se descarta; el bucle queda recordado.
    if (!this.gates.visible) return;
    this.touchAmbient();
    this.play(cue, meta, loopBudget(meta));
  }

  /** Repinta incluso en reposo: la pose quieta lleva el ánimo. */
  setMood(mood: GeekyMood): void {
    if (this.dead) return;
    this.safe(() => this.actor.setMood(mood));
  }

  setAmbient(mode: "none" | "calm"): void {
    if (this.dead || mode === this.ambient) return;
    this.ambient = mode;
    this.touchAmbient();
    this.scheduleAmbient();
  }

  /** Toque: despierta 700 ms para que el aplastamiento se vea bajo el dedo, y asienta. */
  poke(side: -1 | 0 | 1 = 0): void {
    // En reposo forzado (oculto o movimiento reducido) no se toca al actor: no debe quedar un impulso guardado.
    if (this.dead || !this.gates.visible || this.gates.reduced) return;
    this.touchAmbient();
    const x = side === 0 ? 0 : side * POKE_OFFSET;
    if (this.awake && this.acting) {
      this.safe(() => this.actor.poke(x, 0));
      return;
    }
    this.clear();
    this.wake();
    this.safe(() => this.actor.poke(x, 0));
    this.timer = this.env.setTimeout(() => this.settle(0), T.pokeAwakeMs);
  }

  dispose(): void {
    if (this.dead) return;
    this.dead = true;
    this.clear();
    this.clearAmbient();
    this.loop = null;
    this.chain = [];
    this.safe(() => this.offEnd());
    this.safe(() => this.actor.destroy());
  }

  // ——— secuencia ———

  private play(cue: PlayCue, meta: GeekyActionMeta, budgetMs: number): void {
    this.clear();
    this.clearAmbient();
    this.chain = [];
    this.acting = false;
    const options: PlayOptions = { restart: true };
    if (cue.params) options.params = cue.params;

    if (this.gates.reduced) {
      // El actor sigue en pausa y en modo reducido: `play` solo repinta la pose quieta de la acción.
      if (meta.reducedStill === false) {
        if (this.timer !== null || this.currentAction() !== "idle") this.rest();
        return;
      }
      if (!this.tryPlay(cue.action, options)) {
        this.rest();
        return;
      }
      if (!meta.loop) this.timer = this.env.setTimeout(() => this.rest(), Math.min(meta.ms, T.reducedHoldMs));
      return;
    }

    const then = !meta.loop && cue.then ? metaOf(cue.then) : null;
    if (then && cue.then) options.then = cue.then;
    // Ningún movimiento automático pasa de 5 s: una acción única más larga se acelera (como mucho 1.2×).
    const speed = meta.loop ? 1 : Math.max(1, meta.ms / T.maxActionMs, (then?.ms ?? 0) / T.maxActionMs);
    this.wake();
    this.setSpeed(speed);
    if (!this.tryPlay(cue.action, options)) {
      this.rest();
      return;
    }
    this.acting = true;
    if (meta.loop) {
      this.timer = this.env.setTimeout(() => this.blendBack(), budgetMs);
    } else {
      this.chain = then && cue.then ? [cue.action, cue.then] : [cue.action];
      const total = (meta.ms + (then?.ms ?? 0)) / speed;
      this.timer = this.env.setTimeout(() => this.settle(0), total + T.failSafeMs);
    }
  }

  private onEnd(id: string): void {
    if (this.dead || !this.awake || this.chain[0] !== id) return;
    this.chain.shift();
    if (this.chain.length > 0) return;
    this.acting = false;
    this.clear();
    this.timer = this.env.setTimeout(() => this.settle(0), T.settleMs);
  }

  /** Fin de un bucle o `idle` estando despierto: mezcla de vuelta al reposo y asienta. */
  private blendBack(): void {
    if (this.dead) return;
    this.loop = null;
    this.chain = [];
    this.acting = false;
    this.clear();
    this.safe(() => this.actor.stop());
    this.timer = this.env.setTimeout(() => this.settle(0), T.settleMs);
  }

  /** Espera a que no quede acción, partículas ni parpadeo, y reposa dentro de un parpadeo para que las pupilas no salten. */
  private settle(retry: number): void {
    if (this.dead) return;
    this.acting = false;
    if (this.isBusy() && retry < T.settleMaxRetries) {
      this.timer = this.env.setTimeout(() => this.settle(retry + 1), T.settleRetryMs);
      return;
    }
    this.safe(() => this.actor.brain.blinkNow());
    this.timer = this.env.setTimeout(() => this.rest(), T.settleBlinkMs);
  }

  private isBusy(): boolean {
    try {
      const state = this.actor.getState();
      return state.action !== "idle" || Number(state.particles) > 0 || this.actor.brain.blinkState.t >= 0;
    } catch {
      return false;
    }
  }

  private currentAction(): string {
    try {
      return this.actor.getState().action;
    } catch {
      return "idle";
    }
  }

  private wake(): void {
    if (this.awake) return;
    this.awake = true;
    this.clearAmbient();
    this.safe(() => this.actor.setReducedMotion(false));
    this.safe(() => this.actor.resume());
    this.notify(true);
  }

  /**
   * Reposo: actor en pausa y en modo reducido, pose canónica pintada una vez (la pinta `setReducedMotion(true)`).
   * Lo que queda en pantalla es esa pose: con los ojos abiertos y las pupilas a la vista.
   */
  private rest(): void {
    if (this.dead) return;
    const wasAwake = this.awake;
    this.clear();
    this.awake = false;
    this.acting = false;
    this.chain = [];
    // El parpadeo dentro del que se reposa se da por terminado ANTES de pintar la pose quieta: así esa pintura,
    // que es la última, nunca lleva los párpados cerrados (aunque el motor pintara el parpadeo en modo reducido),
    // y el siguiente despertar no empieza con un parpadeo a medias.
    this.safe(() => {
      const blink = this.actor.brain.blinkState;
      if (blink.t >= 0) blink.t = -1;
    });
    this.safe(() => this.actor.pause());
    this.safe(() => this.actor.setReducedMotion(true));
    this.setSpeed(1);
    if (this.currentAction() !== "idle") this.tryPlay("idle", { blend: 0 });
    if (wasAwake) this.notify(false);
    this.scheduleAmbient();
  }

  private resumeLoop(): boolean {
    const memory = this.loop;
    if (!memory) return false;
    const meta = metaOf(memory.cue.action);
    const now = this.env.now();
    const budget = meta ? loopBudget(meta) : 0;
    const left = budget - (now - memory.startedAt);
    if (!meta || left < LOOP_RESUME_MIN_MS || now - memory.cue.at > memory.cue.ttlMs + budget) {
      this.loop = null;
      return false;
    }
    this.play(memory.cue, meta, left);
    return true;
  }

  // ——— ambiente ———

  /** La ventana de ambiente dura 60 s desde la última señal, toque o vuelta a la vista. */
  private touchAmbient(): void {
    this.ambientUntil = this.env.now() + T.ambientWindowMs;
    this.nextFidgetAt = 0;
  }

  private scheduleAmbient(): void {
    this.clearAmbient();
    if (this.dead || this.awake || this.timer !== null) return;
    if (this.ambient !== "calm" || !this.gates.visible || this.gates.reduced) return;
    const now = this.env.now();
    if (this.nextFidgetAt === 0) this.nextFidgetAt = now + this.between(T.ambientFidgetMinMs, T.ambientFidgetMaxMs);
    const wait = this.between(T.ambientBlinkMinMs, T.ambientBlinkMaxMs);
    // Pasada la ventana Geeky queda quieto hasta que pase algo: no se deja ningún temporizador pendiente.
    if (now + wait >= this.ambientUntil) return;
    this.ambientTimer = this.env.setTimeout(() => {
      this.ambientTimer = null;
      if (this.dead || this.awake || this.timer !== null) return;
      const at = this.env.now();
      if (at >= this.nextFidgetAt) {
        this.nextFidgetAt = at + this.between(T.ambientFidgetMinMs, T.ambientFidgetMaxMs);
        const action = FIDGETS[Math.min(FIDGETS.length - 1, Math.floor(this.env.random() * FIDGETS.length))] ?? "adjust";
        this.play({ action, at, ttlMs: T.cueTtlMs }, GEEKY_ACTIONS[action], 0);
      } else {
        this.wake();
        this.safe(() => this.actor.brain.blinkNow());
        this.timer = this.env.setTimeout(() => this.rest(), T.blinkAwakeMs);
      }
    }, wait);
  }

  private between(min: number, max: number): number {
    return min + this.env.random() * (max - min);
  }

  // ——— utilidades ———

  private setSpeed(rate: number): void {
    if (rate === this.speed) return;
    this.speed = rate;
    this.safe(() => this.actor.setSpeed(rate));
  }

  private notify(awake: boolean): void {
    try {
      this.onState(awake);
    } catch {
      /* decorativo */
    }
  }

  private clear(): void {
    if (this.timer !== null) this.env.clearTimeout(this.timer);
    this.timer = null;
  }

  private clearAmbient(): void {
    if (this.ambientTimer !== null) this.env.clearTimeout(this.ambientTimer);
    this.ambientTimer = null;
  }

  /** `play()` nunca se espera; si lanza (id desconocido, actor destruido) devuelve `false`, y un rechazo se traga. */
  private tryPlay(action: string, options: PlayOptions): boolean {
    try {
      const played = this.actor.play(action, options);
      if (played && typeof (played as Promise<unknown>).then === "function") {
        (played as Promise<unknown>).then(undefined, () => undefined);
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Geeky es decorativo: un fallo del actor nunca tumba la pantalla. */
  private safe(fn: () => unknown): void {
    try {
      const result = fn();
      if (result && typeof (result as Promise<unknown>).then === "function") {
        (result as Promise<unknown>).then(undefined, () => undefined);
      }
    } catch {
      /* decorativo */
    }
  }
}
