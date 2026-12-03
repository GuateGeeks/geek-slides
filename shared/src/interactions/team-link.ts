import { z } from "zod";
import "../locale";
import { isHttpsUrl } from "../https-url";
import type { ActivityResults, InteractionModule, ResponseRecord, TeamLinkConfig } from "./types";

type R = { url: string; note: string };
type A = Extract<ActivityResults, { type: "team-link" }>;

const MAX_URL = 500;
const valueSchema = z.strictObject({ url: z.string(), note: z.string() });

export const teamLink: InteractionModule<TeamLinkConfig, R, A> = {
  type: "team-link",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const url = p.data.url.trim();
    const note = p.data.note.trim();
    if (url.length > MAX_URL) return { ok: false, issues: [`url: no puede superar ${MAX_URL} caracteres`] };
    if (!isHttpsUrl(url)) return { ok: false, issues: ["url: la URL debe ser https"] };
    if (note.length > config.noteMaxLength) return { ok: false, issues: [`note: no puede superar ${config.noteMaxLength} caracteres`] };
    return { ok: true, value: { url, note } };
  },
  // Por equipo, la respuesta aprobada más reciente; los equipos sin entrega aprobada no aparecen.
  aggregate(_config, records, ctx) {
    const latest = new Map<string, ResponseRecord<R>>();
    for (const r of records) {
      if (r.moderation !== "approved" || !r.teamId) continue;
      const best = latest.get(r.teamId);
      if (!best || r.updatedAtMs > best.updatedAtMs) latest.set(r.teamId, r);
    }
    const order = ctx.teams ? ctx.teams.map((t) => t.id) : [...latest.keys()].sort();
    const entries = order.flatMap((teamId) => {
      const r = latest.get(teamId);
      return r ? [{ teamId, url: r.value.url, note: r.value.note }] : [];
    });
    return { type: "team-link", respondents: records.length, entries };
  },
};
