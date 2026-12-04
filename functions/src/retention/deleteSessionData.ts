import { db, rtdb } from "../lib/admin";

export const RETENTION_MS = 30 * 24 * 3600_000;

export interface DeleteCounts {
  sessionDocs: number;
  rtdb: boolean;
  joinCode: boolean;
}

/** Borra todos los datos de una sesión. Idempotente: ejecutarla de nuevo no falla. */
export async function deleteSessionData(sessionId: string): Promise<DeleteCounts> {
  const ref = db.collection("sessions").doc(sessionId);
  const snap = await ref.get();
  const hash = snap.get("joinCodeHash") as string | undefined;

  // Orden: RTDB, código y, al final, el documento de sesión (recursiveDelete lo borra el último):
  // mientras exista, sirve de marca para reintentar tras un fallo parcial.
  const live = rtdb.ref(`liveSessions/${sessionId}`);
  // `hostId` lo escribe `createSession`: basta para saber si había datos en vivo sin descargar el subárbol entero
  // (presencia, reacciones, estados y aplausos de toda la sala).
  const hadLive = (await live.child("hostId").get()).exists();
  await live.remove();

  let joinCode = false;
  if (hash) {
    const codeRef = db.collection("joinCodes").doc(hash);
    const code = await codeRef.get();
    if (code.exists && code.get("sessionId") === sessionId) {
      await codeRef.delete();
      joinCode = true;
    }
  }

  let sessionDocs = 0;
  const writer = db.bulkWriter();
  writer.onWriteResult((written) => {
    // recursiveDelete también «borra» el documento raíz inexistente: no se cuenta.
    if (snap.exists || written.path !== ref.path) sessionDocs += 1;
  });
  await db.recursiveDelete(ref, writer);

  return { sessionDocs, rtdb: hadLive, joinCode };
}
