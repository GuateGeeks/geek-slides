// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Countdown } from "../../../src/components/Countdown";
import { TimerFuse } from "../../../src/components/TimerFuse";

const NOW = 1_000_000;

const fuse = (root: ParentNode) => root.querySelector<HTMLElement>("[data-fuse]");
const bar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-fuse] [data-danger]");

describe("TimerFuse (mecha)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("la mecha es aria-hidden, no vive dentro de role=timer y no se dibuja sin total", () => {
    const { container, rerender } = render(
      <>
        <Countdown endsAtMs={NOW + 45_000} />
        <TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />
      </>,
    );
    const root = fuse(container);
    expect(root).not.toBeNull();
    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.closest("[role='timer']")).toBeNull();
    expect(screen.getByRole("timer").querySelector("[data-fuse]")).toBeNull();
    // Decorativa: sin texto ni nombre, y el reloj sigue siendo el único role=timer.
    expect(root?.textContent).toBe("");
    expect(screen.getAllByRole("timer")).toHaveLength(1);

    rerender(
      <>
        <Countdown endsAtMs={NOW + 45_000} />
        <TimerFuse endsAtMs={NOW + 45_000} totalSec={null} />
      </>,
    );
    expect(fuse(container)).toBeNull();
    cleanup();
    expect(render(<TimerFuse endsAtMs={NOW + 45_000} totalSec={0} />).container.firstChild).toBeNull();
  });

  it("fija duración y retraso una vez al montar", () => {
    const { container, rerender } = render(<TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />);
    expect(bar(container)?.style.animationDuration).toBe("60s");
    expect(bar(container)?.style.animationDelay).toBe("-15s");
    const node = bar(container);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    rerender(<TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />);
    expect(bar(container)).toBe(node);
    expect(bar(container)?.style.animationDuration).toBe("60s");
    expect(bar(container)?.style.animationDelay).toBe("-15s");
  });

  it("un reloj recién puesto empieza llena y uno vencido no pasa del total", () => {
    const fresh = render(<TimerFuse endsAtMs={NOW + 60_000} totalSec={60} />);
    expect(bar(fresh.container)?.style.animationDelay).toBe("0s");
    fresh.unmount();
    // El reloj local puede ir adelantado: nunca un retraso positivo.
    const ahead = render(<TimerFuse endsAtMs={NOW + 75_000} totalSec={60} />);
    expect(bar(ahead.container)?.style.animationDelay).toBe("0s");
    ahead.unmount();
    const over = render(<TimerFuse endsAtMs={NOW - 5_000} totalSec={60} />);
    expect(bar(over.container)?.style.animationDelay).toBe("-60s");
  });

  it("otro reloj (otro final u otro total) vuelve a montar la barra con sus tiempos", () => {
    const { container, rerender } = render(<TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />);
    const first = bar(container);
    rerender(<TimerFuse endsAtMs={NOW + 120_000} totalSec={120} />);
    expect(bar(container)).not.toBe(first);
    expect(bar(container)?.style.animationDuration).toBe("120s");
    expect(bar(container)?.style.animationDelay).toBe("0s");
  });

  it("se oculta con movimiento reducido por clase", () => {
    const { container } = render(<TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />);
    const cls = bar(container)?.className.split(" ") ?? [];
    expect(cls).toContain("motion-safe:animate-fuse");
    expect(cls).toContain("motion-reduce:hidden");
    expect(cls.filter((c) => /(^|:)(transition|duration|ease|animate)/.test(c) && !c.startsWith("motion-safe:"))).toEqual([]);
    // Sin barra, el pozo vacío tampoco se pinta.
    expect(fuse(container)?.className.split(" ")).toContain("motion-reduce:hidden");
  });

  it("la mecha es sky y pasa a danger cuando quedan 10 s o menos, sin reiniciar la animación", () => {
    const { container } = render(<TimerFuse endsAtMs={NOW + 45_000} totalSec={60} />);
    const node = bar(container);
    expect(node?.getAttribute("data-danger")).toBe("false");
    expect(node?.className.split(" ")).toContain("bg-sky");
    expect(node?.className.split(" ")).toContain("data-[danger=true]:bg-danger");
    expect(fuse(container)?.className.split(" ")).toContain("bg-well");
    act(() => {
      vi.advanceTimersByTime(34_000);
    });
    expect(bar(container)?.getAttribute("data-danger")).toBe("false");
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(bar(container)).toBe(node);
    expect(node?.getAttribute("data-danger")).toBe("true");
    expect(node?.style.animationDelay).toBe("-15s");
    expect(node?.style.animationDuration).toBe("60s");
  });
});
