"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import type { Dispatch, SetStateAction } from "react";
import { SegmentedControl } from "@/components/segmented-control";
import { applies, type Assignments } from "@/lib/modifiers";
import { useData } from "@/lib/store";

export function MenuHeader({ modifiers = false }: { modifiers?: boolean }) {
  const { role } = useData();
  const isOwner = role === "owner";
  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-[#8a7a6e]">
            {modifiers ? "Pilihan & harga tambahan" : "Resep → HPP Moving Average → Harga"}
          </p>
          <h1 className="mt-1 text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            Menu &amp; Resep
          </h1>
          <p className="mt-2 text-[12px] font-medium text-muted">
            {modifiers
              ? "Atur pilihan seperti tingkat gula dan topping untuk satu atau beberapa menu."
              : "Kelola bahan, takaran, yield, waste, dan HPP per porsi."}
          </p>
        </div>

        {isOwner ? (
          <Link
            href={modifiers ? "/menu/modifier/tambah" : "/menu/tambah"}
            className="flex h-11 items-center gap-2 rounded-full bg-brand-deep px-4 text-[12px] font-bold text-white shadow-[0_16px_30px_-18px_rgba(154,52,18,0.85)] transition hover:bg-[#7c2d12]"
          >
            <Plus size={16} strokeWidth={2.4} />
            {modifiers ? "Buat Grup" : "Tambah Menu"}
          </Link>
        ) : (
          <span className="inline-flex h-11 items-center rounded-full border border-line bg-white px-4 text-[12px] font-bold text-[#6b5a50]">
            Akses Kasir · Baca Saja
          </span>
        )}
      </div>

      {isOwner && <MenuTabs modifiers={modifiers} />}
    </>
  );
}

export function MenuFilters({
  query,
  setQuery,
  placeholder,
  options,
  filter,
  setFilter,
}: {
  query: string;
  setQuery: (value: string) => void;
  placeholder: string;
  options: string[];
  filter: string;
  setFilter: (value: string) => void;
}) {
  return (
    <>
      <div className="relative">
        <Search
          size={15}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9b897d]"
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder.replace(/\.\.\.$/, "")}
          className="h-10 w-full rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60"
        />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {["Semua", ...options].map((item) => (
          <button
            key={item}
            aria-pressed={filter === item}
            type="button"
            onClick={() => setFilter(item)}
            className={cn(
              "min-h-[44px] rounded-full px-3.5 py-1.5 text-[12px] font-bold transition",
              filter === item
                ? "bg-brand-deep text-white"
                : "bg-brand-tint text-[#6b5a50] hover:bg-brand-soft",
            )}
          >
            {item}
          </button>
        ))}
      </div>
    </>
  );
}

function MenuTabs({ modifiers = false }: { modifiers?: boolean }) {
  const router = useRouter();
  return (
    <div className="mt-5 flex">
      <SegmentedControl
        label="Bagian Menu dan Resep"
        value={modifiers ? "/menu/modifier" : "/menu"}
        options={[
          ["/menu", "Daftar Menu"],
          ["/menu/modifier", "Modifier & Add-on"],
        ]}
        onChange={(path) => router.push(path)}
      />
    </div>
  );
}

export function MenuAssignments({
  menuId = "",
  category,
  changes,
  setChanges,
}: {
  menuId?: string;
  category: string;
  changes: Assignments;
  setChanges: Dispatch<SetStateAction<Assignments>>;
}) {
  const { snapshot } = useData();
  const groups = snapshot.modifierGroups ?? [];
  return (
    <fieldset className="mt-4 min-w-0 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Modifier & Add-on</h3>
      </div>
      {groups.length === 0 && (
        <p className="mt-2 text-xs text-muted">
          Belum ada grup. Kamu juga bisa menghubungkan menu setelah disimpan.
        </p>
      )}
      {groups.map((g) => (
        <label
          key={g.id}
          className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold"
        >
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-brand-deep"
            checked={changes[g.id] ?? applies(g, { id: menuId, category })}
            onChange={(e) => setChanges({ ...changes, [g.id]: e.target.checked })}
          />
          <span className="flex-1 wrap-anywhere">{g.name}</span>
          <span className="text-xs text-muted">
            {!g.active ? "Nonaktif" : g.required ? "Wajib" : "Opsional"}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
