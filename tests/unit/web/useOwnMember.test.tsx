// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Snap = { exists: () => boolean; data: () => Record<string, unknown> | undefined };
const subs = new Map<string, { ok: (snap: Snap) => void; fail: (err: unknown) => void }>();
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  onSnapshot: (path: string, ok: (snap: Snap) => void, fail: (err: unknown) => void) => {
    subs.set(path, { ok, fail });
    return () => subs.delete(path);
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { useOwnMember } from "../../../src/features/participant/useOwnMember";

const snap = (data: Record<string, unknown> | null): Snap => ({ exists: () => data !== null, data: () => data ?? undefined });

afterEach(() => {
  cleanup();
  subs.clear();
});

describe("useOwnMember", () => {
  it("lee teamId y alias del propio documento de miembro (null mientras carga o si falta)", () => {
    const { result } = renderHook(() => useOwnMember("s1", "u1"));
    expect(result.current).toEqual({ teamId: null, alias: null, loaded: false });
    const sub = subs.get("sessions/s1/members/u1")!;
    act(() => sub.ok(snap({ alias: null, role: "participant" })));
    expect(result.current).toEqual({ teamId: null, alias: null, loaded: true });
    act(() => sub.ok(snap({ alias: "Ana", role: "participant", teamId: "t3" })));
    expect(result.current).toEqual({ teamId: "t3", alias: "Ana", loaded: true });
    act(() => sub.fail(new Error("permission-denied")));
    expect(result.current).toEqual({ teamId: null, alias: null, loaded: false });
  });

  it("sin uid no se suscribe y devuelve teamId null; al cambiar de uid se reinicia", () => {
    const { result, rerender } = renderHook(({ uid }) => useOwnMember("s1", uid), {
      initialProps: { uid: null as string | null },
    });
    expect(subs.size).toBe(0);
    expect(result.current).toEqual({ teamId: null, alias: null, loaded: false });
    rerender({ uid: "u1" });
    act(() => subs.get("sessions/s1/members/u1")!.ok(snap({ teamId: "t1", alias: "Ana" })));
    expect(result.current).toEqual({ teamId: "t1", alias: "Ana", loaded: true });
    rerender({ uid: "u2" });
    expect(subs.has("sessions/s1/members/u1")).toBe(false);
    expect(result.current).toEqual({ teamId: null, alias: null, loaded: false });
  });
});
