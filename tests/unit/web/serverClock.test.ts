import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (snap: { val: () => unknown }) => void;
const listeners = new Map<string, Listener[]>();
const onValue = vi.fn((r: { path: string }, cb: Listener) => {
  listeners.set(r.path, [...(listeners.get(r.path) ?? []), cb]);
  return () => undefined;
});
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  onValue: (r: { path: string }, cb: Listener) => onValue(r, cb),
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));

const OFFSET = ".info/serverTimeOffset";
const CONNECTED = ".info/connected";
const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);

/** El módulo guarda su estado a nivel de archivo: cada prueba carga una copia nueva. */
async function load() {
  return import("../../../src/lib/serverClock");
}
function emit(path: string, value: unknown) {
  for (const cb of listeners.get(path) ?? []) cb({ val: () => value });
}
const paths = () => onValue.mock.calls.map(([r]) => r.path);

beforeEach(() => {
  vi.resetModules();
  listeners.clear();
  onValue.mockClear();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("serverClock", () => {
  it("registra dos oyentes .info una sola vez aunque se llame tres veces", async () => {
    const clock = await load();
    expect(onValue).not.toHaveBeenCalled();
    clock.startServerClock();
    clock.startServerClock();
    clock.startServerClock();
    expect(paths()).toEqual([OFFSET, CONNECTED]);
    // Las lecturas tampoco vuelven a registrar.
    clock.serverNow();
    clock.isRealtimeConnected();
    clock.isServerClockSettled();
    expect(onValue).toHaveBeenCalledTimes(2);
  });

  it("sin desfase no está asentado y serverNow() es el reloj del dispositivo", async () => {
    const clock = await load();
    clock.startServerClock();
    expect(clock.isServerClockSettled()).toBe(false);
    expect(clock.serverNow()).toBe(T0);
    // Antes del saludo de la conexión, `.info/serverTimeOffset` llega sin valor.
    emit(OFFSET, null);
    expect(clock.isServerClockSettled()).toBe(false);
    expect(clock.serverNow()).toBe(Date.now());
    vi.advanceTimersByTime(1200);
    expect(clock.isServerClockSettled()).toBe(false);
    expect(clock.serverNow()).toBe(T0 + 1200);
  });

  it("con desfase 5000 está asentado y serverNow() = Date.now() + 5000", async () => {
    const clock = await load();
    clock.startServerClock();
    emit(OFFSET, 5000);
    expect(clock.isServerClockSettled()).toBe(true);
    expect(clock.serverNow()).toBe(Date.now() + 5000);
    vi.advanceTimersByTime(750);
    expect(clock.serverNow()).toBe(T0 + 750 + 5000);
    // Un desfase negativo o de cero exacto también es un desfase real.
    emit(OFFSET, -1234);
    expect(clock.serverNow()).toBe(Date.now() - 1234);
    emit(OFFSET, 0);
    expect(clock.isServerClockSettled()).toBe(true);
    expect(clock.serverNow()).toBe(Date.now());
  });

  it("un valor que no es un número finito no cuenta como desfase ni borra el que ya había", async () => {
    const clock = await load();
    clock.startServerClock();
    for (const raro of ["5000", Number.NaN, Number.POSITIVE_INFINITY, { ms: 5 }, true, undefined]) {
      emit(OFFSET, raro);
      expect(clock.isServerClockSettled()).toBe(false);
      expect(clock.serverNow()).toBe(Date.now());
    }
    emit(OFFSET, 250);
    emit(OFFSET, null);
    expect(clock.isServerClockSettled()).toBe(true);
    expect(clock.serverNow()).toBe(Date.now() + 250);
  });

  it("sin conexión se da por asentado a los 3000 ms", async () => {
    const clock = await load();
    clock.startServerClock();
    emit(OFFSET, null);
    emit(CONNECTED, false);
    vi.advanceTimersByTime(2999);
    expect(clock.isServerClockSettled()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(clock.isServerClockSettled()).toBe(true);
    // Entonces vale el reloj del dispositivo.
    expect(clock.serverNow()).toBe(T0 + 3000);
    // Y si la conexión llega después, el desfase real se aplica.
    emit(OFFSET, 5000);
    expect(clock.serverNow()).toBe(T0 + 3000 + 5000);
  });

  it("los 3000 ms cuentan desde que arranca el reloj, no desde que carga el módulo", async () => {
    const clock = await load();
    vi.advanceTimersByTime(10_000);
    expect(clock.isServerClockSettled()).toBe(false);
    expect(paths()).toEqual([OFFSET, CONNECTED]);
    vi.advanceTimersByTime(2999);
    expect(clock.isServerClockSettled()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(clock.isServerClockSettled()).toBe(true);
  });

  it("isRealtimeConnected sigue .info/connected y arranca el reloj si hace falta", async () => {
    const clock = await load();
    expect(onValue).not.toHaveBeenCalled();
    expect(clock.isRealtimeConnected()).toBe(false);
    expect(paths()).toEqual([OFFSET, CONNECTED]);
    emit(CONNECTED, true);
    expect(clock.isRealtimeConnected()).toBe(true);
    emit(CONNECTED, false);
    expect(clock.isRealtimeConnected()).toBe(false);
    // Solo `true` es «conectado».
    emit(CONNECTED, "true");
    expect(clock.isRealtimeConnected()).toBe(false);
    emit(CONNECTED, 1);
    expect(clock.isRealtimeConnected()).toBe(false);
    expect(onValue).toHaveBeenCalledTimes(2);
  });

  it("serverNow arranca el reloj si hace falta", async () => {
    const clock = await load();
    expect(clock.serverNow()).toBe(T0);
    expect(paths()).toEqual([OFFSET, CONNECTED]);
    emit(OFFSET, 5000);
    expect(clock.serverNow()).toBe(T0 + 5000);
  });

  it("avisa con el evento «gs:server-clock» cada vez que el desfase cambia; el mismo valor o uno raro no avisan", async () => {
    const dispatched: string[] = [];
    vi.stubGlobal("dispatchEvent", (event: Event) => {
      dispatched.push(event.type);
      return true;
    });
    try {
      const clock = await load();
      expect(clock.SERVER_CLOCK_EVENT).toBe("gs:server-clock");
      clock.startServerClock();
      emit(OFFSET, null);
      expect(dispatched).toEqual([]);
      // Un desfase que llega después de darse el reloj por asentado (3 s sin él) también avisa.
      vi.advanceTimersByTime(4000);
      emit(OFFSET, -60_000);
      expect(dispatched).toEqual(["gs:server-clock"]);
      emit(OFFSET, -60_000);
      emit(OFFSET, "raro");
      expect(dispatched).toHaveLength(1);
      emit(OFFSET, 250);
      expect(dispatched).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sin dispatchEvent (fuera de un navegador) el desfase se aplica igual y nada lanza", async () => {
    const clock = await load();
    clock.startServerClock();
    expect(() => emit(OFFSET, 5000)).not.toThrow();
    expect(clock.serverNow()).toBe(T0 + 5000);
  });

  it("no deja temporizadores ni quita nunca sus oyentes", async () => {
    const clock = await load();
    clock.startServerClock();
    clock.serverNow();
    clock.isServerClockSettled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
