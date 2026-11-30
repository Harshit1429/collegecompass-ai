import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { applyListOptions, type DataStore, type ListOptions } from "./store";

type Db = Record<string, Record<string, any>>;

/** Development-only JSON file store. Not for production use. */
export class LocalStore implements DataStore {
  readonly kind = "local" as const;
  private file: string;
  private data: Db;
  private writeTimer: NodeJS.Timeout | null = null;

  constructor(file = path.resolve(process.cwd(), ".data/db.json")) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  }

  private col(name: string) {
    return (this.data[name] ??= {});
  }

  private persist() {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    }, 50);
  }

  flush() {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }

  async get<T>(collection: string, id: string) {
    const row = this.col(collection)[id];
    return row ? (structuredClone({ id, ...row }) as T & { id: string }) : null;
  }

  async list<T>(collection: string, options?: ListOptions) {
    const rows = Object.entries(this.col(collection)).map(([id, r]) => ({ id, ...r }));
    return structuredClone(applyListOptions(rows, options)) as (T & { id: string })[];
  }

  async set<T extends object>(collection: string, id: string, data: T, merge = false) {
    const clean = stripUndefined(data);
    this.col(collection)[id] = merge ? deepMerge(this.col(collection)[id] ?? {}, clean) : clean;
    this.persist();
  }

  async add<T extends object>(collection: string, data: T) {
    const id = randomUUID();
    await this.set(collection, id, data);
    return id;
  }

  async update(collection: string, id: string, data: Record<string, unknown>) {
    await this.set(collection, id, data, true);
  }

  async delete(collection: string, id: string) {
    delete this.col(collection)[id];
    this.persist();
  }
}

function stripUndefined<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function deepMerge(a: any, b: any): any {
  if (Array.isArray(b) || typeof b !== "object" || b === null) return b;
  const out = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b)) {
    out[k] = typeof v === "object" && v !== null && !Array.isArray(v) ? deepMerge(out[k], v) : v;
  }
  return out;
}
