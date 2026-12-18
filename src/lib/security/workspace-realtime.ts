import { createHmac, createPrivateKey, sign } from "node:crypto";
import {
  getSessionSecret,
  getSupabaseConfig,
  getSupabaseRealtimePublicConfig,
  getSupabaseRealtimeSigningConfig,
} from "@/lib/security/server-env";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Workspace Realtime hanya boleh dijalankan di server.");
  }
}

export function workspaceRealtimeTopic(workspaceKey: string): string {
  assertServerContext();
  const key = workspaceKey.trim().toLowerCase();
  if (!key || key.length > 160) throw new Error("Kunci workspace tidak valid.");
  const digest = createHmac("sha256", getSessionSecret())
    .update(`racik-workspace-realtime-v1:${key}`)
    .digest("base64url");
  return `racik:workspace:${digest}`;
}

export function createWorkspaceRealtimeBootstrap(workspaceKey: string): {
  topic: string;
  token: string;
  supabaseUrl: string;
  anonKey: string;
} | null {
  assertServerContext();
  const publicConfig = getSupabaseRealtimePublicConfig();
  const signingConfig = getSupabaseRealtimeSigningConfig();
  if (!publicConfig || !signingConfig) return null;

  const topic = workspaceRealtimeTopic(workspaceKey);
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "ES256", typ: "JWT", kid: signingConfig.keyId }))
    .toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: "racik",
    aud: "authenticated",
    role: "racik_realtime",
    iat: now,
    exp: now + 10 * 60,
    workspace_topic: topic,
  })).toString("base64url");
  const unsignedToken = `${header}.${payload}`;
  let key: ReturnType<typeof createPrivateKey>;
  try {
    key = typeof signingConfig.privateKey === "string"
      ? createPrivateKey(signingConfig.privateKey)
      : createPrivateKey({
          key: signingConfig.privateKey as import("node:crypto").JsonWebKey,
          format: "jwk",
        });
  } catch {
    return null;
  }
  if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") {
    return null;
  }
  const signature = sign("sha256", Buffer.from(unsignedToken), {
    key,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");

  return {
    topic,
    token: `${unsignedToken}.${signature}`,
    supabaseUrl: publicConfig.url,
    anonKey: publicConfig.anonKey,
  };
}

/** Sends only a cache invalidation signal. Business records stay behind the authenticated Racik API. */
export async function broadcastWorkspaceChanged(
  workspaceKey: string,
  updatedAt: string | null,
): Promise<void> {
  assertServerContext();
  const config = getSupabaseConfig();
  if (!config) return;

  try {
    const response = await fetch(`${config.url}/realtime/v1/api/broadcast?private=true`, {
      method: "POST",
      headers: {
        apikey: config.serverKey,
        ...(config.serverKey.startsWith("eyJ")
          ? { Authorization: `Bearer ${config.serverKey}` }
          : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            topic: workspaceRealtimeTopic(workspaceKey),
            event: "workspace_changed",
            payload: { updatedAt },
          },
        ],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) {
      console.warn("[Racik Realtime] Broadcast gagal", { status: response.status });
    }
  } catch {
    // Realtime is an optimization; the authenticated polling fallback remains active.
  }
}
