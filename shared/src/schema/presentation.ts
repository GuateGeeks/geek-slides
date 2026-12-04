import { z } from "zod";
import "../locale";
import { idSchema } from "../ids";
import { GEEKY_SAY_MAX, GEEKY_SLIDE_ACTIONS, type SlideGeeky } from "../geeky";
import { isHttpsUrl } from "../https-url";
import type { Interaction } from "../interactions/types";
import type { Team } from "../teams";

export type { Interaction };

export const MAX_PRESENTATION_BYTES = 1_000_000;

const trimmedText = (min: number, max: number) =>
  z.string().min(min, `debe tener al menos ${min} carácter(es)`).max(max, `no puede superar ${max} caracteres`);

const httpsUrl = z.string().max(500, "no puede superar 500 caracteres").refine(isHttpsUrl, "la URL debe ser https");

const multipleChoiceConfigSchema = z
  .strictObject({
    options: z
      .array(z.strictObject({ id: idSchema, label: trimmedText(1, 200) }))
      .min(2, "se requieren al menos 2 opciones")
      .max(20, "se permiten como máximo 20 opciones"),
    multiple: z.boolean(),
    minSelections: z.number().int(),
    maxSelections: z.number().int(),
  })
  .superRefine((c, ctx) => {
    const seen = new Set<string>();
    c.options.forEach((o, i) => {
      if (seen.has(o.id)) {
        ctx.addIssue({ code: "custom", path: ["options", i, "id"], message: `opción duplicada "${o.id}"` });
      }
      seen.add(o.id);
    });
    if (c.minSelections < 1) {
      ctx.addIssue({ code: "custom", path: ["minSelections"], message: "minSelections debe ser al menos 1" });
    }
    if (c.maxSelections < c.minSelections) {
      ctx.addIssue({ code: "custom", path: ["maxSelections"], message: "maxSelections no puede ser menor que minSelections" });
    }
    if (c.maxSelections > c.options.length) {
      ctx.addIssue({ code: "custom", path: ["maxSelections"], message: "maxSelections no puede superar el número de opciones" });
    }
    if (!c.multiple && c.maxSelections !== 1) {
      ctx.addIssue({ code: "custom", path: ["maxSelections"], message: "maxSelections debe ser 1 cuando multiple es false" });
    }
  });

const freeTextConfigSchema = z.strictObject({
  maxLength: z
    .number()
    .int("maxLength debe ser entero")
    .min(1, "maxLength debe ser al menos 1")
    .max(2000, "maxLength no puede superar 2000"),
});

const wordCloudConfigSchema = z.strictObject({
  maxWords: z
    .number()
    .int("maxWords debe ser entero")
    .min(1, "maxWords debe ser al menos 1")
    .max(5, "maxWords no puede superar 5"),
  maxWordLength: z
    .number()
    .int("maxWordLength debe ser entero")
    .min(1, "maxWordLength debe ser al menos 1")
    .max(40, "maxWordLength no puede superar 40"),
});

const quizConfigSchema = z
  .strictObject({
    options: z
      .array(z.strictObject({ id: idSchema, label: trimmedText(1, 200) }))
      .min(2, "se requieren al menos 2 opciones")
      .max(6, "se permiten como máximo 6 opciones"),
    correctOptionId: idSchema,
    points: z
      .number()
      .int("points debe ser entero")
      .min(10, "points debe ser al menos 10")
      .max(1000, "points no puede superar 1000"),
  })
  .superRefine((c, ctx) => {
    const seen = new Set<string>();
    c.options.forEach((o, i) => {
      if (seen.has(o.id)) ctx.addIssue({ code: "custom", path: ["options", i, "id"], message: `opción duplicada "${o.id}"` });
      seen.add(o.id);
    });
    if (!seen.has(c.correctOptionId)) {
      ctx.addIssue({ code: "custom", path: ["correctOptionId"], message: "correctOptionId debe ser el id de una de las opciones" });
    }
  });

const pinConfigSchema = z.strictObject({
  xMinLabel: trimmedText(0, 40),
  xMaxLabel: trimmedText(0, 40),
  yMinLabel: trimmedText(0, 40),
  yMaxLabel: trimmedText(0, 40),
  imageUrl: httpsUrl.nullable(),
});

const scaleConfigSchema = z
  .strictObject({
    min: z.number(),
    max: z.number(),
    step: z.number(),
    minLabel: trimmedText(0, 50),
    maxLabel: trimmedText(0, 50),
    compareWith: idSchema.optional(),
  })
  .superRefine((c, ctx) => {
    if (!(c.min < c.max)) {
      ctx.addIssue({ code: "custom", path: ["max"], message: "max debe ser mayor que min" });
    }
    if (!(c.step > 0)) {
      ctx.addIssue({ code: "custom", path: ["step"], message: "step debe ser mayor que 0" });
    } else if (c.min < c.max) {
      const steps = (c.max - c.min) / c.step;
      if (steps > 100 + 1e-9) {
        ctx.addIssue({ code: "custom", path: ["step"], message: "la escala admite como máximo 100 pasos entre min y max" });
      } else if (Math.abs(steps - Math.round(steps)) > 1e-9) {
        ctx.addIssue({ code: "custom", path: ["step"], message: "step debe dividir exactamente el rango (max − min)" });
      }
    }
  });

const teamVoteConfigSchema = z.strictObject({ allowOwnTeam: z.boolean() });

const teamLinkConfigSchema = z.strictObject({
  noteMaxLength: z
    .number()
    .int("noteMaxLength debe ser entero")
    .min(0, "noteMaxLength no puede ser negativo")
    .max(300, "noteMaxLength no puede superar 300"),
});

const revealPolicy = z.literal("presenter-controlled", { error: 'revealPolicy debe ser "presenter-controlled"' });
const timeLimit = z
  .number()
  .int()
  .min(5, "timeLimitSeconds debe ser null o un entero entre 5 y 3600")
  .max(3600, "timeLimitSeconds debe ser null o un entero entre 5 y 3600")
  .nullable();

const base = {
  id: idSchema,
  prompt: trimmedText(1, 500),
  revealPolicy,
  allowUpdate: z.boolean(),
  timeLimitSeconds: timeLimit,
};
const mode = <T extends string>(m: T) =>
  z.literal(m, { error: `resultMode incompatible con el tipo de actividad (se esperaba "${m}")` });

const multipleChoiceMode = z.literal(["bar-chart", "donut"], {
  error: 'resultMode incompatible con el tipo de actividad (se esperaba "bar-chart" o "donut")',
});

export const interactionSchema = z.discriminatedUnion(
  "type",
  [
    z.strictObject({ ...base, type: z.literal("multiple-choice"), config: multipleChoiceConfigSchema, resultMode: multipleChoiceMode }),
    z.strictObject({ ...base, type: z.literal("free-text"), config: freeTextConfigSchema, resultMode: mode("moderated-list") }),
    z.strictObject({ ...base, type: z.literal("scale"), config: scaleConfigSchema, resultMode: mode("distribution") }),
    z.strictObject({ ...base, type: z.literal("word-cloud"), config: wordCloudConfigSchema, resultMode: mode("word-cloud") }),
    z.strictObject({ ...base, type: z.literal("quiz"), config: quizConfigSchema, resultMode: mode("quiz") }),
    z.strictObject({ ...base, type: z.literal("pin"), config: pinConfigSchema, resultMode: mode("scatter") }),
    z.strictObject({ ...base, type: z.literal("team-vote"), config: teamVoteConfigSchema, resultMode: mode("bar-chart") }),
    z.strictObject({ ...base, type: z.literal("team-link"), config: teamLinkConfigSchema, resultMode: mode("gallery") }),
  ],
  { error: "tipo de actividad desconocido" },
);

export type Layout = "content" | "title" | "section" | "statement";

export type PhoneContent = { body?: string; links?: { label: string; url: string }[] };

const phoneSchema = z.strictObject({
  body: z.string().max(2000, "no puede superar 2000 caracteres").optional(),
  links: z
    .array(z.strictObject({ label: trimmedText(1, 60), url: httpsUrl }))
    .max(6, "se permiten como máximo 6 enlaces")
    .optional(),
});

const teamSchema = z.strictObject({ id: idSchema, name: trimmedText(1, 40), mission: trimmedText(1, 300) });

/**
 * Frase del globo de Geeky: una sola línea de texto del presentador. Se pinta como nodo de texto, nunca como Markdown.
 * `GEEKY_SAY_MAX` son unidades UTF-16 (lo que recorta el globo), y `.max()` de Zod cuenta puntos de código: el primer
 * `refine` cubre la diferencia (emoji y demás caracteres de dos unidades) sin repetir el mensaje cuando `.max()` ya falló.
 */
const geekySay = trimmedText(1, GEEKY_SAY_MAX)
  .refine((s) => s.length <= GEEKY_SAY_MAX || [...s].length > GEEKY_SAY_MAX, `no puede superar ${GEEKY_SAY_MAX} caracteres`)
  .refine((s) => s.trim() !== "", "no puede estar en blanco")
  .refine((s) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s), "debe ser una sola línea, sin caracteres de control");

const slideSchema = z.strictObject({
  id: idSchema,
  h: z.number().int().min(0),
  v: z.number().int().min(0),
  title: trimmedText(1, 200),
  content: z.strictObject({ type: z.literal("markdown"), body: z.string().max(20_000, "no puede superar 20000 caracteres") }),
  notes: z.string().max(10_000, "no puede superar 10000 caracteres").optional(),
  interaction: interactionSchema.nullable(),
  layout: z.enum(["content", "title", "section", "statement"], { error: "layout desconocido" }).optional(),
  kicker: trimmedText(0, 80).optional(),
  plannedMinute: z.number().int("debe ser entero").min(0, "debe estar entre 0 y 1440").max(1440, "debe estar entre 0 y 1440").optional(),
  timerSeconds: z.number().int("debe ser entero").min(5, "debe estar entre 5 y 7200").max(7200, "debe estar entre 5 y 7200").optional(),
  phone: phoneSchema.optional(),
  scoreboard: z.boolean().optional(),
  geeky: z
    .strictObject({ action: z.enum(GEEKY_SLIDE_ACTIONS, { error: "acción de Geeky desconocida" }), say: geekySay.optional() })
    .optional(),
});

export type Slide = {
  id: string;
  h: number;
  v: number;
  title: string;
  content: { type: "markdown"; body: string };
  notes?: string;
  interaction: Interaction | null;
  layout?: Layout;
  kicker?: string;
  plannedMinute?: number;
  timerSeconds?: number;
  phone?: PhoneContent;
  scoreboard?: boolean;
  geeky?: SlideGeeky;
};

export type PresentationFile = {
  schemaVersion: 1;
  presentationId: string;
  versionId: string;
  title: string;
  settings?: { liveResults?: boolean; autoApproveText?: boolean; teams?: Team[] };
  slides: Slide[];
};

const presentationSchema = z
  .strictObject({
    schemaVersion: z.literal(1, { error: "schemaVersion incompatible: se esperaba 1" }),
    presentationId: idSchema,
    versionId: idSchema,
    title: trimmedText(1, 200),
    settings: z
      .strictObject({
        liveResults: z.boolean().optional(),
        autoApproveText: z.boolean().optional(),
        teams: z
          .array(teamSchema)
          .min(2, "se requieren al menos 2 equipos")
          .max(20, "se permiten como máximo 20 equipos")
          .optional(),
      })
      .optional(),
    slides: z.array(slideSchema).min(1, "se requiere al menos 1 slide").max(200, "se permiten como máximo 200 slides"),
  })
  .superRefine((p, ctx) => {
    const teamIds = new Set<string>();
    p.settings?.teams?.forEach((t, i) => {
      if (teamIds.has(t.id)) {
        ctx.addIssue({ code: "custom", path: ["settings", "teams", i, "id"], message: `equipo duplicado "${t.id}"` });
      }
      teamIds.add(t.id);
    });
    const slideIds = new Set<string>();
    const activityIds = new Set<string>();
    const positions = new Set<string>();
    p.slides.forEach((s, i) => {
      if (slideIds.has(s.id)) {
        ctx.addIssue({ code: "custom", path: ["slides", i, "id"], message: `ID de slide duplicado "${s.id}"` });
      }
      slideIds.add(s.id);
      const pos = `${s.h},${s.v}`;
      if (positions.has(pos)) {
        ctx.addIssue({ code: "custom", path: ["slides", i], message: `posición repetida (h=${s.h}, v=${s.v})` });
      }
      positions.add(pos);
      if (s.scoreboard && s.interaction) {
        ctx.addIssue({
          code: "custom",
          path: ["slides", i, "scoreboard"],
          message: "un slide con scoreboard no puede tener actividad (interaction debe ser null)",
        });
      }
      if ((s.interaction?.type === "team-vote" || s.interaction?.type === "team-link") && !p.settings?.teams) {
        ctx.addIssue({
          code: "custom",
          path: ["slides", i, "interaction", "type"],
          message: `una actividad ${s.interaction.type} requiere settings.teams`,
        });
      }
      if (s.interaction) {
        if (activityIds.has(s.interaction.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["slides", i, "interaction", "id"],
            message: `ID de actividad duplicado "${s.interaction.id}"`,
          });
        }
        activityIds.add(s.interaction.id);
      }
    });
    // compareWith: escala anterior (orden de proyección h, luego v) con el mismo min/max/step.
    const order = p.slides
      .map((s, i) => ({ s, i }))
      .sort((a, b) => a.s.h - b.s.h || a.s.v - b.s.v);
    const rank = new Map(order.map(({ i }, r) => [i, r]));
    const byActivity = new Map<string, number>();
    p.slides.forEach((s, i) => {
      if (s.interaction && !byActivity.has(s.interaction.id)) byActivity.set(s.interaction.id, i);
    });
    p.slides.forEach((s, i) => {
      const it = s.interaction;
      if (it?.type !== "scale" || it.config.compareWith === undefined) return;
      const path = ["slides", i, "interaction", "config", "compareWith"];
      const fail = (message: string) => ctx.addIssue({ code: "custom", path, message });
      const ref = byActivity.get(it.config.compareWith);
      const target = ref === undefined ? undefined : p.slides[ref]?.interaction;
      if (ref === undefined || !target) return fail(`compareWith no existe: no hay una actividad "${it.config.compareWith}"`);
      if (target.type !== "scale") return fail(`compareWith debe ser una actividad de escala ("${it.config.compareWith}" no es escala)`);
      if ((rank.get(ref) ?? 0) >= (rank.get(i) ?? 0)) return fail(`compareWith debe ser una escala anterior en el orden de proyección`);
      const a = it.config;
      const b = target.config;
      if (a.min !== b.min || a.max !== b.max || a.step !== b.step) {
        fail(`compareWith debe tener el mismo min, max y step que "${it.config.compareWith}"`);
      }
    });
    // Contigüidad: h cubre 0..H-1 y, para cada h, v cubre 0..V-1.
    const columns = new Map<number, Set<number>>();
    for (const s of p.slides) {
      if (!columns.has(s.h)) columns.set(s.h, new Set());
      columns.get(s.h)!.add(s.v);
    }
    const hs = [...columns.keys()];
    const hOk = hs.every((h) => h < columns.size);
    const vOk = [...columns.values()].every((vs) => [...vs].every((v) => v < vs.size));
    if (!hOk || !vOk) {
      ctx.addIssue({
        code: "custom",
        path: ["slides"],
        message: "las posiciones deben ser contiguas: h cubre 0..H-1 y, para cada h, v cubre 0..V-1",
      });
    }
  });

export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: string[] };

function formatPath(path: PropertyKey[]): string {
  let out = "";
  for (const seg of path) {
    out += typeof seg === "number" ? `[${seg}]` : out ? `.${String(seg)}` : String(seg);
  }
  return out || "(raíz)";
}

export function parsePresentation(input: unknown): ParseResult<PresentationFile> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, issues: ["(raíz): la presentación debe ser un objeto JSON"] };
  }
  try {
    if (new TextEncoder().encode(JSON.stringify(input)).length > MAX_PRESENTATION_BYTES) {
      return { ok: false, issues: [`(raíz): la presentación supera ${MAX_PRESENTATION_BYTES} bytes`] };
    }
  } catch {
    return { ok: false, issues: ["(raíz): la presentación no es JSON serializable"] };
  }
  const r = presentationSchema.safeParse(input);
  if (r.success) return { ok: true, value: r.data as PresentationFile };
  return { ok: false, issues: r.error.issues.map((i) => `${formatPath(i.path)}: ${i.message}`) };
}
