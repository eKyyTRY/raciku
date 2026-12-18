import { NextResponse } from "next/server";
import {
  localFallbackAnswer,
  resolvePeriodRange,
  TOOL_DECLARATIONS,
  type AiChatResponse,
  type AiRawToolResult,
  type ChatHistoryMessage,
} from "@/lib/ai/tools";
import { migrateToStoreSnapshot } from "@/lib/repository";
import {
  getAccountByEmail,
  isDemoSessionUser,
  syncAccountStoreWithSupabase,
} from "@/lib/security/account-store";
import {
  compactSnapshotForAi,
  detectAiAbuse,
  estimateTokens,
  MAX_CHAT_BODY_BYTES,
  MAX_TOOL_CALLS_PER_TURN,
  MAX_TOOL_TURNS,
} from "@/lib/security/ai-guard";
import {
  buildAiCacheKey,
  buildGroundedRagContext,
  buildHardenedSystemPrompt,
  callGeminiGateway,
  getCachedAiResponse,
  recordAiSecurityEvent,
  routeAiQuery,
  sanitizeConversationMemory,
  setCachedAiResponse,
  stripSensitiveText,
  validateAndExecuteAiTool,
  verifyAiOutputGuardrail,
  type GeminiContent,
  type GeminiPart,
} from "@/lib/security/ai-layers";
import { safeErrorPayload, securityJsonHeaders } from "@/lib/security/errors";
import {
  CASHIER_ALLOWED_AI_TOOLS,
  CASHIER_FORBIDDEN_AI_RE,
} from "@/lib/security/rbac";
import {
  chargeAiOutputTokensDistributed,
  checkAiRateAndQuotaDistributed,
  rateLimitHeaders,
  resolveClientKey,
} from "@/lib/security/rate-limit";
import {
  cleanSingleLineText,
  getUnexpectedKeys,
  hasOwnForbiddenKey,
  isPlainObject,
} from "@/lib/security/sanitize";
import { getGeminiApiKey } from "@/lib/security/server-env";
import { extractSessionFromCookieHeader } from "@/lib/security/session-token";
import { isSameOriginRequest } from "@/lib/security/origin";
import { readLimitedBodyText } from "@/lib/security/request-body";
import { getSupabaseConfig, isHostedProduction } from "@/lib/security/server-env";
import type { StoreSnapshot } from "@/types/racik";

const ALLOWED_CHAT_BODY_KEYS = ["question", "history", "snapshot"] as const;

async function runGeminiWithSecurityLayers(
  question: string,
  history: ChatHistoryMessage[],
  snapshot: StoreSnapshot,
  apiKey: string,
  isCashierOperational: boolean,
  workspaceKey: string,
): Promise<AiChatResponse | null> {
  // Layer 3 (Grounded RAG) + Layer 4 (Hardened System Prompt)
  const ragContext = buildGroundedRagContext(
    question,
    snapshot,
    isCashierOperational,
  );
  const systemInstruction = buildHardenedSystemPrompt(
    snapshot,
    isCashierOperational,
    ragContext,
  );

  const contents: GeminiContent[] = [
    ...history.map((msg) => ({
      role: (msg.role === "assistant" ? "model" : "user") as "user" | "model",
      parts: [{ text: msg.content }],
    })),
    {
      role: "user",
      parts: [{ text: question }],
    },
  ];

  const toolsUsed: string[] = [];
  const rawResults: AiRawToolResult[] = [];
  let externalReferencesUsed = false;
  let periodLabel = resolvePeriodRange(snapshot, "30d").periodLabel;

  const allowedDeclarations = isCashierOperational
    ? TOOL_DECLARATIONS.filter((t) => CASHIER_ALLOWED_AI_TOOLS.has(t.name))
    : TOOL_DECLARATIONS;

  for (let turn = 0; turn <= MAX_TOOL_TURNS; turn++) {
    // On the final turn, omit tool declarations so Gemini synthesizes a final text answer instead of looping.
    const turnDeclarations = turn === MAX_TOOL_TURNS ? [] : allowedDeclarations;
    // Layer 1: Hardened API Wrapper
    const gatewayRes = await callGeminiGateway({
      apiKey,
      systemInstruction,
      contents,
      declarations: turnDeclarations,
    });

    if (!gatewayRes.ok) {
      recordAiSecurityEvent({
        workspaceKey,
        role: isCashierOperational ? "cashier" : "owner",
        layer: "1.api-wrapper",
        event: "UPSTREAM_FALLBACK",
        detail: `HTTP ${gatewayRes.status}`,
      });
      return null;
    }

    const parts = gatewayRes.parts;
    const functionCalls = parts
      .filter((p) => p.functionCall?.name)
      .slice(0, MAX_TOOL_CALLS_PER_TURN);

    if (functionCalls.length === 0) {
      const rawAnswer = parts
        .filter((p) => !p.thought)
        .map((p) => p.text ?? "")
        .join("\n")
        .trim();
      if (!rawAnswer) return null;

      // Layer 7: Post-Generation Output Guardrail
      const guardrail = verifyAiOutputGuardrail(rawAnswer, isCashierOperational);
      if (guardrail.flagged) {
        recordAiSecurityEvent({
          workspaceKey,
          role: isCashierOperational ? "cashier" : "owner",
          layer: "7.guardrails-events",
          event: guardrail.reason ?? "OUTPUT_GUARDRAIL_TRIGGERED",
        });
      }

      return {
        answer: guardrail.safeText,
        mode: "gemini",
        toolsUsed,
        externalReferencesUsed,
        periodLabel,
        rawResults,
      };
    }

    if (turn === MAX_TOOL_TURNS) {
      break;
    }

    contents.push({ role: "model", parts });

    const responseParts: GeminiPart[] = [];
    for (const callPart of functionCalls) {
      const fnName = callPart.functionCall?.name ?? "";
      // Layer 2: Tool Calling Security (allowlist + arg clamping + role redaction)
      const exec = validateAndExecuteAiTool(
        fnName,
        callPart.functionCall?.args,
        snapshot,
        { isCashierOperational },
      );

      if (!exec.allowed || !exec.result) {
        recordAiSecurityEvent({
          workspaceKey,
          role: isCashierOperational ? "cashier" : "owner",
          layer: "2.tool-calling",
          event: exec.reason ?? "TOOL_CALL_DENIED",
          detail: fnName,
        });
        continue;
      }

      const toolResult = exec.result;
      if (!toolsUsed.includes(fnName)) {
        toolsUsed.push(fnName);
      }
      if (toolResult.isExternalReference) {
        externalReferencesUsed = true;
      }
      if (toolResult.periodLabel) {
        periodLabel = toolResult.periodLabel;
      }
      rawResults.push({
        tool: toolResult.tool,
        data: toolResult.data ?? null,
        periodLabel: toolResult.periodLabel,
        isExternalReference: toolResult.isExternalReference,
      });

      responseParts.push({
        functionResponse: {
          name: fnName,
          response: {
            result: toolResult,
          },
        },
      });
    }

    if (responseParts.length === 0) {
      break;
    }
    contents.push({ role: "user", parts: responseParts });
  }

  return null;
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json(
        safeErrorPayload(
          "Permintaan lintas origin tidak diizinkan.",
          "FORBIDDEN_ORIGIN",
        ),
        { status: 403, headers: securityJsonHeaders() },
      );
    }

    const sessionCheck = extractSessionFromCookieHeader(
      request.headers.get("cookie"),
    );
    if (sessionCheck.present && !sessionCheck.valid) {
      return NextResponse.json(
        safeErrorPayload(
          "Sesi tidak valid atau kedaluwarsa. Silakan masuk kembali.",
          "INVALID_SESSION",
        ),
        { status: 401, headers: securityJsonHeaders() },
      );
    }

    const enforceAuth =
      process.env.RACIK_ENFORCE_API_AUTH === "true" ||
      process.env.NODE_ENV === "production";
    if (enforceAuth && !sessionCheck.user) {
      return NextResponse.json(
        safeErrorPayload(
          "Autentikasi diperlukan untuk mengakses konsultan toko.",
          "AUTH_REQUIRED",
        ),
        { status: 401, headers: securityJsonHeaders() },
      );
    }

    let isCashierOperational = false;
    let workspaceKey = "anonymous";
    let effectiveRole = "owner";

    if (sessionCheck.user) {
      if (isDemoSessionUser(sessionCheck.user)) {
        return NextResponse.json(
          safeErrorPayload(
            "Konsultan AI hanya tersedia untuk akun terdaftar. Masuk atau daftar terlebih dahulu untuk memakai fitur ini.",
            "DEMO_RESTRICTED",
          ),
          { status: 403, headers: securityJsonHeaders() },
        );
      }
      const accountSync = await syncAccountStoreWithSupabase();
      if ((!accountSync.ok && getSupabaseConfig()) || (isHostedProduction() && !getSupabaseConfig())) {
        return NextResponse.json(
          safeErrorPayload("Autentikasi sedang tidak tersedia.", "AUTH_STORE_UNAVAILABLE"),
          { status: 503, headers: securityJsonHeaders() },
        );
      }
      const liveAccount = getAccountByEmail(sessionCheck.user.email);
      if (!liveAccount) {
        return NextResponse.json(
          safeErrorPayload(
            "Akun Anda sudah tidak terdaftar atau telah dihapus oleh Admin toko.",
            "ACCOUNT_REVOKED",
          ),
          { status: 401, headers: securityJsonHeaders() },
        );
      }
      if (!liveAccount.active) {
        return NextResponse.json(
          safeErrorPayload(
            "Akun Anda telah dinonaktifkan oleh Admin toko.",
            "ACCOUNT_DISABLED",
          ),
          { status: 401, headers: securityJsonHeaders() },
        );
      }
      const passwordChangedAt = Date.parse(liveAccount.passwordChangedAt ?? "");
      if (Number.isFinite(passwordChangedAt) && (sessionCheck.user.issuedAt ?? 0) < passwordChangedAt) {
        return NextResponse.json(
          safeErrorPayload("Sesi berakhir setelah kata sandi diubah. Silakan masuk kembali.", "SESSION_REVOKED"),
          { status: 401, headers: securityJsonHeaders() },
        );
      }
      workspaceKey = liveAccount.workspaceKey;
      effectiveRole = liveAccount.role;

      if (liveAccount.role === "cashier") {
        if (!liveAccount.permissions.useAiOperational) {
          recordAiSecurityEvent({
            workspaceKey,
            role: "cashier",
            layer: "7.guardrails-events",
            event: "FORBIDDEN_ROLE",
          });
          return NextResponse.json(
            safeErrorPayload(
              "Akun Kasir Anda belum diberi izin mengakses AI Konsultan. Hubungi Admin toko jika memerlukan akses operasional.",
              "FORBIDDEN_ROLE",
            ),
            { status: 403, headers: securityJsonHeaders() },
          );
        }
        isCashierOperational = true;
      }
    }

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_CHAT_BODY_BYTES) {
      return NextResponse.json(
        safeErrorPayload(
          "Ukuran data permintaan melebihi batas aman server (4 MB).",
          "PAYLOAD_TOO_LARGE",
        ),
        { status: 413, headers: securityJsonHeaders() },
      );
    }

    const rawText = await readLimitedBodyText(request, MAX_CHAT_BODY_BYTES);
    if (rawText === null) {
      return NextResponse.json(
        safeErrorPayload(
          "Ukuran data permintaan melebihi batas aman server (4 MB).",
          "PAYLOAD_TOO_LARGE",
        ),
        { status: 413, headers: securityJsonHeaders() },
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        safeErrorPayload("Format body JSON tidak valid.", "INVALID_JSON"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    if (!isPlainObject(parsedBody) || hasOwnForbiddenKey(parsedBody)) {
      return NextResponse.json(
        safeErrorPayload(
          "Struktur objek permintaan tidak diizinkan.",
          "MASS_ASSIGNMENT_REJECTED",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const unexpectedKeys = getUnexpectedKeys(parsedBody, ALLOWED_CHAT_BODY_KEYS);
    if (unexpectedKeys.length > 0) {
      return NextResponse.json(
        safeErrorPayload(
          "Permintaan memuat atribut yang tidak diizinkan.",
          "MASS_ASSIGNMENT_REJECTED",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const rawQuestion =
      typeof parsedBody.question === "string" ? parsedBody.question.trim() : "";
    if (!rawQuestion) {
      return NextResponse.json(
        safeErrorPayload("Pertanyaan tidak boleh kosong.", "EMPTY_QUESTION"),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    // Layer 7: Input Guardrail (Abuse, Token Amplification, Prompt Injection)
    const abuse = detectAiAbuse(rawQuestion);
    if (abuse.abusive) {
      recordAiSecurityEvent({
        workspaceKey,
        role: effectiveRole,
        layer: "7.guardrails-events",
        event: abuse.code ?? "ABUSIVE_REQUEST",
      });
      return NextResponse.json(
        safeErrorPayload(
          abuse.message ?? "Permintaan tidak dapat diproses.",
          abuse.code ?? "ABUSIVE_REQUEST",
        ),
        { status: 400, headers: securityJsonHeaders() },
      );
    }

    const cleanQuestion = stripSensitiveText(
      cleanSingleLineText(rawQuestion, 600),
    );
    if (isCashierOperational && CASHIER_FORBIDDEN_AI_RE.test(cleanQuestion)) {
      recordAiSecurityEvent({
        workspaceKey,
        role: "cashier",
        layer: "7.guardrails-events",
        event: "FORBIDDEN_FINANCIAL_SCOPE",
      });
      return NextResponse.json(
        safeErrorPayload(
          "Data Laba Rugi, Neraca SAK EMKM, HPP/margin, dan arus kas dikunci khusus untuk akun Admin / Pemilik. Akun Kasir hanya dapat menanyakan status sisa stok bahan dan jam ramai operasional.",
          "FORBIDDEN_FINANCIAL_SCOPE",
        ),
        { status: 403, headers: securityJsonHeaders() },
      );
    }

    // Layer 5: Bounded & Sanitized Memory
    const memoryCheck = sanitizeConversationMemory(
      parsedBody.history,
      isCashierOperational,
    );
    if (!memoryCheck.ok) {
      recordAiSecurityEvent({
        workspaceKey,
        role: effectiveRole,
        layer: "5.bounded-memory",
        event: memoryCheck.code,
      });
      return NextResponse.json(
        safeErrorPayload(memoryCheck.message, memoryCheck.code),
        { status: memoryCheck.status, headers: securityJsonHeaders() },
      );
    }
    const cleanHistory = memoryCheck.history;

    const estimatedInputTokens =
      estimateTokens(cleanQuestion) +
      estimateTokens(JSON.stringify(cleanHistory)) +
      250;

    const clientKey = resolveClientKey(request, sessionCheck.user?.email);
    const rl = await checkAiRateAndQuotaDistributed(clientKey, estimatedInputTokens);
    if (!rl.allowed) {
      recordAiSecurityEvent({
        workspaceKey,
        role: effectiveRole,
        layer: "7.guardrails-events",
        event: rl.reason === "rate_limit" ? "RATE_LIMIT_EXCEEDED" : "QUOTA_EXCEEDED",
      });
      const msg =
        rl.reason === "daily_tokens"
          ? "Kuota token AI harian Anda sudah mencapai batas aman. Silakan lanjutkan besok atau pakai analisis laporan di dashboard."
          : rl.reason === "daily_requests"
            ? "Batas pertanyaan AI harian sudah tercapai. Silakan coba lagi besok."
            : "Terlalu banyak permintaan dalam 1 menit. Silakan tunggu sebentar sebelum bertanya lagi.";
      return NextResponse.json(
        safeErrorPayload(
          msg,
          rl.reason === "rate_limit" ? "RATE_LIMIT_EXCEEDED" : "QUOTA_EXCEEDED",
        ),
        {
          status: 429,
          headers: securityJsonHeaders(rateLimitHeaders(rl)),
        },
      );
    }

    const migrated = migrateToStoreSnapshot(parsedBody.snapshot);
    if (!migrated) {
      return NextResponse.json(
        safeErrorPayload(
          "Snapshot data toko tidak valid atau tidak lengkap.",
          "INVALID_SNAPSHOT",
        ),
        {
          status: 400,
          headers: securityJsonHeaders(rateLimitHeaders(rl)),
        },
      );
    }

    const safeSnapshot = compactSnapshotForAi(migrated);
    const apiKey = getGeminiApiKey();

    // Layer 6: Tenant & Role-Isolated Response Cache (only for stateless / single-turn queries)
    const cacheKey =
      cleanHistory.length === 0
        ? buildAiCacheKey({
            workspaceKey,
            role: effectiveRole,
            question: cleanQuestion,
            hasGeminiKey: Boolean(apiKey),
            snapshot: safeSnapshot,
          })
        : null;

    if (cacheKey) {
      const cached = getCachedAiResponse(cacheKey);
      if (cached) {
        recordAiSecurityEvent({
          workspaceKey,
          role: effectiveRole,
          layer: "6.caching-routing",
          event: "CACHE_HIT",
        });
        return NextResponse.json(cached, {
          headers: securityJsonHeaders({
            ...rateLimitHeaders(rl),
            "X-AI-Route": "cache",
          }),
        });
      }
    }

    // Layer 6: Smart Cost & Security Routing
    const routeDecision = routeAiQuery(
      cleanQuestion,
      safeSnapshot,
      Boolean(apiKey),
    );

    if (routeDecision.route === "gemini" && apiKey) {
      try {
        const geminiResult = await runGeminiWithSecurityLayers(
          cleanQuestion,
          cleanHistory,
          safeSnapshot,
          apiKey,
          isCashierOperational,
          workspaceKey,
        );
        if (geminiResult) {
          await chargeAiOutputTokensDistributed(
            clientKey,
            estimateTokens(geminiResult.answer),
          );
          if (cacheKey) setCachedAiResponse(cacheKey, geminiResult);
          recordAiSecurityEvent({
            workspaceKey,
            role: effectiveRole,
            layer: "6.caching-routing",
            event: "ROUTED_GEMINI",
          });
          return NextResponse.json(geminiResult, {
            headers: securityJsonHeaders({
              ...rateLimitHeaders(rl),
              "X-AI-Route": "gemini",
            }),
          });
        }
      } catch {
        // Upstream failure falls through cleanly to deterministic engine.
      }
    }

    const fallback = localFallbackAnswer(
      cleanQuestion,
      safeSnapshot,
      cleanHistory,
      { cashierOperational: isCashierOperational },
    );

    // Layer 7: Output Guardrail on deterministic fallback as well
    const checkedFallback = verifyAiOutputGuardrail(
      fallback.answer,
      isCashierOperational,
    );
    const finalResponse: AiChatResponse = {
      ...fallback,
      answer: checkedFallback.safeText,
    };

    await chargeAiOutputTokensDistributed(
      clientKey,
      estimateTokens(finalResponse.answer),
    );
    if (cacheKey) setCachedAiResponse(cacheKey, finalResponse);

    const routeHeader =
      routeDecision.route === "off-domain-refusal" ? "refusal" : "deterministic";
    recordAiSecurityEvent({
      workspaceKey,
      role: effectiveRole,
      layer: "6.caching-routing",
      event:
        routeHeader === "refusal" ? "ROUTED_OFF_DOMAIN_REFUSAL" : "ROUTED_LOCAL",
    });

    return NextResponse.json(finalResponse, {
      headers: securityJsonHeaders({
        ...rateLimitHeaders(rl),
        "X-AI-Route": routeHeader,
      }),
    });
  } catch {
    return NextResponse.json(
      safeErrorPayload(
        "Layanan konsultan sedang mengalami gangguan sementara. Data toko Anda tetap aman.",
        "INTERNAL_ERROR",
      ),
      { status: 500, headers: securityJsonHeaders() },
    );
  }
}
