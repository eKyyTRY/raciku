"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Bot,
  Database,
  Send,
  ShieldCheck,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { hourlySales, weeklySummary } from "@/lib/data";
import {
  calculateHpp,
  financeSummary,
  menuEconomics,
  priceForMargin,
  stockDays,
  stockStatus,
  suggestedPurchaseQty,
} from "@/lib/calc";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const suggestions = [
  "Menu apa yang paling menguntungkan bulan ini?",
  "Kapan jam paling ramai?",
  "Kenapa laba saya turun minggu ini?",
  "Berapa harga jual yang pas untuk menu baru?",
  "Bahan apa yang harus dibeli besok?",
  "Kalau harga susu naik 10%, margin saya jadi berapa?",
];

const domainWords = [
  "menu",
  "margin",
  "hpp",
  "harga",
  "jual",
  "stok",
  "bahan",
  "laba",
  "untung",
  "omzet",
  "pendapatan",
  "penjualan",
  "ramai",
  "jam",
  "beli",
  "kasir",
  "resep",
  "keuangan",
  "bep",
  "food cost",
  "susu",
  "kopi",
  "diskon",
  "promo",
  "porsi",
  "transaksi",
  "biaya",
  "profit",
  "rugi",
];

const offDomainWords = [
  "politik",
  "presiden",
  "pemilu",
  "partai",
  "agama",
  "cuaca",
  "saham",
  "crypto",
  "bitcoin",
  "coding",
  "javascript",
  "python",
  "sepak bola",
  "berita",
  "presiden",
];

function formatPct(value: number, digits = 1) {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}

export default function AiPage() {
  const { menus, stock, recipes, settings, expenses, sales, demo } = useData();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "m-0",
      role: "assistant",
      content: `Halo ${settings.owner.split(" ")[0]}. Saya sudah membaca data ${settings.name}${
        demo ? " periode November 2026" : ""
      }. Tanya apa saja soal menu, stok, harga, atau laba — saya jawab dengan angka dari rule engine, bukan tebakan.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  const finance = financeSummary(menus, expenses);
  const economics = menuEconomics(menus, settings.minMargin).filter(
    (entry) => entry.menu.status !== "Nonaktif",
  );
  const transactions =
    finance.units > 0 ? Math.round(finance.units / 1.8) : 0;
  const validSales = sales.filter((sale) => !sale.voidedAt);

  function weekStats(offsetDays: number) {
    const anchor = validSales
      .map((sale) => sale.occurredAt.slice(0, 10))
      .sort()
      .at(-1);
    if (!anchor) return null;
    const end = new Date(`${anchor}T12:00:00`);
    end.setDate(end.getDate() - offsetDays);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    const rows = validSales.filter((sale) => {
      const key = sale.occurredAt.slice(0, 10);
      return key >= from && key <= to;
    });
    const revenue = rows.reduce((sum, sale) => sum + sale.total, 0);
    const hpp = rows.reduce(
      (sum, sale) =>
        sum +
        sale.items.reduce(
          (total, item) => total + (item.unitHpp ?? 0) * item.qty,
          0,
        ),
      0,
    );
    return { revenue, hpp, net: revenue - hpp, count: rows.length };
  }

  function source(label: string) {
    return `\n\nPeriode: ${demo ? "November 2026" : "data tersimpan di perangkat"}\nSumber: ${label}`;
  }

  function insufficient(checklist: string[]) {
    return `Data belum cukup untuk menjawab ini dengan angka yang bisa diaudit.\n\nChecklist data minimum:\n${checklist
      .map((item) => `• ${item}`)
      .join("\n")}\n\nLengkapi data di menu yang disebut, lalu tanya lagi.`;
  }

  function answer(question: string): string {
    const lower = question.toLowerCase();
    const isGreeting = /^(halo|hai|hi|selamat|pagi|siang|malam)\b/.test(lower);

    if (offDomainWords.some((word) => lower.includes(word))) {
      return "Maaf, saya hanya bisa menjawab pertanyaan seputar data usaha ini: menu, HPP, harga, stok, penjualan, dan laba. Saya tidak menjawab topik di luar domain usaha.";
    }

    if (
      !isGreeting &&
      !domainWords.some((word) => lower.includes(word))
    ) {
      return "Pertanyaan itu di luar data usaha yang saya pegang. Saya bisa bantu soal margin menu, jam ramai, stok, simulasi harga, dan laba. Contoh: “Menu apa yang paling menguntungkan bulan ini?”";
    }

    if (menus.length === 0) {
      return insufficient([
        "Tambahkan minimal 1 menu",
        "Isi resep dan harga bahan",
        "Catat minimal 1 transaksi penjualan",
      ]);
    }

    const topProfit = [...economics].sort((a, b) => b.totalProfit - a.totalProfit)[0];
    const lowStock = stock
      .filter((item) => stockStatus(item) !== "Aman")
      .sort((a, b) => (stockDays(a) ?? 999) - (stockDays(b) ?? 999));

    if (lower.includes("menguntungkan") || lower.includes("paling untung")) {
      if (!topProfit) {
        return insufficient(["Catat penjualan menu minimal 1 periode"]);
      }
      if (finance.units === 0) {
        return `Belum ada penjualan tercatat, jadi saya belum bisa menyebut menu paling menguntungkan berdasarkan volume.

Dari resep yang sudah ada, margin tertinggi dipegang ${topProfit.menu.name}: HPP ${rupiah(
          topProfit.menu.hpp,
        )}, harga ${rupiah(topProfit.menu.price)}, margin ${formatPct(
          topProfit.margin,
        )} (laba ${rupiah(topProfit.profitPerUnit)}/porsi).

Catat penjualan pertama di kasir agar kontribusi laba bisa dihitung.${source(
          "resep & harga menu · get_menu_margins()",
        )}`;
      }
      const runnerUp = [...economics]
        .filter((entry) => entry.menu.id !== topProfit.menu.id)
        .sort((a, b) => b.totalProfit - a.totalProfit)[0];
      return `${topProfit.menu.name} adalah menu paling menguntungkan bulan ini.\n\n• Margin ${formatPct(topProfit.margin)} · laba ${rupiah(topProfit.profitPerUnit)}/porsi.\n• Terjual ${topProfit.menu.sold} porsi · kontribusi laba ${rupiah(topProfit.totalProfit)} (${formatPct(topProfit.contributionPct, 0)} dari laba kotor).\n${
        runnerUp
          ? `• Disusul ${runnerUp.menu.name} dengan kontribusi ${rupiah(runnerUp.totalProfit)} (margin ${formatPct(runnerUp.margin)}).`
          : ""
      }${source(`data menu & penjualan ${demo ? "November 2026" : "tersimpan"} · get_menu_margins()`)}`;
    }

    if (lower.includes("ramai") || lower.includes("jam")) {
      const hourly = demo
        ? hourlySales
        : Array.from({ length: 14 }, (_, index) => 8 + index).map((hour) => ({
            hour: String(hour).padStart(2, "0"),
            value: validSales
              .filter(
                (sale) => Number(sale.occurredAt.slice(11, 13)) === hour,
              )
              .reduce(
                (sum, sale) =>
                  sum +
                  sale.items.reduce((total, item) => total + item.qty, 0),
                0,
              ),
          }));
      const sortedHours = [...hourly].sort((a, b) => b.value - a.value);
      if (sortedHours[0].value === 0) {
        return insufficient([
          "Catat minimal 1 transaksi di kasir",
          "Beberapa transaksi di jam berbeda agar pola terlihat",
        ]);
      }
      const peak = sortedHours[0];
      const second = sortedHours[1];
      return `Jam paling ramai adalah ${peak.hour}.00–${Number(peak.hour) + 1}.00 (${peak.value} porsi), disusul ${second.hour}.00–${Number(second.hour) + 1}.00 (${second.value} porsi).\n\nSaran operasional: siapkan bahan dan kemasan 30 menit sebelum puncak, lalu atur shift mengikuti jam ini.${source(
        "data transaksi per jam · get_sales(group_by=hour)",
      )}`;
    }

    if (
      lower.includes("laba") &&
      (lower.includes("turun") || lower.includes("minggu"))
    ) {
      const thisWeek = demo ? weeklySummary.thisWeek : weekStats(0);
      const lastWeek = demo ? weeklySummary.lastWeek : weekStats(7);
      if (!thisWeek || !lastWeek || lastWeek.revenue === 0) {
        return insufficient([
          "Catat transaksi minimal dua minggu",
          "Pastikan setiap menu punya resep dan HPP",
        ]);
      }
      const delta = thisWeek.net - lastWeek.net;
      const deltaPct = lastWeek.net !== 0 ? (delta / lastWeek.net) * 100 : 0;
      const foodThis =
        thisWeek.revenue > 0 ? (thisWeek.hpp / thisWeek.revenue) * 100 : 0;
      const foodLast =
        lastWeek.revenue > 0 ? (lastWeek.hpp / lastWeek.revenue) * 100 : 0;
      return `Laba kotor minggu ini ${rupiah(thisWeek.net)}${
        delta < 0 ? " turun " : " naik "
      }${rupiah(Math.abs(delta))} (${formatPct(
        Math.abs(deltaPct),
      )}) dibanding minggu sebelumnya ${rupiah(
        lastWeek.net,
      )}.\n\nHPP ${rupiah(lastWeek.hpp)} → ${rupiah(
        thisWeek.hpp,
      )}; food cost ${formatPct(foodLast)} → ${formatPct(
        foodThis,
      )}.\n\nSaran: periksa kenaikan harga bahan terakhir dan menu bermargin tipis. Simulasikan harga di Smart Pricing sebelum mengubah menu.${source(
        "transaksi mingguan · get_cashflow()",
      )}`;
    }

    if (lower.includes("susu") && (lower.includes("naik") || lower.includes("10"))) {
      const target = menus.find((menu) =>
        recipes[menu.id]?.lines.some((line) =>
          line.name.toLowerCase().includes("susu"),
        ),
      );
      const recipe = target ? recipes[target.id] : undefined;
      const milkLine = recipe?.lines.find((line) =>
        line.name.toLowerCase().includes("susu"),
      );
      if (!target || !recipe || !milkLine) {
        return insufficient([
          "Tambahkan bahan susu ke resep menu",
          "Isi harga beli dan konversi satuan susu",
          "Simpan resep agar HPP bisa dihitung",
        ]);
      }
      const newLines = recipe.lines.map((line) =>
        line.ingredientId === milkLine.ingredientId
          ? {
              ...line,
              unitCost: line.unitCost * 1.1,
              cost: line.qty * line.unitCost * 1.1,
            }
          : line,
      );
      const simulated = calculateHpp(newLines, recipe.yieldPct, recipe.wastePct);
      const newMargin = ((target.price - simulated.hpp) / target.price) * 100;
      const oldMargin = ((target.price - target.hpp) / target.price) * 100;
      const monthlyImpact = (target.hpp - simulated.hpp) * target.sold;
      const newPrice = priceForMargin(
        simulated.hpp,
        settings.targetMargin,
        settings.priceRounding,
      );
      return `Jika harga susu naik 10%:\n\n• HPP ${target.name} naik dari ${rupiah(
        target.hpp,
      )} ke ${rupiah(simulated.hpp)} (+${rupiah(simulated.hpp - target.hpp)}).\n• Margin turun dari ${formatPct(
        oldMargin,
      )} ke ${formatPct(newMargin)}.\n• Laba bulanan turun sekitar ${rupiah(
        Math.abs(monthlyImpact),
      )} pada volume ${target.sold} porsi.\n\nOpsi: naikkan harga ke ${rupiah(
        newPrice,
      )} (target margin ${settings.targetMargin}%), atau kurangi takaran susu 10 ml. Simulasikan dulu di Smart Pricing sebelum menerapkan.${source(
        `resep & harga bahan ${demo ? "November 2026" : "tersimpan"} · simulate_price()`,
      )}`;
    }

    if (lower.includes("beli") || lower.includes("stok") || lower.includes("bahan")) {
      if (lowStock.length === 0) {
        return `Tidak ada pembelian mendesak untuk besok. Semua ${stock.length} bahan masih di atas batas aman.\n\nTetap cek lead time supplier dan hari ramai akhir pekan.${source(
          "stok & pemakaian 7 hari terakhir · get_stock_status()",
        )}`;
      }
      const lines = lowStock
        .slice(0, 4)
        .map((item) => {
          const days = stockDays(item);
          const qty = suggestedPurchaseQty(item);
          return `• ${item.name}: sisa ${item.stock.toLocaleString(
            "id-ID",
          )} ${item.usageUnit} (${days === null ? "tanpa pemakaian" : `${days} hari`}) → beli ${qty} ${
            item.purchaseUnit
          } (±${rupiah(qty * item.price)}).`;
        })
        .join("\n");
      const total = lowStock
        .slice(0, 4)
        .reduce((sum, item) => sum + suggestedPurchaseQty(item) * item.price, 0);
      return `Bahan yang perlu dibeli besok:\n\n${lines}\n\nEstimasi total ${rupiah(
        total,
      )}. Prioritaskan bahan dengan lead time panjang dan pemakaian tinggi.${source(
        "stok, ROP, dan pemakaian harian · get_stock_status()",
      )}`;
    }

    if (lower.includes("harga") || lower.includes("menu baru")) {
      const example = topProfit ?? economics[0];
      if (!example) {
        return insufficient([
          "Buat menu dengan resep lengkap",
          "Isi harga bahan per satuan pakai",
          "Tentukan target margin",
        ]);
      }
      const hpp = example.hpp;
      const standard = priceForMargin(
        hpp,
        settings.targetMargin,
        settings.priceRounding,
      );
      const economical = priceForMargin(hpp, 45, settings.priceRounding);
      const premium = priceForMargin(hpp, 70, settings.priceRounding);
      return `Harga jual dihitung dengan rumus: HPP ÷ (1 − target margin). Jangan memakai markup HPP × 1,6 karena itu bukan margin 60%.\n\nContoh memakai HPP ${rupiah(
        hpp,
      )} (${example.menu.name}):\n• Ekonomis 45% → ${rupiah(
        economical,
      )} (laba ${rupiah(economical - hpp)}/porsi).\n• Standar ${settings.targetMargin}% → ${rupiah(
        standard,
      )} (laba ${rupiah(standard - hpp)}/porsi).\n• Premium 70% → ${rupiah(
        premium,
      )} (laba ${rupiah(premium - hpp)}/porsi).\n\nAngka ini estimasi; harga final perlu mempertimbangkan harga pasar setempat dan daya beli pelanggan.${source(
        "rule engine HPP & benchmark kategori · simulate_price()",
      )}`;
    }

    if (lower.includes("laba") || lower.includes("omzet") || lower.includes("pendapatan")) {
      return `Ringkasan keuangan ${demo ? "November 2026" : "saat ini"}:\n\n• Omzet ${rupiah(
        finance.revenue,
      )} dari ${finance.units.toLocaleString("id-ID")} porsi.\n• HPP ${rupiah(
        finance.hpp,
      )} · food cost ${formatPct(finance.foodCostPct)}.\n• Laba kotor ${rupiah(
        finance.gross,
      )} · biaya operasional ${rupiah(finance.opex)}.\n• Laba bersih ${rupiah(
        finance.net,
      )} (margin ${formatPct(finance.marginPct)}).\n\nBEP ${finance.bepUnits?.toLocaleString(
        "id-ID",
      ) ?? "—"} porsi/bulan.${source(
        "laba rugi & arus kas · get_cashflow()",
      )}`;
    }

    return "Saya bisa bantu soal margin menu, jam ramai, stok bahan, simulasi harga, dan laba. Coba tanyakan salah satu, misalnya: “Menu apa yang paling menguntungkan bulan ini?”";
  }

  function sendQuestion(text: string) {
    const question = text.trim();
    if (!question || thinking) return;

    setMessages((current) => [
      ...current,
      { id: `u-${Date.now()}`, role: "user", content: question },
    ]);
    setInput("");
    setThinking(true);

    window.setTimeout(() => {
      setMessages((current) => [
        ...current,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: answer(question),
        },
      ]);
      setThinking(false);
    }, 500);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            {demo ? "Data November 2026" : "Data tersimpan"} ·{" "}
            {menus.length} menu · {stock.length} bahan
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            AI Assistant
            <span className="rounded-full bg-brand-soft px-2 py-1 text-[9px] font-bold text-brand">
              Beta
            </span>
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Tanya data usaha dengan bahasa sehari-hari.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-[10px] font-semibold text-[#6b5a50]">
          <ShieldCheck size={13} className="text-brand" />
          Angka dari rule engine
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.45fr_0.65fr]">
        <section className="card flex min-h-[620px] flex-col p-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-deep text-white">
                <Bot size={17} />
              </span>
              <div>
                <p className="text-[11.5px] font-bold text-ink">
                  Racik Copilot
                </p>
                <p className="text-[9px] text-muted">
                  Online · membaca data usaha
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: "m-0",
                    role: "assistant",
                    content: `Halo ${settings.owner.split(" ")[0]}. Saya sudah membaca data ${settings.name}${
                      demo ? " periode November 2026" : ""
                    }. Tanya apa saja soal menu, stok, harga, atau laba.`,
                  },
                ])
              }
              className="text-[9.5px] font-bold text-[#a3938a] hover:text-brand"
            >
              Bersihkan
            </button>
          </div>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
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
                    "max-w-[82%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[11px] leading-relaxed",
                    message.role === "assistant"
                      ? "rounded-tl-md border border-line bg-white text-[#5c4a40]"
                      : "rounded-tr-md bg-brand-deep text-white",
                  )}
                >
                  {message.content}
                </div>
              </div>
            ))}

            {thinking ? (
              <div className="flex gap-2.5">
                <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-xl bg-brand-tint text-brand">
                  <Sparkles size={14} />
                </span>
                <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand" />
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {suggestions.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => sendQuestion(question)}
                className="rounded-full border border-line bg-brand-tint/50 px-2.5 py-1.5 text-[9.5px] font-semibold text-[#6b5a50] transition hover:bg-brand-soft hover:text-brand"
              >
                {question}
              </button>
            ))}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              sendQuestion(input);
            }}
            className="mt-3 flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Tanya soal menu, stok, atau laba..."
              aria-label="Pertanyaan untuk AI Assistant"
              className="h-11 flex-1 rounded-full border border-line bg-brand-tint/50 px-4 text-[11.5px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/50"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="grid h-11 w-11 place-items-center rounded-full bg-brand-deep text-white transition hover:bg-[#7c2d12] disabled:opacity-40"
              aria-label="Kirim"
            >
              <Send size={16} />
            </button>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-brand" />
              <h2 className="text-[13px] font-bold text-ink">Konteks data</h2>
            </div>
            <div className="mt-3 space-y-2 text-[10px]">
              {[
                ["Periode", demo ? "1–30 Nov 2026" : "Berjalan"],
                ["Menu", `${menus.filter((menu) => menu.status === "Aktif").length} aktif`],
                ["Bahan", `${stock.length} SKU`],
                ["Transaksi", transactions.toLocaleString("id-ID")],
                ["Porsi terjual", finance.units.toLocaleString("id-ID")],
                ["Omzet", rupiah(finance.revenue)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <span className="text-muted">{label}</span>
                  <span className="text-right font-bold text-ink">{value}</span>
                </div>
              ))}
            </div>
            {sales.length === 0 ? (
              <p className="mt-2 rounded-xl bg-amber-50 px-2.5 py-2 text-[9px] font-semibold text-amber-700">
                Belum ada transaksi. AI akan meminta data minimum.
              </p>
            ) : null}
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <WandSparkles size={15} className="text-brand" />
              <h2 className="text-[13px] font-bold text-ink">
                Tool yang dipakai
              </h2>
            </div>
            <div className="mt-3 space-y-1.5">
              {[
                "get_menu_margins",
                "get_sales",
                "get_stock_status",
                "get_cashflow",
                "simulate_price",
              ].map((tool) => (
                <div
                  key={tool}
                  className="rounded-lg bg-brand-tint px-2.5 py-1.5 font-mono text-[9px] text-[#6b5a50]"
                >
                  {tool}()
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[22px] bg-[#fff7ed] p-4">
            <p className="text-[10px] font-bold text-[#9a3412]">Guardrail</p>
            <p className="mt-1.5 text-[9.5px] leading-relaxed text-[#9a3412]">
              AI tidak menghitung angka sendiri. Semua nominal berasal dari rule
              engine dan data usaha. Jawaban selalu menyebut periode dan sumber.
              Pertanyaan di luar domain ditolak.
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[9px] font-semibold text-[#b45309]">
              <ArrowUp size={11} />
              Estimasi, bukan jaminan
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
