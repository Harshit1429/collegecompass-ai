import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { env } from "../config/env";
import { applyListOptions, type DataStore, type ListOptions } from "./store";
import { randomUUID } from "crypto";

let app: App | null = null;

export function getFirebaseApp(): App | null {
  if (!env.firebaseConfigured) return null;
  if (app) return app;
  app =
    getApps()[0] ??
    initializeApp({
      credential:
        env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY
          ? cert({ projectId: env.FIREBASE_PROJECT_ID!, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY })
          : applicationDefault(),
      projectId: env.FIREBASE_PROJECT_ID,
    });
  return app;
}

let authApp: App | null = null;

/**
 * App used only to verify Firebase ID tokens. Token verification needs just the project ID
 * (Google's public signing keys are fetched automatically), so sign-in works before the
 * service account is added. Firestore still requires full credentials.
 */
export function getAuthApp(): App | null {
  const full = getFirebaseApp();
  if (full) return full;
  if (!env.FIREBASE_PROJECT_ID) return null;
  authApp ??= getApps().find((a) => a.name === "auth-only") ?? initializeApp({ projectId: env.FIREBASE_PROJECT_ID }, "auth-only");
  return authApp;
}

export class FirestoreStore implements DataStore {
  readonly kind = "firestore" as const;
  private db: Firestore;

  constructor() {
    const a = getFirebaseApp();
    if (!a) throw new Error("Firebase is not configured");
    this.db = getFirestore(a);
    this.db.settings({ ignoreUndefinedProperties: true });
  }

  async get<T>(collection: string, id: string) {
    const snap = await this.db.collection(collection).doc(id).get();
    return snap.exists ? ({ id: snap.id, ...(snap.data() as T) } as T & { id: string }) : null;
  }

  async list<T>(collection: string, options?: ListOptions) {
    let q: FirebaseFirestore.Query = this.db.collection(collection);
    // Equality filters run in Firestore (no composite index needed);
    // ordering and limits are applied in memory to avoid index management in the MVP.
    for (const [field, op, value] of options?.where ?? []) q = q.where(field, op, value);
    const snap = await q.get();
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }) as T & { id: string });
    return applyListOptions(rows, { orderBy: options?.orderBy, limit: options?.limit });
  }

  async set<T extends object>(collection: string, id: string, data: T, merge = false) {
    await this.db.collection(collection).doc(id).set(data, { merge });
  }

  async add<T extends object>(collection: string, data: T) {
    const id = randomUUID();
    await this.db.collection(collection).doc(id).set(data);
    return id;
  }

  async update(collection: string, id: string, data: Record<string, unknown>) {
    await this.db.collection(collection).doc(id).set(data, { merge: true });
  }

  async delete(collection: string, id: string) {
    await this.db.collection(collection).doc(id).delete();
  }
}
