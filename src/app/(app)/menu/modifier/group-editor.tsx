"use client";

import { RouteLoading } from "@/components/loading/page-skeleton";
import { LocalizedNumberInput } from "@/components/localized-number-input";

import { emptyGroup, examples, GroupDetails, newOption } from "./group-details";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { makeKey } from "@/lib/utils";
import { useData } from "@/lib/store";
import {
  applies,
  assignGroups,
  validGroup,
  type ModifierGroup,
  type ModifierOption,
} from "@/lib/modifiers";
import { useMenuOptions } from "../use-menu-options";
import { useDraftGuard } from "@/components/use-draft-guard";
import { SegmentedControl } from "@/components/segmented-control";

const input =
  "mt-1.5 block h-11 w-full min-w-0 rounded-xl border border-line bg-brand-tint/40 px-3 text-sm font-medium outline-none focus:border-brand-deep focus:bg-white";
const check =
  "flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-semibold has-disabled:cursor-default has-disabled:text-muted [&_input]:size-4 [&_input]:shrink-0";
const assignmentCheck =
  "flex min-h-11 w-full min-w-0 cursor-pointer items-start gap-2 py-2 text-[13px] font-semibold [&_input]:mt-1 [&_input]:size-4 [&_input]:shrink-0";
const panel = "card min-w-0 space-y-4 p-4 sm:p-6";
const action =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-brand-deep hover:bg-brand-tint";

function optionUsagePercent(option: ModifierOption) {
  if (option.stockEffect === "remove") return 0;
  return option.usagePercent ?? 100;
}

function createGroup(exampleId: string | null): ModifierGroup {
  const source = examples.find((g) => g.id === exampleId) ?? emptyGroup();
  return {
    ...source,
    id: makeKey("grup"),
    options: source.options.map((o) => ({ ...o, id: makeKey("opsi") })),
  };
}

export default function GroupEditor() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <GroupLoader />
    </Suspense>
  );
}

function GroupLoader() {
  const { id } = useParams<{ id?: string }>();
  const example = useSearchParams().get("contoh");
  const [revision, setRevision] = useState(0);
  const { snapshot, role } = useData();
  if (role !== "owner") return null;
  const group = snapshot.modifierGroups?.find((g) => g.id === id);
  if (id && !group) return <p className="py-8">Grup tidak ditemukan.</p>;
  return (
    <Editor
      key={JSON.stringify([id, example, revision])}
      initial={group}
      example={example}
      reset={() => setRevision((current) => current + 1)}
    />
  );
}

function Editor({
  initial,
  example,
  reset,
}: {
  initial?: ModifierGroup;
  example: string | null;
  reset: () => void;
}) {
  const { menus, ingredients, saveModifierGroup, snapshot } = useData();
  const { categoryOptions } = useMenuOptions();
  const router = useRouter();
  const [group, setGroup] = useState<ModifierGroup>(() => initial ?? createGroup(example));
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  function leave(id?: string) {
    router.push(id ? "/menu/modifier?grup=" + encodeURIComponent(id) : "/menu/modifier");
    reset();
  }
  const { dismiss } = useDraftGuard(() => leave(initial?.id), JSON.stringify(group));
  const visibleMenus = menus.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()));
  const count = menus.filter((m) => applies(group, m)).length;

  function patch(changes: Partial<ModifierGroup>) {
    setError("");
    setGroup({ ...group, ...changes });
  }

  function update(option: ModifierOption, changes: Partial<ModifierOption>) {
    patch({
      options: group.options.map((o) =>
        o.id === option.id
          ? { ...o, ...changes }
          : changes.default && group.max === 1
            ? { ...o, default: false }
            : o,
      ),
    });
  }

  function setMax(max: number) {
    if (!max) return patch({ max });
    const firstDefault = group.options.find((o) => o.default);
    patch({
      max,
      options: group.options.map((o) => ({
        ...o,
        limit: Math.min(o.limit, max),
        default: max === 1 ? o === firstDefault : o.default,
      })),
    });
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const clean = {
      ...group,
      name: group.name.trim(),
      options: group.options.map((o) => {
        return {
          ...o,
          name: o.name.trim(),
          stockEffect: "scale" as const,
          amount: 0,
          usagePercent: optionUsagePercent(o),
          fallbackAmount: o.fallbackAmount ?? 0,
        };
      }),
    };
    if (
      snapshot.modifierGroups?.some(
        (g) => g.id !== clean.id && g.name.toLowerCase() === clean.name.toLowerCase(),
      )
    )
      return setError("Nama grup sudah digunakan.");
    if (clean.scope === "category" && !clean.categories.length)
      return setError("Pilih setidaknya satu kategori.");
    if (clean.options.some((o) => o.ingredientId && !ingredients.some((i) => i.id === o.ingredientId)))
      return setError("Pilih kembali bahan yang sudah tidak tersedia.");
    if (clean.options.some((o) =>
      o.ingredientId &&
      o.usagePercent > 0 &&
      !(o.fallbackAmount > 0) &&
      menus.some((menu) =>
        applies(clean, menu) &&
        !snapshot.recipes[menu.id]?.lines.some((line) => line.ingredientId === o.ingredientId),
      ),
    ))
      return setError("Isi takaran standar add-on untuk bahan yang belum ada di resep menu.");
    if (clean.options.filter((o) => o.default).length > clean.max)
      return setError("Kurangi jumlah pilihan otomatis atau naikkan batas per porsi.");
    if (clean.active && !clean.options.some((o) => o.active))
      return setError("Aktifkan minimal satu pilihan untuk grup aktif.");
    if (!validGroup(clean))
      return setError(
        "Isi nama grup dan gunakan nama yang berbeda untuk setiap pilihan. Periksa harga dan takaran.",
      );
    saveModifierGroup(clean);
    leave(clean.id);
  }

  return (
    <form onSubmit={save} className="w-full py-5 text-[13px] font-semibold accent-brand-deep sm:py-7">
      <button
        type="button"
        className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-muted hover:text-brand-deep"
        onClick={dismiss}
      >
        <ArrowLeft size={16} /> Modifier & Add-on
      </button>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">
        {initial ? "Edit Grup" : "Buat Grup"}
      </h1>
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,30%)]">
        <div className="min-w-0 space-y-5">
          <section className={panel}>
            <h2 className="text-lg font-extrabold">Detail grup</h2>
            <label className="block">
              Nama grup
              <input
                className={input}
                required
                maxLength={60}
                placeholder="Contoh: Tingkat Gula"
                value={group.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <div>
              <p className="mb-2 font-bold">Berapa pilihan yang boleh diambil per porsi?</p>
              <div className="flex flex-wrap items-center gap-3">
                <SegmentedControl
                  label="Jenis pilihan"
                  value={group.max === 1 ? "one" : "many"}
                  options={[
                    ["one", "Pilih satu"],
                    ["many", "Pilih beberapa"],
                  ]}
                  onChange={(mode) => setMax(mode === "one" ? 1 : Math.max(2, group.options.length))}
                />
                {group.max !== 1 && (
                  <label className="flex items-center gap-2">
                    Maksimal
                    <LocalizedNumberInput
                      className="h-11 w-20 rounded-xl border border-line px-3"
                      type="number"
                      required
                      min={2}
                      max={99}
                      value={group.max || ""}
                      onChange={(e) => setMax(e.target.value ? Math.max(2, Number(e.target.value)) : 0)}
                    />
                  </label>
                )}
              </div>
              <p className="mt-2 text-xs font-medium leading-relaxed text-muted">
                {group.max === 1
                  ? "Cocok untuk tingkat gula atau jumlah es."
                  : "Cocok untuk topping. Jika pelanggan memilih boba dua kali, itu dihitung sebagai dua pilihan."}
              </p>
            </div>
            <div className="grid gap-x-6 border-t border-line pt-2 sm:grid-cols-2">
              <label className={check}>
                <input
                  type="checkbox"
                  checked={group.required}
                  onChange={(e) => patch({ required: e.target.checked })}
                />{" "}
                Wajib dipilih saat memesan
              </label>
              <label className={check}>
                <input
                  type="checkbox"
                  checked={group.active}
                  onChange={(e) => patch({ active: e.target.checked })}
                />{" "}
                Tampilkan grup di kasir
              </label>
            </div>
          </section>
          <section className={panel}>
            <h2 className="text-lg font-extrabold">Daftar pilihan</h2>
            <p className="text-xs font-medium leading-relaxed text-muted">
              Harga pilihan mengubah harga jual. HPP menu tetap; HPP transaksi mengikuti bahan yang
              benar-benar terpakai.
            </p>
            {group.options.map((o, i) => (
              <fieldset
                key={o.id}
                className="min-w-0 rounded-2xl border border-line px-3 pb-2 pt-4 sm:px-4"
              >
                <legend className="px-1 text-xs font-bold text-muted">Pilihan {i + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(130px,35%)]">
                  <label>
                    Nama pilihan
                    <input
                      className={input}
                      required
                      maxLength={60}
                      placeholder="Contoh: Less Sugar"
                      value={o.name}
                      onChange={(e) => update(o, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Harga tambahan (Rp)
                    <LocalizedNumberInput
                      className={input}
                      type="number"
                      min={0}
                      max={1000000000}
                      value={o.price || ""}
                      placeholder="0 (gratis)"
                      onChange={(e) => update(o, { price: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    Bahan resep atau topping
                    <select
                      className={input}
                      required
                      value={o.ingredientId}
                      onChange={(e) => update(o, { ingredientId: e.target.value })}
                    >
                      <option value="">Pilih bahan</option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Atur pemakaian resep (%)
                    <LocalizedNumberInput
                      className={input}
                      type="number"
                      min={0}
                      max={200}
                      value={optionUsagePercent(o)}
                      onChange={(e) => update(o, { usagePercent: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    Takaran add-on di luar resep ({ingredients.find((ing) => ing.id === o.ingredientId)?.usageUnit ?? "satuan"})
                    <LocalizedNumberInput
                      className={input}
                      type="number"
                      min={0}
                      max={1000000}
                      step="0.000001"
                      value={o.fallbackAmount || ""}
                      placeholder="Contoh: 30"
                      onChange={(e) => update(o, { fallbackAmount: Number(e.target.value) })}
                    />
                  </label>
                  <p className="text-xs font-medium leading-relaxed text-muted sm:col-span-2">
                    Jika bahan ada di resep, persen mengatur takarannya. Jika belum ada, persen berlaku pada takaran add-on di atas. Contoh: 110% berarti 10% lebih banyak.
                  </p>
                  {group.max > 1 && (
                    <label>
                      Batas jumlah untuk pilihan ini
                      <LocalizedNumberInput
                        className={input}
                        type="number"
                        required
                        min={1}
                        max={group.max}
                        value={o.limit || ""}
                        onChange={(e) => update(o, { limit: Number(e.target.value) })}
                      />
                    </label>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 border-t border-line pt-1">
                  <label className={check}>
                    <input
                      type="checkbox"
                      checked={o.default}
                      disabled={!o.active}
                      onChange={(e) => update(o, { default: e.target.checked })}
                    />{" "}
                    Pilih otomatis saat detail pesanan dibuka
                  </label>
                  <label className={check}>
                    <input
                      type="checkbox"
                      checked={o.active}
                      onChange={(e) => update(o, { active: e.target.checked, default: false })}
                    />{" "}
                    Tampilkan di kasir
                  </label>
                  {group.options.length > 1 && (
                    <button
                      type="button"
                      aria-label={"Hapus pilihan " + (i + 1)}
                      className="ml-auto grid size-11 place-items-center rounded-full text-muted hover:bg-brand-tint"
                      onClick={() =>
                        patch({ options: group.options.filter((item) => item.id !== o.id) })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </fieldset>
            ))}
            <button
              type="button"
              className={action}
              onClick={() =>
                patch({ options: [...group.options, { ...newOption(), id: makeKey("opsi") }] })
              }
            >
              <Plus size={16} /> Tambah pilihan
            </button>
          </section>
        </div>
        <aside className="min-w-0 space-y-5">
          <section className={panel}>
            <h2 className="text-lg font-extrabold">Terapkan ke menu</h2>
            <label className="block">
              Menu mana yang memakai grup ini?
              <select
                className={input}
                value={group.scope}
                onChange={(e) =>
                  patch({ scope: e.target.value as ModifierGroup["scope"], menuIds: [], excluded: [] })
                }
              >
                <option value="menus">Menu tertentu</option>
                <option value="category">Berdasarkan kategori</option>
                <option value="all">Semua menu</option>
              </select>
            </label>
            {group.scope === "category" && (
              <div>
                {categoryOptions.map((c) => (
                  <label className={assignmentCheck} key={c}>
                    <input
                      type="checkbox"
                      checked={group.categories.includes(c)}
                      onChange={(e) =>
                        patch({
                          categories: e.target.checked
                            ? [...group.categories, c]
                            : group.categories.filter((v) => v !== c),
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 break-words">{c}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted">
              {count} menu dipilih.{" "}
              {group.scope === "menus"
                ? "Kamu bisa menghubungkan menu nanti."
                : "Menu baru yang sesuai otomatis terhubung. Hapus centang untuk mengecualikan menu."}
            </p>
            {menus.length > 0 && (
              <>
                <input
                  className={input}
                  type="search"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  aria-label="Cari menu"
                  placeholder="Cari menu"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="max-h-64 min-w-0 divide-y divide-line overflow-x-hidden overflow-y-auto pr-1">
                  {!visibleMenus.length && (
                    <p className="py-3 text-xs text-muted">Tidak ada menu yang cocok.</p>
                  )}
                  {visibleMenus.map((m) => (
                    <label key={m.id} className={assignmentCheck}>
                      <input
                        type="checkbox"
                        checked={applies(group, m)}
                        onChange={(e) =>
                          patch(assignGroups([group], m.id, { [group.id]: e.target.checked })[0])
                        }
                      />
                      <span className="min-w-0 flex-1 break-words">{m.name}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </section>
          <section className={panel}>
            <h2 className="text-lg font-extrabold">Ringkasan grup</h2>
            <GroupDetails group={group} />
            {count === 0 && (
              <p className="text-xs font-medium leading-relaxed text-muted">
                Grup bisa disimpan sekarang. Hubungkan ke menu agar muncul di kasir.
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-rose-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="min-h-11 w-full rounded-full bg-brand-deep text-white hover:bg-orange-900"
            >
              Simpan Grup
            </button>
            <button type="button" className={action + " w-full"} onClick={dismiss}>
              Batal
            </button>
          </section>
        </aside>
      </div>
    </form>
  );
}
