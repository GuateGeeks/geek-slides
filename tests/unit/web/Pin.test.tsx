// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
});
