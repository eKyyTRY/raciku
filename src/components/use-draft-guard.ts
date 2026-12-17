"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirmation-modal";

// Compare controlled values, including button selections, against the last saved state.
export function useDraftGuard(onClose: () => void, ...fields: (string | boolean)[]) {
  const confirm = useConfirm();
  const [initial, setInitial] = useState(fields);
  const dirty = fields.some((value, index) => value !== initial[index]);

  async function discard() {
    return !dirty || confirm({
      title: "Buang perubahan?",
      description: "Isian yang belum disimpan akan hilang. Pilih Kembali untuk melanjutkan pengisian.",
      action: "Buang perubahan",
      tone: "danger",
    });
  }

  async function dismiss() {
    if (await discard()) onClose();
  }

  return { dismiss, discard, setInitial };
}
