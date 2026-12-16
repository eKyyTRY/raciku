import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  getAccountByEmail,
  syncAccountStoreWithSupabase,
} from "@/lib/security/account-store";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  encodeSession,
  extractSessionFromCookieHeader,
  verifySessionToken,
  type SessionUser,
  type SessionUserInput,
} from "@/lib/security/session-token";

export {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  encodeSession,
  extractSessionFromCookieHeader,
  verifySessionToken,
  type SessionUser,
  type SessionUserInput,
};

export async function getSession(): Promise<SessionUser | null> {
  await connection();
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const verified = verifySessionToken(raw);
  if (!verified) return null;

  await syncAccountStoreWithSupabase();
  const liveAccount = getAccountByEmail(verified.email);
  if (!liveAccount || !liveAccount.active) {
    return null;
  }

  return {
    name: liveAccount.name,
    email: liveAccount.email,
    business: liveAccount.business,
    plan: liveAccount.plan,
    role: liveAccount.role,
    workspaceKey: liveAccount.workspaceKey,
    permissions: liveAccount.permissions,
  };
}
