"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Boxes,
  ChartNoAxesCombined,
  ChefHat,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Sparkles,
  Tag,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { stockStatus } from "@/lib/calc";
import { useData } from "@/lib/store";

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
  onNavigate?: () => void;
};

function NavItem({
  icon: Icon,
  label,
  href,
  active,
  badge,
  onNavigate,
}: NavItemProps) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[13px] font-medium transition",
        active
          ? "bg-brand-deep text-white shadow-[0_12px_24px_-16px_rgba(11,59,58,0.9)]"
          : "text-[#6b5a50] hover:bg-white/75 hover:text-ink",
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
            "rounded-full px-2 py-0.5 text-[10px] font-bold",
            active ? "bg-white/15 text-white" : "bg-brand-soft text-brand",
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
    <p className="px-3.5 pb-1.5 pt-5 text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[#b3a196]">
      {children}
    </p>
  );
}

export function Sidebar({ open, onClose, user }: SidebarProps) {
  const pathname = usePathname();
  const { stock } = useData();
  const lowStock = stock.filter((item) => stockStatus(item) !== "Aman").length;

  return (
    <>
      <button
        type="button"
        aria-label="Tutup menu"
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-brand-deep/30 backdrop-blur-sm transition-opacity lg:hidden print:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[258px] print:hidden flex-col overflow-y-auto bg-[#fffbf7] px-4 py-5 transition-transform duration-300 lg:sticky lg:top-0 lg:z-0 lg:h-screen lg:w-[236px] lg:translate-x-0 lg:bg-transparent lg:px-4 lg:py-6",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-deep text-white shadow-[0_12px_24px_-14px_rgba(11,59,58,0.9)]">
              <ChefHat size={20} strokeWidth={2.1} />
            </span>
            <div>
              <p className="text-[19px] font-extrabold leading-none tracking-[-0.04em]">
                Racik
              </p>
              <p className="mt-1 max-w-[140px] truncate text-[9.5px] font-medium uppercase tracking-[0.16em] text-muted">
                {user?.business ?? "F&B workspace"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-white lg:hidden"
            aria-label="Tutup sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="mt-6 flex-1">
          <SectionLabel>Menu Utama</SectionLabel>
          <div className="space-y-1">
            <NavItem
              icon={LayoutDashboard}
              label="Dashboard"
              href="/dashboard"
              active={pathname.startsWith("/dashboard")}
              onNavigate={onClose}
            />
            <NavItem
              icon={UtensilsCrossed}
              label="Menu & Resep"
              href="/menu"
              active={pathname.startsWith("/menu")}
              onNavigate={onClose}
            />
            <NavItem
              icon={Boxes}
              label="Stok"
              href="/stok"
              active={pathname.startsWith("/stok")}
              badge={lowStock > 0 ? String(lowStock) : undefined}
              onNavigate={onClose}
            />
            <NavItem
              icon={ReceiptText}
              label="Kasir"
              href="/kasir"
              active={pathname.startsWith("/kasir")}
              onNavigate={onClose}
            />
          </div>

          <SectionLabel>Operasional</SectionLabel>
          <div className="space-y-1">
            <NavItem
              icon={Tag}
              label="Smart Pricing"
              href="/pricing"
              active={pathname.startsWith("/pricing")}
              onNavigate={onClose}
            />
            <NavItem
              icon={ChartNoAxesCombined}
              label="Laporan"
              href="/laporan"
              active={pathname.startsWith("/laporan")}
              onNavigate={onClose}
            />
            <NavItem
              icon={Wallet}
              label="Keuangan"
              href="/keuangan"
              active={pathname.startsWith("/keuangan")}
              onNavigate={onClose}
            />
          </div>

          <SectionLabel>Lainnya</SectionLabel>
          <div className="space-y-1">
            <NavItem
              icon={Sparkles}
              label="AI Assistant"
              href="/ai"
              active={pathname.startsWith("/ai")}
              onNavigate={onClose}
            />
            <NavItem
              icon={Settings}
              label="Pengaturan"
              href="/pengaturan"
              active={pathname.startsWith("/pengaturan")}
              onNavigate={onClose}
            />
          </div>
        </nav>

        <div className="mt-6 rounded-[22px] bg-gradient-to-br from-[#ffddc2] via-[#ffeede] to-[#fffaf5] p-4">
          <div className="flex items-center gap-3">
            <div className="relative grid h-11 w-11 shrink-0 place-items-center">
              <svg viewBox="0 0 36 36" className="h-11 w-11 -rotate-90">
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
                  strokeDasharray="94.2"
                  strokeDashoffset="47.1"
                />
              </svg>
              <span className="absolute text-[9px] font-extrabold text-brand-deep">
                50%
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-bold leading-tight">
                Lengkapi Profil
              </p>
              <p className="mt-0.5 text-[10px] leading-snug text-[#7a675c]">
                Buka semua fitur Racik
              </p>
            </div>
          </div>
          <Link
            href="/pengaturan"
            className="mt-3 flex h-9 w-full items-center justify-center rounded-full bg-brand-deep text-[11px] font-semibold text-white transition hover:bg-[#7c2d12]"
          >
            Lengkapi Sekarang
          </Link>
        </div>
      </aside>
    </>
  );
}
