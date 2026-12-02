"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileText,
  Wallet,
} from "lucide-react";
import { cashflowData } from "@/lib/data";
import { financeSummary, menuEconomics } from "@/lib/calc";
import { useData } from "@/lib/store";
import { cn, compactRupiah, rupiah } from "@/lib/utils";

function csvCell(value: string | number) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export default function KeuanganPage() {
  const { menus, expenses, settings, demo } = useData();
  const finance = financeSummary(menus, expenses);
  const economics = menuEconomics(menus, settings.minMargin);
  const lowMargin = economics.filter(
    (entry) => entry.menu.status !== "Nonaktif" && entry.margin < settings.minMargin,
  );

  const profitRows = [
    {
      label: "Pendapatan penjualan",
      value: finance.revenue,
      note: `${finance.units.toLocaleString("id-ID")} porsi · rata-rata ${rupiah(
        Math.round(finance.avgPrice),
      )}`,
      strong: false,
    },
    {
      label: "HPP bahan",
      value: finance.hpp,
      note: `Food cost ${finance.foodCostPct.toFixed(1).replace(".", ",")}%`,
      strong: false,
    },
    {
      label: "Laba kotor",
      value: finance.gross,
      note: `Margin kotor ${
        finance.revenue > 0
          ? ((finance.gross / finance.revenue) * 100).toFixed(1).replace(".", ",")
          : "0,0"
      }%`,
      strong: true,
    },
    {
      label: "Biaya operasional",
      value: finance.opex,
      note: "Gaji, sewa, listrik, lain",
      strong: false,
    },
    {
      label: "Laba bersih",
      value: finance.net,
      note: `Margin bersih ${finance.marginPct.toFixed(1).replace(".", ",")}%`,
      strong: true,
    },
  ];

  const liveCashflow = {
    masuk: Math.round(finance.revenue / 1_000_000),
    keluar: Math.round((finance.hpp + finance.opex) / 1_000_000),
  };
  const cashflow = demo
    ? cashflowData.map((entry, index) =>
        index === cashflowData.length - 1
          ? { ...entry, ...liveCashflow }
          : entry,
      )
    : [{ month: "Bulan ini", ...liveCashflow }];

  const breakdown = [
    { name: "HPP bahan", value: finance.hpp, color: "#ea580c" },
    ...expenses.map((expense, index) => ({
      name: expense.category,
      value: expense.amount,
      color: ["#f97316", "#fb923c", "#fdba74", "#fed7aa"][index % 4],
    })),
  ].filter((entry) => entry.value > 0);
  const expenseTotal = breakdown.reduce((total, item) => total + item.value, 0);

  function exportCsv() {
    const rows = [
      ["Laporan keuangan", settings.name],
      ["Periode", demo ? "November 2026" : "Periode berjalan"],
      ["Komponen", "Nilai (Rp)"],
      ["Pendapatan penjualan", finance.revenue],
      ["HPP bahan", finance.hpp],
      ["Laba kotor", finance.gross],
      ["Biaya operasional", finance.opex],
      ["Laba bersih", finance.net],
      ["Margin bersih (%)", finance.marginPct.toFixed(2)],
      ["Food cost (%)", finance.foodCostPct.toFixed(2)],
      ["BEP (porsi/bulan)", finance.bepUnits ?? 0],
      ["BEP (porsi/hari)", finance.bepPerDay ?? 0],
      ["Porsi terjual", finance.units],
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
    const blob = new Blob([`\ufeff${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `laporan-keuangan-${settings.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${demo ? "nov-2026" : "berjalan"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            {demo ? "November 2026" : "Periode berjalan"} · {settings.name}
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Keuangan
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Laba rugi sederhana, arus kas, dan titik impas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="flex h-11 items-center gap-2 rounded-full border border-line bg-white/80 px-4 text-[11px] font-bold text-[#6b5a50] transition hover:bg-white"
          >
            <Download size={15} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
          >
            <FileText size={15} />
            Export PDF
          </button>
        </div>
      </div>

      <div className="mt-6 hidden print:block">
        <h1 className="text-[20px] font-extrabold text-ink">
          Laporan Keuangan · {settings.name}
        </h1>
        <p className="mt-1 text-[11px] text-muted">
          Periode {demo ? "November 2026" : "berjalan"} · dicetak{" "}
          {new Date().toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Pendapatan",
            value: compactRupiah(finance.revenue),
            note: demo
              ? "+8,4% vs Oktober"
              : finance.revenue > 0
                ? "dari transaksi tercatat"
                : "Belum ada transaksi",
            icon: Wallet,
            tint: "bg-brand-tint text-brand",
            up: true,
          },
          {
            label: "Laba kotor",
            value: compactRupiah(finance.gross),
            note: `${finance.revenue > 0 ? ((finance.gross / finance.revenue) * 100).toFixed(1).replace(".", ",") : "0,0"}% margin`,
            icon: ArrowUpRight,
            tint: "bg-emerald-50 text-emerald-600",
            up: true,
          },
          {
            label: "Laba bersih",
            value: compactRupiah(finance.net),
            note: `${finance.marginPct.toFixed(1).replace(".", ",")}% margin`,
            icon: ArrowUpRight,
            tint: "bg-sky-50 text-sky-600",
            up: finance.net >= 0,
          },
          {
            label: "Biaya operasional",
            value: compactRupiah(finance.opex),
            note: `${expenses.length} kategori`,
            icon: ArrowDownRight,
            tint: "bg-amber-50 text-amber-600",
            up: false,
          },
        ].map((item) => (
          <div key={item.label} className="card p-4">
            <div
              className={cn(
                "grid h-9 w-9 place-items-center rounded-xl",
                item.tint,
              )}
            >
              <item.icon size={16} />
            </div>
            <p className="mt-3 text-[9.5px] font-semibold text-muted">
              {item.label}
            </p>
            <p className="mt-1 text-[15px] font-extrabold text-ink">
              {item.value}
            </p>
            <p
              className={cn(
                "mt-1 text-[9px] font-medium",
                item.up ? "text-brand" : "text-amber-600",
              )}
            >
              {item.note}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">
              Laba rugi bulan ini
            </h2>
            <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[9px] font-bold text-brand">
              Akrual sederhana
            </span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-left">
              <tbody>
                {profitRows.map((row) => (
                  <tr
                    key={row.label}
                    className={row.strong ? "bg-brand-tint/40" : ""}
                  >
                    <td className="border-b border-line/80 py-3 text-[11px]">
                      <p
                        className={
                          row.strong
                            ? "font-extrabold text-ink"
                            : "font-semibold text-[#6b5a50]"
                        }
                      >
                        {row.label}
                      </p>
                      <p className="mt-0.5 text-[9px] text-muted">{row.note}</p>
                    </td>
                    <td className="tabular border-b border-line/80 py-3 text-right text-[11.5px] font-bold text-ink">
                      {rupiah(row.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-tint px-3 py-2.5">
            <div>
              <p className="text-[9px] font-semibold text-muted">
                BEP bulan ini
              </p>
              <p className="text-[12px] font-extrabold text-ink">
                {finance.revenue === 0
                  ? "Belum ada data"
                  : finance.bepUnits === null
                    ? "Tidak tercapai"
                    : `${finance.bepUnits.toLocaleString("id-ID")} porsi · ${finance.bepPerDay}/hari`}
              </p>
            </div>
            <p className="text-[9px] font-medium text-brand">
              Biaya tetap {compactRupiah(finance.opex)}
            </p>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-muted">
            BEP = biaya tetap ÷ margin kontribusi per porsi (
            {rupiah(Math.round(finance.contributionPerUnit))}).
          </p>
        </section>

        <section className="card min-w-0 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">Arus kas</h2>
            <div className="flex items-center gap-3 text-[9px] font-semibold text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand" />
                Masuk
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#f0d6c2]" />
                Keluar
              </span>
            </div>
          </div>
          <div className="mt-2 h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cashflow}
                margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#f4e9e0"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  dy={6}
                  tick={{ fill: "#a3938a", fontSize: 9.5 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={38}
                  tick={{ fill: "#a3938a", fontSize: 9.5 }}
                  tickFormatter={(value: number) => `${value} jt`}
                />
                <Tooltip
                  cursor={{ fill: "#fff8f2" }}
                  formatter={(value) => [`${value} jt`, ""]}
                />
                <Bar
                  dataKey="masuk"
                  fill="#ea580c"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="keluar"
                  fill="#f0d6c2"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-muted">
            Arus kas bulan ini: masuk {compactRupiah(finance.revenue)}, keluar{" "}
            {compactRupiah(finance.hpp + finance.opex)}.
          </p>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
        <section className="card min-w-0 p-5">
          <h2 className="text-[15px] font-bold text-ink">Komposisi biaya</h2>
          {breakdown.length === 0 ? (
            <div className="mt-4 grid h-[190px] place-items-center rounded-2xl border border-dashed border-line px-4 text-center">
              <p className="text-[10.5px] leading-relaxed text-muted">
                Belum ada biaya tercatat. HPP muncul setelah resep terisi, dan
                biaya operasional diisi di pengaturan.
              </p>
            </div>
          ) : null}
          <div className={cn("mt-1 h-[190px]", breakdown.length === 0 && "hidden")}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={breakdown}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={46}
                  outerRadius={70}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {breakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [rupiah(Number(value)), "Biaya"]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5">
            {breakdown.map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-2 text-[10px]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="flex-1 text-muted">{item.name}</span>
                <span className="font-bold text-ink">
                  {Math.round((item.value / expenseTotal) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="card min-w-0 p-5">
          <h2 className="text-[15px] font-bold text-ink">Catatan keuangan</h2>
          <div className="mt-3 space-y-2.5">
            <div className="rounded-2xl bg-brand-tint/60 p-3.5">
              <p className="text-[10px] font-bold text-brand">
                Margin kontribusi
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-ink">
                {rupiah(Math.round(finance.contributionPerUnit))} / porsi
              </p>
              <p className="mt-1 text-[9.5px] leading-relaxed text-muted">
                Harga rata-rata {rupiah(Math.round(finance.avgPrice))} dikurangi
                HPP rata-rata {rupiah(Math.round(finance.avgHpp))}. Setiap porsi
                menyumbang margin untuk menutup biaya tetap.
              </p>
            </div>
            <div className="rounded-2xl border border-line p-3.5">
              <p className="text-[10px] font-bold text-ink">Titik impas</p>
              <p className="mt-1 text-[9.5px] leading-relaxed text-muted">
                Dengan biaya tetap {compactRupiah(finance.opex)}/bulan, usaha
                perlu menjual{" "}
                <b className="text-ink">
                  {finance.bepUnits?.toLocaleString("id-ID") ?? "—"} porsi
                </b>{" "}
                atau sekitar{" "}
                <b className="text-ink">{finance.bepPerDay ?? "—"} porsi/hari</b>{" "}
                untuk impas.
              </p>
            </div>
            <div
              className={cn(
                "rounded-2xl p-3.5",
                finance.foodCostPct > 40
                  ? "bg-[#fff7ed] text-[#9a3412]"
                  : "bg-emerald-50 text-emerald-700",
              )}
            >
              <p className="text-[10px] font-bold">
                {finance.revenue === 0
                  ? "Belum ada penjualan"
                  : finance.foodCostPct > 40
                    ? "Perhatian"
                    : "Food cost sehat"}
              </p>
              <p className="mt-1 text-[9.5px] leading-relaxed">
                {finance.revenue === 0 ? (
                  "Catat transaksi pertama agar food cost bisa dihitung."
                ) : (
                  <>
                    Food cost{" "}
                    {finance.foodCostPct.toFixed(1).replace(".", ",")}%{" "}
                    {finance.foodCostPct > 40
                      ? "di atas target 30–40%. Evaluasi harga bahan atau porsi."
                      : "dalam target 30–40%."}
                  </>
                )}{" "}
                {lowMargin.length > 0
                  ? `${lowMargin.length} menu memiliki margin di bawah ${settings.minMargin}%.`
                  : "Tidak ada menu di bawah ambang margin."}
              </p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
