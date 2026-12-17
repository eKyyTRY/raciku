"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  ChartNoAxesCombined,
  LayoutDashboard,
  MessageSquareText,
  ReceiptText,
  ShieldCheck,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { stockStatus } from "@/lib/calc";
import { canAccessRoute } from "@/lib/security/rbac";
import { useData } from "@/lib/store";
import { cn } from "@/lib/utils";

const OWNER_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/kasir", label: "Kasir", icon: ReceiptText },
  { href: "/stok", label: "Stok", icon: Boxes },
  { href: "/keuangan", label: "Keuangan", icon: Wallet },
  { href: "/akses", label: "Akses", icon: ShieldCheck },
] as const;

const CASHIER_CANDIDATE_ITEMS = [
  { href: "/kasir", label: "Kasir", icon: ReceiptText },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/stok", label: "Stok", icon: Boxes },
  { href: "/laporan", label: "Laporan", icon: ChartNoAxesCombined },
  { href: "/ai", label: "Konsultan", icon: MessageSquareText },
  { href: "/akses", label: "Akses", icon: ShieldCheck },
] as const;

export function MobileNav() {
  const pathname = usePathname();
  const { ingredients, verifications, role, permissions } = useData();

  const items =
    role === "owner"
      ? OWNER_NAV_ITEMS
      : CASHIER_CANDIDATE_ITEMS.filter((item) =>
          canAccessRoute(role, permissions, item.href),
        ).slice(0, 5);

  const lowStockCount = ingredients.filter(
    (item) => stockStatus(item) !== "Aman",
  ).length;
  const openVerificationCount = verifications.filter(
    (item) => !item.resolvedAt,
  ).length;
  const stockAlertCount = lowStockCount + openVerificationCount;

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[#fffbf7]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden print:hidden"
    >
      <div className="mx-auto flex max-w-[540px] items-center justify-around gap-1 pb-1.5 pt-2.5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          const showBadge = href === "/stok" && stockAlertCount > 0;
          return (
            <Link
              key={href}
              href={href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[44px] min-w-[44px] grow basis-auto sm:flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1 text-[12px] tracking-[-0.01em] transition active:scale-[0.98]",
                active
                  ? "bg-brand-soft/65 font-bold text-brand-deep"
                  : "font-medium text-[#6b5a50] hover:bg-brand-tint hover:text-ink",
              )}
            >
              <span className="relative">
                <Icon size={18} strokeWidth={active ? 2.25 : 1.85} />
                {showBadge ? (
                  <span className="tabular absolute left-3 top-[-8px] grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[12px] font-extrabold leading-none text-white">
                    {stockAlertCount > 9 ? "9+" : stockAlertCount}
                  </span>
                ) : null}
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
