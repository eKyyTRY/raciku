"use client";

import { useConfirm } from "@/components/confirmation-modal";
import { useData } from "@/lib/store";
import { rupiah } from "@/lib/utils";
import type { MenuItem, RecurringExpense } from "@/types/racik";

export function useDeleteRecurringExpense() {
  const confirm = useConfirm();
  const { deleteRecurringExpense } = useData();
  return async (expense: RecurringExpense) => {
    if (await confirm({
      title: "Hapus biaya rutin?",
      description: `${expense.name} akan dihapus dari daftar biaya rutin. Catatan pengeluaran sebelumnya tetap tersimpan.`,
      action: "Hapus biaya",
      tone: "danger",
    })) deleteRecurringExpense(expense.id);
  };
}

export function useSettlePayable(notify: (message: string) => void) {
  const confirm = useConfirm();
  const { settlePayable } = useData();
  return async (
    type: "purchase" | "expense", id: string, label: string,
    amount: number, account: "1100" | "1110",
  ) => {
    if (!await confirm({
      title: "Lunasi tagihan?",
      description: `${label}\nCatat pelunasan dari ${account === "1100" ? "Kas" : "Bank"} sebesar ${rupiah(amount)}.`,
      action: "Catat pelunasan",
    })) return;
    const result = settlePayable(type, id, amount, undefined, account);
    notify(result.ok
      ? `Pelunasan ${label} sebesar ${rupiah(result.data.paidAmount)} dicatat.`
      : result.error);
  };
}

export function useMenuConfirmation() {
  const confirm = useConfirm();
  return {
    remove: (item: MenuItem) => confirm({
      title: "Hapus menu?",
      description: `${item.name} akan dihapus. Riwayat transaksi tetap tersimpan.`,
      action: "Hapus menu",
      tone: "danger",
    }),
    toggle: (item: MenuItem) => item.status === "Nonaktif" || confirm({
      title: "Nonaktifkan menu?",
      description: `${item.name} tidak akan tersedia di kasir sampai diaktifkan kembali.`,
      action: "Nonaktifkan menu",
      tone: "warning",
    }),
  };
}
