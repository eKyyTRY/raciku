"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  Loader2,
  Sparkles,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { initialSettings } from "@/lib/data";
import { analyzeStory, buildSeed, type StoryResult } from "@/lib/onboarding";
import { onboardingSeedKey } from "@/lib/workspace";
import { cn, rupiah } from "@/lib/utils";

type OnboardingFlowProps = {
  user: { name: string; business: string; email: string };
};

const examples = [
  "Bakery rumahan",
  "Kedai kopi di depan kampus",
  "Warung makan rumahan",
];

export function OnboardingFlow({ user }: OnboardingFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [story, setStory] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<StoryResult | null>(null);

  function analyze() {
    if (story.trim().length < 10 || analyzing) return;
    setAnalyzing(true);
    window.setTimeout(() => {
      setResult(analyzeStory(story));
      setAnalyzing(false);
      setStep(2);
    }, 700);
  }

  function finish() {
    if (result) {
      const seed = buildSeed(result, {
        name: user.business || "Usaha Saya",
        owner: user.name,
        settings: initialSettings,
      });
      try {
        window.localStorage.setItem(
          onboardingSeedKey(user.email),
          JSON.stringify(seed),
        );
      } catch {
        // Penyimpanan diblokir: dashboard tetap terbuka dengan data kosong.
      }
    }
    router.push("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#fdfaf8] p-3 sm:p-5">
      <div className="mx-auto grid min-h-[calc(100vh-24px)] w-full max-w-[1240px] overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_-50px_rgba(28,20,16,0.6)] sm:min-h-[calc(100vh-40px)] lg:grid-cols-[0.82fr_1.18fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(155deg,#9a3412_0%,#7c2d12_52%,#ea580c_100%)] p-8 text-white lg:flex">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-amber-300/10 blur-2xl" />

          <div className="relative">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/15">
                <ChefHat size={20} />
              </span>
              <div>
                <p className="text-[19px] font-extrabold leading-none">Racik</p>
                <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.16em] text-white/50">
                  F&B workspace
                </p>
              </div>
            </div>

            <div className="mt-16">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/80">
                Setup 3 menit
              </p>
              <h1 className="mt-3 text-[34px] font-extrabold leading-[1.08] tracking-[-0.04em]">
                Dari resep
                <br />
                jadi laba.
              </h1>
              <p className="mt-4 max-w-[280px] text-[11.5px] leading-relaxed text-white/65">
                Racik menyusun menu, menghitung HPP, dan menyiapkan dashboard
                dari satu kalimat tentang usahamu.
              </p>
            </div>
          </div>

          <div className="relative space-y-3">
            {[
              "HPP otomatis dari resep",
              "Harga jual berbasis margin",
              "Stok dan laba dalam satu alur",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white/15">
                  <Check size={11} />
                </span>
                <span className="text-[10.5px] font-medium text-white/80">
                  {item}
                </span>
              </div>
            ))}
          </div>
        </aside>

        <section className="flex flex-col p-5 sm:p-8 lg:p-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-deep text-white">
                <ChefHat size={18} />
              </span>
              <span className="text-[17px] font-extrabold">Racik</span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((item) => (
                  <span
                    key={item}
                    className={cn(
                      "h-1.5 rounded-full transition-all",
                      item === step
                        ? "w-7 bg-brand"
                        : item < step
                          ? "w-3 bg-brand/40"
                          : "w-3 bg-line",
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={finish}
                className="ml-2 text-[10px] font-bold text-[#a3938a] transition hover:text-brand"
              >
                Lewati
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-center py-8">
            {step === 1 ? (
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.15em] text-brand">
                  <Sparkles size={13} />
                  Langkah 1 dari 3
                </div>
                <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[32px]">
                  Ceritakan usahamu
                </h2>
                <p className="mt-2 max-w-[430px] text-[11.5px] leading-relaxed text-muted">
                  Tulis satu kalimat. Racik membaca jenis usaha, jam buka, dan
                  jumlah karyawan, lalu menyusun bahan, menu, dan resep awal.
                </p>

                <div className="mt-5">
                  <textarea
                    value={story}
                    onChange={(event) => setStory(event.target.value)}
                    placeholder="Contoh: Saya punya bakery rumahan di Bandung, buka 07.00–20.00, dengan 2 karyawan."
                    rows={4}
                    className="w-full resize-none rounded-2xl border border-line bg-brand-tint/40 p-4 text-[12px] font-medium leading-relaxed text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {examples.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() =>
                          setStory(
                            `Saya punya ${example.toLowerCase()}, buka 08.00–22.00, dengan 2 karyawan.`,
                          )
                        }
                        className="rounded-full border border-line bg-white px-2.5 py-1.5 text-[9.5px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={analyze}
                  disabled={story.trim().length < 10 || analyzing}
                  className="mt-5 flex h-11 items-center justify-center gap-2 rounded-full bg-brand-deep px-5 text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {analyzing ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}
                  {analyzing ? "Menyusun data..." : "Susun data awal"}
                </button>
                <p className="mt-2 text-[9.5px] text-muted">
                  Hasilnya bisa diedit kapan saja. Tidak ada data contoh yang
                  dipaksakan.
                </p>
              </div>
            ) : null}

            {step === 2 && result ? (
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.15em] text-brand">
                  <Sparkles size={13} />
                  Langkah 2 dari 3
                </div>
                <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[32px]">
                  Ini yang kami pahami
                </h2>
                <p className="mt-2 max-w-[430px] text-[11.5px] leading-relaxed text-muted">
                  Disusun dari ceritamu: “{story.trim()}”. Periksa sebentar,
                  lalu lanjut ke HPP pertama.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-line p-3.5">
                    <div className="flex items-center gap-2">
                      <Store size={14} className="text-brand" />
                      <p className="text-[10px] font-bold text-ink">
                        Profil usaha
                      </p>
                    </div>
                    <p className="mt-2 text-[13px] font-extrabold text-ink">
                      {result.label}
                    </p>
                    <p className="mt-0.5 text-[9.5px] text-muted">
                      {result.city} · {result.preset.scale} ·{" "}
                      {result.employees} karyawan
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {result.salesModel.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-brand-tint px-2 py-0.5 text-[8.5px] font-semibold text-[#6b5a50]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-line p-3.5">
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed size={14} className="text-brand" />
                      <p className="text-[10px] font-bold text-ink">
                        Modul disarankan
                      </p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {result.modules.map((module) => (
                        <span
                          key={module}
                          className="rounded-full bg-brand-tint px-2 py-1 text-[8.5px] font-semibold text-[#6b5a50]"
                        >
                          {module}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-[9px] leading-relaxed text-muted">
                      Jam buka {result.openHours}–{result.closeHours}
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-2xl border border-line p-3.5">
                  <div className="flex items-center gap-2">
                    <ChefHat size={14} className="text-brand" />
                    <p className="text-[10px] font-bold text-ink">
                      {result.menus.length} menu awal
                    </p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.menus.map((menu) => (
                      <span
                        key={menu}
                        className="rounded-full bg-[#fff8f2] px-2.5 py-1 text-[9px] font-semibold text-[#5c4a40]"
                      >
                        {menu}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {step === 3 && result ? (
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.15em] text-brand">
                  <Check size={13} />
                  Langkah 3 dari 3
                </div>
                <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[32px]">
                  HPP pertamamu
                </h2>
                <p className="mt-2 max-w-[430px] text-[11.5px] leading-relaxed text-muted">
                  Satu resep sudah cukup untuk melihat HPP, margin, dan laba per
                  porsi. Semua angka dihitung dari bahan yang tadi disusun.
                </p>

                <div className="mt-5 rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-[24px]">
                        {result.sample.emoji}
                      </span>
                      <div>
                        <p className="text-[13px] font-extrabold text-ink">
                          {result.sample.name}
                        </p>
                        <p className="mt-0.5 text-[9.5px] text-muted">
                          HPP {rupiah(result.sample.hpp)} · harga{" "}
                          {rupiah(result.sample.price)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#fff2e6] px-2.5 py-1 text-[9px] font-bold text-[#ea580c]">
                      Margin{" "}
                      {result.sample.margin.toFixed(1).replace(".", ",")}%
                    </span>
                  </div>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {result.sample.lines.map((line) => (
                      <div
                        key={line.name}
                        className="flex items-center justify-between gap-2 rounded-lg bg-brand-tint/60 px-2.5 py-1.5 text-[9.5px]"
                      >
                        <span className="truncate text-[#6b5a50]">
                          {line.name}
                        </span>
                        <span className="shrink-0 font-bold text-ink">
                          {rupiah(line.cost)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-deep px-3.5 py-2.5 text-white">
                    <span className="text-[10px] font-semibold text-white/70">
                      Laba per porsi
                    </span>
                    <span className="text-[15px] font-extrabold">
                      {rupiah(result.sample.price - result.sample.hpp)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 text-[9.5px] font-semibold text-brand">
                  <Sparkles size={12} />
                  {result.menus.length} menu dan{" "}
                  {result.preset.ingredients.length} bahan siap di dashboard
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between border-t border-line pt-4">
            <button
              type="button"
              onClick={() =>
                step === 1 ? router.push("/dashboard") : setStep(step - 1)
              }
              className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[10.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              <ArrowLeft size={14} />
              {step === 1 ? "Nanti saja" : "Kembali"}
            </button>

            {step === 1 ? (
              <span className="text-[9.5px] text-muted">
                Butuh ± 40 detik
              </span>
            ) : step === 2 ? (
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex h-10 items-center gap-2 rounded-full bg-brand-deep px-4 text-[10.5px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                Lanjut ke HPP
                <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="flex h-10 items-center gap-2 rounded-full bg-brand-deep px-4 text-[10.5px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                Masuk ke Dashboard
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
