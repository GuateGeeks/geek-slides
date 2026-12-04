import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  CHEER_MAX_SECONDS,
  CHEER_MIN_SECONDS,
  CLAP_MAX_PER_WRITE,
  CLAP_RULE_GAP_MS,
  QUICK_STATUSES,
  REACTION_COUNT,
  REACTION_RULE_GAP_MS,
  STATUS_RULE_GAP_MS,
  type QuickStatus,
  type QuickStatusValue,
} from "../../../shared/src/index";

// Guarda de deriva: cambiar un rango en `shared/src/live.ts` exige cambiar `database.rules.json`, y al revés.
const rules = readFileSync("database.rules.json", "utf8");

it("las constantes coinciden con las reglas", () => {
  expect(rules).toContain(`+ ${REACTION_RULE_GAP_MS} <= now`);   // 700
  expect(rules).toContain(`+ ${STATUS_RULE_GAP_MS} <= now`);     // 1000
  expect(rules).toContain(`+ ${CLAP_RULE_GAP_MS} <= now`);       // 300
  expect(rules).toContain(`newData.val() <= ${REACTION_COUNT - 1} `);   // e <= 4
  expect(rules).toContain(`newData.val() <= ${CLAP_MAX_PER_WRITE} `);   // n <= 8
  for (const s of [...QUICK_STATUSES, "ninguno"]) expect(rules).toContain(`newData.val() === '${s}'`);
});

it("límites del aplausómetro", () => expect([CHEER_MIN_SECONDS, CHEER_MAX_SECONDS]).toEqual([5, 30]));

it("los valores son los de la spec 10.1", () => {
  expect(REACTION_COUNT).toBe(5);
  expect(QUICK_STATUSES).toEqual(["pregunta", "perdido", "listo"]);
  expect([REACTION_RULE_GAP_MS, STATUS_RULE_GAP_MS, CLAP_RULE_GAP_MS]).toEqual([700, 1000, 300]);
  expect(CLAP_MAX_PER_WRITE).toBe(8);
});

it("cada separación está en la regla de su ruta, y cada rango en su hoja", () => {
  type Hoja = { ".validate": string };
  type Nodo = { $uid: { ".write": string } & Record<string, Hoja | string> };
  const sid = (JSON.parse(rules) as { rules: { liveSessions: { $sid: Record<string, Nodo> } } }).rules.liveSessions.$sid;
  const escribir = (ruta: string) => sid[ruta]!.$uid[".write"];
  const validar = (ruta: string, hoja: string) => (sid[ruta]!.$uid[hoja] as Hoja)[".validate"];
  expect(escribir("reactions")).toContain(`data.child('at').val() + ${REACTION_RULE_GAP_MS} <= now`);
  expect(escribir("status")).toContain(`data.child('at').val() + ${STATUS_RULE_GAP_MS} <= now`);
  expect(escribir("claps")).toContain(`data.child('at').val() + ${CLAP_RULE_GAP_MS} <= now`);
  expect(validar("reactions", "e")).toContain(`newData.val() >= 0 && newData.val() <= ${REACTION_COUNT - 1} `);
  expect(validar("claps", "n")).toContain(`newData.val() >= 1 && newData.val() <= ${CLAP_MAX_PER_WRITE} `);
  // los estados de la regla son exactamente QUICK_STATUSES más «ninguno»
  const estados = [...validar("status", "s").matchAll(/newData\.val\(\) === '([^']+)'/g)].map((m) => m[1]);
  const esperados: QuickStatusValue[] = [...QUICK_STATUSES, "ninguno"];
  expect(estados).toEqual(esperados);
});

it("los tipos derivan de la lista", () => {
  const uno: QuickStatus = QUICK_STATUSES[0];
  const valor: QuickStatusValue = "ninguno";
  expect([uno, valor]).toEqual(["pregunta", "ninguno"]);
});
