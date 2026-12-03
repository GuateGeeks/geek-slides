// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/team-vote/MobileInput";
import { TeamVoteResults } from "../../../src/interactions/team-vote/TeamVoteResults";

const teams = [
  { id: "t1", name: "Jade", mission: "m" },
  { id: "t2", name: "Maíz", mission: "m" },
  { id: "t3", name: "Violeta", mission: "m" },
];
const act = (allowOwnTeam: boolean) =>
  ({ id: "v1", type: "team-vote", prompt: "¿Mejor propuesta?", config: { allowOwnTeam }, resultMode: "bar-chart" }) as never;
const results = (counts: Record<string, number>, respondents: number) => ({ type: "team-vote", respondents, counts }) as never;

describe("team-vote MobileInput", () => {
  afterEach(cleanup);
  it("rotula «Equipo n · nombre», elige un equipo y envía su id", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(false)} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await userEvent.setup().click(screen.getByRole("button", { name: /Equipo 3 · Violeta/ }));
    expect(screen.getByRole("button", { name: /Equipo 3 · Violeta/ }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.setup().click(send);
    expect(onSubmit).toHaveBeenCalledWith({ teamId: "t3" });
  });
  it("el propio equipo aparece deshabilitado con «Tu equipo» si no se permite", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(false)} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    const own = screen.getByRole("button", { name: /Equipo 1 · Jade/ }) as HTMLButtonElement;
    expect(own.disabled).toBe(true);
    expect(own.textContent).toContain("Tu equipo");
    await userEvent.setup().click(own);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("con allowOwnTeam el propio equipo se puede votar", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(true)} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    const own = screen.getByRole("button", { name: /Equipo 1 · Jade/ }) as HTMLButtonElement;
    expect(own.disabled).toBe(false);
    await userEvent.setup().click(own);
    await userEvent.setup().click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ teamId: "t1" });
  });
  it("sin equipo muestra el aviso y no ofrece votar", () => {
    render(<MobileInput activity={act(false)} disabled={false} onSubmit={vi.fn()} teams={teams} teamId={null} />);
    expect(screen.getByText("Aún no tienes equipo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
    cleanup();
    render(<MobileInput activity={act(false)} disabled={false} onSubmit={vi.fn()} teams={null} teamId="t1" />);
    expect(screen.getByText("Aún no tienes equipo.")).toBeTruthy();
  });
  it("no envía si está deshabilitado", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(false)} disabled onSubmit={onSubmit} teams={teams} teamId="t1" />);
    expect((screen.getByRole("button", { name: /Equipo 2 · Maíz/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("TeamVoteResults", () => {
  afterEach(cleanup);
  it("una barra por equipo con nombre, número, cuenta y porcentaje; «Más votada» en la líder", () => {
    render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain("Equipo 1 · Jade");
    expect(items[0]!.textContent).toContain("0 · 0 %");
    expect(items[1]!.textContent).toContain("3 · 75 %");
    expect(items[1]!.textContent).toContain("Más votada");
    expect(screen.getAllByText("Más votada")).toHaveLength(1);
  });
  it("empate en primer lugar: nadie es «Más votada»", () => {
    render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 2, t2: 2, t3: 0 }, 4)} />);
    expect(screen.queryByText("Más votada")).toBeNull();
  });
  it("sin respuestas", () => {
    render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0 }, 0)} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("sin equipos usa el teamId como nombre", () => {
    render(<TeamVoteResults activity={act(false)} results={results({ t2: 2, t1: 1 }, 3)} />);
    expect(screen.getByText(/t2/)).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
  it("ignora resultados de otro tipo", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} teams={teams} results={{ type: "pin", respondents: 0, points: [] } as never} />);
    expect(container.innerHTML).toBe("");
  });
  it("barras con alto en em, pista atenuada y numerales", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    expect(tracks).toHaveLength(3);
    expect(tracks.every((t) => t.className.includes("h-[0.75em]") && t.className.includes("bg-current/10"))).toBe(true);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
  });
});
