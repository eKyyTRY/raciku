import { Check, Circle, CircleDot, Square } from "lucide-react";
import type { ModifierGroup, ModifierOption } from "@/lib/modifiers";
import { cn, rupiah } from "@/lib/utils";
import { useData } from "@/lib/store";

export function newOption(name = "", price = 0, selected = false): ModifierOption {
  return { id: "", name, price, default: selected, active: true, limit: 1, ingredientId: "", amount: 0, stockEffect: "scale", usagePercent: 100, fallbackAmount: 0 };
}

export function emptyGroup(): ModifierGroup {
  return {
    id: "",
    name: "",
    active: true,
    required: false,
    max: 1,
    scope: "menus",
    categories: [],
    menuIds: [],
    excluded: [],
    options: [newOption()],
  };
}

export const examples: ModifierGroup[] = [
  {
    ...emptyGroup(),
    id: "gula",
    name: "Tingkat Gula",
    required: true,
    options: [newOption("Gula normal", 0, true), newOption("Sedikit gula"), newOption("Tanpa gula")],
  },
  {
    ...emptyGroup(),
    id: "es",
    name: "Jumlah Es",
    required: true,
    options: [newOption("Es normal", 0, true), newOption("Sedikit es"), newOption("Tanpa es")],
  },
  {
    ...emptyGroup(),
    id: "topping",
    name: "Topping",
    max: 2,
    options: [newOption("Boba", 3000), newOption("Krim", 5000), newOption("Jeli", 2000)],
  },
];

export function selectionRule(group: ModifierGroup) {
  if (group.max === 1) return group.required ? "Wajib pilih satu" : "Boleh pilih satu";
  if (!group.max) return "Isi batas pilihan";
  return group.required ? "Pilih 1 sampai " + group.max : "Boleh pilih hingga " + group.max;
}

export function GroupDetails({ group }: { group: ModifierGroup }) {
  const { ingredients } = useData();
  const active = group.options.filter((o) => o.active);
  const chosen = active.filter((o) => o.default);
  const extra = chosen.reduce((sum, o) => sum + o.price, 0);
  const quickBlocked = extra > 0 || (group.required && !chosen.length);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold">Pilihan per porsi</h3>
        <span className="rounded-full bg-brand-tint px-3 py-1 text-xs font-bold text-brand-deep">
          {selectionRule(group)}
        </span>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {group.options.map((o, i) => {
          const ingredient = ingredients.find((ing) => ing.id === o.ingredientId);
          const Icon = group.max > 1 ? (o.default ? Check : Square) : o.default ? CircleDot : Circle;
          return (
            <li key={o.id || i} className="flex items-center gap-3 py-3.5">
              <Icon
                size={16}
                aria-hidden
                className={cn("shrink-0", o.default ? "text-brand-deep" : "text-muted")}
              />
              <div className="min-w-0 flex-1 text-[13px] font-bold wrap-anywhere">
                {o.name || "Pilihan " + (i + 1)}
                {(!o.active || o.default) && (
                  <p className="mt-0.5 text-xs font-medium text-muted">
                    {o.active ? "Dipilih otomatis" : "Tidak tampil di kasir"}
                  </p>
                )}
                {ingredient && (
                  <p className="mt-0.5 text-xs font-medium text-muted">
                    {ingredient.name} · {o.stockEffect === "scale" || o.stockEffect === "remove"
                      ? `${o.usagePercent ?? 0}% dari takaran resep${o.fallbackAmount ? ` · ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(o.fallbackAmount)} ${ingredient.usageUnit} jika tidak ada di resep` : ""}`
                      : `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(o.amount)} ${ingredient.usageUnit}${o.stockEffect === "reduce" ? " lebih sedikit dipakai" : " tambahan terpakai"}`}
                  </p>
                )}
                {(o.stockEffect ?? (o.ingredientId ? "add" : "none")) === "none" && (
                  <p className="mt-0.5 text-xs font-medium text-muted">Pemakaian resep tidak berubah</p>
                )}
                {o.limit > 1 && (
                  <p className="text-xs font-medium text-muted">Maksimal {o.limit} kali</p>
                )}
              </div>
              <span className="tabular max-w-[48%] wrap-anywhere text-right text-xs font-bold">
                {o.price ? "+" + rupiah(o.price) : "Gratis"}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 rounded-xl bg-brand-tint p-3.5 text-xs leading-relaxed text-muted">
        <p className="font-bold text-ink">
          {group.active ? "Cara kerja di kasir" : "Grup dinonaktifkan"}
        </p>
        {!group.active
          ? "Seluruh pilihan dalam grup ini disembunyikan dari kasir."
          : quickBlocked
            ? extra
              ? "Kasir perlu meninjau tambahan biaya " + rupiah(extra) + " sebelum menambahkan pesanan."
              : "Kasir harus membuka detail pesanan dan memilih dulu."
            : group.required
              ? "Tombol + menyertakan pilihan otomatis tanpa biaya tambahan."
              : "Tombol + melewati grup ini. Kasir bisa menekan kartu menu untuk memilih tambahan."}
      </div>
    </div>
  );
}
