"use client";

import { useConfirm } from "@/components/confirmation-modal";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Boxes,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  User,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { stockStatus } from "@/lib/calc";
import { canAccessRoute } from "@/lib/security/rbac";
import type { SessionUser } from "@/lib/session";
import { useData } from "@/lib/store";
import { cn, jakartaDateLabel, rupiah } from "@/lib/utils";

type TopbarProps = {
  onMenu: () => void;
  menuOpen: boolean;
  user: SessionUser;
};

const QUICK_ROUTES = [
  { label: "Dashboard", href: "/dashboard", hint: "Ringkasan harian" },
  { label: "Kasir POS", href: "/kasir", hint: "Catat transaksi" },
  { label: "Menu & Resep", href: "/menu", hint: "HPP & takaran" },
  { label: "Stok Bahan", href: "/stok", hint: "Belanja, opname & verifikasi" },
  { label: "Smart Pricing", href: "/pricing", hint: "Simulasi harga & margin" },
  { label: "Laporan Penjualan", href: "/laporan", hint: "Heatmap & channel" },
  { label: "Keuangan SAK EMKM", href: "/keuangan", hint: "Laba rugi, arus kas & neraca" },
  { label: "Tim & Hak Akses", href: "/akses", hint: "Akun staf & izin RBAC" },
  { label: "AI Konsultan", href: "/ai", hint: "Tanya data toko" },
  { label: "Pengaturan", href: "/pengaturan", hint: "Profil, konteks & biaya rutin" },
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function Topbar({ onMenu, menuOpen, user }: TopbarProps) {
  const router = useRouter();
  const {
    menus,
    ingredients,
    verifications,
    role,
    permissions,
    forecast14,
    activeStoreSession,
  } = useData();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const confirm = useConfirm();
  const [loggingOut, startLogout] = useTransition();

  async function requestLogout() {
    if (loggingOut) return;
    if (await confirm({
      title: "Keluar dari akun?",
      description: `Sesi ${user.name} di ${user.business} akan berakhir. Anda perlu masuk lagi untuk membuka toko.`,
      action: "Keluar",
      icon: LogOut,
    })) startLogout(logoutAction);
  }

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const notifBoxRef = useRef<HTMLDivElement>(null);
  const userBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifBoxRef.current && !notifBoxRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (userBoxRef.current && !userBoxRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const canViewMenu = canAccessRoute(role, permissions, "/menu");
    const canViewStock = canAccessRoute(role, permissions, "/stok");

    const menuHits = canViewMenu
      ? menus
        .filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.category.toLowerCase().includes(q),
        )
        .slice(0, 4)
        .map((m) => ({
          id: `m-${m.id}`,
          title: m.name,
          subtitle: `Menu · ${m.category} · ${rupiah(m.price)}`,
          href: `/menu?id=${encodeURIComponent(m.id)}`,
          kind: "menu" as const,
        }))
      : [];

    const ingHits = canViewStock
      ? ingredients
        .filter((i) => i.name.toLowerCase().includes(q))
        .slice(0, 3)
        .map((i) => ({
          id: `i-${i.id}`,
          title: i.name,
          subtitle: `Bahan · ${i.currentStock.toLocaleString("id-ID")} ${i.usageUnit} (${stockStatus(i)})`,
          href: "/stok",
          kind: "stock" as const,
        }))
      : [];

    const pageHits = QUICK_ROUTES.filter(
      (r) =>
        canAccessRoute(role, permissions, r.href) &&
        (r.label.toLowerCase().includes(q) ||
          r.hint.toLowerCase().includes(q)),
    )
      .slice(0, 3)
      .map((r) => ({
        id: `r-${r.href}`,
        title: r.label,
        subtitle: r.hint,
        href: r.href,
        kind: "page" as const,
      }));

    return [...menuHits, ...ingHits, ...pageHits].slice(0, 8);
  }, [searchQuery, menus, ingredients, role, permissions]);

  const alerts = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      href: string;
      tone: "danger" | "warning";
    }> = [];

    const openVers = verifications.filter((v) => !v.resolvedAt);
    if (openVers.length > 0 && canAccessRoute(role, permissions, "/stok")) {
      const names = [...new Set(openVers.map((v) => v.ingredientName))]
        .slice(0, 2)
        .join(", ");
      items.push({
        id: "verifications",
        title: `${openVers.length} transaksi perlu verifikasi stok`,
        detail: `${names}${openVers.length > 2 ? ", dll." : ""} — input nota beli atau opname fisik.`,
        href: "/stok",
        tone: "warning",
      });
    }

    const lowIngredients = ingredients
      .filter((i) => stockStatus(i) !== "Aman")
      .sort((a, b) => a.currentStock - b.currentStock);

    if (lowIngredients.length > 0 && canAccessRoute(role, permissions, "/stok")) {
      const critical = lowIngredients.filter(
        (i) => stockStatus(i) === "Habis" || stockStatus(i) === "Kritis",
      );
      const lead = lowIngredients[0];
      items.push({
        id: "stock-alert",
        title:
          critical.length > 0
            ? `${critical.length} bahan kritis/habis`
            : `${lowIngredients.length} bahan menipis`,
        detail: `${lead.name} sisa ${lead.currentStock.toLocaleString("id-ID")} ${lead.usageUnit}.`,
        href: "/stok",
        tone: critical.length > 0 ? "danger" : "warning",
      });
    }

    if (role === "owner") {
      if (
        forecast14.cashCrunchWarning.hasRisk &&
        forecast14.cashCrunchWarning.firstCrunchDate
      ) {
        items.push({
          id: "cash-crunch",
          title: forecast14.cashCrunchWarning.isCritical
            ? "Risiko defisit kas 14 hari"
            : "Kas mendekati batas aman",
          detail: `Diperkirakan terjadi ${jakartaDateLabel(forecast14.cashCrunchWarning.firstCrunchDate)} (kurang ${rupiah(forecast14.cashCrunchWarning.shortfallAmount)} dari buffer).`,
          href: "/keuangan",
          tone: forecast14.cashCrunchWarning.isCritical ? "danger" : "warning",
        });
      }
    }

    return items;
  }, [ingredients, verifications, role, permissions, forecast14]);

  function navigateTo(href: string) {
    setSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  }

  return (
    <header className="flex items-center gap-2 sm:gap-3 print:hidden">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Buka menu navigasi"
        aria-expanded={menuOpen}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-white/85 text-brand-deep transition hover:bg-white lg:hidden"
      >
        <Menu size={19} />
      </button>

      <div ref={searchBoxRef} data-tour="topbar-search" className="relative min-w-0 flex-1 sm:max-w-[390px]">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9b897d]"
        />
        <input
          type="search"
          value={searchQuery}
          onFocus={() => setSearchOpen(true)}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setSearchOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && searchResults.length > 0) {
              event.preventDefault();
              navigateTo(searchResults[0].href);
            }
          }}
          placeholder="Cari menu, bahan..."
          aria-label="Cari menu, bahan, atau halaman"
          className="h-11 w-full rounded-full border border-line bg-white/85 pl-10 pr-3.5 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/50"
        />

        {searchOpen && searchQuery.trim().length > 0 ? (
          <div className="absolute left-0 right-0 top-[50px] z-50 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-[0_24px_48px_-20px_rgba(28,20,16,0.35)]">
            {searchResults.length === 0 ? (
              <p className="px-3 py-4 text-center text-[12px] text-muted">
                Tidak ada menu atau bahan yang cocok.
              </p>
            ) : (
              <div className="space-y-0.5">
                {searchResults.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => navigateTo(hit.href)}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-brand-tint"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand-deep">
                      {hit.kind === "menu" ? (
                        <UtensilsCrossed size={13} />
                      ) : hit.kind === "stock" ? (
                        <Boxes size={13} />
                      ) : (
                        <Wallet size={13} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-bold text-ink">
                        {hit.title}
                      </span>
                      <span className="block truncate text-[12px] text-muted">
                        {hit.subtitle}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {/* Store open/closed live status pill linking to /kasir */}
        <Link
          href="/kasir"
          aria-label={
            activeStoreSession
              ? `Toko sedang buka (Shift ${activeStoreSession.shiftNumber}). Klik untuk buka Kasir.`
              : "Toko sedang tutup. Klik untuk membuka toko di Kasir."
          }
          className={cn(
            "hidden h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition md:inline-flex",
            activeStoreSession
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint hover:text-ink",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-2 w-2 rounded-full",
              activeStoreSession ? "bg-emerald-600" : "bg-[#9b897d]",
            )}
          />
          <span>
            {activeStoreSession
              ? `Buka · Shift ${activeStoreSession.shiftNumber}`
              : "Toko Tutup"}
          </span>
        </Link>

        {/* Read-only authenticated role badge linking to /akses */}
        <Link
          href="/akses"
          aria-label={`Akun aktif: ${role === "owner" ? "Admin / Pemilik" : "Kasir"}. Klik untuk lihat hak akses.`}
          className={cn(
            "flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-bold transition sm:px-3.5",
            role === "owner"
              ? "border-brand/30 bg-brand-tint text-brand-deep hover:bg-brand-soft"
              : "border-line bg-white/90 text-ink hover:bg-brand-tint",
          )}
        >
          {role === "owner" ? <ShieldCheck size={14} /> : <User size={14} />}
          <span className="hidden sm:inline">
            {role === "owner" ? "Admin · Pemilik" : "Akun Kasir"}
          </span>
          <span className="sm:hidden">
            {role === "owner" ? "Admin" : "Kasir"}
          </span>
        </Link>

        {/* Live notification bell popover */}
        <div ref={notifBoxRef} data-tour="topbar-notif" className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifikasi (${alerts.length} peringatan)`}
            aria-expanded={notifOpen}
            className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-white/85 text-[#6b5a50] transition hover:bg-white hover:text-ink"
          >
            <Bell size={17} />
            {alerts.length > 0 ? (
              <span className="tabular absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[12px] font-extrabold leading-none text-white ring-2 ring-white">
                {alerts.length}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div className="fixed inset-x-4 top-[68px] z-50 max-h-[70dvh] overflow-y-auto rounded-2xl border border-line bg-white p-3.5 shadow-[0_24px_48px_-20px_rgba(28,20,16,0.35)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[50px] sm:w-[320px]">
              <div className="flex items-center justify-between border-b border-line pb-2.5">
                <p className="text-[12.5px] font-extrabold text-ink">
                  Peringatan Usaha
                </p>
                <span className="text-[12px] font-bold text-muted">
                  {alerts.length} aktif
                </span>
              </div>

              {alerts.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-muted">
                  Semua stok, verifikasi, dan proyeksi kas dalam kondisi aman.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {alerts.map((alert) => (
                    <Link
                      key={alert.id}
                      href={alert.href}
                      onClick={() => setNotifOpen(false)}
                      className="flex min-h-[44px] items-start gap-2.5 rounded-xl border border-line/80 p-2.5 transition hover:bg-brand-tint/60"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full",
                          alert.tone === "danger"
                            ? "bg-rose-50 text-rose-600"
                            : "bg-amber-50 text-amber-600",
                        )}
                      >
                        <AlertTriangle size={12} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[12px] font-bold text-ink">
                          {alert.title}
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-snug text-muted">
                          {alert.detail}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* User pill (compact popover on mobile, full pill + logout on md+) */}
        <div ref={userBoxRef} className="relative">
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            aria-label="Profil akun"
            aria-expanded={userMenuOpen}
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white/85 md:hidden"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-deep text-[12px] font-extrabold text-white">
              {initials(user.name)}
            </span>
          </button>

          {userMenuOpen ? (
            <div className="absolute right-0 top-[50px] z-50 w-56 rounded-2xl border border-line bg-white p-3 shadow-[0_24px_48px_-20px_rgba(28,20,16,0.35)] md:hidden">
              <p className="truncate text-[12px] font-bold text-ink">{user.name}</p>
              <p className="truncate text-[12px] text-muted">{user.email}</p>
              <Link
                href="/akses"
                onClick={() => setUserMenuOpen(false)}
                className="mt-2.5 flex min-h-[44px] w-full items-center justify-center rounded-full border border-line bg-white text-[12px] font-bold text-ink transition hover:bg-brand-tint"
              >
                {role === "owner" ? "Kelola Tim & Hak Akses" : "Lihat Hak Akses Saya"}
              </Link>
              <button
                type="button"
                onClick={requestLogout}
                disabled={loggingOut}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-brand-tint/60 text-[12px] font-bold text-brand-deep transition hover:bg-brand-soft"
              >
                <LogOut size={14} />
                {loggingOut ? "Keluar…" : "Keluar"}
              </button>
            </div>
          ) : null}

          <div className="hidden items-center gap-2 rounded-full border border-line bg-white/85 p-1 pr-1.5 md:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-deep text-[12px] font-extrabold text-white">
              {initials(user.name)}
            </span>
            <span className="text-left">
              <span className="block max-w-[152px] truncate text-[12px] font-bold leading-tight text-ink">
                {user.name}
              </span>
              <span className="block max-w-[152px] truncate text-[12px] font-medium leading-tight text-muted">
                {role === "owner" ? "Pemilik" : "Kasir"} · {user.business}
              </span>
            </span>
            <button
              type="button"
              onClick={requestLogout}
              disabled={loggingOut}
              aria-label="Keluar"
              title="Keluar"
              className="grid h-9 w-9 place-items-center rounded-full text-[#6b5a50] transition hover:bg-brand-tint hover:text-brand-deep"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </div>

    </header>
  );
}
