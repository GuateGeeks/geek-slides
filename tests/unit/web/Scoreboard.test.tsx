// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Scoreboard } from "../../../src/features/projector/Scoreboard";
import { teamColor } from "../../../src/lib/teamColors";

const teams = [
  { id: "t1", name: "Jade", mission: "m" },
  { id: "t2", name: "Maíz", mission: "m" },
];
const board = {
  individuals: [{ name: "Ana", points: 15 }, { name: "Beto", points: 10.5 }],
  teams: [{ teamId: "t1", average: 7.5, members: 2 }, { teamId: "t2", average: 15, members: 1 }],
  maxPoints: 30,
};

describe("Scoreboard", () => {
  afterEach(cleanup);

  it("podio con posición, nombre y puntos como texto", () => {
    render(<Scoreboard scoreboard={board} teams={teams} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Ana");
    expect(items[0]?.textContent).toContain("15 pts");
    expect(items[1]?.textContent).toContain("10,5 pts");
    expect(screen.getByText("Puesto 1:")).toBeTruthy();
  });

  it("los nombres se pintan como texto plano y se recortan solo visualmente", () => {
    const evil = "<img src=x onerror=alert(1)>".padEnd(60, "x");
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: [{ name: evil, points: 1 }] }} teams={teams} />);
    expect(container.querySelector("img")).toBeNull();
    const el = screen.getByText(evil);
    expect(el.className).toContain("truncate");
    expect(el.textContent).toBe(evil);
  });

  it("barras por equipo con número visible, color del equipo y contorno currentColor", () => {
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} />);
    // Mismo rótulo que en el resto de la app: «Equipo N · Nombre».
    expect(screen.getByText("Equipo 1 · Jade")).toBeTruthy();
    expect(screen.getByText("Equipo 2 · Maíz")).toBeTruthy();
    expect(screen.getByText("7,5 pts")).toBeTruthy();
    const bars = container.querySelectorAll<HTMLElement>("[data-bar]");
    expect(bars).toHaveLength(2);
    // Escala contra maxPoints (30): 7,5 → 25 %, 15 → 50 %.
    expect(bars[0]?.style.width).toBe("25%");
    expect(bars[1]?.style.width).toBe("50%");
    const swatch = document.createElement("div");
    swatch.style.backgroundColor = teamColor(1).bg;
    expect(bars[1]?.style.backgroundColor).toBe(swatch.style.backgroundColor);
    expect(bars[0]?.className).toContain("border-current");
    expect(bars[0]?.parentElement?.className).toContain("border-current");
  });

  it("sin maxPoints escala contra el mejor promedio", () => {
    const { container } = render(<Scoreboard scoreboard={{ ...board, maxPoints: 0 }} teams={teams} />);
    const bars = container.querySelectorAll<HTMLElement>("[data-bar]");
    expect(bars[0]?.style.width).toBe("50%");
    expect(bars[1]?.style.width).toBe("100%");
  });

  it("un equipo que falta en teams muestra su teamId", () => {
    render(<Scoreboard scoreboard={board} teams={null} />);
    expect(screen.getByText("t1")).toBeTruthy();
    expect(screen.getByText("t2")).toBeTruthy();
  });

  it("sin equipos formados no pinta barras", () => {
    const { container } = render(<Scoreboard scoreboard={{ ...board, teams: null }} teams={null} />);
    expect(container.querySelectorAll("[data-bar]")).toHaveLength(0);
    expect(screen.queryByText("Promedio por equipo")).toBeNull();
  });

  it("vacío: «Aún no hay puntos»", () => {
    render(<Scoreboard scoreboard={{ individuals: [], teams: null, maxPoints: 0 }} teams={null} />);
    expect(screen.getByText("Aún no hay puntos")).toBeTruthy();
  });

  it("el movimiento va con motion-safe", () => {
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} />);
    const cls = container.querySelector("[data-bar]")?.className ?? "";
    expect(cls).toContain("motion-safe:transition");
    expect(cls.split(" ").filter((c) => c.startsWith("transition") || c.startsWith("duration"))).toHaveLength(0);
  });
  it("puestos y puntos usan numerales", () => {
    render(<Scoreboard scoreboard={board} teams={teams} />);
    expect(screen.getAllByText("15 pts").every((e) => e.className.includes("numerals"))).toBe(true);
    expect(screen.getByText("10,5 pts").className).toContain("numerals");
  });
});
