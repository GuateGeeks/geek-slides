// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TimerControls } from "../../../src/features/presenter/TimerControls";

describe("TimerControls", () => {
  afterEach(cleanup);

  it("inicia el cronómetro sugerido y los preajustes; detener", async () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(<TimerControls suggestedSeconds={300} timer={null} disabled={false} onStart={onStart} onStop={onStop} />);
    const u = userEvent.setup();
    const suggested = screen.getByRole("button", { name: "Iniciar cronómetro de 5:00" });
    expect(suggested.textContent).toContain("5:00");
    await u.click(suggested);
    expect(onStart).toHaveBeenLastCalledWith(300);
    await u.click(screen.getByRole("button", { name: "2 min" }));
    expect(onStart).toHaveBeenLastCalledWith(120);
    await u.click(screen.getByRole("button", { name: "1 min" }));
    expect(onStart).toHaveBeenLastCalledWith(60);
    await u.click(screen.getByRole("button", { name: "5 min" }));
    expect(onStart).toHaveBeenLastCalledWith(300);
    await u.click(screen.getByRole("button", { name: "10 min" }));
    expect(onStart).toHaveBeenLastCalledWith(600);
    expect(screen.queryByRole("button", { name: "Detener" })).toBeNull();
    expect(screen.queryByRole("timer")).toBeNull();

    rerender(<TimerControls suggestedSeconds={300} timer={{ endsAtMs: Date.now() + 90_000, totalSec: 120 }} disabled={false} onStart={onStart} onStop={onStop} />);
    expect(screen.getByRole("timer").textContent).toMatch(/1:(29|30)/);
    await u.click(screen.getByRole("button", { name: "Detener" }));
    expect(onStop).toHaveBeenCalledTimes(1);
    // Con uno en curso, iniciar otro lo reemplaza sin confirmar.
    const confirm = vi.spyOn(window, "confirm");
    await u.click(screen.getByRole("button", { name: "10 min" }));
    expect(onStart).toHaveBeenLastCalledWith(600);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("sin duración sugerida no hay botón sugerido; deshabilitado no envía", async () => {
    const onStart = vi.fn();
    render(<TimerControls suggestedSeconds={null} timer={null} disabled onStart={onStart} onStop={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /^Iniciar cronómetro/ })).toBeNull();
    for (const b of screen.getAllByRole("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it("«Iniciar m:ss» es una tecla quieta en su propia fila y los cuatro preajustes van en una fila de cuatro", () => {
    render(<TimerControls suggestedSeconds={120} timer={null} disabled={false} onStart={vi.fn()} onStop={vi.fn()} />);
    const suggested = screen.getByRole("button", { name: "Iniciar cronómetro de 2:00" });
    // La acción principal del panel es otra («Siguiente» o la de la actividad): esta no compite.
    expect(suggested.className.split(" ")).toContain("bg-surface-2");
    expect(suggested.className.split(" ")).not.toContain("bg-primary");
    expect(suggested.className.split(" ")).toContain("w-full");
    const presets = ["1 min", "2 min", "5 min", "10 min"].map((name) => screen.getByRole("button", { name }));
    const row = presets[0]!.parentElement!;
    expect(row.className.split(" ")).toEqual(expect.arrayContaining(["grid", "grid-cols-4"]));
    for (const b of presets) expect(b.parentElement).toBe(row);
    expect(row.contains(suggested)).toBe(false);
  });

  it("duraciones sugeridas que no son minutos exactos", () => {
    render(<TimerControls suggestedSeconds={95} timer={null} disabled={false} onStart={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Iniciar cronómetro de 1:35" })).toBeTruthy();
  });
});
