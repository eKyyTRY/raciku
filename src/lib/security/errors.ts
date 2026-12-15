import { randomBytes } from "node:crypto";

export interface SafeErrorPayload {
  error: string;
  code: string;
  refId: string;
}

export function generateErrorRef(prefix = "RCK"): string {
  return `${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function safeErrorPayload(
  publicMessage: string,
  code: string,
  refId = generateErrorRef(),
): SafeErrorPayload {
  return {
    error: publicMessage,
    code,
    refId,
  };
}

export function securityJsonHeaders(
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  };
}
