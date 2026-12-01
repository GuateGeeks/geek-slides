import { getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";

const projectId = process.env.GCLOUD_PROJECT ?? "demo-geek-slides";

// En el emulador se fija el proyecto demo y la RTDB local; en producción initializeApp() sin argumentos usa FIREBASE_CONFIG.
const app =
  getApps()[0] ??
  (process.env.FUNCTIONS_EMULATOR === "true" || process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_DATABASE_EMULATOR_HOST
    ? initializeApp({
        projectId,
        ...(process.env.FIREBASE_DATABASE_EMULATOR_HOST
          ? { databaseURL: "http://127.0.0.1:9000?ns=demo-geek-slides-default-rtdb" }
          : {}),
      })
    : initializeApp());

export const db = getFirestore(app);
export const rtdb = getDatabase(app);
export { Timestamp, FieldValue };
