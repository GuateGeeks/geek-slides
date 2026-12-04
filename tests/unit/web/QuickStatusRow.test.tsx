// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { QuickStatusValue } from "@geek-slides/shared";

/*
 * Fila «Avisar al presentador» (spec 10.4). El emisor y la lectura del nodo propio (A4b) se simulan: `own` es
 * lo que hay en el servidor, que es lo que cuenta el panel.
 */

type Node = { s: QuickStatusValue; h: number; v: number };
type Sender = { set: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
const senders: Sender[] = [];
let own: Node | null = null;
const createQuickStatusSender = vi.fn((_sessionId: string, _uid: string) => {
  const sender: Sender = { set: vi.fn(), stop: vi.fn(), cancel: vi.fn() };
  senders.push(sender);
  return sender;
});
const useOwnQuickStatus = vi.fn((_sessionId: string, _uid: string | null) => own);
vi.mock("../../../src/features/participant/quickStatus", () => ({
  createQuickStatusSender: (sessionId: string, uid: string) => createQuickStatusSender(sessionId, uid),
  useOwnQuickStatus: (sessionId: string, uid: string | null) => useOwnQuickStatus(sessionId, uid),
}));

import { QuickStatusRow } from "../../../src/features/participant/QuickStatusRow";

const NAMES = ["Tengo una pregunta", "Me perdí", "Listo"];
const key = (name: string) => screen.getByRole("button", { name });
const pressed = () => NAMES.map((name) => key(name).getAttribute("aria-pressed"));
const row = (h: number, v: number, uid = "u1") => <QuickStatusRow sessionId="s1" uid={uid} h={h} v={v} />;
const last = () => senders[senders.length - 1]!;

beforeEach(() => {
  senders.length = 0;
  own = null;
  createQuickStatusSender.mockClear();
  useOwnQuickStatus.mockClear();
});

afterEach(cleanup);

describe("QuickStatusRow", () => {
  it("grupo «Avisar al presentador» con tres botones aria-pressed=false", () => {
    render(row(2, 0));
    const group = screen.getByRole("group", { name: "Avisar al presentador" });
    expect(group.getAttribute("aria-live")).toBe("off");
    // el rótulo se ve, además de nombrar al grupo
    expect(screen.getByText("Avisar al presentador")).toBeTruthy();
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(NAMES);
    for (const button of buttons) {
      expect(group.contains(button)).toBe(true);
      expect((button as HTMLButtonElement).type).toBe("button");
    }
    expect(pressed()).toEqual(["false", "false", "false"]);
    expect(useOwnQuickStatus).toHaveBeenCalledWith("s1", "u1");
  });

  it("tocar «Me perdí» llama a set('perdido', h, v) y lo deja pulsado; tocarlo otra vez envía 'ninguno'", () => {
    render(row(2, 1));
    fireEvent.click(key("Me perdí"));
    expect(last().set).toHaveBeenCalledTimes(1);
    expect(last().set).toHaveBeenLastCalledWith("perdido", 2, 1);
    expect(pressed()).toEqual(["false", "true", "false"]);

    fireEvent.click(key("Me perdí"));
    expect(last().set).toHaveBeenCalledTimes(2);
    expect(last().set).toHaveBeenLastCalledWith("ninguno", 2, 1);
    expect(pressed()).toEqual(["false", "false", "false"]);

    // solo uno a la vez: el último manda
    fireEvent.click(key("Tengo una pregunta"));
    fireEvent.click(key("Listo"));
    expect(last().set).toHaveBeenLastCalledWith("listo", 2, 1);
    expect(pressed()).toEqual(["false", "false", "true"]);
  });

  it("al cambiar (h, v) ningún botón queda pulsado", () => {
    const { rerender } = render(row(2, 0));
    fireEvent.click(key("Me perdí"));
    expect(pressed()).toEqual(["false", "true", "false"]);
    rerender(row(3, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    rerender(row(2, 1));
    expect(pressed()).toEqual(["false", "false", "false"]);
    // cambiar de slide no escribe nada
    expect(last().set).toHaveBeenCalledTimes(1);
  });

  it("al volver al (h, v) donde se marcó, vuelve a estar pulsado", () => {
    const { rerender } = render(row(2, 0));
    fireEvent.click(key("Me perdí"));
    rerender(row(3, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "true", "false"]);

    // lo mismo cuando ya lo confirmó el servidor: el nodo sigue diciendo (2, 0)
    own = { s: "perdido", h: 2, v: 0 };
    rerender(row(3, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "true", "false"]);

    // marcar otro slide sobrescribe el nodo: el anterior ya no cuenta
    rerender(row(3, 0));
    fireEvent.click(key("Listo"));
    expect(last().set).toHaveBeenLastCalledWith("listo", 3, 0);
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    expect(last().set).toHaveBeenCalledTimes(2);
  });

  it("al montar con un nodo propio de este (h, v) arranca pulsado; si el nodo se borra («Limpiar») se suelta", () => {
    own = { s: "listo", h: 4, v: 0 };
    const { rerender } = render(row(4, 0));
    expect(pressed()).toEqual(["false", "false", "true"]);
    own = null;
    rerender(row(4, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    expect(last().set).not.toHaveBeenCalled();
  });

  it("un nodo propio de otro slide, o con «ninguno», no pulsa nada", () => {
    own = { s: "pregunta", h: 1, v: 0 };
    const { rerender } = render(row(4, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    own = { s: "ninguno", h: 4, v: 0 };
    rerender(row(4, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
  });

  it("«Limpiar» también suelta lo marcado aquí; un eco atrasado del servidor no pisa el último toque", () => {
    const { rerender } = render(row(2, 0));
    fireEvent.click(key("Me perdí"));
    // llega el eco de la escritura y, después, el panel borra todos los nodos
    own = { s: "perdido", h: 2, v: 0 };
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "true", "false"]);
    own = null;
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);

    // toque nuevo mientras el servidor aún dice otra cosa: manda el toque hasta que el servidor lo confirme
    fireEvent.click(key("Me perdí"));
    own = { s: "perdido", h: 2, v: 0 };
    rerender(row(2, 0));
    fireEvent.click(key("Listo"));
    own = { s: "perdido", h: 2, v: 0 };
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "false", "true"]);
    own = { s: "listo", h: 2, v: 0 };
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "false", "true"]);
  });

  it("«Limpiar» con un toque aún sin escribir cancela lo pendiente del emisor: la tecla no vuelve a marcarse sola", () => {
    own = { s: "perdido", h: 2, v: 0 };
    const { rerender } = render(row(2, 0));
    fireEvent.click(key("Listo"));
    expect(last().set).toHaveBeenLastCalledWith("listo", 2, 0);
    expect(last().cancel).not.toHaveBeenCalled();
    // El panel borra el nodo antes de que salga el «Listo» pendiente.
    own = null;
    rerender(row(2, 0));
    expect(pressed()).toEqual(["false", "false", "false"]);
    expect(last().cancel).toHaveBeenCalledTimes(1);
    expect(last().stop).not.toHaveBeenCalled();
    // Sin toque propio pendiente, un borrado no cancela nada.
    own = { s: "pregunta", h: 2, v: 0 };
    rerender(row(2, 0));
    own = null;
    rerender(row(2, 0));
    expect(last().cancel).toHaveBeenCalledTimes(1);
  });

  it("crea un emisor por (sessionId, uid) y lo detiene al desmontar; lo marcado por otra persona no se hereda", () => {
    const { rerender, unmount } = render(row(2, 0));
    expect(createQuickStatusSender).toHaveBeenCalledTimes(1);
    expect(createQuickStatusSender).toHaveBeenCalledWith("s1", "u1");
    fireEvent.click(key("Listo"));
    rerender(row(2, 0, "u2"));
    expect(createQuickStatusSender).toHaveBeenCalledTimes(2);
    expect(createQuickStatusSender).toHaveBeenLastCalledWith("s1", "u2");
    expect(senders[0]!.stop).toHaveBeenCalledTimes(1);
    expect(pressed()).toEqual(["false", "false", "false"]);
    unmount();
    expect(senders[1]!.stop).toHaveBeenCalledTimes(1);
  });

  it("teclas quietas de 48 px con foco visible; la activa pasa a accent con tinta y queda hundida", () => {
    render(row(2, 0));
    for (const name of NAMES) {
      const classes = key(name).className.split(" ");
      for (const c of [
        "min-h-12", "bg-surface-2", "text-fg", "border-line-strong", "focus-visible:focus-ring",
        "aria-pressed:bg-accent", "aria-pressed:text-on-accent", "aria-pressed:border-edge", "aria-pressed:translate-y-1",
        // con colores forzados el relleno se pierde: la activa toma el par del sistema Highlight
        "forced-colors:aria-pressed:forced-color-adjust-none", "forced-colors:aria-pressed:bg-[Highlight]", "forced-colors:aria-pressed:text-[HighlightText]",
      ]) {
        expect(classes).toContain(c);
      }
      expect(key(name).className).not.toMatch(/\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|opacity/);
    }
  });

  it("a menos de 380 px las tres teclas van en una sola fila de tres columnas iguales, sin bajar de 48 px de alto", () => {
    render(row(2, 0));
    const keys = NAMES.map(key);
    const line = keys[0]!.parentElement!;
    const lineClasses = line.className.split(" ");
    // en pantallas anchas siguen fluyendo; por debajo de 380 px, rejilla de tres columnas iguales («Listo» no baja solo)
    expect(lineClasses).toEqual(expect.arrayContaining(["flex", "flex-wrap", "max-[380px]:grid", "max-[380px]:grid-cols-3"]));
    for (const k of keys) {
      expect(k.parentElement).toBe(line);
      const classes = k.className.split(" ");
      // menos relleno lateral y texto en dos líneas si hace falta; el alto táctil no cambia
      expect(classes).toEqual(expect.arrayContaining(["min-h-12", "max-[380px]:px-1.5", "max-[380px]:leading-[1.1]"]));
      expect(k.className).not.toMatch(/max-\[380px\]:min-h-/);
    }
  });
});
