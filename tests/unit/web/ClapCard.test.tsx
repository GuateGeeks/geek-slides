// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CheerState } from "@geek-slides/shared";
import { REDUCED_MOTION_QUERY, installMatchMedia } from "../helpers/domShims";

/*
 * Tarjeta del aplauso del teléfono (spec 10.5). Se simulan el reloj de servidor (A4a) y el emisor de aplausos
 * (A4b): aquí se comprueba el marcado, los segundos que quedan y cuántos emisores viven.
 */

let serverMs = 0;
vi.mock("../../../src/lib/serverClock", () => ({ serverNow: () => serverMs }));

type Sender = { tap: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
const senders: Sender[] = [];
const createClapSender = vi.fn((_sessionId: string, _uid: string, _cheerId: number) => {
  const sender: Sender = { tap: vi.fn(), stop: vi.fn() };
  senders.push(sender);
  return sender;
});
vi.mock("../../../src/features/participant/claps", () => ({
  createClapSender: (sessionId: string, uid: string, cheerId: number) => createClapSender(sessionId, uid, cheerId),
}));

import { ClapCard } from "../../../src/features/participant/ClapCard";

const CHEER: CheerState = { id: 7, endsAtMs: 16_400, totalSec: 10 };
const card = (cheer: CheerState = CHEER, uid = "u1") => <ClapCard sessionId="s1" uid={uid} cheer={cheer} />;

beforeEach(() => {
  vi.useFakeTimers();
  serverMs = 10_000;
  senders.length = 0;
  createClapSender.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ClapCard", () => {
  it("al empezar cada ronda la tarjeta se trae a la vista (bajo la cabecera fija); otra instantánea de la misma ronda no desplaza", () => {
    const scroll = vi.fn();
    const previous = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, writable: true, value: scroll });
    let media: { restore(): void } | null = null;
    try {
      const { rerender } = render(card());
      const button = screen.getByRole("button", { name: "Aplaudir" });
      const root = button.closest<HTMLElement>('[aria-live="off"]')!;
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll.mock.contexts[0]).toBe(root);
      expect(scroll.mock.calls[0]).toEqual([{ block: "start", behavior: "smooth" }]);
      // el margen de desplazamiento deja la tarjeta bajo la cabecera fija
      expect(root.className.split(" ")).toContain("scroll-mt-20");
      // «Terminar ahora» cambia endsAtMs, no la ronda: no vuelve a desplazar
      rerender(card({ ...CHEER, endsAtMs: 12_000 }));
      expect(scroll).toHaveBeenCalledTimes(1);
      // ronda nueva: otra vez, y con movimiento reducido sin animación
      media = installMatchMedia({ [REDUCED_MOTION_QUERY]: true });
      rerender(card({ ...CHEER, id: 8 }));
      expect(scroll).toHaveBeenCalledTimes(2);
      expect(scroll.mock.calls[1]).toEqual([{ block: "start", behavior: "auto" }]);
    } finally {
      media?.restore();
      if (previous) Object.defineProperty(Element.prototype, "scrollIntoView", previous);
      else Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
  });

  it("botón «Aplaudir» con «¡Aplaude!» y «Quedan 7 s» en un solo nodo con numerals", () => {
    render(card());
    const button = screen.getByRole("button", { name: "Aplaudir" }) as HTMLButtonElement;
    expect(button.type).toBe("button");
    // el emoji es decoración; el nombre va en texto
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe("👏");
    expect(button.textContent).toBe("👏");
    expect(screen.getByText("¡Aplaude!")).toBeTruthy();

    // 6.4 s → Math.ceil → 7
    const left = screen.getByText("Quedan 7 s");
    expect(left.className.split(" ")).toContain("numerals");
    expect(left.childNodes).toHaveLength(1);
    expect(left.firstChild?.nodeType).toBe(Node.TEXT_NODE);

    // sigue al reloj de servidor, no al del dispositivo
    serverMs = 11_000;
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByText("Quedan 6 s").childNodes).toHaveLength(1);
    serverMs = 16_399;
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByText("Quedan 1 s")).toBeTruthy();
    // nunca baja de cero
    serverMs = 20_000;
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByText("Quedan 0 s")).toBeTruthy();
  });

  it("cada toque llama a tap(); un emisor por cheer.id, detenido al cambiar o desmontar", () => {
    const { rerender, unmount } = render(card());
    expect(createClapSender).toHaveBeenCalledTimes(1);
    expect(createClapSender).toHaveBeenCalledWith("s1", "u1", 7);
    const button = screen.getByRole("button", { name: "Aplaudir" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(senders[0]!.tap).toHaveBeenCalledTimes(3);

    // «Terminar ahora» cambia `endsAtMs`, no la ronda: el emisor es el mismo
    rerender(card({ ...CHEER, endsAtMs: 12_000 }));
    act(() => vi.advanceTimersByTime(1000));
    expect(createClapSender).toHaveBeenCalledTimes(1);
    expect(senders[0]!.stop).not.toHaveBeenCalled();

    // otra ronda: emisor nuevo y el anterior detenido
    rerender(card({ id: 9, endsAtMs: 30_000, totalSec: 20 }));
    expect(createClapSender).toHaveBeenCalledTimes(2);
    expect(createClapSender).toHaveBeenLastCalledWith("s1", "u1", 9);
    expect(senders[0]!.stop).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Aplaudir" }));
    expect(senders[0]!.tap).toHaveBeenCalledTimes(3);
    expect(senders[1]!.tap).toHaveBeenCalledTimes(1);

    unmount();
    expect(senders[1]!.stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("no hay role=timer ni «¡Tiempo!» y la tarjeta lleva aria-live=off", () => {
    serverMs = 20_000;
    const { container } = render(card());
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.textContent).not.toContain("¡Tiempo!");
    const root = container.firstElementChild!;
    expect(root.getAttribute("aria-live")).toBe("off");
    expect(root.contains(screen.getByRole("button", { name: "Aplaudir" }))).toBe(true);
    expect(root.contains(screen.getByText("Quedan 0 s"))).toBe(true);
  });

  it("la fila de Geeky que entrega la página va sobre el botón; sin ella no queda hueco", () => {
    const { container, rerender } = render(<ClapCard sessionId="s1" uid="u1" cheer={CHEER} mascot={<span data-mascot="">Geeky</span>} />);
    const mascot = container.querySelector("[data-mascot]")!;
    const button = screen.getByRole("button", { name: "Aplaudir" });
    expect(mascot.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.contains(mascot)).toBe(false);
    rerender(card());
    expect(container.querySelector("[data-mascot]")).toBeNull();
    expect(container.firstElementChild!.firstElementChild).toBe(screen.getByRole("button", { name: "Aplaudir" }));
  });

  it("botón redondo de min(72vw, 18rem) en primary con recorrido y foco visible, sin clases de la paleta por defecto", () => {
    render(card());
    const button = screen.getByRole("button", { name: "Aplaudir" });
    const classes = button.className.split(" ");
    for (const c of ["size-[min(72vw,18rem)]", "rounded-full", "bg-primary", "text-on-primary", "border-edge", "focus-visible:focus-ring", "active:shadow-none"]) {
      expect(classes).toContain(c);
    }
    expect(button.className).not.toMatch(/\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|opacity/);
  });
});
