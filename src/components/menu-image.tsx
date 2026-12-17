"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 100 * 1024;
const MAX_DATA_URL_LENGTH = 140_000;
const MAX_IMAGE_PIXELS = 40_000_000;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Gambar tidak dapat dibaca."));
    reader.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
    reader.readAsDataURL(blob);
  });
}

export async function optimizeUploadedImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Gunakan gambar JPG, PNG, atau WebP.");
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran gambar maksimal 8 MB.");
  }

  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isPng = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
  const isWebp = String.fromCharCode(...header.slice(0, 4)) === "RIFF" && String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  if (
    (file.type === "image/jpeg" && !isJpeg) ||
    (file.type === "image/png" && !isPng) ||
    (file.type === "image/webp" && !isWebp)
  ) {
    throw new Error("Isi berkas tidak cocok dengan format gambar.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    if (
      bitmap.width < 1 ||
      bitmap.height < 1 ||
      bitmap.width * bitmap.height > MAX_IMAGE_PIXELS
    ) {
      throw new Error("Ukuran gambar tidak dapat diproses.");
    }

    for (const maxDimension of [512, 384, 256]) {
      const scale = Math.min(1, maxDimension / bitmap.width, maxDimension / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Browser tidak dapat memproses gambar ini.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.76, 0.6, 0.48]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= MAX_OUTPUT_BYTES) {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;
        }
      }
    }
    throw new Error("Gambar masih terlalu besar setelah diperkecil. Pilih gambar lain.");
  } finally {
    bitmap.close();
  }
}

export function MenuImage({
  imageData,
  emoji,
  tint,
  className,
}: {
  imageData?: string;
  emoji: string;
  tint: string;
  className: string;
}) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden", className)}
      style={{ backgroundColor: tint }}
    >
      {imageData ? (
        // Sanitization only permits small JPEG data URLs; uploaded images are re-encoded before storage.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageData} alt="" draggable={false} className="h-full w-full object-cover" />
      ) : emoji}
    </span>
  );
}

export function MenuImageInput({
  imageData,
  onChange,
  onProcessingChange,
  title = "Gambar produk",
  description = "JPG, PNG, atau WebP · maksimal 8 MB. Gambar diperkecil sebelum disimpan.",
  previewAlt = "Pratinjau gambar produk",
  inputLabel = "Pilih gambar produk",
  disabled = false,
}: {
  imageData?: string;
  onChange: (value?: string) => void;
  onProcessingChange?: (processing: boolean) => void;
  title?: string;
  description?: string;
  previewAlt?: string;
  inputLabel?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(file?: File) {
    if (!file) return;
    setError("");
    setBusy(true);
    onProcessingChange?.(true);
    try {
      onChange(await optimizeUploadedImage(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gambar tidak dapat digunakan.");
    } finally {
      setBusy(false);
      onProcessingChange?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
      <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-tint text-brand-deep">
        {imageData ? (
          // Sanitization only permits small JPEG data URLs; uploaded images are re-encoded before storage.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageData} alt={previewAlt} className="h-full w-full object-cover" />
        ) : (
          <ImagePlus size={22} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{description}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy || disabled}
            className="min-h-10 rounded-full bg-brand-deep px-3.5 text-[12px] font-bold text-white disabled:opacity-60"
          >
            {busy ? "Memproses…" : imageData ? "Ganti gambar" : "Pilih gambar"}
          </button>
          {imageData ? (
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setError("");
              }}
              disabled={busy || disabled}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold text-[#6b5a50] disabled:opacity-60"
            >
              <Trash2 size={13} /> Hapus
            </button>
          ) : null}
        </div>
        {error ? <p role="alert" className="mt-1.5 text-[12px] font-semibold text-rose-700">{error}</p> : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={inputLabel}
        disabled={disabled}
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
    </div>
  );
}
