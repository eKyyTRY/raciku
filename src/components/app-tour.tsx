"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useData } from "@/lib/store";

type TourRect = { top: number; left: number; width: number; height: number };

type TourStep = {
  target: string;
  title: string;
  body: string;
  advanceOnClick?: boolean;
};

type PageTour = {
  navId: string;
  navLabel: string;
  title: string;
  body: string;
};

function resolveTourTarget(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector);
}

const PAGE_TOURS: PageTour[] = [
  {
    navId: "nav-kasir",
    navLabel: "Kasir",
    title: "Kenali halaman Kasir",
    body: "Di sini kamu memilih menu, mengatur jumlah, catatan, channel (Dine in/Take away/Ojol), metode bayar, dan diskon. Stok bahan tervalidasi otomatis, transaksi bisa di-void dalam 5 menit, dan transaksi saat offline masuk antrean sinkronisasi.",
  },
  {
    navId: "nav-menu",
    navLabel: "Menu & Resep",
    title: "Kenali halaman Menu & Resep",
    body: "Tambah, ubah, duplikasi, atau nonaktifkan menu. Susun resep dan takaran bahan, atur yield & waste, lalu HPP dan margin dihitung otomatis.",
  },
  {
    navId: "nav-stok",
    navLabel: "Stok",
    title: "Kenali halaman Stok",
    body: "Pantau sisa bahan dan hari tersisa, lihat saran belanja (ROP), catat pembelian, opname, ubah harga bahan, dan lihat riwayat pergerakan stok.",
  },
  {
    navId: "nav-pricing",
    navLabel: "Smart Pricing",
    title: "Kenali halaman Smart Pricing",
    body: "Geser target margin untuk melihat simulasi harga jual, tiga skenario harga, dan sensitivitas volume. Terapkan harga terbaik langsung ke menu.",
  },
  {
    navId: "nav-laporan",
    navLabel: "Laporan",
    title: "Kenali halaman Laporan",
    body: "Analisis KPI penjualan, tren, channel, heatmap jam ramai, menu terlaris, analisis keranjang, dan profitabilitas menu.",
  },
  {
    navId: "nav-keuangan",
    navLabel: "Keuangan",
    title: "Kenali halaman Keuangan",
    body: "Lihat laporan laba rugi, arus kas, titik balik modal (BEP), dan komposisi biaya. Kamu juga bisa ekspor CSV atau mencetak laporan PDF.",
  },
  {
    navId: "nav-akses",
    navLabel: "Tim & Hak Akses",
    title: "Kenali halaman Tim & Hak Akses",
    body: "Buat akun kasir atau staf, atur izin fitur yang boleh mereka akses, dan kelola akun usaha.",
  },
  {
    navId: "nav-ai",
    navLabel: "AI Assistant",
    title: "Kenali halaman AI Assistant",
    body: "Tanya jawab seputar usaha berdasarkan data toko: menu paling menguntungkan, jam ramai, laba turun, simulasi kenaikan harga bahan, dan saran usaha.",
  },
  {
    navId: "nav-pengaturan",
    navLabel: "Pengaturan",
    title: "Kenali halaman Pengaturan",
    body: "Atur profil usaha, lokasi, preferensi hitung, biaya rutin, notifikasi, simulasi tutorial, serta backup dan impor data.",
  },
];

const STEPS: TourStep[] = [
  {
    target: '[data-tour="dashboard-header"]',
    title: "Selamat datang di Dashboard",
    body: "Di sini kamu bisa melihat ringkasan pendapatan, laba, jumlah transaksi, dan kondisi usaha. Gunakan tombol 7 Hari / 30 Hari untuk mengganti periode.",
  },
  {
    target: '[data-tour="topbar-search"]',
    title: "Pencarian cepat",
    body: "Cari menu, bahan baku, atau halaman dengan cepat. Tekan Enter untuk membuka hasil teratas.",
  },
  {
    target: '[data-tour="topbar-notif"]',
    title: "Notifikasi usaha",
    body: "Peringatan stok menipis, verifikasi nota, dan risiko defisit kas akan muncul di lonceng ini.",
  },
  {
    target: '[data-tour="dashboard-kpi"]',
    title: "Ringkasan angka penting",
    body: "Lima kartu ini menampilkan pendapatan, laba bersih, transaksi, porsi terjual, dan food cost aktual. Klik kartu untuk membuka detailnya.",
  },
  {
    target: '[data-tour="dashboard-setup"]',
    title: "Mulai dari langkah awal",
    body: "Klik “Susun Menu dengan Rekomendasi” untuk membuat menu pertama. Bahan dan takaran akan disarankan sesuai konteks usaha kamu.",
  },
  {
    target: '[data-tour="dashboard-add-menu"]',
    title: "Tambah menu kapan saja",
    body: "Tombol ini untuk menambahkan menu baru beserta resep, takaran bahan, dan harga jualnya.",
  },
  ...PAGE_TOURS.flatMap<TourStep>((page) => [
    {
      target: `[data-tour="${page.navId}"]`,
      title: `Buka ${page.navLabel}`,
      body: `Klik menu ${page.navLabel} di sidebar untuk membuka halamannya.`,
      advanceOnClick: true,
    },
    {
      target: "main h1",
      title: page.title,
      body: page.body,
    },
  ]),
  {
    target: '[data-tour="sidebar-readiness"]',
    title: "Kesiapan Usaha",
    body: "Ikuti daftar langkah ini untuk melengkapi data usaha. Persentase akan naik setiap tahap selesai.",
  },
];

export function AppTour({ workspaceKey }: { workspaceKey: string }) {
  const pathname = usePathname();
  const { hydrated, role, demo } = useData();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rectState, setRectState] = useState<{ stepIndex: number; value: TourRect | null } | null>(null);
  const [tooltipState, setTooltipState] = useState<{
    stepIndex: number;
    value: { left: number; top: number } | null;
  } | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const storageKey = useMemo(
    () => `racik-tour-v1:${workspaceKey.trim().toLowerCase()}`,
    [workspaceKey],
  );
  const canShow = hydrated && role === "owner" && pathname === "/dashboard";
  const step = STEPS[stepIndex];
  const rect = rectState?.stepIndex === stepIndex ? rectState.value : null;
  const tooltipPos = tooltipState?.stepIndex === stepIndex ? tooltipState.value : null;

  useEffect(() => {
    if (!open || !demo || stepIndex !== 4) return;
    if (!document.querySelector('[data-tour="dashboard-setup"]')) {
      setStepIndex(5);
    }
  }, [demo, open, stepIndex]);

  useEffect(() => {
    if (!canShow) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tour") !== "1") return;
    try {
      if (window.localStorage.getItem(storageKey) === "done") return;
    } catch {
      // Lanjutkan tur meski penyimpanan lokal tidak tersedia.
    }
    const timer = window.setTimeout(() => {
      setStepIndex(0);
      setOpen(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [canShow, storageKey]);

  useEffect(() => {
    function handleStart() {
      setStepIndex(0);
      setOpen(true);
    }
    window.addEventListener("racik:start-tour", handleStart);
    return () => window.removeEventListener("racik:start-tour", handleStart);
  }, []);

  const measure = useCallback(() => {
    if (!open || !step) return;
    if (!step.target) {
      setRectState({ stepIndex, value: null });
      return;
    }
    const target = resolveTourTarget(step.target);
    if (!target) {
      setRectState({ stepIndex, value: null });
      return;
    }
    const r = target.getBoundingClientRect();
    const visible =
      r.width > 0 &&
      r.height > 0 &&
      r.bottom > 0 &&
      r.right > 0 &&
      r.top < window.innerHeight &&
      r.left < window.innerWidth &&
      r.left > -40 &&
      r.right > 40;
    if (!visible) {
      setRectState({ stepIndex, value: null });
      return;
    }
    const pad = 6;
    setRectState({ stepIndex, value: {
      top: Math.max(0, r.top - pad),
      left: Math.max(0, r.left - pad),
      width: Math.min(window.innerWidth, r.width + pad * 2),
      height: Math.min(window.innerHeight, r.height + pad * 2),
    } });
  }, [open, step, stepIndex]);

  useEffect(() => {
    if (!open || !step) return;
    const mobileSidebarStep =
      (step.target.includes('data-tour="nav-') ||
        step.target === '[data-tour="sidebar-readiness"]') &&
      window.matchMedia("(max-width: 1023px)").matches;
    if (mobileSidebarStep) {
      window.dispatchEvent(new Event("racik:open-tour-sidebar"));
    }
    if (step.target) {
      const target = resolveTourTarget(step.target);
      if (target) {
        const r = target.getBoundingClientRect();
        const inView =
          r.top >= 0 &&
          r.bottom <= window.innerHeight &&
          r.left >= 0 &&
          r.right <= window.innerWidth;
        if (!inView) {
          target.scrollIntoView({ block: "center", behavior: "instant" });
        }
      }
    }
    const timer = window.setTimeout(() => {
      if (mobileSidebarStep && step.target) {
        resolveTourTarget(step.target)?.scrollIntoView({
          block: "center",
          behavior: "instant",
        });
      }
      measure();
    }, mobileSidebarStep ? 320 : 80);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step, stepIndex, measure, pathname]);

  useEffect(() => {
    if (!open || !step?.advanceOnClick) return;
    const target = resolveTourTarget(step.target);
    if (!target) return;
    function handleClick() {
      setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
    }
    target.addEventListener("click", handleClick);
    return () => target.removeEventListener("click", handleClick);
  }, [open, step, stepIndex, pathname]);

  useEffect(() => {
    if (!open) return;
    const el = tooltipRef.current;
    if (!el) return;
    const tw = el.offsetWidth;
    const th = el.offsetHeight;
    const margin = 12;
    if (window.innerWidth < 520) {
      const target = step?.target
        ? resolveTourTarget(step.target)
        : null;
      const targetRect = target?.getBoundingClientRect();
      const topCandidate = margin;
      const bottomCandidate = Math.max(
        margin,
        window.innerHeight - th - margin - 88,
      );
      let tooltipTop = bottomCandidate;
      if (targetRect) {
        const gapAbove = targetRect.top - (topCandidate + th);
        const gapBelow = bottomCandidate - (targetRect.bottom + margin);
        if (gapAbove >= 0 || gapBelow >= 0) {
          tooltipTop = gapAbove >= gapBelow ? topCandidate : bottomCandidate;
        } else {
          tooltipTop =
            Math.abs(gapAbove) <= Math.abs(gapBelow)
              ? topCandidate
              : bottomCandidate;
        }
      }
      setTooltipState({ stepIndex, value: {
        left: margin,
        top: tooltipTop,
      } });
      return;
    }
    if (!rect) {
      setTooltipState({ stepIndex, value: {
        left: Math.max(margin, (window.innerWidth - tw) / 2),
        top: Math.max(margin, (window.innerHeight - th) / 2),
      } });
      return;
    }
    if (rect.left < 100 && rect.width < 300) {
      const left = Math.max(
        margin,
        Math.min(rect.left + rect.width + 14, window.innerWidth - tw - margin),
      );
      const top = Math.max(
        margin,
        Math.min(rect.top, window.innerHeight - th - margin),
      );
      setTooltipState({ stepIndex, value: { left, top } });
      return;
    }
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - tw - margin));
    let top = rect.top + rect.height + 14;
    if (top + th > window.innerHeight - margin) {
      top = rect.top - th - 14;
    }
    if (top < margin) {
      top = Math.max(
        margin,
        Math.min(window.innerHeight - th - margin, rect.top + rect.height + 14),
      );
    }
    setTooltipState({ stepIndex, value: { left, top } });
  }, [open, rect, stepIndex]);

  function finish() {
    try {
      window.localStorage.setItem(storageKey, "done");
    } catch {
      // Tour tetap ditutup meski penyimpanan lokal tidak tersedia.
    }
    if (window.location.search.includes("tour=1")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("tour");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    setOpen(false);
  }

  function next() {
    if (step?.advanceOnClick && rect) return;
    if (stepIndex >= STEPS.length - 1) {
      finish();
      return;
    }
    setStepIndex((index) => index + 1);
  }

  function prev() {
    setStepIndex((index) => Math.max(0, index - 1));
  }

  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        finish();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prev();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  if (!open || !step) return null;

  const requireClick = Boolean(step.advanceOnClick && rect);
  const progressPct = ((stepIndex + 1) / STEPS.length) * 100;

  return (
    <>
      {rect ? (
        <>
          <div
            className="fixed z-[100] bg-[#1c1410]/55"
            style={{ top: 0, left: 0, right: 0, height: rect.top }}
          />
          <div
            className="fixed z-[100] bg-[#1c1410]/55"
            style={{ top: rect.top + rect.height, left: 0, right: 0, bottom: 0 }}
          />
          <div
            className="fixed z-[100] bg-[#1c1410]/55"
            style={{
              top: rect.top,
              left: 0,
              width: rect.left,
              height: rect.height,
            }}
          />
          <div
            className="fixed z-[100] bg-[#1c1410]/55"
            style={{
              top: rect.top,
              left: rect.left + rect.width,
              right: 0,
              height: rect.height,
            }}
          />
          <div
            className="pointer-events-none fixed z-[101] rounded-xl border-2 border-brand shadow-[0_0_0_4px_rgba(234,88,12,0.25)]"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            }}
          />
          {!requireClick ? (
            <div
              className="fixed z-[101] cursor-default"
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
            />
          ) : null}
        </>
      ) : (
        <div className="fixed inset-0 z-[100] bg-[#1c1410]/55" />
      )}

      <div
        ref={tooltipRef}
        role="dialog"
        aria-modal="true"
        aria-label="Tur pengenalan Raciku"
        style={{
          left: tooltipPos?.left ?? 0,
          top: tooltipPos?.top ?? 0,
          visibility: tooltipPos ? "visible" : "hidden",
        }}
        className="fixed z-[102] max-h-[calc(100dvh-24px)] w-[min(340px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-[0_28px_60px_-20px_rgba(28,20,16,0.5)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-brand-tint px-2.5 py-1 text-[12px] font-extrabold uppercase tracking-wide text-brand-deep">
            Langkah {stepIndex + 1} dari {STEPS.length}
          </span>
          <button
            type="button"
            onClick={finish}
            className="min-h-[32px] shrink-0 rounded-lg px-2 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint hover:text-ink"
          >
            Lewati
          </button>
        </div>

        <h2 className="mt-2 text-[15px] font-extrabold leading-snug text-ink">
          {step.title}
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-[#6b5a50]">
          {step.body}
        </p>

        {requireClick ? (
          <p className="mt-3 rounded-lg bg-brand-tint px-3 py-2 text-[12px] font-semibold leading-snug text-brand-deep">
            Klik menu yang disorot untuk membuka halamannya dan lanjut ke
            panduan berikutnya.
          </p>
        ) : null}

        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={prev}
            disabled={stepIndex === 0}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-line bg-white px-3 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-[#fdfaf8] hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft size={13} />
            Kembali
          </button>

          {requireClick ? (
            <span className="ml-auto text-[12px] font-semibold text-[#9b897d]">
              Menunggu klik
            </span>
          ) : (
            <button
              type="button"
              onClick={next}
              className="ml-auto inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-brand px-3.5 text-[12px] font-bold text-white transition hover:bg-brand-deep active:scale-[0.99]"
            >
              {stepIndex === STEPS.length - 1 ? "Selesai" : "Lanjut"}
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
