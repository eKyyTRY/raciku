"use client";

import { useMenuConfirmation } from "@/components/use-confirmed-actions";

import { useConfirm } from "@/components/confirmation-modal";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  EllipsisVertical,
  Pencil,
  Power,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { marginPercent } from "@/lib/calc";
import { cn, rupiah } from "@/lib/utils";
import { MenuImage } from "@/components/menu-image";
import type { MenuItem, MenuStatus, Recipe } from "@/types/racik";

type MenuTableProps = {
  menus: MenuItem[];
  categories?: string[];
  recipes?: Record<string, Recipe>;
  onToggleStatus?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (id: string) => void;
};

const PAGE_SIZE = 6;
const STATUS_FILTERS: Array<"Semua" | MenuStatus> = [
  "Semua",
  "Aktif",
  "Margin rendah",
  "Nonaktif",
];

function pageItems(total: number, current: number): Array<number | "ellipsis"> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = [...wanted]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);

  const result: Array<number | "ellipsis"> = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) {
      result.push("ellipsis");
    }
    result.push(page);
  });
  return result;
}

function StatusBadge({ status }: { status: MenuItem["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold",
        status === "Aktif" && "bg-[#fff2e6] text-[#c2410c]",
        status === "Margin rendah" && "bg-[#fff4e5] text-[#b45309]",
        status === "Nonaktif" && "bg-[#f1f5f9] text-[#475569]",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Aktif" && "bg-[#ea580c]",
          status === "Margin rendah" && "bg-[#f59e0b]",
          status === "Nonaktif" && "bg-[#94a3b8]",
        )}
      />
      {status}
    </span>
  );
}

export function MenuTable({
  menus,
  categories = ["Semua", "Kopi", "Non-Kopi", "Makanan", "Snack"],
  recipes = {},
  onToggleStatus,
  onDuplicate,
  onDelete,
}: MenuTableProps) {
  const confirm = useConfirm();
  const ask = useMenuConfirmation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("Semua");
  const [statusFilter, setStatusFilter] = useState<"Semua" | MenuStatus>("Semua");
  const [sort, setSort] = useState<"default" | "margin" | "name">("default");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openRowMenuId) return;
    function onOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenRowMenuId(null);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenRowMenuId(null);
    }
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [openRowMenuId]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return menus.filter((item) => {
      const matchesCategory =
        category === "Semua" || item.category === category;
      const matchesStatus =
        statusFilter === "Semua" || item.status === statusFilter;
      const matchesQuery =
        !needle ||
        item.name.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle);
      return matchesCategory && matchesStatus && matchesQuery;
    });
  }, [menus, query, category, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    if (sort === "margin") {
      copy.sort(
        (a, b) =>
          marginPercent(b.price, b.hpp) - marginPercent(a.price, a.hpp),
      );
    } else if (sort === "name") {
      copy.sort((a, b) => a.name.localeCompare(b.name, "id"));
    }
    return copy;
  }, [filtered, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const rows = sorted.slice(startIndex, startIndex + PAGE_SIZE);
  const start = sorted.length === 0 ? 0 : startIndex + 1;
  const end = Math.min(startIndex + PAGE_SIZE, sorted.length);

  const allOnPageSelected =
    rows.length > 0 && rows.every((item) => selected.includes(item.id));

  function toggleAllOnPage() {
    if (allOnPageSelected) {
      setSelected((current) =>
        current.filter((id) => !rows.some((item) => item.id === id)),
      );
    } else {
      setSelected((current) => [
        ...new Set([...current, ...rows.map((item) => item.id)]),
      ]);
    }
  }

  function toggleOne(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function cycleStatusFilter() {
    const idx = STATUS_FILTERS.indexOf(statusFilter);
    setStatusFilter(STATUS_FILTERS[(idx + 1) % STATUS_FILTERS.length]);
    setPage(1);
  }

  return (
    <section ref={menuContainerRef} className="card mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
            Daftar Menu
          </h2>
          {selected.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-[12px] font-bold text-brand-deep">
                {selected.length} dipilih
              </span>
              {onToggleStatus ? (
                <button
                  type="button"
                  onClick={async () => {
                    const items = menus.filter((menu) => selected.includes(menu.id));
                    const active = items.filter((menu) => menu.status !== "Nonaktif").length;
                    if (!await confirm({
                      title: "Ubah status menu terpilih?",
                      description: `${active} menu akan dinonaktifkan dan ${items.length - active} menu akan diaktifkan.`,
                      action: "Ubah status",
                      tone: "warning",
                    })) return;
                    for (const item of items) onToggleStatus(item.id);
                    setSelected([]);
                  }}
                  className="rounded-full border border-line bg-white px-2.5 py-1 text-[12px] font-bold text-[#6b5a50] hover:bg-brand-tint"
                >
                  Ubah status
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9b897d]"
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari menu..."
              aria-label="Cari menu di tabel"
              className="h-10 w-[160px] rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60 sm:w-[190px]"
            />
          </div>

          <div className="relative">
            <select
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
              aria-label="Filter kategori menu"
              className="h-10 appearance-none rounded-full border border-line bg-white pl-3.5 pr-8 text-[12px] font-semibold text-[#6b5a50] outline-none transition hover:bg-brand-tint focus:border-[#f5c9a8]"
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9b897d]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSort((current) =>
                current === "default"
                  ? "margin"
                  : current === "margin"
                    ? "name"
                    : "default",
              );
              setPage(1);
            }}
            className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
          >
            <ArrowUpDown size={13} />
            {sort === "default"
              ? "Urutkan"
              : sort === "margin"
                ? "Margin"
                : "Nama"}
          </button>

          <button
            type="button"
            onClick={cycleStatusFilter}
            className={cn(
              "flex h-10 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition",
              statusFilter !== "Semua"
                ? "border-brand/40 bg-brand-tint text-brand-deep"
                : "border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
            )}
          >
            <SlidersHorizontal size={13} />
            <span>{statusFilter === "Semua" ? "Status" : statusFilter}</span>
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[900px] border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#8a7a6e]">
              <th className="w-12 border-b border-line pb-2.5 pl-1">
                <label className="grid h-11 w-11 cursor-pointer place-items-center rounded-lg hover:bg-brand-tint/60">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    aria-label="Pilih semua menu di halaman ini"
                    className="h-4 w-4 cursor-pointer rounded border-line accent-[#ea580c]"
                  />
                </label>
              </th>
              <th className="border-b border-line pb-2.5">Menu</th>
              <th className="border-b border-line pb-2.5">Kategori</th>
              <th className="border-b border-line pb-2.5 text-right">HPP</th>
              <th className="border-b border-line pb-2.5 text-right">
                Harga Jual
              </th>
              <th className="w-36 border-b border-line px-4 pb-2.5">Margin</th>
              <th className="w-40 border-b border-line px-4 pb-2.5">Status</th>
              <th className="w-24 border-b border-line pb-2.5 pr-2 text-right">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => {
              const margin = Math.round(marginPercent(item.price, item.hpp));
              const checked = selected.includes(item.id);
              const hasRecipe = (recipes[item.id]?.lines.length ?? 0) > 0;
              const menuOpen = openRowMenuId === item.id;

              return (
                <tr
                  key={item.id}
                  className="group text-[12px] transition hover:bg-brand-tint/70"
                >
                  <td className="border-b border-line/80 py-2 pl-1">
                    <label className="grid h-11 w-11 cursor-pointer place-items-center rounded-lg hover:bg-brand-tint/60">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(item.id)}
                        aria-label={`Pilih ${item.name}`}
                        className="h-4 w-4 cursor-pointer rounded border-line accent-[#ea580c]"
                      />
                    </label>
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <div className="flex items-center gap-3">
                      <MenuImage
                        imageData={item.imageData}
                        emoji={item.emoji}
                        tint={item.tint}
                        className="h-10 w-10 rounded-xl text-[18px]"
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/menu?id=${encodeURIComponent(item.id)}`}
                          className="block truncate text-[12px] font-bold text-ink hover:text-brand-deep"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-0.5 text-[12px] font-medium text-muted">
                          Terjual {item.sold.toLocaleString("id-ID")} ·{" "}
                          {hasRecipe ? "Resep terhubung" : "Resep belum diisi"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <span className="inline-flex rounded-full bg-brand-tint px-2.5 py-1 text-[12px] font-semibold text-[#6b5a50]">
                      {item.category}
                    </span>
                  </td>
                  <td className="tabular border-b border-line/80 py-3 text-right text-[12px] text-[#6b5a50]">
                    {rupiah(item.hpp)}
                  </td>
                  <td className="tabular border-b border-line/80 py-3 text-right text-[12px] font-bold text-ink">
                    {rupiah(item.price)}
                  </td>
                  <td className="border-b border-line/80 px-4 py-3">
                    <div className="flex items-center gap-3 whitespace-nowrap">
                      <span
                        className={cn(
                          "tabular text-[12px] font-bold",
                          margin >= 40 ? "text-brand" : "text-amber-700",
                        )}
                      >
                        {margin}%
                      </span>
                      <span className="h-1 w-10 overflow-hidden rounded-full bg-brand-soft">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            margin >= 40 ? "bg-brand" : "bg-amber-400",
                          )}
                          style={{ width: `${Math.max(0, Math.min(margin, 100))}%` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="border-b border-line/80 px-4 py-3 whitespace-nowrap">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <div className="relative flex items-center justify-end gap-1">
                      <Link
                        href={`/menu?id=${encodeURIComponent(item.id)}`}
                        aria-label={`Edit ${item.name}`}
                        title="Edit menu & resep"
                        className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-[#8a7a6e] transition hover:bg-white hover:text-brand"
                      >
                        <Pencil size={15} />
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenRowMenuId((cur) =>
                            cur === item.id ? null : item.id,
                          )
                        }
                        aria-label={`Opsi ${item.name}`}
                        aria-expanded={menuOpen}
                        className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-[#8a7a6e] transition hover:bg-white hover:text-brand"
                      >
                        <EllipsisVertical size={15} />
                      </button>

                      {menuOpen ? (
                        <div className="absolute right-0 top-10 z-30 w-44 rounded-2xl border border-line bg-white p-1.5 shadow-[0_18px_36px_-16px_rgba(28,20,16,0.35)]">
                          <Link
                            href={`/menu?id=${encodeURIComponent(item.id)}`}
                            onClick={() => setOpenRowMenuId(null)}
                            className="flex min-h-[36px] items-center gap-2 rounded-xl px-2.5 text-[12px] font-semibold text-ink hover:bg-brand-tint"
                          >
                            <Pencil size={13} />
                            Edit resep
                          </Link>
                          {onToggleStatus ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (await ask.toggle(item)) onToggleStatus(item.id);
                                setOpenRowMenuId(null);
                              }}
                              className="flex min-h-[36px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[12px] font-semibold text-ink hover:bg-brand-tint"
                            >
                              <Power size={13} />
                              {item.status === "Nonaktif"
                                ? "Aktifkan menu"
                                : "Nonaktifkan menu"}
                            </button>
                          ) : null}
                          {onDuplicate ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDuplicate(item.id);
                                setOpenRowMenuId(null);
                              }}
                              className="flex min-h-[36px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[12px] font-semibold text-ink hover:bg-brand-tint"
                            >
                              <Copy size={13} />
                              Duplikasi
                            </button>
                          ) : null}
                          {onDelete ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (await ask.remove(item)) onDelete(item.id);
                                setOpenRowMenuId(null);
                              }}
                              className="flex min-h-[36px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[12px] font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={13} />
                              Hapus menu
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}

            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="border-b border-line/80 py-12 text-center"
                >
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-tint text-brand">
                    <Search size={20} />
                  </div>
                  <p className="mt-3 text-[12px] font-bold text-ink">
                    {menus.length === 0
                      ? "Belum ada menu"
                      : "Menu tidak ditemukan"}
                  </p>
                  <p className="mt-1 text-[12px] text-muted">
                    {menus.length === 0
                      ? "Tambahkan menu pertamamu lewat tombol Tambah Menu."
                      : "Coba kata kunci, kategori, atau filter status lain."}
                  </p>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 text-[12px] sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted">
          Menampilkan{" "}
          <span className="tabular font-bold text-ink">
            {start}–{end}
          </span>{" "}
          dari{" "}
          <span className="tabular font-bold text-ink">{sorted.length}</span>{" "}
          menu
        </p>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={safePage === 1}
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft size={14} />
          </button>

          {pageItems(totalPages, safePage).map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="grid min-h-[44px] min-w-[44px] place-items-center text-[#9b897d]"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => setPage(item)}
                className={cn(
                  "tabular grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-[12px] font-bold transition",
                  item === safePage
                    ? "bg-brand-deep text-white"
                    : "border border-line bg-white text-[#6b5a50] hover:bg-brand-tint",
                )}
              >
                {item}
              </button>
            ),
          )}

          <button
            type="button"
            onClick={() =>
              setPage((current) => Math.min(totalPages, current + 1))
            }
            disabled={safePage === totalPages}
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Halaman berikutnya"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <p className="text-[12px] font-medium text-muted">
          {PAGE_SIZE} menu per halaman
        </p>
      </div>
    </section>
  );
}
