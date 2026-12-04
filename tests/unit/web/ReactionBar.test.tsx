// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * Barra de reacciones del teléfono (spec 10.3). El emisor de A4b se simula: aquí solo se comprueba qué se le
 * pide y qué enseña la barra mientras dura el segundo de espera.
 */

type Sender = { send: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
const senders: Sender[] = [];
let accept = true;
const createReactionSender = vi.fn((_sessionId: string, _uid: string) => {
  const sender: Sender = { send: vi.fn(() => accept), stop: vi.fn() };
  senders.push(sender);
  return sender;
});
vi.mock("../../../src/features/participant/reactions", () => ({
  createReactionSender: (sessionId: string, uid: string) => createReactionSender(sessionId, uid),
}));

import { ReactionBar } from "../../../src/features/participant/ReactionBar";
import { REACTION_COOLDOWN_MS, REACTIONS } from "../../../src/lib/live";

const NAMES = ["Aplauso", "Me encanta", "Me da risa", "Me sorprende", "Buenísimo"].map((label) => `Enviar reacción: ${label}`);
const keys = () => screen.getAllByRole("button");
const last = () => senders[senders.length - 1]!;

beforeEach(() => {
  vi.useFakeTimers();
  senders.length = 0;
  accept = true;
  createReactionSender.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ReactionBar", () => {
  it("nav «Reacciones» con cinco botones nombrados y el emoji aria-hidden", () => {
    render(<ReactionBar sessionId="s1" uid="u1" />);
    const nav = screen.getByRole("navigation", { name: "Reacciones" });
    // está dentro de la región viva de la página: no debe leerse cada vez que aparece
    expect(nav.getAttribute("aria-live")).toBe("off");
    expect(keys().map((key) => key.getAttribute("aria-label"))).toEqual(NAMES);
    keys().forEach((key, i) => {
      expect(nav.contains(key)).toBe(true);
      expect((key as HTMLButtonElement).type).toBe("button");
      // el nombre es texto; el emoji, decoración
      const emoji = key.querySelector('[aria-hidden="true"]');
      expect(emoji?.textContent).toBe(REACTIONS[i]!.emoji);
      expect(key.textContent).toBe(REACTIONS[i]!.emoji);
      expect(key.getAttribute("aria-disabled")).toBe("false");
    });
  });

  it("un toque llama a send(índice); durante 1000 ms las cinco teclas llevan aria-disabled y no el atributo disabled, y un toque se ignora", () => {
    render(<ReactionBar sessionId="s1" uid="u1" />);
    fireEvent.click(screen.getByRole("button", { name: NAMES[3] }));
    expect(last().send).toHaveBeenCalledTimes(1);
    expect(last().send).toHaveBeenCalledWith(3);
    for (const key of keys()) {
      expect(key.getAttribute("aria-disabled")).toBe("true");
      // sin `disabled`: la tecla no pierde el foco del teclado
      expect(key.hasAttribute("disabled")).toBe(false);
    }
    // el toque propio se ve en el acto: el emoji de esa tecla, y solo ese, se estampa
    expect(keys().map((key) => key.querySelector('[aria-hidden="true"]')!.className.includes("motion-safe:animate-stamp"))).toEqual([
      false, false, false, true, false,
    ]);

    fireEvent.click(screen.getByRole("button", { name: NAMES[0] }));
    act(() => vi.advanceTimersByTime(REACTION_COOLDOWN_MS - 1));
    fireEvent.click(screen.getByRole("button", { name: NAMES[4] }));
    expect(last().send).toHaveBeenCalledTimes(1);
    expect(keys().every((key) => key.getAttribute("aria-disabled") === "true")).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(keys().every((key) => key.getAttribute("aria-disabled") === "false")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: NAMES[0] }));
    expect(last().send).toHaveBeenCalledTimes(2);
    expect(last().send).toHaveBeenLastCalledWith(0);
    expect(REACTION_COOLDOWN_MS).toBe(1000);
  });

  it("un toque que el emisor descarta (sin conexión) no abre la espera", () => {
    accept = false;
    render(<ReactionBar sessionId="s1" uid="u1" />);
    fireEvent.click(screen.getByRole("button", { name: NAMES[1] }));
    expect(last().send).toHaveBeenCalledWith(1);
    expect(keys().every((key) => key.getAttribute("aria-disabled") === "false")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("crea un emisor por (sessionId, uid) y lo detiene al desmontar", () => {
    const { rerender, unmount } = render(<ReactionBar sessionId="s1" uid="u1" />);
    expect(createReactionSender).toHaveBeenCalledTimes(1);
    expect(createReactionSender).toHaveBeenCalledWith("s1", "u1");
    // otro pintado con las mismas llaves no crea otro
    rerender(<ReactionBar sessionId="s1" uid="u1" />);
    expect(createReactionSender).toHaveBeenCalledTimes(1);

    rerender(<ReactionBar sessionId="s1" uid="u2" />);
    expect(createReactionSender).toHaveBeenCalledTimes(2);
    expect(createReactionSender).toHaveBeenLastCalledWith("s1", "u2");
    expect(senders[0]!.stop).toHaveBeenCalledTimes(1);
    expect(senders[1]!.stop).not.toHaveBeenCalled();

    // con la espera en curso: al desmontar no queda ningún temporizador
    fireEvent.click(screen.getByRole("button", { name: NAMES[2] }));
    expect(senders[1]!.send).toHaveBeenCalledWith(2);
    unmount();
    expect(senders[1]!.stop).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("teclas de 56 × 48 px con foco visible, sin clases de la paleta por defecto; la barra va pegada abajo", () => {
    render(<ReactionBar sessionId="s1" uid="u1" />);
    const nav = screen.getByRole("navigation", { name: "Reacciones" });
    for (const c of ["sticky", "bottom-0", "bg-surface", "gap-3"]) expect(nav.className.split(" ")).toContain(c);
    // Con letra grande o zoom (menos de 360 px CSS) las teclas bajan a una segunda fila centrada en vez de salirse
    // por los dos lados: la primera tecla siempre se alcanza y no hay desplazamiento lateral.
    expect(nav.className.split(" ")).toEqual(expect.arrayContaining(["flex", "flex-wrap", "justify-center"]));
    for (const key of keys()) {
      const classes = key.className.split(" ");
      for (const c of ["h-12", "w-14", "focus-visible:focus-ring", "active:translate-y-(--drop-sm)"]) expect(classes).toContain(c);
      expect(key.className).not.toMatch(/\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|opacity/);
    }
  });
});
