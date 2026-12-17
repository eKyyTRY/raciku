"use client";

import Link from "next/link";
import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, ListChecks, ListFilter, Pencil, Plus } from "lucide-react";
import { useData } from "@/lib/store";
import { applies } from "@/lib/modifiers";
import { cn } from "@/lib/utils";
import { MenuHeader, MenuFilters } from "@/components/menu-modifiers";
import { examples, GroupDetails } from "./group-details";

export default function ModifierPage() {
  return (
    <Suspense>
      <GroupBrowser />
    </Suspense>
  );
}

function GroupBrowser() {
  const { snapshot, menus, hydrated, role } = useData();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Semua");
  const selected = params.get("grup");
  const details = useRef<HTMLElement>(null);
  if (!hydrated)
    return (
      <p role="status" className="py-8 text-sm text-muted">
        Memuat grup…
      </p>
    );
  if (role !== "owner") return null;

  const demo = !snapshot.modifierGroups?.length;
  const groups = demo ? examples : snapshot.modifierGroups!;
  const filtered = groups.filter((g) => {
    const matches = [g.name, ...g.options.map((o) => o.name)].some((name) =>
      name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return matches && (filter === "Semua" || g.active === (filter === "Aktif"));
  });
  const group = filtered.find((g) => g.id === selected) ?? filtered[0];
  const linked = group ? menus.filter((m) => applies(group, m)) : [];
  const editLink =
    group &&
    (demo
      ? "/menu/modifier/tambah?contoh=" + group.id
      : "/menu/modifier/" + encodeURIComponent(group.id) + "/edit");

  return (
    <>
      <MenuHeader modifiers />
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.85fr_1.35fr]">
        <section className="card min-w-0 p-4">
          <h2 className="flex items-center justify-between text-base font-extrabold">
            {demo ? "Contoh grup" : "Daftar grup"}
            <span className="text-xs font-semibold text-muted">
              {demo ? "Belum ada grup" : filtered.length + " dari " + groups.length}
            </span>
          </h2>
          {demo ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Pilih contoh untuk melihat cara kerjanya. Contoh ini belum aktif di kasir.
            </p>
          ) : (
            <div className="mt-3">
              <MenuFilters
                query={query}
                setQuery={setQuery}
                placeholder="Cari grup atau pilihan..."
                options={["Aktif", "Nonaktif"]}
                filter={filter}
                setFilter={setFilter}
              />
            </div>
          )}
          <div className="mt-3 max-h-80 space-y-1 overflow-y-auto xl:max-h-[640px]">
            {filtered.map((g) => {
              const active = g.id === group.id;
              const Icon = g.max === 1 ? ListFilter : ListChecks;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={active}
                  aria-controls="group-detail"
                  onClick={() => {
                    window.history.replaceState(
                      null,
                      "",
                      "/menu/modifier?grup=" + encodeURIComponent(g.id),
                    );
                    if (window.matchMedia("(max-width: 1279px)").matches)
                      details.current?.scrollIntoView({ block: "start" });
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors",
                    active ? "bg-brand-deep text-white" : "hover:bg-brand-tint",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl",
                      active ? "bg-white/15" : "bg-brand-tint text-brand-deep",
                    )}
                  >
                    <Icon aria-hidden size={18} />
                  </span>
                  <span className="min-w-0 flex-1 text-xs">
                    <span className="block truncate font-bold">{g.name}</span>
                    <span
                      className={cn("mt-1 block font-medium", active ? "text-white/90" : "text-muted")}
                    >
                      {g.options.length} pilihan ·{" "}
                      {!g.active ? "Nonaktif" : g.required ? "Wajib" : "Opsional"}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0" aria-hidden />
                </button>
              );
            })}
            {!group && (
              <button
                className="min-h-11 text-xs font-bold text-brand-deep"
                onClick={() => {
                  setFilter("Semua");
                  setQuery("");
                }}
              >
                Hapus filter
              </button>
            )}
          </div>
        </section>
        <section
          ref={details}
          id="group-detail"
          className="card min-w-0 scroll-mt-24 space-y-5 p-4 sm:p-5"
        >
          {!group ? (
            <p className="py-12 text-center text-sm text-muted">
              Grup tidak ditemukan. Coba nama pilihan atau filter lain.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-44">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                    {demo ? "Pratinjau contoh" : group.active ? "Grup aktif" : "Grup nonaktif"}
                  </p>
                  <h2 className="mt-1 wrap-anywhere text-xl font-extrabold tracking-tight">
                    {group.name}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {demo
                      ? "Nama, harga, dan aturan bisa diubah sebelum disimpan."
                      : group.required
                        ? "Minimal satu pilihan harus terisi untuk setiap porsi."
                        : "Pesanan bisa ditambahkan tanpa memilih apa pun."}
                  </p>
                </div>
                <Link
                  href={editLink}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-xs font-bold text-brand-deep hover:bg-brand-tint"
                >
                  {demo ? <Plus size={15} /> : <Pencil size={14} />}{" "}
                  {demo ? "Gunakan contoh" : "Edit grup"}
                </Link>
              </div>
              <GroupDetails group={group} />
              {!demo && (
                <div className="border-t border-line pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <h3 className="text-sm font-extrabold">Menu terhubung ({linked.length})</h3>
                    <span className="text-xs font-semibold text-muted">
                      {group.scope === "all"
                        ? "Semua menu"
                        : group.scope === "menus"
                          ? "Menu tertentu"
                          : group.categories.join(", ")}
                    </span>
                  </div>
                  {linked.length ? (
                    <div className="mt-3 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                      {linked.map((m) => (
                        <Link
                          key={m.id}
                          href={"/menu?id=" + encodeURIComponent(m.id)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold hover:bg-brand-tint"
                        >
                          <span className="wrap-anywhere">{m.name}</span>
                          <ChevronRight className="shrink-0" size={12} />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted">
                      Belum ada menu yang terhubung. Pilih menu melalui Edit grup.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
