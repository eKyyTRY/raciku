"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  ChartNoAxesCombined,
  LayoutDashboard,
  MessageSquareText,
  ReceiptText,
  Settings,
  ShieldCheck,
  Tag,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { RacikLogo } from "@/components/racik-logo";
import { stockStatus } from "@/lib/calc";
import { canAccessRoute } from "@/lib/security/rbac";
import { useData } from "@/lib/store";
import { cn } from "@/lib/utils";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
  user?: { business: string; plan: string };
};

type NavItemProps = {
  icon: LucideIcon;
  label: string;
  href: string;
  active?: boolean;
  badge?: string;
  tourId?: string;
  onNavigate?: () => void;
};

function NavItem({
  icon: Icon,
  label,
  href,
  active,
  badge,
  tourId,
  onNavigate,
}: NavItemProps) {
  return (
    <Link
      href={href}
      prefetch
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      data-tour={tourId}
      className={cn(
        "group flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-[13px] font-medium transition active:scale-[0.99]",
        active
          ? "bg-brand-deep text-white"
          : "text-[#6b5a50] hover:bg-white hover:text-ink",
      )}
    >
      <Icon
        size={17}
        strokeWidth={active ? 2.2 : 1.8}
        className={cn(!active && "text-[#8a7a6e] group-hover:text-brand")}
      />
      <span className="flex-1">{label}</span>
      {badge ? (
        <span
          className={cn(
            "tabular rounded-full px-2 py-0.5 text-[10px] font-bold",
            active ? "bg-white/15 text-white" : "bg-brand-soft text-brand-deep",
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="px-3.5 pb-1.5 pt-5 text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[#9b897d]">
      {children}
    </p>
  );
}

export function Sidebar({ open, onClose, user }: SidebarProps) {
  const pathname = usePathname();
  const {
    ingredients,
    menus,
    recipes,
    sales,
    recurringExpenses,
    verifications,
    settings,
    role,
    permissions,
  } = useData();
  const isOwner = role === "owner";
  const [readinessOpen, setReadinessOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const lowStock = ingredients.filter(
    (item) => stockStatus(item) !== "Aman",
  ).length;
  const openVerifications = verifications.filter((v) => !v.resolvedAt).length;
  const stockBadgeCount = lowStock + openVerifications;

  const readinessSteps = [
    {
      label: "Isi nama usaha",
      doneLabel: "Nama usaha terisi",
      done: settings.name.trim() !== "" && settings.name !== "Usaha Saya",
      href: "/pengaturan",
    },
    {
      label: "Isi lokasi usaha",
      doneLabel: "Lokasi usaha terisi",
      done: settings.city.trim() !== "" && settings.city !== "—",
      href: "/pengaturan",
    },
    { label: "Tambahkan bahan baku", doneLabel: "Bahan baku tersedia", done: ingredients.length > 0, href: "/stok" },
    {
      label: "Tambahkan menu dan resep",
      doneLabel: "Menu dan resep tersedia",
      done: menus.some((menu) => (recipes[menu.id]?.lines.length ?? 0) > 0),
      href: "/menu",
    },
    {
      label: "Catat transaksi pertama atau jadwal biaya",
      doneLabel: "Aktivitas usaha sudah dicatat",
      done: sales.length > 0 || recurringExpenses.length > 0,
      href: sales.length > 0 || recurringExpenses.length > 0 ? "/keuangan" : "/kasir",
    },
  ];
  const completedSteps = readinessSteps.filter((step) => step.done).length;
  const completionPct = Math.round(
    (completedSteps / readinessSteps.length) * 100,
  );
  const ringCircumference = 94.2;
  const ringOffset = ringCircumference * (1 - completionPct / 100);

  return (
    <>
      <button
        type="button"
        aria-label="Tutup menu"
        onClick={onClose}
        tabIndex={open ? 0 : -1}
        className={cn(
          "fixed inset-0 z-40 bg-brand-deep/30 backdrop-blur-sm transition-opacity lg:hidden print:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        aria-label="Navigasi utama"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 print:hidden flex-col overflow-y-auto bg-[#fffbf7] px-4 py-5 transition-transform duration-300 lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:w-[236px] lg:translate-x-0 lg:border-r lg:border-line/70 lg:bg-[#fffbf7]/80 lg:px-4 lg:py-6",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-deep text-white shadow-[0_12px_24px_-14px_rgba(154,52,18,0.85)]">
              <RacikLogo tone="white" size={24} priority />
            </span>
            <div>
              <p className="text-[19px] font-extrabold leading-none tracking-[-0.04em]">
                Raciku
              </p>
              <p className="mt-1 max-w-[140px] truncate text-[9.5px] font-medium uppercase tracking-[0.16em] text-muted">
                {settings.name || user?.business || "Usaha F&B"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-white lg:hidden"
            aria-label="Tutup sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="mt-5">
          <SectionLabel>Menu Utama</SectionLabel>
          <div className="space-y-1">
            {canAccessRoute(role, permissions, "/dashboard") ? (
              <NavItem
                icon={LayoutDashboard}
                label="Dashboard"
                href="/dashboard"
                tourId="nav-dashboard"
                active={pathname.startsWith("/dashboard")}
                onNavigate={onClose}
              />
            ) : null}
            {canAccessRoute(role, permissions, "/kasir") ? (
              <NavItem
                icon={ReceiptText}
                label="Kasir"
                href="/kasir"
                tourId="nav-kasir"
                active={pathname.startsWith("/kasir")}
                onNavigate={onClose}
              />
            ) : null}
            {canAccessRoute(role, permissions, "/menu") ? (
              <NavItem
                icon={UtensilsCrossed}
                label="Menu & Resep"
                href="/menu"
                tourId="nav-menu"
                active={pathname.startsWith("/menu")}
                onNavigate={onClose}
              />
            ) : null}
            {canAccessRoute(role, permissions, "/stok") ? (
              <NavItem
                icon={Boxes}
                label="Stok"
                href="/stok"
                tourId="nav-stok"
                active={pathname.startsWith("/stok")}
                badge={stockBadgeCount > 0 ? String(stockBadgeCount) : undefined}
                onNavigate={onClose}
              />
            ) : null}
          </div>

          {(canAccessRoute(role, permissions, "/pricing") ||
            canAccessRoute(role, permissions, "/laporan") ||
            canAccessRoute(role, permissions, "/keuangan")) ? (
            <>
              <SectionLabel>Operasional</SectionLabel>
              <div className="space-y-1">
                {canAccessRoute(role, permissions, "/pricing") ? (
                  <NavItem
                    icon={Tag}
                    label="Smart Pricing"
                    href="/pricing"
                    tourId="nav-pricing"
                    active={pathname.startsWith("/pricing")}
                    onNavigate={onClose}
                  />
                ) : null}
                {canAccessRoute(role, permissions, "/laporan") ? (
                  <NavItem
                    icon={ChartNoAxesCombined}
                    label="Laporan"
                    href="/laporan"
                    tourId="nav-laporan"
                    active={pathname.startsWith("/laporan")}
                    onNavigate={onClose}
                  />
                ) : null}
                {canAccessRoute(role, permissions, "/keuangan") ? (
                  <NavItem
                    icon={Wallet}
                    label="Keuangan"
                    href="/keuangan"
                    tourId="nav-keuangan"
                    active={pathname.startsWith("/keuangan")}
                    onNavigate={onClose}
                  />
                ) : null}
              </div>
            </>
          ) : null}

          <SectionLabel>Akun &amp; Sistem</SectionLabel>
          <div className="space-y-1">
            <NavItem
              icon={ShieldCheck}
              label={isOwner ? "Tim & Hak Akses" : "Hak Akses Saya"}
              href="/akses"
              tourId="nav-akses"
              active={pathname.startsWith("/akses")}
              onNavigate={onClose}
            />
            {canAccessRoute(role, permissions, "/ai") ? (
              <NavItem
                icon={MessageSquareText}
                label={isOwner ? "AI Assistant" : "AI Operasional"}
                href="/ai"
                tourId="nav-ai"
                active={pathname.startsWith("/ai")}
                onNavigate={onClose}
              />
            ) : null}
            {canAccessRoute(role, permissions, "/pengaturan") ? (
              <NavItem
                icon={Settings}
                label="Pengaturan"
                href="/pengaturan"
                tourId="nav-pengaturan"
                active={pathname.startsWith("/pengaturan")}
                onNavigate={onClose}
              />
            ) : null}
          </div>
        </nav>

        <div className="mt-6 space-y-2.5">
          {openVerifications > 0 && canAccessRoute(role, permissions, "/stok") ? (
            <Link
              href="/stok"
              onClick={onClose}
              className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-900 transition hover:bg-amber-100/80"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold leading-tight">
                  {openVerifications} verifikasi stok minus
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-amber-800/85">
                  Perlu nota beli atau opname fisik.
                </p>
              </div>
            </Link>
          ) : null}

          {isOwner ? (
            <div
              className={cn(
                "group rounded-[22px] bg-gradient-to-br from-[#ffddc2] via-[#ffeede] to-[#fffaf5] transition-all",
                completionPct === 100 ? "p-3" : "p-4",
              )}
              data-tour="sidebar-readiness"
            >
              <button
                type="button"
                onClick={() => {
                  if (completionPct === 100) {
                    setReadinessOpen((prev) => !prev);
                  }
                }}
                aria-expanded={completionPct === 100 ? readinessOpen : true}
                className={cn(
                  "flex w-full items-center gap-3 text-left",
                  completionPct === 100 ? "cursor-pointer" : "cursor-default",
                )}
              >
                <div className="relative grid h-10 w-10 shrink-0 place-items-center">
                  <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity="0.75"
                      strokeWidth="3"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="#9a3412"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="tabular absolute text-[8.5px] font-extrabold text-brand-deep">
                    {completionPct}%
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold leading-tight text-ink">
                    {completionPct === 100 ? "Usaha Siap" : "Kesiapan Usaha"}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-snug text-[#6b5a50]">
                    {completedSteps}/{readinessSteps.length} tahap operasional
                  </p>
                </div>
                {completionPct === 100 ? (
                  <ChevronDown
                    size={15}
                    className={cn(
                      "shrink-0 text-brand-deep/75 transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180",
                      readinessOpen && "rotate-180",
                    )}
                  />
                ) : null}
              </button>

              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                  completionPct === 100
                    ? readinessOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100"
                    : "grid-rows-[1fr] opacity-100",
                )}
              >
                <div className="overflow-hidden">
                  <div className="mt-3 space-y-1 border-t border-brand-deep/10 pt-2">
                    {readinessSteps.map((step) => (
                      <Link
                        key={step.label}
                        href={step.href}
                        onClick={onClose}
                        className="flex min-h-8 items-center gap-2 rounded-lg px-1.5 text-[10px] font-medium text-[#6b5a50] transition hover:bg-white/60 hover:text-brand-deep"
                      >
                        {step.done ? (
                          <CircleCheck size={13} className="shrink-0 text-emerald-700" />
                        ) : (
                          <CircleDashed size={13} className="shrink-0 text-amber-700" />
                        )}
                        <span className="flex-1">
                          {step.done ? step.doneLabel : step.label}
                        </span>
                        <span className="text-[9px] font-bold">
                          {step.done ? "Selesai" : "Lengkapi"}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <Link
                    href={completionPct === 100 ? "/keuangan" : "/pengaturan"}
                    onClick={onClose}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full bg-brand-deep text-[11px] font-semibold text-white transition hover:bg-[#7c2d12]"
                  >
                    {completionPct === 100
                      ? "Lihat Laporan Keuangan"
                      : "Lengkapi Pengaturan"}
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}
