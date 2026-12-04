// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

/** Hora del servidor: el reloj del dispositivo más un desfase que cada prueba puede cambiar. */
const clock = vi.hoisted(() => ({ offsetMs: 0 }));
vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now() + clock.offsetMs,
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));

import { CheerMeter } from "../../../src/features/projector/CheerMeter";

/*
 * Medidor del Aplausómetro en el proyector (spec 10.5): una franja con 24 celdas. Solo pinta lo que le
 * dan (`useCheerMeter` vive en la página); el pico nunca se presenta como resultado.
 */

const T0 = 1_700_000_000_000;
const meter = () => screen.getByRole("meter");
const cells = () => [...meter().querySelectorAll<HTMLElement>("[data-cell]")];
const lit = () => cells().filter((cell) => cell.getAttribute("data-on") === "true");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  clock.offsetMs = 0;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CheerMeter", () => {
  it("medidor: role=meter «Aplausómetro» con aria-valuenow, data-peak y data-running", () => {
    const { rerender } = render(<CheerMeter level={40} peak={70} running endsAtMs={T0 + 8000} />);
    expect(screen.getAllByRole("meter")).toHaveLength(1);
    expect(meter().getAttribute("aria-label")).toBe("Aplausómetro");
    expect(meter().getAttribute("aria-valuemin")).toBe("0");
    expect(meter().getAttribute("aria-valuemax")).toBe("100");
    expect(meter().getAttribute("aria-valuenow")).toBe("40");
    expect(meter().getAttribute("data-peak")).toBe("70");
    expect(meter().getAttribute("data-running")).toBe("true");
    // el título visible es un texto entero en su elemento
    expect(screen.getByText("Aplausómetro")).toBeTruthy();
    // franja opaca anclada al pie del área en vivo; ni región viva ni rol de estado
    expect(meter().className).toContain("bg-surface");
    expect(meter().className).toContain("bottom-0");
    expect(meter().className).toContain("h-[clamp(9rem,20vh,14rem)]");
    expect(document.querySelector("[aria-live], [role='status'], [role='timer']")).toBeNull();

    rerender(<CheerMeter level={0} peak={70} running={false} endsAtMs={T0 - 1} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("0");
    expect(meter().getAttribute("data-peak")).toBe("70");
    expect(meter().getAttribute("data-running")).toBe("false");

    // valores fuera de rango o no finitos no rompen el medidor
    rerender(<CheerMeter level={140} peak={Number.NaN} running endsAtMs={T0 + 8000} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("100");
    expect(meter().getAttribute("data-peak")).toBe("0");
    expect(lit()).toHaveLength(24);
  });

  it("mascot: Geeky va a la izquierda del título, dentro de la franja; sin mascot no hay hueco", () => {
    const { rerender } = render(<CheerMeter level={40} peak={70} running endsAtMs={T0 + 8000} mascot={<span data-geeky="" />} />);
    const slot = meter().querySelector("[data-geeky]")!.parentElement!;
    expect(meter().contains(slot)).toBe(true);
    expect(slot.compareDocumentPosition(screen.getByText("Aplausómetro")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot.className).toContain("shrink-0");
    // la caja de Geeky crece en la franja (como en la cabecera de la tabla de puntos)
    expect(slot.className).toContain("[--geeky-md:clamp(6rem,8vw,9.5rem)]");
    rerender(<CheerMeter level={40} peak={70} running endsAtMs={T0 + 8000} />);
    expect(meter().querySelector("[data-geeky]")).toBeNull();
    expect(meter().firstElementChild!.textContent).toContain("Aplausómetro");
  });

  it("24 celdas: con level 50 hay 12 encendidas; las seis últimas usan accent; la celda del pico va marcada en inverse", () => {
    const { rerender } = render(<CheerMeter level={50} peak={50} running endsAtMs={T0 + 8000} />);
    expect(cells()).toHaveLength(24);
    expect(lit()).toHaveLength(12);
    // se llenan de izquierda a derecha, en sky
    expect(cells().map((cell) => cell.getAttribute("data-on") === "true")).toEqual([...Array(12).fill(true), ...Array(12).fill(false)]);
    for (const cell of cells().slice(0, 11)) expect(cell.className).toContain("bg-sky");
    for (const cell of cells().slice(12)) {
      expect(cell.className).toContain("bg-line");
      expect(cell.className).not.toMatch(/bg-sky|bg-accent/);
    }
    // la celda del pico (la número 12) va marcada en inverse, no solo con color: lleva su propia marca
    const peaks = cells().filter((cell) => cell.hasAttribute("data-peak-cell"));
    expect(peaks).toHaveLength(1);
    expect(cells().indexOf(peaks[0]!)).toBe(11);
    expect(peaks[0]!.className).toContain("bg-inverse");

    // lleno: las seis últimas encendidas usan accent y las dieciocho primeras sky; el pico (80) sigue marcado
    rerender(<CheerMeter level={100} peak={80} running endsAtMs={T0 + 8000} />);
    expect(lit()).toHaveLength(24);
    const peakIndex = cells().findIndex((cell) => cell.hasAttribute("data-peak-cell"));
    expect(peakIndex).toBe(19);
    cells().forEach((cell, i) => {
      if (i === peakIndex) expect(cell.className).toContain("bg-inverse");
      else expect(cell.className).toContain(i >= 18 ? "bg-accent" : "bg-sky");
    });

    // ronda terminada: nivel 0, ninguna encendida, y el pico sigue marcado más allá de las encendidas
    rerender(<CheerMeter level={0} peak={78} running={false} endsAtMs={T0 - 1} />);
    expect(lit()).toHaveLength(0);
    expect(cells().findIndex((cell) => cell.hasAttribute("data-peak-cell"))).toBe(18);
    // sin pico no hay celda marcada
    rerender(<CheerMeter level={0} peak={0} running endsAtMs={T0 + 8000} />);
    expect(cells().some((cell) => cell.hasAttribute("data-peak-cell"))).toBe(false);
    // un aplauso suelto ya enciende la primera celda
    rerender(<CheerMeter level={1} peak={1} running endsAtMs={T0 + 8000} />);
    expect(lit()).toHaveLength(1);

    // las celdas cambian por background-color, con el prefijo de movimiento, y son decorativas
    for (const cell of cells()) {
      expect(cell.className).toContain("motion-safe:transition-[background-color]");
      expect(cell.className).toContain("motion-safe:duration-(--duration-fast)");
      expect(cell.className).toContain("motion-safe:ease-standard");
      expect(cell.className.split(/\s+/).filter((c) => /^(transition|duration|ease|animate)/.test(c))).toEqual([]);
    }
    expect(cells()[0]!.parentElement!.getAttribute("aria-hidden")).toBe("true");
    expect(cells()[0]!.parentElement!.className).toContain("bg-well");
  });

  it("«Quedan 7 s» mientras corre y «Ronda terminada» después; «Pico de esta ronda: 60»; cada uno en un nodo con numerals", () => {
    const { rerender } = render(<CheerMeter level={30} peak={60} running endsAtMs={T0 + 6400} />);
    const left = screen.getByText("Quedan 7 s");
    expect(left.className).toContain("numerals");
    expect(left.childNodes).toHaveLength(1);
    expect(left.firstChild!.nodeType).toBe(Node.TEXT_NODE);
    expect(screen.queryByText("Ronda terminada")).toBeNull();
    const peak = screen.getByText("Pico de esta ronda: 60");
    expect(peak.className).toContain("numerals");
    expect(peak.childNodes).toHaveLength(1);
    expect(peak.firstChild!.nodeType).toBe(Node.TEXT_NODE);

    // el propio medidor cuenta los segundos (reloj de servidor), sin que la página se vuelva a pintar
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByText("Quedan 5 s")).toBeTruthy();
    // el desfase del servidor cuenta: con el reloj del dispositivo 2 s atrasado quedan 2 s menos
    clock.offsetMs = 2000;
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByText("Quedan 3 s")).toBeTruthy();
    clock.offsetMs = 0;
    // nunca un número negativo
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText("Quedan 0 s")).toBeTruthy();

    rerender(<CheerMeter level={0} peak={60} running={false} endsAtMs={T0 + 6400} />);
    const ended = screen.getByText("Ronda terminada");
    expect(ended.className).toContain("numerals");
    expect(ended.childNodes).toHaveLength(1);
    expect(screen.queryByText(/^Quedan \d+ s$/)).toBeNull();
    expect(screen.getByText("Pico de esta ronda: 60")).toBeTruthy();
    // terminado no hay nada que contar: ningún temporizador sigue vivo
    expect(vi.getTimerCount()).toBe(0);
  });

  it("el texto nunca dice resultado, puesto ni ganador", () => {
    const forbidden = /resultado|puesto|ganador/i;
    const { rerender } = render(<CheerMeter level={88} peak={96} running endsAtMs={T0 + 3000} />);
    const everything = () =>
      [meter().textContent ?? "", ...[...meter().querySelectorAll("*"), meter()].flatMap((el) => [...el.attributes].map((attr) => attr.value))].join(" ");
    expect(everything()).not.toMatch(forbidden);
    rerender(<CheerMeter level={0} peak={96} running={false} endsAtMs={T0 - 5000} />);
    expect(everything()).not.toMatch(forbidden);
    expect(meter().textContent).toContain("Pico de esta ronda: 96");
  });
});
