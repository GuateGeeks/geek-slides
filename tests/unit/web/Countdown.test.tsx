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
    // El reloj pinta su estado con tokens (spec 8.4): tinta sobre la ficha, pastilla warning, pastilla danger con pop finito, pozo al acabar.
    expect(cls(300_000)).toMatch(/(^| )text-ink( |$)/);
    expect(cls(300_000)).toContain("dark-ctx:text-fg");
    expect(cls(60_000)).toContain("bg-warning");
    expect(cls(60_000)).toContain("text-on-warning");
    expect(cls(5_000)).toContain("bg-danger");
    expect(cls(5_000)).toContain("text-on-danger");
    expect(cls(5_000)).toContain("motion-safe:animate-pop");
    expect(cls(5_000)).not.toContain("animate-pulse");
    expect(cls(-1)).toContain("text-danger-fg");
  });
  it("la etiqueta usa text-muted y el timer no gana nodos", () => {
    const bare = render(<Countdown endsAtMs={NOW + 65_000} />);
    const alone = screen.getByRole("timer");
    expect(alone.textContent).toBe("1:05");
    expect(alone.children).toHaveLength(1);
    expect(alone.querySelectorAll("*")).toHaveLength(1);
    bare.unmount();

    render(<Countdown endsAtMs={NOW + 300_000} size="lg" label="Empezamos en" />);
    const timer = screen.getByRole("timer");
    expect(timer.querySelectorAll("*")).toHaveLength(2);
    const [label, time] = [...timer.children];
    expect(label?.tagName).toBe("SPAN");
    expect(time?.tagName).toBe("SPAN");
    expect(label?.textContent).toBe("Empezamos en");
    expect(label?.className).toMatch(/(^| )text-muted( |$)/);
    expect(time?.textContent).toBe("5:00");
    expect(timer.textContent).toBe("Empezamos en5:00");
  });
  it("sobre la pastilla de warning o danger la etiqueta toma la tinta del estado (muted no se leería)", () => {
    for (const offset of [60_000, 5_000]) {
      const { unmount } = render(<Countdown endsAtMs={NOW + offset} label="Empezamos en" />);
      const label = screen.getByRole("timer").firstElementChild;
      expect(label?.textContent).toBe("Empezamos en");
      expect(label?.className).not.toContain("text-muted");
      unmount();
    }
  });
  it("la franja de danger sale del token y el movimiento va con motion-safe", () => {
    const { unmount } = render(<Countdown endsAtMs={NOW + 5_000} />);
    const danger = screen.getByRole("timer").className.split(" ");
    expect(danger).toContain("[background-image:var(--pattern-stripes)]");
    expect(danger.filter((c) => /(^|:)(transition|duration|ease|animate)/.test(c) && !c.startsWith("motion-safe:"))).toEqual([]);
    unmount();
    render(<Countdown endsAtMs={NOW + 60_000} />);
    expect(screen.getByRole("timer").className).not.toContain("pattern-stripes");
    expect(screen.getByRole("timer").className).not.toContain("animate-pop");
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
