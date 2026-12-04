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

const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
/** Barra de la fila de un equipo, buscada por su rótulo: las filas van por promedio, no por número de equipo. */
const barOf = (text: string) => screen.getByText(text).closest("li")!.querySelector<HTMLElement>("[data-bar]");
/** Rótulo de equipo: el «·» va unido al nombre con un espacio de no separación (nunca queda «Equipo 2 ·» colgado). */
const label = (n: number, name: string) => `Equipo ${n} ·\u00a0${name}`;

// Cinco puestos distintos: con un empate arriba nadie lleva la losa (V-proyector-2, prueba propia más abajo).
const five = [
  { name: "Ana", points: 400 },
  { name: "Beto", points: 300 },
  { name: "Caro", points: 200 },
  { name: "Dani", points: 150 },
  { name: "Fer", points: 100 },
];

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
    expect(container.querySelectorAll<HTMLElement>("[data-bar]")).toHaveLength(2);
    // Escala contra el mejor promedio (15), no contra los puntos posibles: 7,5 → 50 %, 15 → 100 % (V-proyector-7).
    expect(barOf("Equipo 1 · Jade")?.style.width).toBe("50%");
    expect(barOf("Equipo 2 · Maíz")?.style.width).toBe("100%");
    const swatch = document.createElement("div");
    swatch.style.backgroundColor = teamColor(1).bg;
    expect(barOf("Equipo 2 · Maíz")?.style.backgroundColor).toBe(swatch.style.backgroundColor);
    expect(barOf("Equipo 1 · Jade")?.className).toContain("border-edge");
    expect(barOf("Equipo 1 · Jade")?.parentElement?.className).toContain("bg-well");
  });

  it("sin maxPoints escala contra el mejor promedio", () => {
    render(<Scoreboard scoreboard={{ ...board, maxPoints: 0 }} teams={teams} />);
    expect(barOf("Equipo 1 · Jade")?.style.width).toBe("50%");
    expect(barOf("Equipo 2 · Maíz")?.style.width).toBe("100%");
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

  it("ownTeamId marca una sola fila con «Tu equipo»", () => {
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t2" />);
    const own = container.querySelectorAll<HTMLElement>("[data-own='true']");
    expect(own).toHaveLength(1);
    expect(own[0]?.tagName).toBe("LI");
    expect(own[0]?.textContent).toContain("Tu equipo");
    expect(own[0]?.textContent).toContain(label(2, "Maíz"));
    expect(own[0]?.textContent).not.toContain("Jade");
    expect(screen.getAllByText("Tu equipo")).toHaveLength(1);
    // Resalte con tokens: fondo surface-2 y borde inverse; nunca solo color (lleva la etiqueta).
    expect(classes(own[0])).toContain("bg-surface-2");
    expect(classes(own[0])).toContain("border-inverse");
    expect(classes(own[0])).toContain("border-(length:--stroke)");
    // Las demás filas de equipo ocupan lo mismo (mismo borde), sin resalte.
    const others = [...container.querySelectorAll<HTMLElement>("section:last-of-type li")].filter((li) => li !== own[0]);
    expect(others).toHaveLength(1);
    expect(others[0]?.hasAttribute("data-own")).toBe(false);
    expect(classes(others[0])).toContain("border-(length:--stroke)");
    expect(classes(others[0])).not.toContain("border-inverse");
    expect(classes(others[0])).not.toContain("bg-surface-2");
  });

  it("sin ownTeamId, con null o con un equipo que no está en la tabla no hay fila propia", () => {
    for (const ownTeamId of [undefined, null, "t9", ""]) {
      const { container, unmount } = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId={ownTeamId} />);
      expect(container.querySelectorAll("[data-own]")).toHaveLength(0);
      expect(screen.queryByText("Tu equipo")).toBeNull();
      expect(container.querySelectorAll("[data-bar]")).toHaveLength(2);
      unmount();
    }
    // Sin equipos formados tampoco: solo individuales.
    const { container } = render(<Scoreboard scoreboard={{ ...board, teams: null }} teams={null} ownTeamId="t1" />);
    expect(container.querySelectorAll("[data-own]")).toHaveLength(0);
    expect(screen.queryByText("Tu equipo")).toBeNull();
  });

  it("el número del equipo y el puesto son aria-hidden y «Equipo 1 · Jade» sigue en un solo elemento", () => {
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t1" />);
    const name = screen.getByText("Equipo 1 · Jade");
    expect(name.textContent).toBe(label(1, "Jade"));
    expect(name.children).toHaveLength(0);
    const row = name.closest("li")!;
    const key = row.querySelector<HTMLElement>("[data-team-key]");
    expect(key?.getAttribute("aria-hidden")).toBe("true");
    expect(key?.textContent).toBe("1");
    // La tecla del número lleva el color del equipo con su tinta y el contorno de una sola clase para los dos contextos.
    const swatch = document.createElement("div");
    swatch.style.backgroundColor = teamColor(0).bg;
    swatch.style.color = teamColor(0).fg;
    expect(key?.style.backgroundColor).toBe(swatch.style.backgroundColor);
    expect(key?.style.color).toBe(swatch.style.color);
    expect(classes(key)).toContain("border-2");
    expect(classes(key)).toContain("border-edge");
    // El puesto visible es decorativo; el que se lee es «Puesto N:».
    const ranks = [...container.querySelectorAll<HTMLElement>("[data-rank]")];
    expect(ranks.map((r) => r.textContent)).toEqual(["1", "2"]);
    expect(ranks.every((r) => r.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(screen.getByText("Puesto 2:").className).toContain("sr-only");
    // Lo decorativo queda fuera del nombre accesible de la fila.
    const spoken = [...row.querySelectorAll("*")].filter((el) => !el.closest("[aria-hidden='true']") && el.children.length === 0).map((el) => el.textContent);
    expect(spoken).toEqual([label(1, "Jade"), "Tu equipo", "7,5 pts"]);
    // Un equipo que no está en `teams` no tiene número que mostrar.
    cleanup();
    const unknown = render(<Scoreboard scoreboard={board} teams={null} />);
    expect(unknown.container.querySelectorAll("[data-team-key]")).toHaveLength(0);
  });

  it("«Tu equipo» va en su propio elemento y el nombre conserva truncate", () => {
    // Review Focus 2: un nombre de equipo de 40 caracteres no empuja ni la etiqueta ni los puntos.
    const long = "Equipo con un nombre larguísimo de verdad";
    expect(long).toHaveLength(41);
    const wide = [{ id: "t1", name: long, mission: "m" }, teams[1]!];
    render(<Scoreboard scoreboard={board} teams={wide} ownTeamId="t1" />);
    const name = screen.getByText(`Equipo 1 · ${long}`);
    expect(classes(name)).toContain("truncate");
    expect(classes(name)).toContain("min-w-0");
    expect(name.getAttribute("title")).toBe(long);
    const label = screen.getByText("Tu equipo");
    expect(label).not.toBe(name);
    expect(name.contains(label)).toBe(false);
    expect(label.children).toHaveLength(0);
    for (const c of ["shrink-0", "whitespace-nowrap", "border-line-strong"]) expect(classes(label)).toContain(c);
    const points = screen.getByText("7,5 pts");
    for (const c of ["shrink-0", "whitespace-nowrap"]) expect(classes(points)).toContain(c);
    expect(name.closest("li")).toBe(label.closest("li"));
    expect(name.closest("li")).toBe(points.closest("li"));
  });

  it("primer puesto en losa accent con tinta; fichas de puesto neutras", () => {
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: five }} teams={teams} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:first-of-type li")];
    expect(rows).toHaveLength(5);
    for (const c of ["bg-accent", "text-on-accent", "border-edge"]) expect(classes(rows[0])).toContain(c);
    for (const row of rows.slice(1)) expect(classes(row)).not.toContain("bg-accent");
    // 2.º y 3.º: surface-2 con borde line-strong; 4.º y 5.º: solo borde line.
    for (const row of rows.slice(1, 3)) for (const c of ["bg-surface-2", "border-line-strong"]) expect(classes(row)).toContain(c);
    for (const row of rows.slice(3)) {
      expect(classes(row)).toContain("border-line");
      expect(classes(row)).not.toContain("bg-surface-2");
    }
    const ranks = rows.map((row) => row.querySelector<HTMLElement>("[data-rank]")!);
    // La del primero va en tinta sobre la losa; las demás, en pozo con cifra fg. Ninguna usa el color de un equipo.
    expect(classes(ranks[0])).toContain("bg-on-accent");
    expect(classes(ranks[0])).toContain("text-accent");
    for (const rank of ranks.slice(1)) for (const c of ["bg-well", "text-fg"]) expect(classes(rank)).toContain(c);
    for (const rank of ranks) {
      expect(rank.getAttribute("style")).toBeNull();
      expect(classes(rank)).toContain("numerals");
    }
    // El nombre del primero es el más grande y sigue recortándose.
    expect(classes(screen.getByText("Ana"))).toContain("truncate");
  });

  it("las filas del podio entran con motion-safe:animate-drop-in y motion-safe:stagger, de la 5.ª a la 1.ª", () => {
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: five }} teams={teams} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:first-of-type li")];
    expect(rows.map((row) => row.style.getPropertyValue("--i"))).toEqual(["4", "3", "2", "1", "0"]);
    for (const row of rows) {
      expect(row.className).toContain("motion-safe:animate-drop-in");
      expect(row.className).toContain("motion-safe:stagger");
    }
    // Solo en el escenario (teléfono y proyector): las herramientas del presentador no llevan entradas animadas (spec 8.6).
    expect(classes(rows[0])).toContain("dark-ctx:motion-safe:animate-drop-in");
    expect(classes(rows[0])).toContain("dark-ctx:motion-safe:stagger");
    const loose = [...container.querySelectorAll("*")].flatMap((el) => classes(el).filter((c) => /(^|:)(animate-|stagger$|transition|duration-|ease-)/.test(c) && !c.includes("motion-safe:")));
    expect(loose).toEqual([]);
    // Con dos puestos el último sigue siendo el primero en caer.
    cleanup();
    const two = render(<Scoreboard scoreboard={board} teams={teams} />);
    expect([...two.container.querySelectorAll<HTMLElement>("section:first-of-type li")].map((row) => row.style.getPropertyValue("--i"))).toEqual(["1", "0"]);
  });

  it("las barras crecen con el trío de 8.2 sobre un pozo y la vacía no deja rastro", () => {
    const zero = { ...board, teams: [{ teamId: "t1", average: 0, members: 2 }, { teamId: "t2", average: 15, members: 1 }] };
    const { container } = render(<Scoreboard scoreboard={zero} teams={teams} />);
    const bars = [barOf("Equipo 1 · Jade")!, barOf("Equipo 2 · Maíz")!];
    expect(container.querySelectorAll("[data-bar]")).toHaveLength(2);
    for (const bar of bars) {
      for (const c of ["motion-safe:transition-[width]", "motion-safe:duration-(--duration-slow)", "motion-safe:ease-standard", "border-2", "border-edge"]) expect(classes(bar)).toContain(c);
      expect(bar.parentElement?.getAttribute("aria-hidden")).toBe("true");
      // Pista = pozo de 1em de alto con 0.12em de relleno interior (spec 7.2 y 7.6), como las demás barras de resultados.
      for (const c of ["bg-well", "h-[1em]", "p-[0.12em]"]) expect(classes(bar.parentElement)).toContain(c);
    }
    expect(bars[0]?.style.width).toBe("0%");
    expect(classes(bars[0])).toContain("invisible");
    expect(classes(bars[1])).not.toContain("invisible");
  });

  it("la disposición depende del ancho de la propia tabla, no del de la ventana", () => {
    // Teléfono, proyector y panel montan la misma tabla en anchos muy distintos: consulta de contenedor en em.
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} />);
    const root = container.firstElementChild;
    expect(classes(root)).toContain("@container/board");
    expect(classes(root)).toContain("w-full");
    const all = [...container.querySelectorAll("*")].flatMap((el) => classes(el));
    expect(all.filter((c) => /^(sm|md|lg|xl|2xl):/.test(c))).toEqual([]);
    // Umbral de 30em: un teléfono no pasa de unos 26em y un proyector de 1024 px mide unos 32em (sigue en dos columnas).
    expect(classes(root?.firstElementChild).some((c) => c.startsWith("@[30em]/board:grid-cols-"))).toBe(true);
    const row = screen.getByText("Equipo 1 · Jade").closest("li");
    expect(classes(row).some((c) => c.startsWith("@[30em]/board:grid-cols-"))).toBe(true);
    // Un solo umbral para toda la tabla: ninguna pieza cambia de disposición a otro ancho.
    expect(all.filter((c) => c.startsWith("@")).every((c) => c === "@container/board" || c.startsWith("@[30em]/board:"))).toBe(true);
    // Solo individuales: una columna a cualquier ancho.
    cleanup();
    const solo = render(<Scoreboard scoreboard={{ ...board, teams: null }} teams={null} />);
    expect(classes(solo.container.firstElementChild?.firstElementChild).some((c) => c.includes("grid-cols-"))).toBe(false);
  });

  it("la fila de equipo mide 17 px / 20 px en el teléfono y 35 px / 44 px en el proyector", () => {
    // Spec 7.2 («Tamaños fijados») sobre la base de cada superficie: 16 px en el teléfono (10.7) y 38 px en el panel ancho.
    render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t1" />);
    const name = screen.getByText("Equipo 1 · Jade");
    const row = name.closest("li")!;
    const sizes = (el: Element | null) => classes(el).filter((c) => /(^|:)(text|size)-\[[\d.]+em\]$/.test(c));
    // Disposición estrecha: 17 / 16 y 20 / 16, tecla de 36 px. Desde el umbral: 35 / 38 y 44 / 38, tecla de 64 px.
    expect(sizes(name)).toEqual(["text-[1.0625em]", "@[30em]/board:text-[0.92em]"]);
    expect(sizes(screen.getByText("7,5 pts"))).toEqual(["text-[1.25em]", "@[30em]/board:text-[1.16em]"]);
    expect(sizes(row.querySelector("[data-team-key]"))).toEqual(["size-[2.25em]", "@[30em]/board:size-[1.68em]"]);
    // La etiqueta sigue a 14 px sobre la base del teléfono.
    expect(classes(screen.getByText("Tu equipo"))).toContain("text-[0.875em]");
  });

  it("sin ownTeamId, con null o con un equipo ajeno la tabla es la misma; las fichas de equipo salen de la disposición", () => {
    // `ownTeamId` solo marca la fila propia: pasar `null` (persona sin equipo) no cambia el aspecto de la tabla.
    const markup = (ownTeamId?: string | null) => {
      const { container, unmount } = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId={ownTeamId} />);
      const html = container.innerHTML;
      unmount();
      return html;
    };
    const plain = markup();
    expect(markup(null)).toBe(plain);
    expect(markup("t9")).toBe(plain);
    expect(markup("")).toBe(plain);

    const teamRows = (root: Element) => [...root.querySelectorAll<HTMLElement>("section:last-of-type li")];
    // Sin fila propia: ficha con borde en la disposición estrecha (teléfono) y fila sin marco desde el umbral (proyector, panel).
    const loose = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId={null} />);
    for (const row of teamRows(loose.container)) {
      for (const c of ["border-(length:--stroke)", "border-line", "@[30em]/board:border-0", "@[30em]/board:p-0"]) expect(classes(row)).toContain(c);
    }
    expect(classes(loose.container.querySelector("section:last-of-type ul"))).toContain("@[30em]/board:gap-[0.28em]");
    loose.unmount();
    // Con fila propia todas conservan el marco a cualquier ancho, para que la propia no baile respecto a las demás.
    const mine = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t2" />);
    for (const row of teamRows(mine.container)) {
      expect(classes(row)).toContain("border-(length:--stroke)");
      expect(classes(row).some((c) => c.startsWith("@[30em]/board:border-") || c.startsWith("@[30em]/board:p-"))).toBe(false);
    }
    expect(classes(mine.container.querySelector("section:last-of-type ul")).some((c) => c.includes("gap-[0.28em]"))).toBe(false);
  });

  it("vacío en muted y títulos de sección con tokens", () => {
    const empty = render(<Scoreboard scoreboard={{ individuals: [], teams: null, maxPoints: 0 }} teams={null} ownTeamId="t1" />);
    expect(classes(screen.getByText("Aún no hay puntos"))).toContain("text-muted");
    empty.unmount();
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} />);
    expect(screen.getByRole("region", { name: "Mejores puntajes" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Promedio por equipo" })).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/opacity-|border-current|bg-current/);
  });
  it("los empates comparten puesto (1, 1, 3); un empate arriba pinta de sol a todos los líderes por igual, sin losa grande", () => {
    const tied = [
      { name: "Ana", points: 100 },
      { name: "Beto", points: 100 },
      { name: "Caro", points: 80 },
      { name: "Dani", points: 80 },
      { name: "Fer", points: 50 },
    ];
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: tied }} teams={teams} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:first-of-type li")];
    expect(rows.map((row) => row.querySelector("[data-rank]")!.textContent)).toEqual(["1", "1", "3", "3", "5"]);
    expect(screen.getAllByText("Puesto 1:")).toHaveLength(2);
    expect(screen.getAllByText("Puesto 3:")).toHaveLength(2);
    expect(screen.queryByText("Puesto 2:")).toBeNull();
    // Empate arriba (lo normal tras el primer quiz): éxito compartido. Todos los líderes llevan el sol (accent con
    // tinta), con el mismo aspecto y el tamaño de una fila; nadie lleva la losa grande del líder único (V-proyector-2, N1).
    for (const row of rows.slice(0, 2)) for (const c of ["bg-accent", "text-on-accent", "border-edge"]) expect(classes(row)).toContain(c);
    expect(classes(rows[0])).toEqual(classes(rows[1]));
    for (const row of rows.slice(0, 2)) {
      expect(row.querySelector<HTMLElement>("[data-rank]")!.className).not.toContain("row-span-2");
      for (const c of ["bg-on-accent", "text-accent"]) expect(classes(row.querySelector("[data-rank]"))).toContain(c);
    }
    expect(screen.getByText("Ana").style.fontSize).toBe("");
    expect(screen.getByText("Beto").style.fontSize).toBe("");
    // El resto, según su puesto: 3.º empatados en surface-2 iguales entre sí; el 5.º, solo borde.
    for (const row of rows.slice(2)) expect(classes(row)).not.toContain("bg-accent");
    for (const row of rows.slice(2, 4)) for (const c of ["bg-surface-2", "border-line-strong"]) expect(classes(row)).toContain(c);
    expect(classes(rows[4])).not.toContain("bg-surface-2");
    expect(classes(rows[2])).toEqual(classes(rows[3]));
  });

  it("si todos empatan arriba, todas las filas llevan el sol", () => {
    const all = [1, 2, 3].map((n) => ({ name: `Participante ${n}`, points: 100 }));
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: all }} teams={teams} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:first-of-type li")];
    for (const row of rows) expect(classes(row)).toEqual(classes(rows[0]));
    expect(classes(rows[0])).toContain("bg-accent");
  });

  it("con ventaja el primero lleva la losa; un empate más abajo comparte puesto y aspecto", () => {
    const lead = [
      { name: "Ana", points: 300 },
      { name: "Beto", points: 200 },
      { name: "Caro", points: 200 },
      { name: "Dani", points: 100 },
    ];
    const { container } = render(<Scoreboard scoreboard={{ ...board, individuals: lead }} teams={teams} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:first-of-type li")];
    expect(rows.map((row) => row.querySelector("[data-rank]")!.textContent)).toEqual(["1", "2", "2", "4"]);
    expect(classes(rows[0])).toContain("bg-accent");
    for (const row of rows.slice(1)) expect(classes(row)).not.toContain("bg-accent");
    expect(classes(rows[1])).toEqual(classes(rows[2]));
    expect(classes(rows[3])).not.toContain("bg-surface-2");
  });

  it("el nombre de la losa se achica con su largo en vez de cortarse: «Participante 12» cabe entero", () => {
    const size = (name: string) => {
      const { unmount } = render(<Scoreboard scoreboard={{ ...board, individuals: [{ name, points: 300 }, { name: "Beto", points: 100 }] }} teams={teams} />);
      const el = screen.getByText(name);
      const px = Number.parseFloat(el.style.fontSize);
      expect(el.style.fontSize.endsWith("em"), name).toBe(true);
      expect(classes(el), name).toContain("truncate");
      unmount();
      return px;
    };
    // Corto: el tamaño de la spec (96 px sobre 38). Largo: más pequeño, nunca por debajo de 1.3em.
    expect(size("Ana")).toBe(2.53);
    const participant = size("Participante 12");
    expect(participant).toBeLessThan(2.53);
    expect(participant).toBeGreaterThanOrEqual(1.6);
    expect(size("x".repeat(40))).toBe(1.3);
    expect(size("Participante 1")).toBeGreaterThanOrEqual(participant);
  });

  it("teléfono: «Tu equipo» va junto al nombre y la barra propia ocupa todo el ancho, como las demás", () => {
    const { container } = render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t1" />);
    const label = screen.getByText("Tu equipo");
    const name = screen.getByText("Equipo 1 · Jade");
    // misma caja que el nombre, después de él; la pista no comparte fila con la etiqueta
    expect(label.parentElement).toBe(name.parentElement);
    expect(name.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-bar]")].map((bar) => bar.parentElement!.parentElement!);
    for (const meter of tracks) expect(meter.contains(label)).toBe(false);
    // todas las pistas iguales: el contenedor de cada una es el mismo en la fila propia y en la ajena
    expect(classes(tracks[0])).toEqual(classes(tracks[1]));
  });

  it("los equipos van por promedio, de mayor a menor; a igual promedio, por número de equipo; la tecla conserva el número", () => {
    const three = [...teams, { id: "t3", name: "Violeta", mission: "m" }];
    const tie = { ...board, teams: [{ teamId: "t1", average: 0, members: 1 }, { teamId: "t3", average: 100, members: 1 }, { teamId: "t2", average: 100, members: 2 }] };
    const { container } = render(<Scoreboard scoreboard={tie} teams={three} />);
    const rows = [...container.querySelectorAll<HTMLElement>("section:last-of-type li")];
    // El de 0 puntos ya no encabeza la lista; los empatados, por número de equipo.
    expect(rows.map((row) => row.querySelector("[data-team-key]")!.textContent)).toEqual(["2", "3", "1"]);
    expect(rows.map((row) => row.querySelector("[title]")!.getAttribute("title"))).toEqual(["Maíz", "Violeta", "Jade"]);
    // La tecla lleva el color de su equipo, no el de su puesto.
    const swatch = document.createElement("div");
    swatch.style.backgroundColor = teamColor(2).bg;
    expect(rows[1]!.querySelector<HTMLElement>("[data-team-key]")!.style.backgroundColor).toBe(swatch.style.backgroundColor);
    cleanup();
    // Un equipo que no está en `teams` va tras los conocidos con su mismo promedio.
    const unknown = render(<Scoreboard scoreboard={{ ...tie, teams: [{ teamId: "zz", average: 100, members: 1 }, ...tie.teams] }} teams={three} />);
    const labels = [...unknown.container.querySelectorAll<HTMLElement>("section:last-of-type li [title]")].map((el) => el.getAttribute("title"));
    expect(labels).toEqual(["Maíz", "Violeta", "zz", "Jade"]);
  });

  it("el «·» va unido al nombre: espacio normal antes y de no separación después", () => {
    render(<Scoreboard scoreboard={board} teams={teams} ownTeamId="t2" />);
    const name = screen.getByText("Equipo 2 · Maíz");
    expect(name.textContent).toBe("Equipo 2 ·\u00a0Maíz");
    // Solo se puede partir antes del «·»: «Equipo 2» / «· Maíz», nunca «Equipo 2 ·» / «Maíz».
    expect(name.textContent!.split(" ")).toEqual(["Equipo", "2", "·\u00a0Maíz"]);
  });

  it("en el proyector (stage), con pocas filas las filas crecen para llenar el alto; con muchas, miden lo natural", () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, name: `E${i + 1}`, mission: "m" }));
    const rowOf = (el: Element | null) => Number.parseFloat((el as HTMLElement | null)?.style.getPropertyValue("--sb-row") ?? "");
    const lists = (n: number, people: number) => {
      const sb = {
        individuals: Array.from({ length: people }, (_, i) => ({ name: `P${i}`, points: 100 - i })),
        teams: eight.slice(0, n).map((t, i) => ({ teamId: t.id, average: 10 * (i + 1), members: 1 })),
        maxPoints: 100,
      };
      const { container, unmount } = render(<Scoreboard scoreboard={sb} teams={eight} stage />);
      const out = { ol: rowOf(container.querySelector("ol")), ul: rowOf(container.querySelector("section:last-of-type ul")), html: container };
      return { ...out, unmount };
    };
    const few = lists(3, 2);
    // Pocas filas: más altas que la fila natural (unos 2em) y con tope.
    expect(few.ul).toBeGreaterThan(3);
    expect(few.ul).toBeLessThanOrEqual(4.2);
    expect(few.ol).toBeGreaterThan(2.53);
    expect(few.ol).toBeLessThanOrEqual(4.2);
    // Solo desde el umbral (proyector): la disposición estrecha no cambia.
    const teamRow = few.html.querySelector("section:last-of-type li");
    expect(classes(teamRow)).toContain("@[30em]/board:min-h-(--sb-row)");
    // Con pocos equipos cada uno conserva su ficha con borde también en el proyector: la fila alta no se lee como un hueco.
    expect(classes(teamRow)).toContain("border-(length:--stroke)");
    expect(classes(teamRow).some((c) => c.startsWith("@[30em]/board:border-") || c.startsWith("@[30em]/board:p-"))).toBe(false);
    const track = few.html.querySelector("[data-bar]")!.parentElement;
    expect(classes(track)).toContain("h-[1em]");
    expect(classes(track)).toContain("@[30em]/board:h-(--sb-bar)");
    expect(Number.parseFloat(few.html.querySelector<HTMLElement>("section:last-of-type ul")!.style.getPropertyValue("--sb-bar"))).toBeGreaterThan(1);
    for (const li of few.html.querySelectorAll("section:first-of-type li")) expect(classes(li)).toContain("@[30em]/board:min-h-(--sb-row)");
    few.unmount();
    // Ocho equipos y cinco puestos: sin crecer (como la maqueta), la pista vuelve a 1em.
    const full = lists(8, 5);
    expect(full.ul).toBeLessThan(2.2);
    expect(full.ol).toBeLessThanOrEqual(2.6);
    expect(Number.parseFloat(full.html.querySelector<HTMLElement>("section:last-of-type ul")!.style.getPropertyValue("--sb-bar"))).toBe(1);
    // …y las filas sin marco, como la maqueta, para que quepan los ocho.
    for (const li of full.html.querySelectorAll("section:last-of-type li")) for (const c of ["@[30em]/board:border-0", "@[30em]/board:p-0"]) expect(classes(li)).toContain(c);
    expect(classes(full.html.querySelector("section:last-of-type ul"))).toContain("@[30em]/board:gap-[0.28em]");
    full.unmount();
    // Sin stage (teléfono y panel del presentador) nada crece.
    render(<Scoreboard scoreboard={board} teams={teams} />);
    expect(document.querySelector<HTMLElement>("ol")!.style.getPropertyValue("--sb-row")).toBe("");
    expect([...document.querySelectorAll("*")].flatMap((el) => classes(el)).filter((c) => c.includes("--sb-"))).toEqual([]);
  });

  it("teléfono: el nombre de equipo parte en dos líneas antes de recortarse; en el proyector, una línea", () => {
    render(<Scoreboard scoreboard={board} teams={teams} />);
    const name = screen.getByText("Equipo 2 · Maíz");
    for (const c of ["truncate", "whitespace-normal!", "line-clamp-2", "@[30em]/board:whitespace-nowrap!", "@[30em]/board:block"]) expect(classes(name)).toContain(c);
  });
});
