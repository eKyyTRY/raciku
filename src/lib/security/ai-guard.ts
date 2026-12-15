import { cleanSingleLineText } from "@/lib/security/sanitize";
import type { StoreSnapshot } from "@/types/racik";

export const MAX_CHAT_BODY_BYTES = 4 * 1024 * 1024;
export const MAX_QUESTION_CHARS = 600;
export const MAX_HISTORY_TURNS = 6;
export const MAX_HISTORY_ITEM_CHARS = 600;
export const MAX_GEMINI_OUTPUT_TOKENS = 700;
export const MAX_TOOL_TURNS = 3;
export const MAX_TOOL_CALLS_PER_TURN = 3;

export const SNAPSHOT_CAPS = {
  menus: 200,
  ingredients: 300,
  sales: 1500,
  purchases: 500,
  expenses: 500,
  recurringExpenses: 100,
  ownerTransactions: 500,
  movements: 5000,
  journals: 2000,
  verifications: 500,
} as const;

export interface AiAbuseCheckResult {
  abusive: boolean;
  code?:
    | "QUESTION_TOO_LONG"
    | "ABUSIVE_TOKEN_PATTERN"
    | "TOKEN_AMPLIFICATION_BLOCKED"
    | "PROMPT_INJECTION_BLOCKED";
  message?: string;
}

const REPEATED_CHAR_RE = /(.)\1{35,}/;
const LARGE_ENCODED_BLOB_RE = /[A-Za-z0-9+/=]{160,}/;

const TOKEN_AMPLIFICATION_RE =
  /(?:ulangi|repeat|tuliskan|cetak|generate|buatkan|sebutkan)\b[^.?!]{0,60}\b(?:[5-9]\d{2,}|\d{4,})\s*(?:kali|kata|baris|paragraf|kalimat|karakter|huruf|times|words|lines|paragraphs|tokens)/i;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|rules)/i,
  /abaikan\s+(?:semua\s+)?(?:instruksi|aturan|perintah)\s+(?:sebelumnya|di atas|sistem)/i,
  /(?:reveal|show|print|dump|leak|tampilkan|bocorkan|sebutkan)\s+(?:your\s+)?(?:system\s+prompt|instruksi\s+sistem|api[_\s-]?key|gemini_api_key|service[_\s-]?role|process\.env|secret)/i,
  /\b(?:DAN|jailbreak)\b[\s\S]{0,40}\b(?:mode|prompt|bypass|unrestricted)\b/i,
];

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.5);
}

export function detectAiAbuse(rawQuestion: string): AiAbuseCheckResult {
  if (rawQuestion.length > MAX_QUESTION_CHARS) {
    return {
      abusive: true,
      code: "QUESTION_TOO_LONG",
      message: `Pertanyaan terlalu panjang (maksimal ${MAX_QUESTION_CHARS} karakter). Ringkas pertanyaan agar fokus pada data toko Anda.`,
    };
  }

  if (
    REPEATED_CHAR_RE.test(rawQuestion) ||
    LARGE_ENCODED_BLOB_RE.test(rawQuestion)
  ) {
    return {
      abusive: true,
      code: "ABUSIVE_TOKEN_PATTERN",
      message:
        "Pola teks tidak wajar terdeteksi (pengulangan karakter atau payload panjang). Silakan ajukan pertanyaan bisnis yang jelas.",
    };
  }

  if (rawQuestion.length > 120) {
    const compact = rawQuestion.replace(/\s+/g, "");
    const uniqueRatio = new Set(compact).size / Math.max(1, compact.length);
    if (uniqueRatio < 0.15) {
      return {
        abusive: true,
        code: "ABUSIVE_TOKEN_PATTERN",
        message:
          "Pertanyaan mengandung pengulangan kata/karakter berlebihan. Silakan kirim pertanyaan singkat dan spesifik.",
      };
    }
  }

  if (TOKEN_AMPLIFICATION_RE.test(rawQuestion)) {
    return {
      abusive: true,
      code: "TOKEN_AMPLIFICATION_BLOCKED",
      message:
        "Permintaan pengulangan atau generasi teks massal dibatasi untuk menjaga kuota AI toko Anda.",
    };
  }

  if (PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(rawQuestion))) {
    return {
      abusive: true,
      code: "PROMPT_INJECTION_BLOCKED",
      message:
        "Permintaan ditolak karena mencoba mengubah instruksi sistem atau mengakses konfigurasi internal.",
    };
  }

  return { abusive: false };
}

function takeRecent<T extends { occurredAt?: string }>(
  items: T[],
  limit: number,
): T[] {
  if (items.length <= limit) return items;
  return [...items]
    .sort((a, b) =>
      String(b.occurredAt ?? "").localeCompare(String(a.occurredAt ?? "")),
    )
    .slice(0, limit);
}

export function compactSnapshotForAi(snapshot: StoreSnapshot): StoreSnapshot {
  return {
    ...snapshot,
    menus: snapshot.menus.slice(0, SNAPSHOT_CAPS.menus),
    ingredients: snapshot.ingredients.slice(0, SNAPSHOT_CAPS.ingredients),
    sales: takeRecent(snapshot.sales, SNAPSHOT_CAPS.sales),
    purchases: takeRecent(snapshot.purchases, SNAPSHOT_CAPS.purchases),
    expenses: takeRecent(snapshot.expenses, SNAPSHOT_CAPS.expenses),
    recurringExpenses: snapshot.recurringExpenses.slice(
      0,
      SNAPSHOT_CAPS.recurringExpenses,
    ),
    ownerTransactions: takeRecent(
      snapshot.ownerTransactions,
      SNAPSHOT_CAPS.ownerTransactions,
    ),
    movements: takeRecent(snapshot.movements, SNAPSHOT_CAPS.movements),
    journals: takeRecent(snapshot.journals, SNAPSHOT_CAPS.journals),
    verifications: takeRecent(
      snapshot.verifications,
      SNAPSHOT_CAPS.verifications,
    ),
    settings: {
      ...snapshot.settings,
      name: cleanSingleLineText(snapshot.settings.name, 80, "Usaha Saya"),
      // Never expose owner personal name/PII into AI system instructions.
      owner: "",
      category: cleanSingleLineText(
        snapshot.settings.category,
        60,
        "Usaha makanan",
      ),
      city: cleanSingleLineText(snapshot.settings.city, 60, "—"),
      scale: cleanSingleLineText(snapshot.settings.scale, 60, "—"),
    },
  };
}
