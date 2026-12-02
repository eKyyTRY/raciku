"use client";

import { useMemo, useState } from "react";
import { Check, Sparkles, TrendingUp } from "lucide-react";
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
import { menuMargin } from "@/lib/data";
import { useData } from "@/lib/store";
import { cn, compactRupiah, rupiah } from "@/lib/utils";

const scenarios = [
  { label: "Ekonomis", margin: 45, note: "Mengejar volume" },
  { label: "Standar", margin: 60, note: "Rekomendasi AI" },
  { label: "Premium", margin: 70, note: "Margin tinggi" },
];

function priceAt(hpp: number, margin: number) {
  return Math.round(hpp / (1 - margin / 100) / 500) * 500;
}

type TooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: number;
};

function LabaTooltip({ active, payload, label }: TooltipProps) {
  const value = payload?.[0]?.value;
  if (!active || value === undefined) return null;
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-[0_12px_30px_-16px_rgba(13,47,46,0.45)]">
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
        Margin {label}%
      </p>
      <p className="mt-0.5 text-[12px] font-extrabold text-ink">
        {compactRupiah(value)} / bulan
      </p>
    </div>
  );
}

export default function PricingPage() {
  const { menus, updateMenu } = useData();
  const [selectedId, setSelectedId] = useState(menus[0]?.id ?? "");
  const [margin, setMargin] = useState(60);
  const [applied, setApplied] = useState(false);

  const menu = menus.find((item) => item.id === selectedId) ?? menus[0];
  const volume = menu && menu.sold > 0 ? menu.sold : 1800;

  const chartData = useMemo(() => {
    if (!menu) return [];
    return [40, 45, 50, 55, 60, 65, 70, 75].map((value) => {
      const price = priceAt(menu.hpp, value);
      return {
        margin: value,
        laba: Math.max(0, price - menu.hpp) * volume,
      };
    });
  }, [menu, volume]);

  if (!menu) {
    return <div className="mt-6 text-[12px] text-muted">Belum ada menu.</div>;
  }

  const selectedPrice = priceAt(menu.hpp, margin);
  const selectedProfit = selectedPrice - menu.hpp;
  const premiumPrice = priceAt(menu.hpp, 70);
  const premiumProfit = premiumPrice - menu.hpp;
  const premiumDown15 = Math.round(premiumProfit * volume * 0.85);

  function applyPrice() {
    updateMenu(menu.id, {
      price: selectedPrice,
      status: margin < 40 ? "Margin rendah" : "Aktif",
    });
    setApplied(true);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            Harga berbasis margin
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Smart Pricing
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Simulasikan harga jual dan lihat dampaknya ke laba.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-[10px] font-semibold text-[#6b5a50]">
          <Sparkles size={13} className="text-brand" />
          {volume.toLocaleString("id-ID")} porsi/bulan
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#a3938a]">
                Menu yang disimulasikan
              </p>
              <select
                value={menu.id}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setApplied(false);
                }}
                className="mt-1.5 h-10 rounded-xl border border-line bg-brand-tint/50 px-3 text-[11.5px] font-bold text-ink outline-none focus:border-[#f5c9a8]"
              >
                {menus.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-right">
              <p className="text-[9px] font-semibold text-muted">HPP / porsi</p>
              <p className="text-[15px] font-extrabold">{rupiah(menu.hpp)}</p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-brand-tint/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-[#6b5a50]">
                Target margin
              </p>
              <p className="text-[18px] font-extrabold text-brand">{margin}%</p>
            </div>
            <input
              type="range"
              min="45"
              max="70"
              step="1"
              value={margin}
              onChange={(event) => {
                setMargin(Number(event.target.value));
                setApplied(false);
              }}
              className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#f0d6c2] accent-[#ea580c]"
            />
            <div className="mt-1 flex justify-between text-[9px] font-semibold text-[#a3938a]">
              <span>45%</span>
              <span>60%</span>
              <span>70%</span>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {scenarios.map((scenario) => {
              const price = priceAt(menu.hpp, scenario.margin);
              const profit = price - menu.hpp;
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
                      ? "border-brand bg-brand-tint shadow-[0_12px_24px_-20px_rgba(15,118,110,0.8)]"
                      : "border-line bg-white hover:bg-brand-tint/50",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold text-ink">
                      {scenario.label}
                    </p>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[8.5px] font-bold",
                        active
                          ? "bg-brand text-white"
                          : "bg-brand-tint text-[#6b5a50]",
                      )}
                    >
                      {scenario.margin}%
                    </span>
                  </div>
                  <p className="mt-2 text-[15px] font-extrabold text-ink">
                    {rupiah(price)}
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-muted">
                    Laba {rupiah(profit)}/porsi
                  </p>
                  <p className="mt-1.5 text-[9px] font-semibold text-brand">
                    {rupiah(profit * volume)}/bln
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
            <div>
              <p className="text-[9.5px] text-muted">Harga yang dipilih</p>
              <p className="text-[18px] font-extrabold text-ink">
                {rupiah(selectedPrice)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] text-muted">Laba / bulan</p>
              <p className="text-[13px] font-bold text-brand">
                {rupiah(selectedProfit * volume)}
              </p>
            </div>
            <button
              type="button"
              onClick={applyPrice}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full px-4 text-[10.5px] font-bold transition",
                applied
                  ? "bg-emerald-50 text-emerald-600"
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
              <span className="flex items-center gap-1 text-[9.5px] font-semibold text-brand">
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
                    tick={{ fill: "#a3938a", fontSize: 9.5 }}
                    tickFormatter={(value: number) => `${value}%`}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    domain={[0, 28000000]}
                    ticks={[0, 7000000, 14000000, 21000000, 28000000]}
                    tick={{ fill: "#a3938a", fontSize: 9 }}
                    tickFormatter={(value: number) =>
                      value === 0
                        ? "0"
                        : `${Math.round(value / 1_000_000)} jt`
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
            <h2 className="text-[13px] font-bold text-ink">
              Sensitivitas &amp; benchmark
            </h2>
            <div className="mt-2 space-y-2 text-[10.5px] leading-relaxed text-[#6b5a50]">
              <p>
                Jika harga premium dipakai dan volume turun 15%, laba bulanan
                menjadi <b className="text-ink">{rupiah(premiumDown15)}</b> —
                masih di atas skenario standar.
              </p>
              <p>
                Benchmark kategori: <b className="text-ink">Rp 20.000–25.000</b>{" "}
                per porsi. Food cost saat ini{" "}
                <b className="text-ink">
                  {((menu.hpp / menu.price) * 100).toFixed(1)}%
                </b>
                .
              </p>
              <p className="rounded-xl bg-brand-tint px-3 py-2 text-[10px]">
                Margin saat ini {menuMargin(menu)}%. AI menyarankan review harga
                bila margin turun lebih dari 5 poin.
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
