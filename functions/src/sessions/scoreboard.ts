import { computeScoreboard, type Interaction, type ResponseValue, type Scoreboard, type Slide, type Team } from "@geek-slides/shared";
import type { Transaction } from "firebase-admin/firestore";
import { db } from "../lib/admin";

type Quiz = Extract<Interaction, { type: "quiz" }>;

/**
 * Lee miembros y respuestas de los quiz dentro de la transacción (solo lecturas) y calcula la tabla.
 * `teams` solo cuenta si los equipos ya están formados; los alias solo con `showAliases` (interruptor del presentador).
 */
export async function readScoreboard(
  tx: Transaction,
  sessionId: string,
  slides: Slide[],
  teams: Team[] | null,
  teamsFormed: boolean,
  showAliases: boolean,
): Promise<Scoreboard> {
  const quizzes = slides.flatMap((s) => (s.interaction?.type === "quiz" ? [s.interaction as Quiz] : []));
  const sessionRef = db.collection("sessions").doc(sessionId);
  const members = await tx.get(sessionRef.collection("members"));
  const responses: { uid: string; activityId: string; value: ResponseValue }[] = [];
  for (const q of quizzes) {
    const snap = await tx.get(sessionRef.collection("responses").where("activityId", "==", q.id));
    for (const d of snap.docs) {
      responses.push({ uid: d.get("uid") as string, activityId: q.id, value: d.get("value") as ResponseValue });
    }
  }
  return computeScoreboard({
    quizzes,
    responses,
    members: members.docs.map((d) => ({
      uid: d.id,
      alias: (d.get("alias") as string | null | undefined) ?? null,
      admittedAtMs: d.get("admittedAt")?.toMillis() ?? 0,
      teamId: (d.get("teamId") as string | undefined) ?? null,
    })),
    teams: teamsFormed ? teams : null,
    showAliases,
  });
}
