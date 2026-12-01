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

export async function runRetentionCleanup(
  nowMs: number,
): Promise<{ sessions: number; receipts: number; rateLimits: number }> {
  const cutoff = Timestamp.fromMillis(nowMs - RETENTION_MS);

  const receipts = await drain(() => db.collection("receipts").where("createdAt", "<", cutoff), deleteDocs);
  const rateLimits = await drain(
    () => db.collection("rateLimits").where("windowStartMs", "<", nowMs - JOIN_FAILURE_WINDOW_MS),
    deleteDocs,
  );
  const sessions = await drain(
    () => db.collection("sessions").where("updatedAt", "<", cutoff),
    async (docs) => {
      for (const d of docs) await deleteSessionData(d.id);
    },
  );
  return { sessions, receipts, rateLimits };
}

export const retentionCleanup = onSchedule(
  { schedule: "0 3 * * *", timeZone: "America/Guatemala", timeoutSeconds: 540 },
  async () => {
    await runRetentionCleanup(Date.now());
  },
);
