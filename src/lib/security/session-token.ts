import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizePermissions } from "@/lib/security/rbac";
import { getSessionSecret } from "@/lib/security/server-env";
import {
  cleanSingleLineText,
  hasOwnForbiddenKey,
  isPlainObject,
} from "@/lib/security/sanitize";
import type { StaffPermissions, UserRole } from "@/types/racik";

export type SessionUser = {
  name: string;
  email: string;
  business: string;
  plan: string;
  role: UserRole;
  workspaceKey: string;
  permissions: StaffPermissions;
  issuedAt?: number;
};

export type SessionUserInput = {
  name: string;
  email: string;
  business: string;
  plan: string;
  role?: UserRole;
  workspaceKey?: string;
  permissions?: Partial<StaffPermissions>;
};

interface SignedSessionPayload extends SessionUser {
  iat: number;
  exp: number;
}

export const SESSION_COOKIE = "racik_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const MAX_TOKEN_LENGTH = 3072;

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSession(
  user: SessionUserInput,
  ttlMs = SESSION_TTL_MS,
): string {
  const now = Date.now();
  const cleanEmail = cleanSingleLineText(user.email, 120).toLowerCase();
  const role: UserRole = user.role === "cashier" ? "cashier" : "owner";
  const workspaceKey = cleanSingleLineText(
    user.workspaceKey,
    120,
    cleanEmail,
  ).toLowerCase();

  const payload: SignedSessionPayload = {
    name: cleanSingleLineText(user.name, 80, "Pemilik"),
    email: cleanEmail,
    business: cleanSingleLineText(user.business, 100, "Usaha Saya"),
    plan: cleanSingleLineText(user.plan, 32, "Gratis"),
    role,
    workspaceKey,
    permissions: normalizePermissions(role, user.permissions),
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sigB64 = signPayload(payloadB64);
  return `v1.${payloadB64}.${sigB64}`;
}

export function verifySessionToken(raw: string): SessionUser | null {
  if (!raw || raw.length > MAX_TOKEN_LENGTH) return null;
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  const payloadB64 = parts[1];
  const sigB64 = parts[2];
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = signPayload(payloadB64);
  const actualBuf = Buffer.from(sigB64, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as unknown;
    if (!isPlainObject(parsed) || hasOwnForbiddenKey(parsed)) return null;

    const exp = typeof parsed.exp === "number" ? parsed.exp : 0;
    if (!Number.isFinite(exp) || exp <= Date.now()) return null;

    const email = cleanSingleLineText(parsed.email, 120).toLowerCase();
    const name = cleanSingleLineText(parsed.name, 80);
    if (!email || !name) return null;

    const role: UserRole = parsed.role === "cashier" ? "cashier" : "owner";
    const workspaceKey = cleanSingleLineText(
      parsed.workspaceKey,
      120,
      email,
    ).toLowerCase();

    return {
      name,
      email,
      business: cleanSingleLineText(parsed.business, 100, "Usaha Saya"),
      plan: cleanSingleLineText(parsed.plan, 32, "Gratis"),
      role,
      workspaceKey,
      permissions: normalizePermissions(role, parsed.permissions),
      issuedAt: typeof parsed.iat === "number" ? parsed.iat : 0,
    };
  } catch {
    return null;
  }
}

export function extractSessionFromCookieHeader(
  cookieHeader: string | null,
): { present: boolean; valid: boolean; user: SessionUser | null } {
  if (!cookieHeader) {
    return { present: false, valid: false, user: null };
  }

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key !== SESSION_COOKIE) continue;
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!rawVal) {
      return { present: true, valid: false, user: null };
    }
    let decodedVal = rawVal;
    try {
      decodedVal = decodeURIComponent(rawVal);
    } catch {
      decodedVal = rawVal;
    }
    const user = verifySessionToken(decodedVal);
    return { present: true, valid: Boolean(user), user };
  }

  return { present: false, valid: false, user: null };
}
