// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

let counts = { pregunta: 0, perdido: 2, listo: 1 };
const countsHook = vi.fn();
vi.mock("../../../src/features/presenter/useQuickStatusCounts", () => ({
  useQuickStatusCounts: (...a: unknown[]) => {
    countsHook(...a);
    return counts;
  },
}));
const clearQuickStatus = vi.fn();
const clearLiveNodes = vi.fn();
vi.mock("../../../src/features/presenter/liveCleanup", () => ({
  clearQuickStatus: (...a: unknown[]) => clearQuickStatus(...a),
  clearLiveNodes: (...a: unknown[]) => clearLiveNodes(...a),
}));

import { QuickStatusCounts } from "../../../src/features/presenter/QuickStatusCounts";
import { AppError } from "../../../src/lib/errors";

const onError = vi.fn();
const view = (over: Partial<{ sessionId: string; h: number; v: number; disabled: boolean }> = {}) => (
  <QuickStatusCounts sessionId="S1" h={3} v={1} disabled={false} onError={onError} {...over} />
);
const clearButton = () => screen.getByRole("button", { name: "Limpiar" }) as HTMLButtonElement;

describe("QuickStatusCounts", () => {
  beforeEach(() => {
    counts = { pregunta: 0, perdido: 2, listo: 1 };
    countsHook.mockReset();
    clearQuickStatus.mockReset();
    clearQuickStatus.mockResolvedValue(undefined);
    clearLiveNodes.mockReset();
    onError.mockReset();
  });
  afterEach(cleanup);

  it("lista «Estado de la sala» con tres li numerals de un solo nodo de texto", () => {
    render(view());
    const list = screen.getByRole("list", { name: "Estado de la sala" });
    expect(list.tagName).toBe("UL");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Tengo una pregunta: 0", "Me perdí: 2", "Listo: 1"]);
    for (const li of items) {
      expect(li.className.split(" ")).toContain("numerals");
      expect(li.childNodes.length).toBe(1);
      expect(li.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    }
    // Así los localiza el e2e: por el texto completo del elemento.
    expect(screen.getByText("Me perdí: 2").tagName).toBe("LI");
    expect(screen.getByText("Listo: 1").tagName).toBe("LI");
  });

  it("tres fichas lado a lado con la cifra grande pintada desde data-count; con gente, la ficha se enciende", () => {
    render(view());
    const list = screen.getByRole("list", { name: "Estado de la sala" });
    expect(list.className.split(" ")).toContain("grid-cols-3");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-count"))).toEqual(["0", "2", "1"]);
    for (const li of items) {
      const classes = li.className.split(" ");
      // La cifra es contenido generado con texto alternativo vacío: un lector de pantalla oye solo «Me perdí: 2».
      expect(classes).toContain("before:content-[attr(data-count)_/_'']");
      expect(classes).toContain("before:text-3xl");
    }
    // En cero la ficha queda apagada; con alguien, bloque vivo con tinta.
    expect(items[0]!.className.split(" ")).toEqual(expect.arrayContaining(["bg-surface-2", "text-muted"]));
    for (const li of items.slice(1)) expect(li.className.split(" ")).toEqual(expect.arrayContaining(["bg-accent", "text-on-accent", "border-edge"]));
  });

  it("la cifra se ve una sola vez: la etiqueta visible sale de data-label y el nodo de texto queda fuera de la vista", () => {
    render(view());
    const items = within(screen.getByRole("list", { name: "Estado de la sala" })).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-label"))).toEqual(["Tengo una pregunta", "Me perdí", "Listo"]);
    for (const li of items) {
      const classes = li.className.split(" ");
      // Etiqueta pequeña: contenido generado con texto alternativo vacío (no se lee dos veces).
      expect(classes).toEqual(expect.arrayContaining(["after:content-[attr(data-label)_/_'']", "after:text-sm"]));
      // El nodo de texto («Me perdí: 2») sigue siendo el nombre accesible, pero no se pinta: letra de 1 px desplazada
      // fuera de la ficha, que recorta. Las dos piezas generadas vuelven a la sangría cero.
      expect(classes).toEqual(expect.arrayContaining(["overflow-hidden", "text-[1px]", "indent-[-200vw]", "before:indent-0", "after:indent-0"]));
    }
  });

  it("con gente, la ficha es una isla del escenario: el sol vivo con tinta (no el mostaza de la herramienta)", () => {
    render(view());
    const items = within(screen.getByRole("list", { name: "Estado de la sala" })).getAllByRole("listitem");
    // bg-accent dentro de .theme-dark lee el sol (#ffd23f) y on-accent la tinta, como la tecla pulsada del teléfono.
    expect(items[0]!.className.split(" ")).not.toContain("theme-dark");
    for (const li of items.slice(1)) expect(li.className.split(" ")).toContain("theme-dark");
  });

  it("contraste de la ficha encendida, leído de theme.css: tinta sobre sol ≥ 4.5:1", () => {
    const theme = readFileSync("src/styles/theme.css", "utf8");
    const dark = /(?:^|\n)\.theme-dark\s*\{([^}]*)\}/.exec(theme)![1]!;
    const color = (name: string) => new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, "i").exec(dark)![1]!;
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    expect(ratio(color("on-accent"), color("accent"))).toBeGreaterThanOrEqual(4.5);
  });

  it("los conteos siguen a lo que devuelve el gancho", () => {
    const { rerender } = render(view());
    counts = { pregunta: 12, perdido: 0, listo: 31 };
    rerender(view());
    const items = within(screen.getByRole("list", { name: "Estado de la sala" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Tengo una pregunta: 12", "Me perdí: 0", "Listo: 31"]);
    expect(items.map((li) => li.getAttribute("data-count"))).toEqual(["12", "0", "31"]);
  });

  it("«Limpiar» llama a clearQuickStatus(sessionId) y queda deshabilitado mientras la promesa está pendiente", async () => {
    let finish: () => void = () => undefined;
    clearQuickStatus.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const u = userEvent.setup();
    render(view());
    expect(clearButton().disabled).toBe(false);
    await u.click(clearButton());
    expect(clearQuickStatus).toHaveBeenCalledTimes(1);
    expect(clearQuickStatus).toHaveBeenCalledWith("S1");
    expect(clearButton().disabled).toBe(true);
    // Un segundo toque mientras tanto no borra dos veces.
    await u.click(clearButton());
    expect(clearQuickStatus).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await waitFor(() => expect(clearButton().disabled).toBe(false));
    expect(onError).not.toHaveBeenCalled();
    // El panel no borra nada más desde aquí.
    expect(clearLiveNodes).not.toHaveBeenCalled();
  });

  it("si falla, llama a onError con new AppError('UNAVAILABLE').message", async () => {
    clearQuickStatus.mockRejectedValue(new Error("PERMISSION_DENIED: liveSessions/S1/status"));
    const u = userEvent.setup();
    render(view());
    await u.click(clearButton());
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledWith(new AppError("UNAVAILABLE").message);
    // Se puede volver a intentar.
    await waitFor(() => expect(clearButton().disabled).toBe(false));
  });

  it("un fallo síncrono de clearQuickStatus también llega a onError y no deja el botón bloqueado", async () => {
    clearQuickStatus.mockImplementation(() => {
      throw new Error("sin base de datos");
    });
    const u = userEvent.setup();
    render(view());
    await u.click(clearButton());
    await waitFor(() => expect(onError).toHaveBeenCalledWith(new AppError("UNAVAILABLE").message));
    await waitFor(() => expect(clearButton().disabled).toBe(false));
  });

  it("avisa con onStart al empezar cada intento, para que el panel retire el aviso anterior", async () => {
    const onStart = vi.fn();
    const u = userEvent.setup();
    render(<QuickStatusCounts sessionId="S1" h={0} v={0} disabled={false} onError={onError} onStart={onStart} />);
    expect(onStart).not.toHaveBeenCalled();
    await u.click(clearButton());
    expect(onStart).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(clearButton().disabled).toBe(false));
  });

  it("con disabled, «Limpiar» está deshabilitado y no borra", async () => {
    const u = userEvent.setup();
    render(view({ disabled: true }));
    expect(clearButton().disabled).toBe(true);
    await u.click(clearButton());
    expect(clearQuickStatus).not.toHaveBeenCalled();
  });

  it("pasa (h, v) y active a useQuickStatusCounts y nunca pinta un uid", () => {
    const { container, rerender } = render(view());
    expect(countsHook).toHaveBeenLastCalledWith("S1", 3, 1, true);
    rerender(view({ sessionId: "S2", h: 0, v: 4 }));
    expect(countsHook).toHaveBeenLastCalledWith("S2", 0, 4, true);
    // Deshabilitar «Limpiar» (comando en vuelo) no apaga la escucha.
    rerender(view({ disabled: true }));
    expect(countsHook).toHaveBeenLastCalledWith("S1", 3, 1, true);
    // Solo conteos: la lista no tiene más elementos que las tres etiquetas y ningún atributo con datos de personas.
    expect(container.querySelectorAll("li").length).toBe(3);
    expect(container.textContent).toBe("Tengo una pregunta: 0Me perdí: 2Listo: 1Limpiar");
    for (const el of container.querySelectorAll("*")) {
      for (const attr of el.getAttributeNames()) expect(attr.startsWith("data-uid")).toBe(false);
      expect(el.getAttribute("title")).toBeNull();
    }
  });
});
