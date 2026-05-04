import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

const SESSION_SECRET = process.env["SESSION_SECRET"];
const ADMIN_PASSWORD = process.env["ADMIN_PASSWORD"];

export const isAdminConfigured: boolean = Boolean(
  SESSION_SECRET && ADMIN_PASSWORD,
);

/**
 * Computes a stable HMAC token for admin sessions. The token never reveals the
 * password — invalidate every issued token by changing SESSION_SECRET.
 */
export function generateAdminToken(): string {
  if (!SESSION_SECRET) throw new Error("SESSION_SECRET not configured");
  return createHmac("sha256", SESSION_SECRET).update("mahalaxmi:admin").digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Verifies a candidate password against ADMIN_PASSWORD in constant time.
 */
export function verifyPassword(candidate: string): boolean {
  if (!ADMIN_PASSWORD) return false;
  return safeEqual(candidate, ADMIN_PASSWORD);
}

/**
 * Verifies a bearer token against the current session-derived admin token.
 */
export function verifyAdminToken(token: string): boolean {
  if (!SESSION_SECRET) return false;
  try {
    return safeEqual(token, generateAdminToken());
  } catch {
    return false;
  }
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}
