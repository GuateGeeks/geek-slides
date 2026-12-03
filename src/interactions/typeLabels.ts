import type { Interaction } from "@geek-slides/shared";

/** Nombre de cada tipo de actividad tal como lo ve quien presenta (panel y reportes). */
export const TYPE_LABEL: Record<Interaction["type"], string> = {
  "multiple-choice": "Opción múltiple",
  "free-text": "Texto libre",
  scale: "Escala",
  "word-cloud": "Nube de palabras",
  quiz: "Quiz",
  pin: "Pin en plano",
  "team-vote": "Voto entre equipos",
  "team-link": "Entrega por equipo",
};
