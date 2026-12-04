// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ActivityPhase, CheerState, SessionStatus } from "@geek-slides/shared";

let settled = true;
vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now(),
  isServerClockSettled: () => settled,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));

import { MomentsControls } from "../../../src/features/presenter/MomentsControls";

const NOW = 1_700_000_000_000;
const NAMES = ["Aplausómetro 10 s", "Aplausómetro 20 s", "Terminar ahora", "Quitar medidor", "Celebrar"] as const;
const running = (leftMs = 7_000): CheerState => ({ id: 5, endsAtMs: NOW + leftMs, totalSec: 10 });
const finished: CheerState = { id: 5, endsAtMs: NOW - 1_000, totalSec: 10 };

type Props = { cheer: CheerState | null; status: SessionStatus; activityPhase: ActivityPhase; pending: boolean };
const run = vi.fn();
const view = (over: Partial<Props> = {}) => (
  <MomentsControls cheer={null} status="live" activityPhase="none" pending={false} run={run} {...over} />
);
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
/** Nombres de los botones habilitados, en el orden en que se dibujan. */
const enabled = () => NAMES.filter((name) => !button(name).disabled);
/** La línea de estado del medidor: su texto, o `null` si no se dibuja. */
const line = () => document.querySelector("p")?.textContent ?? null;

describe("MomentsControls", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    settled = true;
    run.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("dibuja los cinco botones con su texto exacto, y ninguno más", () => {
    render(view());
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([...NAMES]);
  });

  it("cada botón envía exactamente su comando", () => {
    render(view({ cheer: running() }));
    fireEvent.click(button("Aplausómetro 10 s"));
    expect(run).toHaveBeenLastCalledWith("startCheer", { seconds: 10 });
    fireEvent.click(button("Aplausómetro 20 s"));
    expect(run).toHaveBeenLastCalledWith("startCheer", { seconds: 20 });
    fireEvent.click(button("Terminar ahora"));
    expect(run).toHaveBeenLastCalledWith("stopCheer");
    fireEvent.click(button("Quitar medidor"));
    expect(run).toHaveBeenLastCalledWith("clearCheer");
    fireEvent.click(button("Celebrar"));
    expect(run).toHaveBeenLastCalledWith("celebrate");
    expect(run).toHaveBeenCalledTimes(5);
  });

  it("habilitados según la tabla de 10.1", () => {
    // En vivo, sin medidor: se puede lanzar y celebrar; no hay nada que terminar ni que quitar.
    const { rerender } = render(view());
    expect(enabled()).toEqual(["Aplausómetro 10 s", "Aplausómetro 20 s", "Celebrar"]);
    // Con la actividad abierta el aplausómetro se rechazaría: se deshabilita.
    rerender(view({ activityPhase: "open" }));
    expect(enabled()).toEqual(["Celebrar"]);
    rerender(view({ activityPhase: "closed" }));
    expect(enabled()).toEqual(["Aplausómetro 10 s", "Aplausómetro 20 s", "Celebrar"]);
    // Ronda en curso: todo habilitado (lanzar otro sustituye al anterior).
    rerender(view({ cheer: running() }));
    expect(enabled()).toEqual([...NAMES]);
    // Ronda terminada con el medidor en pantalla: «Terminar ahora» ya no hace nada.
    rerender(view({ cheer: finished }));
    expect(enabled()).toEqual(["Aplausómetro 10 s", "Aplausómetro 20 s", "Quitar medidor", "Celebrar"]);
    // Fuera del vivo no se lanza ni se celebra.
    rerender(view({ status: "lobby" }));
    expect(enabled()).toEqual([]);
    rerender(view({ status: "ended" }));
    expect(enabled()).toEqual([]);
    // Con un comando en vuelo, ninguno.
    rerender(view({ cheer: running(), pending: true }));
    expect(enabled()).toEqual([]);
    rerender(view({ pending: true }));
    expect(enabled()).toEqual([]);
  });

  it("un botón deshabilitado no envía nada", () => {
    render(view({ cheer: running(), pending: true }));
    for (const name of NAMES) fireEvent.click(button(name));
    expect(run).not.toHaveBeenCalled();
  });

  it("con cheer en curso muestra «Quedan N s»; terminado, «Aplausómetro en pantalla»; sin cheer, nada", () => {
    const { rerender } = render(view({ cheer: running(7_000) }));
    expect(screen.getByText("Quedan 7 s")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1_000));
    expect(screen.getByText("Quedan 6 s")).toBeTruthy();
    // Media décima después sigue en 6: el techo de los segundos que faltan.
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByText("Quedan 6 s")).toBeTruthy();
    // Al vencer cambia sola, sin que llegue ningún estado nuevo.
    act(() => void vi.advanceTimersByTime(5_500));
    expect(line()).toBe("Aplausómetro en pantalla");
    expect(button("Terminar ahora").disabled).toBe(true);
    // «Terminar ahora» adelanta el final: el medidor sigue en pantalla.
    rerender(view({ cheer: { ...running(7_000), endsAtMs: NOW } }));
    expect(line()).toBe("Aplausómetro en pantalla");
    rerender(view({ cheer: null }));
    expect(line()).toBeNull();
  });

  it("«Quedan N s» es un solo nodo de texto con numerals", () => {
    render(view({ cheer: running(12_000) }));
    const p = screen.getByText("Quedan 12 s");
    expect(p.childNodes.length).toBe(1);
    expect(p.className).toContain("numerals");
  });

  it("sin medidor no deja ningún temporizador vivo", () => {
    render(view());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("mientras el reloj de servidor no está asentado la ronda no cuenta como en curso", () => {
    settled = false;
    render(view({ cheer: running() }));
    expect(button("Terminar ahora").disabled).toBe(true);
    expect(button("Quitar medidor").disabled).toBe(false);
  });

  it("las teclas del Aplausómetro van a ancho completo y sin partir su rótulo («10 s» nunca deja la «s» sola)", () => {
    render(view());
    for (const name of ["Aplausómetro 10 s", "Aplausómetro 20 s"]) {
      const classes = button(name).className.split(" ");
      expect(classes).toContain("col-span-2");
      expect(classes).toContain("whitespace-nowrap");
    }
    // Terminar y Quitar comparten fila; Celebrar cierra a ancho completo.
    expect(button("Terminar ahora").className.split(" ")).not.toContain("col-span-2");
    expect(button("Quitar medidor").className.split(" ")).not.toContain("col-span-2");
    expect(button("Celebrar").className.split(" ")).toContain("col-span-2");
  });

  it("con la actividad abierta explica por qué el Aplausómetro está apagado, en el hueco de la línea de estado", () => {
    const { rerender } = render(view({ activityPhase: "open" }));
    const hint = screen.getByText("Cierra la actividad para usar el Aplausómetro.");
    expect(hint.className).toContain("text-muted");
    for (const name of ["Aplausómetro 10 s", "Aplausómetro 20 s"]) expect(button(name).getAttribute("aria-describedby")).toBe(hint.id);
    expect(button("Celebrar").getAttribute("aria-describedby")).toBeNull();
    // Con el medidor en pantalla manda su propia línea.
    rerender(view({ activityPhase: "open", cheer: finished }));
    expect(line()).toBe("Aplausómetro en pantalla");
    expect(screen.queryByText("Cierra la actividad para usar el Aplausómetro.")).toBeNull();
    // Cerrada, nada que explicar.
    rerender(view({ activityPhase: "closed" }));
    expect(line()).toBeNull();
    expect(button("Aplausómetro 10 s").getAttribute("aria-describedby")).toBeNull();
  });

  it("todos son teclas quietas: ninguna compite con «Siguiente»", () => {
    render(view({ cheer: running() }));
    for (const name of NAMES) expect(button(name).className).toContain("bg-surface-2");
  });
});
