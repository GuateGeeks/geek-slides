// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Countdown, formatRemaining } from "../../../src/components/Countdown";
import { Card } from "../../../src/components/Card";

const NOW = 1_000_000;

describe("Countdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("formatea minutos y segundos", () => {
    expect(formatRemaining(125_000)).toBe("2:05");
    expect(formatRemaining(9_400)).toBe("0:10");
  });
  it("nunca muestra negativos", () => {
    expect(formatRemaining(-5_000)).toBe("0:00");
  });
  it("estado ok/warn/danger/done", () => {
    const state = (offset: number) => {
      const { unmount } = render(<Countdown endsAtMs={NOW + offset} />);
      const el = screen.getByRole("timer");
      const out = { state: el.getAttribute("data-state"), text: el.textContent };
      unmount();
      return out;
    };
    expect(state(121_000).state).toBe("ok");
    expect(state(120_000).state).toBe("warn");
    expect(state(10_000).state).toBe("danger");
    const done = state(-1);
    expect(done.state).toBe("done");
    expect(done.text).toContain("¡Tiempo!");
  });
  it("avanza con el reloj", () => {
    render(<Countdown endsAtMs={NOW + 65_000} />);
    expect(screen.getByRole("timer").textContent).toContain("1:05");
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole("timer").textContent).toContain("1:00");
  });
  it("etiqueta accesible en palabras", () => {
    render(<Countdown endsAtMs={NOW + 125_000} />);
    expect(screen.getByRole("timer").getAttribute("aria-label")).toBe("Tiempo restante: 2 minutos 5 segundos");
  });
  it("contraste en fondo claro y en contexto oscuro", () => {
    const cls = (offset: number) => {
      const { unmount } = render(<Countdown endsAtMs={NOW + offset} />);
      const c = screen.getByRole("timer").className;
      unmount();
      return c;
    };
    // Claro por defecto (tinta, ámbar oscuro, rojo oscuro); el tema oscuro cambia con la variante dark-ctx.
    expect(cls(300_000)).toMatch(/(^| )text-ink( |$)/);
    expect(cls(300_000)).toContain("dark-ctx:text-fg");
    expect(cls(60_000)).toMatch(/(^| )text-amber-800( |$)/);
    expect(cls(60_000)).toContain("dark-ctx:text-accent");
    expect(cls(5_000)).toMatch(/(^| )text-red-700( |$)/);
    expect(cls(5_000)).toContain("dark-ctx:text-danger");
  });
});

describe("firmas sin props muertas", () => {
  it("Countdown no acepta totalSec (se aceptaba e ignoraba) y Card no tiene tone", () => {
    // @ts-expect-error totalSec ya no forma parte de la firma
    const countdown = <Countdown endsAtMs={NOW} totalSec={60} />;
    // @ts-expect-error tone="light" no lo usaba nadie
    const card = <Card tone="light">x</Card>;
    expect(countdown).toBeTruthy();
    expect(card).toBeTruthy();
  });
});
