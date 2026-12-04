// Catálogo web de Geeky (spec 9.4 y 9.9): las 38 acciones que un slide puede pedir más `idle`,
// `adjust` y `polish`, que solo usa la app. Cada entrada está comprobada contra `ACTIONS` del motor
// (paquete de Geeky 1.2.0) en `tests/unit/web/geekyActions.test.ts`. Este módulo no importa el paquete.

/**
 * `ms`: duración de la acción (un ciclo si es bucle). `min`: tamaño mínimo de caja en el que se lee
 * (la utilería de `tech-*` y `gg-*` es ilegible en pequeño). `reducedStill: false`: su pose quieta no
 * sirve con movimiento reducido y se salta directo al reposo.
 */
export type GeekyActionMeta = { ms: number; loop: boolean; min: "sm" | "lg"; reducedStill?: false };

const once = (ms: number, min: "sm" | "lg" = "sm"): GeekyActionMeta => ({ ms, loop: false, min });
const loop = (ms: number, min: "sm" | "lg" = "sm"): GeekyActionMeta => ({ ms, loop: true, min });

export const GEEKY_ACTIONS = {
  // solo internas
  idle: loop(6000),
  adjust: once(1800),
  polish: once(3400),
  // saludar
  greet: once(2400),
  waving: once(3200),
  // pensar
  thinking: loop(4000),
  idea: once(2400),
  // buscar, observar
  searching: loop(5000),
  review: loop(4000),
  "look-around": once(3600),
  // escribir, escuchar
  writing: loop(3000),
  listen: loop(3000),
  // señalar, llamar la atención
  point: once(2200),
  "get-attention": once(2600),
  // sí, no, quién sabe
  nod: once(1100),
  shake: once(1200),
  shrug: once(1700),
  // duda, sorpresa, tropiezo
  confused: once(2800),
  surprised: once(1600),
  failed: once(3600),
  dizzy: once(3200),
  // celebrar (la pose quieta de `jumping` es Geeky girado en el aire: con movimiento reducido no se pinta)
  celebrate: once(2600),
  jumping: { ...once(2600), reducedStill: false },
  love: once(3200),
  giggle: once(1300),
  // descanso
  yawn: once(3000),
  // procesar, red
  running: loop(3000),
  "tech-network": loop(5000, "lg"),
  "tech-connect": once(4800, "lg"),
  // tecnología
  "tech-portal": once(4800, "lg"),
  "tech-peek": once(5200, "lg"),
  "tech-blueprint": once(5400, "lg"),
  "tech-build": once(5000, "lg"),
  "tech-compile": once(5800, "lg"),
  "tech-debug": once(5600, "lg"),
  "tech-deploy": once(5000, "lg"),
  "tech-compress": once(4600, "lg"),
  "tech-reboot": once(4800, "lg"),
  "tech-focus": loop(4000, "lg"),
  // leer, aprender; certificado, logro
  "gg-mentor": once(6000, "lg"),
  "gg-certificate": once(5000, "lg"),
} as const satisfies Record<string, GeekyActionMeta>;

export type GeekyActionId = keyof typeof GEEKY_ACTIONS;

export type GeekyMood = "neutral" | "happy" | "joy" | "curious" | "focused" | "worried" | "surprised" | "love";
export const GEEKY_MOODS: readonly GeekyMood[] = [
  "neutral",
  "happy",
  "joy",
  "curious",
  "focused",
  "worried",
  "surprised",
  "love",
];

export type GeekySize = "sm" | "md" | "lg" | "xl" | "stage";
/** `zoom` de Geeky Live (1 = escenario de 64 unidades; en `sm` se acerca para que los lentes llenen la caja). */
export const GEEKY_SIZES: Record<GeekySize, { zoom: number; rank: 0 | 1 | 2 }> = {
  sm: { zoom: 1.3, rank: 0 },
  md: { zoom: 1, rank: 1 },
  lg: { zoom: 1, rank: 2 },
  xl: { zoom: 1, rank: 2 },
  stage: { zoom: 1, rank: 2 },
};

/** Acción que de verdad se reproduce: una con `min: "lg"` cae a `fallback` si `rank < 2`. La aplica `<Geeky>`; `data-action` muestra la ya ajustada. */
export function fitAction(action: GeekyActionId, size: GeekySize, fallback: GeekyActionId = "nod"): GeekyActionId {
  return GEEKY_ACTIONS[action].min === "lg" && GEEKY_SIZES[size].rank < 2 ? fallback : action;
}

/** Un id que llega de datos solo se usa si este bundle lo conoce (`Object.hasOwn`). */
export function toGeekyAction(id: string): GeekyActionId | null {
  return Object.hasOwn(GEEKY_ACTIONS, id) ? (id as GeekyActionId) : null;
}
