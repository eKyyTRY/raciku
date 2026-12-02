"use client";

import { useState } from "react";
import {
  Bell,
  Check,
  Database,
  Link2,
  Save,
  Shield,
  SlidersHorizontal,
  Store,
} from "lucide-react";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

const sections = [
  { id: "profil", label: "Profil usaha", icon: Store },
  { id: "hitung", label: "Preferensi hitung", icon: SlidersHorizontal },
  { id: "notif", label: "Notifikasi", icon: Bell },
  { id: "integrasi", label: "Integrasi", icon: Link2 },
  { id: "data", label: "Data & privasi", icon: Database },
] as const;

const integrations = [
  {
    name: "QRIS statis",
    note: "Catat pembayaran non-tunai tanpa biaya tambahan",
    active: true,
  },
  {
    name: "WhatsApp laporan harian",
    note: "Kirim ringkasan omzet tiap pukul 22.00",
    active: false,
  },
  {
    name: "Supplier bahan",
    note: "Sinkron harga beli dari pemasok langganan",
    active: false,
  },
];

export default function PengaturanPage() {
  const { settings, updateSettings } = useData();
  const [tab, setTab] = useState<(typeof sections)[number]["id"]>("profil");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState(settings.name);
  const [owner, setOwner] = useState(settings.owner);
  const [type, setType] = useState(settings.category);
  const [city, setCity] = useState(settings.city);
  const [scale, setScale] = useState(settings.scale);
  const [employees, setEmployees] = useState(String(settings.employees));
  const [open, setOpen] = useState(settings.openHours);
  const [close, setClose] = useState(settings.closeHours);
  const [salesModel, setSalesModel] = useState<string[]>(settings.salesModel);

  const [targetMargin, setTargetMargin] = useState(settings.targetMargin);
  const [waste, setWaste] = useState(settings.wastePct);
  const [rounding, setRounding] = useState(settings.priceRounding);
  const [notifStock, setNotifStock] = useState(settings.notifStock);
  const [notifDaily, setNotifDaily] = useState(settings.notifDaily);
  const [notifAi, setNotifAi] = useState(settings.notifAi);

  const save = () => {
    if (name.trim().length < 2) {
      setError("Nama usaha wajib diisi.");
      setTab("profil");
      return;
    }
    if (city.trim().length < 2) {
      setError("Kota wajib diisi untuk benchmark.");
      setTab("profil");
      return;
    }
    if (!Number.isFinite(Number(employees)) || Number(employees) < 0) {
      setError("Jumlah karyawan harus 0 atau lebih.");
      setTab("profil");
      return;
    }
    if (salesModel.length === 0) {
      setError("Pilih minimal satu model penjualan.");
      setTab("profil");
      return;
    }
    setError("");
    updateSettings({
      name: name.trim(),
      owner: owner.trim(),
      category: type,
      city: city.trim(),
      scale: scale.trim(),
      employees: Number(employees),
      openHours: open,
      closeHours: close,
      salesModel,
      targetMargin,
      wastePct: waste,
      priceRounding: rounding,
      notifStock,
      notifDaily,
      notifAi,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  const sampleHpp = 9093;
  const samplePrice =
    Math.round(sampleHpp / (1 - targetMargin / 100) / rounding) * rounding;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            November 2026 · Kedai Kopi Senja
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Pengaturan
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Profil usaha, aturan hitung, dan preferensi notifikasi.
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-white transition hover:bg-[#7c2d12]"
        >
          {saved ? <Check size={15} /> : <Save size={15} />}
          {saved ? "Tersimpan" : "Simpan perubahan"}
        </button>
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
          {error}
        </p>
      ) : null}

      <div className="mt-5 grid gap-4 xl:grid-cols-[236px_minmax(0,1fr)]">
        <nav className="card h-max p-2">
          {sections.map((s) => {
            const Icon = s.icon;
            const active = tab === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setTab(s.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-[12px] font-semibold transition",
                  active
                    ? "bg-brand-deep text-white"
                    : "text-[#7a675c] hover:bg-brand-tint",
                )}
              >
                <Icon size={15} className={active ? "text-brand-soft" : "text-muted"} />
                {s.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-4">
          {tab === "profil" && (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Profil usaha
              </h2>
              <p className="mt-1 text-[11px] font-medium text-muted">
                Dipakai di header, laporan, dan konteks AI Assistant.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Nama usaha">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="field"
                  />
                </Field>
                <Field label="Nama pemilik">
                  <input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="field"
                  />
                </Field>
                <Field label="Jenis usaha">
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="field"
                  >
                    {[
                      "Coffee shop",
                      "Warung makan",
                      "Bakery",
                      "Katering",
                      "Minuman kekinian",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Kota">
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bandung"
                    className="field"
                  />
                </Field>
                <Field label="Skala usaha">
                  <input
                    value={scale}
                    onChange={(e) => setScale(e.target.value)}
                    placeholder="40 porsi/hari"
                    className="field"
                  />
                </Field>
                <Field label="Jumlah karyawan">
                  <input
                    type="number"
                    min="0"
                    value={employees}
                    onChange={(e) => setEmployees(e.target.value)}
                    className="field"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Jam buka">
                    <input
                      type="time"
                      value={open}
                      onChange={(e) => setOpen(e.target.value)}
                      className="field"
                    />
                  </Field>
                  <Field label="Jam tutup">
                    <input
                      type="time"
                      value={close}
                      onChange={(e) => setClose(e.target.value)}
                      className="field"
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                    Model penjualan
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {["Dine in", "Take away", "Ojol"].map((model) => {
                      const active = salesModel.includes(model);
                      return (
                        <button
                          key={model}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setSalesModel((current) =>
                              active
                                ? current.filter((item) => item !== model)
                                : [...current, model],
                            )
                          }
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-[10.5px] font-semibold transition",
                            active
                              ? "border-brand bg-brand-soft text-brand"
                              : "border-line text-muted hover:border-brand/40",
                          )}
                        >
                          {model}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-brand-tint px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[13px] font-extrabold text-brand">
                  {name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <p className="text-[12px] font-bold text-ink">{name}</p>
                  <p className="text-[10px] font-medium text-muted">
                    {type} · {city} · {scale} · buka {open}–{close} · {owner}
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === "profil" && (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Ringkasan akun
              </h2>
              <p className="mt-1 text-[11px] font-medium text-muted">
                Status paket dan data yang sudah tercatat di Racik.
              </p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {[
                  { label: "Paket", value: "Gratis", note: "1 outlet · 1 pengguna" },
                  { label: "Data tercatat", value: "Nov 2026", note: "sejak 1 Nov 2026" },
                  { label: "Anggota tim", value: "1 orang", note: "kamu sebagai owner" },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-[16px] border border-line bg-brand-tint/50 px-4 py-3"
                  >
                    <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                      {s.label}
                    </p>
                    <p className="mt-1.5 text-[16px] font-extrabold tracking-[-0.03em] text-ink">
                      {s.value}
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium text-muted">
                      {s.note}
                    </p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="mt-4 flex h-9 items-center gap-2 rounded-full border border-line px-4 text-[11px] font-bold text-brand transition hover:border-brand/40"
              >
                Undang anggota tim
              </button>
            </div>
          )}

          {tab === "hitung" && (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Preferensi hitung
              </h2>
              <p className="mt-1 text-[11px] font-medium text-muted">
                Nilai awal untuk menu baru dan simulasi harga.
              </p>

              <div className="mt-4 space-y-4">
                <Slider
                  label="Target margin default"
                  value={targetMargin}
                  min={45}
                  max={75}
                  suffix="%"
                  onChange={setTargetMargin}
                />
                <Slider
                  label="Waste bahan default"
                  value={waste}
                  min={0}
                  max={15}
                  suffix="%"
                  onChange={setWaste}
                />
                <div>
                  <p className="text-[11px] font-bold text-ink">
                    Pembulatan harga jual
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[100, 500, 1000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setRounding(v)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-[11px] font-semibold transition",
                          rounding === v
                            ? "border-brand bg-brand-soft text-brand"
                            : "border-line text-muted hover:border-brand/40",
                        )}
                      >
                        Rp {v}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-[16px] border border-line bg-brand-tint/60 p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a3938a]">
                  Contoh penerapan
                </p>
                <p className="mt-2 text-[11px] font-medium text-muted">
                  HPP {rupiah(sampleHpp)} dengan margin {targetMargin}% menjadi
                </p>
                <p className="mt-1 text-[22px] font-extrabold tracking-[-0.04em] text-ink">
                  {rupiah(samplePrice)}
                </p>
                <p className="mt-1 text-[10px] font-medium text-muted">
                  Laba {rupiah(samplePrice - sampleHpp)} per porsi · waste{" "}
                  {waste}% sudah masuk HPP
                </p>
              </div>
            </div>
          )}

          {tab === "notif" && (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Notifikasi
              </h2>
              <p className="mt-1 text-[11px] font-medium text-muted">
                Pengingat yang muncul di dashboard dan topbar.
              </p>
              <div className="mt-4 divide-y divide-line">
                <Toggle
                  label="Bahan menipis"
                  note="Kirim pengingat saat stok di bawah reorder point"
                  on={notifStock}
                  onChange={setNotifStock}
                />
                <Toggle
                  label="Ringkasan harian"
                  note="Omzet, transaksi, dan menu terlaris tiap pukul 22.00"
                  on={notifDaily}
                  onChange={setNotifDaily}
                />
                <Toggle
                  label="Saran AI"
                  note="Insight margin dan harga dari AI Assistant"
                  on={notifAi}
                  onChange={setNotifAi}
                />
              </div>
            </div>
          )}

          {tab === "integrasi" && (
            <div className="card p-5">
              <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                Integrasi
              </h2>
              <p className="mt-1 text-[11px] font-medium text-muted">
                Sambungkan Racik dengan alat yang sudah kamu pakai.
              </p>
              <div className="mt-4 space-y-2.5">
                {integrations.map((i) => (
                  <div
                    key={i.name}
                    className="flex items-center justify-between gap-3 rounded-[16px] border border-line px-4 py-3"
                  >
                    <div>
                      <p className="text-[12px] font-bold text-ink">{i.name}</p>
                      <p className="mt-0.5 text-[10px] font-medium text-muted">
                        {i.note}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em]",
                        i.active
                          ? "bg-brand-soft text-brand"
                          : "bg-[#f5efea] text-[#a3938a]",
                      )}
                    >
                      {i.active ? "Aktif" : "Segera"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "data" && (
            <div className="space-y-4">
              <div className="card p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
                  Data & privasi
                </h2>
                <p className="mt-1 text-[11px] font-medium text-muted">
                  Datamu milikmu. Ekspor kapan saja, hapus tanpa menunggu.
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    className="flex items-center justify-between rounded-[16px] border border-line px-4 py-3 text-left transition hover:border-brand/40"
                  >
                    <span>
                      <span className="block text-[12px] font-bold text-ink">
                        Ekspor semua data
                      </span>
                      <span className="mt-0.5 block text-[10px] font-medium text-muted">
                        Menu, resep, stok, transaksi (CSV)
                      </span>
                    </span>
                    <Database size={15} className="text-muted" />
                  </button>
                  <div className="flex items-center justify-between rounded-[16px] border border-line px-4 py-3">
                    <span>
                      <span className="block text-[12px] font-bold text-ink">
                        Akses data
                      </span>
                      <span className="mt-0.5 block text-[10px] font-medium text-muted">
                        Hanya pemilik usaha
                      </span>
                    </span>
                    <Shield size={15} className="text-brand" />
                  </div>
                </div>
              </div>

              <div className="card border-[#fde8e8] p-5">
                <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-[#dc2626]">
                  Hapus akun
                </h2>
                <p className="mt-1 max-w-lg text-[11px] font-medium text-muted">
                  Semua menu, resep, riwayat stok, dan transaksi dihapus
                  permanen dalam 24 jam. Tindakan ini tidak bisa dibatalkan.
                </p>
                <button
                  type="button"
                  className="mt-3 h-9 rounded-full border border-[#fbd5d5] px-4 text-[11px] font-bold text-[#dc2626] transition hover:bg-[#fef5f5]"
                >
                  Ajukan penghapusan
                </button>
              </div>
            </div>
          )}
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
      <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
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
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold text-ink">{label}</p>
        <span className="text-[11px] font-extrabold text-brand">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-brand-soft accent-brand"
      />
    </div>
  );
}

function Toggle({
  label,
  note,
  on,
  onChange,
}: {
  label: string;
  note: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-[12px] font-bold text-ink">{label}</p>
        <p className="mt-0.5 text-[10px] font-medium text-muted">{note}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition",
          on ? "bg-brand" : "bg-[#e8dcd2]",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
            on ? "left-[22px]" : "left-0.5",
          )}
        />
      </button>
    </div>
  );
}
