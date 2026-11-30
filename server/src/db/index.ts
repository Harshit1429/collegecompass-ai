import { env } from "../config/env";
import { FirestoreStore } from "./firestore";
import { LocalStore } from "./localStore";
import type { DataStore } from "./store";

export * from "./store";

export const db: DataStore = env.useLocalStore ? new LocalStore() : new FirestoreStore();

console.log(`[db] using ${db.kind === "firestore" ? "Cloud Firestore" : "local JSON store (development only)"}`);
