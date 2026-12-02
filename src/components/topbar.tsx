"use client";

import {
  Bell,
  ChevronDown,
  Globe,
  LogOut,
  Menu,
  Search,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/session";

type TopbarProps = {
  onMenu: () => void;
  user: SessionUser;
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function Topbar({ onMenu, user }: TopbarProps) {
  return (
    <header className="flex items-center gap-2.5 sm:gap-3 print:hidden">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Buka menu"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-white/80 text-brand-deep lg:hidden"
      >
        <Menu size={19} />
      </button>

      <div className="relative min-w-0 flex-1 sm:max-w-[430px]">
        <Search
          size={17}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a3938a]"
        />
        <input
          type="search"
          placeholder="Cari menu, bahan, atau transaksi..."
          className="h-11 w-full rounded-full border border-line bg-white/80 pl-11 pr-4 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/50"
        />
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          className="hidden h-11 items-center gap-2 rounded-full border border-line bg-white/70 px-3.5 text-[11px] font-bold text-[#6b5a50] transition hover:bg-white sm:flex"
        >
          <Globe size={15} />
          ID
          <ChevronDown size={13} className="text-[#a3938a]" />
        </button>

        <button
          type="button"
          aria-label="Notifikasi"
          className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-white/70 text-[#6b5a50] transition hover:bg-white"
        >
          <Bell size={17} />
          <span className="absolute right-3 top-3 h-1.5 w-1.5 rounded-full bg-[#f97316] ring-2 ring-white" />
        </button>

        <div className="flex items-center gap-2 rounded-full border border-line bg-white/70 p-1 pr-1.5 transition hover:bg-white sm:pr-2">
          <span className="relative grid h-9 w-9 place-items-center rounded-full bg-brand-deep text-[11px] font-extrabold text-white">
            {initials(user.name)}
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" />
          </span>
          <span className="hidden text-left md:block">
            <span className="block max-w-[130px] truncate text-[11.5px] font-bold leading-tight text-ink">
              {user.name}
            </span>
            <span className="block max-w-[130px] truncate text-[9.5px] font-medium leading-tight text-muted">
              {user.email}
            </span>
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Keluar"
              title="Keluar"
              className="grid h-8 w-8 place-items-center rounded-full text-[#a3938a] transition hover:bg-brand-tint hover:text-brand"
            >
              <LogOut size={14} />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

