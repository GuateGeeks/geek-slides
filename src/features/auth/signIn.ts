import { GoogleAuthProvider, signInAnonymously, signInWithPopup, type User } from "firebase/auth";
import { auth } from "../../lib/firebase";

export async function signInPresenter(): Promise<User> {
  return (await signInWithPopup(auth, new GoogleAuthProvider())).user;
}

export async function ensureAnonymous(): Promise<User> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  return (await signInAnonymously(auth)).user;
}
