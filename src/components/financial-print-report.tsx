import {
  formatAccountingRp,
  type FinancialReportTab,
} from "@/lib/financial-export";
import type {
  BalanceSheet,
  BusinessSettings,
  CashFlowStatement,
  EquityStatement,
  IncomeStatement,
} from "@/types/racik";

interface FinancialPrintReportProps {
  tab: FinancialReportTab;
  reportTitle: string;
  settings: BusinessSettings;
  periodLabel: string;
  asOfLabel: string;
  printedDateLabel: string;
  incomeStatement: IncomeStatement;
  equityStatement: EquityStatement;
  balanceSheet: BalanceSheet;
  cashFlowStatement: CashFlowStatement;
  cashFlowDetail: {
    inventoryCash: number;
    wagesCash: number;
    otherOpexCash: number;
  };
}

export function FinancialPrintReport({
  tab,
  reportTitle,
  settings,
  periodLabel,
  asOfLabel,
  printedDateLabel,
  incomeStatement,
  equityStatement,
  balanceSheet,
  cashFlowStatement,
  cashFlowDetail,
}: FinancialPrintReportProps) {
  const locationText = [settings.city, settings.province, settings.country]
    .filter(Boolean)
    .join(", ");
  const totalCogs = incomeStatement.cogs + incomeStatement.cogsAdjustment;
  const totalKasBank = balanceSheet.assets.cash + balanceSheet.assets.bank;
  const totalAsetLancar = totalKasBank + balanceSheet.assets.inventory;
  const totalPasiva =
    balanceSheet.liabilities.totalLiabilities + balanceSheet.equity.totalEquity;

  return (
    <article
      className="financial-print-report hidden print:block"
      aria-label={`${reportTitle} untuk dicetak`}
    >
      {/* 1-Theme Cohesive Raciku Formal Accounting Header */}
      <header className="fpr-header">
        <div className="fpr-accent-bar" />
        <p className="fpr-company">{settings.name.toLocaleUpperCase("id-ID")}</p>
        <h1 className="fpr-title">{reportTitle.toLocaleUpperCase("id-ID")}</h1>
        <p className="fpr-period">
          {tab === "neraca"
            ? `Per ${asOfLabel} (dalam Rupiah)`
            : `Periode ${periodLabel} (dalam Rupiah)`}
        </p>
        {locationText ? <p className="fpr-meta">{locationText}</p> : null}
      </header>

      {/* 1. LAPORAN LABA RUGI (Multi-step format matching reference) */}
      {tab === "laba_rugi" ? (
        <table className="fpr-table">
          <thead>
            <tr>
              <th className="fpr-col-code">Kode</th>
              <th>Keterangan / Nama Akun</th>
              <th className="fpr-col-amt">Sub-jumlah</th>
              <th className="fpr-col-amt">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="fpr-section-row">
              <td />
              <td colSpan={3}>PENDAPATAN USAHA</td>
            </tr>
            <tr>
              <td className="fpr-code">4-101</td>
              <td className="fpr-indent">Penjualan Kotor</td>
              <td className="fpr-num">{formatAccountingRp(incomeStatement.revenueGross)}</td>
              <td />
            </tr>
            <tr>
              <td className="fpr-code">4-103</td>
              <td className="fpr-indent">Retur &amp; Diskon Penjualan</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(-Math.abs(incomeStatement.discounts))}
              </td>
              <td />
            </tr>
            <tr className="fpr-subtotal-row">
              <td />
              <td>Total Pendapatan Usaha (Penjualan Bersih)</td>
              <td />
              <td className="fpr-num">{formatAccountingRp(incomeStatement.revenueNet)}</td>
            </tr>

            <tr className="fpr-section-row">
              <td />
              <td colSpan={3}>HARGA POKOK PENJUALAN (HPP)</td>
            </tr>
            <tr>
              <td className="fpr-code">5-101</td>
              <td className="fpr-indent">Harga Pokok Penjualan (Moving Average)</td>
              <td className="fpr-num">{formatAccountingRp(incomeStatement.cogs)}</td>
              <td />
            </tr>
            {incomeStatement.cogsAdjustment !== 0 ? (
              <tr>
                <td className="fpr-code">5-110</td>
                <td className="fpr-indent">Penyesuaian &amp; Selisih Persediaan</td>
                <td className="fpr-num">
                  {formatAccountingRp(incomeStatement.cogsAdjustment)}
                </td>
                <td />
              </tr>
            ) : null}
            <tr className="fpr-subtotal-row">
              <td />
              <td>Total Harga Pokok Penjualan (HPP)</td>
              <td />
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(-Math.abs(totalCogs))}
              </td>
            </tr>
            <tr className="fpr-highlight-row">
              <td />
              <td>LABA KOTOR</td>
              <td />
              <td className="fpr-num">{formatAccountingRp(incomeStatement.grossProfit)}</td>
            </tr>

            <tr className="fpr-section-row">
              <td />
              <td colSpan={3}>BEBAN USAHA (OPERASIONAL)</td>
            </tr>
            {incomeStatement.opexBreakdown.length === 0 ? (
              <tr>
                <td />
                <td className="fpr-indent">Belum ada beban operasional tercatat</td>
                <td className="fpr-num">-</td>
                <td />
              </tr>
            ) : (
              incomeStatement.opexBreakdown.map((op, idx) => (
                <tr key={op.accountCode + idx}>
                  <td className="fpr-code">6-10{idx + 1}</td>
                  <td className="fpr-indent">{op.label}</td>
                  <td className="fpr-num">{formatAccountingRp(op.amount)}</td>
                  <td />
                </tr>
              ))
            )}
            <tr className="fpr-subtotal-row">
              <td />
              <td>Total Beban Usaha</td>
              <td />
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(-Math.abs(incomeStatement.totalOpex))}
              </td>
            </tr>

            <tr className="fpr-grand-row">
              <td />
              <td>LABA BERSIH</td>
              <td />
              <td className="fpr-num fpr-doubleline">
                {formatAccountingRp(incomeStatement.netProfit)}
              </td>
            </tr>
          </tbody>
        </table>
      ) : null}

      {/* 2. LAPORAN PERUBAHAN EKUITAS (Classic clean statement) */}
      {tab === "perubahan_ekuitas" ? (
        <table className="fpr-table">
          <thead>
            <tr>
              <th className="fpr-col-code">No</th>
              <th>Komponen Ekuitas</th>
              <th className="fpr-col-amt">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="fpr-code">1</td>
              <td>Modal Awal Periode</td>
              <td className="fpr-num">{formatAccountingRp(equityStatement.openingEquity)}</td>
            </tr>
            <tr>
              <td className="fpr-code">2</td>
              <td>Tambahan Setoran Modal Pemilik</td>
              <td className="fpr-num">
                {formatAccountingRp(equityStatement.ownerContributions)}
              </td>
            </tr>
            <tr>
              <td className="fpr-code">3</td>
              <td>Laba / (Rugi) Bersih Periode Berjalan</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(equityStatement.netProfit)}
              </td>
            </tr>
            <tr>
              <td className="fpr-code">4</td>
              <td>Prive / Penarikan Pemilik (Pengurang)</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(-Math.abs(equityStatement.ownerWithdrawals))}
              </td>
            </tr>
            <tr className="fpr-grand-row">
              <td />
              <td>MODAL AKHIR PERIODE</td>
              <td className="fpr-num fpr-doubleline">
                {formatAccountingRp(equityStatement.closingEquity)}
              </td>
            </tr>
          </tbody>
        </table>
      ) : null}

      {/* 3. NERACA (Classic T-Account 2-Column Side-by-Side, 1 Raciku Theme) */}
      {tab === "neraca" ? (
        <>
          <div className="fpr-neraca-grid">
            <table className="fpr-table">
              <thead>
                <tr>
                  <th colSpan={2}>AKTIVA (ASET)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="fpr-section-row">
                  <td colSpan={2}>Aset Lancar</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Kas di Tangan (1-101)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.cash)}</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Bank / Non-Tunai (1-102)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.bank)}</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Persediaan Bahan Baku (1-103)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.inventory)}</td>
                </tr>
                <tr className="fpr-subtotal-row">
                  <td>Total Aset Lancar</td>
                  <td className="fpr-num">{formatAccountingRp(totalAsetLancar)}</td>
                </tr>
                <tr className="fpr-section-row">
                  <td colSpan={2}>Aset Tetap</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Peralatan Usaha &amp; POS (1-201)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.equipment)}</td>
                </tr>
                <tr className="fpr-subtotal-row">
                  <td>Total Aset Tetap</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.equipment)}</td>
                </tr>
                <tr className="fpr-grand-row">
                  <td>TOTAL AKTIVA</td>
                  <td className="fpr-num fpr-doubleline">
                    {formatAccountingRp(balanceSheet.assets.totalAssets)}
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="fpr-table">
              <thead>
                <tr>
                  <th colSpan={2}>PASIVA (KEWAJIBAN &amp; EKUITAS)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="fpr-section-row">
                  <td colSpan={2}>Kewajiban Lancar</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Utang Usaha &amp; Supplier (2-101)</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.liabilities.accountsPayable)}
                  </td>
                </tr>
                <tr className="fpr-subtotal-row">
                  <td>Total Kewajiban Lancar</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.liabilities.totalLiabilities)}
                  </td>
                </tr>
                <tr className="fpr-section-row">
                  <td colSpan={2}>Ekuitas</td>
                </tr>
                <tr>
                  <td className="fpr-indent">Modal Disetor Pemilik (3-101)</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.equity.ownerCapital)}
                  </td>
                </tr>
                <tr>
                  <td className="fpr-indent">Prive / Penarikan Pemilik (3-102)</td>
                  <td className="fpr-num">
                    {formatAccountingRp(-Math.abs(balanceSheet.equity.ownerPrive))}
                  </td>
                </tr>
                <tr>
                  <td className="fpr-indent">Saldo Laba / (Rugi) Berjalan (3-103)</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.equity.retainedAndCurrentEarnings)}
                  </td>
                </tr>
                <tr className="fpr-subtotal-row">
                  <td>Total Ekuitas</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.equity.totalEquity)}
                  </td>
                </tr>
                <tr className="fpr-grand-row">
                  <td>TOTAL PASIVA</td>
                  <td className="fpr-num fpr-doubleline">
                    {formatAccountingRp(totalPasiva)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="fpr-balance-note">
            <span>Status Keseimbangan (Aktiva = Pasiva):</span>
            <strong>
              {balanceSheet.isBalanced
                ? "BALANCE (SEIMBANG)"
                : "TIDAK SEIMBANG — PERIKSA JURNAL"}
            </strong>
          </div>
        </>
      ) : null}

      {/* 4. ARUS KAS (3-Activity Direct Method) */}
      {tab === "arus_kas" ? (
        <table className="fpr-table">
          <thead>
            <tr>
              <th className="fpr-col-code">Arus</th>
              <th>Uraian Aktivitas Kas</th>
              <th className="fpr-col-amt">Sub-jumlah</th>
              <th className="fpr-col-amt">Jumlah (Rp)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="fpr-section-row">
              <td>A</td>
              <td colSpan={3}>ARUS KAS DARI AKTIVITAS OPERASIONAL</td>
            </tr>
            <tr>
              <td className="fpr-code">Masuk</td>
              <td className="fpr-indent">Penerimaan Kas dari Pelanggan (Penjualan)</td>
              <td className="fpr-num">
                {formatAccountingRp(cashFlowStatement.operating.cashFromSales)}
              </td>
              <td />
            </tr>
            <tr>
              <td className="fpr-code">Keluar</td>
              <td className="fpr-indent">Pembayaran ke Supplier (Pembelian Bahan Baku)</td>
              <td className="fpr-num">{formatAccountingRp(cashFlowDetail.inventoryCash)}</td>
              <td />
            </tr>
            <tr>
              <td className="fpr-code">Keluar</td>
              <td className="fpr-indent">Pembayaran Gaji Karyawan</td>
              <td className="fpr-num">{formatAccountingRp(cashFlowDetail.wagesCash)}</td>
              <td />
            </tr>
            <tr>
              <td className="fpr-code">Keluar</td>
              <td className="fpr-indent">Pembayaran Sewa, Listrik &amp; Operasional Lainnya</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(cashFlowDetail.otherOpexCash)}
              </td>
              <td />
            </tr>
            <tr className="fpr-subtotal-row">
              <td />
              <td>Arus Kas Bersih dari Aktivitas Operasional</td>
              <td />
              <td className="fpr-num">
                {formatAccountingRp(cashFlowStatement.operating.netOperating)}
              </td>
            </tr>

            <tr className="fpr-section-row">
              <td>B</td>
              <td colSpan={3}>ARUS KAS DARI AKTIVITAS INVESTASI</td>
            </tr>
            <tr>
              <td className="fpr-code">Keluar</td>
              <td className="fpr-indent">Pembelian Peralatan Usaha &amp; Perangkat POS</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(cashFlowStatement.investing.cashForEquipment)}
              </td>
              <td />
            </tr>
            <tr className="fpr-subtotal-row">
              <td />
              <td>Arus Kas Bersih dari Aktivitas Investasi</td>
              <td />
              <td className="fpr-num">
                {formatAccountingRp(cashFlowStatement.investing.netInvesting)}
              </td>
            </tr>

            <tr className="fpr-section-row">
              <td>C</td>
              <td colSpan={3}>ARUS KAS DARI AKTIVITAS PENDANAAN</td>
            </tr>
            <tr>
              <td className="fpr-code">Masuk</td>
              <td className="fpr-indent">Tambahan Setoran Modal Pemilik</td>
              <td className="fpr-num">
                {formatAccountingRp(cashFlowStatement.financing.cashFromOwnerCapital)}
              </td>
              <td />
            </tr>
            <tr>
              <td className="fpr-code">Keluar</td>
              <td className="fpr-indent">Penarikan Modal Pemilik (Prive)</td>
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(cashFlowStatement.financing.cashToOwnerPrive)}
              </td>
              <td />
            </tr>
            <tr className="fpr-subtotal-row">
              <td />
              <td>Arus Kas Bersih dari Aktivitas Pendanaan</td>
              <td />
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(cashFlowStatement.financing.netFinancing)}
              </td>
            </tr>

            <tr className="fpr-highlight-row">
              <td />
              <td>Kenaikan / (Penurunan) Bersih Kas</td>
              <td />
              <td className="fpr-num">{formatAccountingRp(cashFlowStatement.netCashFlow)}</td>
            </tr>
            <tr>
              <td />
              <td>Saldo Kas Awal Periode</td>
              <td />
              <td className="fpr-num fpr-subline">
                {formatAccountingRp(cashFlowStatement.openingCash)}
              </td>
            </tr>
            <tr className="fpr-grand-row">
              <td />
              <td>SALDO KAS AKHIR PERIODE</td>
              <td />
              <td className="fpr-num fpr-doubleline">
                {formatAccountingRp(cashFlowStatement.closingCash)}
              </td>
            </tr>
          </tbody>
        </table>
      ) : null}

      {/* 5. CaLK (Formal Numbered Notes + Breakdown) */}
      {tab === "calk" ? (
        <div className="fpr-calk">
          <section className="fpr-calk-block">
            <h2>1. Informasi Umum &amp; Kebijakan Akuntansi</h2>
            <table className="fpr-table">
              <tbody>
                <tr>
                  <td className="fpr-calk-label">Identitas Usaha</td>
                  <td>
                    {settings.name} ({settings.category})
                    {locationText ? ` · ${locationText}` : ""}
                  </td>
                </tr>
                <tr>
                  <td className="fpr-calk-label">Dasar Penyusunan</td>
                  <td>
                    Disusun berdasarkan prinsip SAK EMKM dari catatan transaksi kasir, pembelian
                    bahan baku, dan buku besar otomatis Raciku.
                  </td>
                </tr>
                <tr>
                  <td className="fpr-calk-label">Pengakuan Pendapatan</td>
                  <td>
                    Pendapatan diakui saat transaksi penjualan selesai di kasir (tunai maupun
                    non-tunai QRIS/Kartu/Transfer).
                  </td>
                </tr>
                <tr>
                  <td className="fpr-calk-label">Metode Persediaan</td>
                  <td>
                    Persediaan bahan baku dinilai menggunakan metode Moving Weighted Average.
                    {balanceSheet.hasNegativeInventory
                      ? " Terdapat bahan dengan stok minus yang menunggu verifikasi nota/opname."
                      : ""}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="fpr-calk-block">
            <h2>2. Rincian Kas &amp; Setara Kas</h2>
            <table className="fpr-table">
              <thead>
                <tr>
                  <th>Pos Kas &amp; Rekening</th>
                  <th>Keterangan</th>
                  <th className="fpr-col-amt">Saldo (Rp)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Kas di Tangan (1-101)</td>
                  <td>Uang tunai operasional &amp; laci kasir</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.cash)}</td>
                </tr>
                <tr>
                  <td>Bank &amp; Non-Tunai (1-102)</td>
                  <td>Saldo rekening bank &amp; settlement QRIS/Transfer</td>
                  <td className="fpr-num fpr-subline">
                    {formatAccountingRp(balanceSheet.assets.bank)}
                  </td>
                </tr>
                <tr className="fpr-grand-row">
                  <td colSpan={2}>Total Kas &amp; Setara Kas</td>
                  <td className="fpr-num fpr-doubleline">
                    {formatAccountingRp(totalKasBank)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="fpr-calk-block">
            <h2>3. Ikhtisar Pos Aset, Kewajiban &amp; Kinerja</h2>
            <table className="fpr-table">
              <tbody>
                <tr>
                  <td>Persediaan Bahan Baku (1-103)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.inventory)}</td>
                </tr>
                <tr>
                  <td>Peralatan Usaha &amp; POS (1-201)</td>
                  <td className="fpr-num">{formatAccountingRp(balanceSheet.assets.equipment)}</td>
                </tr>
                <tr>
                  <td>Utang Usaha &amp; Supplier (2-101)</td>
                  <td className="fpr-num">
                    {formatAccountingRp(balanceSheet.liabilities.accountsPayable)}
                  </td>
                </tr>
                <tr>
                  <td>Penjualan Bersih ({periodLabel})</td>
                  <td className="fpr-num">{formatAccountingRp(incomeStatement.revenueNet)}</td>
                </tr>
                <tr className="fpr-subtotal-row">
                  <td>Laba / (Rugi) Bersih ({periodLabel})</td>
                  <td className="fpr-num">{formatAccountingRp(incomeStatement.netProfit)}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      ) : null}

      <footer className="fpr-footer">
        <span>Dicetak melalui Raciku · Laporan Keuangan SAK EMKM</span>
        <span>Tanggal cetak: {printedDateLabel}</span>
      </footer>
    </article>
  );
}
