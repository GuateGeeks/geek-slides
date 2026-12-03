// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Handler = (snap: { docs: { id: string; data: () => unknown }[] }) => void;
const subs = new Map<string, Handler>();
vi.mock("firebase/firestore", () => ({
  collection: () => ({}),
  where: (_f: string, _o: string, activityId: string) => activityId,
  query: (_c: unknown, activityId: string) => activityId,
  onSnapshot: (activityId: string, ok: Handler) => {
    subs.set(activityId, ok);
    return () => subs.delete(activityId);
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { useResponses } from "../../../src/features/presenter/useResponses";

afterEach(cleanup);

describe("useResponses", () => {
  it("mapea teamId del documento (null si falta)", () => {
    const { result } = renderHook(() => useResponses("s1", "t1"));
    act(() => subs.get("t1")!({ docs: [
      { id: "t1__u", data: () => ({ value: { value: 3 }, teamId: "t2", updatedAt: { toMillis: () => 5 } }) },
      { id: "t1__v", data: () => ({ value: { value: 4 } }) },
    ] }));
    expect(result.current.records).toEqual([
      { id: "t1__u", value: { value: 3 }, moderation: null, updatedAtMs: 5, teamId: "t2" },
      { id: "t1__v", value: { value: 4 }, moderation: null, updatedAtMs: 0, teamId: null },
    ]);
  });

  it("no devuelve las respuestas de la actividad anterior al cambiar de actividad", () => {
    const { result, rerender } = renderHook(({ id }) => useResponses("s1", id), { initialProps: { id: "a1" } });
    act(() => subs.get("a1")!({ docs: [{ id: "a1__u", data: () => ({ value: { text: "hola" }, moderation: "approved", updatedAt: { toMillis: () => 5 } }) }] }));
    expect(result.current.records).toHaveLength(1);
    expect(result.current.loaded).toBe(true);

    // Capturamos el primer render tras el cambio, antes de que el efecto limpie el estado.
    const seen: unknown[][] = [];
    const { result: r2, rerender: rerender2 } = renderHook(
      ({ id }) => {
        const v = useResponses("s1", id);
        seen.push(v.records);
        return v;
      },
      { initialProps: { id: "b1" } },
    );
    act(() => subs.get("b1")!({ docs: [{ id: "b1__u", data: () => ({ value: { text: "x" }, updatedAt: { toMillis: () => 1 } }) }] }));
    seen.length = 0;
    rerender2({ id: "b2" });
    expect(seen[0]).toEqual([]);
    expect(r2.current.loaded).toBe(false);
    rerender({ id: "a2" });
    expect(result.current.records).toEqual([]);
  });
});
