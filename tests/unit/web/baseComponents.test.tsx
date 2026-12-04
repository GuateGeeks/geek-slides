// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

// El QR se genera fuera de React: aquí se resuelve a mano para ver el hueco de carga y la loseta final.
const qr = vi.hoisted(() => ({ resolve: (_url: string) => undefined as void, reject: (_reason: Error) => undefined as void, calls: [] as unknown[][] }));
vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => {
      qr.calls.push(args);
      return new Promise<string>((resolve, reject) => {
        qr.resolve = resolve;
        qr.reject = reject;
      });
    },
  },
}));

import { Card } from "../../../src/components/Card";
import { Chip } from "../../../src/components/Chip";
import { ErrorBanner } from "../../../src/components/ErrorBanner";
import { QrCode } from "../../../src/components/QrCode";
import { Ribbon } from "../../../src/components/Ribbon";
import { Scenery } from "../../../src/components/Scenery";

afterEach(() => {
  cleanup();
  qr.calls.length = 0;
});

const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
/** Clases de movimiento sin el prefijo motion-safe: en todo un árbol. */
const looseMotion = (root: Element) =>
  [root, ...root.querySelectorAll("*")].flatMap((el) => classes(el).filter((c) => /(^|:)(transition|duration|ease|animate)/.test(c) && !c.startsWith("motion-safe:")));
const PALETTE = /\b(slate|amber|red|emerald|violet|indigo)-\d{2,3}\b/;

describe("componentes base", () => {
  it("Ribbon: <p> con el texto como único nodo; accent por defecto y success", () => {
    const { rerender } = render(<Ribbon>Parte 1</Ribbon>);
    const ribbon = screen.getByText("Parte 1");
    expect(ribbon.tagName).toBe("P");
    expect(ribbon.hasAttribute("data-ribbon")).toBe(true);
    expect(ribbon.childNodes).toHaveLength(1);
    expect(ribbon.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    expect(ribbon.textContent).toBe("Parte 1");
    for (const c of ["bg-accent", "text-on-accent", "font-display"]) expect(classes(ribbon)).toContain(c);
    // Extremos de boleto y giro leve: es una etiqueta, no una tecla (sin caída).
    expect(ribbon.className).toContain("clip-path");
    expect(ribbon.className).toContain("-1.5deg");
    expect(classes(ribbon).some((c) => c.startsWith("shadow"))).toBe(false);
    expect(classes(ribbon)).not.toContain("uppercase");
    // Una palabra más ancha que la cinta se parte: si no, el recorte de los extremos la cortaría sin avisar.
    expect(classes(ribbon)).toContain("wrap-anywhere");

    rerender(
      <Ribbon tone="success" className="mb-2">
        Quiz · respuesta revelada
      </Ribbon>,
    );
    const revealed = screen.getByText("Quiz · respuesta revelada");
    expect(revealed.tagName).toBe("P");
    for (const c of ["bg-success", "text-on-success", "mb-2"]) expect(classes(revealed)).toContain(c);
    expect(classes(revealed)).not.toContain("bg-accent");
  });

  it("Ribbon y Chip: el tamaño de letra sale de una propiedad con respaldo y las medidas van en em", () => {
    // Una utilidad `text-*` del anfitrión no siempre gana a la del componente (depende del orden de la hoja):
    // el tamaño se cambia con `--ribbon-size` / `--chip-size`, que el anfitrión fija con `className` o hereda de un padre.
    const sized = (el: Element) => classes(el).filter((c) => /^text-\[(length:)?[^\]]*(rem|em|px)\)?\]$/.test(c));
    const fixed = (el: Element) => classes(el).filter((c) => /^(min-h|h|size|gap|p[xytblr]?)-[\d.]+$/.test(c));

    const { container } = render(
      <>
        <Ribbon className="[--ribbon-size:1.75rem]">Parte 1</Ribbon>
        <Chip dot="success" className="[--chip-size:1.75rem]">
          Conectado
        </Chip>
      </>,
    );
    const ribbon = container.querySelector("[data-ribbon]")!;
    expect(sized(ribbon)).toEqual(["text-[length:var(--ribbon-size,0.9375rem)]"]);
    expect(classes(ribbon)).toContain("[--ribbon-size:1.75rem]");
    expect(fixed(ribbon)).toEqual([]);

    const chip = container.querySelector("[data-chip]")!;
    expect(sized(chip)).toEqual(["text-[length:var(--chip-size,0.9375rem)]"]);
    expect(classes(chip)).toContain("[--chip-size:1.75rem]");
    // Alto mínimo, relleno, separación y punto crecen con la letra: 36 px, 14 px, 8 px y 10 px a 15 px.
    expect(fixed(chip)).toEqual([]);
    for (const c of ["min-h-[2.4em]", "px-[0.93em]", "gap-[0.53em]"]) expect(classes(chip)).toContain(c);
    const dot = chip.querySelector("[aria-hidden='true']")!;
    expect(fixed(dot)).toEqual([]);
    expect(classes(dot)).toContain("size-[0.67em]");
  });

  it("Chip: ficha quieta con borde line-strong; el punto es aria-hidden y el texto queda entero", () => {
    const { container, rerender } = render(<Chip dot="success">Conectado</Chip>);
    const chip = screen.getByText("Conectado");
    expect(chip.tagName).toBe("SPAN");
    expect(chip.hasAttribute("data-chip")).toBe(true);
    for (const c of ["bg-surface-2", "text-fg", "border-(length:--stroke-quiet)", "border-line-strong", "rounded-full"]) expect(classes(chip)).toContain(c);
    expect(classes(chip).some((c) => c.startsWith("shadow"))).toBe(false);
    expect(chip.textContent).toBe("Conectado");
    const dot = chip.querySelector("[aria-hidden='true']");
    expect(dot).not.toBeNull();
    expect(dot?.textContent).toBe("");
    expect(classes(dot)).toContain("bg-success");
    expect(chip.querySelectorAll("*")).toHaveLength(1);

    rerender(<Chip>31 respuestas</Chip>);
    expect(screen.getByText("31 respuestas").querySelectorAll("*")).toHaveLength(0);

    const tones = { success: "bg-success text-on-success", warning: "bg-warning text-on-warning", secondary: "bg-secondary text-on-secondary", inverse: "bg-inverse text-on-inverse" } as const;
    for (const [tone, expected] of Object.entries(tones) as [keyof typeof tones, string][]) {
      rerender(
        <Chip tone={tone} dot="danger" className="numerals">
          En vivo
        </Chip>,
      );
      const el = container.querySelector("[data-chip]");
      for (const c of [...expected.split(" "), "numerals"]) expect(classes(el)).toContain(c);
      expect(classes(el)).not.toContain("bg-surface-2");
      expect(classes(el?.querySelector("[aria-hidden='true']"))).toContain("bg-danger");
      expect(el?.textContent).toBe("En vivo");
    }
    rerender(<Chip dot="warning">Reconectando…</Chip>);
    expect(classes(container.querySelector("[data-chip] [aria-hidden='true']"))).toContain("bg-warning");
  });

  it("Scenery: aria-hidden, sin texto, sin eventos de puntero, como mucho 3 bloques", () => {
    const variants = ["phone-lobby", "phone-ended", "phone-ended-foot", "projector-qr", "projector-ended"] as const;
    for (const variant of variants) {
      const { container, unmount } = render(
        <div className="relative isolate">
          <Scenery variant={variant} />
        </div>,
      );
      const layers = container.querySelectorAll("[data-scenery]");
      expect(layers).toHaveLength(1);
      const layer = layers[0]!;
      expect(layer.getAttribute("aria-hidden")).toBe("true");
      expect(layer.textContent).toBe("");
      for (const c of ["pointer-events-none", "absolute", "inset-0"]) expect(classes(layer)).toContain(c);
      const blocks = [...layer.querySelectorAll<HTMLElement>("[data-block]")];
      const bits = layer.querySelectorAll("[data-bit]");
      expect(blocks.length).toBeLessThanOrEqual(3);
      // El pie de la pantalla final es el tercer bloque de esa pantalla (los otros dos son `phone-ended`).
      expect(blocks).toHaveLength(variant === "phone-ended-foot" ? 1 : 2);
      expect(bits).toHaveLength(variant === "phone-lobby" ? 3 : variant === "phone-ended-foot" ? 2 : 0);
      for (const block of blocks) {
        // Color plano de token con contorno edge, inclinado entre −9° y +6°.
        for (const c of ["absolute", "border-(length:--stroke)", "border-edge"]) expect(classes(block)).toContain(c);
        expect(classes(block).some((c) => /^bg-(primary|secondary|accent|sky|success|pink)$/.test(c))).toBe(true);
        expect(block.style.rotate).toMatch(/^-?[\d.]+deg$/);
        const turn = Number.parseFloat(block.style.rotate);
        expect(turn).toBeGreaterThanOrEqual(-9);
        expect(turn).toBeLessThanOrEqual(6);
      }
      // Estática y decorativa: nada se anima, nada recibe foco, ninguna imagen.
      expect(looseMotion(layer)).toEqual([]);
      expect(layer.innerHTML).not.toMatch(/animate-|transition/);
      expect(layer.querySelector("img, svg[role], a, button, [tabindex]")).toBeNull();
      // Las capas a pantalla completa recortan lo que se sale; la del QR vive detrás de la loseta opaca.
      expect(classes(layer).includes("overflow-clip")).toBe(variant !== "projector-qr");
      unmount();
    }
  });

  it("ErrorBanner: role=alert con el mensaje, bloque danger con tokens; null sin mensaje", () => {
    const { container, rerender } = render(<ErrorBanner message="Ese código no es válido o ya caducó." />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Ese código no es válido o ya caducó.");
    for (const c of ["bg-danger", "text-on-danger"]) expect(classes(alert)).toContain(c);
    expect(container.innerHTML).not.toMatch(PALETTE);
    // El signo es decorativo y no es texto: el mensaje se anuncia entero y solo.
    const sign = alert.querySelector("[aria-hidden='true']");
    expect(sign).not.toBeNull();
    expect(sign?.textContent).toBe("");
    expect(alert.querySelector("svg")?.closest("[aria-hidden='true']")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(looseMotion(alert)).toEqual([]);

    rerender(<ErrorBanner message={null} />);
    expect(container.firstChild).toBeNull();
    rerender(<ErrorBanner message={undefined} />);
    expect(container.firstChild).toBeNull();
    rerender(<ErrorBanner message="" />);
    expect(container.firstChild).toBeNull();
  });

  it("QrCode: <img> con alt y width; loseta blanca con contorno edge y hueco surface-2 mientras carga", async () => {
    const { container } = render(<QrCode value="https://ejemplo.test/join?code=ABC234" label="Código QR para unirse" size={96} className="mx-auto" />);
    const img = screen.getByAltText("Código QR para unirse");
    expect(img.tagName).toBe("IMG");
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(img.getAttribute("width")).toBe("96");
    expect(img.getAttribute("height")).toBe("96");
    expect(qr.calls).toHaveLength(1);
    expect(qr.calls[0]?.[0]).toBe("https://ejemplo.test/join?code=ABC234");
    // Mientras llega la imagen: un cuadro surface-2 del mismo tamaño, sin blanco.
    expect(img.hasAttribute("src")).toBe(false);
    for (const c of ["bg-surface-2", "aspect-square", "border-edge", "mx-auto"]) expect(classes(img)).toContain(c);
    expect(classes(img)).not.toContain("bg-white");

    await act(async () => {
      qr.resolve("data:image/png;base64,AAAA");
      await Promise.resolve();
    });
    expect(img.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    for (const c of ["bg-white", "border-edge", "aspect-square", "mx-auto"]) expect(classes(img)).toContain(c);
    expect(classes(img)).not.toContain("bg-surface-2");
    expect(classes(img).some((c) => c.startsWith("border-(length:"))).toBe(true);
    expect(classes(img).some((c) => c.startsWith("rounded"))).toBe(true);
    expect(img.getAttribute("width")).toBe("96");
    expect(img.className).not.toMatch(PALETTE);
  });

  it("QrCode: si el código no se puede generar, el texto alternativo queda visible en el hueco", async () => {
    const { rerender } = render(<QrCode value="demasiado largo para un QR" label="Código QR para unirse" size={96} />);
    const img = screen.getByAltText("Código QR para unirse");
    // Mientras se genera, el texto alternativo no se pinta sobre el hueco.
    expect(classes(img)).toContain("text-transparent");

    await act(async () => {
      qr.reject(new Error("no cabe"));
      await Promise.resolve();
    });
    expect(img.hasAttribute("src")).toBe(false);
    expect(classes(img)).not.toContain("text-transparent");
    expect(classes(img)).toContain("text-fg");
    for (const c of ["bg-surface-2", "aspect-square", "border-edge"]) expect(classes(img)).toContain(c);
    expect(classes(img)).not.toContain("bg-white");
    expect(img.getAttribute("alt")).toBe("Código QR para unirse");

    // Otro valor lo intenta de nuevo desde el hueco de carga.
    rerender(<QrCode value="https://ejemplo.test/join?code=ABC234" label="Código QR para unirse" size={96} />);
    expect(qr.calls).toHaveLength(2);
    expect(classes(img)).toContain("text-transparent");
    await act(async () => {
      qr.resolve("data:image/png;base64,AAAA");
      await Promise.resolve();
    });
    expect(img.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    for (const c of ["bg-white", "border-edge"]) expect(classes(img)).toContain(c);
    expect(classes(img)).not.toContain("text-transparent");
  });

  it("Card: surface, borde line, radio de tarjeta y sin sombra", () => {
    render(<Card className="grid gap-2">contenido</Card>);
    const card = screen.getByText("contenido");
    for (const c of ["bg-surface", "border-(length:--stroke-quiet)", "border-line", "rounded-card", "text-fg", "grid", "gap-2"]) expect(classes(card)).toContain(c);
    expect(classes(card).some((c) => c.includes("shadow"))).toBe(false);
    expect(looseMotion(card)).toEqual([]);
  });
});
