import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GEEKY_SAY_MAX,
  GEEKY_SLIDE_ACTIONS,
  orderSlides,
  parsePresentation,
  type PresentationFile,
} from "../../../shared/src/index";

const file = JSON.parse(readFileSync("presentaciones/ia-en-tus-manos.json", "utf8")) as PresentationFile;
const slides = file.slides;
const minutes = slides.map((s) => s.plannedMinute);

/** Slides obligatorios del brief: id → [minuto planificado, tipo de actividad o null]. */
const REQUIRED: Record<string, [number, string | null]> = {
  portada: [0, null],
  "como-participar": [2, null],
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
  "repaso-quickdraw": [80, "quiz"],
  "repaso-fuente": [82, "quiz"],
  "seccion-reto": [84, null],
  "demo-app": [85, null],
  equipos: [90, null],
  misiones: [92, null],
  entregables: [94, null],
  rubrica: [96, null],
  "trabajo-investigar": [97, null],
  pulso: [108, "multiple-choice"],
  "trabajo-crear": [118, null],
  entrega: [133, "team-link"],
  pitches: [140, null],
  voto: [156, "team-vote"],
  puntos: [160, null],
  reconocimientos: [161, null],
  "enc-confianza-despues": [165, "scale"],
  aprendizaje: [168, "free-text"],
  "eval-evento": [172, "scale"],
  kit: [175, null],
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
    for (const m of [0, 10, 20, 35, 55, 70, 80, 84, 97, 118, 140, 156, 165]) expect(minutes).toContain(m);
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

  it("lo que ve el público no lleva [POR DEFINIR]: los pendientes van solo en las notas", () => {
    // Todo salvo `notes` llega al proyector o a los teléfonos (títulos, cintas, cuerpos, enlaces, actividades, equipos).
    const visible = JSON.stringify({ ...file, slides: slides.map(({ notes: _notes, ...rest }) => rest) });
    expect(visible).not.toMatch(/POR DEFINIR/i);
    // El Wi-Fi no se conoce aún: el slide remite al cartel de la sala y las notas recuerdan rellenarlo.
    const participar = slides.find((s) => s.id === "como-participar")!;
    expect(participar.content.body).toMatch(/Wi-Fi/);
    expect(participar.content.body).toMatch(/cartel/);
    expect(participar.phone?.body ?? "").toMatch(/cartel/);
    expect(participar.notes).toMatch(/\[POR DEFINIR: [^\]]*Wi-Fi[^\]]*\]/);
  });

  it("ningún slide con actividad repite la pregunta en su cuerpo (el panel de resultados ya la muestra)", () => {
    const norm = (t: string) => t.replace(/[*_#>\s]+/g, " ").trim().toLowerCase();
    for (const s of slides) {
      if (!s.interaction) continue;
      expect(norm(s.content.body).includes(norm(s.interaction.prompt)), s.id).toBe(false);
    }
  });

  it("las notas dicen cuándo pulsar los Momentos, como la agenda de la guía", () => {
    const notes = (id: string) => slides.find((s) => s.id === id)?.notes ?? "";
    const pitches = notes("pitches");
    expect(pitches).toContain("Aplausómetro 10 s");
    expect(pitches).toContain("Quitar medidor");
    expect(pitches).toMatch(/no es un puntaje/i);
    // Con un póster en pantalla el medidor no se ve: antes de lanzarlo se vuelve a la ventana del proyector.
    expect(pitches).toMatch(/vuelve a la ventana del proyector/i);
    expect(notes("reconocimientos")).toContain("Celebrar");
    const cierre = notes("cierre");
    expect(cierre).toContain("Celebrar");
    expect(cierre.indexOf("Celebrar")).toBeLessThan(cierre.indexOf("Finalizar sesión"));
    for (const id of ["trabajo-investigar", "trabajo-crear"]) expect(notes(id), id).toContain("Estado de la sala");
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

/**
 * Tabla 12.1 de la spec de la Entrega 4 con los cambios de la ola de arreglos: los slides con Geeky, su acción y
 * su frase (sin `say` = solo acción). `equipos` ya no lleva Geeky (su frase llegaba antes de formar los equipos y la
 * señal de «equipos formados» ya reacciona en su momento); tres frases que repetían el slide se cambiaron.
 * Desde las mejoras de la charla (2026-12-04) también lo llevan el repaso tras la pausa y la demo «De idea a app».
 */
const EXPECTED: Record<string, { action: string; say?: string }> = {
  portada: { action: "greet", say: "Hola. Soy Geeky y hoy los acompaño." },
  "como-participar": { action: "point", say: "A mí también me vas a ver en tu pantalla." },
  "seccion-ia": { action: "thinking", say: "Empecemos por lo básico." },
  "ia-en-simple": { action: "idea" },
  reglas: { action: "nod", say: "Son pocas y se cumplen fácil." },
  "seccion-quickdraw": { action: "writing", say: "A dibujar se ha dicho." },
  "quickdraw-idea": { action: "idea" },
  "seccion-prompt": { action: "gg-mentor", say: "Yo aprendí a preguntar a fuerza de intentos." },
  "prompt-plantilla": { action: "tech-blueprint" },
  "seccion-verificar": { action: "searching", say: "Antes de creer, miremos de cerca." },
  "caso-revelacion": { action: "surprised", say: "Yo también me la creí." },
  pausa: { action: "yawn", say: "Me tomo un respiro con ustedes." },
  "repaso-quickdraw": { action: "waving", say: "Volví con pilas nuevas. ¿Y ustedes?" },
  "seccion-reto": { action: "tech-build", say: "Yo pongo las herramientas; las ideas son suyas." },
  "demo-app": { action: "tech-compile", say: "Miren cómo unas palabras se vuelven algo que funciona." },
  "trabajo-investigar": { action: "tech-focus" },
  entrega: { action: "tech-deploy", say: "Hora de entregar." },
  pitches: { action: "listen", say: "Soy todo oídos." },
  reconocimientos: { action: "gg-certificate" },
  kit: { action: "point", say: "Esto se lo llevan a casa." },
  cierre: { action: "love", say: "Fue un gusto. Hasta la próxima." },
};

/**
 * Las 26 subcadenas que enumera la spec 9.7, literales. No se usa la lista del guion del prototipo
 * (e5-lines-check.mjs): trae "antes" y haría fallar el say de seccion-verificar.
 */
const VETADAS = [
  "gracias", "entra en", "respuesta recibida", "ya respondiste", "mira la pantalla principal",
  "esperando a que empiece", "la actividad se cerró", "la sesión terminó", "entraste como", "correcto",
  "correcta", "respuestas", "conectado", "acertaron", "resultados", "tu misión", "tu equipo", "participante",
  "pts", "puesto", "conectando", "cargando", "enviando", "ya estás dentro", "ana", "ahora",
];

/** Acciones de bucle del catálogo. Literal: esta prueba no importa código web. */
const LOOPS = ["thinking", "searching", "review", "running", "listen", "writing", "tech-network", "tech-focus"];

describe("Geeky en el deck de la charla (Entrega 4, spec 12.1)", () => {
  const withGeeky = orderSlides(slides).filter((s) => s.geeky !== undefined);

  it("el deck sigue siendo válido y tiene 53 slides", () => {
    const r = parsePresentation(file);
    expect(r.ok, r.ok ? "" : r.issues.join("\n")).toBe(true);
    expect(slides).toHaveLength(53);
  });

  it("exactamente los 21 slides de la tabla llevan geeky, con su acción y su frase", () => {
    expect(Object.keys(EXPECTED)).toHaveLength(21);
    expect(Object.fromEntries(withGeeky.map((s) => [s.id, s.geeky]))).toEqual(EXPECTED);
    // El orden de la tabla es el de proyección.
    expect(withGeeky.map((s) => s.id)).toEqual(Object.keys(EXPECTED));
    for (const s of withGeeky) expect(GEEKY_SLIDE_ACTIONS, s.id).toContain(s.geeky!.action);
  });

  it("cada say tiene como mucho 90 unidades y ninguna contiene una subcadena vetada", () => {
    expect(GEEKY_SAY_MAX).toBe(90);
    expect(VETADAS).toHaveLength(26);
    const says = withGeeky.filter((s) => s.geeky!.say !== undefined).map((s) => [s.id, s.geeky!.say!] as const);
    expect(says).toHaveLength(16);
    for (const [id, say] of says) {
      expect(say.length, id).toBeGreaterThan(0);
      expect(say.length, id).toBeLessThanOrEqual(GEEKY_SAY_MAX);
      const lower = say.toLowerCase();
      for (const v of VETADAS) expect(lower.includes(v), `${id}: «${say}» contiene «${v}»`).toBe(false);
    }
  });

  it("ningún say repite una palabra de cinco letras o más del título, la cinta o el cuerpo del slide", () => {
    // El globo sale en el proyector, junto al slide: si repite lo que ya está escrito suena a eco, no a compañía.
    const words = (t: string) =>
      new Set(
        t
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .toLowerCase()
          .split(/[^\p{L}\d]+/u)
          .filter((w) => w.length >= 5),
      );
    for (const s of withGeeky) {
      if (s.geeky!.say === undefined) continue;
      const slideWords = words([s.title, s.kicker ?? "", s.content.body].join(" "));
      const repeated = [...words(s.geeky!.say)].filter((w) => slideWords.has(w));
      expect(repeated, `${s.id}: «${s.geeky!.say}»`).toEqual([]);
    }
  });

  it("no hay dos slides consecutivos con geeky cuyas acciones sean ambas de bucle", () => {
    for (const a of LOOPS) expect(GEEKY_SLIDE_ACTIONS, a).toContain(a);
    expect(withGeeky.some((s) => LOOPS.includes(s.geeky!.action))).toBe(true);
    for (let i = 1; i < withGeeky.length; i++) {
      const prev = withGeeky[i - 1]!;
      const cur = withGeeky[i]!;
      const both = LOOPS.includes(prev.geeky!.action) && LOOPS.includes(cur.geeky!.action);
      expect(both, `${prev.id} (${prev.geeky!.action}) → ${cur.id} (${cur.geeky!.action})`).toBe(false);
    }
  });

  it("el deck de demo: solo slide-01 lleva geeky (waving, «Hola. Qué bueno verlos.») y sigue siendo válido", () => {
    const demo = JSON.parse(readFileSync("examples/presentacion-demo.json", "utf8")) as PresentationFile;
    const r = parsePresentation(demo);
    expect(r.ok, r.ok ? "" : r.issues.join("\n")).toBe(true);
    expect(Object.fromEntries(demo.slides.filter((s) => s.geeky !== undefined).map((s) => [s.id, s.geeky]))).toEqual({
      "slide-01": { action: "waving", say: "Hola. Qué bueno verlos." },
    });
    // «Bienvenida» es el único slide sin actividad: el e2e (spec 15.5, paso 11) vuelve a él para ver la señal.
    expect(demo.slides.find((s) => s.id === "slide-01")?.interaction).toBeNull();
    const say = demo.slides.find((s) => s.id === "slide-01")?.geeky?.say ?? "";
    expect(say.length).toBeLessThanOrEqual(GEEKY_SAY_MAX);
    for (const v of VETADAS) expect(say.toLowerCase().includes(v), `demo: contiene «${v}»`).toBe(false);
  });
});
