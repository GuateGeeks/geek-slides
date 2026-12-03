import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { PresentationFile } from "@geek-slides/shared";
import type { CallContext } from "../../functions/src/lib/callable";
import { rtdb } from "../../functions/src/lib/admin";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";

export const host: CallContext = { uid: "host", isAnonymous: false };

export function anon(uid: string): CallContext {
  return { uid, isAnonymous: true };
}

export function rid(): string {
  return randomUUID().replace(/-/g, "");
}

export function loadDemo(): PresentationFile {
  return JSON.parse(readFileSync(new URL("../../examples/presentacion-demo.json", import.meta.url), "utf8"));
}

export async function clearEmulators(): Promise<void> {
  const res = await fetch(
    "http://127.0.0.1:8080/emulator/v1/projects/demo-geek-slides/databases/(default)/documents",
    { method: "DELETE" },
  );
  if (!res.ok) throw new Error(`No se pudo limpiar Firestore: ${res.status}`);
  await rtdb.ref("/").remove();
}

export async function importDemo(ctx: CallContext): Promise<{ presentationId: string; versionId: string }> {
  return handleImportPresentation(ctx, { requestId: rid(), presentation: loadDemo() });
}

export async function startedSession(): Promise<{ sessionId: string; joinCode: string }> {
  const { presentationId, versionId } = await importDemo(host);
  const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
  for (const uid of ["alice", "bob"]) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
  return { sessionId: s.sessionId, joinCode: s.joinCode };
}

/** Demo con `n` equipos (t1…tn) en settings; un presentationId propio para no chocar con la demo. */
export async function importTeamsDemo(ctx: CallContext, n = 8): Promise<{ presentationId: string; versionId: string }> {
  const file = loadDemo();
  file.presentationId = "demo-equipos";
  file.settings = {
    ...file.settings,
    teams: Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `Equipo ${i + 1}`, mission: `Misión ${i + 1}` })),
  };
  return handleImportPresentation(ctx, { requestId: rid(), presentation: file });
}

/** Demo con equipos y dos slides extra: `slide-05` (voto, activity-05) y `slide-06` (entrega, activity-06). */
export async function importTeamActivitiesDemo(ctx: CallContext, n = 4): Promise<{ presentationId: string; versionId: string }> {
  const file = loadDemo();
  file.presentationId = "demo-equipos-actividades";
  file.settings = {
    ...file.settings,
    teams: Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `Equipo ${i + 1}`, mission: `Misión ${i + 1}` })),
  };
  const common = { revealPolicy: "presenter-controlled", timeLimitSeconds: null } as const;
  const slide = (id: string, h: number, interaction: PresentationFile["slides"][number]["interaction"]) => ({
    id, h, v: 0, title: id, content: { type: "markdown" as const, body: "" }, interaction,
  });
  file.slides.push(
    slide("slide-05", 4, { ...common, id: "activity-05", type: "team-vote", prompt: "¿Mejor propuesta?", allowUpdate: false, config: { allowOwnTeam: false }, resultMode: "bar-chart" }),
    slide("slide-06", 5, { ...common, id: "activity-06", type: "team-link", prompt: "Enlace de su póster", allowUpdate: true, config: { noteMaxLength: 50 }, resultMode: "gallery" }),
  );
  return handleImportPresentation(ctx, { requestId: rid(), presentation: file });
}
