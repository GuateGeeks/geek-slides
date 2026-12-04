// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
