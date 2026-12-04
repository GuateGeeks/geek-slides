// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileInput } from "../../../src/interactions/quiz/MobileInput";
import { QuizResults } from "../../../src/interactions/quiz/QuizResults";
import { seriesColor } from "../../../src/interactions/charts/palette";

const activity = {
  id: "q1", type: "quiz", prompt: "¿Capital?",
  config: { options: [{ id: "a", label: "Antigua" }, { id: "b", label: "Guatemala" }], points: 100 },
  resultMode: "quiz",
} as never;
const res = (counts: Record<string, number>, respondents: number, correctCount: number) =>
  ({ type: "quiz", respondents, counts, correctOptionId: "b", correctCount }) as never;

describe("Quiz MobileInput", () => {
  afterEach(cleanup);
  it("envía exactamente una opción", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Antigua"));
    fireEvent.click(screen.getByLabelText("Guatemala"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["b"] });
  });
  it("tras recargar parte de la respuesta enviada (own), aunque llegue después del primer pintado; tocar otra la cambia", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} own={null} />);
    expect((screen.getByLabelText("Guatemala") as HTMLInputElement).checked).toBe(false);
    rerender(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} own={{ optionIds: ["b"] }} answered />);
    expect((screen.getByLabelText("Guatemala") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Antigua"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["a"] });
  });
  it("no envía si está deshabilitado", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled onSubmit={onSubmit} />);
    fireEvent.click(screen.getByLabelText("Guatemala"));
    fireEvent.submit(screen.getByRole("button", { name: "Enviar" }).closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const optionLabel = (name: string) => screen.getByLabelText(name).closest("label")!;
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;

  it("deshabilitado tras enviar (sin cambios permitidos): tocar otra opción no la marca y la enviada sigue marcada", async () => {
    const { rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByLabelText("Antigua"));
    rerender(<MobileInput activity={activity} disabled onSubmit={vi.fn()} answered />);
    expect((screen.getByRole("group", { name: "¿Capital?" }) as HTMLFieldSetElement).disabled).toBe(true);
    // Toque realista (user-event respeta los controles deshabilitados; un clic sintético no).
    await userEvent.setup().click(screen.getByLabelText("Guatemala"));
    expect((screen.getByLabelText("Guatemala") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Antigua") as HTMLInputElement).checked).toBe(true);
  });

  it("el label de cada opción solo contiene su rótulo; la letra es un span vacío aria-hidden con data-letter", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.getByRole("group", { name: "¿Capital?" })).toBeTruthy();
    const first = optionLabel("Antigua");
    expect(first.textContent).toBe("Antigua");
    const letter = first.querySelector("[data-letter='A']")!;
    expect(letter.tagName).toBe("SPAN");
    expect(letter.textContent).toBe("");
    expect(letter.getAttribute("aria-hidden")).toBe("true");
    expect(classTokens(letter)).toContain("before:content-[attr(data-letter)]");
    expect(optionLabel("Guatemala").querySelector("[data-letter='B']")).toBeTruthy();
    // El aro y el ✓ son dibujo: sin texto y fuera del árbol de accesibilidad.
    expect(first.querySelectorAll("svg").length).toBeGreaterThan(0);
    for (const svg of first.querySelectorAll("svg")) expect(svg.closest("[aria-hidden='true']")).toBeTruthy();
    expect(first.querySelectorAll("input[type=radio]")).toHaveLength(1);
  });
  it("el radio nativo cubre la ficha entera sin verse: recibe el toque directamente (no va recortado como sr-only)", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    const input = screen.getByLabelText("Antigua") as HTMLInputElement;
    expect(classTokens(input)).toEqual(expect.arrayContaining(["absolute", "inset-0", "size-full", "opacity-0"]));
    expect(classTokens(input)).not.toContain("sr-only");
    expect(classTokens(optionLabel("Antigua"))).toContain("relative");
    fireEvent.click(input);
    expect(input.checked).toBe(true);
  });
  it("cada opción lleva su color de serie en --option-color y mide al menos 66 px", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    for (const [i, name] of ["Antigua", "Guatemala"].entries()) {
      const label = optionLabel(name);
      expect(label.style.getPropertyValue("--option-color")).toBe(seriesColor(i));
      expect(classTokens(label)).toContain("min-h-[66px]");
      // La tecla de la letra va del color de la opción.
      expect(classTokens(label.querySelector("[data-letter]")!)).toContain("bg-(--option-color)");
    }
  });
  it("la elegida se llena de su color con tinta, se hunde y marca el aro con ✓ (el color nunca va solo)", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    const label = optionLabel("Guatemala");
    expect(classTokens(label)).toEqual(
      expect.arrayContaining(["group", "has-[:checked]:bg-(--option-color)", "has-[:checked]:text-ink", "has-[:checked]:border-edge", "has-[:checked]:translate-y-1"]),
    );
    expect(classTokens(label.querySelector("[data-letter]")!)).toEqual(
      expect.arrayContaining(["group-has-[:checked]:bg-ink", "group-has-[:checked]:text-(--option-color)"]),
    );
    const ring = label.querySelector("[data-ring]")!;
    expect(ring.getAttribute("aria-hidden")).toBe("true");
    expect(classTokens(ring)).toEqual(expect.arrayContaining(["size-7", "shrink-0", "border-line-strong", "group-has-[:checked]:bg-ink"]));
    expect(classTokens(ring.querySelector("svg")!)).toContain("motion-safe:group-has-[:checked]:animate-stamp");
  });
  it("cada opción entra con motion-safe:animate-drop-in y motion-safe:stagger, con --i = su índice", () => {
    const { container } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    for (const [i, name] of ["Antigua", "Guatemala"].entries()) {
      const label = optionLabel(name);
      expect(classTokens(label)).toEqual(expect.arrayContaining(["motion-safe:animate-drop-in", "motion-safe:stagger"]));
      expect(label.style.getPropertyValue("--i")).toBe(String(i));
    }
    // Ninguna animación ni transición sin el prefijo motion-safe: (el tope de 4 lo pone la utilidad stagger).
    const moving = [...container.querySelectorAll("*")].flatMap(classTokens).filter((c) => /(^|:)(animate-|transition|duration-|ease-|stagger)/.test(c));
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((c) => !c.startsWith("motion-safe:"))).toEqual([]);
  });
  it("un rótulo de 80 caracteres sin espacios parte la línea sin empujar el aro", () => {
    const long = "x".repeat(80);
    const wide = { ...(activity as object), config: { options: [{ id: "a", label: long }, { id: "b", label: "<b>negrita</b>" }], points: 100 } } as never;
    render(<MobileInput activity={wide} disabled={false} onSubmit={vi.fn()} />);
    const text = screen.getByText(long);
    expect(text.tagName).toBe("SPAN");
    expect(classTokens(text)).toEqual(expect.arrayContaining(["min-w-0", "flex-1", "break-words"]));
    const label = text.closest("label")!;
    expect(classTokens(label.querySelector("[data-letter]")!)).toContain("shrink-0");
    expect(classTokens(label.querySelector("[data-ring]")!)).toContain("shrink-0");
    // Ni el fieldset ni su columna crecen con el contenido: sin esto la ficha se ensancha en vez de partir la línea.
    expect(classTokens(label.closest("fieldset")!)).toEqual(expect.arrayContaining(["min-w-0", "grid-cols-1"]));
    // Un rótulo con HTML se pinta como texto.
    expect(screen.getByLabelText("<b>negrita</b>").closest("label")!.querySelector("b")).toBeNull();
  });
  it("«Enviar» va en SubmitBar: fijo mientras no se ha respondido y en flujo después", () => {
    const { container, rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("true");
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(submitBar(container).contains(buttons[0]!)).toBe(true);
    // Un elemento fijo dentro de una rejilla no sale de su fila: el formulario es una columna flex.
    const form = submitBar(container).parentElement!;
    expect(form.tagName).toBe("FORM");
    expect(classTokens(form)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(classTokens(form)).not.toContain("grid");
    rerender(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} answered />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
  });
  it("sin allowUpdate muestra «Solo puedes responder una vez.»", () => {
    const { rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(<MobileInput activity={{ ...(activity as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
});

describe("QuizResults", () => {
  afterEach(cleanup);
  const resultTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  it("marca la correcta con ✓ y «Correcta», y cuenta aciertos", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    const items = screen.getAllByRole("listitem");
    expect(items[1]!.textContent).toContain("✓");
    expect(items[1]!.textContent).toContain("Correcta");
    expect(items[1]!.textContent).toContain("75 %");
    expect(items[0]!.textContent).not.toContain("Correcta");
    expect(screen.getByText("3 de 4 acertaron")).toBeTruthy();
  });
  it("sin veredicto si no hay respuesta propia", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    expect(screen.queryByText("¡Correcto!")).toBeNull();
    expect(screen.queryByText(/La respuesta era/)).toBeNull();
  });
  it("veredicto acertado", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    expect(screen.getByText("¡Correcto!")).toBeTruthy();
  });
  it("veredicto fallado con la etiqueta correcta", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    expect(screen.getByText("La respuesta era Guatemala")).toBeTruthy();
  });
  it("sin respuestas: igual muestra las opciones con la correcta marcada y «Nadie respondió»", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 0, b: 0 }, 0, 0)} />);
    expect(screen.queryByText("Sin respuestas todavía")).toBeNull();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]!.textContent).toContain("✓");
    expect(items[1]!.textContent).toContain("Correcta");
    expect(items[0]!.textContent).toContain("0 · 0 %");
    expect(container.textContent).not.toContain("NaN");
    expect(screen.getByText("Nadie respondió")).toBeTruthy();
  });
  it("barras del tema: pista de pozo; la correcta en success, las demás en line-strong; numerales y «Correcta» sin mayúsculas forzadas", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(tracks).toHaveLength(2);
    expect(tracks.every((t) => t.className.includes("bg-well") && t.className.includes("h-[1em]") && t.className.includes("p-[0.12em]"))).toBe(true);
    expect(bars[1]!.className).toContain("bg-success");
    expect(bars[0]!.className).toContain("bg-line-strong");
    expect(bars[1]!.style.width).toBe("75%");
    expect(bars[0]!.className).toContain("motion-safe:transition-[width]");
    expect(container.innerHTML).not.toMatch(/slate|indigo|uppercase/);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
    expect(screen.getByText("3 de 4 acertaron").className).toContain("numerals");
  });
  it("las barras crecen con las tres clases de «crecer», todas con motion-safe:", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    for (const bar of container.querySelectorAll("[data-bar]")) {
      expect(resultTokens(bar)).toEqual(
        expect.arrayContaining(["motion-safe:transition-[width]", "motion-safe:duration-(--duration-slow)", "motion-safe:ease-standard"]),
      );
      expect(resultTokens(bar).filter((c) => /^(transition|duration)/.test(c))).toEqual([]);
    }
    // Veredicto, «+100», etiquetas y barras: todo lo que se mueve lleva motion-safe:.
    const moving = [...container.querySelectorAll("*")].flatMap(resultTokens).filter((c) => /(^|:)(animate-|transition|duration-|ease-|stagger|\[transition-delay|\[animation-delay)/.test(c));
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((c) => !c.includes("motion-safe:"))).toEqual([]);
  });
  it("quiz revelado, acertó: «¡Correcto!» en role=status, «+100» y la palabra «puntos», etiqueta «Tu respuesta» en la fila elegida y «Correcta» en la correcta; el «✓ » sigue siendo texto aria-hidden", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    const status = screen.getByRole("status");
    expect(status.tagName).toBe("P");
    expect(status.textContent).toBe("¡Correcto!");
    expect(resultTokens(status)).toContain("motion-safe:animate-rise");
    // «+100» y «puntos» van en su bloque, fuera del role=status. «puntos» se comprueba con textContent (regla 7).
    const gain = container.querySelector<HTMLElement>("[data-gain]")!;
    expect(status.contains(gain)).toBe(false);
    expect(gain.textContent).toContain("+100");
    expect(gain.textContent).toContain("puntos");
    const amount = screen.getByText("+100");
    expect(gain.contains(amount)).toBe(true);
    expect(resultTokens(amount)).toEqual(expect.arrayContaining(["numerals", "motion-safe:animate-stamp"]));
    expect(resultTokens(gain)).toContain("text-accent-fg");
    const items = screen.getAllByRole("listitem");
    expect(within(items[1]!).getByText("Tu respuesta")).toBeTruthy();
    expect(within(items[1]!).getByText("Correcta").textContent).toBe("Correcta");
    expect(items[0]!.textContent).not.toContain("Tu respuesta");
    expect(items[0]!.textContent).not.toContain("Correcta");
    // El «✓ » es texto, dentro de un span aria-hidden; el ✕ no aparece si acertó.
    const check = [...items[1]!.querySelectorAll("span[aria-hidden='true']")].find((el) => el.textContent === "✓ ");
    expect(check).toBeTruthy();
    expect(container.textContent).not.toContain("✕");
    // Las teclas de letra son decorativas.
    const keys = [...container.querySelectorAll("[data-letter-key]")];
    expect(keys.map((k) => k.textContent)).toEqual(["A", "B"]);
    for (const key of keys) expect(key.getAttribute("aria-hidden")).toBe("true");
    expect(resultTokens(keys[1]!)).toEqual(expect.arrayContaining(["bg-success", "text-on-success"]));
  });
  it("quiz revelado, falló: «La respuesta era …» sin clases de danger en el titular", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    const status = screen.getByRole("status");
    expect(status.tagName).toBe("P");
    expect(status.textContent).toBe("La respuesta era Guatemala");
    expect(status.className).not.toMatch(/danger/);
    expect(resultTokens(status)).toContain("motion-safe:animate-rise");
    // Sin puntos ganados.
    expect(container.querySelector("[data-gain]")).toBeNull();
    expect(container.textContent).not.toContain("+100");
    // La fila elegida lleva «Tu respuesta» y el ✕ (el color nunca va solo); la correcta, «Correcta».
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]!).getByText("Tu respuesta")).toBeTruthy();
    expect(items[0]!.textContent).toContain("✕");
    expect(items[0]!.textContent).not.toContain("Correcta");
    expect(within(items[1]!).getByText("Correcta")).toBeTruthy();
    expect(items[1]!.textContent).not.toContain("Tu respuesta");
    const cross = [...items[0]!.querySelectorAll("span[aria-hidden='true']")].find((el) => el.textContent === "✕ ");
    expect(cross).toBeTruthy();
  });
  it("sin puntos en la configuración (documento antiguo) o con 0 puntos no pinta «+N»", () => {
    const noPoints = { ...(activity as object), config: { options: [{ id: "a", label: "Antigua" }, { id: "b", label: "Guatemala" }] } } as never;
    const { container, rerender } = render(<QuizResults activity={noPoints} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    expect(screen.getByRole("status").textContent).toBe("¡Correcto!");
    expect(container.querySelector("[data-gain]")).toBeNull();
    const zero = { ...(activity as object), config: { options: [{ id: "a", label: "Antigua" }, { id: "b", label: "Guatemala" }], points: 0 } } as never;
    rerender(<QuizResults activity={zero} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    expect(container.querySelector("[data-gain]")).toBeNull();
  });
  it("sin respuesta propia (proyector, panel) no hay veredicto, ni «+N», ni «Tu respuesta»", () => {
    const { container } = render(<QuizResults stage activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("[data-gain]")).toBeNull();
    expect(container.textContent).not.toContain("Tu respuesta");
    expect(resultTokens(screen.getByText("3 · 75 %"))).toContain("text-[1.42em]");
    // En el proyector «Correcta» va junto al rótulo, dentro de su elemento; el rótulo y su «conteo · %» cuelgan de
    // la misma fila (como localiza las filas tests/e2e/flujo.spec.ts).
    const correct = screen.getByText("Guatemala");
    expect(correct.contains(screen.getByText("Correcta"))).toBe(true);
    expect(correct.parentElement!.tagName).toBe("LI");
    expect(correct.parentElement!.contains(screen.getByText("3 · 75 %"))).toBe(true);
  });
  it("en el teléfono «✓ Correcta» va en la línea del rótulo, antes de «conteo · %» (V-herramientas-19)", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    const correct = screen.getByText("Guatemala");
    expect(correct.contains(screen.getByText("Correcta"))).toBe(true);
    expect(screen.getByText("Antigua").contains(screen.getByText("Tu respuesta"))).toBe(true);
    expect(correct.parentElement!.tagName).toBe("LI");
  });
  it("con un rótulo largo correcto, «✓ Correcta» sigue dentro del elemento del rótulo, en el teléfono y en el panel (V-herramientas-19)", () => {
    const long = "Describir la situación sin tus datos";
    const wide = { ...(activity as object), config: { options: [{ id: "a", label: "Antigua" }, { id: "b", label: long }], points: 100 } } as never;
    // teléfono (con respuesta propia)
    const phone = render(<QuizResults activity={wide} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    expect(screen.getByText(long).contains(screen.getByText("Correcta"))).toBe(true);
    expect(screen.getByText(long).parentElement!.tagName).toBe("LI");
    phone.unmount();
    // panel (sin respuesta propia, sin `stage`)
    render(<QuizResults activity={wide} results={res({ a: 1, b: 3 }, 4, 3)} />);
    expect(screen.getByText(long).contains(screen.getByText("Correcta"))).toBe(true);
  });
  it("un rótulo largo sin espacios parte la línea, y un rótulo con HTML se pinta como texto", () => {
    const long = "x".repeat(80);
    const wide = { ...(activity as object), config: { options: [{ id: "a", label: long }, { id: "b", label: "<b>negrita</b>" }], points: 100 } } as never;
    const { container } = render(<QuizResults activity={wide} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    expect(resultTokens(screen.getByText(long))).toEqual(expect.arrayContaining(["min-w-0", "wrap-anywhere"]));
    expect(screen.getByRole("status").textContent).toBe("La respuesta era <b>negrita</b>");
    expect(container.querySelector("b")).toBeNull();
  });
});
