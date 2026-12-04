// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { FIT_BALLOON, fitBalloon, useFitBalloon } from "../../../src/features/participant/fitBalloon";

/*
 * Globo ajustado a su texto (V-telefono-6 / N3, 2.ª pasada visual): con `text-wrap: balance` y el ancho de su línea
 * más larga, una frase partida no deja medio globo vacío. jsdom no maqueta: las líneas se simulan con los
 * rectángulos que devolvería `Range.getClientRects`.
 */

type Rect = { left: number; right: number; top: number };

/** Simula que el texto del globo ocupa estas líneas (un rectángulo por línea). */
function stubLines(lines: Rect[] | null) {
  const original = document.createRange.bind(document);
  return vi.spyOn(document, "createRange").mockImplementation(() => {
    const range = original();
    Object.defineProperty(range, "getClientRects", {
      value: () => (lines ?? []).map((l) => ({ ...l, width: l.right - l.left, height: 20, bottom: l.top + 20, x: l.left, y: l.top })),
    });
    return range;
  });
}

function balloon(text: string): HTMLElement {
  const el = document.createElement("span");
  el.setAttribute("data-geeky-balloon", "");
  el.style.padding = "10px 14px";
  el.textContent = text;
  document.body.append(el);
  return el;
}

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  document.body.innerHTML = "";
});

describe("fitBalloon", () => {
  it("en dos o más líneas, el globo mide su línea más larga más el relleno (y 1 px de holgura)", () => {
    stubLines([
      { left: 114, right: 254, top: 400 },
      { left: 114, right: 270, top: 421 },
    ]);
    const el = balloon("Puedes dejar el teléfono a la vista.");
    fitBalloon(el);
    // 156 px de la línea más larga + 28 px de relleno + 1
    expect(el.style.inlineSize).toBe("185px");
  });

  it("en una línea no toca nada: el globo ya se ajusta solo a su contenido", () => {
    stubLines([{ left: 100, right: 160, top: 400 }]);
    const el = balloon("¡Hola!");
    el.style.inlineSize = "300px";
    fitBalloon(el);
    expect(el.style.inlineSize).toBe("");
  });

  it("vacío o sin poder medir, vuelve al ancho del tema", () => {
    stubLines(null);
    const empty = balloon("");
    empty.style.inlineSize = "200px";
    fitBalloon(empty);
    expect(empty.style.inlineSize).toBe("");
    const unmeasured = balloon("Aquí espero contigo, mientras tanto.");
    unmeasured.style.inlineSize = "200px";
    fitBalloon(unmeasured);
    expect(unmeasured.style.inlineSize).toBe("");
  });
});

describe("useFitBalloon", () => {
  function Host({ text }: { text: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useFitBalloon(ref);
    return (
      <div ref={ref} className={FIT_BALLOON}>
        <span data-geeky-balloon="" style={{ padding: "10px 14px" }}>
          {text}
        </span>
      </div>
    );
  }

  it("ajusta al montar y cada vez que cambia la frase; las líneas se equilibran con text-balance", async () => {
    stubLines([
      { left: 0, right: 120, top: 0 },
      { left: 0, right: 100, top: 21 },
    ]);
    const { container, rerender } = render(<Host text="Cuando empiece, esta pantalla cambia sola." />);
    const el = container.querySelector<HTMLElement>("[data-geeky-balloon]")!;
    expect(el.style.inlineSize).toBe("149px");
    expect(container.firstElementChild!.className).toContain("[&_[data-geeky-balloon]]:text-balance");

    vi.restoreAllMocks();
    stubLines([{ left: 0, right: 50, top: 0 }]);
    rerender(<Host text="¡Hola!" />);
    // el observador corre en una microtarea tras el cambio del texto
    await act(async () => {
      await Promise.resolve();
    });
    expect(el.style.inlineSize).toBe("");
  });
});
