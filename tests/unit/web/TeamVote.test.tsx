// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/team-vote/MobileInput";
import { TeamVoteResults } from "../../../src/interactions/team-vote/TeamVoteResults";
import { teamColor } from "../../../src/lib/teamColors";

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

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;
  // jsdom normaliza los colores en línea: se compara contra una muestra pintada igual.
  const swatch = (index: number) => {
    const el = document.createElement("span");
    el.style.backgroundColor = teamColor(index).bg;
    el.style.color = teamColor(index).fg;
    return { bg: el.style.backgroundColor, fg: el.style.color };
  };

  it("cada tecla de equipo lleva su color, tinta y el número aria-hidden; el nombre accesible sigue siendo «Equipo N · Nombre»; la propia va deshabilitada con «Tu equipo»", () => {
    render(<MobileInput activity={act(false)} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    for (const [i, name] of [[1, "Equipo 2 · Maíz"], [2, "Equipo 3 · Violeta"]] as const) {
      // Nombre exacto: ni el número de la tecla ni el aro entran en él.
      const key = screen.getByRole("button", { name }) as HTMLButtonElement;
      expect(key.disabled).toBe(false);
      expect(key.getAttribute("aria-pressed")).toBe("false");
      expect(key.style.backgroundColor).toBe(swatch(i).bg);
      expect(key.style.color).toBe(swatch(i).fg);
      // Todo relleno con color de equipo lleva contorno edge (se ve sobre blanco, desaparece en el escenario).
      expect(classTokens(key)).toEqual(expect.arrayContaining(["min-h-15", "border-2", "border-edge", "rounded-key", "shadow-key", "focus-visible:focus-ring"]));
      const number = key.querySelector<HTMLElement>("[data-team-key]")!;
      expect(number.textContent).toBe(String(i + 1));
      expect(number.getAttribute("aria-hidden")).toBe("true");
      // Cuadro de tinta con la cifra del color del equipo, como en la pegatina.
      expect(classTokens(number)).toEqual(expect.arrayContaining(["numerals", "bg-ink"]));
      expect(number.style.color).toBe(swatch(i).bg);
    }
    const own = screen.getByRole("button", { name: /^Equipo 1 · Jade/ }) as HTMLButtonElement;
    expect(own.disabled).toBe(true);
    expect(own.textContent).toContain("Tu equipo");
    // Deshabilitada: superficie y texto apagado, nunca transparencia; el color del equipo queda en la tecla del número.
    expect(own.style.backgroundColor).toBe("");
    expect(classTokens(own)).toEqual(expect.arrayContaining(["border-2", "border-line-strong", "bg-surface-2", "text-muted"]));
    expect(classTokens(own).filter((c) => c.includes("opacity"))).toEqual([]);
    const ownNumber = own.querySelector<HTMLElement>("[data-team-key]")!;
    expect(ownNumber.textContent).toBe("1");
    expect(ownNumber.getAttribute("aria-hidden")).toBe("true");
    expect(ownNumber.style.backgroundColor).toBe(swatch(0).bg);
    expect(ownNumber.style.color).toBe(swatch(0).fg);
    expect(classTokens(ownNumber)).toContain("border-edge");
  });
  it("la elegida queda hundida con un ✓ decorativo; las teclas se pulsan con recorrido solo con motion-safe", async () => {
    const { container } = render(<MobileInput activity={act(false)} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    const key = screen.getByRole("button", { name: "Equipo 3 · Violeta" });
    expect(classTokens(key)).toEqual(
      expect.arrayContaining(["group", "active:translate-y-(--drop)", "active:shadow-none", "aria-pressed:translate-y-1", "motion-safe:transition-[translate,box-shadow]"]),
    );
    const ring = key.querySelector("[data-ring]")!;
    expect(ring.getAttribute("aria-hidden")).toBe("true");
    expect(classTokens(ring)).toEqual(expect.arrayContaining(["size-7", "shrink-0", "group-aria-pressed:bg-ink"]));
    expect(classTokens(ring.querySelector("svg")!)).toContain("motion-safe:group-aria-pressed:animate-stamp");
    await userEvent.setup().click(key);
    // El ✓ no añade texto: el nombre accesible y el contenido no cambian al elegir.
    expect(screen.getByRole("button", { name: "Equipo 3 · Violeta" }).getAttribute("aria-pressed")).toBe("true");
    expect(key.textContent).toBe("3Equipo 3 · Violeta");
    // Un nombre de equipo largo parte la línea dentro de la tecla, sin ensanchar la lista.
    expect(classTokens(key.closest("ul")!)).toContain("grid-cols-1");
    expect(classTokens(key.querySelector("[data-team-key] + span")!)).toEqual(expect.arrayContaining(["min-w-0", "flex-1", "break-words"]));
    // La tecla propia no ofrece aro: no se puede elegir.
    expect(screen.getByRole("button", { name: /^Equipo 1 · Jade/ }).querySelector("[data-ring]")).toBeNull();
    const moving = [...container.querySelectorAll("*")].flatMap(classTokens).filter((c) => /(^|:)(animate-|transition|duration-|ease-|stagger)/.test(c));
    expect(moving.filter((c) => !c.startsWith("motion-safe:"))).toEqual([]);
  });
  it("el voto usa SubmitBar fijo mientras no se ha respondido", () => {
    const { container, rerender } = render(<MobileInput activity={act(false)} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("true");
    expect(submitBar(container).querySelectorAll("button")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Enviar" })).toHaveLength(1);
    // Un elemento fijo dentro de una rejilla no sale de su fila: el formulario es una columna flex.
    const form = submitBar(container).parentElement!;
    expect(form.tagName).toBe("FORM");
    expect(classTokens(form)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(classTokens(form)).not.toContain("grid");
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(
      <MobileInput activity={{ ...(act(false) as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" answered />,
    );
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
});

describe("TeamVoteResults", () => {
  afterEach(cleanup);
  const voteTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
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
  it("barras con alto en em, pista de pozo y numerales; la barra lleva el color del equipo con contorno edge", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    expect(tracks).toHaveLength(3);
    expect(tracks.every((t) => t.className.includes("h-[1em]") && t.className.includes("bg-well") && t.className.includes("p-[0.12em]"))).toBe(true);
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(bars).toHaveLength(3);
    for (const [i, bar] of bars.entries()) {
      expect(tracks[i]!.contains(bar)).toBe(true);
      expect(voteTokens(bar)).toEqual(expect.arrayContaining(["border-2", "border-edge"]));
      expect(bar.className).not.toContain("border-current");
      const swatch = document.createElement("div");
      swatch.style.backgroundColor = teamColor(i).bg;
      expect(bar.style.backgroundColor).toBe(swatch.style.backgroundColor);
    }
    expect(bars.map((b) => b.style.width)).toEqual(["0%", "75%", "25%"]);
    // Una barra vacía no deja ver su contorno.
    expect(voteTokens(bars[0]!)).toContain("invisible");
    expect(voteTokens(bars[1]!)).not.toContain("invisible");
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
  });
  it("las barras crecen con las tres clases de «crecer», todas con motion-safe:", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(bars).toHaveLength(3);
    for (const bar of bars) {
      expect(voteTokens(bar)).toEqual(
        expect.arrayContaining(["motion-safe:transition-[width]", "motion-safe:duration-(--duration-slow)", "motion-safe:ease-standard"]),
      );
      // Ninguna clase transition* / duration* sin prefijo.
      expect(voteTokens(bar).filter((c) => /^(transition|duration)/.test(c))).toEqual([]);
    }
    const moving = [...container.querySelectorAll("*")].flatMap(voteTokens).filter((c) => /(^|:)(animate-|transition|duration-|ease-|stagger|\[transition-delay|\[animation-delay)/.test(c));
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((c) => !c.includes("motion-safe:"))).toEqual([]);
  });
  it("«Más votada» entra con motion-safe:animate-stamp y sigue siendo un solo elemento con su texto entero", () => {
    render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const tags = screen.getAllByText("Más votada");
    expect(tags).toHaveLength(1);
    expect(tags[0]!.textContent).toBe("Más votada");
    expect(tags[0]!.childElementCount).toBe(0);
    expect(tags[0]!.className).toContain("motion-safe:animate-stamp");
    expect(voteTokens(tags[0]!)).toEqual(expect.arrayContaining(["bg-inverse", "text-on-inverse"]));
  });
  it("la tecla del número es decorativa, del color del equipo y con contorno edge; el nombre es texto suelto de su elemento, hijo de la fila", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} teams={teams} results={results({ t1: 0, t2: 3, t3: 1 }, 4)} />);
    const keys = [...container.querySelectorAll<HTMLElement>("[data-team-key]")];
    expect(keys.map((k) => k.textContent)).toEqual(["1", "2", "3"]);
    for (const [i, key] of keys.entries()) {
      expect(key.getAttribute("aria-hidden")).toBe("true");
      expect(voteTokens(key)).toEqual(expect.arrayContaining(["border-2", "border-edge"]));
      const swatch = document.createElement("div");
      swatch.style.backgroundColor = teamColor(i).bg;
      expect(key.style.backgroundColor).toBe(swatch.style.backgroundColor);
    }
    // El nombre es el texto suelto de su elemento; en la fila líder ese elemento lleva además la etiqueta al lado.
    const name = screen.getByText("Equipo 2 · Maíz");
    expect([...name.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("")).toBe("Equipo 2 · Maíz");
    expect(name.contains(screen.getByText("Más votada"))).toBe(true);
    expect(voteTokens(name)).toEqual(expect.arrayContaining(["min-w-0", "wrap-anywhere"]));
    // Fila sin etiqueta: el elemento solo contiene el nombre.
    const [, , third] = screen.getAllByRole("listitem");
    expect(third!.querySelector("[data-team-key] + span")!.textContent).toMatch(/^Equipo 3 · /);
    expect(third!.querySelector("[data-team-key] + span")!.childElementCount).toBe(0);
    // El nombre y su «conteo · %» cuelgan de la misma fila (como localiza las filas tests/e2e/flujo.spec.ts).
    expect(name.parentElement!.tagName).toBe("LI");
    expect(name.parentElement!.contains(screen.getByText("3 · 75 %"))).toBe(true);
  });
  it("sin equipos no hay tecla de número (no se sabe cuál es)", () => {
    const { container } = render(<TeamVoteResults activity={act(false)} results={results({ t2: 2, t1: 1 }, 3)} />);
    expect(container.querySelectorAll("[data-team-key]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-bar]")).toHaveLength(2);
    // Sin tecla no hay sangría: el nombre y la pista ocupan también su columna.
    expect(voteTokens(screen.getByText("t2"))).toContain("col-span-2");
    for (const track of container.querySelectorAll("[data-track]")) expect(voteTokens(track)).toContain("col-span-full");
  });
});
