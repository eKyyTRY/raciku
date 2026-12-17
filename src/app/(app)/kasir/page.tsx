"use client";

import { LocalizedNumberInput } from "@/components/localized-number-input";

import { CASHIER_VOID_WINDOW_MS, saleVoidError } from "@/lib/security/rbac";
import { useConfirm } from "@/components/confirmation-modal";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  History,
  Pencil,
  Lock,
  Plus,
  Printer,
  SlidersHorizontal,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Trash,
  WifiOff,
  X,
} from "lucide-react";
import {
  CloseStoreModal,
  OpenStoreModal,
  SessionSummaryModal,
} from "@/components/store-session-modals";
import { nextShiftNumberForDate } from "@/lib/store-sessions";
import { marginPercent } from "@/lib/calc";
import { calculateRecipeYieldUsage, saleUsage } from "@/lib/engines";
import { useData } from "@/lib/store";
import { printSaleReceipt } from "@/lib/receipt";
import { MenuImage } from "@/components/menu-image";
import {
  cn,
  makeKey,
  jakartaDateKey,
  jakartaDateLabel,
  jakartaTimeLabel,
  rupiah,
} from "@/lib/utils";
import type {
  MenuItem,
  PaymentMethod,
  SaleRecord,
  StoreSession,
} from "@/types/racik";

import { groupsFor, modifierText, putLine, quickOrder, type CartLine } from "@/lib/modifiers";
import { OrderItemDialog } from "./order-item-dialog";
import { QuantityStepper } from "./quantity-stepper";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

const DEFAULT_CHANNELS = ["Dine in", "Take away", "Ojol"];
const PAYMENTS: PaymentMethod[] = ["QRIS", "Tunai", "Kartu", "Transfer"];
const MDR_PRESETS = [0, 0.7, 1.5, 20];

export default function KasirPage() {
  const {
    snapshot,
    hydrated,
    menus,
    ingredients,
    recipes,
    sales,
    stockMovements,
    settings,
    role,
    permissions,
    storeSessions,
    activeStoreSession,
    openStore,
    closeStore,
    recordSale,
    voidSale,
    offlineQueue,
    syncQueue,
  } = useData();

  const [openStoreModalOpen, setOpenStoreModalOpen] = useState(false);
  const [closeStoreModalOpen, setCloseStoreModalOpen] = useState(false);
  const [summarySession, setSummarySession] = useState<StoreSession | null>(null);
  const canOperateShift = role === "owner" || permissions.posCheckout;
  const activeSessionSaleCount = useMemo(() => {
    if (!activeStoreSession) return 0;
    return sales.filter(
      (s) =>
        s.sessionId === activeStoreSession.id &&
        s.status !== "voided" &&
        !s.voidedAt,
    ).length;
  }, [sales, activeStoreSession]);
  const nextShiftNum = useMemo(
    () => nextShiftNumberForDate(storeSessions, jakartaDateKey(new Date())),
    [storeSessions],
  );

  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customizing, setCustomizing] = useState<{ menu: MenuItem; line?: CartLine } | null>(null);
  const groupsByMenu = useMemo(() => new Map(menus.map(menu => [
    menu.id, groupsFor(snapshot.modifierGroups ?? [], menu),
  ])), [menus, snapshot.modifierGroups]);
  const channelOptions =
    settings.salesModel.length > 0 ? settings.salesModel : DEFAULT_CHANNELS;
  const [channel, setChannel] = useState("");
  const effectiveChannel = channelOptions.includes(channel)
    ? channel
    : channelOptions[0];
  const [payment, setPayment] = useState<PaymentMethod>("QRIS");
  const [mdrOverride, setMdrOverride] = useState<string | null>(null);
  const [discountMode, setDiscountMode] = useState<"nominal" | "persen">(
    "nominal",
  );
  const [discountValue, setDiscountValue] = useState("");
  const [lastSale, setLastSale] = useState<SaleRecord | null>(null);
  const [recentOpen, setRecentOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const online = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  useEffect(() => {
    const goOnline = () => {
      setNotice("Koneksi kembali. Antrean akan disinkronkan.");
    };
    const goOffline = () => {
      setNotice("Mode offline aktif. Transaksi masuk antrean.");
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (!online || offlineQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      syncQueue();
      setNotice("Antrean offline tersinkron.");
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [online, offlineQueue.length, syncQueue]);

  useEffect(() => {
    if (!recentOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setRecentOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [recentOpen]);

  const suggestedMdrPct = useMemo(() => {
    if (effectiveChannel === "Ojol") {
      return settings.defaultChannelMdr.Ojol ?? 0;
    }
    const chMdr = settings.defaultChannelMdr[effectiveChannel];
    if (typeof chMdr === "number" && chMdr > 0) return chMdr;
    return settings.defaultChannelMdr[payment] ?? 0;
  }, [effectiveChannel, payment, settings.defaultChannelMdr]);

  const effectiveMdrPct = useMemo(() => {
    if (mdrOverride === null) return suggestedMdrPct;
    const parsed = Number(mdrOverride);
    if (!Number.isFinite(parsed)) return 0;
    return Math.min(100, Math.max(0, parsed));
  }, [mdrOverride, suggestedMdrPct]);

  const ingredientMap = useMemo(
    () => new Map(ingredients.map((ing) => [ing.id, ing])),
    [ingredients],
  );

  const menuLowStockFlags = useMemo(() => {
    const flags = new Map<string, boolean>();
    for (const menu of menus) {
      const recipe = recipes[menu.id];
      if (!recipe) continue;
      const lacksStock = recipe.lines.some((line) => {
        const ing = ingredientMap.get(line.ingredientId);
        if (!ing) return false;
        const need = calculateRecipeYieldUsage(line.qty, recipe.yieldPct);
        return ing.currentStock < need;
      });
      if (lacksStock) flags.set(menu.id, true);
    }
    return flags;
  }, [menus, recipes, ingredientMap]);

  const cartMinusIngredients = useMemo(() => {
    const totalNeeded = new Map<string, number>();
    for (const item of cart) {
      for (const line of saleUsage(recipes[item.menuId], item.modifiers)) {
        const qty = line.qty * item.qty;
        totalNeeded.set(
          line.ingredientId,
          (totalNeeded.get(line.ingredientId) ?? 0) + qty,
        );
      }
    }

    const lacking: string[] = [];
    for (const [ingId, need] of totalNeeded.entries()) {
      const ing = ingredientMap.get(ingId);
      if (ing && ing.currentStock < need) {
        lacking.push(ing.name);
      }
    }
    return lacking;
  }, [cart, recipes, ingredientMap]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return menus.filter((menu) => {
      if (menu.status === "Nonaktif") return false;
      const matchesCategory =
        category === "Semua" || menu.category === category;
      const matchesQuery =
        !needle ||
        menu.name.toLowerCase().includes(needle) ||
        menu.category.toLowerCase().includes(needle);
      return matchesCategory && matchesQuery;
    });
  }, [menus, query, category]);

  const recentSalesList = useMemo(() => {
    return [...sales]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, 25);
  }, [sales]);

  useEffect(() => {
    if (role === "owner" || !permissions.posVoidRecent) return;
    const visible = recentOpen ? recentSalesList : lastSale ? [lastSale] : [];
    const deadlines = visible
      .filter((sale) => !saleVoidError(sale, role, permissions.posVoidRecent, nowMs))
      .map((sale) => Date.parse(sale.occurredAt) + CASHIER_VOID_WINDOW_MS + 1);
    if (!deadlines.length) return;
    const timer = window.setTimeout(() => setNowMs(Date.now()), Math.min(...deadlines) - Date.now());
    return () => window.clearTimeout(timer);
  }, [role, permissions.posVoidRecent, recentOpen, recentSalesList, lastSale, nowMs]);

  const cartLines = cart.flatMap(item => {
    const menu = menus.find(entry => entry.id === item.menuId);
    return menu ? [{ ...item, menu }] : [];
  });

  const subtotal = cartLines.reduce(
    (total, line) => total + line.unitPrice * line.qty,
    0,
  );
  const itemCount = cart.reduce((total, item) => total + item.qty, 0);
  const discountAmount = Math.min(
    subtotal,
    Math.max(
      0,
      Math.round(
        discountMode === "persen"
          ? (subtotal * (Number(discountValue) || 0)) / 100
          : Number(discountValue) || 0,
      ),
    ),
  );
  const total = subtotal - discountAmount;
  const mdrAmount = Math.round((total * effectiveMdrPct) / 100);
  const netCashIn = total - mdrAmount;

  function saveItem(line: CartLine, split = false) {
    const sourceId = split ? customizing?.line?.id : undefined;
    setCart(current => {
      const remaining = sourceId
        ? current.map(item => item.id === sourceId ? { ...item, qty: item.qty - 1 } : item)
        : current;
      return putLine(remaining, line);
    });
    setLastSale(null);
    setError("");
    setCustomizing(null);
  }

  function setQty(id: string, qty: number) {
    if (!qty) return removeItem(id);
    setCart(current => current.map(item => item.id === id ? { ...item, qty } : item));
  }

  function removeItem(id: string) {
    setCart(current => current.filter(item => item.id !== id));
  }

  async function checkout() {
    if (cart.length === 0) return;
    const shortage = cartMinusIngredients.length > 0;
    if (!await confirm({
      title: shortage ? "Lanjutkan dengan stok minus?" : "Catat pembayaran?",
      description: [
        `${itemCount} item · ${effectiveChannel} · ${payment}`,
        shortage && `Stok ${cartMinusIngredients.join(", ")} kurang. Pemilik perlu memeriksa stok setelah transaksi.`,
        !online && "Transaksi akan masuk antrean offline.",
      ].filter(Boolean).join("\n"),
      action: `Bayar ${rupiah(total)}`,
      tone: shortage ? "warning" : "default",
    })) return;
    setError("");
    const result = recordSale(
      {
        items: cart.map((item) => ({
          menuId: item.menuId,
          expectedPrice: item.unitPrice,
          modifiers: item.modifiers,
          qty: item.qty,
          note: item.note.trim() || undefined,
        })),
        channel: effectiveChannel,
        paymentMethod: payment,
        mdrPct: effectiveMdrPct,
        discount: discountAmount,
        idempotencyKey: makeKey(),
      },
      { offline: !online },
    );

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setLastSale(result.sale);
    setNowMs(Date.now());
    setCart([]);
    setDiscountValue("");
    setMdrOverride(null);
    setNotice(
      result.sale.negativeStockTriggered
        ? "Transaksi tersimpan. Bahan stok minus masuk antrean verifikasi."
        : online
          ? "Transaksi tersimpan."
          : "Transaksi tersimpan di antrean offline.",
    );
  }

  async function handleVoidSale(sale: SaleRecord) {
    if (!await confirm({
      title: "Batalkan transaksi?",
      description: `${rupiah(sale.total)} · ${sale.paymentMethod} · ${jakartaTimeLabel(sale.occurredAt)}\nStok bahan akan dikembalikan dan jurnal pembalik akan dicatat.`,
      tone: "danger",
      action: "Batalkan transaksi",
    })) return;
    const saleId = sale.id;
    const result = voidSale(saleId);
    if (!result.ok) {
      setRecentOpen(false);
      setNowMs(Date.now());
      setError(result.error);
      return;
    }
    if (lastSale?.id === saleId) {
      setLastSale(null);
    }
    setError("");
    setNotice("Transaksi dibatalkan. Stok & jurnal pembalik tercatat.");
  }

  function handlePrintReceipt(sale: SaleRecord) {
    if (!printSaleReceipt(sale, settings)) {
      setError("Jendela cetak diblokir browser. Izinkan pop-up untuk mencetak struk.");
    }
  }

  function voidError(sale: SaleRecord) {
    return saleVoidError(sale, role, permissions.posVoidRecent, nowMs);
  }

  if (!hydrated) return <p role="status" className="py-8 text-sm text-muted">Memuat menu kasir…</p>;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Kasir
          </h1>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            Transaksi tetap berjalan meski stok tercatat habis; selisihnya otomatis ditandai untuk dicek nanti.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-white/80 px-3.5 text-[12px] font-semibold text-[#6b5a50]">
            <ReceiptText size={14} className="text-brand" />
            <span className="tabular">{itemCount}</span> item di pesanan
          </div>

          <button
            type="button"
            onClick={() => {
              setNowMs(Date.now());
              setRecentOpen(true);
            }}
            className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[12px] font-bold text-ink transition hover:bg-brand-tint"
          >
            <History size={14} className="text-brand" />
            Transaksi Terbaru ({recentSalesList.length})
          </button>
        </div>
      </div>

      {/* Store Open/Close Status Bar */}
      {activeStoreSession ? (
        <section
          data-store-session-bar
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-700 text-white">
              <Store size={16} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-emerald-950">
                Toko Buka · Shift {activeStoreSession.shiftNumber}
              </p>
              <p className="text-[12px] text-emerald-900/80">
                Dibuka {jakartaTimeLabel(activeStoreSession.openedAt)} oleh{" "}
                {activeStoreSession.openedByName} ·{" "}
                <span className="tabular font-semibold">
                  {activeSessionSaleCount} transaksi
                </span>{" "}
                di sesi ini
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/laporan#riwayat-sesi"
              className="inline-flex min-h-[40px] items-center rounded-full border border-emerald-300 bg-white px-3.5 text-[12px] font-semibold text-emerald-900 transition hover:bg-emerald-50"
            >
              Riwayat Sesi
            </Link>
            {canOperateShift ? (
              <button
                type="button"
                onClick={() => setCloseStoreModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <Lock size={13} aria-hidden="true" />
                Tutup Toko
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <section
          data-store-session-bar
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-800 text-white">
              <Lock size={17} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13.5px] font-extrabold text-amber-950">
                Toko sedang tutup
              </p>
              <p className="text-[12px] text-amber-900/85">
                Buka toko dan konfirmasi stok awal dulu agar kasir siap menerima transaksi.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/laporan#riwayat-sesi"
              className="inline-flex min-h-[44px] items-center rounded-full border border-amber-300 bg-white px-4 text-[12px] font-semibold text-amber-950 transition hover:bg-amber-100/70"
            >
              Riwayat Sesi
            </Link>
            {canOperateShift ? (
              <button
                type="button"
                onClick={() => setOpenStoreModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-deep px-5 text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12]"
              >
                <Store size={15} aria-hidden="true" />
                Buka Toko
              </button>
            ) : null}
          </div>
        </section>
      )}

      {!online || offlineQueue.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12px] font-semibold text-amber-800">
          <WifiOff size={14} />
          {!online
            ? "Mode offline. Transaksi disimpan di antrean perangkat ini."
            : `${offlineQueue.length} transaksi menunggu sinkronisasi…`}
          {online && offlineQueue.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                syncQueue();
                setNotice("Antrean offline tersinkron.");
              }}
              className="ml-auto rounded-full bg-amber-800 px-3 py-1.5 text-[12px] font-bold text-white"
            >
              Sinkronkan sekarang
            </button>
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[12px] font-semibold text-emerald-700">
          {notice}
        </p>
      ) : null}

      {error ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-[12px] font-semibold text-rose-600">
          <span className="flex-1">{error}</span>
        </div>
      ) : null}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.45fr_0.85fr]">
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9b897d]"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari menu..."
                aria-label="Cari menu kasir"
                className="h-11 w-full rounded-full border border-line bg-brand-tint/60 pl-10 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                "Semua",
                ...new Set(menus.map((menu) => menu.category)),
              ].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={cn(
                    "min-h-[38px] rounded-full px-3 py-1.5 text-[12px] font-bold transition",
                    category === item
                      ? "bg-brand-deep text-white"
                      : "bg-brand-tint text-[#6b5a50] hover:bg-brand-soft",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-muted">
            Tekan kartu untuk detail dan catatan, atau tombol + untuk tambah cepat.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {filtered.map((menu) => {
              const inCart = cart.reduce((sum, item) => sum + (item.menuId === menu.id ? item.qty : 0), 0);
              const groups = groupsByMenu.get(menu.id) ?? [];
              const quick = quickOrder(menu, groups);
              const openDetails = () => setCustomizing({ menu });
              const action = quick ? "Tambah cepat" : "Pilih variasi";
              const ActionIcon = quick ? Plus : SlidersHorizontal;
              return (
                <div key={menu.id} className="relative min-w-0 rounded-2xl border border-line bg-white transition-shadow hover:border-[#f5c9a8] hover:shadow-md">
                  <button
                    type="button"
                    aria-label={"Detail " + menu.name}
                    aria-haspopup="dialog"
                    onClick={openDetails}
                    className="flex h-full w-full flex-col items-start rounded-2xl p-2 text-left focus-visible:outline-2 focus-visible:outline-brand-deep min-[360px]:p-3"
                  >
                    <span className="relative">
                      <MenuImage
                        imageData={menu.imageData}
                        emoji={menu.emoji}
                        tint={menu.tint}
                        className="h-11 w-11 rounded-xl text-[21px]"
                      />
                      {inCart > 0 && (
                        <span className="tabular absolute -right-2 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-deep px-1 text-xs font-bold text-white ring-2 ring-white">
                          {inCart}
                        </span>
                      )}
                    </span>
                    <span className="mt-2 line-clamp-2 min-h-8 wrap-anywhere text-xs font-bold leading-4 text-ink">
                      {menu.name}
                    </span>
                    <span className="mt-1.5 flex w-full flex-wrap items-center justify-between gap-x-1.5 text-xs tabular">
                      <span className="font-extrabold text-brand-deep">{rupiah(menu.price)}</span>
                      <span className="font-semibold text-muted">{Math.round(marginPercent(menu.price, menu.hpp))}%</span>
                    </span>
                    {groups.length > 0 && (
                      <span className="mt-1 text-xs font-semibold text-muted">{quick ? "Ada variasi" : action}</span>
                    )}
                    {menuLowStockFlags.get(menu.id) && (
                      <span className="mt-1.5 rounded-xl bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800">
                        Stok minus — verifikasi
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={action + " " + menu.name}
                    aria-haspopup={quick ? undefined : "dialog"}
                    title={action}
                    onClick={quick ? () => saveItem({ ...quick, id: makeKey("baris") }) : openDetails}
                    className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-brand-deep focus-visible:outline-2 focus-visible:outline-brand-deep min-[360px]:right-2 min-[360px]:top-2"
                  >
                    <span className="grid size-9 place-items-center rounded-full border border-line bg-brand-tint transition-colors hover:bg-brand-soft active:bg-brand-soft">
                      <ActionIcon size={18} aria-hidden />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="py-14 text-center text-[12px] text-muted">
              {menus.length === 0 ? (
                <>
                  Belum ada menu untuk dijual.{" "}
                  <Link href="/menu" className="font-bold text-brand">
                    Tambah menu dulu
                  </Link>
                  .
                </>
              ) : (
                "Menu tidak ditemukan atau sedang nonaktif."
              )}
            </div>
          ) : null}
        </section>

        <aside className="card p-5 xl:sticky xl:top-6">
          {lastSale ? (
            <div className="grid min-h-[420px] place-items-center text-center">
              <div className="w-full">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                  <Check size={26} />
                </div>
                <h2 className="mt-4 text-[16px] font-extrabold text-ink">
                  Pembayaran berhasil
                </h2>
                <p className="mt-1 text-[12px] text-muted">
                  {lastSale.items.reduce((sum, item) => sum + item.qty, 0)}{" "}
                  item · {lastSale.channel} · {lastSale.paymentMethod}
                </p>
                {lastSale.discount > 0 ? (
                  <p className="mt-1 text-[12px] text-muted">
                    Diskon {rupiah(lastSale.discount)} · subtotal{" "}
                    {rupiah(lastSale.subtotal)}
                  </p>
                ) : null}
                <p className="tabular mt-3 text-[28px] font-extrabold text-brand">
                  {rupiah(lastSale.total)}
                </p>
                {lastSale.mdrAmount > 0 ? (
                  <p className="tabular mt-1 text-[12px] text-muted">
                    MDR {lastSale.mdrPct}% (−{rupiah(lastSale.mdrAmount)}) · Kas bersih{" "}
                    <b className="text-ink">{rupiah(lastSale.netCashIn)}</b>
                  </p>
                ) : null}
                {lastSale.negativeStockTriggered ? (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800">
                    Stok minus — masuk antrean verifikasi nota/opname.{" "}
                    <Link href="/stok" className="underline">
                      Lihat di Stok
                    </Link>
                  </div>
                ) : null}
                {!online ? (
                  <p className="mt-2 text-[12px] font-semibold text-amber-700">
                    Masuk antrean offline — tersinkron saat online.
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(lastSale)}
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-[12px] font-bold text-ink transition hover:bg-brand-tint"
                >
                  <Printer size={14} />
                  Cetak struk / Simpan PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLastSale(null);
                    setError("");
                  }}
                  className="mt-5 h-11 w-full rounded-full bg-brand-deep px-5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
                >
                  Transaksi Baru
                </button>
                {!voidError(lastSale) ? (
                  <button
                    type="button"
                    onClick={() => handleVoidSale(lastSale)}
                    className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 text-[12px] font-semibold text-[#8a7a6e] hover:text-rose-600"
                  >
                    <RotateCcw size={12} />
                    Batalkan transaksi (Void)
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#8a7a6e]">
                    Pesanan saat ini
                  </p>
                  <h2 className="mt-1 text-[17px] font-extrabold text-ink">
                    {itemCount > 0 ? `${itemCount} item` : "Belum ada item"}
                  </h2>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-tint text-brand">
                  <ShoppingBag size={18} />
                </span>
              </div>

              <div className="mt-4 max-h-[280px] space-y-2 overflow-y-auto">
                {cartLines.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                    <p className="text-[12px] font-semibold text-[#6b5a50]">
                      Pilih menu di daftar
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      Item pesanan akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  cartLines.map((line) => (
                    <div
                      key={line.id}
                      className="rounded-2xl bg-brand-tint/60 p-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <MenuImage
                          imageData={line.menu.imageData}
                          emoji={line.menu.emoji}
                          tint={line.menu.tint}
                          className="h-9 w-9 rounded-xl text-[16px]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-bold text-ink">
                            {line.menu.name}
                          </p>
                          <p className="tabular mt-0.5 text-[12px] text-muted">
                            {rupiah(line.unitPrice)} × {line.qty}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(line.id)}
                          aria-label={`Hapus ${line.menu.name}`}
                          className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-[#8a7a6e] hover:bg-white hover:text-rose-600"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                      {line.modifiers.length > 0 && (
                        <p className="mt-2 wrap-anywhere text-xs leading-relaxed text-muted">{modifierText(line.modifiers)}</p>
                      )}
                      {line.note && <p className="mt-1 wrap-anywhere text-xs text-muted">Catatan: {line.note}</p>}
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => setCustomizing({ menu: line.menu, line })}
                        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-brand transition hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-brand-deep"
                      >
                        <Pencil size={13} aria-hidden /> Ubah pesanan
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <QuantityStepper name={line.menu.name} qty={line.qty} onChange={qty => setQty(line.id, qty)} />
                        <p className="tabular ml-auto text-[12px] font-extrabold text-ink">
                          {rupiah(line.unitPrice * line.qty)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cartMinusIngredients.length > 0 ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>
                    Stok sistem kurang ({cartMinusIngredients.slice(0, 2).join(", ")}
                    {cartMinusIngredients.length > 2 ? ", dll." : ""}) — Stok minus akan diverifikasi Pemilik.
                  </span>
                </div>
              ) : null}

              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="text-[12.5px] font-semibold text-ink">
                    Saluran jualan
                  </span>
                  <div className="relative mt-1">
                    <select
                      value={effectiveChannel}
                      onChange={(event) => {
                        setChannel(event.target.value);
                        setMdrOverride(null);
                      }}
                      className="h-10 w-full appearance-none rounded-xl border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none"
                    >
                      {channelOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={13}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#8a7a6e]"
                    />
                  </div>
                </label>

                <div>
                  <span className="text-[12.5px] font-semibold text-ink">
                    Metode bayar
                  </span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {PAYMENTS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setPayment(item);
                          setMdrOverride(null);
                        }}
                        className={cn(
                          "min-h-[44px] rounded-xl text-[12px] font-bold transition",
                          payment === item
                            ? "bg-brand-deep text-white"
                            : "border border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                        )}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-ink">
                      Potongan aplikasi / MDR (%)
                    </span>
                    <span className="text-[12px] text-muted">
                      Opsional (bawaan {suggestedMdrPct}%)
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {MDR_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setMdrOverride(String(preset))}
                        className={cn(
                          "tabular min-h-[44px] min-w-[44px] rounded-full border px-3 text-[12px] font-bold transition",
                          effectiveMdrPct === preset
                            ? "border-brand bg-brand-tint text-brand-deep"
                            : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                        )}
                      >
                        {preset}%
                      </button>
                    ))}
                    <LocalizedNumberInput
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={mdrOverride ?? String(suggestedMdrPct)}
                      onChange={(event) => setMdrOverride(event.target.value)}
                      aria-label="Persentase MDR channel"
                      className="tabular h-11 w-16 rounded-xl border border-line bg-white px-2 text-right text-[12px] font-bold text-ink outline-none focus:border-[#f5c9a8]"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-[12.5px] font-semibold text-ink">
                    Diskon
                  </span>
                  <div className="mt-1 flex gap-1.5">
                    <select
                      value={discountMode}
                      onChange={(event) =>
                        setDiscountMode(event.target.value as "nominal" | "persen")
                      }
                      aria-label="Tipe diskon"
                      className="h-9 w-[88px] rounded-xl border border-line bg-white px-2 text-[12px] font-semibold text-ink outline-none"
                    >
                      <option value="nominal">Rp</option>
                      <option value="persen">%</option>
                    </select>
                    <LocalizedNumberInput
                      inputMode="numeric"
                      value={discountValue}
                      onChange={(event) =>
                        setDiscountValue(
                          event.target.value.replace(/[^\d]/g, ""),
                        )
                      }
                      placeholder="0"
                      aria-label="Nominal atau persen diskon"
                      className="tabular h-9 flex-1 rounded-xl border border-line bg-white px-2.5 text-right text-[12px] font-semibold text-ink outline-none focus:border-[#f5c9a8]"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-line pt-3">
                <div className="flex items-center justify-between text-[12px] text-muted">
                  <span>Subtotal</span>
                  <span className="tabular font-semibold text-ink">
                    {rupiah(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 ? (
                  <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
                    <span>Diskon</span>
                    <span className="tabular font-semibold text-rose-600">
                      −{rupiah(discountAmount)}
                    </span>
                  </div>
                ) : null}
                <div className="mt-1.5 flex items-center justify-between text-[15px] font-extrabold">
                  <span>Total tagihan</span>
                  <span className="tabular text-brand">{rupiah(total)}</span>
                </div>
                {mdrAmount > 0 ? (
                  <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
                    <span>MDR {effectiveMdrPct}% · Kas masuk</span>
                    <span className="tabular font-bold text-ink">
                      {rupiah(netCashIn)}
                    </span>
                  </div>
                ) : null}
              </div>

              {activeStoreSession ? (
                <button
                  type="button"
                  onClick={checkout}
                  disabled={cart.length === 0}
                  className="mt-4 h-12 w-full rounded-full bg-brand-deep text-[12.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Bayar {total > 0 ? rupiah(total) : ""}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => canOperateShift && setOpenStoreModalOpen(true)}
                  disabled={!canOperateShift}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 text-[12.5px] font-bold text-amber-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Lock size={14} aria-hidden="true" />
                  Buka toko dulu untuk membayar
                </button>
              )}
              <p className="mt-2 text-center text-[12px] text-muted">
                Stok bahan otomatis berkurang sesuai takaran resep.
              </p>
            </>
          )}
        </aside>
      </div>

      {customizing && (
        <OrderItemDialog
          {...customizing}
          groups={groupsByMenu.get(customizing.menu.id) ?? []}
          close={() => setCustomizing(null)}
          save={saveItem}
        />
      )}

      {/* Open Store Modal (Quick Stock Confirmation) */}
      {openStoreModalOpen ? (
        <OpenStoreModal
          ingredients={ingredients}
          nextShiftNumber={nextShiftNum}
          onClose={() => setOpenStoreModalOpen(false)}
          onConfirm={({ openingNote, flaggedIngredientIds }) => {
            const res = openStore({ openingNote, flaggedIngredientIds });
            if (!res.ok) {
              setError(res.error);
              return;
            }
            setOpenStoreModalOpen(false);
            setError("");
            setNotice(
              `Toko dibuka (Shift ${res.data.shiftNumber}). Stok awal tersimpan di catatan sesi.`,
            );
          }}
        />
      ) : null}

      {/* Close Store Confirmation Modal */}
      {closeStoreModalOpen && activeStoreSession ? (
        <CloseStoreModal
          session={activeStoreSession}
          sales={sales}
          ingredients={ingredients}
          movements={stockMovements}
          onClose={() => setCloseStoreModalOpen(false)}
          onConfirm={(closingNote) => {
            const res = closeStore({ closingNote });
            if (!res.ok) {
              setError(res.error);
              return;
            }
            setCloseStoreModalOpen(false);
            setSummarySession(res.data);
            setError("");
            setNotice(`Toko ditutup (Shift ${res.data.shiftNumber}). Ringkasan sesi tersimpan.`);
          }}
        />
      ) : null}

      {/* Session Summary Modal (shown right after closing) */}
      {summarySession ? (
        <SessionSummaryModal
          session={summarySession}
          sales={sales}
          ingredients={ingredients}
          movements={stockMovements}
          isOwner={role === "owner"}
          onClose={() => setSummarySession(null)}
        />
      ) : null}

      {/* Transaksi Terbaru Drawer */}
      {recentOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="recent-sales-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setRecentOpen(false);
          }}
          className="fixed inset-0 z-[60] flex justify-end bg-brand-deep/35 backdrop-blur-sm"
        >
          <div className="flex h-full w-full max-w-[440px] flex-col bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2
                  id="recent-sales-title"
                  className="text-[17px] font-extrabold text-ink"
                >
                  Transaksi Terbaru
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  {role === "owner"
                    ? "Akun Admin / Pemilik: dapat membatalkan (Void) transaksi kapan saja."
                    : permissions.posVoidRecent
                      ? "Akun Kasir: dapat Void transaksi dalam 5 menit terakhir."
                      : "Akun Kasir: izin Void transaksi dinonaktifkan oleh Admin."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecentOpen(false)}
                aria-label="Tutup daftar transaksi"
                className="grid h-11 w-11 place-items-center rounded-full bg-brand-tint text-[#6b5a50]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {recentSalesList.length === 0 ? (
                <p className="py-12 text-center text-[12px] text-muted">
                  Belum ada transaksi tercatat.
                </p>
              ) : (
                recentSalesList.map((sale) => {
                  const voided = sale.status === "voided" || Boolean(sale.voidedAt);
                  const reason = voidError(sale);
                  return (
                    <div
                      key={sale.id}
                      className={cn(
                        "rounded-2xl border p-3.5",
                        voided
                          ? "border-line/70 bg-stone-50/70 opacity-75"
                          : "border-line bg-white",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular text-[12px] font-bold text-ink">
                              {jakartaTimeLabel(sale.occurredAt)}
                            </span>
                            <span className="text-[12px] text-muted">
                              · {jakartaDateLabel(sale.occurredAt)}
                            </span>
                            {voided ? (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[12px] font-bold text-rose-600">
                                Dibatalkan
                              </span>
                            ) : sale.negativeStockTriggered ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[12px] font-bold text-amber-800">
                                Stok minus
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-[12px] font-medium text-[#6b5a50]">
                            {sale.channel} · {sale.paymentMethod}
                            {sale.mdrAmount > 0
                              ? ` · MDR ${rupiah(sale.mdrAmount)}`
                              : ""}
                          </p>
                        </div>
                        <p className="tabular text-[13px] font-extrabold text-ink">
                          {rupiah(sale.total)}
                        </p>
                      </div>

                      <p className="mt-2 text-[12px] text-muted">
                        {sale.items
                          .map(i => [i.qty + "× " + i.name, modifierText(i.modifiers), i.note].filter(Boolean).join(" · "))
                          .join(", ")}
                      </p>

                      <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handlePrintReceipt(sale)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line px-4 text-[12px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
                        >
                          <Printer size={13} />
                          Cetak Struk
                        </button>
                        {!voided && !reason ? (
                          <button
                            type="button"
                            onClick={() => handleVoidSale(sale)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 text-[12px] font-bold text-rose-700 transition hover:bg-rose-100"
                          >
                            <RotateCcw size={13} />
                            Void Transaksi
                          </button>
                        ) : !voided ? (
                          <span className="text-[12px] font-medium text-[#9b897d]">
                            {reason}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
