import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePresentation, type PresentationFile } from "../../../shared/src/index";

const file = JSON.parse(readFileSync("presentaciones/ia-en-tus-manos.json", "utf8")) as PresentationFile;
const slides = file.slides;
const minutes = slides.map((s) => s.plannedMinute);

/** Slides obligatorios del brief: id → [minuto planificado, tipo de actividad o null]. */
const REQUIRED: Record<string, [number, string | null]> = {
  portada: [0, null],
  "como-participar": [2, null],
  "enc-experiencia": [3, "multiple-choice"],
  "enc-palabra": [5, "word-cloud"],
  "enc-confianza-antes": [7, "scale"],
  "enc-mapa": [8, "pin"],
  "seccion-ia": [10, null],
  "ia-en-simple": [11, null],
  "quiz-seguridad": [13, "quiz"],
  "quiz-prompt": [15, "quiz"],
  reglas: [17, null],
  "seccion-quickdraw": [20, null],
  "quickdraw-jugar": [21, null],
  "quickdraw-aciertos": [28, "multiple-choice"],
  "quickdraw-reflexion": [30, "free-text"],
  "quickdraw-idea": [33, null],
  "seccion-prompt": [35, null],
  "prompt-v1": [36, null],
  "prompt-plantilla": [41, null],
  "prompt-v2": [43, null],
  "prompt-mejora": [50, "free-text"],
  "prompt-ingrediente": [53, "multiple-choice"],
  "seccion-verificar": [55, null],
  caso: [56, null],
  "caso-creer": [57, "multiple-choice"],
  "caso-investigar": [58, null],
  "caso-hallazgo": [63, "free-text"],
  "caso-revelacion": [66, null],
  "verificar-pasos": [67, null],
  "quiz-privacidad": [68, "quiz"],
  pausa: [70, null],
  "seccion-reto": [80, null],
  equipos: [81, null],
  misiones: [84, null],
  entregables: [87, null],
  "trabajo-investigar": [90, null],
  pulso: [105, "multiple-choice"],
  "trabajo-crear": [115, null],
  entrega: [132, "team-link"],
  pitches: [140, null],
  voto: [156, "team-vote"],
  puntos: [160, null],
  reconocimientos: [161, null],
  "enc-confianza-despues": [165, "scale"],
  aprendizaje: [168, "free-text"],
  "eval-evento": [172, "scale"],
  sugerencia: [174, "free-text"],
  kit: [176, null],
  cierre: [179, null],
};

describe("presentaciones/ia-en-tus-manos.json", () => {
  it("es una presentación válida", () => {
    const r = parsePresentation(file);
    expect(r.ok, r.ok ? "" : r.issues.join("\n")).toBe(true);
  });

  it("tiene todos los slides obligatorios con su minuto y su actividad", () => {
    for (const [id, [minute, type]] of Object.entries(REQUIRED)) {
      const s = slides.find((x) => x.id === id);
      expect(s, `falta el slide ${id}`).toBeDefined();
      expect(s!.plannedMinute, id).toBe(minute);
      if (type === null) {
        expect(s!.interaction, id).toBeNull();
      } else {
        expect(s!.interaction?.type, id).toBe(type);
        expect(s!.interaction?.id, id).toBe(`act-${id}`);
      }
    }
    expect(slides.length).toBeLessThanOrEqual(55);
  });

  it("todos los slides van en una sola fila, en orden", () => {
    slides.forEach((s, i) => {
      expect(s.h, s.id).toBe(i);
      expect(s.v, s.id).toBe(0);
    });
  });

  it("la agenda cubre 0–180 sin retroceder", () => {
    for (const s of slides) expect(s.plannedMinute, `${s.id} sin plannedMinute`).toEqual(expect.any(Number));
    const ms = minutes as number[];
    expect(ms[0]).toBe(0);
    expect(ms.at(-1)!).toBeLessThanOrEqual(180);
    for (let i = 1; i < ms.length; i++) expect(ms[i]!, slides[i]!.id).toBeGreaterThanOrEqual(ms[i - 1]!);
  });

  it("marca cada bloque de la agenda", () => {
    for (const m of [0, 10, 20, 35, 55, 70, 80, 90, 115, 140, 156, 165]) expect(minutes).toContain(m);
  });

  it("usa todos los tipos de actividad y 8 equipos", () => {
    const types = new Set(slides.map((s) => s.interaction?.type).filter(Boolean));
    for (const t of ["multiple-choice", "free-text", "scale", "word-cloud", "quiz", "pin", "team-vote", "team-link"]) {
      expect(types, t).toContain(t);
    }
    expect(file.settings?.teams?.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"]);
    expect(file.settings).toMatchObject({ liveResults: true, autoApproveText: false });
    expect(slides.find((s) => s.id === "puntos")?.scoreboard).toBe(true);
    const after = slides.find((s) => s.id === "enc-confianza-despues")?.interaction;
    expect(after?.type === "scale" && after.config.compareWith).toBe("act-enc-confianza-antes");
  });

  it("las reglas no prometen moderación siempre: normalmente se revisa antes de proyectar", () => {
    const body = slides.find((s) => s.id === "reglas")?.phone?.body ?? "";
    expect(body).not.toContain("pasa por moderación");
    expect(body).toMatch(/normalmente/i);
  });

  it("las notas de la tabla de puntos explican el interruptor de alias", () => {
    const notes = slides.find((s) => s.id === "puntos")?.notes ?? "";
    expect(notes).toContain("Mostrar alias en la tabla del proyector");
    expect(notes).toContain("Participante N");
  });

  it("todos los enlaces son https y cada slide tiene notas", () => {
    for (const s of slides) {
      expect(s.notes?.trim(), `${s.id} sin notas`).toBeTruthy();
      for (const l of s.phone?.links ?? []) expect(l.url, s.id).toMatch(/^https:\/\//);
    }
  });

  it("ningún phone.body lleva enlaces Markdown (los enlaces van en phone.links)", () => {
    for (const s of slides) expect(s.phone?.body ?? "", s.id).not.toContain("](http");
  });

  it("los quiz valen 100 puntos y las actividades las controla quien presenta", () => {
    for (const s of slides) {
      const it = s.interaction;
      if (!it) continue;
      expect(it.revealPolicy).toBe("presenter-controlled");
      if (it.type === "quiz") {
        expect(it.config.points, s.id).toBe(100);
        // Sin límite propio: los 30 s correrían desde que se entra al slide, antes de terminar de leer la pregunta.
        // El facilitador inicia el cronómetro sugerido de 30 s desde el panel.
        expect(it.timeLimitSeconds, s.id).toBeNull();
        expect(s.timerSeconds, s.id).toBe(30);
        expect(s.notes, s.id).toContain("Iniciar 0:30");
        expect(s.notes, s.id).toContain("se cierra solo");
      }
    }
  });
});
