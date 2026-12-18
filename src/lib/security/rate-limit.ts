import { getUpstashRedisConfig, isHostedProduction } from "@/lib/security/server-env";
import { isIP } from "node:net";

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

function validIp(value: string | null): string | null {
  const ip = value?.trim();
  return ip && isIP(ip) ? ip : null;
}

export function resolveTrustedClientIp(headers: Headers): string {
  // Cloudflare overwrites this header at its edge. Prefer it over XFF, which
  // can contain a client-supplied value unless the ingress rewrites the chain.
  return (
    validIp(headers.get("cf-connecting-ip")) ??
    validIp(headers.get("x-real-ip")) ??
    validIp(headers.get("x-forwarded-for")?.split(",")[0] ?? null) ??
    "local"
  );
}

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
  const actor = sessionEmail?.trim().toLowerCase();
  if (actor) {
    // Key authenticated users strictly by account identity so X-Forwarded-For rotation cannot bypass quotas.
    return `user:${actor}`;
  }

  const ip = resolveTrustedClientIp(request.headers);

  return `${ip}:anon`;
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

const REDIS_TIMEOUT_MS = 2_500;

async function runRedisPipeline(
  commands: Array<Array<string | number>>,
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  const cfg = getUpstashRedisConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    return Array.isArray(data)
      ? (data as Array<{ result?: unknown; error?: string }>)
      : null;
  } catch {
    return null;
  }
}

export async function checkAiRateAndQuotaDistributed(
  clientKey: string,
  estimatedTokens: number,
  overrides?: AiQuotaOverrides,
  now = Date.now(),
): Promise<RateLimitResult> {
  const cfg = getUpstashRedisConfig();
  if (!cfg) {
    if (isHostedProduction()) {
      return {
        allowed: false,
        reason: "rate_limit",
        limit: 0,
        remaining: 0,
        retryAfterSec: 60,
        tokenRemaining: 0,
      };
    }
    return checkAiRateAndQuota(clientKey, estimatedTokens, overrides, now);
  }

  const rpm = overrides?.rpm ?? parsePositiveIntEnv("RACIK_AI_RPM", 25);
  const dailyRequests =
    overrides?.dailyRequests ??
    parsePositiveIntEnv("RACIK_AI_DAILY_REQUESTS", 150);
  const dailyTokens =
    overrides?.dailyTokens ??
    parsePositiveIntEnv("RACIK_AI_DAILY_TOKENS", 80_000);

  const safeTokens = Math.max(0, Math.round(estimatedTokens));
  const minuteBucket = Math.floor(now / MINUTE_MS);
  const dayBucket = Math.floor(now / DAY_MS);
  const minKey = `racik:rl:ai:min:${clientKey}:${minuteBucket}`;
  const dayReqKey = `racik:rl:ai:day:${clientKey}:${dayBucket}`;
  const dayTokKey = `racik:rl:ai:tok:${clientKey}:${dayBucket}`;

  const pipe = await runRedisPipeline([
    ["INCR", minKey],
    ["EXPIRE", minKey, 120],
    ["INCR", dayReqKey],
    ["EXPIRE", dayReqKey, 90_000],
    ["INCRBY", dayTokKey, safeTokens],
    ["EXPIRE", dayTokKey, 90_000],
  ]);

  if (!pipe || pipe.length < 6 || pipe.some((item) => item?.error)) {
    if (isHostedProduction()) {
      return {
        allowed: false,
        reason: "rate_limit",
        limit: rpm,
        remaining: 0,
        retryAfterSec: 60,
        tokenRemaining: 0,
      };
    }
    return checkAiRateAndQuota(clientKey, estimatedTokens, overrides, now);
  }

  const minCount = Number(pipe[0]?.result ?? 0);
  const dayReqCount = Number(pipe[2]?.result ?? 0);
  const dayTokCount = Number(pipe[4]?.result ?? 0);
  if (![minCount, dayReqCount, dayTokCount].every(Number.isSafeInteger) || minCount < 1 || dayReqCount < 1 || dayTokCount < 0) {
    if (isHostedProduction()) {
      return {
        allowed: false,
        reason: "rate_limit",
        limit: rpm,
        remaining: 0,
        retryAfterSec: 60,
        tokenRemaining: 0,
      };
    }
    return checkAiRateAndQuota(clientKey, estimatedTokens, overrides, now);
  }

  if (minCount > rpm) {
    return {
      allowed: false,
      reason: "rate_limit",
      limit: rpm,
      remaining: 0,
      retryAfterSec: Math.max(1, 60 - Math.floor((now % MINUTE_MS) / 1000)),
      tokenRemaining: Math.max(0, dailyTokens - dayTokCount),
    };
  }

  if (dayReqCount > dailyRequests) {
    return {
      allowed: false,
      reason: "daily_requests",
      limit: dailyRequests,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 1000)),
      tokenRemaining: Math.max(0, dailyTokens - dayTokCount),
    };
  }

  if (dayTokCount > dailyTokens) {
    return {
      allowed: false,
      reason: "daily_tokens",
      limit: rpm,
      remaining: Math.max(0, rpm - minCount),
      retryAfterSec: Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 1000)),
      tokenRemaining: 0,
    };
  }

  return {
    allowed: true,
    limit: rpm,
    remaining: Math.max(0, rpm - minCount),
    retryAfterSec: 0,
    tokenRemaining: Math.max(0, dailyTokens - dayTokCount),
  };
}

export async function chargeAiOutputTokensDistributed(
  clientKey: string,
  outputTokens: number,
  now = Date.now(),
): Promise<void> {
  const safeOut = Math.max(0, Math.round(outputTokens));
  if (safeOut <= 0) return;

  const cfg = getUpstashRedisConfig();
  if (!cfg) {
    chargeAiOutputTokens(clientKey, safeOut, now);
    return;
  }

  const dayBucket = Math.floor(now / DAY_MS);
  const dayTokKey = `racik:rl:ai:tok:${clientKey}:${dayBucket}`;
  const pipe = await runRedisPipeline([
    ["INCRBY", dayTokKey, safeOut],
    ["EXPIRE", dayTokKey, 90_000],
  ]);
  if (!pipe) {
    chargeAiOutputTokens(clientKey, safeOut, now);
  }
}

export async function checkAuthRateLimitDistributed(
  key: string,
  maxAttempts = 10,
  windowMs = MINUTE_MS,
  now = Date.now(),
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const cfg = getUpstashRedisConfig();
  if (!cfg) {
    if (isHostedProduction()) {
      return { allowed: false, remaining: 0, retryAfterSec: 60 };
    }
    return checkAuthRateLimit(key, maxAttempts, windowMs, now);
  }

  const bucket = Math.floor(now / windowMs);
  const redisKey = `racik:rl:auth:${key}:${bucket}`;
  const ttlSec = Math.max(10, Math.ceil((windowMs * 2) / 1000));
  const pipe = await runRedisPipeline([
    ["INCR", redisKey],
    ["EXPIRE", redisKey, ttlSec],
  ]);

  if (!pipe || pipe.length < 2 || pipe.some((item) => item?.error)) {
    if (isHostedProduction()) {
      return { allowed: false, remaining: 0, retryAfterSec: 60 };
    }
    return checkAuthRateLimit(key, maxAttempts, windowMs, now);
  }

  const count = Number(pipe[0]?.result ?? 0);
  if (!Number.isSafeInteger(count) || count < 1) {
    if (isHostedProduction()) {
      return { allowed: false, remaining: 0, retryAfterSec: 60 };
    }
    return checkAuthRateLimit(key, maxAttempts, windowMs, now);
  }
  if (count > maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((windowMs - (now % windowMs)) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - count),
    retryAfterSec: 0,
  };
}

export async function claimAuthCooldownDistributed(
  key: string,
  cooldownMs: number,
  now = Date.now(),
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const safeCooldownMs = Math.max(1_000, Math.floor(cooldownMs));
  const cfg = getUpstashRedisConfig();
  if (!cfg) {
    if (isHostedProduction()) return { allowed: false, retryAfterSec: safeCooldownMs / 1000 };
    const result = checkAuthRateLimit(
      `cooldown:${key}`,
      1,
      safeCooldownMs,
      now,
    );
    return { allowed: result.allowed, retryAfterSec: result.retryAfterSec };
  }

  const redisKey = `racik:rl:cooldown:${key}`;
  const ttlSec = Math.max(1, Math.ceil(safeCooldownMs / 1000));
  const claimed = await runRedisPipeline([
    ["SET", redisKey, String(now), "NX", "EX", ttlSec],
  ]);
  if (!claimed || claimed[0]?.error) {
    if (isHostedProduction()) return { allowed: false, retryAfterSec: ttlSec };
    const result = checkAuthRateLimit(
      `cooldown:${key}`,
      1,
      safeCooldownMs,
      now,
    );
    return { allowed: result.allowed, retryAfterSec: result.retryAfterSec };
  }
  if (claimed[0]?.result === "OK") {
    return { allowed: true, retryAfterSec: 0 };
  }

  const ttl = await runRedisPipeline([["TTL", redisKey]]);
  const remainingSec = Number(ttl?.[0]?.result ?? ttlSec);
  return {
    allowed: false,
    retryAfterSec: Number.isFinite(remainingSec)
      ? Math.max(1, remainingSec)
      : ttlSec,
  };
}
