// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

let count = 2;
const presenceHook = vi.fn();
vi.mock("../../../src/features/presenter/usePresenceCount", () => ({
  usePresenceCount: (...a: unknown[]) => {
    presenceHook(...a);
    return count;
  },
}));

import { ConnectedCount } from "../../../src/features/presenter/ConnectedCount";

describe("ConnectedCount", () => {
  beforeEach(() => {
    count = 2;
    presenceHook.mockReset();
  });
  afterEach(cleanup);

  it("«Conectados (aprox.): 2» en un solo nodo de texto", () => {
    render(<ConnectedCount sessionId="S1" />);
    const p = screen.getByText("Conectados (aprox.): 2");
    expect(p.childNodes.length).toBe(1);
    expect(p.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    expect(p.className.split(" ")).toContain("numerals");
  });

  it("lee la presencia de la sesión que recibe y sigue su cuenta", () => {
    const { rerender } = render(<ConnectedCount sessionId="S1" />);
    expect(presenceHook).toHaveBeenLastCalledWith("S1");
    count = 41;
    rerender(<ConnectedCount sessionId="S9" />);
    expect(presenceHook).toHaveBeenLastCalledWith("S9");
    expect(screen.getByText("Conectados (aprox.): 41")).toBeTruthy();
  });

  it("antes de la primera instantánea muestra 0, no un hueco", () => {
    count = 0;
    render(<ConnectedCount sessionId="S1" />);
    expect(screen.getByText("Conectados (aprox.): 0")).toBeTruthy();
  });
});
