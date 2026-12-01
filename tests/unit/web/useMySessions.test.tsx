// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const limit = vi.fn((n: number) => ({ limit: n }));
const query = vi.fn((...a: unknown[]) => ({ q: a }));
vi.mock("firebase/firestore", () => ({
  collection: () => "col",
  where: (...a: unknown[]) => ({ where: a }),
  orderBy: (...a: unknown[]) => ({ orderBy: a }),
  limit: (n: number) => limit(n),
  query: (...a: unknown[]) => query(...a),
  onSnapshot: () => () => undefined,
}));
vi.mock("../../../src/lib/firebase", () => ({ db: {} }));

import { useMySessions } from "../../../src/features/presentations/useMySessions";

describe("useMySessions", () => {
  it("limita la consulta a 50 sesiones", () => {
    renderHook(() => useMySessions("host"));
    expect(limit).toHaveBeenCalledWith(50);
    expect(query.mock.calls[0]).toContainEqual({ limit: 50 });
  });
});
