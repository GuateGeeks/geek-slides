import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GEEKY_LINES, pickLine, type GeekyLineKey } from "../../../src/lib/geeky/lines";

/*
 * Reglas del banco de frases de Geeky (spec 9.7 y Anexo B) y barrido de choques con los textos que las
 * pruebas usan como localizador (spec 9.7 y 11.6; regla 7 del plan).
 */

const KEYS = Object.keys(GEEKY_LINES) as GeekyLineKey[];
const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];
/** Cada frase con su momento. */
const ALL: { key: GeekyLineKey; line: string }[] = KEYS.flatMap((key) => linesOf(key).map((line) => ({ key, line })));
/** Los momentos del proyector llevan el prefijo `projector`; el resto son del teléfono (Anexo B). */
const isProjector = (key: GeekyLineKey) => key.startsWith("projector");

describe("GEEKY_LINES: reglas del banco", () => {
  it("tiene 30 momentos y 122 frases", () => {
    expect(KEYS).toHaveLength(30);
    expect(ALL).toHaveLength(122);
    expect(KEYS.filter(isProjector)).toEqual(["projectorLobby", "projectorArrival", "projectorTimeUp", "projectorCheer"]);
  });

  it("cada momento tiene al menos 4 variantes", () => {
    expect(KEYS.filter((key) => linesOf(key).length < 4)).toEqual([]);
  });

  it("ninguna frase pasa de 90 caracteres ni trae espacios de más", () => {
    expect(ALL.filter(({ line }) => line.length > 90).map(({ line }) => line)).toEqual([]);
    expect(ALL.filter(({ line }) => /\s{2,}|^\s|\s$/.test(line)).map(({ line }) => line)).toEqual([]);
  });

  it("como mucho un signo de exclamación de cierre por frase", () => {
    expect(ALL.filter(({ line }) => (line.match(/!/g) ?? []).length > 1).map(({ line }) => line)).toEqual([]);
  });

  it("sin emoji ni los caracteres <, > y &", () => {
    expect(ALL.filter(({ line }) => /\p{Extended_Pictographic}/u.test(line)).map(({ line }) => line)).toEqual([]);
    expect(ALL.filter(({ line }) => /[<>&]/.test(line)).map(({ line }) => line)).toEqual([]);
  });

  it("toda frase termina con puntuación", () => {
    expect(ALL.filter(({ line }) => !/[.!?]$/.test(line)).map(({ line }) => line)).toEqual([]);
  });

  it("sin duplicados dentro de la superficie del teléfono ni dentro de la del proyector", () => {
    for (const surface of [false, true]) {
      const lines = ALL.filter(({ key }) => isProjector(key) === surface).map(({ line }) => line);
      const repeated = lines.filter((line, i) => lines.indexOf(line) !== i);
      expect(repeated).toEqual([]);
    }
  });

  it("los cierres de tiempo valen para cualquier reloj de la charla: nadie escribe con teclado ni lápiz", () => {
    // los cronómetros terminan tras un pitch que el público escucha, el descanso, Quick, Draw! o un quiz
    const closings = [...linesOf("timeUp"), ...linesOf("projectorTimeUp")].map((line) => line.toLocaleLowerCase("es"));
    expect(closings.filter((line) => /teclad|lápiz|lapiz|manos arriba|suelta/.test(line))).toEqual([]);
    expect(linesOf("timeUp")).toHaveLength(4);
    expect(linesOf("projectorTimeUp")).toHaveLength(4);
  });

  it("ninguna frase contiene una subcadena vetada", () => {
    // Las 26 de la spec 9.7, literales. «ana» es el alias de un e2e: descarta «mañana» y «ganas».
    const BANNED = [
      "gracias", "entra en", "respuesta recibida", "ya respondiste", "mira la pantalla principal", "esperando a que empiece",
      "la actividad se cerró", "la sesión terminó", "entraste como", "correcto", "correcta", "respuestas", "conectado",
      "acertaron", "resultados", "tu misión", "tu equipo", "participante", "pts", "puesto", "conectando", "cargando",
      "enviando", "ya estás dentro", "ana", "ahora",
    ];
    expect(BANNED).toHaveLength(26);
    const found = ALL.flatMap(({ key, line }) => {
      const low = line.toLocaleLowerCase("es");
      return BANNED.filter((banned) => low.includes(banned)).map((banned) => `[${key}] «${line}» contiene «${banned}»`);
    });
    expect(found).toEqual([]);
  });
});

// ——— Barrido de localizadores ———

type Locator = { file: string; text?: string; regex?: RegExp; shown: string };

/** La expresión del guion `e5-lines-check.mjs`: cada cadena o expresión regular que una prueba usa para localizar texto. */
const LOCATOR =
  /(?:getByText|getAllByText|findByText|queryByText|findAllByText|queryAllByText|toHaveText|toContainText|toHaveTextContent|hasText:)\s*\(?\s*(?:"((?:[^"\\]|\\.)*)"|`([^`$]*)`|\/((?:[^\/\\\n]|\\.)+)\/([a-z]*))/g;

function locatorsIn(dir: string, extensions: readonly string[]): Locator[] {
  const found: Locator[] = [];
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext)))
    .map((entry) => join(dir, entry.name))
    .sort();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const m of source.matchAll(LOCATOR)) {
      if (m[1] !== undefined) {
        let text = m[1];
        try {
          text = JSON.parse(`"${m[1]}"`) as string;
        } catch {
          /* un escape que JSON no conoce: se compara tal cual está escrito */
        }
        found.push({ file, text, shown: `"${text}"` });
      } else if (m[2] !== undefined) {
        found.push({ file, text: m[2], shown: `\`${m[2]}\`` });
      } else if (m[3] !== undefined) {
        try {
          found.push({ file, regex: new RegExp(m[3], (m[4] ?? "").replace(/[gy]/g, "")), shown: `/${m[3]}/${m[4] ?? ""}` });
        } catch {
          /* no es una expresión regular válida: no puede casar con nada */
        }
      }
    }
  }
  return found;
}

/**
 * Choque: el texto, en minúsculas, contiene la cadena del localizador (recortada, en minúsculas, de 2 caracteres
 * o más) o casa con su expresión regular. `ignoreSelf` no cuenta el localizador cuya cadena es igual al texto.
 */
function clashes(texts: readonly string[], locators: readonly Locator[], ignoreSelf: boolean): string[] {
  const found: string[] = [];
  for (const text of texts) {
    const low = text.toLowerCase();
    for (const locator of locators) {
      if (locator.text !== undefined) {
        const needle = locator.text.trim().toLowerCase();
        if (needle.length < 2) continue;
        if (ignoreSelf && locator.text === text) continue;
        if (low.includes(needle)) found.push(`«${text}» contiene el localizador ${locator.shown} de ${locator.file}`);
      } else if (locator.regex?.test(text)) {
        found.push(`«${text}» casa con el localizador ${locator.shown} de ${locator.file}`);
      }
    }
  }
  return found;
}

const E2E_LOCATORS = locatorsIn("tests/e2e", [".ts"]);
const UNIT_LOCATORS = locatorsIn("tests/unit/web", [".ts", ".tsx"]);

/** Textos nuevos de interfaz (spec 11.6); los que llevan un número, con un valor de ejemplo. */
const NEW_UI_TEXTS = [
  // teléfono
  "Conectado",
  "Tu equipo",
  "Mientras tanto, toca a Geeky.",
  "Solo puedes responder una vez.",
  "Quiz · 100 puntos",
  "Quiz · respuesta revelada",
  "+100",
  "puntos",
  "Tu respuesta",
  "Avisar al presentador",
  "Tengo una pregunta",
  "Me perdí",
  "Listo",
  "Enviar reacción: Aplauso",
  "Enviar reacción: Me encanta",
  "Enviar reacción: Me da risa",
  "Enviar reacción: Me sorprende",
  "Enviar reacción: Buenísimo",
  "Reacciones",
  "Aplaudir",
  "¡Aplaude!",
  "Quedan 7 s",
  "Saludar a Geeky",
  // proyector
  "Apunta la cámara de tu teléfono",
  "Aplausómetro",
  "Ronda terminada",
  "Pico de esta ronda: 60",
  // panel
  "Reacciones en el proyector",
  "Momentos",
  "Aplausómetro 10 s",
  "Aplausómetro 20 s",
  "Terminar ahora",
  "Quitar medidor",
  "Aplausómetro en pantalla",
  "Celebrar",
  "Estado de la sala",
  "Limpiar",
  // general
  "Esto está tardando. Revisa tu conexión y recarga la página.",
  "Geek Slides necesita JavaScript para funcionar.",
  "Algo salió mal.",
  "Recargar",
];

describe("GEEKY_LINES y textos nuevos: choques con localizadores de las pruebas", () => {
  it("el barrido encuentra localizadores en tests/e2e y en tests/unit/web", () => {
    expect(E2E_LOCATORS.length).toBeGreaterThan(10);
    expect(UNIT_LOCATORS.length).toBeGreaterThan(50);
  });

  it("la regla de choque: subcadena sin distinguir mayúsculas, o expresión regular; nombra frase, localizador y archivo", () => {
    const locators: Locator[] = [
      { file: "tests/e2e/uno.spec.ts", text: " LISTO ", shown: '" LISTO "' },
      { file: "tests/unit/web/Dos.test.tsx", regex: /^quedan \d+/i, shown: "/^quedan \\d+/i" },
      { file: "tests/e2e/uno.spec.ts", text: "x", shown: '"x"' },
      { file: "tests/e2e/uno.spec.ts", text: "Quedan 7 s", shown: '"Quedan 7 s"' },
    ];
    expect(clashes(["Listo, ya quedó.", "Quedan 7 s", "Nada que ver."], locators, false)).toEqual([
      '«Listo, ya quedó.» contiene el localizador " LISTO " de tests/e2e/uno.spec.ts',
      "«Quedan 7 s» casa con el localizador /^quedan \\d+/i de tests/unit/web/Dos.test.tsx",
      '«Quedan 7 s» contiene el localizador "Quedan 7 s" de tests/e2e/uno.spec.ts',
    ]);
    // el localizador que es igual al propio texto no cuenta para los textos nuevos
    expect(clashes(["Quedan 7 s"], locators.slice(2), true)).toEqual([]);
  });

  it("ninguna frase del banco contiene ni casa con un localizador de tests/e2e o tests/unit/web", () => {
    const choques = clashes(
      ALL.map(({ line }) => line),
      [...E2E_LOCATORS, ...UNIT_LOCATORS],
      false,
    );
    expect(choques).toEqual([]);
  });

  it("ningún texto nuevo de la interfaz (11.6) choca con un localizador de tests/e2e", () => {
    // Playwright en modo estricto casa por subcadena sin distinguir mayúsculas; el localizador que busca
    // exactamente ese texto es la prueba que lo comprueba a él y no cuenta.
    expect(clashes(NEW_UI_TEXTS, E2E_LOCATORS, true)).toEqual([]);
  });
});

describe("pickLine", () => {
  it("es pura: GEEKY_LINES[key][(index + lineOffset) % n]", () => {
    expect(pickLine("poke", 0, 0)).toBe("¡Hola!");
    expect(pickLine("poke", 4, 3)).toBe(GEEKY_LINES.poke[2]);
    expect(pickLine("poke", 4, 3)).toBe(pickLine("poke", 4, 3));
    for (const key of KEYS) {
      const lines = linesOf(key);
      for (let index = 0; index < 12; index++) {
        for (let lineOffset = 0; lineOffset < 12; lineOffset++) {
          expect(pickLine(key, index, lineOffset)).toBe(lines[(index + lineOffset) % lines.length]);
        }
      }
    }
  });

  it("nunca devuelve la misma frase en dos turnos seguidos", () => {
    for (const key of KEYS) {
      for (let lineOffset = 0; lineOffset < 12; lineOffset++) {
        for (let index = 0; index < 12; index++) {
          expect(pickLine(key, index + 1, lineOffset)).not.toBe(pickLine(key, index, lineOffset));
        }
      }
    }
  });
});
