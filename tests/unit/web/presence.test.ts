import { beforeEach, describe, expect, it, vi } from "vitest";

let connectedCb: (snap: { val: () => unknown }) => void = () => undefined;
const unsub = vi.fn();
const set = vi.fn(async () => undefined);
const remove = vi.fn(async () => undefined);
const cancel = vi.fn(async () => undefined);
let releaseRemoveReg: () => void = () => undefined;
let n = 0;
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  push: (r: { path: string }) => ({ path: `${r.path}/c${++n}` }),
  serverTimestamp: () => "TS",
  set: (...a: unknown[]) => (set as (...x: unknown[]) => unknown)(...a),
  remove: (...a: unknown[]) => (remove as (...x: unknown[]) => unknown)(...a),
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

describe("startPresence", () => {
  beforeEach(() => {
    set.mockClear();
    remove.mockClear();
    cancel.mockClear();
    unsub.mockClear();
    n = 0;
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
    expect(set).toHaveBeenCalledWith({ path: "liveSessions/S1/presence/u1/c1" }, { connectedAt: "TS" });
  });

  it("limpieza dentro del RTT no deja el set", async () => {
    const stop = startPresence("S1", "u1");
    connectedCb({ val: () => true });
    stop();
    releaseRemoveReg();
    await tick();
    expect(set).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("limpieza normal baja el listener y borra el nodo", async () => {
    const stop = startPresence("S1", "u1");
    connectedCb({ val: () => true });
    releaseRemoveReg();
    await tick();
    stop();
    expect(unsub).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith({ path: "liveSessions/S1/presence/u1/c1" });
  });
});
