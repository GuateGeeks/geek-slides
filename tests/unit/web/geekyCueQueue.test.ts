import { describe, expect, it } from "vitest";
import type { GeekyActionId } from "../../../src/components/geeky/catalog";
import { busyMs, emptyQueue, reduceCueQueue, type QueueAction, type QueueState } from "../../../src/lib/geeky/cueQueue";
import type { GeekyCue } from "../../../src/lib/geeky/director";

/** Señal construida a mano: `nod` (1100 ms + 400 de respiro), sin enfriamiento y con 4 s de vigencia. */
function cue(key: string, priority: GeekyCue["priority"], extra: Partial<GeekyCue> = {}): GeekyCue {
  return { key, action: "nod", mood: "happy", priority, cooldownMs: 0, ttlMs: 4000, ...extra };
}

const run = (state: QueueState, ...actions: QueueAction[]): QueueState => actions.reduce(reduceCueQueue, state);
const offer = (c: GeekyCue, now: number): QueueAction => ({ type: "offer", cue: c, now });
const tick = (now: number): QueueAction => ({ type: "tick", now });
const scope = (value: string | null, now: number): QueueAction => ({ type: "scope", scope: value, now });

describe("busyMs", () => {
  it("busyMs: acción única = ms + 400; bucle = min(2 ciclos, 5000) + 400; con then suma la encadenada", () => {
    expect(busyMs(cue("a", 1, { action: "nod" }))).toBe(1500);
    expect(busyMs(cue("a", 1, { action: "thinking" }))).toBe(5400);
    expect(busyMs(cue("a", 1, { action: "review" }))).toBe(5400);
    // `running` y `listen` dan dos ciclos de 3 s: el tope de 5 s manda
    expect(busyMs(cue("a", 1, { action: "running" }))).toBe(5400);
    expect(busyMs(cue("a", 1, { action: "waving", then: "nod" }))).toBe(3200 + 1100 + 400);
  });
});

describe("reduceCueQueue", () => {
  it("emptyQueue es la cola vacía", () => {
    expect(emptyQueue).toEqual({ current: null, next: null, lastAt: {}, said: null, turns: {}, seq: 0 });
  });

  it("la primera señal empieza ya: seq, startedAt, until y eventAt", () => {
    const s = run(emptyQueue, offer(cue("a", 1), 1000));
    expect(s.current).toEqual({ cue: cue("a", 1), seq: 1, startedAt: 1000, until: 2500, eventAt: 1000 });
    expect(s.seq).toBe(1);
    expect(s.lastAt).toEqual({ a: 1000 });
    expect(s.next).toBeNull();
  });

  it("40 llegadas en 2 s con enfriamiento de 10 s → una sola señal", () => {
    const arrival = cue("arrival", 0, { action: "waving", cooldownMs: 10_000 });
    let s = emptyQueue;
    for (let i = 0; i < 40; i++) s = reduceCueQueue(s, offer(arrival, i * 50));
    expect(s.seq).toBe(1);
    expect(s.current?.startedAt).toBe(0);
    expect(s.next).toBeNull();
    // ya terminó de sonar, pero el enfriamiento sigue: tampoco vuelve a empezar
    s = run(s, tick(3600), offer(arrival, 9999));
    expect(s.seq).toBe(1);
    expect(s.current).toBeNull();
    // pasado el enfriamiento, sí
    s = run(s, offer(arrival, 10_000));
    expect(s.seq).toBe(2);
    expect(s.current?.startedAt).toBe(10_000);
  });

  it("el enfriamiento es por clave: otra clave no espera", () => {
    const s = run(emptyQueue, offer(cue("results:a1", 2, { cooldownMs: 30_000 }), 0), tick(1500), offer(cue("results:a2", 2, { cooldownMs: 30_000 }), 2000));
    expect(s.current?.cue.key).toBe("results:a2");
    expect(run(s, tick(3500), offer(cue("results:a1", 2, { cooldownMs: 30_000 }), 4000)).current).toBeNull();
  });

  it("mayor prioridad interrumpe; igual espera; prioridad 0 se descarta si hay algo sonando; misma clave se funde", () => {
    const base = run(emptyQueue, offer(cue("a", 2), 0));
    // mayor prioridad: empieza ya
    const interrupted = run(base, offer(cue("b", 3), 100));
    expect(interrupted.current).toMatchObject({ cue: { key: "b" }, seq: 2, startedAt: 100 });
    expect(interrupted.next).toBeNull();
    // igual prioridad: espera su turno
    const waiting = run(base, offer(cue("b", 2), 100));
    expect(waiting.current?.cue.key).toBe("a");
    expect(waiting.next).toEqual({ cue: cue("b", 2), eventAt: 100 });
    expect(waiting.seq).toBe(1);
    // menor prioridad (no 0): también espera
    expect(run(base, offer(cue("b", 1), 100)).next?.cue.key).toBe("b");
    // prioridad 0 con algo sonando: fuera
    expect(run(base, offer(cue("b", 0), 100))).toEqual(base);
    // misma clave que la actual: se funde
    expect(run(base, offer(cue("a", 2), 100))).toEqual(base);
  });

  it("el puesto de espera es uno: lo toma una prioridad igual o mayor que la que espera, no una menor", () => {
    const base = run(emptyQueue, offer(cue("a", 4), 0), offer(cue("b", 2), 100));
    expect(run(base, offer(cue("c", 2), 200)).next?.cue.key).toBe("c");
    expect(run(base, offer(cue("c", 3), 200)).next?.cue.key).toBe("c");
    expect(run(base, offer(cue("c", 1), 200)).next?.cue.key).toBe("b");
  });

  it("la que espera empieza en tick si sigue dentro de su ttl; si no, se descarta", () => {
    const base = run(emptyQueue, offer(cue("a", 2), 0), offer(cue("b", 2), 100));
    const promoted = run(base, tick(1500));
    expect(promoted.current).toEqual({ cue: cue("b", 2), seq: 2, startedAt: 1500, until: 3000, eventAt: 100 });
    expect(promoted.next).toBeNull();
    expect(promoted.lastAt).toEqual({ a: 0, b: 1500 });
    // vigencia de 1 s desde que ocurrió (a los 100 ms): a los 1500 ya no vale
    const stale = run(emptyQueue, offer(cue("a", 2), 0), offer(cue("b", 2, { ttlMs: 1000 }), 100), tick(1500));
    expect(stale.current).toBeNull();
    expect(stale.next).toBeNull();
    expect(stale.seq).toBe(1);
  });

  it("una oferta con la actual ya terminada promueve antes a la que espera", () => {
    const s = run(emptyQueue, offer(cue("a", 2), 0), offer(cue("b", 2), 100), offer(cue("c", 2), 1600));
    expect(s.current?.cue.key).toBe("b");
    expect(s.current?.startedAt).toBe(1600);
    expect(s.next?.cue.key).toBe("c");
  });

  it("tras tick en until, said sigue puesto; tras scope a otra pantalla es null", () => {
    const connecting = cue("connecting", 1, { action: "running", say: { line: "connecting" }, scope: "connecting", ttlMs: 15_000 });
    const started = run(emptyQueue, offer(connecting, 0));
    expect(started.said).toEqual({ line: { line: "connecting" }, seq: 1, index: 0, scope: "connecting" });
    const ended = run(started, tick(started.current!.until));
    expect(ended.current).toBeNull();
    expect(ended.said).toEqual(started.said);
    expect(ended.seq).toBe(1);
    const moved = run(ended, scope("lobby", 6000));
    expect(moved.said).toBeNull();
    // el mismo ámbito no retira nada
    expect(run(ended, scope("connecting", 6000))).toBe(ended);
  });

  it("una señal sin frase borra la anterior; una sin ámbito sobrevive al cambio de pantalla", () => {
    const withLine = run(emptyQueue, offer(cue("a", 3, { say: { text: "Mira" } }), 0));
    expect(withLine.said).toEqual({ line: { text: "Mira" }, seq: 1, index: 0 });
    const afterScope = run(withLine, scope("slide:s2", 100));
    expect(afterScope).toBe(withLine);
    expect(run(withLine, offer(cue("b", 4), 200)).said).toBeNull();
  });

  it("connecting a 0 ms y lobbyEntered a 600 ms tras cambiar el scope a lobby → la actual es lobbyEntered con startedAt 600", () => {
    const connecting = cue("connecting", 1, { action: "running", say: { line: "connecting" }, scope: "connecting", ttlMs: 15_000 });
    const lobbyEntered = cue("lobbyEntered", 1, { action: "waving", say: { line: "lobby" }, scope: "lobby", ttlMs: 15_000 });
    const s = run(emptyQueue, scope("connecting", 0), offer(connecting, 0), scope("lobby", 600), offer(lobbyEntered, 600));
    expect(s.current).toMatchObject({ cue: { key: "lobbyEntered" }, startedAt: 600, eventAt: 600 });
    expect(s.said).toEqual({ line: { line: "lobby" }, seq: s.current!.seq, index: 0, scope: "lobby" });
    expect(s.next).toBeNull();
  });

  it("al cambiar el scope se retira también la que espera de otro ámbito y se promueve la que sigue valiendo", () => {
    const slideCue = cue("slideChanged", 1, { scope: "slide:s1" });
    const other = cue("responseAccepted", 1);
    // la actual es del slide y espera una sin ámbito: al salir del slide empieza la que espera
    const promoted = run(emptyQueue, offer(slideCue, 0), offer(other, 100), scope("slide:s2", 300));
    expect(promoted.current).toMatchObject({ cue: { key: "responseAccepted" }, startedAt: 300, eventAt: 100 });
    // la actual no tiene ámbito y la que espera es del slide: solo se va la que espera, y seq no cambia
    const kept = run(emptyQueue, offer(other, 0), offer(slideCue, 100), scope("slide:s2", 300));
    expect(kept.current?.cue.key).toBe("responseAccepted");
    expect(kept.next).toBeNull();
    expect(kept.seq).toBe(1);
  });

  it("connectionRestored 1.2 s después de connectionLost la cancela", () => {
    const lost = cue("connectionLost", 4, { action: "searching", mood: "worried", say: { line: "connectionLost" }, cooldownMs: 10_000 });
    const restored = cue("connectionRestored", 3, { say: { line: "connectionRestored" }, cooldownMs: 10_000, cancels: ["connectionLost"] });
    const offline = run(emptyQueue, offer(lost, 0));
    expect(offline.current?.until).toBe(5400);
    const back = run(offline, offer(restored, 1200));
    // sin `cancels` habría esperado: tiene menos prioridad que la que sonaba
    expect(back.current).toMatchObject({ cue: { key: "connectionRestored" }, startedAt: 1200, seq: 3 });
    expect(back.said).toEqual({ line: { line: "connectionRestored" }, seq: 3, index: 0 });
    expect(back.seq).toBe(3);
    expect(back.next).toBeNull();
  });

  it("cancels también retira a la que espera, sin subir seq si la actual sigue", () => {
    const lost = cue("connectionLost", 4, { action: "searching", cooldownMs: 10_000 });
    const restored = cue("connectionRestored", 3, { cooldownMs: 10_000, cancels: ["connectionLost"] });
    const s = run(emptyQueue, offer(cue("sessionEnded", 5, { action: "waving" }), 0), offer(lost, 100), offer(restored, 1300));
    expect(s.current?.cue.key).toBe("sessionEnded");
    expect(s.next?.cue.key).toBe("connectionRestored");
    expect(s.seq).toBe(1);
  });

  it("una oferta que cae por enfriamiento también cancela lo que nombra", () => {
    const lost = cue("connectionLost", 4, { action: "searching", cooldownMs: 0 });
    const restored = cue("connectionRestored", 3, { cooldownMs: 10_000, cancels: ["connectionLost"] });
    const s = run(emptyQueue, offer(restored, 0), tick(1500), offer(lost, 2000), offer(restored, 3000));
    expect(s.current).toBeNull();
    expect(s.seq).toBe(3);
  });

  it("seq sube al cancelar (scope, cancels) y no al terminar por tick", () => {
    const scoped = cue("connecting", 1, { scope: "connecting" });
    const started = run(emptyQueue, offer(scoped, 0));
    expect(started.seq).toBe(1);
    // termina por tiempo: misma clave de reproducción
    expect(run(started, tick(1500)).seq).toBe(1);
    // cancelada por cambio de pantalla
    const byScope = run(started, scope("lobby", 300));
    expect(byScope.current).toBeNull();
    expect(byScope.seq).toBe(2);
    // cancelada por `cancels`, aunque la que cancela no llegue a sonar (enfriamiento)
    const canceller = cue("b", 1, { cancels: ["connecting"], cooldownMs: 60_000 });
    const byCancels = run(emptyQueue, offer(canceller, 0), tick(1500), offer(scoped, 2000), offer(canceller, 2300));
    expect(byCancels.current).toBeNull();
    expect(byCancels.seq).toBe(3);
  });

  it("turns: cada inicio de una señal con frase del banco avanza el turno de ese momento", () => {
    const poke = cue("poked", 1, { say: { line: "poke" }, cooldownMs: 700 });
    let s = run(emptyQueue, offer(poke, 0));
    expect(s.turns).toEqual({ poke: 1 });
    expect(s.said?.index).toBe(0);
    s = run(s, offer(poke, 2500));
    expect(s.turns).toEqual({ poke: 2 });
    expect(s.said?.index).toBe(1);
    // otro momento lleva su propia cuenta; una frase literal y una señal muda no cuentan
    s = run(s, offer(cue("a", 3, { say: { line: "responseAccepted" } }), 2600));
    expect(s.turns).toEqual({ poke: 2, responseAccepted: 1 });
    expect(s.said).toMatchObject({ line: { line: "responseAccepted" }, index: 0 });
    s = run(s, offer(cue("b", 4, { say: { text: "Mira" } }), 2700), offer(cue("c", 5), 2800));
    expect(s.turns).toEqual({ poke: 2, responseAccepted: 1 });
    // una oferta descartada no avanza el turno
    expect(run(s, offer(cue("d", 1, { say: { line: "poke" } }), 2900)).turns).toEqual({ poke: 2, responseAccepted: 1 });
  });

  it("toques: cinco cada 300 ms acaban en dizzy (la clave poked:dizzy, prioridad 2, interrumpe a poked); aislados cada 2500 ms alternan giggle, nod, surprised", () => {
    const ACTIONS = ["giggle", "nod", "surprised"] as const satisfies readonly GeekyActionId[];
    // valores de la tabla del teléfono: poked { priority 1, cooldownMs 700 } y poked:dizzy { priority 2, cooldownMs 3200 }
    const poked = (count: number, total: number): GeekyCue =>
      count >= 5
        ? cue("poked:dizzy", 2, { action: "dizzy", mood: "surprised", say: { line: "poke" }, announce: true, cooldownMs: 3200 })
        : cue("poked", 1, { action: ACTIONS[total % 3]!, say: { line: "poke" }, announce: true, cooldownMs: 700 });

    // ráfaga a 0, 300, 600, 900 y 1200 ms
    let s = emptyQueue;
    const seqs: number[] = [];
    for (let i = 0; i < 5; i++) {
      s = reduceCueQueue(s, offer(poked(i + 1, i), i * 300));
      seqs.push(s.seq);
    }
    // suena la de 0; las de 300 y 600 caen por enfriamiento y la de 900 por misma clave; la quinta interrumpe
    expect(seqs).toEqual([1, 1, 1, 1, 2]);
    expect(s.current).toMatchObject({ cue: { key: "poked:dizzy", action: "dizzy" }, startedAt: 1200 });
    expect(s.next).toBeNull();

    // aislados: 2500 ms entre toques (más que el busyMs más largo, surprised: 1600 + 400)
    s = emptyQueue;
    const played: string[] = [];
    for (let total = 0; total < 6; total++) {
      s = reduceCueQueue(s, offer(poked(1, total), total * 2500));
      expect(s.current?.startedAt).toBe(total * 2500);
      played.push(s.current!.cue.action);
    }
    expect(played).toEqual(["giggle", "nod", "surprised", "giggle", "nod", "surprised"]);
    expect(s.seq).toBe(6);
  });

  it("tick con now < until no cambia nada; con now >= until vacía current", () => {
    const started = run(emptyQueue, offer(cue("a", 2), 0));
    expect(run(started, tick(1499))).toBe(started);
    const ended = run(started, tick(1500));
    expect(ended.current).toBeNull();
    expect(ended.lastAt).toEqual({ a: 0 });
    // sin nada sonando ni esperando, tick no crea un estado nuevo
    expect(run(ended, tick(9000))).toBe(ended);
    expect(run(emptyQueue, tick(0))).toBe(emptyQueue);
  });

  it("reset devuelve emptyQueue", () => {
    const busy = run(emptyQueue, offer(cue("a", 2, { say: { line: "poke" } }), 0), offer(cue("b", 2), 100));
    expect(run(busy, { type: "reset" })).toBe(emptyQueue);
  });

  it("no muta el estado que recibe", () => {
    const started = run(emptyQueue, offer(cue("a", 2, { say: { line: "poke" } }), 0));
    const copy = structuredClone(started);
    run(started, offer(cue("b", 3, { say: { line: "poke" } }), 100), tick(5000), scope("x", 6000));
    expect(started).toEqual(copy);
    expect(emptyQueue).toEqual({ current: null, next: null, lastAt: {}, said: null, turns: {}, seq: 0 });
  });
});
