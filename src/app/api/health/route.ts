import { NextResponse } from "next/server";
import { AI_SECURITY_LAYERS_MANIFEST } from "@/lib/security/ai-layers";
import { securityJsonHeaders } from "@/lib/security/errors";
import { getProductionReadinessStatus } from "@/lib/security/server-env";

export async function GET() {
  const readiness = getProductionReadinessStatus();
  return NextResponse.json(
    {
      status: readiness.ready ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      strictProduction: readiness.strictProduction,
      modes: readiness.modes,
      aiSecurityLayers: AI_SECURITY_LAYERS_MANIFEST,
      checks: {
        sessionSecretConfigured: readiness.sessionSecretConfigured,
        supabaseConfigured: readiness.supabaseConfigured,
        smtpConfigured: readiness.smtpConfigured,
        turnstileConfigured: readiness.turnstileConfigured,
        redisConfigured: readiness.redisConfigured,
        geminiConfigured: readiness.geminiConfigured,
        noPublicSecrets: readiness.publicSecretWarnings.length === 0,
      },
    },
    {
      status: readiness.ready ? 200 : 503,
      headers: securityJsonHeaders(),
    },
  );
}
