import { beforeEach, describe, expect, it } from "vitest";
import { Timestamp, db } from "../../functions/src/lib/admin";
import { handleExportSession } from "../../functions/src/reports/exportSession";
import { anon, clearEmulators, host, rid, startedSession } from "./helpers";

beforeEach(clearEmulators);

async function setup(withGhost = false) {
  const { sessionId } = await startedSession();
  const t = (ms: number) => Timestamp.fromMillis(ms);
  const members = db.collection(`sessions/${sessionId}/members`);
  await members.doc("alice").set({ alias: "Ali", admittedAt: t(1000), role: "participant" });
  await members.doc("bob").set({ alias: null, admittedAt: t(2000), role: "participant" });
  await members.doc("carol").set({ alias: "Carol", admittedAt: t(3000), role: "participant" });
  const put = (activityId: string, uid: string, value: unknown, extra: Record<string, unknown> = {}) =>
    db.doc(`sessions/${sessionId}/responses/${activityId}__${uid}`).set({
      activityId, uid, value, requestId: rid(), createdAt: t(10_000), updatedAt: t(20_000), ...extra,
    });
  await put("activity-02", "alice", { optionIds: ["a"] });
  await put("activity-02", "bob", { optionIds: ["b"] });
  await put("activity-03", "alice", { text: "<b>=1+1</b>" }, { moderation: "pending", moderatedAt: null });
  await put("activity-04", "bob", { value: 4 });
  if (withGhost) await put("activity-04", "ghost", { value: 2 });
  return { sessionId };
}

describe("exportSession", () => {
  it("CSV: cabecera, etiquetas por admittedAt, etiquetas de opción, sin UIDs ni filas de carol", async () => {
    const { sessionId } = await setup();
    const r = await handleExportSession(host, { sessionId, format: "csv" });
    expect(r.contentType).toBe("text/csv;charset=utf-8");
    expect(r.filename).toMatch(/^geek-slides-demo-ia-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(r.content.startsWith("﻿actividad_id,pregunta,tipo,participante,alias,valor,moderacion,creado,actualizado\r\n")).toBe(true);
    const lines = r.content.trim().split("\r\n");
    expect(lines).toHaveLength(5);
    expect(lines.find((l) => l.startsWith("activity-02") && l.includes("Participante 1"))).toContain(",Ali,Educación,");
    expect(lines.find((l) => l.startsWith("activity-02") && l.includes("Participante 2"))).toContain("Trabajo");
    expect(lines.find((l) => l.startsWith("activity-03"))).toContain(",Participante 1,Ali,<b>=1+1</b>,pending,");
    expect(lines.find((l) => l.startsWith("activity-04"))).toContain(",Participante 2,,4,,");
    expect(r.content).not.toMatch(/alice|bob|carol|Carol/);
  });

  it("JSON: actividades en orden con resultados agregados (solo aprobados) y respuestas completas", async () => {
    const { sessionId } = await setup();
    const r = await handleExportSession(host, { sessionId, format: "json" });
    expect(r.contentType).toBe("application/json");
    expect(r.filename).toMatch(/\.json$/);
    const j = JSON.parse(r.content);
    expect(j.presentation.versionLabel).toBeTruthy();
    expect(j.activities.map((a: { id: string }) => a.id)).toEqual(["activity-02", "activity-03", "activity-04"]);
    const [mc, ft, sc] = j.activities;
    expect(mc.results).toMatchObject({ type: "multiple-choice", respondents: 2, counts: { a: 1, b: 1 } });
    expect(ft.results).toMatchObject({ type: "free-text", approvedCount: 0, items: [] });
    expect(ft.responses).toEqual([expect.objectContaining({ participant: "Participante 1", alias: "Ali", moderation: "pending", value: { text: "<b>=1+1</b>" } })]);
    expect(sc.results).toMatchObject({ type: "scale", mean: 4 });
    expect(r.content).not.toMatch(/"alice"|"bob"|"carol"/);
  });

  it("el título del export es el de la versión, no el de la presentación", async () => {
    const { sessionId } = await setup();
    const pid = (await db.doc(`sessions/${sessionId}`).get()).get("presentationId") as string;
    await db.doc(`presentations/${pid}`).update({ title: "Título de una versión más nueva" });
    const j = JSON.parse((await handleExportSession(host, { sessionId, format: "json" })).content);
    expect(j.presentation.title).toBe("IA en la educación");
  });

  it("respuesta sin miembro → Participante ? sin error", async () => {
    const { sessionId } = await setup(true);
    const r = await handleExportSession(host, { sessionId, format: "csv" });
    expect(r.content).toMatch(/activity-04,[^\r]*,Participante \?,,2,/);
    const j = JSON.parse((await handleExportSession(host, { sessionId, format: "json" })).content);
    expect(j.activities[2].responses.map((x: { participant: string }) => x.participant).sort()).toEqual(["Participante 2", "Participante ?"]);
  });

  it("no dueño o sesión inexistente → FORBIDDEN", async () => {
    const { sessionId } = await setup();
    await expect(handleExportSession(anon("alice"), { sessionId, format: "csv" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(handleExportSession(host, { sessionId: "nope", format: "csv" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
