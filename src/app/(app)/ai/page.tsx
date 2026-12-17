"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  ArrowUp,
  Clock,
  Database,
  Globe2,
  Loader2,
  Lock,
  LogIn,
  Package,
  RotateCcw,
  Scale,
  TrendingUp,
  Utensils,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import { RacikLogo } from "@/components/racik-logo";
import {
  localFallbackAnswer,
  resolvePeriodRange,
  type AiChatResponse,
  type ChatHistoryMessage,
} from "@/lib/ai/tools";
import { generateFinancialStatements } from "@/lib/engines";
import { CASHIER_FORBIDDEN_AI_RE } from "@/lib/security/rbac";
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

const OWNER_PROMPTS = [
  {
    title: "Menu Paling Untung",
    question: "Menu apa yang paling menguntungkan bulan ini?",
    icon: TrendingUp,
  },
  {
    title: "Cek Aman Kas",
    question: "Prediksi arus kas 14 hari ke depan dan batas aman Prive?",
    icon: Wallet,
  },
  {
    title: "Kalau Harga Bahan Naik",
    question: "Kalau harga susu naik 10%, margin saya jadi berapa?",
    icon: Scale,
  },
  {
    title: "Belanja Stok Besok",
    question: "Bahan apa yang harus dibeli besok dan nilai stok sekarang?",
    icon: Package,
  },
] as const;

const CASHIER_PROMPTS = [
  {
    title: "Bahan Mau Habis",
    question: "Bahan baku apa yang sedang kritis atau menipis hari ini?",
    icon: Package,
  },
  {
    title: "Jam Paling Ramai",
    question: "Jam berapa transaksi toko paling ramai dalam 7 hari terakhir?",
    icon: Clock,
  },
  {
    title: "Menu Terlaris",
    question: "Menu apa yang paling sering dipesan pelanggan minggu ini?",
    icon: Utensils,
  },
  {
    title: "Cek Stok Minus",
    question: "Apakah ada bahan yang berstatus stok minus dan perlu verifikasi?",
    icon: AlertCircle,
  },
] as const;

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
    demo,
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

  const [chatMessages, setChatMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [lastMode, setLastMode] = useState<"gemini" | "local-fallback">(
    "local-fallback",
  );
  const endRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chatMessages, thinking]);

  async function sendQuestion(text: string) {
    const question = text.trim();
    if (!question || thinking) return;

    const historyPayload: ChatHistoryMessage[] = chatMessages
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const userSeq = msgSeqRef.current++;
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${userSeq}`, role: "user", content: question },
    ]);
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
            | { error?: string }
            | null;
          serverDeniedMessage =
            errJson?.error ??
            "Permintaan belum dapat diproses saat ini. Silakan coba lagi sebentar.";
        }
      } catch {
        // Offline / network error falls back cleanly to deterministic in-browser engine.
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
      reply = localFallbackAnswer(question, snapshot, historyPayload, {
        cashierOperational: !isOwner,
      });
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

  const prompts = isOwner ? OWNER_PROMPTS : CASHIER_PROMPTS;
  const activeMenuCount = menus.filter((m) => m.status !== "Nonaktif").length;

  if (demo) {
    return (
      <div className="mx-auto my-8 max-w-[560px]">
        <section className="card p-6 text-center sm:p-8">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-tint text-brand-deep">
            <Lock size={22} aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[22px] font-extrabold tracking-[-0.03em] text-ink sm:text-[26px]">
            Konsultan AI khusus akun terdaftar
          </h1>
          <p className="mx-auto mt-2 max-w-[440px] text-[13px] leading-relaxed text-[#6b5a50]">
            Akun demo berjalan lokal di perangkat tanpa memanggil server AI. Masuk atau daftar akun gratis untuk tanya jawab langsung berdasarkan catatan tokomu.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-deep px-6 text-[13px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              <LogIn size={15} aria-hidden="true" />
              Masuk Sekarang
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-white px-6 text-[13px] font-bold text-ink transition hover:bg-brand-tint"
            >
              Daftar Gratis
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-168px)] w-full max-w-[840px] flex-col lg:min-h-[calc(100dvh-116px)]">
      {/* Sticky Minimal Workspace Header (anchored cleanly under sticky Topbar at any zoom) */}
      <header
        data-ai-header
        className="sticky top-[65px] z-20 -mx-1 flex items-center justify-between gap-2 border-b border-line bg-[#fdfaf8]/95 px-1 pb-2.5 pt-1 backdrop-blur-md lg:top-[69px]"
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-deep sm:h-9 sm:w-9">
            <RacikLogo tone="white" size={18} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[17px]">
              Konsultan Bisnis
            </h1>
            <p className="truncate text-[12px] font-medium text-muted">
              {settings.name}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!online ? (
            <span className="inline-flex h-9 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 text-[12px] font-semibold text-amber-800">
              <WifiOff size={13} />
              <span className="hidden sm:inline">Offline</span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setContextOpen((v) => !v)}
            aria-expanded={contextOpen}
            className={cn(
              "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition sm:px-3.5",
              contextOpen
                ? "border-brand bg-brand-tint text-brand-deep"
                : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint hover:text-ink",
            )}
          >
            <Database size={13} />
            <span className="hidden sm:inline">Konteks Toko</span>
            <span className="sm:hidden">Data</span>
          </button>

          {chatMessages.length > 0 ? (
            <button
              type="button"
              onClick={() => setChatMessages([])}
              aria-label="Mulai percakapan baru"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink sm:px-3.5"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">Baru</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Collapsible Store Context Drawer (hidden by default so chat stays calm) */}
      {contextOpen ? (
        <section className="mt-3 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-bold text-ink">
              Data Toko yang Dibaca Konsultan
            </p>
            <button
              type="button"
              onClick={() => setContextOpen(false)}
              aria-label="Tutup ringkasan konteks toko"
              className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-brand-tint hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(isOwner
              ? [
                ["Menu aktif", `${activeMenuCount} menu`],
                ["Bahan baku", `${ingredients.length} SKU`],
                ["Transaksi", activeSalesCount.toLocaleString("id-ID")],
                ["Omzet bersih (30h)", rupiah(statements.incomeStatement.revenueNet)],
                [
                  "Kas & Bank",
                  rupiah(
                    statements.balanceSheet.assets.cash +
                    statements.balanceSheet.assets.bank,
                  ),
                ],
                ["Verifikasi stok", `${openVerifCount} item`],
              ]
              : [
                ["Menu aktif", `${activeMenuCount} menu`],
                ["Bahan baku", `${ingredients.length} SKU`],
                ["Transaksi", activeSalesCount.toLocaleString("id-ID")],
                ["Verifikasi stok", `${openVerifCount} item`],
                ["Cakupan", "Stok & Jam Ramai"],
              ]
            ).map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-line/70 bg-[#fdfaf8] px-3 py-2"
              >
                <p className="text-[12px] font-medium text-muted">{label}</p>
                <p className="tabular mt-0.5 text-[12px] font-bold text-ink">
                  {value}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            Semua angka dihitung langsung dari catatan stok, kasir, dan keuangan
            toko Anda. Referensi harga pasar selalu ditandai terpisah.
          </p>
        </section>
      ) : null}

      {/* Main Conversation Stream or Focused Empty Welcome (natural document scroll, zoom-safe) */}
      <div className="flex flex-1 flex-col py-4 sm:py-5">
        {chatMessages.length === 0 ? (
          <div className="mx-auto my-auto flex w-full max-w-[660px] flex-col justify-center py-2 sm:py-4">
            <div className="text-center">
              <div className="mx-auto grid h-10 w-10 place-items-center rounded-2xl bg-brand-tint sm:h-12 sm:w-12">
                <RacikLogo tone="brand" size={22} />
              </div>
              <h2 className="mt-3 text-[19px] font-extrabold leading-snug tracking-[-0.03em] text-ink sm:mt-4 sm:text-[26px]">
                Mau bahas apa untuk {settings.name}?
              </h2>
              <p className="mx-auto mt-1.5 max-w-[420px] text-[12px] leading-relaxed text-muted sm:text-[12.5px]">
                {isOwner
                  ? "Tanya santai soal menu paling untung, stok bahan, atau kondisi kas toko."
                  : "Tanya stok bahan yang mulai menipis atau jam ramai toko."}
              </p>
            </div>

            {activeSalesCount === 0 ? (
              <p className="mx-auto mt-3 max-w-[500px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[12px] font-medium text-amber-900 sm:mt-4">
                Belum ada transaksi kasir. Konsultan tetap bisa bantu cek stok
                atau panduan awal.
              </p>
            ) : null}

            <div className="mt-4 grid gap-2 sm:mt-6 sm:grid-cols-2 sm:gap-2.5">
              {prompts.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.title}
                    type="button"
                    disabled={thinking}
                    onClick={() => void sendQuestion(item.question)}
                    className="group flex min-h-[60px] items-start gap-2.5 rounded-2xl border border-line bg-white p-3 text-left transition hover:border-brand/45 hover:bg-[#fffaf6] disabled:opacity-50 sm:min-h-[72px] sm:gap-3 sm:p-3.5"
                  >
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand-deep transition group-hover:bg-brand-soft">
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-bold text-ink">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-snug text-muted">
                        {item.question}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5">
            {chatMessages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[86%] rounded-2xl rounded-br-md bg-brand-deep px-3.5 py-2.5 text-[12.5px] leading-relaxed text-white sm:max-w-[74%] sm:px-4 sm:py-3 sm:text-[13px]">
                    <div className="whitespace-pre-line">{message.content}</div>
                  </div>
                </div>
              ) : (
                <article
                  key={message.id}
                  className="flex items-start gap-2.5 sm:gap-3"
                >
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-white sm:mt-1 sm:h-8 sm:w-8 sm:rounded-xl">
                    <RacikLogo tone="brand" size={16} />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl border border-line bg-white px-3.5 py-3 text-[12.5px] leading-[1.65] text-ink sm:px-4 sm:py-3.5 sm:text-[13px]">
                    <div className="whitespace-pre-line">{message.content}</div>

                    {message.externalReferencesUsed ? (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[12px] leading-snug text-[#9a3412]">
                        <Globe2 size={14} className="mt-0.5 shrink-0" />
                        <span>
                          <strong>Referensi Eksternal Pasar:</strong> Harga
                          pembanding berasal dari benchmark UMKM, bukan catatan
                          kasir toko. Timbang bersama HPP dan arus kas Anda.
                        </span>
                      </div>
                    ) : null}

                    {message.mode === "gemini" ? (
                      <p className="mt-2.5 text-[12px] font-medium text-muted">
                        Dijawab dengan Gemini AI
                      </p>
                    ) : null}
                  </div>
                </article>
              ),
            )}

            {thinking ? (
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-line bg-white">
                  <RacikLogo tone="brand" size={18} />
                </span>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-2.5 text-[12px] font-medium text-muted">
                  <Loader2 size={14} className="animate-spin text-brand" />
                  Memeriksa catatan toko…
                </div>
              </div>
            ) : null}
            <div ref={endRef} className="h-1 scroll-mb-[164px] lg:scroll-mb-[112px]" />
          </div>
        )}
      </div>

      {/* Sticky Focused Bottom Composer (docks above MobileNav on <lg and at viewport bottom on lg+) */}
      <div
        data-ai-composer
        className="sticky bottom-[calc(57px+env(safe-area-inset-bottom))] z-20 -mx-1 border-t border-line/70 bg-[#fdfaf8]/95 px-1 pb-2 pt-2.5 backdrop-blur-md lg:bottom-0 lg:pb-2.5 lg:pt-3"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void sendQuestion(input);
          }}
          className="flex items-center gap-2 rounded-2xl border border-line bg-white p-1.5 shadow-[0_6px_24px_-16px_rgba(28,20,16,0.22)] transition focus-within:border-brand focus-within:ring-4 focus-within:ring-[#fbe0cc]/50"
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={
              isOwner
                ? "Tulis pertanyaan seputar menu, stok, laba rugi, atau kas..."
                : "Tanyakan stok kritis, verifikasi stok minus, atau jam ramai..."
            }
            aria-label="Pertanyaan untuk AI Konsultan"
            className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[13px] font-medium text-ink outline-none placeholder:text-[#8a7a6e]"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Kirim pertanyaan"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-deep text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp size={17} />
          </button>
        </form>
        <p className="mt-1.5 text-center text-[12px] text-muted">
          Berdasarkan catatan toko Anda. Keputusan akhir tetap di tangan Anda.
        </p>
      </div>
    </div>
  );
}
