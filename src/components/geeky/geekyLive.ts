// Frontera del chunk diferido: es el único módulo de la app que importa código de Geeky Live, y solo esto
// (el asistente y lo demás se descartan al empaquetar). Se carga con `loadGeekyLive()`, nunca con un import estático.
export { createGeekyLive } from "@guategeeks/geeky";
export type { GeekyActor, GeekyLiveOptions } from "@guategeeks/geeky";
