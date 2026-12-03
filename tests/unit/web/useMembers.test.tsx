// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Snap = { docs: { id: string; data: () => Record<string, unknown> }[] };
const subs = new Map<string, { ok: (snap: Snap) => void; fail: (err: unknown) => void }>();
vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, ...path: string[]) => path.join("/"),
  onSnapshot: (path: string, ok: (snap: Snap) => void, fail: (err: unknown) => void) => {
    subs.set(path, { ok, fail });
    return () => subs.delete(path);
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { useMembers } from "../../../src/features/presenter/useMembers";

afterEach(() => {
  cleanup();
  subs.clear();
});

describe("useMembers", () => {
  it("lista los miembros de la sesión con alias, ingreso y equipo (null si faltan)", () => {
    const { result } = renderHook(() => useMembers("s1", true));
    expect(result.current).toMatchObject({ members: [], loaded: false, error: null });
    act(() =>
      subs.get("sessions/s1/members")!.ok({
        docs: [
          { id: "u1", data: () => ({ alias: "Ana", admittedAt: { toMillis: () => 5 }, teamId: "t1", role: "participant" }) },
          { id: "u2", data: () => ({ alias: null, admittedAt: { toMillis: () => 7 } }) },
          { id: "u3", data: () => ({ alias: "" }) },
        ],
      }),
    );
    expect(result.current.loaded).toBe(true);
    expect(result.current.members).toEqual([
      { uid: "u1", alias: "Ana", admittedAtMs: 5, teamId: "t1" },
      { uid: "u2", alias: null, admittedAtMs: 7, teamId: null },
      { uid: "u3", alias: null, admittedAtMs: 0, teamId: null },
    ]);
  });

  it("no se suscribe si no está habilitado", () => {
    const { result } = renderHook(() => useMembers("s1", false));
    expect(subs.size).toBe(0);
    expect(result.current.members).toEqual([]);
  });

  it("un permiso denegado se informa como FORBIDDEN y retry re-suscribe", () => {
    const { result } = renderHook(() => useMembers("s1", true));
    act(() => subs.get("sessions/s1/members")!.fail({ code: "permission-denied" }));
    expect(result.current.error?.code).toBe("FORBIDDEN");
    subs.clear();
    act(() => result.current.retry());
    expect(subs.has("sessions/s1/members")).toBe(true);
    expect(result.current.error).toBeNull();
  });
});
