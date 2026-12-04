import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let connectedCb: (snap: { val: () => unknown }) => void = () => undefined;
const unsub = vi.fn();
const set = vi.fn(async (..._a: unknown[]): Promise<void> => undefined);
const remove = vi.fn(async (..._a: unknown[]): Promise<void> => undefined);
const cancel = vi.fn(async () => undefined);
let releaseRemoveReg: () => void = () => undefined;
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  child: (r: { path: string }, key: string) => ({ path: `${r.path}/${key}` }),
  serverTimestamp: () => "TS",
  set: (...a: unknown[]) => set(...a),
  remove: (...a: unknown[]) => remove(...a),
  onDisconnect: () => ({
    remove: () => new Promise<void>((res) => (releaseRemoveReg = res)),
    cancel: () => cancel(),
  }),
  onValue: (_r: unknown, cb: typeof connectedCb) => {
    connectedCb = cb;
    return unsub;
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));

import { startPresence } from "../../../src/features/participant/presence";

const tick = () => new Promise((r) => setTimeout(r, 0));
const CONN_PATH = /^liveSessions\/S1\/presence\/u1\/[0-9a-f]{2}$/;
const pathOf = (call: unknown[] | undefined) => (call?.[0] as { path: string }).path;

describe("startPresence", () => {
  beforeEach(() => {
    set.mockClear();
    remove.mockClear();
    cancel.mockClear();
    unsub.mockClear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("escribe el nodo tras connected=true, con onDisconnect registrado antes", async () => {
    startPresence("S1", "u1");
    connectedCb({ val: () => false });
    await tick();
    expect(set).not.toHaveBeenCalled();
    connectedCb({ val: () => true });
    expect(set).not.toHaveBeenCalled();
    releaseRemoveReg();
    await tick();
    expect(set).toHaveBeenCalledTimes(1);
    expect(pathOf(set.mock.calls[0])).toMatch(CONN_PATH);
    expect(set.mock.calls[0]![1]).toEqual({ connectedAt: "TS" });
  });

  it("limpieza dentro del RTT no deja el set", async () => {
    const stop = startPresence("S1", "u1");
    connectedCb({ val: () => true });
    stop();
    releaseRemoveReg();
    await tick();
    expect(set).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(pathOf(remove.mock.calls[0])).toMatch(CONN_PATH);
  });

  it("limpieza normal baja el listener y borra el nodo", async () => {
    const stop = startPresence("S1", "u1");
    connectedCb({ val: () => true });
    releaseRemoveReg();
    await tick();
    stop();
    expect(unsub).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(pathOf(remove.mock.calls[0])).toMatch(CONN_PATH);
    // Se borra exactamente el nodo que se escribió.
    expect(pathOf(remove.mock.calls[0])).toBe(pathOf(set.mock.calls[0]));
  });

  it("cada reconexión usa una clave nueva de dos hexadecimales", async () => {
    // El azar repite a propósito (0x00, 0x00, 0xff…): aun así la clave siguiente es otra.
    const rolls = [0, 0, 0.999, 0.999, 0.5];
    let i = 0;
    vi.spyOn(Math, "random").mockImplementation(() => rolls[Math.min(i++, rolls.length - 1)]!);
    const stop = startPresence("S1", "u1");
    const paths: string[] = [];
    for (let round = 0; round < 3; round++) {
      connectedCb({ val: () => true });
      releaseRemoveReg();
      await tick();
      connectedCb({ val: () => false });
      paths.push(pathOf(set.mock.calls.at(-1)));
    }
    expect(set).toHaveBeenCalledTimes(3);
    for (const path of paths) expect(path).toMatch(CONN_PATH);
    expect(paths).toEqual(["liveSessions/S1/presence/u1/00", "liveSessions/S1/presence/u1/ff", "liveSessions/S1/presence/u1/80"]);
    // Al reconectar se suelta el nodo anterior (su onDisconnect ya lo borró en el servidor; esto limpia el local).
    expect(remove.mock.calls.map(pathOf)).toEqual(paths.slice(0, 2));
    stop();
    expect(pathOf(remove.mock.calls.at(-1))).toBe(paths[2]);
  });

  it("la clave nunca sale del rango 00..ff aunque el azar devuelva un extremo", async () => {
    for (const roll of [0, 0.999999999, 1 - Number.EPSILON]) {
      set.mockClear();
      vi.spyOn(Math, "random").mockReturnValue(roll);
      // Una sola conexión: no hay clave anterior con la que chocar.
      const stop = startPresence("S1", "u1");
      connectedCb({ val: () => true });
      releaseRemoveReg();
      await tick();
      expect(pathOf(set.mock.calls[0])).toMatch(CONN_PATH);
      stop();
      vi.restoreAllMocks();
    }
  });
});
