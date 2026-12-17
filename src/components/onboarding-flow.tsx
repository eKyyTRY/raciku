"use client";

import { LocalizedNumberInput } from "./localized-number-input";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { RacikLogo } from "@/components/racik-logo";
import { BusinessStoryInput } from "@/components/business-story-input";
import { demoSettings } from "@/lib/data";
import {
  PRESET_OPTIONS,
  analyzeStory,
  buildBusinessContext,
  buildSeed,
  getRecommendedMenusForContext,
  type StoryResult,
} from "@/lib/onboarding";
import { localStorageRepository } from "@/lib/repository";
import { LocationPicker } from "@/components/location-picker";
import { cn, rupiah } from "@/lib/utils";
import { onboardingSeedKey } from "@/lib/workspace";

type OnboardingFlowProps = {
  user: {
    name: string;
    business: string;
    email: string;
    workspaceKey?: string;
  };
};

const EXAMPLES = [
  {
    label: "Bakery rumahan",
    text: "Bakery rumahan dengan croissant dan brownies, buka 07.00–20.00, 2 staf untuk take away dan ojol.",
  },
  {
    label: "Kedai kopi",
    text: "Kedai kopi dengan kopi susu gula aren dan matcha, buka 08.00–22.00, 3 barista untuk dine in dan ojol.",
  },
  {
    label: "Warung makan",
    text: "Warung makan ayam geprek dan nasi goreng, buka 09.00–21.00, 3 karyawan untuk dine in dan bungkus.",
  },
];

const SALES_CHANNELS = ["Dine in", "Take away", "Ojol", "Pre-order"];

export function OnboardingFlow({ user }: OnboardingFlowProps) {
  const router = useRouter();
  const storeKey = user.workspaceKey || user.email;

  const [step, setStep] = useState<1 | 2>(1);
  const [story, setStory] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<StoryResult | null>(null);

  const [presetKey, setPresetKey] = useState("kopi");
  const [categoryLabel, setCategoryLabel] = useState("Kedai kopi");
  const [customSelected, setCustomSelected] = useState(false);
  const [customCategory, setCustomCategory] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [country, setCountry] = useState("Indonesia");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [locationError, setLocationError] = useState("");
  const [scale, setScale] = useState("60 cup/hari");
  const [employees, setEmployees] = useState("2");
  const [openHours, setOpenHours] = useState("08:00");
  const [closeHours, setCloseHours] = useState("22:00");
  const [salesModel, setSalesModel] = useState<string[]>([
    "Dine in",
    "Take away",
  ]);

  function analyze() {
    if (story.trim().length < 10 || analyzing) return;
    setAnalyzing(true);
    window.setTimeout(() => {
      const analyzed = analyzeStory(story);
      setResult(analyzed);
      setPresetKey(analyzed.preset.key);
      setCategoryLabel(analyzed.label);
      setCustomSelected(false);
      setCustomCategory("");
      setCategoryError("");
      setCity("");
      setScale(analyzed.preset.scale);
      setEmployees(String(analyzed.employees));
      setOpenHours(analyzed.openHours);
      setCloseHours(analyzed.closeHours);
      setSalesModel(analyzed.salesModel);
      setAnalyzing(false);
      setStep(2);
    }, 240);
  }

  function handlePresetChange(nextKey: string) {
    setPresetKey(nextKey);
    const found = PRESET_OPTIONS.find((item) => item.key === nextKey);
    if (found) {
      setCategoryLabel(found.label);
      setScale(found.scale);
    }
  }

  function handleCategorySelect(nextKey: string) {
    setCategoryError("");
    if (nextKey === "__custom__") {
      setCustomSelected(true);
      setCategoryLabel(customCategory);
      return;
    }
    setCustomSelected(false);
    handlePresetChange(nextKey);
  }

  function toggleChannel(channel: string) {
    setSalesModel((prev) => {
      if (prev.includes(channel)) {
        return prev.length > 1 ? prev.filter((item) => item !== channel) : prev;
      }
      return [...prev, channel];
    });
  }

  const previewContext = useMemo(() => {
    if (step !== 2 || !result) return null;
    return buildBusinessContext(story || categoryLabel, {
      presetKey: customSelected ? undefined : presetKey,
      detectedCategory: categoryLabel.trim() || "Lainnya",
      country,
      province,
      city: city.trim() || "—",
      scale: scale.trim() || "—",
      employees: Math.max(0, Number(employees) || 0),
      openHours,
      closeHours,
      salesModel,
    });
  }, [
    step,
    story,
    result,
    presetKey,
    customSelected,
    categoryLabel,
    country,
    province,
    city,
    scale,
    employees,
    openHours,
    closeHours,
    salesModel,
  ]);

  const previewRecommendations = useMemo(
    () =>
      getRecommendedMenusForContext(
        previewContext,
        categoryLabel.trim() || "Lainnya",
      ).slice(0, 3),
    [previewContext, categoryLabel],
  );

  async function finish(skipContext = false) {
    if (!skipContext && result && previewContext) {
      if (customSelected && customCategory.trim().length < 2) {
        setCategoryError("Tulis kategori usaha minimal 2 karakter.");
        return;
      }
      if (!province || !city) {
        setLocationError("Pilih provinsi dan kabupaten/kota untuk melanjutkan.");
        return;
      }
      const seed = buildSeed(
        result,
        {
          name: user.business || "Usaha Saya",
          owner: user.name,
          settings: demoSettings,
        },
        previewContext,
      );
      try {
        await localStorageRepository.clear(storeKey);
        window.localStorage.setItem(
          onboardingSeedKey(storeKey),
          JSON.stringify(seed),
        );
      } catch {
        // Penyimpanan lokal diblokir: workspace tetap mulai bersih di dashboard.
      }
    }
    router.push("/dashboard?tour=1");
  }

  return (
        <main className="flex min-h-screen items-center justify-center bg-[#fdfaf8] p-3 sm:p-4 lg:h-[100dvh] lg:overflow-hidden">
      <div className="w-full max-w-[980px] overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_28px_70px_-34px_rgba(28,20,16,0.32)] lg:grid lg:min-h-[580px] lg:grid-cols-[0.42fr_0.58fr]">
        {/* Mobile header — clean solid brand panel without folded corner */}
        <div className="flex items-center justify-between bg-brand px-5 py-3 text-white lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-brand">
              <RacikLogo tone="brand" size={22} priority />
            </span>
            <span className="text-[17px] font-extrabold tracking-[-0.02em]">
              Raciku
            </span>
          </div>
          <button
            type="button"
            onClick={() => void finish(true)}
            className="min-h-[36px] px-2 text-[12px] font-semibold text-white/90 hover:text-white"
          >
            Lewati
          </button>
        </div>

        {/* Desktop left panel — matching /register palette cleanly without folded corner */}
        <aside className="hidden flex-col justify-between bg-brand px-8 py-8 text-center text-white lg:flex">
          <div className="mt-4">
            <p className="text-[14px] font-medium text-white/90">Halo,</p>
            <p className="mt-0.5 text-[23px] font-extrabold leading-tight tracking-[-0.03em] text-white">
              {user.business || "Usaha Barumu"}
            </p>
          </div>

          <div className="my-auto flex flex-col items-center gap-3 py-6">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-white text-brand shadow-[0_14px_30px_-14px_rgba(28,20,16,0.35)]">
              <RacikLogo tone="brand" size={44} priority />
            </span>
            <span className="text-[21px] font-extrabold tracking-[-0.025em] text-white">
              Raciku
            </span>
          </div>

          <p className="text-[12px] font-medium text-white/80">
            Profil singkat usaha
          </p>
        </aside>

        {/* Right white form panel */}
        <section className="flex flex-col justify-between bg-white px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5" aria-label={`Langkah ${step} dari 2`}>
              {[1, 2].map((item) => (
                <span
                  key={item}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    item === step ? "w-8 bg-brand" : "w-4 bg-line",
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => void finish(true)}
              className="hidden min-h-[32px] px-2 text-[12px] font-semibold text-[#6b5a50] transition hover:text-brand-deep lg:inline-flex lg:items-center"
            >
              Lewati
            </button>
          </div>

          <div className="my-auto py-3 sm:py-4">
            {step === 1 ? (
              <div>
                <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-brand sm:text-[32px]">
                  Ceritakan usahamu
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#6b5a50]">
                  Tulis jenis kuliner dan jam buka. Lokasi dipilih di langkah
                  berikutnya. Stok dan menu tetap mulai dari 0.
                </p>

                <BusinessStoryInput
                  value={story}
                  onChange={setStory}
                  disabled={analyzing}
                  placeholder="Contoh: Kedai kopi dengan kopi susu gula aren dan pastry, buka 08.00–22.00, 2 barista untuk dine in dan ojol."
                  rows={4}
                  aria-label="Deskripsi usaha"
                  className="mt-4 w-full resize-none rounded-lg border border-[#d9c8bc] bg-white p-3 text-[13px] font-medium leading-relaxed text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
                />
                <p
                  className={cn(
                    "mt-1.5 text-[12px] font-medium",
                    story.trim().length >= 10
                      ? "text-emerald-700"
                      : "text-[#6b5a50]",
                  )}
                >
                  {story.trim().length >= 10
                    ? "Deskripsi sudah cukup."
                    : `Tulis minimal 10 karakter agar tombol Lanjut aktif (${story.trim().length}/10).`}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {EXAMPLES.map((example) => (
                    <button
                      key={example.label}
                      type="button"
                      onClick={() => setStory(example.text)}
                      disabled={analyzing}
                      className="min-h-[44px] rounded-lg border border-line bg-[#fdfaf8] px-3.5 text-[12px] font-semibold text-[#6b5a50] transition hover:border-brand/50 hover:bg-brand-tint hover:text-ink"
                    >
                      {example.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {step === 2 && result ? (
              <div>
                <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-brand sm:text-[28px]">
                  Cek profil usaha
                </h1>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6b5a50]">
                  Sesuaikan profil singkat di bawah bila perlu.
                </p>

                <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                  <div className="block">
                    <label
                      htmlFor="onboarding-category"
                      className="text-[12px] font-bold text-[#6b5a50]"
                    >
                      Kategori
                    </label>
                    <select
                      id="onboarding-category"
                      value={customSelected ? "__custom__" : presetKey}
                      onChange={(e) => handleCategorySelect(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    >
                      {PRESET_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="__custom__">Lainnya…</option>
                    </select>
                    {customSelected ? (
                      <>
                        <input
                          type="text"
                          value={customCategory}
                          onChange={(e) => {
                            setCustomCategory(e.target.value);
                            setCategoryLabel(e.target.value);
                            setCategoryError("");
                          }}
                          placeholder="Tulis kategori usaha, mis. Kue tradisional"
                          aria-label="Kategori lainnya"
                          className="mt-2 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15"
                        />
                        {categoryError ? (
                          <p role="alert" className="mt-1 text-[12px] font-semibold text-rose-700">
                            {categoryError}
                          </p>
                        ) : null}
                      </>
                    ) : null}
                  </div>

                  <div className="sm:col-span-2">
                    <LocationPicker
                      country={country}
                      province={province}
                      city={city}
                      onCountryChange={(value) => {
                        setCountry(value);
                        setProvince("");
                        setCity("");
                      }}
                      onProvinceChange={(value) => {
                        setProvince(value);
                        setCity("");
                        setLocationError("");
                      }}
                      onCityChange={(value) => {
                        setCity(value);
                        setLocationError("");
                      }}
                    />
                    {locationError ? (
                      <p role="alert" className="mt-1 text-[12px] font-semibold text-rose-700">
                        {locationError}
                      </p>
                    ) : null}
                  </div>

                  <label className="block">
                    <span className="text-[12px] font-bold text-[#6b5a50]">
                      Skala harian
                    </span>
                    <input
                      type="text"
                      value={scale}
                      onChange={(e) => setScale(e.target.value)}
                      placeholder="50 porsi/hari"
                      className="mt-1 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[12px] font-bold text-[#6b5a50]">
                      Staf
                    </span>
                    <LocalizedNumberInput
                      type="number"
                      min={0}
                      max={99}
                      value={employees}
                      onChange={(e) => setEmployees(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5 sm:col-span-2">
                    <label className="block">
                      <span className="text-[12px] font-bold text-[#6b5a50]">
                        Buka
                      </span>
                      <input
                        type="time"
                        value={openHours}
                        onChange={(e) => setOpenHours(e.target.value)}
                        className="mt-1 h-10 w-full min-w-0 rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none [color-scheme:light] focus:border-brand focus:ring-2 focus:ring-brand/15"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[12px] font-bold text-[#6b5a50]">
                        Tutup
                      </span>
                      <input
                        type="time"
                        value={closeHours}
                        onChange={(e) => setCloseHours(e.target.value)}
                        className="mt-1 h-10 w-full min-w-0 rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none [color-scheme:light] focus:border-brand focus:ring-2 focus:ring-brand/15"
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-2.5">
                  <span className="text-[12px] font-bold text-[#6b5a50]">
                    Saluran jualan
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {SALES_CHANNELS.map((channel) => {
                      const active = salesModel.includes(channel);
                      return (
                        <button
                          key={channel}
                          type="button"
                          onClick={() => toggleChannel(channel)}
                          className={cn(
                            "h-10 rounded-lg border px-3.5 text-[12px] font-semibold transition",
                            active
                              ? "border-brand bg-brand-tint text-brand-deep"
                              : "border-line bg-white text-[#6b5a50] hover:bg-[#fdfaf8]",
                          )}
                        >
                          {channel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2.5 rounded-xl border border-line bg-[#fdfaf8] p-2.5">
                  <p className="text-[12px] font-bold text-ink">
                    Contoh rekomendasi resep nanti (stok tetap 0):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {previewRecommendations.map((rec) => (
                      <span
                        key={rec.key}
                        className="rounded-md border border-line bg-white px-2.5 py-1 text-[12px] font-medium text-ink"
                      >
                        {rec.name}{" "}
                        <span className="tabular text-[#6b5a50]">
                          · {rupiah(rec.suggestedPrice)}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-[#fdfaf8] hover:text-ink"
              >
                <ArrowLeft size={14} />
                Kembali
              </button>
            ) : (
              <span />
            )}

            {step === 1 ? (
              <button
                type="button"
                onClick={analyze}
                disabled={story.trim().length < 10 || analyzing}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-brand px-6 text-[13px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {analyzing ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ArrowRight size={15} />
                )}
                {analyzing ? "Membaca..." : "Lanjut"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void finish(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-brand px-6 text-[13px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99]"
              >
                Simpan &amp; Masuk Dashboard
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
