import { idSchema } from "@geek-slides/shared";
import { z } from "zod";
import { db } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { recordFromDoc } from "../sessions/results";
import { loadVersion } from "../sessions/sessionStore";
import { buildExport } from "./buildExport";
import { toCsv } from "./csv";

export const exportSessionSchema = z.object({
  sessionId: idSchema,
  format: z.enum(["csv", "json"]),
});

export interface ExportSessionResult {
  filename: string;
  contentType: string;
  content: string;
}

export async function handleExportSession(
  ctx: CallContext,
  data: { sessionId: string; format: "csv" | "json" },
): Promise<ExportSessionResult> {
  const sessionRef = db.collection("sessions").doc(data.sessionId);
  const session = await sessionRef.get();
  if (!session.exists || session.get("hostId") !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const presentationId = session.get("presentationId") as string;
  const versionId = session.get("versionId") as string;

  const [presentation, version, { slides, teams }, members, responses] = await Promise.all([
    db.doc(`presentations/${presentationId}`).get(),
    db.doc(`presentations/${presentationId}/versions/${versionId}`).get(),
    loadVersion(presentationId, versionId),
    sessionRef.collection("members").get(),
    sessionRef.collection("responses").get(),
  ]);

  const { rows, json, baseName } = buildExport({
    session: {
      id: data.sessionId,
      status: session.get("status"),
      versionId,
      createdAtMs: session.get("createdAt")?.toMillis() ?? 0,
    },
    presentationTitle: (version.get("title") as string | undefined) ?? (presentation.get("title") as string | undefined) ?? "",
    versionLabel: (version.get("label") as string | undefined) ?? "",
    slug: (presentation.get("slug") as string | undefined) ?? "sesion",
    slides,
    teams,
    members: members.docs.map((d) => ({
      uid: d.id,
      alias: (d.get("alias") as string | null | undefined) ?? null,
      admittedAtMs: d.get("admittedAt")?.toMillis() ?? 0,
      teamId: (d.get("teamId") as string | null | undefined) ?? null,
    })),
    responses: responses.docs.map((d) => ({
      ...recordFromDoc(d),
      uid: d.get("uid") as string,
      activityId: d.get("activityId") as string,
      createdAtMs: d.get("createdAt")?.toMillis() ?? 0,
    })),
  });

  if (data.format === "csv") {
    return { filename: `${baseName}.csv`, contentType: "text/csv;charset=utf-8", content: toCsv(rows) };
  }
  return { filename: `${baseName}.json`, contentType: "application/json", content: JSON.stringify(json, null, 2) };
}

export const exportSession = makeCallable(exportSessionSchema, handleExportSession, { name: "exportSession" });
