// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileInput } from "../../../src/interactions/pin/MobileInput";
import { PinResults } from "../../../src/interactions/pin/PinResults";

const config = { xMinLabel: "Poco", xMaxLabel: "Mucho", yMinLabel: "Fácil", yMaxLabel: "Difícil", imageUrl: null };
const activity = { id: "p1", type: "pin", prompt: "¿Dónde estás?", config, resultMode: "scatter" } as never;
const withImage = { ...(activity as object), config: { ...config, imageUrl: "https://example.com/m.png" } } as never;
const res = (points: { x: number; y: number }[], respondents = points.length) => ({ type: "pin", respondents, points }) as never;

beforeEach(() => {
  Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 200, width: 200, height: 200, right: 300, bottom: 400, x: 100, y: 200, toJSON() {} }) as DOMRect;
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => true);
  Element.prototype.releasePointerCapture = vi.fn();
});
afterEach(cleanup);

const plane = () => screen.getByRole("application", { name: "¿Dónde estás?" });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Enviar" }));

describe("Pin MobileInput", () => {
  it("Enviar está deshabilitado hasta colocar el pin", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("clic en el centro envía {x:0.5,y:0.5}", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    fireEvent.pointerDown(plane(), { clientX: 200, clientY: 300, pointerId: 1 });
    send();
    expect(onSubmit).toHaveBeenCalledWith({ x: 0.5, y: 0.5 });
  });
  it("y crece hacia arriba y se limita a 0–1; arrastrar mueve el pin", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    fireEvent.pointerDown(plane(), { clientX: 250, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(plane(), { clientX: 999, clientY: 999, pointerId: 1 });
    send();
    expect(onSubmit).toHaveBeenLastCalledWith({ x: 1, y: 0 });
    fireEvent.pointerMove(plane(), { clientX: 150, clientY: 250, pointerId: 1 });
    send();
    expect(onSubmit).toHaveBeenLastCalledWith({ x: 0.25, y: 0.75 });
  });
  it("sin captura de puntero, mover no cambia el pin", () => {
    Element.prototype.hasPointerCapture = vi.fn(() => false);
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    fireEvent.pointerMove(plane(), { clientX: 150, clientY: 250, pointerId: 1 });
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("flecha derecha desde el centro envía x: 0.55; la primera flecha coloca el pin en el centro", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    fireEvent.keyDown(plane(), { key: "ArrowRight" });
    send();
    expect(onSubmit).toHaveBeenLastCalledWith({ x: 0.55, y: 0.5 });
    fireEvent.keyDown(plane(), { key: "ArrowUp" });
    send();
    expect(onSubmit).toHaveBeenLastCalledWith({ x: 0.55, y: 0.55 });
    for (let i = 0; i < 30; i++) fireEvent.keyDown(plane(), { key: "ArrowLeft" });
    send();
    expect(onSubmit).toHaveBeenLastCalledWith({ x: 0, y: 0.55 });
  });
  it("las flechas desde un pin colocado con clic mueven 0.05", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    fireEvent.pointerDown(plane(), { clientX: 200, clientY: 300, pointerId: 1 });
    fireEvent.keyDown(plane(), { key: "ArrowDown" });
    send();
    expect(onSubmit).toHaveBeenCalledWith({ x: 0.5, y: 0.45 });
  });
  it("los controles deslizantes ocultos llevan los rótulos de los ejes y mueven el pin", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    const x = screen.getByLabelText("Poco ↔ Mucho") as HTMLInputElement;
    const y = screen.getByLabelText("Fácil ↔ Difícil") as HTMLInputElement;
    expect([x.type, x.min, x.max, x.step]).toEqual(["range", "0", "1", "0.05"]);
    expect(x.className).toContain("sr-only");
    fireEvent.change(x, { target: { value: "0.25" } });
    fireEvent.change(y, { target: { value: "0.8" } });
    send();
    expect(onSubmit).toHaveBeenCalledWith({ x: 0.25, y: 0.8 });
  });
  it("los deslizadores ocultos quedan fuera del flujo de la rejilla (sin hueco antes de «Enviar»)", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    const form = screen.getByRole("button", { name: "Enviar" }).closest("form")!;
    // Todo hijo directo de la rejilla que contenga un deslizador debe ser sr-only (posición absoluta: no ocupa fila ni hueco).
    const rows = [...form.children].filter((el) => el.querySelector("input[type=range]"));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.className.split(/\s+/)).toContain("sr-only");
  });
  it("no envía si está deshabilitado", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled onSubmit={onSubmit} />);
    fireEvent.pointerDown(plane(), { clientX: 200, clientY: 300, pointerId: 1 });
    fireEvent.submit(screen.getByRole("button", { name: "Enviar" }).closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it("el plano usa touch-action none y la imagen va sin alt ni referrer", () => {
    const { container } = render(<MobileInput activity={withImage} disabled={false} onSubmit={vi.fn()} />);
    expect(plane().className).toContain("touch-none");
    const img = container.querySelector("img")!;
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(img.getAttribute("src")).toBe("https://example.com/m.png");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(plane()).toBeTruthy();
  });

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;

  it("el pin es accent con contorno edge y entra con stamp; role=application y la ayuda no cambian", () => {
    const { container } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(container.querySelector("[data-pin]")).toBeNull();
    expect(plane().tabIndex).toBe(0);
    const help = document.getElementById(plane().getAttribute("aria-describedby")!)!;
    expect(help.textContent).toBe("Toca el plano para colocar tu pin. Con teclado, usa las flechas.");
    fireEvent.pointerDown(plane(), { clientX: 200, clientY: 300, pointerId: 1 });
    expect(help.textContent).toBe("Toca o arrastra para mover tu pin. Con teclado, usa las flechas.");
    const pin = container.querySelector<HTMLElement>("[data-pin]")!;
    expect(pin.getAttribute("aria-hidden")).toBe("true");
    expect(plane().contains(pin)).toBe(true);
    // 28 px, amarillo de acento con contorno; sin sombra (ni difusa ni de tecla: el pin no se pulsa).
    expect(classTokens(pin)).toEqual(expect.arrayContaining(["size-7", "rounded-full", "bg-accent", "border-edge", "motion-safe:animate-stamp"]));
    expect(classTokens(pin).filter((c) => /(^|:)shadow/.test(c))).toEqual([]);
    expect([pin.style.left, pin.style.bottom].map(parseFloat)).toEqual([50, 50]);
    // Arrastrar mueve el mismo nodo: el sello no se repite.
    fireEvent.pointerMove(plane(), { clientX: 150, clientY: 250, pointerId: 1 });
    expect(container.querySelector("[data-pin]")).toBe(pin);
    expect([pin.style.left, pin.style.bottom].map(parseFloat)).toEqual([25, 75]);
  });
  it("el plano es un pozo con retícula en line-strong (≥ 3:1 sobre el pozo); el foco se pinta en la caja del plano, que no lo recorta", () => {
    const { container } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    const box = plane().parentElement!;
    expect(classTokens(box)).toEqual(expect.arrayContaining(["bg-well", "border-line-strong", "rounded-key", "has-[:focus-visible]:focus-ring"]));
    const lines = [...box.querySelectorAll<HTMLElement>("[data-axis]")];
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.getAttribute("aria-hidden")).toBe("true");
      // `line` sobre `well` queda en 2.29:1 (escenario) y 1.30:1 (herramienta): la retícula es la única referencia de cuadrante.
      expect(classTokens(line)).toContain("bg-line-strong");
      expect(classTokens(line)).not.toContain("bg-line");
    }
    // Nada del plano se anima ni hereda opacidades de currentColor.
    expect(container.querySelector("form")!.innerHTML).not.toMatch(/current\/|animate-pulse/);
  });
  it("el pin usa SubmitBar fijo, con la tecla grande como las demás entradas", () => {
    const { container, rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("true");
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(submitBar(container).contains(buttons[0]!)).toBe(true);
    expect(classTokens(buttons[0]!)).toContain("min-h-15");
    // Un elemento fijo dentro de una rejilla no sale de su fila: el formulario es una columna flex.
    const form = submitBar(container).parentElement!;
    expect(form.tagName).toBe("FORM");
    expect(classTokens(form)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(classTokens(form)).not.toContain("grid");
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(<MobileInput activity={{ ...(activity as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} answered />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
});

describe("PinResults", () => {
  it("cuenta respuestas y resume por cuadrantes", () => {
    render(<PinResults activity={activity} results={res([{ x: 0.9, y: 0.9 }, { x: 0.5, y: 0.5 }, { x: 0.1, y: 0.9 }, { x: 0.1, y: 0.1 }, { x: 0.7, y: 0.2 }, { x: 0.8, y: 0.1 }])} />);
    expect(screen.getByText("6 respuestas")).toBeTruthy();
    expect(screen.getByText("Arriba a la derecha: 2")).toBeTruthy();
    expect(screen.getByText("Arriba a la izquierda: 1")).toBeTruthy();
    expect(screen.getByText("Abajo a la derecha: 2")).toBeTruthy();
    expect(screen.getByText("Abajo a la izquierda: 1")).toBeTruthy();
  });
  it("singular y sin respuestas", () => {
    const { container } = render(<PinResults activity={activity} results={res([{ x: 0.2, y: 0.2 }])} />);
    expect(screen.getByText("1 respuesta")).toBeTruthy();
    expect(container.querySelectorAll("[data-pin-point]")).toHaveLength(1);
    cleanup();
    render(<PinResults activity={activity} results={res([], 0)} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("otro tipo de resultados no pinta nada", () => {
    const { container } = render(<PinResults activity={activity} results={{ type: "scale", respondents: 0, distribution: {}, mean: null } as never} />);
    expect(container.innerHTML).toBe("");
  });
  it("con stage (proyector) el plano y el resumen van lado a lado, con los mismos textos", () => {
    const { container } = render(<PinResults stage activity={activity} results={res([{ x: 0.9, y: 0.9 }, { x: 0.1, y: 0.1 }])} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("data-layout")).toBe("side");
    expect(root.children).toHaveLength(2);
    expect(root.children[0]!.querySelectorAll("[data-pin-point]")).toHaveLength(2);
    expect(within(root.children[1] as HTMLElement).getByText("2 respuestas")).toBeTruthy();
    expect(within(root.children[1] as HTMLElement).getByRole("list", { name: "Resumen por cuadrantes" })).toBeTruthy();
    expect(screen.getByText("Arriba a la derecha: 1")).toBeTruthy();
  });
});
