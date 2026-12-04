// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PublicState } from "@geek-slides/shared";

type Next = (snap: unknown) => void;
type Fail = (err: { code: string }) => void;
const listeners: { opts: unknown; next: Next; fail: Fail; unsub: ReturnType<typeof vi.fn> }[] = [];
vi.mock("firebase/firestore", () => ({
  doc: (...path: unknown[]) => ({ path: path.slice(1).join("/") }),
  onSnapshot: (_ref: unknown, opts: unknown, next: Next, fail: Fail) => {
    const unsub = vi.fn();
    listeners.push({ opts, next, fail, unsub });
    return unsub;
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { reducePublicState, usePublicState } from "../../../src/features/sessions/usePublicState";

const s = (revision: number): PublicState => ({
  sessionId: "S1",
  status: "live",
  currentSlideId: null,
  horizontalIndex: 0,
  verticalIndex: 0,
  fragmentIndex: -1,
  activityId: null,
  activityPhase: "none",
  revision,
  resultsVisible: false,
  liveResults: false,
  slide: null,
  timer: null,
  activityEndsAtMs: null,
  activity: null,
  results: null,
  teams: null,
  scoreboard: null,
  reactionsEnabled: true,
  cheer: null,
  effect: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
});
const snap = (data: PublicState | null, fromCache = false) => ({
  exists: () => data !== null,
  data: () => data,
  metadata: { fromCache },
});

describe("reducePublicState", () => {
  it("ignora una revisión menor", () => {
    const cur = s(5);
    expect(reducePublicState(cur, s(4))).toBe(cur);
  });
  it("aplica un salto de revisión", () => {
    const next = s(9);
    expect(reducePublicState(s(5), next)).toBe(next);
  });
  it("aplica el primero", () => {
    const next = s(0);
    expect(reducePublicState(null, next)).toBe(next);
  });
});

describe("usePublicState", () => {
  afterEach(() => {
    cleanup();
    listeners.length = 0;
  });

  it("escucha con includeMetadataChanges, refleja conexión y limpia al desmontar", () => {
    const { result, unmount } = renderHook(() => usePublicState("S1"));
    expect(listeners[0]?.opts).toEqual({ includeMetadataChanges: true });
    expect(result.current.connection).toBe("connecting");
    act(() => listeners[0]!.next(snap(s(3))));
    expect(result.current).toMatchObject({ connection: "live", state: s(3), error: null });
    act(() => listeners[0]!.next(snap(s(2))));
    expect(result.current.state?.revision).toBe(3);
    act(() => listeners[0]!.next(snap(s(3), true)));
    expect(result.current.connection).toBe("offline");
    expect(result.current.state?.revision).toBe(3);
    act(() => listeners[0]!.next(snap(s(4))));
    expect(result.current).toMatchObject({ connection: "live" });
    expect(result.current.state?.revision).toBe(4);
    unmount();
    expect(listeners[0]!.unsub).toHaveBeenCalled();
  });

  it("documento inexistente confirmado por el servidor produce SESSION_ENDED y state null", () => {
    const { result } = renderHook(() => usePublicState("S1"));
    act(() => listeners[0]!.next(snap(s(3))));
    act(() => listeners[0]!.next(snap(null)));
    expect(result.current.state).toBeNull();
    expect(result.current.error?.code).toBe("SESSION_ENDED");
  });

  it("documento inexistente desde caché no es SESSION_ENDED", () => {
    const { result } = renderHook(() => usePublicState("S1"));
    act(() => listeners[0]!.next(snap(null, true)));
    expect(result.current).toMatchObject({ state: null, connection: "offline", error: null });
  });

  it("permission-denied produce FORBIDDEN", () => {
    const { result } = renderHook(() => usePublicState("S1"));
    act(() => listeners[0]!.fail({ code: "permission-denied" }));
    expect(result.current.error?.code).toBe("FORBIDDEN");
  });

  it("permission-denied después de haber leído el estado significa que la sesión se borró (SESSION_ENDED)", () => {
    const { result } = renderHook(() => usePublicState("S1"));
    act(() => listeners[0]!.next(snap(s(1))));
    act(() => listeners[0]!.fail({ code: "permission-denied" }));
    expect(result.current.error?.code).toBe("SESSION_ENDED");
  });

  it("otro error es terminal: expone UNAVAILABLE y retry vuelve a suscribirse", () => {
    const { result } = renderHook(() => usePublicState("S1"));
    act(() => listeners[0]!.fail({ code: "unavailable" }));
    expect(result.current.error?.code).toBe("UNAVAILABLE");
    act(() => result.current.retry());
    expect(listeners).toHaveLength(2);
    expect(listeners[0]!.unsub).toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });
});
