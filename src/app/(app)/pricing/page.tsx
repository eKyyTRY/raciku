"use client";

import { useMemo, useState } from "react";
import { Check, ExternalLink, SlidersHorizontal, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { executeTool, resolveSnapshotAnchorDate } from "@/lib/ai/tools";
import { foodCostPercent, marginPercent, priceForMargin } from "@/lib/calc";
import { calculateRecipeHpp, historicalMenuEconomics } from "@/lib/engines";
import { useData } from "@/lib/store";
import {
  addJakartaDays,
  cn,
  compactRupiah,
  jakartaDateKey,
  rupiah,
} from "@/lib/utils";

const scenarios = [
  { label: "Ekonomis", margin: 45, note: "Mengejar volume" },
  { label: "Standar", margin: 60, note: "Target seimbang" },
  { label: "Premium", margin: 70, note: "Margin tinggi" },
];

type TooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: number;
};

function LabaTooltip({ active, payload, label }: TooltipProps) {
  const value = payload?.[0]?.value;
  if (!active || value === undefined) return null;
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-[0_12px_30px_-16px_rgba(28,20,16,0.45)]">
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
        Margin {label}%
      </p>
      <p className="tabular mt-0.5 text-[12px] font-extrabold text-ink">
        {compactRupiah(value)} / bulan
      </p>
    </div>
  );
}

interface MarketMatch {
  label: string;
  kind: string;
  unit: string;
  minMarketPrice: number;
  maxMarketPrice: number;
  note: string;
}

export default function PricingPage() {
  const {
    snapshot,
    menus,
    ingredients,
    recipes,
    sales,
    settings,
    updateMenu,
  } = useData();
  const [selectedId, setSelectedId] = useState(menus[0]?.id ?? "");
  const [margin, setMargin] = useState(settings.targetMargin || 60);
  const [fallbackVolume, setFallbackVolume] = useState("300");
  const [applied, setApplied] = useState(false);

  const menu = menus.find((item) => item.id === selectedId) ?? menus[0];

  const anchorDate = useMemo(
    () => resolveSnapshotAnchorDate(snapshot),
    [snapshot],
  );
  const sales30d = useMemo(() => {
    const start = addJakartaDays(anchorDate, -29);
    return sales.filter((s) => {
      if (s.status === "voided" || s.voidedAt) return false;
      const d = jakartaDateKey(s.occurredAt);
      return d >= start && d <= anchorDate;
    });
  }, [sales, anchorDate]);

  const economicsByMenu = useMemo(() => {
    const rows = historicalMenuEconomics(sales30d, menus, settings.minMargin);
    return new Map(rows.map((r) => [r.menu.id, r]));
  }, [sales30d, menus, settings.minMargin]);

  const currentHpp = useMemo(() => {
    if (!menu) return 0;
    const calc = calculateRecipeHpp(recipes[menu.id], ingredients);
    return calc.valid ? calc.hppRounded : menu.hpp;
  }, [menu, recipes, ingredients]);

  const actualUnits30d = menu ? (economicsByMenu.get(menu.id)?.unitsSold ?? 0) : 0;
  const parsedFallback = Math.max(30, Number(fallbackVolume) || 300);
  const volume = actualUnits30d > 0 ? actualUnits30d : parsedFallback;
  const usingFallbackVolume = actualUnits30d === 0;

  const rounding = settings.priceRounding > 0 ? settings.priceRounding : 500;

  const chartData = useMemo(() => {
    if (!menu) return [];
    return [40, 45, 50, 55, 60, 65, 70, 75].map((value) => {
      const price = priceForMargin(currentHpp, value, rounding);
      return {
        margin: value,
        laba: Math.max(0, price - currentHpp) * volume,
      };
    });
  }, [menu, currentHpp, rounding, volume]);

  const marketBenchmark = useMemo(() => {
    if (!menu) return null;
    const res = executeTool(
      "lookup_market_price",
      { query: menu.name, city: settings.city },
      snapshot,
    );
    if (!res.ok || !res.data) return null;
    const results = (res.data.results as MarketMatch[] | undefined) ?? [];
    return {
      sourceLabel: String(
        res.data.sourceLabel ?? "Referensi Harga Pasar Eksternal",
      ),
      cityNote: String(res.data.cityNote ?? ""),
      primary: results[0] ?? null,
    };
  }, [menu, settings.city, snapshot]);

  if (!menu) {
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-line bg-white p-8 text-center text-[12px] text-muted">
        Belum ada menu untuk disimulasikan. Tambahkan menu terlebih dahulu di halaman Menu &amp; Resep.
      </div>
    );
  }

  const selectedPrice = priceForMargin(currentHpp, margin, rounding);
  const selectedProfit = selectedPrice - currentHpp;
  const selectedActualMargin = marginPercent(selectedPrice, currentHpp);
  const selectedMarkup =
    currentHpp > 0 ? ((selectedPrice - currentHpp) / currentHpp) * 100 : 0;

  const currentMenuMargin = marginPercent(menu.price, currentHpp);
  const currentMenuMarkup =
    currentHpp > 0 ? ((menu.price - currentHpp) / currentHpp) * 100 : 0;

  const premiumPrice = priceForMargin(currentHpp, 70, rounding);
  const premiumProfit = premiumPrice - currentHpp;
  const premiumDown15 = Math.round(premiumProfit * volume * 0.85);

  const ojolMdr = settings.defaultChannelMdr.Ojol ?? 20;
  const selectedOjolNetPrice = Math.round(selectedPrice * (1 - ojolMdr / 100));
  const selectedOjolProfit = selectedOjolNetPrice - currentHpp;

  function applyPrice() {
    updateMenu(menu.id, { price: selectedPrice });
    setApplied(true);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8a7a6e]">
            Harga berbasis Moving Weighted Average HPP
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Smart Pricing
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Simulasikan harga jual berdasarkan HPP aktual, volume penjualan 30 hari, margin vs markup, dan komisi channel.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-white/85 px-3.5 py-2 text-[10.5px] font-semibold text-[#6b5a50]">
          <SlidersHorizontal size={13} className="text-brand" />
          <span className="tabular font-bold text-ink">
            {volume.toLocaleString("id-ID")}
          </span>{" "}
          porsi/30 hari{" "}
          {usingFallbackVolume ? "(target simulasi)" : "(aktual kasir)"}
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#8a7a6e]">
                Menu yang disimulasikan
              </p>
              <select
                value={menu.id}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setApplied(false);
                }}
                aria-label="Pilih menu untuk simulasi harga"
                className="mt-1.5 h-10 rounded-xl border border-line bg-brand-tint/50 px-3 text-[12px] font-bold text-ink outline-none focus:border-[#f5c9a8]"
              >
                {menus.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] font-semibold text-muted">
                HPP Average / porsi
              </p>
              <p className="tabular text-[16px] font-extrabold text-ink">
                {rupiah(currentHpp)}
              </p>
            </div>
          </div>

          {usingFallbackVolume ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] text-amber-800">
              <span>
                Menu ini belum memiliki penjualan 30 hari. Gunakan target volume simulasi:
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  inputMode="numeric"
                  value={fallbackVolume}
                  onChange={(e) =>
                    setFallbackVolume(e.target.value.replace(/[^\d]/g, ""))
                  }
                  aria-label="Target volume bulanan"
                  className="tabular h-8 w-20 rounded-lg border border-amber-300 bg-white px-2 text-right text-[11px] font-bold text-ink outline-none"
                />
                <span className="font-semibold">porsi/bln</span>
              </div>
            </div>
          ) : null}

          <div className="mt-5 rounded-2xl bg-brand-tint/60 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#6b5a50]">
                  Target Margin Kotor
                </p>
                <p className="text-[9.5px] text-muted">
                  Margin = (Harga − HPP) ÷ Harga · setara markup{" "}
                  <b className="tabular text-ink">
                    {selectedMarkup.toFixed(0)}%
                  </b>{" "}
                  dari HPP
                </p>
              </div>
              <p className="tabular text-[20px] font-extrabold text-brand">
                {margin}%
              </p>
            </div>
            <input
              type="range"
              min="40"
              max="75"
              step="1"
              value={margin}
              onChange={(event) => {
                setMargin(Number(event.target.value));
                setApplied(false);
              }}
              aria-label="Target margin kotor"
              className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#f0d6c2] accent-[#ea580c]"
            />
            <div className="mt-1.5 flex justify-between text-[9.5px] font-semibold text-[#8a7a6e]">
              <span>40% (min)</span>
              <span>60%</span>
              <span>75%</span>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {scenarios.map((scenario) => {
              const price = priceForMargin(
                currentHpp,
                scenario.margin,
                rounding,
              );
              const profit = price - currentHpp;
              const active = margin === scenario.margin;
              return (
                <button
                  key={scenario.label}
                  type="button"
                  onClick={() => {
                    setMargin(scenario.margin);
                    setApplied(false);
                  }}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition",
                    active
                      ? "border-brand bg-brand-tint shadow-[0_12px_24px_-20px_rgba(234,88,12,0.5)]"
                      : "border-line bg-white hover:bg-brand-tint/50",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[10.5px] font-bold text-ink">
                      {scenario.label}
                    </p>
                    <span
                      className={cn(
                        "tabular rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                        active
                          ? "bg-brand text-white"
                          : "bg-brand-tint text-[#6b5a50]",
                      )}
                    >
                      {scenario.margin}%
                    </span>
                  </div>
                  <p className="tabular mt-2 text-[15px] font-extrabold text-ink">
                    {rupiah(price)}
                  </p>
                  <p className="tabular mt-0.5 text-[9.5px] text-muted">
                    Laba {rupiah(profit)}/porsi
                  </p>
                  <p className="tabular mt-1.5 text-[9.5px] font-semibold text-brand">
                    {rupiah(profit * volume)}/bln
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid gap-2.5 rounded-2xl border border-line bg-brand-tint/25 p-3.5 sm:grid-cols-2">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8a7a6e]">
                Margin vs Markup (Simulasi)
              </p>
              <p className="tabular mt-1 text-[11.5px] font-bold text-ink">
                Margin {selectedActualMargin.toFixed(1).replace(".", ",")}% · Markup{" "}
                {selectedMarkup.toFixed(1).replace(".", ",")}%
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                Saat ini: {rupiah(menu.price)} (margin{" "}
                {currentMenuMargin.toFixed(1).replace(".", ",")}% · markup{" "}
                {currentMenuMarkup.toFixed(0)}%)
              </p>
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8a7a6e]">
                Simulasi Jika Lewat Ojol (MDR {ojolMdr}%)
              </p>
              <p className="tabular mt-1 text-[11.5px] font-bold text-ink">
                Netto {rupiah(selectedOjolNetPrice)} · laba{" "}
                <span
                  className={
                    selectedOjolProfit <= 0 ? "text-rose-600" : "text-emerald-700"
                  }
                >
                  {rupiah(selectedOjolProfit)}/porsi
                </span>
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                Sesuaikan harga khusus Ojol jika laba bersih terlalu tipis.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
            <div>
              <p className="text-[9.5px] text-muted">
                Harga dipilih (dibulatkan {rupiah(rounding)})
              </p>
              <p className="tabular text-[19px] font-extrabold text-ink">
                {rupiah(selectedPrice)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] text-muted">Proyeksi laba kotor / bln</p>
              <p className="tabular text-[14px] font-bold text-brand">
                {rupiah(selectedProfit * volume)}
              </p>
            </div>
            <button
              type="button"
              onClick={applyPrice}
              className={cn(
                "flex h-11 items-center gap-2 rounded-full px-5 text-[11px] font-bold transition",
                applied
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-brand-deep text-white hover:bg-[#7c2d12]",
              )}
            >
              {applied ? <Check size={14} /> : null}
              {applied ? "Harga diterapkan" : "Terapkan harga"}
            </button>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-ink">
                Simulasi laba bulanan
              </h2>
              <span className="tabular flex items-center gap-1 text-[10px] font-semibold text-brand">
                <TrendingUp size={12} />
                {compactRupiah(selectedProfit * volume)}
              </span>
            </div>
            <div className="mt-2 h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 6, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="labaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f97316" stopOpacity={0.24} />
                      <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="#f4e9e0"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="margin"
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                    tick={{ fill: "#8a7a6e", fontSize: 10 }}
                    tickFormatter={(value: number) => `${value}%`}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    domain={[0, "auto"]}
                    tick={{ fill: "#8a7a6e", fontSize: 10 }}
                    tickFormatter={(value: number) =>
                      value === 0
                        ? "0"
                        : value >= 1_000_000
                          ? `${(value / 1_000_000).toFixed(1).replace(".", ",")} jt`
                          : `${Math.round(value / 1000)} rb`
                    }
                  />
                  <Tooltip content={<LabaTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="laba"
                    stroke="#ea580c"
                    strokeWidth={2.2}
                    fill="url(#labaFill)"
                    isAnimationActive={false}
                  />
                  <ReferenceLine
                    x={margin}
                    stroke="#ea580c"
                    strokeDasharray="3 4"
                    strokeOpacity={0.45}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-ink">
                Sensitivitas &amp; Harga Pasar Eksternal
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[9.5px] font-bold text-amber-800">
                <ExternalLink size={10} />
                Referensi Eksternal
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-[#6b5a50]">
              <p>
                Jika harga premium (70%) dipakai dan volume turun 15%, laba
                bulanan menjadi{" "}
                <b className="tabular text-ink">{rupiah(premiumDown15)}</b>{" "}
                (dibanding{" "}
                <b className="tabular text-ink">
                  {rupiah(Math.max(0, menu.price - currentHpp) * volume)}
                </b>{" "}
                pada harga saat ini).
              </p>

              {marketBenchmark?.primary ? (
                <div className="rounded-xl border border-line bg-brand-tint/45 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-brand-deep">
                    {marketBenchmark.sourceLabel}
                  </p>
                  <p className="mt-1 text-[11px] text-ink">
                    Kisaran pasar{" "}
                    <b>{marketBenchmark.primary.label}</b>:{" "}
                    <b className="tabular">
                      {rupiah(marketBenchmark.primary.minMarketPrice)} –{" "}
                      {rupiah(marketBenchmark.primary.maxMarketPrice)}
                    </b>{" "}
                    / {marketBenchmark.primary.unit}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    {marketBenchmark.cityNote}. {marketBenchmark.primary.note}
                  </p>
                  <p className="mt-1.5 text-[10px] font-semibold text-ink">
                    Timbangan internal: HPP Average toko{" "}
                    <span className="tabular">{rupiah(currentHpp)}</span>, food
                    cost saat ini{" "}
                    <span className="tabular">
                      {foodCostPercent(menu.price, currentHpp)
                        .toFixed(1)
                        .replace(".", ",")}
                      %
                    </span>
                    , dan volume 30 hari{" "}
                    <span className="tabular">
                      {actualUnits30d.toLocaleString("id-ID")} porsi
                    </span>
                    .
                  </p>
                </div>
              ) : null}

              <p className="rounded-xl bg-brand-tint px-3 py-2 text-[10.5px]">
                Harga pasar hanya pembanding posisi segmen — keputusan harga akhir tetap harus menutup HPP Average ({rupiah(currentHpp)}), MDR channel, dan biaya rutin usaha.
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
