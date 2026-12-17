"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import "./sidebar.css";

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
      data-tooltip={badge ? `${label} (${badge})` : label}
      data-tour={tourId}
      className={cn(
        "sidebar-item",
        "group flex min-h-[44px] lg:min-h-[38px] w-full items-center gap-3 rounded-xl px-3.5 py-1.5 text-left text-[13px] font-medium",
        active
          ? "bg-brand-deep text-white"
          : "text-[#6b5a50] hover:bg-white hover:text-ink",
      )}
    >
      <Icon
        size={17}
        strokeWidth={active ? 2.2 : 1.8}
        className={cn("shrink-0", !active && "text-[#8a7a6e] group-hover:text-brand")}
      />
      <span className="sidebar-label flex-1 whitespace-nowrap">{label}</span>
      {badge ? (
        <span
          className={cn(
            "sidebar-badge tabular rounded-full px-2 py-0.5 text-[12px] font-bold",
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
    <p className="sidebar-section px-3.5 pb-1 pt-3.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#9b897d]">
      {children}
    </p>
  );
}

export function Sidebar({ open, onClose, user }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function resetLayout() {
      setCollapsed(false);
      setTooltip(null);
    }
    desktop.addEventListener("change", resetLayout);
    return () => desktop.removeEventListener("change", resetLayout);
  }, []);

  function showTooltip(target: EventTarget) {
    if (!collapsed || !(target instanceof Element)) return;
    const element = target.closest<HTMLElement>("[data-tooltip]");
    const label = element?.dataset.tooltip;
    if (!element || !label) return setTooltip(null);
    const rect = element.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  }

  function hideTooltip() {
    setTooltip(null);
  }
  const {
    hydrated,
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
  const [readinessOverride, setReadinessOverride] = useState<boolean | null>(null);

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
    { label: "Tambah bahan baku", doneLabel: "Bahan baku tersedia", done: ingredients.length > 0, href: "/stok" },
    {
      label: "Buat menu dan resep",
      doneLabel: "Menu dan resep tersedia",
      done: menus.some((menu) => (recipes[menu.id]?.lines.length ?? 0) > 0),
      href: "/menu",
    },
    {
      label: "Catat transaksi pertama",
      doneLabel: "Aktivitas usaha sudah dicatat",
      done: sales.length > 0 || recurringExpenses.length > 0,
      href: sales.length > 0 || recurringExpenses.length > 0 ? "/keuangan" : "/kasir",
    },
  ];
  const completedSteps = readinessSteps.filter((step) => step.done).length;
  const completionPct = Math.round(
    (completedSteps / readinessSteps.length) * 100,
  );
  const readinessOpen = hydrated && (readinessOverride ?? completionPct < 100);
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

      {/* Reserve the desktop column while the sidebar stays fixed to the viewport. */}
      <div aria-hidden="true" data-collapsed={collapsed} className="sidebar-column hidden w-64 shrink-0 lg:block print:hidden" />
      <aside
        aria-label="Navigasi utama"
        data-collapsed={collapsed}
        onMouseOver={(event) => showTooltip(event.target)}
        onMouseLeave={hideTooltip}
        onFocus={(event) => showTooltip(event.target)}
        onBlur={hideTooltip}
        onClick={hideTooltip}
        onKeyDown={(event) => {
          if (event.key === "Escape") hideTooltip();
        }}
        className={cn(
          "sidebar-column",
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-[#fffbf7] px-4 py-5 max-lg:transition-transform max-lg:duration-300 lg:z-40 lg:w-64 lg:border-r lg:border-line/70 print:hidden",
          !open && "max-lg:-translate-x-full",
        )}
      >
        <div className="sidebar-header flex shrink-0 items-center justify-between px-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-deep text-white shadow-[0_12px_24px_-14px_rgba(154,52,18,0.85)]">
              <RacikLogo tone="white" size={24} priority />
            </span>
            <div className="sidebar-label min-w-0">
              <p className="text-[19px] font-extrabold leading-none tracking-[-0.04em]">
                Raciku
              </p>
              <p className="mt-1 max-w-[168px] truncate text-[12px] font-medium uppercase tracking-[0.08em] text-muted">
                {settings.name || user?.business || "Usaha F&B"}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            aria-expanded={!collapsed}
            aria-controls="sidebar-menu"
            onClick={() => setCollapsed((value) => !value)}
            className="absolute -right-4 top-6 z-10 hidden size-8 place-items-center rounded-full border border-line bg-white text-brand-deep shadow-sm transition-colors hover:border-brand hover:bg-brand-tint focus-visible:outline-2 focus-visible:outline-brand-deep lg:grid"
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-white lg:hidden"
            aria-label="Tutup sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div onScroll={hideTooltip} className="sidebar-scroll no-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <nav id="sidebar-menu">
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

          {openVerifications > 0 && canAccessRoute(role, permissions, "/stok") ? (
            <Link
              href="/stok"
              onClick={onClose}
              data-tooltip={`${openVerifications} verifikasi stok minus`}
              className="sidebar-alert mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-900 transition hover:bg-amber-100/80"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="sidebar-label min-w-0">
                <p className="text-[12px] font-bold leading-tight">
                  {openVerifications} verifikasi stok minus
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-amber-800/85">
                  Perlu nota beli atau opname fisik.
                </p>
              </div>
            </Link>
          ) : null}

        </div>

          {isOwner ? (
            <div
              className={cn(
                "sidebar-readiness",
                "mt-3 shrink-0 rounded-[20px] bg-gradient-to-br from-[#ffddc2] via-[#ffeede] to-[#fffaf5]",
                !hydrated && "invisible",
                !hydrated || completionPct === 100 ? "p-3" : "p-3.5",
              )}
              data-tour="sidebar-readiness"
            >
              <button
                type="button"
                aria-label={collapsed ? `Buka tahapan usaha, ${completionPct}% selesai` : undefined}
                data-tooltip={`${completedSteps}/${readinessSteps.length} tahap selesai`}
                onClick={() => {
                  if (collapsed) setCollapsed(false);
                  setReadinessOverride(collapsed || !readinessOpen);
                }}
                aria-expanded={!collapsed && readinessOpen}
                aria-controls="sidebar-readiness-steps"
                className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-deep"
              >
                <div className="relative grid h-12 w-12 shrink-0 place-items-center">
                  <svg viewBox="0 0 36 36" className="h-12 w-12 -rotate-90">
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
                  <span className="tabular absolute text-[12px] font-extrabold text-brand-deep">
                    {completionPct}%
                  </span>
                </div>
                <div className="sidebar-summary min-w-0 flex-1">
                  <p className="text-[13px] font-bold leading-tight text-ink">
                    {completionPct === 100 ? "Usaha Siap" : "Kesiapan Usaha"}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#6b5a50]">
                    {completedSteps}/{readinessSteps.length} tahap selesai
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-brand-deep underline-offset-2 group-hover:underline">
                    {readinessOpen ? "Tutup tahapan" : "Lihat tahapan"}
                    <ChevronDown
                      size={14}
                      aria-hidden
                      className={cn(
                        "motion-safe:transition-transform duration-200",
                        readinessOpen && "rotate-180",
                      )}
                    />
                  </span>
                </div>
              </button>

              <div
                id="sidebar-readiness-steps"
                inert={collapsed || !readinessOpen}
                className={cn(
                  "grid motion-safe:transition-[grid-template-rows,opacity] duration-200 ease-out",
                  !collapsed && readinessOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="min-h-0 max-h-[40dvh] overflow-y-auto overscroll-contain">
                  <div className="mt-2.5 space-y-1 border-t border-brand-deep/10 pt-2">
                    {readinessSteps.map((step) => (
                      <Link
                        key={step.label}
                        href={step.href}
                        onClick={onClose}
                        className={cn(
                          "group/step flex gap-2 rounded-xl text-xs leading-snug transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-deep",
                          step.done
                            ? "items-start px-1.5 py-1 font-medium text-muted hover:bg-white/60 hover:text-brand-deep"
                            : "min-h-11 items-center border border-brand/30 bg-white px-2 py-1.5 font-bold text-brand-deep hover:border-brand-deep hover:bg-brand-tint",
                        )}
                      >
                        {step.done ? (
                          <CircleCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />
                        ) : (
                          <CircleDashed size={14} className="shrink-0 text-amber-700" />
                        )}
                        <span className="min-w-0 flex-1">
                          {step.done ? step.doneLabel : step.label}
                        </span>
                        {!step.done && (
                          <ArrowRight
                            aria-hidden
                            size={15}
                            className="shrink-0 motion-safe:transition-transform motion-safe:group-hover/step:translate-x-0.5"
                          />
                        )}
                      </Link>
                    ))}
                  </div>
                  <Link
                    href={completionPct === 100 ? "/keuangan" : "/pengaturan"}
                    onClick={onClose}
                    className="mt-2.5 flex min-h-[40px] w-full items-center justify-center rounded-full bg-brand-deep px-3 py-1 text-center text-[12px] font-semibold text-white transition hover:bg-[#7c2d12]"
                  >
                    {completionPct === 100
                      ? "Lihat Laporan Keuangan"
                      : "Lengkapi Pengaturan"}
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        {collapsed && tooltip && (
          <span role="tooltip" className="sidebar-tooltip" style={{ top: tooltip.top }}>
            {tooltip.label}
          </span>
        )}
      </aside>
    </>
  );
}
