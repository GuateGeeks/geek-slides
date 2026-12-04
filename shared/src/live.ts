// shared/src/live.ts — solo lo que el esquema y las reglas reflejan. Cambiar un rango exige cambiar `database.rules.json`.
export const REACTION_COUNT = 5;                                   // regla: e 0..4. La lista solo crece por el final
export const QUICK_STATUSES = ["pregunta", "perdido", "listo"] as const;
export type QuickStatus = (typeof QUICK_STATUSES)[number];
export type QuickStatusValue = QuickStatus | "ninguno";           // «ninguno» se escribe en vez de borrar
export const REACTION_RULE_GAP_MS = 700;                           // separación mínima entre escrituras del mismo uid (reloj del servidor)
export const STATUS_RULE_GAP_MS = 1000;
export const CLAP_RULE_GAP_MS = 300;
export const CLAP_MAX_PER_WRITE = 8;
export const CHEER_MIN_SECONDS = 5;
export const CHEER_MAX_SECONDS = 30;
