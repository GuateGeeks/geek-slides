// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("../../../src/lib/callFunction", () => ({ callFunction: vi.fn() }));
vi.mock("../../../src/features/auth/useAuthUser", () => ({
  useAuthUser: () => ({ user: { uid: "u1", isAnonymous: false }, loading: false }),
}));
vi.mock("../../../src/features/presentations/usePresentations", () => ({
  usePresentations: () => ({ loading: false, error: null, items: [{ id: "p1", title: "Demo", slug: "demo", latestVersionId: "v1", label: "Versión 1" }] }),
}));
vi.mock("../../../src/features/presentations/useMySessions", () => ({
  useMySessions: () => ({ sessions: [{ id: "S1", presentationId: "p1", status: "live", joinCode: "ABC234", createdAtMs: 0 }], error: null, loaded: true, retry: () => {} }),
}));

import { HomePage } from "../../../src/pages/pages";
import { PresentationsPage } from "../../../src/features/presentations/PresentationsPage";
import { MobileInput as QuizInput } from "../../../src/interactions/quiz/MobileInput";

// Restos del tema anterior: todo color sale de los tokens del tema (primary, secondary, ink…).
const leftovers = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[class*='indigo']")].map((el) => el.className);

afterEach(cleanup);

describe("sin clases indigo del tema anterior", () => {
  it("inicio: el enlace principal usa primary con texto ink y foco secondary", () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(leftovers(container)).toEqual([]);
    const join = screen.getByRole("link", { name: "Unirme a una sesión" });
    expect(join.className).toContain("bg-primary");
    expect(join.className).toContain("text-ink");
    expect(join.className).toContain("focus-visible:ring-secondary");
  });

  it("mis presentaciones: enlaces y campo de archivo con tokens", () => {
    const { container } = render(
      <MemoryRouter>
        <PresentationsPage />
      </MemoryRouter>,
    );
    expect(leftovers(container)).toEqual([]);
    expect(screen.getByLabelText("Importar presentación (JSON)").className).toContain("focus-visible:ring-secondary");
  });

  it("quiz en fondo claro: seleccionada con borde secondary y foco secondary (AA sobre blanco)", () => {
    const activity = { id: "q1", type: "quiz", prompt: "¿?", config: { options: [{ id: "a", label: "A" }], points: 100 }, resultMode: "quiz" } as never;
    const { container } = render(<QuizInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(leftovers(container)).toEqual([]);
    const label = screen.getByText("A").closest("label")!;
    expect(label.className).toContain("has-[:checked]:border-secondary");
    expect(label.className).toContain("has-[:focus-visible]:ring-secondary");
    expect(label.className).not.toMatch(/(^|\s)has-\[:focus-visible\]:ring-primary/);
  });
});
