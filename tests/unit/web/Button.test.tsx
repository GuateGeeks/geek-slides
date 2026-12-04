// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button, buttonClasses, keyShapeClasses } from "../../../src/components/Button";
import type { ButtonSize, ButtonVariant } from "../../../src/components/Button";

afterEach(cleanup);

const classesOf = (el: HTMLElement) => el.className.split(/\s+/).filter(Boolean);

describe("Button (tecla)", () => {
  it("primary: relleno coral con tinta, contorno edge, caída y foco real", () => {
    render(<Button>Unirme</Button>);
    const cls = classesOf(screen.getByRole("button", { name: "Unirme" }));
    for (const c of ["bg-primary", "text-on-primary", "border-(length:--stroke)", "border-edge", "rounded-key", "shadow-key-sm", "focus-visible:focus-ring"]) {
      expect(cls).toContain(c);
    }
  });

  it("lg mide 60 px y md 48 px", () => {
    render(
      <>
        <Button size="lg">Grande</Button>
        <Button>Mediana</Button>
      </>,
    );
    const lg = classesOf(screen.getByRole("button", { name: "Grande" }));
    const md = classesOf(screen.getByRole("button", { name: "Mediana" }));
    expect(lg).toContain("min-h-15");
    expect(lg).toContain("shadow-key");
    expect(lg).not.toContain("shadow-key-sm");
    expect(md).toContain("min-h-12");
    expect(md).toContain("shadow-key-sm");
    expect(md).not.toContain("shadow-key");
  });

  it("secondary y ghost usan sus tokens", () => {
    render(
      <>
        <Button variant="secondary">Secundaria</Button>
        <Button variant="ghost">Quieta</Button>
      </>,
    );
    const secondary = classesOf(screen.getByRole("button", { name: "Secundaria" }));
    expect(secondary).toContain("bg-secondary");
    expect(secondary).toContain("text-on-secondary");
    expect(secondary).toContain("border-edge");
    const ghost = classesOf(screen.getByRole("button", { name: "Quieta" }));
    for (const c of ["bg-surface-2", "text-fg", "border-(length:--stroke-quiet)", "border-line-strong"]) expect(ghost).toContain(c);
    expect(ghost).not.toContain("border-edge");
    expect(ghost).not.toContain("bg-transparent");
  });

  it("travel solo con movimiento permitido y deshabilitado sin opacidad", () => {
    render(<Button disabled>Unirme</Button>);
    const button = screen.getByRole("button", { name: "Unirme" });
    const cls = classesOf(button);
    for (const c of ["active:translate-y-(--drop)", "active:shadow-none", "motion-safe:transition-[translate,box-shadow]"]) expect(cls).toContain(c);
    expect(button.className).not.toContain("opacity-50");
    expect(button.className).not.toContain("opacity");
    // Nada de movimiento sin el prefijo motion-safe: ni propiedad, ni duración, ni curva.
    expect(cls.filter((c) => /(^|:)(transition|duration|ease|animate)/.test(c) && !c.startsWith("motion-safe:"))).toEqual([]);
    for (const c of ["disabled:bg-surface-2", "disabled:text-muted", "disabled:border-line-strong"]) expect(cls).toContain(c);
    // Deshabilitada: hundida y sin recorrido (el estado gana a `active:`).
    expect(cls.some((c) => c.startsWith("disabled:translate-y-"))).toBe(true);
    expect(cls.some((c) => c.startsWith("disabled:shadow-"))).toBe(true);
  });

  it("buttonClasses(v, s) = keyShapeClasses(s) + colores; keyShapeClasses no trae bg-* de variante", () => {
    const variants: ButtonVariant[] = ["primary", "secondary", "ghost"];
    const sizes: ButtonSize[] = ["md", "lg"];
    for (const size of sizes) {
      const shape = keyShapeClasses(size);
      // Sin relleno, texto ni borde de variante: solo los del estado deshabilitado, que llevan su prefijo.
      expect(shape.split(/\s+/).filter((c) => /^(bg|text-(on-|fg|muted)|border-(edge|line))/.test(c))).toEqual([]);
      for (const c of ["rounded-key", "font-display", "focus-visible:focus-ring", "active:translate-y-(--drop)", "disabled:bg-surface-2"]) expect(shape.split(/\s+/)).toContain(c);
      for (const variant of variants) {
        const all = buttonClasses(variant, size);
        expect(all.startsWith(`${shape} `)).toBe(true);
        expect(all.slice(shape.length)).toMatch(/ bg-(primary|secondary|surface-2)( |$)/);
      }
    }
    // Valores por defecto: primary y md.
    expect(buttonClasses()).toBe(buttonClasses("primary", "md"));
    expect(keyShapeClasses()).toBe(keyShapeClasses("md"));
    expect(keyShapeClasses("lg")).not.toBe(keyShapeClasses("md"));
  });

  it("type=button por defecto y no acepta tone", () => {
    render(
      <>
        <Button>Por defecto</Button>
        <Button type="submit" className="w-full">
          De envío
        </Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Por defecto" }).getAttribute("type")).toBe("button");
    const two = screen.getByRole("button", { name: "De envío" });
    expect(two.getAttribute("type")).toBe("submit");
    expect(classesOf(two)).toContain("w-full");
    // @ts-expect-error tone se eliminó: los tokens ya cambian solos bajo .theme-dark
    const dead = <Button tone="dark">x</Button>;
    expect(dead).toBeTruthy();
  });
});
