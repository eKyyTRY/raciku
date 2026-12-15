interface SlidingEntry {
  timestamps: number[];
}

interface DailyQuotaEntry {
  windowStart: number;
  requests: number;
  tokens: number;
}

export interface RateLimitResult {
  allowed: boolean;
  reason?: "rate_limit" | "daily_requests" | "daily_tokens";
  limit: number;
  remaining: number;
  retryAfterSec: number;
  tokenRemaining: number;
}

export interface AiQuotaOverrides {
  rpm?: number;
  dailyRequests?: number;
  dailyTokens?: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const MAX_TRACKED_KEYS = 5_000;

const burstStore = new Map<string, SlidingEntry>();
const dailyStore = new Map<string, DailyQuotaEntry>();
const authStore = new Map<string, SlidingEntry>();

const IP_HEADER_RE = /^[0-9a-fA-F:.,\s]{3,45}$/;

function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function pruneMapIfNeeded<T>(
  map: Map<string, T>,
  isExpired: (entry: T) => boolean,
): void {
  if (map.size < MAX_TRACKED_KEYS) return;
  for (const [key, entry] of map.entries()) {
    if (isExpired(entry)) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_TRACKED_KEYS) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

export function resolveClientKey(
  request: Request,
  sessionEmail?: string | null,
): string {
  const forwarded = request.headers.get("x-forwarded-for")?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  let ip = "local";

  if (forwarded && IP_HEADER_RE.test(forwarded)) {
    ip = forwarded.split(",")[0]?.trim() || "local";
  } else if (realIp && IP_HEADER_RE.test(realIp)) {
    ip = realIp;
  }

  const actor = sessionEmail?.trim().toLowerCase() || "anon";
  return `${ip}:${actor}`;
}

export function checkAiRateAndQuota(
  clientKey: string,
  estimatedTokens: number,
  overrides?: AiQuotaOverrides,
  now = Date.now(),
): RateLimitResult {
  const rpm =
    overrides?.rpm ?? parsePositiveIntEnv("RACIK_AI_RPM", 25);
  const dailyRequests =
    overrides?.dailyRequests ??
    parsePositiveIntEnv("RACIK_AI_DAILY_REQUESTS", 150);
  const dailyTokens =
    overrides?.dailyTokens ??
    parsePositiveIntEnv("RACIK_AI_DAILY_TOKENS", 80_000);

  pruneMapIfNeeded(
    burstStore,
    (entry) =>
      entry.timestamps.length === 0 ||
      now - entry.timestamps[entry.timestamps.length - 1] >= MINUTE_MS,
  );
  pruneMapIfNeeded(dailyStore, (entry) => now - entry.windowStart >= DAY_MS);

  const burst = burstStore.get(clientKey) ?? { timestamps: [] };
  const recent = burst.timestamps.filter((ts) => now - ts < MINUTE_MS);

  const existingDaily = dailyStore.get(clientKey);
  const daily: DailyQuotaEntry =
    !existingDaily || now - existingDaily.windowStart >= DAY_MS
      ? { windowStart: now, requests: 0, tokens: 0 }
      : existingDaily;

  const tokenRemaining = Math.max(0, dailyTokens - daily.tokens);

  if (recent.length >= rpm) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((MINUTE_MS - (now - recent[0])) / 1000),
    );
    burstStore.set(clientKey, { timestamps: recent });
    return {
      allowed: false,
      reason: "rate_limit",
      limit: rpm,
      remaining: 0,
      retryAfterSec,
      tokenRemaining,
    };
  }

  if (daily.requests >= dailyRequests) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((DAY_MS - (now - daily.windowStart)) / 1000),
    );
    return {
      allowed: false,
      reason: "daily_requests",
      limit: dailyRequests,
      remaining: 0,
      retryAfterSec,
      tokenRemaining,
    };
  }

  const safeTokens = Math.max(0, Math.round(estimatedTokens));
  if (daily.tokens + safeTokens > dailyTokens) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((DAY_MS - (now - daily.windowStart)) / 1000),
    );
    return {
      allowed: false,
      reason: "daily_tokens",
      limit: rpm,
      remaining: Math.max(0, rpm - recent.length),
      retryAfterSec,
      tokenRemaining,
    };
  }

  recent.push(now);
  burstStore.set(clientKey, { timestamps: recent });

  daily.requests += 1;
  daily.tokens += safeTokens;
  dailyStore.set(clientKey, daily);

  return {
    allowed: true,
    limit: rpm,
    remaining: Math.max(0, rpm - recent.length),
    retryAfterSec: 0,
    tokenRemaining: Math.max(0, dailyTokens - daily.tokens),
  };
}

export function chargeAiOutputTokens(
  clientKey: string,
  outputTokens: number,
  now = Date.now(),
): void {
  const safeOut = Math.max(0, Math.round(outputTokens));
  if (safeOut <= 0) return;
  const existing = dailyStore.get(clientKey);
  if (!existing || now - existing.windowStart >= DAY_MS) {
    dailyStore.set(clientKey, {
      windowStart: now,
      requests: 0,
      tokens: safeOut,
    });
    return;
  }
  existing.tokens += safeOut;
  dailyStore.set(clientKey, existing);
}

export function checkAuthRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = MINUTE_MS,
  now = Date.now(),
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  pruneMapIfNeeded(
    authStore,
    (entry) =>
      entry.timestamps.length === 0 ||
      now - entry.timestamps[entry.timestamps.length - 1] >= windowMs,
  );

  const entry = authStore.get(key) ?? { timestamps: [] };
  const recent = entry.timestamps.filter((ts) => now - ts < windowMs);

  if (recent.length >= maxAttempts) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - recent[0])) / 1000),
    );
    authStore.set(key, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  authStore.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - recent.length),
    retryAfterSec: 0,
  };
}

export function rateLimitHeaders(res: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(res.limit),
    "X-RateLimit-Remaining": String(Math.max(0, res.remaining)),
    "X-AI-Token-Remaining": String(Math.max(0, res.tokenRemaining)),
  };
  if (!res.allowed && res.retryAfterSec > 0) {
    headers["Retry-After"] = String(res.retryAfterSec);
  }
  return headers;
}

export function resetRateLimitsForTest(): void {
  burstStore.clear();
  dailyStore.clear();
  authStore.clear();
}
