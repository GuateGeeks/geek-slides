// shared/src/geeky.ts — única ubicación del catálogo; `shared` no importa el paquete de Geeky
export const GEEKY_SLIDE_ACTIONS = [
  "greet", "waving", "thinking", "idea", "searching", "review", "look-around", "writing", "listen",
  "point", "get-attention", "nod", "shake", "shrug", "confused", "surprised", "failed", "dizzy",
  "celebrate", "jumping", "love", "giggle", "yawn",
  "running", "tech-network", "tech-connect", "tech-portal", "tech-peek", "tech-blueprint", "tech-build",
  "tech-compile", "tech-debug", "tech-deploy", "tech-compress", "tech-reboot", "tech-focus",
  "gg-mentor", "gg-certificate",
] as const;                                                    // 38 ids, tal cual los de Geeky Live 1.2.0
export type GeekySlideAction = (typeof GEEKY_SLIDE_ACTIONS)[number];
export const GEEKY_SAY_MAX = 90;                               // unidades UTF-16
export type SlideGeeky = { action: GeekySlideAction; say?: string };
