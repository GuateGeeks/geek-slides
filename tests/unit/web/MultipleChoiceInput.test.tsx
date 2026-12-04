// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileInput } from "../../../src/interactions/multiple-choice/MobileInput";
import { seriesColor } from "../../../src/interactions/charts/palette";

const NAMES = ["Educación", "Trabajo", "Creatividad"];
const act = (config: { multiple?: boolean; minSelections?: number; maxSelections?: number; labels?: string[] } = {}, extra: object = {}) =>
  ({
    id: "m1",
    type: "multiple-choice",
    prompt: "Selecciona una respuesta",
    config: {
      options: (config.labels ?? NAMES).map((label, i) => ({ id: `o${i}`, label })),
      multiple: config.multiple ?? false,
      minSelections: config.minSelections ?? 1,
      maxSelections: config.maxSelections ?? 1,
    },
    resultMode: "bar-chart",
    ...extra,
  }) as never;

const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
const optionLabel = (name: string) => screen.getByLabelText(name).closest("label")!;
const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;
const sendButton = () => screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;

describe("multiple-choice MobileInput", () => {
  afterEach(cleanup);

  it("una sola respuesta: radios en un fieldset con la pregunta; envía la última elegida", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act()} disabled={false} onSubmit={onSubmit} />);
    expect(screen.getByRole("group", { name: "Selecciona una respuesta" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Educación"));
    fireEvent.click(screen.getByLabelText("Trabajo"));
    expect((screen.getByLabelText("Educación") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(sendButton());
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["o1"] });
  });
  it("tras recargar parte de lo enviado (own): las opciones enviadas se ven marcadas y se pueden cambiar", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act({ multiple: true, minSelections: 1, maxSelections: 3 })} disabled={false} onSubmit={onSubmit} own={{ optionIds: ["o0", "o2", "otra"] }} answered />);
    expect(screen.getAllByRole("checkbox").map((c) => (c as HTMLInputElement).checked)).toEqual([true, false, true]);
    fireEvent.click(screen.getByLabelText("Creatividad"));
    fireEvent.click(sendButton());
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["o0"] });
  });
  it("varias respuestas: casillas; «Enviar» solo entre minSelections y maxSelections", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act({ multiple: true, minSelections: 2, maxSelections: 2 })} disabled={false} onSubmit={onSubmit} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    fireEvent.click(screen.getByLabelText("Creatividad"));
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Educación"));
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("Trabajo"));
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Creatividad"));
    fireEvent.click(sendButton());
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["o0", "o1"] });
  });
  it("no envía si está deshabilitado", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act()} disabled onSubmit={onSubmit} />);
    fireEvent.click(screen.getByLabelText("Trabajo"));
    expect(sendButton().disabled).toBe(true);
    fireEvent.submit(sendButton().closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("deshabilitada (enviando, sin conexión o ya respondida sin cambios), las opciones también se bloquean: lo marcado no cambia", async () => {
    const { rerender } = render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByLabelText("Trabajo"));
    expect((screen.getByLabelText("Trabajo") as HTMLInputElement).checked).toBe(true);
    // Se pulsa «Enviar»: mientras dura el envío (y después, si no admite cambios) tocar otra no la marca.
    rerender(<MobileInput activity={act()} disabled onSubmit={vi.fn()} answered />);
    const group = screen.getByRole("group", { name: "Selecciona una respuesta" }) as HTMLFieldSetElement;
    expect(group.disabled).toBe(true);
    // Toque realista (user-event respeta los controles deshabilitados; un clic sintético no).
    await userEvent.setup().click(screen.getByLabelText("Creatividad"));
    expect((screen.getByLabelText("Creatividad") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Trabajo") as HTMLInputElement).checked).toBe(true);
    // La ficha deja de parecer pulsable.
    expect(classTokens(optionLabel("Creatividad"))).toContain("has-[:disabled]:cursor-default");
    // Y la barra de «Enviar» queda fuera del grupo bloqueado.
    expect(group.contains(sendButton())).toBe(false);
  });

  it("el label de cada opción solo contiene su rótulo; la letra es un span vacío aria-hidden con data-letter", () => {
    render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    for (const [i, name] of NAMES.entries()) {
      const label = optionLabel(name);
      expect(label.textContent).toBe(name);
      const letter = label.querySelector(`[data-letter='${"ABC"[i]}']`)!;
      expect(letter.tagName).toBe("SPAN");
      expect(letter.textContent).toBe("");
      expect(letter.getAttribute("aria-hidden")).toBe("true");
      expect(classTokens(letter)).toContain("before:content-[attr(data-letter)]");
      // El aro y el ✓ son dibujo: sin texto y fuera del árbol de accesibilidad.
      expect(label.querySelectorAll("svg").length).toBeGreaterThan(0);
      for (const svg of label.querySelectorAll("svg")) expect(svg.closest("[aria-hidden='true']")).toBeTruthy();
      expect(label.querySelectorAll("input")).toHaveLength(1);
    }
  });
  it("veinte opciones: letras de la A a la T y el color de serie vuelve a empezar en la novena", () => {
    const labels = Array.from({ length: 20 }, (_, i) => `Opción ${i + 1}`);
    render(<MobileInput activity={act({ labels })} disabled={false} onSubmit={vi.fn()} />);
    expect(optionLabel("Opción 20").querySelector("[data-letter='T']")).toBeTruthy();
    expect(optionLabel("Opción 9").style.getPropertyValue("--option-color")).toBe(seriesColor(0));
  });
  it("el input nativo cubre la ficha entera sin verse: recibe el toque directamente (no va recortado como sr-only)", () => {
    render(<MobileInput activity={act({ multiple: true, maxSelections: 3 })} disabled={false} onSubmit={vi.fn()} />);
    const input = screen.getByLabelText("Educación") as HTMLInputElement;
    expect(classTokens(input)).toEqual(expect.arrayContaining(["absolute", "inset-0", "size-full", "opacity-0"]));
    expect(classTokens(input)).not.toContain("sr-only");
    expect(classTokens(optionLabel("Educación"))).toContain("relative");
    fireEvent.click(input);
    expect(input.checked).toBe(true);
  });
  it("cada opción lleva su color de serie en --option-color y mide al menos 66 px", () => {
    render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    for (const [i, name] of NAMES.entries()) {
      const label = optionLabel(name);
      expect(label.style.getPropertyValue("--option-color")).toBe(seriesColor(i));
      expect(classTokens(label)).toContain("min-h-[66px]");
      expect(classTokens(label.querySelector("[data-letter]")!)).toContain("bg-(--option-color)");
    }
  });
  it("la elegida se llena de su color con tinta, se hunde y marca el aro con ✓; el foco es un contorno real", () => {
    render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    const label = optionLabel("Trabajo");
    expect(classTokens(label)).toEqual(
      expect.arrayContaining([
        "group",
        "has-[:checked]:bg-(--option-color)",
        "has-[:checked]:text-ink",
        "has-[:checked]:border-edge",
        "has-[:checked]:translate-y-1",
        "has-[:focus-visible]:focus-ring",
      ]),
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
    const { container } = render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    for (const [i, name] of NAMES.entries()) {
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
    render(<MobileInput activity={act({ labels: [long, "<b>negrita</b>"] })} disabled={false} onSubmit={vi.fn()} />);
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
    const { container, rerender } = render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("true");
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(submitBar(container).contains(buttons[0]!)).toBe(true);
    // Un elemento fijo dentro de una rejilla no sale de su fila: el formulario es una columna flex.
    const form = submitBar(container).parentElement!;
    expect(form.tagName).toBe("FORM");
    expect(classTokens(form)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(classTokens(form)).not.toContain("grid");
    rerender(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} answered />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
  });
  it("sin allowUpdate muestra «Solo puedes responder una vez.»", () => {
    const { rerender } = render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(<MobileInput activity={act({}, { allowUpdate: true })} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
});
