"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowUp,
  Bot,
  Database,
  Globe2,
  Send,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  WifiOff,
} from "lucide-react";
import {
  localFallbackAnswer,
  resolvePeriodRange,
  TOOL_DECLARATIONS,
  type AiChatResponse,
  type ChatHistoryMessage,
} from "@/lib/ai/tools";
import { generateFinancialStatements } from "@/lib/engines";
import {
  CASHIER_ALLOWED_AI_TOOLS,
  CASHIER_FORBIDDEN_AI_RE,
} from "@/lib/security/rbac";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

type UiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: AiChatResponse["mode"];
  toolsUsed?: string[];
  externalReferencesUsed?: boolean;
  periodLabel?: string;
};

const OWNER_SUGGESTIONS = [
  "Menu apa yang paling menguntungkan bulan ini?",
  "Prediksi arus kas 14 hari ke depan dan batas aman Prive?",
  "Kalau harga susu naik 10%, margin saya jadi berapa?",
  "Bandingkan harga kopi susu kami dengan harga pasar?",
  "Bahan apa yang harus dibeli besok dan nilai stok sekarang?",
  "Ringkasan Laba Rugi, Arus Kas, dan Neraca SAK EMKM?",
];

const CASHIER_SUGGESTIONS = [
  "Bahan baku apa yang sedang kritis atau menipis hari ini?",
  "Jam berapa transaksi toko paling ramai dalam 7 hari terakhir?",
  "Menu apa yang paling sering dipesan pelanggan minggu ini?",
  "Apakah ada bahan yang berstatus stok minus dan perlu verifikasi?",
];

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getServerOnlineSnapshot() {
  return true;
}

export default function AiPage() {
  const {
    snapshot,
    menus,
    ingredients,
    verifications,
    settings,
    role,
    hydrated,
  } = useData();
  const isOwner = role === "owner";
  const online = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const { startDate, endDate, periodLabel } = useMemo(
    () => resolvePeriodRange(snapshot, "30d"),
    [snapshot],
  );

  const statements = useMemo(
    () => generateFinancialStatements(snapshot, startDate, endDate),
    [snapshot, startDate, endDate],
  );

  const activeSalesCount = useMemo(
    () =>
      snapshot.sales.filter((s) => s.status !== "voided" && !s.voidedAt).length,
    [snapshot.sales],
  );

  const openVerifCount = useMemo(
    () => verifications.filter((v) => !v.resolvedAt).length,
    [verifications],
  );

  const firstName = settings.owner.trim().split(" ")[0] || "Tim";
  const greetingText = useMemo(
    () =>
      !isOwner
        ? `Halo Tim Kasir ${settings.name}. Mode AI Operasional aktif (${periodLabel}). Anda dapat menanyakan status sisa stok, bahan kritis, menu terlaris, dan jam ramai toko. Informasi keuangan SAK EMKM & prive tetap dikunci untuk akun Admin.`
        : hydrated
          ? `Halo ${firstName}. Saya konsultan bisnis untuk ${settings.name} (${periodLabel}). Tanya apa saja seputar profitabilitas menu, stok Moving Average, laporan SAK EMKM, prediksi arus kas 7/14/30 hari, atau pembanding harga pasar.`
          : `Halo ${firstName}. Memuat data ${settings.name} (${periodLabel})… Tanya apa saja seputar profitabilitas menu, stok, laporan SAK EMKM, prediksi arus kas, atau pembanding harga pasar.`,
    [firstName, hydrated, isOwner, periodLabel, settings.name],
  );

  const greetingMessage = useMemo<UiMessage>(
    () => ({
      id: "m-0",
      role: "assistant",
      content: greetingText,
      mode: "local-fallback",
      periodLabel,
    }),
    [greetingText, periodLabel],
  );

  const [chatMessages, setChatMessages] = useState<UiMessage[]>([]);
  const messages = useMemo(
    () => [greetingMessage, ...chatMessages],
    [greetingMessage, chatMessages],
  );
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [lastMode, setLastMode] = useState<"gemini" | "local-fallback">(
    "local-fallback",
  );
  const endRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  async function sendQuestion(text: string) {
    const question = text.trim();
    if (!question || thinking) return;

    const historyPayload: ChatHistoryMessage[] = messages
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    const userSeq = msgSeqRef.current++;
    const userMsg: UiMessage = {
      id: `u-${userSeq}`,
      role: "user",
      content: question,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setInput("");
    setThinking(true);

    let reply: AiChatResponse | null = null;
    let serverDeniedMessage: string | null = null;

    if (online) {
      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            history: historyPayload,
            snapshot,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as AiChatResponse;
          if (data && typeof data.answer === "string") {
            reply = data;
          }
        } else {
          const errJson = (await res.json().catch(() => null)) as
            | { error?: string; refId?: string }
            | null;
          if (errJson?.error) {
            serverDeniedMessage = errJson.refId
              ? `${errJson.error}\n\nKode referensi: ${errJson.refId}`
              : errJson.error;
          } else {
            serverDeniedMessage =
              "Permintaan tidak dapat diproses oleh server saat ini. Silakan coba lagi sebentar.";
          }
        }
      } catch {
        // Network error when offline/unreachable falls back seamlessly to deterministic in-browser engine.
      }
    }

    if (serverDeniedMessage) {
      const assistantSeq = msgSeqRef.current++;
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${assistantSeq}`,
          role: "assistant",
          content: serverDeniedMessage,
          mode: lastMode,
          periodLabel,
        },
      ]);
      setThinking(false);
      return;
    }

    if (!reply) {
      if (!isOwner && CASHIER_FORBIDDEN_AI_RE.test(question)) {
        const assistantSeq = msgSeqRef.current++;
        setChatMessages((prev) => [
          ...prev,
          {
            id: `a-${assistantSeq}`,
            role: "assistant",
            content:
              "Pertanyaan seputar laporan keuangan SAK EMKM, laba bersih, HPP/margin, prive, dan prediksi kas hanya dapat diakses menggunakan akun Admin / Pemilik.",
            mode: "local-fallback",
            periodLabel,
          },
        ]);
        setThinking(false);
        return;
      }
      reply = localFallbackAnswer(question, snapshot, historyPayload);
    }

    const assistantSeq = msgSeqRef.current++;
    setLastMode(reply.mode);
    setChatMessages((prev) => [
      ...prev,
      {
        id: `a-${assistantSeq}`,
        role: "assistant",
        content: reply.answer,
        mode: reply.mode,
        toolsUsed: reply.toolsUsed,
        externalReferencesUsed: reply.externalReferencesUsed,
        periodLabel: reply.periodLabel,
      },
    ]);
    setThinking(false);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#6b5a50]">
            {periodLabel} · {menus.length} menu · {ingredients.length} bahan
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            AI Konsultan Bisnis
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[10px] font-bold",
                !online
                  ? "bg-amber-100 text-amber-800"
                  : lastMode === "gemini"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-brand-soft text-brand",
              )}
            >
              {!online
                ? "Offline · Mode Lokal"
                : lastMode === "gemini"
                  ? "Gemini AI + Tool Engine"
                  : "Mode Lokal Deterministik"}
            </span>
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Semua angka toko dihitung oleh rule engine &amp; buku besar —
            bukan tebakan.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-line bg-white/80 px-3.5 py-2 text-[10.5px] font-semibold text-[#6b5a50]">
          {online ? (
            <ShieldCheck size={14} className="text-brand" />
          ) : (
            <WifiOff size={14} className="text-amber-600" />
          )}
          <span>
            {online ? "Terhubung ke /api/ai/chat" : "Fallback lokal siap pakai"}
          </span>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.45fr_0.65fr]">
        <section className="card flex min-h-[580px] flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-deep text-white">
                <Bot size={18} />
              </span>
              <div>
                <p className="text-[12px] font-bold text-ink">
                  Konsultan Racik
                </p>
                <p className="text-[10px] text-muted">
                  {online
                    ? "Gemini Tool-Calling + Fallback Deterministik"
                    : "Offline — membaca langsung catatan perangkat"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatMessages([])}
              className="h-11 rounded-full px-3 text-[10.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand"
            >
              Reset Chat
            </button>
          </div>

          <div className="mt-4 flex-1 space-y-3.5 overflow-y-auto pr-1">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex gap-2.5",
                  message.role === "user" && "justify-end",
                )}
              >
                {message.role === "assistant" ? (
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                    <Sparkles size={14} />
                  </span>
                ) : null}
                <div
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-3 text-[11.5px] leading-relaxed sm:max-w-[82%]",
                    message.role === "assistant"
                      ? "rounded-tl-md border border-line bg-white text-[#4b3c34]"
                      : "rounded-tr-md bg-brand-deep text-white",
                  )}
                >
                  <div className="whitespace-pre-line">{message.content}</div>

                  {message.role === "assistant" &&
                  message.externalReferencesUsed ? (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-[10px] text-[#9a3412]">
                      <Globe2 size={14} className="mt-0.5 shrink-0" />
                      <span>
                        <b>Referensi Eksternal Pasar:</b> Harga pasar pembanding
                        bersumber dari benchmark eksternal UMKM, bukan catatan
                        kasir toko. Selalu timbang bersama HPP Average, volume
                        penjualan, dan arus kas Anda.
                      </span>
                    </div>
                  ) : null}

                  {message.role === "assistant" &&
                  ((message.toolsUsed && message.toolsUsed.length > 0) ||
                    message.periodLabel) ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[9px] font-bold",
                          message.mode === "gemini"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-brand-tint text-brand",
                        )}
                      >
                        {message.mode === "gemini"
                          ? "Gemini AI"
                          : "Lokal Deterministik"}
                      </span>
                      {(message.toolsUsed ?? []).map((tool) => (
                        <span
                          key={tool}
                          className="rounded-full bg-brand-tint px-2 py-0.5 font-mono text-[9px] text-[#6b5a50]"
                        >
                          {tool}()
                        </span>
                      ))}
                      {message.periodLabel ? (
                        <span className="text-[9px] text-muted">
                          · {message.periodLabel}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {thinking ? (
              <div className="flex gap-2.5">
                <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-xl bg-brand-tint text-brand">
                  <Sparkles size={14} />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3 text-[11px] text-muted">
                  <span>Mengaudit data toko...</span>
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(isOwner ? OWNER_SUGGESTIONS : CASHIER_SUGGESTIONS).map(
              (question) => (
                <button
                  key={question}
                  type="button"
                  disabled={thinking}
                  onClick={() => void sendQuestion(question)}
                  className="min-h-[44px] rounded-2xl border border-line bg-brand-tint/50 px-3 py-1.5 text-left text-[10px] font-semibold text-[#6b5a50] transition hover:bg-brand-soft hover:text-brand disabled:opacity-50"
                >
                  {question}
                </button>
              ),
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendQuestion(input);
            }}
            className="mt-3 flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Tanya laba, prediksi kas, kenaikan bahan, atau harga pasar..."
              aria-label="Pertanyaan untuk AI Konsultan"
              className="h-11 flex-1 rounded-full border border-line bg-brand-tint/50 px-4 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#8a7a6e] focus:border-brand focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/50"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-deep text-white transition hover:bg-[#7c2d12] disabled:opacity-40"
              aria-label="Kirim pertanyaan"
            >
              <Send size={16} />
            </button>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-brand" />
              <h2 className="text-[14px] font-bold text-ink">
                Konteks Data Real-Time
              </h2>
            </div>
            <div className="mt-3 space-y-2 text-[10.5px]">
              {(isOwner
                ? [
                    [
                      "Menu aktif",
                      `${menus.filter((m) => m.status !== "Nonaktif").length} menu`,
                    ],
                    ["Bahan baku", `${ingredients.length} SKU`],
                    [
                      "Transaksi non-void",
                      activeSalesCount.toLocaleString("id-ID"),
                    ],
                    [
                      "Omzet bersih (30d)",
                      rupiah(statements.incomeStatement.revenueNet),
                    ],
                    [
                      "Saldo Kas dan Bank",
                      rupiah(statements.balanceSheet.assets.cash + statements.balanceSheet.assets.bank),
                    ],
                    ["Verifikasi terbuka", `${openVerifCount} item`],
                  ]
                : [
                    [
                      "Menu aktif",
                      `${menus.filter((m) => m.status !== "Nonaktif").length} menu`,
                    ],
                    ["Bahan baku", `${ingredients.length} SKU`],
                    [
                      "Transaksi tercatat",
                      activeSalesCount.toLocaleString("id-ID"),
                    ],
                    ["Verifikasi stok", `${openVerifCount} item`],
                    ["Cakupan AI", "Operasional (Stok & Jam Ramai)"],
                  ]
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <span className="text-muted">{label}</span>
                  <span className="tabular text-right font-bold text-ink">
                    {value}
                  </span>
                </div>
              ))}
            </div>
            {activeSalesCount === 0 ? (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
                Belum ada transaksi kasir. AI akan menampilkan checklist data
                minimum bila diminta menganalisis penjualan.
              </p>
            ) : null}
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <WandSparkles size={15} className="text-brand" />
              <h2 className="text-[14px] font-bold text-ink">
                {isOwner ? "10 Tool Deterministik" : "Tool Operasional Kasir"}
              </h2>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {TOOL_DECLARATIONS.filter(
                (tool) => isOwner || CASHIER_ALLOWED_AI_TOOLS.has(tool.name),
              ).map((tool) => (
                <span
                  key={tool.name}
                  className="rounded-lg bg-brand-tint px-2 py-1 font-mono text-[9.5px] text-[#6b5a50]"
                >
                  {tool.name}
                </span>
              ))}
            </div>
          </section>

          <section className="rounded-[22px] border border-amber-200/70 bg-[#fff7ed] p-4">
            <p className="text-[11px] font-bold text-[#9a3412]">
              Guardrail Konsultan AI
            </p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-[#9a3412]">
              AI tidak menghitung angka sendiri. Semua angka internal berasal
              dari Moving Average, SAK EMKM, dan Predictor. Harga pasar
              eksternal selalu dilabeli terpisah. Jika offline atau API tidak
              aktif, mode lokal tetap menjawab penuh.
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[9.5px] font-semibold text-[#b45309]">
              <ArrowUp size={11} />
              Keputusan final tetap di tangan pemilik usaha
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
