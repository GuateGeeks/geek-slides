// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ResultsBars } from "../../../src/interactions/multiple-choice/ResultsBars";
import { seriesColor } from "../../../src/interactions/charts/palette";

const activity = {
  id: "a1",
  type: "multiple-choice",
  prompt: "p",
  config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], multiple: false, minSelections: 1, maxSelections: 1 },
  resultMode: "bar-chart",
  revealPolicy: "presenter-controlled",
  allowUpdate: false,
  timeLimitSeconds: null,
} as const;

const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
// Texto suelto de un elemento: el de sus nodos de texto, sin el de sus hijos.
const ownText = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
// Clases que mueven algo (con o sin variantes delante).
const MOTION = /(^|:)(animate-|transition|duration-|ease-|stagger|\[transition-delay|\[animation-delay)/;

describe("ResultsBars", () => {
  afterEach(cleanup);
  it("muestra etiqueta, número y porcentaje como texto", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Rojo");
    expect(items[0]?.textContent).toContain("3");
    expect(items[0]?.textContent).toContain("75 %");
    expect(items[1]?.textContent).toContain("25 %");
  });
  it("sin respuestas", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 0, counts: { o1: 0, o2: 0 } }} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("«Más votada» junto a la opción líder cuando no hay empate", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Más votada");
    expect(items[1]?.textContent).not.toContain("Más votada");
  });
  it("sin «Más votada» si hay empate en el primer lugar", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 2, o2: 2 } }} />);
    expect(screen.queryByText("Más votada")).toBeNull();
  });
  it("con resultMode donut usa la dona con aria-label", () => {
    render(
      <ResultsBars
        activity={{ ...activity, resultMode: "donut" } as never}
        results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }}
      />,
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Rojo: 3 (75 %), Azul: 1 (25 %)");
    expect(screen.getAllByRole("listitem")[0]?.textContent).toContain("Más votada");
  });
  it("donut sin respuestas", () => {
    render(<ResultsBars activity={{ ...activity, resultMode: "donut" } as never} results={{ type: "multiple-choice", respondents: 0, counts: { o1: 0, o2: 0 } }} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("barras con tokens del tema: pista de pozo con relleno interior, relleno de la paleta sin contorno y alto en em", () => {
    const { container } = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(tracks).toHaveLength(2);
    for (const track of tracks) {
      expect(track.className).toContain("bg-well");
      expect(track.className).toContain("h-[1em]");
      expect(track.className).toContain("p-[0.12em]");
    }
    expect(bars[0]!.getAttribute("style")).toContain(seriesColor(0));
    expect(bars[1]!.getAttribute("style")).toContain(seriesColor(1));
    expect(bars[0]!.style.width).toBe("75%");
    expect(bars[0]!.className).toContain("rounded-full");
    expect(bars[0]!.className).not.toContain("border-current");
    expect(bars[0]!.className).toContain("motion-safe:transition-[width]");
    expect(container.innerHTML).not.toMatch(/slate|indigo/);
  });
  it("las barras crecen con las tres clases de «crecer», todas con motion-safe:", () => {
    const { container } = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(bars).toHaveLength(2);
    for (const bar of bars) {
      expect(classTokens(bar)).toEqual(
        expect.arrayContaining(["motion-safe:transition-[width]", "motion-safe:duration-(--duration-slow)", "motion-safe:ease-standard"]),
      );
      // Ninguna clase transition* / duration* sin prefijo.
      expect(classTokens(bar).filter((c) => /^(transition|duration)/.test(c))).toEqual([]);
    }
    // En todo el componente, lo que se mueve lleva motion-safe:.
    const moving = [...container.querySelectorAll("*")].flatMap(classTokens).filter((c) => MOTION.test(c));
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((c) => !c.includes("motion-safe:"))).toEqual([]);
  });
  it("las barras crecen escalonadas en el escenario: cada fila lleva su índice en --i", () => {
    const { container } = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    expect(screen.getAllByRole("listitem").map((li) => li.style.getPropertyValue("--i"))).toEqual(["0", "1"]);
    // El retraso es de transición (la barra crece con una transición), solo en el escenario y con motion-safe:.
    for (const bar of container.querySelectorAll("[data-bar]")) {
      expect(classTokens(bar).some((c) => c.startsWith("dark-ctx:motion-safe:[transition-delay:"))).toBe(true);
    }
  });
  it("el escalonado es solo de la entrada: cuando termina de crecer la primera barra, las siguientes actualizaciones no esperan turno", () => {
    const { container } = render(<ResultsBars stage activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const list = screen.getByRole("list");
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    // El retraso de cada barra se multiplica por --grow-turn (1 mientras entra).
    for (const bar of bars) expect(classTokens(bar).some((c) => c.startsWith("dark-ctx:motion-safe:[transition-delay:") && c.includes("var(--grow-turn,1)"))).toBe(true);
    expect(list.style.getPropertyValue("--grow-turn")).toBe("");
    // Una transición que no es de una barra no cuenta.
    fireEvent.transitionEnd(screen.getByText("Rojo"));
    expect(list.style.getPropertyValue("--grow-turn")).toBe("");
    fireEvent.transitionEnd(bars[0]!);
    expect(list.style.getPropertyValue("--grow-turn")).toBe("0");
    // El stamp de «Más votada» no depende de --grow-turn: sigue llegando tras la última barra.
    expect(classTokens(screen.getByText("Más votada")).some((c) => c.includes("grow-turn"))).toBe(false);
  });
  it("«Más votada» entra con motion-safe:animate-stamp y sigue siendo un solo elemento con su texto entero", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const tags = screen.getAllByText("Más votada");
    expect(tags).toHaveLength(1);
    expect(tags[0]!.textContent).toBe("Más votada");
    expect(tags[0]!.childElementCount).toBe(0);
    expect(tags[0]!.className).toContain("motion-safe:animate-stamp");
    // Etiqueta inverse (spec 7.6).
    expect(classTokens(tags[0]!)).toEqual(expect.arrayContaining(["bg-inverse", "text-on-inverse"]));
  });
  it("el rótulo y su «conteo · %» cuelgan del mismo elemento, con y sin stage (así localiza cada fila tests/e2e/flujo.spec.ts)", () => {
    const long = "Darle contexto y decir qué formato quieres";
    const three = { ...activity, config: { ...activity.config, options: [...activity.config.options, { id: "o3", label: long }] } };
    for (const stage of [false, true]) {
      render(<ResultsBars stage={stage} activity={three as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1, o3: 0 } }} />);
      // El e2e sube UN nivel desde el rótulo y busca ahí el conteo: vale para la fila líder (con etiqueta al lado),
      // para una fila sin etiqueta y para un rótulo largo.
      const rows: Array<[string, string]> = [["Rojo", "3 · 75 %"], ["Azul", "1 · 25 %"], [long, "0 · 0 %"]];
      for (const [label, value] of rows) {
        const row = screen.getByText(label).parentElement!;
        expect(row.tagName).toBe("LI");
        expect(row.contains(screen.getByText(value))).toBe(true);
        expect(row.textContent).toContain(value);
      }
      cleanup();
    }
  });
  it("cada fila lleva la tecla de su letra, decorativa y con el color de su serie; el rótulo es texto suelto de su elemento", () => {
    const { container } = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const keys = [...container.querySelectorAll<HTMLElement>("[data-letter-key]")];
    expect(keys.map((k) => k.textContent)).toEqual(["A", "B"]);
    for (const [i, key] of keys.entries()) {
      expect(key.getAttribute("aria-hidden")).toBe("true");
      expect(key.getAttribute("style")).toContain(seriesColor(i));
      // Tinta de la paleta: blanca sobre el paso profundo (herramienta) y oscura sobre el vivo (escenario).
      expect(classTokens(key)).toContain("text-on-sky");
    }
    // Sin etiqueta, el elemento del rótulo solo contiene su texto; con «Más votada» al lado, el rótulo sigue siendo
    // su texto suelto (la etiqueta es un elemento hijo), como en la versión anterior a esta entrega.
    expect(screen.getByText("Azul").tagName).toBe("SPAN");
    expect(screen.getByText("Azul").textContent).toBe("Azul");
    expect(screen.getByText("Rojo").tagName).toBe("SPAN");
    expect(ownText(screen.getByText("Rojo"))).toBe("Rojo");
  });
  it("un rótulo de 80 caracteres sin espacios parte la línea y no empuja el conteo; el HTML se pinta como texto", () => {
    const long = "x".repeat(80);
    const wide = { ...activity, config: { ...activity.config, options: [{ id: "o1", label: long }, { id: "o2", label: "<b>negrita</b>" }] } };
    const { container } = render(<ResultsBars activity={wide as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    // `wrap-anywhere` (y no `break-words`): el texto suelto es un elemento flexible anónimo y solo así puede encogerse
    // por debajo de su palabra más larga.
    expect(classTokens(screen.getByText(long))).toEqual(expect.arrayContaining(["min-w-0", "wrap-anywhere"]));
    expect(classTokens(screen.getByText(long))).not.toContain("break-words");
    expect(classTokens(screen.getByText("3 · 75 %"))).toEqual(expect.arrayContaining(["shrink-0", "whitespace-nowrap"]));
    expect(screen.getByText("<b>negrita</b>")).toBeTruthy();
    expect(container.querySelector("b")).toBeNull();
  });
  it("con stage (proyector) usa las medidas del panel: conteo a 1.42em y pista a todo el ancho", () => {
    const { container } = render(<ResultsBars stage activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    expect(classTokens(screen.getByText("3 · 75 %"))).toContain("text-[1.42em]");
    expect(classTokens(container.querySelector("[data-track]")!)).toContain("col-span-full");
    cleanup();
    const phone = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    expect(classTokens(screen.getByText("3 · 75 %"))).toContain("text-[1.125em]");
    expect(classTokens(phone.container.querySelector("[data-track]")!)).toContain("col-start-2");
  });
  it("la etiqueta va junto a un rótulo corto y baja a su propia línea con uno largo", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    // «Rojo»: la etiqueta va dentro del elemento del rótulo, que la deja a su lado si cabe en la línea y, si no, la
    // baja (`flex-wrap`) sin mover el conteo.
    expect(screen.getByText("Rojo").contains(screen.getByText("Más votada"))).toBe(true);
    expect(classTokens(screen.getByText("Rojo"))).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
    cleanup();
    const long = "Darle contexto y decir qué formato quieres";
    const wide = { ...activity, config: { ...activity.config, options: [{ id: "o1", label: long }, { id: "o2", label: "Azul" }] } };
    render(<ResultsBars activity={wide as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const row = classTokens(screen.getByText("Más votada").parentElement!);
    expect(screen.getByText("Más votada").parentElement).not.toBe(screen.getByText(long).parentElement);
    expect(screen.getByText(long).contains(screen.getByText("Más votada"))).toBe(false);
    expect(row).toEqual(expect.arrayContaining(["flex-wrap", "col-start-2", "-col-end-1"]));
    expect(screen.getAllByText("Más votada")).toHaveLength(1);
  });
  it("«Más votada» mide lo mismo en las barras y en la leyenda de la dona, con y sin stage (las medidas están escritas en los dos archivos)", () => {
    const size = (el: Element) => classTokens(el).filter((c) => /^(min-h-|rounded-|px-|text-\[|bg-|text-on-|font-|leading-)/.test(c)).sort();
    for (const stage of [false, true]) {
      render(<ResultsBars stage={stage} activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
      const inBars = size(screen.getByText("Más votada"));
      cleanup();
      render(<ResultsBars stage={stage} activity={{ ...activity, resultMode: "donut" } as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
      expect(size(screen.getByText("Más votada"))).toEqual(inBars);
      expect(inBars.length).toBeGreaterThanOrEqual(6);
      cleanup();
    }
  });
  it("la dona recibe «Más votada» y los colores de serie", () => {
    const { container } = render(
      <ResultsBars activity={{ ...activity, resultMode: "donut" } as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />,
    );
    const segments = [...container.querySelectorAll("svg circle[data-segment]")];
    expect(segments.map((c) => c.getAttribute("stroke"))).toEqual([seriesColor(0), seriesColor(1)]);
    expect(screen.getAllByText("Más votada")).toHaveLength(1);
  });
  it("los conteos y porcentajes usan la clase de numerales", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
    expect(screen.getByText("1 · 25 %").className).toContain("numerals");
  });
});
