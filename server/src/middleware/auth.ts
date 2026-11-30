import type { NextFunction, Request, Response } from "express";
import { getAuth } from "firebase-admin/auth";
import { env } from "../config/env";
import { getAuthApp } from "../db/firestore";
import { Collections, db } from "../db";
import { HttpError, nowIso } from "../lib/http";

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
  role: "student" | "admin";
  demo: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

async function resolveUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const app = getAuthApp();
    if (!app) throw new HttpError(503, "Firebase Auth is not configured on the server. Set FIREBASE_PROJECT_ID.", "not_configured");
    try {
      const decoded = await getAuth(app).verifyIdToken(header.slice(7));
      return upsertUser(decoded.uid, decoded.email, decoded.name, false);
    } catch {
      throw new HttpError(401, "Your session has expired. Please sign in again.", "unauthenticated");
    }
  }
  const demo = req.headers["x-demo-user"];
  if (env.ALLOW_DEMO_AUTH && typeof demo === "string" && /^demo-[a-z0-9-]{4,40}$/.test(demo)) {
    const email = typeof req.headers["x-demo-email"] === "string" ? (req.headers["x-demo-email"] as string) : undefined;
    return upsertUser(demo, email, undefined, true);
  }
  return null;
}

async function upsertUser(uid: string, email?: string, name?: string, demo = false): Promise<AuthUser> {
  const existing = await db.get<{ role: "student" | "admin" }>(Collections.users, uid);
  const isAdminEmail = !!email && env.adminEmails.includes(email.toLowerCase());
  const role = isAdminEmail ? "admin" : (existing?.role ?? "student");
  if (!existing || existing.role !== role) {
    await db.set(Collections.users, uid, { email, name, role, demo, createdAt: nowIso(), lastSeenAt: nowIso() }, true);
  }
  return { uid, email, name, role, demo };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    req.user = (await resolveUser(req)) ?? undefined;
    next();
  } catch (e) {
    next(e);
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUser(req);
    if (!user) throw new HttpError(401, "Please sign in to continue.", "unauthenticated");
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") return next(new HttpError(403, "Admin access required.", "forbidden"));
  next();
}
