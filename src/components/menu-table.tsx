"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  EllipsisVertical,
  Pencil,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { categories as defaultCategories, menuMargin, type MenuItem } from "@/lib/data";
import { cn, rupiah } from "@/lib/utils";

type MenuTableProps = {
  menus: MenuItem[];
  categories?: string[];
};

const PAGE_SIZE = 6;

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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-bold",
        status === "Aktif" && "bg-[#fff2e6] text-[#ea580c]",
        status === "Margin rendah" && "bg-[#fff4e5] text-[#b45309]",
        status === "Nonaktif" && "bg-[#f1f5f9] text-[#64748b]",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Aktif" && "bg-[#f97316]",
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
  categories = [...defaultCategories],
}: MenuTableProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("Semua");
  const [sort, setSort] = useState<"default" | "margin" | "name">("default");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return menus.filter((item) => {
      const matchesCategory =
        category === "Semua" || item.category === category;
      const matchesQuery =
        !needle ||
        item.name.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle);
      return matchesCategory && matchesQuery;
    });
  }, [menus, query, category]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    if (sort === "margin") {
      copy.sort((a, b) => menuMargin(b) - menuMargin(a));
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

  return (
    <section className="card mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
            Daftar Menu
          </h2>
          {selected.length > 0 ? (
            <span className="rounded-full bg-brand-soft px-2 py-1 text-[9.5px] font-bold text-brand">
              {selected.length} dipilih
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a3938a]"
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari menu..."
              className="h-9 w-[170px] rounded-full border border-line bg-brand-tint/60 pl-9 pr-3 text-[11px] font-medium text-ink outline-none transition placeholder:text-[#b3a196] focus:border-[#f5c9a8] focus:bg-white focus:ring-2 focus:ring-[#fbe0cc]/60 sm:w-[190px]"
            />
          </div>

          <div className="relative">
            <select
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
              className="h-9 appearance-none rounded-full border border-line bg-white pl-3.5 pr-8 text-[11px] font-semibold text-[#6b5a50] outline-none transition hover:bg-brand-tint focus:border-[#f5c9a8]"
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#a3938a]"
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
            className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[11px] font-semibold text-[#6b5a50] transition hover:bg-brand-tint"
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
            aria-label="Filter lanjutan"
            className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint"
          >
            <SlidersHorizontal size={14} />
          </button>

          <button
            type="button"
            aria-label="Opsi tabel"
            className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint"
          >
            <Ellipsis size={16} />
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[980px] border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#a3938a]">
              <th className="w-10 border-b border-line pb-2.5 pl-1">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={toggleAllOnPage}
                  aria-label="Pilih semua menu di halaman ini"
                  className="h-3.5 w-3.5 cursor-pointer rounded border-line accent-[#ea580c]"
                />
              </th>
              <th className="border-b border-line pb-2.5">Menu</th>
              <th className="border-b border-line pb-2.5">Kategori</th>
              <th className="border-b border-line pb-2.5 text-right">HPP</th>
              <th className="border-b border-line pb-2.5 text-right">
                Harga Jual
              </th>
              <th className="border-b border-line pb-2.5 pl-6">Margin</th>
              <th className="border-b border-line pb-2.5">Status</th>
              <th className="w-20 border-b border-line pb-2.5 text-right">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => {
              const margin = menuMargin(item);
              const checked = selected.includes(item.id);

              return (
                <tr
                  key={item.id}
                  className="group text-[11.5px] transition hover:bg-brand-tint/70"
                >
                  <td className="border-b border-line/80 py-3 pl-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(item.id)}
                      aria-label={`Pilih ${item.name}`}
                      className="h-3.5 w-3.5 cursor-pointer rounded border-line accent-[#ea580c]"
                    />
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[18px]"
                        style={{ backgroundColor: item.tint }}
                      >
                        {item.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-bold text-ink">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[9.5px] font-medium text-muted">
                          Terjual {item.sold}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <span className="inline-flex rounded-full bg-brand-tint px-2.5 py-1 text-[9.5px] font-semibold text-[#6b5a50]">
                      {item.category}
                    </span>
                  </td>
                  <td className="tabular border-b border-line/80 py-3 text-right text-[11px] text-[#6b5a50]">
                    {rupiah(item.hpp)}
                  </td>
                  <td className="tabular border-b border-line/80 py-3 text-right text-[11.5px] font-bold text-ink">
                    {rupiah(item.price)}
                  </td>
                  <td className="border-b border-line/80 py-3 pl-6">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "tabular text-[11px] font-bold",
                          margin >= 40 ? "text-brand" : "text-amber-600",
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
                          style={{ width: `${Math.min(margin, 100)}%` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="border-b border-line/80 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${item.name}`}
                        className="grid h-8 w-8 place-items-center rounded-full text-[#a3938a] transition hover:bg-white hover:text-brand"
                      >
                        <Pencil size={13.5} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Opsi ${item.name}`}
                        className="grid h-8 w-8 place-items-center rounded-full text-[#a3938a] transition hover:bg-white hover:text-brand"
                      >
                        <EllipsisVertical size={15} />
                      </button>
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
                  <p className="mt-1 text-[10.5px] text-muted">
                    {menus.length === 0
                      ? "Tambahkan menu pertamamu lewat tombol Tambah Menu."
                      : "Coba kata kunci atau kategori lain."}
                  </p>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 text-[10.5px] sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted">
          Menampilkan{" "}
          <span className="font-bold text-ink">
            {start}–{end}
          </span>{" "}
          dari <span className="font-bold text-ink">{sorted.length}</span> menu
        </p>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={safePage === 1}
            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft size={14} />
          </button>

          {pageItems(totalPages, safePage).map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="grid h-8 w-8 place-items-center text-[#a3938a]"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => setPage(item)}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-full text-[10.5px] font-bold transition",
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
            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-[#6b5a50] transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Halaman berikutnya"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="flex items-center gap-2 text-muted">
          <span>Tampilkan</span>
          <span className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 font-bold text-ink">
            {PAGE_SIZE}
            <ChevronDown size={12} className="text-[#a3938a]" />
          </span>
        </div>
      </div>
    </section>
  );
}
