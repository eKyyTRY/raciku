"use client";

import { LocalizedNumberInput } from "@/components/localized-number-input";

import { useDeleteRecurringExpense } from "@/components/use-confirmed-actions";

import { useConfirm } from "@/components/confirmation-modal";
import { BusinessStoryInput } from "@/components/business-story-input";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  Bell,
  BookOpenCheck,
  CalendarClock,
  Check,
  Database,
  Download,
  RotateCcw,
  ReceiptText,
  Save,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Store,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { ChangePasswordForm } from "@/components/change-password-form";
import { LocationPicker } from "@/components/location-picker";
import { MenuImageInput } from "@/components/menu-image";
import { localStorageRepository } from "@/lib/repository";
import { useData } from "@/lib/store";
import { cn, jakartaDateKey, rupiah } from "@/lib/utils";
import type {
  BusinessSettings,
  RecurringExpense,
} from "@/types/racik";

const SECTIONS = [
  { id: "profil", label: "Profil & Konteks", icon: Store },
  { id: "struk", label: "Struk", icon: ReceiptText },
  { id: "hitung", label: "Hitung & Komisi MDR", icon: SlidersHorizontal },
  { id: "rutin", label: "Biaya Rutin", icon: CalendarClock },
  { id: "notif", label: "Notifikasi", icon: Bell },
  { id: "tutorial", label: "Simulasi Tutorial", icon: BookOpenCheck },
  { id: "data", label: "Backup & Reset", icon: Database },
] as const;

type SettingsTab = (typeof SECTIONS)[number]["id"];

export default function PengaturanPage() {
  const { hydrated } = useData();
  const [tab, setTab] = useState<SettingsTab>("profil");
  const [syncVersion, setSyncVersion] = useState(0);

  return (
    <PengaturanInner
      key={`${hydrated ? "hydrated" : "ssr"}-${syncVersion}`}
      tab={tab}
      setTab={setTab}
      onResetOrImport={() => setSyncVersion((v) => v + 1)}
    />
  );
}

function PengaturanInner({
  tab,
  setTab,
  onResetOrImport,
}: {
  tab: SettingsTab;
  setTab: (next: SettingsTab) => void;
  onResetOrImport: () => void;
}) {
  const router = useRouter();
  const {
    storeKey,
    hydrated,
    snapshot,
    settings,
    businessContext,
    role,
    menus,
    ingredients,
    recurringExpenses,
    demo,
    updateSettings,
    updateBusinessContext,
    upsertRecurringExpense,
    importSnapshot,
    resetDemo,
  } = useData();

  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const confirm = useConfirm();
  const removeRecurring = useDeleteRecurringExpense();
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleStartTourSimulation() {
    try {
      window.localStorage.removeItem(
        `racik-tour-v1:${storeKey.trim().toLowerCase()}`,
      );
    } catch {
      // Tur tetap bisa dimulai meski penyimpanan lokal tidak tersedia.
    }
    router.push("/dashboard?tour=1");
  }

  const [name, setName] = useState(settings.name);
  const [owner, setOwner] = useState(settings.owner);
  const [category, setCategory] = useState(settings.category);
  const [country, setCountry] = useState(settings.country ?? "Indonesia");
  const [province, setProvince] = useState(settings.province ?? "");
  const [city, setCity] = useState(settings.city);
  const [scale, setScale] = useState(settings.scale);
  const [employees, setEmployees] = useState(String(settings.employees));
  const [openHours, setOpenHours] = useState(settings.openHours);
  const [closeHours, setCloseHours] = useState(settings.closeHours);
  const [salesModel, setSalesModel] = useState<string[]>(settings.salesModel);
  const [contextStory, setContextStory] = useState(
    businessContext?.story ?? "",
  );
  const [receiptLogoData, setReceiptLogoData] = useState(
    settings.receiptLogoData,
  );
  const [receiptAddress, setReceiptAddress] = useState(
    settings.receiptAddress ?? "",
  );
  const [receiptPhone, setReceiptPhone] = useState(
    settings.receiptPhone ?? "",
  );
  const [receiptMessage, setReceiptMessage] = useState(
    settings.receiptMessage ?? "Simpan struk ini sebagai bukti transaksi.",
  );
  const [receiptPaperWidth, setReceiptPaperWidth] = useState<58 | 80>(
    settings.receiptPaperWidth ?? 80,
  );

  const [targetMargin, setTargetMargin] = useState(settings.targetMargin);
  const [minMargin, setMinMargin] = useState(settings.minMargin);
  const [wastePct, setWastePct] = useState(settings.wastePct);
  const [priceRounding, setPriceRounding] = useState(settings.priceRounding);
  const [channelMdr, setChannelMdr] = useState<Record<string, number>>(
    () => ({
      "Dine in": settings.defaultChannelMdr["Dine in"] ?? 0,
      "Take away": settings.defaultChannelMdr["Take away"] ?? 0,
      Ojol: settings.defaultChannelMdr.Ojol ?? 20,
      QRIS: settings.defaultChannelMdr.QRIS ?? 0.7,
      ...settings.defaultChannelMdr,
    }),
  );

  const [notifStock, setNotifStock] = useState(settings.notifStock);
  const [notifDaily, setNotifDaily] = useState(settings.notifDaily);
  const [notifAi, setNotifAi] = useState(settings.notifAi);

  const [recName, setRecName] = useState("");
  const [recCategory, setRecCategory] =
    useState<RecurringExpense["category"]>("Sewa");
  const [recAmountStr, setRecAmountStr] = useState("");
  const [recFreq, setRecFreq] =
    useState<RecurringExpense["frequency"]>("bulanan");
  const [recDayStr, setRecDayStr] = useState("1");

  const isCashier = role === "cashier";
  const activeSalesCount = snapshot.sales.filter(
    (s) => s.status !== "voided" && !s.voidedAt,
  ).length;

  function showNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3200);
  }

  function saveSettings() {
    if (isCashier) return;
    if (name.trim().length < 2) {
      setError("Nama usaha minimal 2 karakter.");
      setTab("profil");
      return;
    }
    if (city.trim().length < 1) {
      setError("Kota wajib diisi untuk referensi benchmark harga.");
      setTab("profil");
      return;
    }
    const empNum = Number(employees);
    if (!Number.isFinite(empNum) || empNum < 0) {
      setError("Jumlah karyawan harus 0 atau lebih.");
      setTab("profil");
      return;
    }
    if (salesModel.length === 0) {
      setError("Pilih minimal satu model penjualan.");
      setTab("profil");
      return;
    }

    const sanitizedMdr: Record<string, number> = {};
    for (const [k, v] of Object.entries(channelMdr)) {
      sanitizedMdr[k] = Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0));
    }

    const patch: Partial<BusinessSettings> = {
      name: name.trim(),
      owner: owner.trim(),
      category,
      country,
      province,
      city: city.trim(),
      scale: scale.trim(),
      employees: Math.round(empNum),
      openHours,
      closeHours,
      salesModel,
      targetMargin,
      minMargin,
      wastePct,
      priceRounding,
      defaultChannelMdr: sanitizedMdr,
      notifStock,
      notifDaily,
      notifAi,
      receiptLogoData: receiptLogoData ?? "",
      receiptAddress,
      receiptPhone,
      receiptMessage,
      receiptPaperWidth,
    };

    setError("");
    updateSettings(patch);
    if (contextStory.trim().length > 0 || businessContext) {
      updateBusinessContext(contextStory.trim() || `${category} di ${city.trim()}`, {
        detectedCategory: category,
        country,
        province,
        city: city.trim(),
        scale: scale.trim(),
        employees: Math.round(empNum),
        openHours,
        closeHours,
        salesModel,
        suggestedWastePct: wastePct,
      });
    }
    setSaved(true);
    showNotice("Pengaturan usaha dan struk berhasil disimpan.");
    window.setTimeout(() => setSaved(false), 2200);
  }

  function saveReceiptSettings() {
    if (isCashier) return;
    updateSettings({
      receiptLogoData: receiptLogoData ?? "",
      receiptAddress,
      receiptPhone,
      receiptMessage,
      receiptPaperWidth,
    });
    setError("");
    setSaved(true);
    showNotice("Pengaturan struk disimpan.");
    window.setTimeout(() => setSaved(false), 2200);
  }

  function handleAddRecurring() {
    if (isCashier) return;
    const amount = Number(recAmountStr);
    if (recName.trim().length < 2) {
      setError("Nama biaya rutin minimal 2 huruf.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nominal biaya rutin harus lebih dari 0.");
      return;
    }
    const dayNum = Math.max(1, Math.min(31, Number(recDayStr) || 1));
    setError("");
    upsertRecurringExpense({
      name: recName.trim(),
      category: recCategory,
      amount: Math.round(amount),
      frequency: recFreq,
      dayOfMonth: recFreq === "bulanan" ? dayNum : undefined,
      dayOfWeek: recFreq === "mingguan" ? dayNum % 7 : undefined,
      active: true,
    });
    setRecName("");
    setRecAmountStr("");
    showNotice("Jadwal biaya rutin ditambahkan.");
  }

  function handleExportJson() {
    const json = localStorageRepository.exportJson(snapshot);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const slug = settings.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    anchor.download = `racik-backup-${slug || "usaha"}-${jakartaDateKey()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showNotice("Backup JSON lengkap berhasil diunduh.");
  }

  async function handleImportJson(file: File | undefined) {
    if (isCashier || !file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!await confirm({
        title: "Pulihkan data dari backup?",
        description: `Data toko saat ini akan diganti dengan isi ${file.name}. Simpan backup terbaru sebelum melanjutkan.`,
        action: "Ganti data",
        tone: "danger",
      })) return;
      const res = importSnapshot(parsed);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError("");
      onResetOrImport();
      showNotice("Backup berhasil dipulihkan.");
    } catch {
      setError("File JSON tidak dapat dibaca atau formatnya rusak.");
    }
  }

  const sampleHpp = 9093;
  const samplePrice =
    priceRounding > 0
      ? Math.round(sampleHpp / (1 - targetMargin / 100) / priceRounding) *
        priceRounding
      : Math.round(sampleHpp / (1 - targetMargin / 100));

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Pengaturan
          </h1>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            Profil usaha, potongan aplikasi, jadwal biaya rutin, dan cadangan data.
          </p>
        </div>

        <button
          type="button"
          onClick={tab === "struk" ? saveReceiptSettings : saveSettings}
          disabled={isCashier}
          className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saved ? <Check size={15} /> : <Save size={15} />}
          {saved ? "Tersimpan" : tab === "struk" ? "Simpan Struk" : "Simpan Perubahan"}
        </button>
      </div>

      {notice ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-semibold text-emerald-800">
          {notice}
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-[12px] font-semibold text-rose-600">
          {error}
        </p>
      ) : null}

      {/* Separate Account & RBAC Management Banner */}
      <section className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
            <UserCheck size={18} />
          </span>
          <div>
            <p className="text-[12px] font-bold text-ink">
              Akun Aktif: {role === "owner" ? "Admin / Pemilik" : "Kasir"}
            </p>
            <p className="text-[12px] text-muted">
              Admin dan Kasir menggunakan akun login yang terpisah demi keamanan RBAC. Buat akun staf baru atau atur izin halaman di menu Tim &amp; Hak Akses.
            </p>
          </div>
        </div>
        <Link
          href="/akses"
          className="inline-flex min-h-[44px] items-center rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
        >
          Kelola Tim &amp; Hak Akses
        </Link>
      </section>

      {isCashier ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-[12px] font-semibold text-amber-900">
          <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-700" />
          <span>
            Mode Kasir aktif — pengaturan margin/MDR, jadwal biaya rutin, impor
            backup, penyimpanan profil, dan reset data dikunci (hanya-baca)
            untuk keamanan toko.
          </span>
        </div>
      ) : null}

      <div className="mt-5 grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="card flex h-max flex-row gap-1 overflow-x-auto p-2 xl:flex-col">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = tab === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setTab(s.id)}
                className={cn(
                  "flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-left text-[12px] font-semibold transition xl:w-full",
                  active
                    ? "bg-brand-deep text-white"
                    : "text-[#6b5a50] hover:bg-brand-tint",
                )}
              >
                <Icon
                  size={15}
                  className={active ? "text-brand-soft" : "text-[#6b5a50]"}
                />
                {s.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-4">
          {tab === "profil" ? (
            <>
              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Profil Usaha
                </h2>
                <p className="mt-1 text-[12px] font-medium text-muted">
                  Dipakai di laporan SAK EMKM, Smart Pricing, dan konteks AI
                  Konsultan.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Nama usaha">
                    <input
                      disabled={isCashier}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="field disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </Field>
                  <Field label="Nama pemilik">
                    <input
                      disabled={isCashier}
                      value={owner}
                      onChange={(e) => setOwner(e.target.value)}
                      className="field disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </Field>
                  <Field label="Jenis usaha">
                    {(() => {
                      const presetBusinessCategories = [
                        "Coffee shop",
                        "Warung makan",
                        "Bakery",
                        "Katering",
                        "Minuman kekinian",
                        "Usaha makanan",
                      ];
                      const isCustomBusiness =
                        !presetBusinessCategories.includes(category);
                      return (
                        <div className="space-y-2">
                          <select
                            disabled={isCashier}
                            value={isCustomBusiness ? "__custom__" : category}
                            onChange={(e) => {
                              if (e.target.value === "__custom__") {
                                setCategory("");
                              } else {
                                setCategory(e.target.value);
                              }
                            }}
                            className="field disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {presetBusinessCategories.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                            <option value="__custom__">
                              Lainnya (tulis kategori sendiri)…
                            </option>
                          </select>
                          {isCustomBusiness ? (
                            <input
                              disabled={isCashier}
                              value={category}
                              onChange={(e) => setCategory(e.target.value)}
                              placeholder="Tulis jenis usaha Anda (mis. Gelato, Dimsum, Jus)"
                              aria-label="Jenis usaha kustom"
                              className="field disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          ) : null}
                        </div>
                      );
                    })()}
                  </Field>
                  <div className="sm:col-span-2">
                    <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#6b5a50]">
                      Lokasi usaha (untuk benchmark harga pasar)
                    </p>
                    <div className="mt-1.5">
                      <LocationPicker
                        country={country}
                        province={province}
                        city={city}
                        disabled={isCashier}
                        onCountryChange={(value) => {
                          setCountry(value);
                          setProvince("");
                          setCity("");
                        }}
                        onProvinceChange={(value) => {
                          setProvince(value);
                          setCity("");
                        }}
                        onCityChange={setCity}
                      />
                    </div>
                  </div>
                  <Field label="Skala usaha">
                    <input
                      disabled={isCashier}
                      value={scale}
                      onChange={(e) => setScale(e.target.value)}
                      placeholder="60 porsi/hari"
                      className="field disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </Field>
                  <Field label="Jumlah karyawan">
                    <LocalizedNumberInput
                      disabled={isCashier}
                      type="number"
                      min="0"
                      value={employees}
                      onChange={(e) => setEmployees(e.target.value)}
                      className="field disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Jam buka">
                      <input
                        disabled={isCashier}
                        type="time"
                        value={openHours}
                        onChange={(e) => setOpenHours(e.target.value)}
                        className="field disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </Field>
                    <Field label="Jam tutup">
                      <input
                        disabled={isCashier}
                        type="time"
                        value={closeHours}
                        onChange={(e) => setCloseHours(e.target.value)}
                        className="field disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.12em] text-[#6b5a50]">
                      Channel penjualan aktif
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {["Dine in", "Take away", "Ojol", "Pre-order"].map(
                        (model) => {
                          const active = salesModel.includes(model);
                          return (
                            <button
                              key={model}
                              type="button"
                              disabled={isCashier}
                              aria-pressed={active}
                              onClick={() =>
                                setSalesModel((current) =>
                                  active
                                    ? current.filter((item) => item !== model)
                                    : [...current, model],
                                )
                              }
                              className={cn(
                                "h-11 rounded-full border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
                                active
                                  ? "border-brand bg-brand-soft text-brand"
                                  : "border-line text-[#6b5a50] hover:border-brand/40",
                              )}
                            >
                              {model}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Deskripsi & konteks usaha (sumber rekomendasi resep, tidak mengubah stok)">
                      <BusinessStoryInput
                        disabled={isCashier || !hydrated}
                        rows={3}
                        value={contextStory}
                        onChange={setContextStory}
                        placeholder="Contoh: Kedai kopi susu gula aren dan pastry di Bandung, buka 08.00–22.00 melayani dine in dan ojol."
                        className="w-full rounded-xl border border-line bg-brand-tint/35 p-3 text-[12px] font-medium leading-relaxed text-ink outline-none transition focus:border-brand focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </Field>
                  </div>
                </div>
              </div>

              <ChangePasswordForm demo={demo} />

              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Ringkasan Data Toko
                </h2>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      label: "Mode data",
                      value: demo ? "Data contoh" : "Data toko aktif",
                      note: "Tersimpan di perangkat",
                    },
                    {
                      label: "Menu & bahan",
                      value: `${menus.length} menu`,
                      note: `${ingredients.length} bahan baku`,
                    },
                    {
                      label: "Transaksi tercatat",
                      value: activeSalesCount.toLocaleString("id-ID"),
                      note: `${snapshot.journals.length} catatan pembukuan`,
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-[16px] border border-line bg-brand-tint/50 px-4 py-3"
                    >
                      <p className="text-[12px] font-semibold text-[#6b5a50]">
                        {s.label}
                      </p>
                      <p className="tabular mt-1 text-[16px] font-extrabold text-ink">
                        {s.value}
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium text-muted">
                        {s.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {tab === "struk" ? (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Tampilan struk
              </h2>
              <p className="mt-1 text-[12px] font-medium text-muted">
                Informasi ini tampil saat kasir mencetak struk transaksi.
              </p>

              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                <div className="space-y-4">
                  <MenuImageInput
                    imageData={receiptLogoData}
                    onChange={setReceiptLogoData}
                    disabled={isCashier}
                    title="Logo usaha"
                    description="JPG, PNG, atau WebP · maksimal 8 MB. Gambar diperkecil sebelum disimpan."
                    previewAlt="Pratinjau logo usaha"
                    inputLabel="Pilih logo usaha"
                  />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Alamat pada struk">
                      <input
                        disabled={isCashier}
                        maxLength={120}
                        value={receiptAddress}
                        onChange={(event) => setReceiptAddress(event.target.value)}
                        placeholder="Contoh: Jl. Merdeka No. 12, Bandung"
                        className="field disabled:opacity-60"
                      />
                    </Field>
                    <Field label="Nomor telepon">
                      <input
                        disabled={isCashier}
                        maxLength={32}
                        value={receiptPhone}
                        onChange={(event) => setReceiptPhone(event.target.value)}
                        placeholder="Contoh: 0812 3456 7890"
                        className="field disabled:opacity-60"
                      />
                    </Field>
                  </div>

                  <Field label="Pesan penutup">
                    <input
                      disabled={isCashier}
                      maxLength={100}
                      value={receiptMessage}
                      onChange={(event) => setReceiptMessage(event.target.value)}
                      placeholder="Terima kasih atas kunjungan Anda"
                      className="field disabled:opacity-60"
                    />
                  </Field>

                  <Field label="Lebar kertas">
                    <select
                      disabled={isCashier}
                      value={receiptPaperWidth}
                      onChange={(event) =>
                        setReceiptPaperWidth(Number(event.target.value) as 58 | 80)
                      }
                      className="field max-w-[240px] disabled:opacity-60"
                    >
                      <option value={58}>58 mm</option>
                      <option value={80}>80 mm</option>
                    </select>
                  </Field>
                </div>

                <div className="h-max rounded-xl border border-dashed border-line bg-[#fdfaf8] p-4 text-center font-mono text-[11px] text-[#51463f]">
                  {receiptLogoData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={receiptLogoData}
                      alt=""
                      className="mx-auto mb-2 max-h-14 max-w-28 object-contain"
                    />
                  ) : null}
                  <p className="font-bold text-ink">{settings.name}</p>
                  {receiptAddress ? <p className="mt-1">{receiptAddress}</p> : null}
                  {receiptPhone ? <p>{receiptPhone}</p> : null}
                  <div className="my-3 border-t border-dashed border-[#b9aaa0]" />
                  <p>Nama menu</p>
                  <p className="mt-1 text-right">Total&nbsp;&nbsp; Rp 25.000</p>
                  <div className="my-3 border-t border-dashed border-[#b9aaa0]" />
                  <p>{receiptMessage || "Simpan struk ini sebagai bukti transaksi."}</p>
                  <p className="mt-2 text-[10px] text-muted">Pratinjau · {receiptPaperWidth} mm</p>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "hitung" ? (
            <div className="space-y-4">
              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Preferensi HPP &amp; Margin
                </h2>
                <p className="mt-1 text-[12px] font-medium text-muted">
                  Digunakan untuk Smart Pricing dan penandaan status margin
                  rendah.
                </p>

                <div className="mt-4 space-y-4">
                  <Slider
                    label="Target margin default"
                    value={targetMargin}
                    min={40}
                    max={75}
                    suffix="%"
                    disabled={isCashier}
                    onChange={setTargetMargin}
                  />
                  <Slider
                    label="Ambang peringatan margin minimum"
                    value={minMargin}
                    min={20}
                    max={60}
                    suffix="%"
                    disabled={isCashier}
                    onChange={setMinMargin}
                  />
                  <Slider
                    label="Waste bahan default resep"
                    value={wastePct}
                    min={0}
                    max={15}
                    suffix="%"
                    disabled={isCashier}
                    onChange={setWastePct}
                  />
                  <div>
                    <p className="text-[12px] font-bold text-ink">
                      Pembulatan harga jual
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[100, 500, 1000].map((v) => (
                        <button
                          key={v}
                          type="button"
                          disabled={isCashier}
                          onClick={() => setPriceRounding(v)}
                          className={cn(
                            "h-11 rounded-full border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
                            priceRounding === v
                              ? "border-brand bg-brand-soft text-brand"
                              : "border-line text-[#6b5a50] hover:border-brand/40",
                          )}
                        >
                          Rp {v}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-[16px] border border-line bg-brand-tint/60 p-4">
                  <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#6b5a50]">
                    Simulasi Rumus Margin (HPP ÷ (1 − Margin))
                  </p>
                  <p className="mt-2 text-[12px] font-medium text-muted">
                    HPP {rupiah(sampleHpp)} dengan target margin {targetMargin}%
                    menjadi:
                  </p>
                  <p className="tabular mt-1 text-[22px] font-extrabold tracking-[-0.04em] text-ink">
                    {rupiah(samplePrice)}
                  </p>
                </div>
              </div>

              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Komisi Channel Default (MDR %)
                </h2>
                <p className="mt-1 text-[12px] font-medium text-muted">
                  Otomatis terisi saat Kasir memilih channel atau metode bayar
                  tertentu (default 0% untuk transaksi langsung).
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Object.entries(channelMdr).map(([chName, pct]) => (
                    <label
                      key={chName}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-brand-tint/30 px-4 py-2.5"
                    >
                      <span className="text-[12px] font-bold text-ink">
                        {chName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <LocalizedNumberInput
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          disabled={isCashier}
                          value={pct}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setChannelMdr((prev) => ({
                              ...prev,
                              [chName]: Number.isFinite(next) ? next : 0,
                            }));
                          }}
                          className="tabular h-11 w-20 rounded-xl border border-line bg-white px-2.5 text-right text-[12px] font-bold outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <span className="text-[12px] font-bold text-[#6b5a50]">
                          %
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "rutin" ? (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Biaya Rutin (Recurring Expenses)
              </h2>
              <p className="mt-1 text-[12px] font-medium text-muted">
                Dipakai oleh Prediksi Arus Kas 7/14/30 hari di halaman Keuangan.
                Jika kosong atau nonaktif semua, prediksi memakai rata-rata
                biaya historis.
              </p>

              <div className="mt-4 space-y-2.5">
                {recurringExpenses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-[12px] text-muted">
                    Belum ada jadwal biaya rutin.
                  </p>
                ) : (
                  recurringExpenses.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-brand-tint/40 p-3.5"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">
                          {rec.name}
                        </p>
                        <p className="text-[12px] text-muted">
                          {rec.category} ·{" "}
                          <b className="tabular text-ink">
                            {rupiah(rec.amount)}
                          </b>{" "}
                          ·{" "}
                          {rec.frequency === "bulanan"
                            ? `Bulanan tiap tgl ${rec.dayOfMonth ?? 1}`
                            : `Mingguan (hari ke-${rec.dayOfWeek ?? 1})`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isCashier}
                          onClick={() =>
                            upsertRecurringExpense({
                              ...rec,
                              active: !rec.active,
                            })
                          }
                          className={cn(
                            "h-11 rounded-full px-3.5 text-[12px] font-bold disabled:cursor-not-allowed disabled:opacity-60",
                            rec.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {rec.active ? "Aktif" : "Nonaktif"}
                        </button>
                        {!isCashier ? (
                          <button
                            type="button"
                            onClick={() => removeRecurring(rec)}
                            aria-label={`Hapus ${rec.name}`}
                            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!isCashier ? (
                <div className="mt-5 rounded-2xl border border-line p-4">
                  <p className="text-[12px] font-bold text-ink">
                    Tambah Jadwal Biaya Rutin
                  </p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <input
                      value={recName}
                      onChange={(e) => setRecName(e.target.value)}
                      placeholder="Nama (misal: Gaji Barista / Sewa Ruko)"
                      className="field"
                    />
                    <select
                      value={recCategory}
                      onChange={(e) =>
                        setRecCategory(
                          e.target.value as RecurringExpense["category"],
                        )
                      }
                      className="field"
                    >
                      {[
                        "Gaji",
                        "Sewa",
                        "Listrik",
                        "Marketing",
                        "Operasional",
                        "Lainnya",
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <LocalizedNumberInput
                      inputMode="numeric"
                      value={recAmountStr}
                      onChange={(e) =>
                        setRecAmountStr(e.target.value.replace(/[^\d]/g, ""))
                      }
                      placeholder="Nominal (Rp)"
                      className="tabular field"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={recFreq}
                        onChange={(e) =>
                          setRecFreq(e.target.value as "bulanan" | "mingguan")
                        }
                        className="field"
                      >
                        <option value="bulanan">Bulanan</option>
                        <option value="mingguan">Mingguan</option>
                      </select>
                      <LocalizedNumberInput
                        inputMode="numeric"
                        value={recDayStr}
                        onChange={(e) =>
                          setRecDayStr(e.target.value.replace(/[^\d]/g, ""))
                        }
                        placeholder={
                          recFreq === "bulanan" ? "Tgl (1-31)" : "Hari (0-6)"
                        }
                        className="tabular field"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddRecurring}
                    className="mt-3 h-11 rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                  >
                    + Tambah Biaya Rutin
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "notif" ? (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Notifikasi &amp; Pengingat
              </h2>
              <p className="mt-1 text-[12px] font-medium text-muted">
                Pengingat yang ditampilkan di topbar dan dashboard.
              </p>
              <div className="mt-4 divide-y divide-line">
                <Toggle
                  label="Bahan menipis & verifikasi stok minus"
                  note="Tampilkan peringatan saat stok mendekati ROP atau butuh verifikasi nota"
                  on={notifStock}
                  disabled={isCashier}
                  onChange={setNotifStock}
                />
                <Toggle
                  label="Ringkasan harian"
                  note="Tampilkan ringkasan omzet dan transaksi harian di dashboard"
                  on={notifDaily}
                  disabled={isCashier}
                  onChange={setNotifDaily}
                />
                <Toggle
                  label="Saran AI & cash crunch"
                  note="Tampilkan insight margin dan peringatan risiko kas"
                  on={notifAi}
                  disabled={isCashier}
                  onChange={setNotifAi}
                />
              </div>
            </div>
          ) : null}

          {tab === "tutorial" ? (
            <div className="card p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                  <BookOpenCheck size={18} />
                </span>
                <div>
                  <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                    Simulasi Tutorial
                  </h2>
                  <p className="mt-1 text-[12px] font-medium text-muted">
                    Putar ulang tur pengenalan aplikasi kapan saja. Tur akan
                    membuka Dashboard dan menampilkan panduan langkah demi
                    langkah, termasuk panduan klik menu di sidebar.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isCashier}
                onClick={handleStartTourSimulation}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <BookOpenCheck size={15} />
                Mulai Simulasi Tutorial
              </button>

              {isCashier ? (
                <p className="mt-2 text-[12px] font-semibold text-amber-800">
                  Simulasi tutorial hanya tersedia untuk akun Admin / Pemilik.
                </p>
              ) : (
                <p className="mt-2 text-[12px] font-medium text-muted">
                  Kamu bisa melewati tur kapan saja dengan tombol “Lewati”.
                </p>
              )}
            </div>
          ) : null}

          {tab === "data" ? (
            <div className="space-y-4">
              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Ekspor &amp; Impor Backup JSON
                </h2>
                <p className="mt-1 text-[12px] font-medium text-muted">
                  Seluruh data menu, resep, bahan Average, transaksi, jurnal
                  SAK EMKM, dan jadwal biaya rutin disimpan lokal di perangkat
                  Anda.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex min-h-[60px] items-center justify-between rounded-[16px] border border-line px-4 py-3 text-left transition hover:border-brand/50 hover:bg-brand-tint/40"
                  >
                    <span>
                      <span className="block text-[12px] font-bold text-ink">
                        Ekspor Backup JSON
                      </span>
                      <span className="mt-0.5 block text-[12px] font-medium text-muted">
                        Unduh seluruh StoreSnapshot (.json)
                      </span>
                    </span>
                    <Download size={16} className="text-brand" />
                  </button>

                  <button
                    type="button"
                    disabled={isCashier}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[60px] items-center justify-between rounded-[16px] border border-line px-4 py-3 text-left transition hover:border-brand/50 hover:bg-brand-tint/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>
                      <span className="block text-[12px] font-bold text-ink">
                        Impor Backup JSON
                      </span>
                      <span className="mt-0.5 block text-[12px] font-medium text-muted">
                        {isCashier
                          ? "Khusus peran Pemilik"
                          : "Pulihkan data dari file .json Raciku"}
                      </span>
                    </span>
                    <Upload size={16} className="text-brand" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    disabled={isCashier}
                    className="hidden"
                    onChange={(e) => {
                      void handleImportJson(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>

                <div className="mt-3 flex items-center gap-3 rounded-[16px] border border-line bg-brand-tint/40 px-4 py-3">
                  <Shield size={16} className="shrink-0 text-brand" />
                  <p className="text-[12px] text-[#5c4a40]">
                    PII (email/telepon) otomatis disaring sebelum panggilan AI
                    route. Offline mode bekerja penuh tanpa koneksi server.
                  </p>
                </div>
              </div>

              {!isCashier ? (
                <div className="card border-[#fde8e8] p-5">
                  <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-[#dc2626]">
                    {demo ? "Reset ke Data Contoh Awal" : "Reset Data Toko"}
                  </h2>
                  <p className="mt-1 max-w-lg text-[12px] font-medium text-muted">
                    {demo
                      ? "Mengembalikan seluruh stok, transaksi, pembukuan, dan menu ke kondisi awal (Kedai Kopi Senja)."
                      : "Menghapus seluruh transaksi, stok, dan menu di perangkat ini untuk mulai dari nol."}
                  </p>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!await confirm({
                        title: "Reset data toko?",
                        description: demo
                          ? "Semua perubahan akan hilang dan data contoh awal akan dipulihkan."
                          : "Seluruh transaksi, stok, dan menu akan dihapus. Simpan backup sebelum melanjutkan.",
                        action: "Reset data",
                        tone: "danger",
                      })) return;
                      resetDemo();
                      onResetOrImport();
                      showNotice("Data toko berhasil direset.");
                    }}
                    className="mt-3 flex h-11 items-center gap-1.5 rounded-full border border-[#fbd5d5] px-4 text-[12px] font-bold text-[#dc2626] transition hover:bg-[#fef5f5]"
                  >
                    <RotateCcw size={14} />
                    Reset Data
                  </button>
                </div>
              ) : (
                <div className="card border-amber-200 bg-amber-50/60 p-4 text-[12px] font-semibold text-amber-900">
                  Reset data toko hanya dapat dilakukan oleh Pemilik.
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-semibold text-ink">
        {label}
      </span>
      {children}
    </label>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  suffix,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-bold text-ink">{label}</p>
        <span className="tabular text-[12px] font-extrabold text-brand">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full bg-brand-soft accent-brand disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
}

function Toggle({
  label,
  note,
  on,
  disabled,
  onChange,
}: {
  label: string;
  note: string;
  on: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-[12px] font-bold text-ink">{label}</p>
        <p className="mt-0.5 text-[12px] font-medium text-muted">{note}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50",
          on ? "bg-brand" : "bg-[#e8dcd2]",
        )}
      >
        <span
          className={cn(
            "absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all",
            on ? "left-[24px]" : "left-1",
          )}
        />
      </button>
    </div>
  );
}
