import { describe, expect, it } from "vitest";
import { MIN_STAGE_GUTTER_PX, STAGE_EXIT_GUTTER_PX, pickProjectorSlot } from "../../../src/features/projector/geekySlot";

/*
 * Hueco de Geeky en el proyector en vivo (spec 9.10): margen del slide (`stage`), cabecera de la tabla de
 * puntos (`panel`), franja del Aplausómetro (`meter`, M29) o barra de unión (`bar`). Función pura.
 */
describe("pickProjectorSlot", () => {
  it("tabla de puntos → panel; medidor → meter; panel lateral o ancho → bar", () => {
    expect(pickProjectorSlot({ panel: "scoreboard", gutterPx: 300, meter: false })).toBe("panel");
    // la tabla manda aunque no haya margen medible
    expect(pickProjectorSlot({ panel: "scoreboard", gutterPx: 0, meter: false })).toBe("panel");
    // el medidor tiene su propio hueco, con globo: las frases del Aplausómetro (Anexo B) se ven (M29)
    expect(pickProjectorSlot({ panel: "none", gutterPx: 300, meter: true })).toBe("meter");
    expect(pickProjectorSlot({ panel: "side", gutterPx: 0, meter: true })).toBe("meter");
    expect(pickProjectorSlot({ panel: "side", gutterPx: 300, meter: false })).toBe("bar");
    expect(pickProjectorSlot({ panel: "wide", gutterPx: 300, meter: false })).toBe("bar");
    // ni viniendo de `stage` se queda en el margen con un panel abierto
    expect(pickProjectorSlot({ panel: "side", gutterPx: 300, meter: false, previous: "stage" })).toBe("bar");
    expect(pickProjectorSlot({ panel: "wide", gutterPx: 300, meter: false, previous: "stage" })).toBe("bar");
  });
  it("tabla de puntos con medidor → meter", () => expect(pickProjectorSlot({ panel: "scoreboard", gutterPx: 300, meter: true })).toBe("meter"));
  it("sin panel: 152 px → stage; 151 → bar", () => {
    expect(MIN_STAGE_GUTTER_PX).toBe(152);
    expect(pickProjectorSlot({ panel: "none", gutterPx: 152, meter: false })).toBe("stage");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 151, meter: false })).toBe("bar");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 290, meter: false })).toBe("stage");
    // jsdom y 4:3: margen 0 o no medible
    expect(pickProjectorSlot({ panel: "none", gutterPx: 0, meter: false })).toBe("bar");
    expect(pickProjectorSlot({ panel: "none", gutterPx: Number.NaN, meter: false })).toBe("bar");
  });
  it("histéresis: desde stage sigue en stage con 136 y cae a bar con 135; desde bar no sube con 151", () => {
    expect(STAGE_EXIT_GUTTER_PX).toBe(136);
    expect(pickProjectorSlot({ panel: "none", gutterPx: 136, meter: false, previous: "stage" })).toBe("stage");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 135, meter: false, previous: "stage" })).toBe("bar");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 151, meter: false, previous: "bar" })).toBe("bar");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 152, meter: false, previous: "bar" })).toBe("stage");
    // venir de la cabecera de la tabla no es estar en el margen: entra con el umbral alto
    expect(pickProjectorSlot({ panel: "none", gutterPx: 151, meter: false, previous: "panel" })).toBe("bar");
    expect(pickProjectorSlot({ panel: "none", gutterPx: 152, meter: false, previous: "panel" })).toBe("stage");
  });
});
