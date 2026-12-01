import { db } from "./admin";

export function receiptId(uid: string, requestId: string): string {
  return `${uid}__${requestId}`;
}

/** Documento: {op: string, result: object, createdAt}. */
export function globalReceiptRef(uid: string, requestId: string) {
  return db.collection("receipts").doc(receiptId(uid, requestId));
}

export function sessionReceiptRef(sessionId: string, uid: string, requestId: string) {
  return db
    .collection("sessions")
    .doc(sessionId)
    .collection("receipts")
    .doc(receiptId(uid, requestId));
}
