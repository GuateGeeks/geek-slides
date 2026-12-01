import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectDatabaseEmulator, getDatabase } from "firebase/database";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";

const env = import.meta.env;
const projectId = env.VITE_FIREBASE_PROJECT_ID ?? "demo-geek-slides";
const useEmulators = env.VITE_USE_EMULATORS !== "false";
const host = env.VITE_EMULATOR_HOST ?? "localhost";

export const app = initializeApp({
  projectId,
  apiKey: env.VITE_FIREBASE_API_KEY ?? "demo-api-key",
  authDomain: `${projectId}.firebaseapp.com`,
  ...(useEmulators ? { databaseURL: `http://${host}:9000?ns=${projectId}-default-rtdb` } : {}),
});
export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);
export const functions = getFunctions(app);

if (useEmulators) {
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
  connectDatabaseEmulator(rtdb, host, 9000);
  connectFunctionsEmulator(functions, host, 5001);
}
