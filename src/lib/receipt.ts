import { modifierText } from "@/lib/modifiers";
import type { BusinessSettings, SaleRecord } from "@/types/racik";
import { sanitizeReceiptLogoData } from "@/lib/security/sanitize";
import { jakartaDateLabel, jakartaTimeLabel, rupiah } from "@/lib/utils";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char] ?? char;
  });
}

export function printSaleReceipt(
  sale: SaleRecord,
  settings: Pick<
    BusinessSettings,
    | "name"
    | "receiptLogoData"
    | "receiptAddress"
    | "receiptPhone"
    | "receiptMessage"
    | "receiptPaperWidth"
  >,
): boolean {
  const printWindow = window.open("", "_blank", "popup,width=420,height=720");
  if (!printWindow) return false;

  const itemRows = sale.items
    .map(
      (item) => `
        <div class="item">
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="item-total"><span>${item.qty} × ${rupiah(item.unitPrice)}</span><b>${rupiah(item.qty * item.unitPrice)}</b></div>
          ${item.modifiers?.length ? `<div class="note">${escapeHtml(modifierText(item.modifiers))}</div>` : ""}
          ${item.note ? `<div class="note">${escapeHtml(item.note)}</div>` : ""}
        </div>`,
    )
    .join("");
  const isVoided = sale.status === "voided" || Boolean(sale.voidedAt);
  const title = escapeHtml(settings.name || "Racik");
  const logo = sanitizeReceiptLogoData(settings.receiptLogoData);
  const address = escapeHtml(settings.receiptAddress ?? "");
  const phone = escapeHtml(settings.receiptPhone ?? "");
  const footer = escapeHtml(
    settings.receiptMessage?.trim() || "Simpan struk ini sebagai bukti transaksi.",
  );
  const paperWidth = settings.receiptPaperWidth === 58 ? 58 : 80;

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html lang="id">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Struk ${escapeHtml(sale.id)}</title>
        <style>
          @page { size: ${paperWidth}mm auto; margin: 4mm; }
          * { box-sizing: border-box; }
          body { width: ${paperWidth - 8}mm; margin: 0 auto; color: #1c1410; font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; }
          header { padding: 4mm 0; text-align: center; border-bottom: 1px dashed #777; }
          header img { display: block; max-width: 28mm; max-height: 16mm; object-fit: contain; margin: 0 auto 2mm; }
          h1 { margin: 0; font: 700 17px/1.2 system-ui, sans-serif; overflow-wrap: anywhere; }
          header p { margin: 5px 0 0; color: #51463f; }
          .meta { padding: 3mm 0; border-bottom: 1px dashed #777; font-size: 12px; }
          .meta div { display: flex; justify-content: space-between; gap: 8px; }
          .item { padding: 2.5mm 0; border-bottom: 1px dotted #aaa; }
          .item-name { font-weight: 700; overflow-wrap: anywhere; }
          .item-total { display: flex; justify-content: space-between; gap: 6px; margin-top: 1mm; }
          .note { margin-top: 1mm; color: #51463f; font-size: 12px; }
          .totals { padding-top: 3mm; }
          .line { display: flex; justify-content: space-between; gap: 8px; margin: 1mm 0; }
          .grand { margin-top: 2mm; padding-top: 2mm; border-top: 1px solid #1c1410; font-size: 15px; font-weight: 800; }
          .status { margin-top: 4mm; padding: 2mm; border: 1px solid #777; text-align: center; font-weight: 800; }
          footer { padding: 4mm 0 1mm; border-top: 1px dashed #777; text-align: center; font-size: 12px; }
        </style>
      </head>
      <body>
        <header>${logo ? `<img src="${logo}" alt="Logo usaha">` : ""}<h1>${title}</h1>${address ? `<p>${address}</p>` : ""}${phone ? `<p>${phone}</p>` : ""}<p>Terima kasih atas kunjungan Anda</p></header>
        <section class="meta">
          <div><span>No. transaksi</span><span>${escapeHtml(sale.id)}</span></div>
          <div><span>Tanggal</span><span>${escapeHtml(jakartaDateLabel(sale.occurredAt))}</span></div>
          <div><span>Waktu</span><span>${escapeHtml(jakartaTimeLabel(sale.occurredAt))} WIB</span></div>
          <div><span>Channel</span><span>${escapeHtml(sale.channel)}</span></div>
          <div><span>Pembayaran</span><span>${escapeHtml(sale.paymentMethod)}</span></div>
        </section>
        <main>${itemRows}</main>
        <section class="totals">
          <div class="line"><span>Subtotal</span><span>${rupiah(sale.subtotal)}</span></div>
          ${sale.discount > 0 ? `<div class="line"><span>Diskon</span><span>−${rupiah(sale.discount)}</span></div>` : ""}
          <div class="line grand"><span>Total</span><span>${rupiah(sale.total)}</span></div>
          ${sale.mdrAmount > 0 ? `<div class="line"><span>MDR (${sale.mdrPct}%)</span><span>−${rupiah(sale.mdrAmount)}</span></div><div class="line"><span>Kas bersih</span><b>${rupiah(sale.netCashIn)}</b></div>` : ""}
        </section>
        ${isVoided ? '<div class="status">TRANSAKSI DIBATALKAN</div>' : ""}
        <footer>${footer}</footer>
        <script>window.addEventListener("afterprint", () => window.close()); setTimeout(() => window.print(), 150);</script>
      </body>
    </html>`);
  printWindow.document.close();
  printWindow.opener = null;
  return true;
}
