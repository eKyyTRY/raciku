"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash,
  WifiOff,
} from "lucide-react";
import {
  menuMargin,
  type MenuItem,
  type SaleRecord,
} from "@/lib/data";
import { useData } from "@/lib/store";
import { cn, rupiah } from "@/lib/utils";

type CartItem = { menuId: string; qty: number; note: string };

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

const defaultChannels = ["Dine in", "Take away", "Ojol"];
const payments = ["QRIS", "Tunai", "Kartu"];

function makeKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function KasirPage() {
  const {
    menus,
    settings,
    recordSale,
    voidSale,
    offlineQueue,
    syncQueue,
  } = useData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState<CartItem[]>([]);
  const channelOptions =
    settings.salesModel.length > 0 ? settings.salesModel : defaultChannels;
  const [channel, setChannel] = useState("");
  const effectiveChannel = channelOptions.includes(channel)
    ? channel
    : channelOptions[0];
  const [payment, setPayment] = useState("QRIS");
  const [discountMode, setDiscountMode] = useState<"nominal" | "persen">(
    "nominal",
  );
  const [discountValue, setDiscountValue] = useState("");
  const [lastSale, setLastSale] = useState<SaleRecord | null>(null);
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

  const cartLines = cart
    .map((item) => {
      const menu = menus.find((entry) => entry.id === item.menuId);
      return menu ? { menu, qty: item.qty, note: item.note } : null;
    })
    .filter(
      (line): line is { menu: MenuItem; qty: number; note: string } =>
        line !== null,
    );

  const subtotal = cartLines.reduce(
    (total, line) => total + line.menu.price * line.qty,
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

  function addToCart(menu: MenuItem) {
    setLastSale(null);
    setError("");
    setCart((current) => {
      const existing = current.find((item) => item.menuId === menu.id);
      if (existing) {
        return current.map((item) =>
          item.menuId === menu.id ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...current, { menuId: menu.id, qty: 1, note: "" }];
    });
  }

  function changeQty(menuId: string, delta: number) {
    setCart((current) =>
      current
        .map((item) =>
          item.menuId === menuId
            ? { ...item, qty: Math.max(0, item.qty + delta) }
            : item,
        )
        .filter((item) => item.qty > 0),
    );
  }

  function updateNote(menuId: string, note: string) {
    setCart((current) =>
      current.map((item) =>
        item.menuId === menuId ? { ...item, note } : item,
      ),
    );
  }

  function removeItem(menuId: string) {
    setCart((current) => current.filter((item) => item.menuId !== menuId));
  }

  function checkout() {
    if (cart.length === 0) return;
    setError("");
    const result = recordSale(
      {
        items: cart.map((item) => ({
          menuId: item.menuId,
          qty: item.qty,
          note: item.note.trim() || undefined,
        })),
        channel: effectiveChannel,
        payment,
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
    setCart([]);
    setDiscountValue("");
    setNotice(
      online
        ? "Transaksi tersimpan."
        : "Transaksi tersimpan di antrean offline.",
    );
  }

  function cancelLastSale() {
    if (!lastSale) return;
    const result = voidSale(lastSale.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLastSale(null);
    setError("");
    setNotice("Transaksi dibatalkan. Stok dikembalikan.");
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#a3938a]">
            Shift pagi · 08.00–16.00
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.045em] text-ink sm:text-[32px]">
            Kasir
          </h1>
          <p className="mt-2 text-[11px] font-medium text-muted">
            Pilih menu, atur pesanan, lalu bayar. Stok berkurang otomatis.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-[10px] font-semibold text-[#6b5a50]">
          <ReceiptText size={13} className="text-brand" />
          {itemCount} item di pesanan
        </div>
      </div>

      {!online || offlineQueue.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[10.5px] font-semibold text-amber-800">
          <WifiOff size={14} />
          {!online
            ? "Mode offline — transaksi disimpan di antrean perangkat ini."
            : `${offlineQueue.length} transaksi menunggu sinkronisasi…`}
          {online && offlineQueue.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                syncQueue();
                setNotice("Antrean offline tersinkron.");
              }}
              className="ml-auto rounded-full bg-amber-800 px-2.5 py-1 text-[9px] font-bold text-white"
            >
              Sinkronkan sekarang
            </button>
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-semibold text-emerald-700">
          {notice}
        </p>
      ) : null}

      {error ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
          <span className="flex-1">{error}</span>
          {error.toLowerCase().includes("stok") ? (
            <a
              href="/stok"
              className="rounded-full bg-rose-600 px-2.5 py-1 text-[9px] font-bold text-white"
            >
              Sesuaikan stok
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.45fr_0.75fr]">
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#a3938a]"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari menu..."
                className="h-10 w-full rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[11.5px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60"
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
                    "rounded-full px-2.5 py-1.5 text-[9.5px] font-bold transition",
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

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {filtered.map((menu) => {
              const inCart = cart.find((item) => item.menuId === menu.id);
              return (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => addToCart(menu)}
                  className="group relative rounded-2xl border border-line bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-[#f5c9a8] hover:shadow-[0_16px_30px_-24px_rgba(28,20,16,0.5)]"
                >
                  {inCart ? (
                    <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-brand text-[9px] font-extrabold text-white">
                      {inCart.qty}
                    </span>
                  ) : null}
                  <span
                    className="grid h-11 w-11 place-items-center rounded-xl text-[21px]"
                    style={{ backgroundColor: menu.tint }}
                  >
                    {menu.emoji}
                  </span>
                  <p className="mt-2 line-clamp-2 min-h-[28px] text-[10.5px] font-bold leading-tight text-ink">
                    {menu.name}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-extrabold text-brand">
                      {rupiah(menu.price)}
                    </span>
                    <span className="text-[9px] font-semibold text-muted">
                      {menuMargin(menu)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="py-14 text-center text-[11px] text-muted">
              {menus.length === 0 ? (
                <>
                  Belum ada menu untuk dijual.{" "}
                  <a href="/menu" className="font-bold text-brand">
                    Tambah menu dulu
                  </a>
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
              <div>
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                  <Check size={26} />
                </div>
                <h2 className="mt-4 text-[16px] font-extrabold text-ink">
                  Pembayaran berhasil
                </h2>
                <p className="mt-1 text-[10.5px] text-muted">
                  {lastSale.items.reduce((total, item) => total + item.qty, 0)}{" "}
                  item · {lastSale.channel} · {lastSale.payment}
                </p>
                {lastSale.discount ? (
                  <p className="mt-1 text-[10px] text-muted">
                    Diskon {rupiah(lastSale.discount)} · subtotal{" "}
                    {rupiah(lastSale.subtotal ?? lastSale.total)}
                  </p>
                ) : null}
                <p className="mt-3 text-[24px] font-extrabold text-brand">
                  {rupiah(lastSale.total)}
                </p>
                {!online ? (
                  <p className="mt-2 text-[9.5px] font-semibold text-amber-600">
                    Masuk antrean offline — tersinkron saat online.
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setLastSale(null);
                    setError("");
                  }}
                  className="mt-5 h-10 rounded-full bg-brand-deep px-5 text-[11px] font-bold text-white"
                >
                  Transaksi Baru
                </button>
                <button
                  type="button"
                  onClick={cancelLastSale}
                  className="mt-2 block w-full text-[9.5px] font-semibold text-[#a3938a] hover:text-rose-600"
                >
                  Batalkan transaksi (maks. 5 menit)
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#a3938a]">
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

              <div className="mt-4 max-h-[320px] space-y-2 overflow-y-auto">
                {cartLines.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                    <p className="text-[11px] font-semibold text-[#6b5a50]">
                      Pilih menu di sebelah kiri
                    </p>
                    <p className="mt-1 text-[9.5px] text-muted">
                      Item akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  cartLines.map((line) => (
                    <div
                      key={line.menu.id}
                      className="rounded-2xl bg-brand-tint/60 p-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[16px]"
                          style={{ backgroundColor: line.menu.tint }}
                        >
                          {line.menu.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[10.5px] font-bold text-ink">
                            {line.menu.name}
                          </p>
                          <p className="mt-0.5 text-[9.5px] text-muted">
                            {rupiah(line.menu.price)} × {line.qty}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(line.menu.id)}
                          aria-label={`Hapus ${line.menu.name}`}
                          className="grid h-7 w-7 place-items-center rounded-full text-[#c9b8ad] hover:bg-white hover:text-rose-500"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                      <input
                        value={line.note}
                        onChange={(event) =>
                          updateNote(line.menu.id, event.target.value)
                        }
                        placeholder="Catatan: less sugar, tanpa es…"
                        className="mt-2 h-7 w-full rounded-lg border border-line bg-white px-2 text-[9px] font-medium text-ink outline-none placeholder:text-[#c9b8ad] focus:border-[#f5c9a8]"
                      />
                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => changeQty(line.menu.id, -1)}
                            className="grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-[#6b5a50]"
                            aria-label="Kurangi"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-5 text-center text-[10.5px] font-bold">
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQty(line.menu.id, 1)}
                            className="grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-[#6b5a50]"
                            aria-label="Tambah"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <p className="text-[11px] font-extrabold text-ink">
                          {rupiah(line.menu.price * line.qty)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 space-y-2.5">
                <label className="block">
                  <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                    Channel
                  </span>
                  <div className="relative mt-1">
                    <select
                      value={effectiveChannel}
                      onChange={(event) => setChannel(event.target.value)}
                      className="h-9 w-full appearance-none rounded-xl border border-line bg-white px-3 text-[10.5px] font-semibold text-ink outline-none"
                    >
                      {channelOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={12}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#a3938a]"
                    />
                  </div>
                </label>

                <div>
                  <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                    Metode bayar
                  </span>
                  <div className="mt-1 grid grid-cols-3 gap-1.5">
                    {payments.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPayment(item)}
                        className={cn(
                          "h-8 rounded-xl text-[9.5px] font-bold transition",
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
                  <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a3938a]">
                    Diskon
                  </span>
                  <div className="mt-1 flex gap-1.5">
                    <select
                      value={discountMode}
                      onChange={(event) =>
                        setDiscountMode(event.target.value as "nominal" | "persen")
                      }
                      className="h-8 w-[78px] rounded-xl border border-line bg-white px-2 text-[9.5px] font-semibold text-ink outline-none"
                    >
                      <option value="nominal">Rp</option>
                      <option value="persen">%</option>
                    </select>
                    <input
                      inputMode="numeric"
                      value={discountValue}
                      onChange={(event) =>
                        setDiscountValue(
                          event.target.value.replace(/[^\d]/g, ""),
                        )
                      }
                      placeholder="0"
                      className="tabular h-8 flex-1 rounded-xl border border-line bg-white px-2.5 text-right text-[10px] font-semibold text-ink outline-none focus:border-[#f5c9a8]"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-line pt-3">
                <div className="flex items-center justify-between text-[10.5px] text-muted">
                  <span>Subtotal</span>
                  <span className="tabular font-semibold text-ink">
                    {rupiah(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 ? (
                  <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted">
                    <span>Diskon</span>
                    <span className="tabular font-semibold text-rose-500">
                      −{rupiah(discountAmount)}
                    </span>
                  </div>
                ) : null}
                <div className="mt-1.5 flex items-center justify-between text-[14px] font-extrabold">
                  <span>Total</span>
                  <span className="tabular text-brand">{rupiah(total)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={checkout}
                disabled={cart.length === 0}
                className="mt-4 h-11 w-full rounded-full bg-brand-deep text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Bayar {total > 0 ? rupiah(total) : ""}
              </button>
              <p className="mt-2 text-center text-[9px] text-muted">
                Stok bahan berkurang sesuai resep setelah pembayaran.
              </p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
