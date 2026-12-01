import { onSchedule } from "firebase-functions/v2/scheduler";
import { db, Timestamp } from "../lib/admin";
import { JOIN_FAILURE_WINDOW_MS } from "../sessions/sessionStore";
import { deleteSessionData, RETENTION_MS } from "./deleteSessionData";

const BATCH = 50;

/** Procesa lotes de BATCH hasta que una consulta devuelva menos de BATCH. */
async function drain(
  query: () => FirebaseFirestore.Query,
  handle: (docs: FirebaseFirestore.QueryDocumentSnapshot[]) => Promise<void>,
): Promise<number> {
  let total = 0;
  for (;;) {
    const snap = await query().limit(BATCH).get();
    if (snap.empty) return total;
    await handle(snap.docs);
    total += snap.size;
    if (snap.size < BATCH) return total;
  }
}

async function deleteDocs(docs: FirebaseFirestore.QueryDocumentSnapshot[]): Promise<void> {
  const batch = db.batch();
  for (const d of docs) batch.delete(d.ref);
  await batch.commit();
}

/**
 * Borra sesiones vencidas. Un fallo por sesión se registra (solo id y código) y se omite; la paginación por
 * cursor avanza siempre, así que las sesiones que siguen fallando no provocan un bucle.
 */
async function cleanSessions(cutoff: FirebaseFirestore.Timestamp): Promise<number> {
  let deleted = 0;
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  for (;;) {
    let q = db.collection("sessions").where("updatedAt", "<", cutoff).orderBy("updatedAt");
    if (cursor) q = q.startAfter(cursor);
    const snap = await q.limit(BATCH).get();
    for (const d of snap.docs) {
      try {
        await deleteSessionData(d.id);
        deleted += 1;
      } catch (err) {
        console.error("retentionCleanup: falló el borrado de una sesión", { sessionId: d.id, code: (err as { code?: unknown }).code ?? "unknown" });
      }
    }
    if (snap.size < BATCH) return deleted;
    cursor = snap.docs[snap.docs.length - 1]!;
  }
}

export async function runRetentionCleanup(
  nowMs: number,
): Promise<{ sessions: number; receipts: number; rateLimits: number }> {
  const cutoff = Timestamp.fromMillis(nowMs - RETENTION_MS);

  const receipts = await drain(() => db.collection("receipts").where("createdAt", "<", cutoff), deleteDocs);
  const rateLimits = await drain(
    () => db.collection("rateLimits").where("windowStartMs", "<", nowMs - JOIN_FAILURE_WINDOW_MS),
    deleteDocs,
  );
  const sessions = await cleanSessions(cutoff);
  return { sessions, receipts, rateLimits };
}

export const retentionCleanup = onSchedule(
  { schedule: "0 3 * * *", timeZone: "America/Guatemala", timeoutSeconds: 540 },
  async () => {
    await runRetentionCleanup(Date.now());
  },
);
