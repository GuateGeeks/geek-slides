// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Snap = { docs: { id: string; data: () => Record<string, unknown> }[] };
const subs = new Map<string, { ok: (snap: Snap) => void; fail: (err: unknown) => void }>();
vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, ...path: string[]) => path.join("/"),
  where: (field: string, op: string, ids: string[]) => `${field} ${op} ${ids.join(",")}`,
  query: (col: string, cond: string) => `${col}?${cond}`,
  onSnapshot: (key: string, ok: (snap: Snap) => void, fail: (err: unknown) => void) => {
    subs.set(key, { ok, fail });
    return () => subs.delete(key);
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { useQuizResponses } from "../../../src/features/presenter/useQuizResponses";

afterEach(() => {
  cleanup();
  subs.clear();
});

describe("useQuizResponses", () => {
  it("lee uid, actividad y valor de las respuestas de los quiz indicados", () => {
    const { result } = renderHook(() => useQuizResponses("s1", ["q1", "q2"]));
    const sub = subs.get("sessions/s1/responses?activityId in q1,q2")!;
    act(() =>
      sub.ok({
        docs: [
          { id: "q1__u1", data: () => ({ uid: "u1", activityId: "q1", value: { optionIds: ["a"] } }) },
          { id: "q2__u2", data: () => ({ uid: "u2", activityId: "q2", value: { optionIds: ["b"] } }) },
        ],
      }),
    );
    expect(result.current.responses).toEqual([
      { uid: "u1", activityId: "q1", value: { optionIds: ["a"] } },
      { uid: "u2", activityId: "q2", value: { optionIds: ["b"] } },
    ]);
    expect(result.current.loaded).toBe(true);
  });

  it("sin quiz no se suscribe", () => {
    const { result } = renderHook(() => useQuizResponses("s1", []));
    expect(subs.size).toBe(0);
    expect(result.current.responses).toEqual([]);
  });

  it("un error de lectura se informa y retry re-suscribe", () => {
    const { result } = renderHook(() => useQuizResponses("s1", ["q1"]));
    act(() => subs.get("sessions/s1/responses?activityId in q1")!.fail({ code: "unavailable" }));
    expect(result.current.error?.code).toBe("UNAVAILABLE");
    subs.clear();
    act(() => result.current.retry());
    expect(subs.size).toBe(1);
  });
});
