import { useMemo, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { INDIA_REGIONS } from '../data/indiaRegions';
import type { OrderRecord } from '../types/store';
import {
  buildGstReport,
  DEFAULT_GST_SETTINGS,
  downloadB2cCsv,
  downloadGstExcel,
  getCustomRange,
  getMonthRange,
  getQuarterRange,
  type GstPeriodMode,
  type GstReportSettings,
} from '../lib/gstReport';

interface ReportsTabProps {
  orders: OrderRecord[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type PreviewSheet = 'b2c' | 'state' | 'sales' | 'cancelled';

const GST_RATE_PRESETS = [0, 5, 12, 18];

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function prevYearMonth(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function currentIndianFy(): { fyStartYear: number; quarter: 1 | 2 | 3 | 4 } {
  const now = new Date();
  const m = now.getMonth(); // 0=Jan..11=Dec
  const y = now.getFullYear();
  if (m >= 3 && m <= 5) return { fyStartYear: y, quarter: 1 };
  if (m >= 6 && m <= 8) return { fyStartYear: y, quarter: 2 };
  if (m >= 9 && m <= 11) return { fyStartYear: y, quarter: 3 };
  return { fyStartYear: y - 1, quarter: 4 };
}

function formatInr(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function monthStartIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function ReportsTab({ orders, onNotify }: ReportsTabProps) {
  const defaultFy = useMemo(() => currentIndianFy(), []);
  const [periodMode, setPeriodMode] = useState<GstPeriodMode>('monthly');
  const [selectedMonth, setSelectedMonth] = useState(currentYearMonth);
  const [fyStartYear, setFyStartYear] = useState(defaultFy.fyStartYear);
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(defaultFy.quarter);
  const [fromDate, setFromDate] = useState(monthStartIso);
  const [toDate, setToDate] = useState(todayIso);

  const [settings, setSettings] = useState<GstReportSettings>(DEFAULT_GST_SETTINGS);
  const [previewSheet, setPreviewSheet] = useState<PreviewSheet>('b2c');

  const fyOptions = useMemo(() => {
    const base = defaultFy.fyStartYear;
    return [base - 2, base - 1, base, base + 1];
  }, [defaultFy.fyStartYear]);

  const activeRange = useMemo(() => {
    if (periodMode === 'monthly') return getMonthRange(selectedMonth);
    if (periodMode === 'quarterly') return getQuarterRange(fyStartYear, quarter);
    return getCustomRange(fromDate, toDate);
  }, [periodMode, selectedMonth, fyStartYear, quarter, fromDate, toDate]);

  const report = useMemo(
    () => buildGstReport(orders, settings, activeRange.startTs, activeRange.endTs),
    [orders, settings, activeRange.startTs, activeRange.endTs],
  );

  const handleDownloadExcel = () => {
    if (report.includedOrders.length === 0 && report.cancelledOrders.length === 0) {
      onNotify('No orders found in this selected period to export.', 'info');
      return;
    }
    try {
      downloadGstExcel(report, activeRange.fileSlug);
      onNotify(`Downloaded GAVINA_GST_Report_${activeRange.fileSlug}.xlsx`, 'success');
    } catch {
      onNotify('Could not generate Excel file. Please try again.', 'error');
    }
  };

  const handleDownloadCsv = () => {
    if (report.b2cRows.length === 0) {
      onNotify('No B2C taxable sales in this selected period.', 'info');
      return;
    }
    try {
      downloadB2cCsv(report, activeRange.fileSlug);
      onNotify(`Downloaded GAVINA_B2C_GST_${activeRange.fileSlug}.csv`, 'success');
    } catch {
      onNotify('Could not generate CSV file.', 'error');
    }
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Period Selector & Export Actions */}
      <div className="rounded-xl border border-[#e4ddd3] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#1f1a17]">
              GST &amp; Sales Report Export (.xlsx)
            </h2>
            <p className="mt-0.5 text-xs text-[#6b6058]">
              Generate CA-ready Excel workbooks matching the 8-column B2C GST template, plus
              State-wise summary, full Sales Register, and Cancelled orders.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4ddd3] bg-[#faf8f5] px-4 py-2.5 text-xs font-semibold text-[#1f1a17] hover:bg-[#f2ede6] transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-[#6b6058]" />
              B2C CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2e6b3e] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#245732] transition-colors shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download GST Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Period mode switch */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e4ddd3] pt-4">
          <div className="inline-flex rounded-lg bg-[#f2ede6] p-1">
            {(
              [
                { id: 'monthly', label: 'Monthly' },
                { id: 'quarterly', label: 'Quarterly (FY)' },
                { id: 'custom', label: 'Custom Range' },
              ] as { id: GstPeriodMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPeriodMode(m.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  periodMode === m.id
                    ? 'bg-white text-[#1f1a17] shadow-sm'
                    : 'text-[#6b6058] hover:text-[#1f1a17]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6b6058]">
            <Calendar className="h-3.5 w-3.5 text-[#9c722c]" />
            Period: <strong className="text-[#1f1a17]">{activeRange.label}</strong>
          </span>
        </div>

        {/* Date controls per mode */}
        {periodMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || currentYearMonth())}
              className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setSelectedMonth(currentYearMonth())}
              className="rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(prevYearMonth())}
              className="rounded-lg border border-[#e4ddd3] px-3 py-2 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
            >
              Last Month
            </button>
          </div>
        )}

        {periodMode === 'quarterly' && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={fyStartYear}
              onChange={(e) => setFyStartYear(Number(e.target.value))}
              aria-label="Financial Year"
              className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
            >
              {fyOptions.map((y) => (
                <option key={y} value={y}>
                  FY {y}-{String((y + 1) % 100).padStart(2, '0')}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { q: 1 as const, label: 'Q1 (Apr–Jun)' },
                  { q: 2 as const, label: 'Q2 (Jul–Sep)' },
                  { q: 3 as const, label: 'Q3 (Oct–Dec)' },
                  { q: 4 as const, label: 'Q4 (Jan–Mar)' },
                ] as const
              ).map((item) => (
                <button
                  key={item.q}
                  type="button"
                  onClick={() => setQuarter(item.q)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    quarter === item.q
                      ? 'border-[#1f1a17] bg-[#1f1a17] text-[#faf8f5]'
                      : 'border-[#e4ddd3] bg-white text-[#1f1a17] hover:bg-[#f2ede6]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {periodMode === 'custom' && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* GST Template Configuration Fields */}
        <div className="border-t border-[#e4ddd3] pt-4 space-y-3">
          <p className="text-xs font-semibold text-[#1f1a17]">
            GST Filing Settings (editable for your CA)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                HSN Code (Candles: 3406)
              </label>
              <input
                type="text"
                value={settings.hsnCode}
                onChange={(e) => setSettings((prev) => ({ ...prev, hsnCode: e.target.value }))}
                placeholder="3406"
                className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                GST Rate (%)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={28}
                  step={0.5}
                  value={settings.gstRate}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      gstRate: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-20 rounded-lg border border-[#e4ddd3] px-2.5 py-2 text-sm tabular-nums focus:border-[#b6893a] focus:outline-none"
                />
                <div className="flex gap-1">
                  {GST_RATE_PRESETS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSettings((prev) => ({ ...prev, gstRate: r }))}
                      className={`rounded px-1.5 py-1 text-[11px] font-medium tabular-nums ${
                        settings.gstRate === r
                          ? 'bg-[#1f1a17] text-[#faf8f5]'
                          : 'bg-[#f2ede6] text-[#6b6058] hover:text-[#1f1a17]'
                      }`}
                    >
                      {r}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                Seller Home State (CGST+SGST)
              </label>
              <select
                value={settings.sellerState}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, sellerState: e.target.value }))
                }
                className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
              >
                {INDIA_REGIONS.map((reg) => (
                  <option key={reg.code} value={reg.name.toUpperCase()}>
                    {reg.name.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                Platform / Ledger Name
              </label>
              <input
                type="text"
                value={settings.platformName}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, platformName: e.target.value }))
                }
                placeholder="GAVINA CANDLES WEBSITE"
                className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6b6058] mb-1">
                E-com Operator GSTIN (Optional)
              </label>
              <input
                type="text"
                value={settings.ecommerceGstin}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    ecommerceGstin: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Leave blank for own site"
                className="w-full rounded-lg border border-[#e4ddd3] px-3 py-2 text-sm uppercase tabular-nums focus:border-[#b6893a] focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4f4640] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.deliveredOnly}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, deliveredOnly: e.target.checked }))
              }
              className="accent-[#1f1a17]"
            />
            Include only Delivered orders in GST B2C sales sheets (default includes Active +
            Delivered; Cancelled orders are always separated into Sheet 4)
          </label>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-[11px] text-[#6b6058]">Invoices</p>
          <p className="mt-1 text-xl font-semibold text-[#1f1a17] tabular-nums">
            {report.totals.invoiceCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-[11px] text-[#6b6058]">Qty Sold</p>
          <p className="mt-1 text-xl font-semibold text-[#1f1a17] tabular-nums">
            {report.totals.totalQty}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-[11px] text-[#6b6058]">Taxable Value</p>
          <p className="mt-1 text-xl font-semibold text-[#1f1a17] tabular-nums">
            {formatInr(report.totals.taxableValue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4ddd3] bg-white p-4">
          <p className="text-[11px] text-[#6b6058]">Total GST ({settings.gstRate}%)</p>
          <p className="mt-1 text-xl font-semibold text-[#9c722c] tabular-nums">
            {formatInr(report.totals.totalGst)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2e6b3e]/25 bg-[#2e6b3e]/5 p-4">
          <p className="text-[11px] font-medium text-[#2e6b3e]">Gross Sales</p>
          <p className="mt-1 text-xl font-semibold text-[#2e6b3e] tabular-nums">
            {formatInr(report.totals.grossSales)}
          </p>
        </div>
        <div className="rounded-xl border border-red-200/70 bg-red-50/40 p-4">
          <p className="text-[11px] font-medium text-red-700">Cancelled Excl.</p>
          <p className="mt-1 text-xl font-semibold text-red-700 tabular-nums">
            {report.totals.cancelledCount}
          </p>
        </div>
      </div>

      {/* On-screen preview tabs before download */}
      <div className="rounded-xl border border-[#e4ddd3] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4ddd3] bg-[#faf8f5] px-4 py-3">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'b2c', label: `B2C Template (${report.b2cRows.length})` },
                { id: 'state', label: `State-wise (${report.stateSummary.length})` },
                { id: 'sales', label: `Sales Register (${report.includedOrders.length})` },
                { id: 'cancelled', label: `Cancelled (${report.cancelledOrders.length})` },
              ] as { id: PreviewSheet; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewSheet(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  previewSheet === t.id
                    ? 'bg-[#1f1a17] text-[#faf8f5]'
                    : 'text-[#6b6058] hover:text-[#1f1a17]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2e6b3e] hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Export all 4 sheets (.xlsx)
          </button>
        </div>

        <div className="overflow-x-auto">
          {previewSheet === 'b2c' && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">State</th>
                  <th className="px-4 py-3 whitespace-nowrap">Rate</th>
                  <th className="px-4 py-3 whitespace-nowrap">Taxable Value</th>
                  <th className="px-4 py-3 whitespace-nowrap">HSN Code (Optional)</th>
                  <th className="px-4 py-3 whitespace-nowrap">Invoice Number (for doc summary)</th>
                  <th className="px-4 py-3 whitespace-nowrap">Quantity (Optional)</th>
                  <th className="px-4 py-3 whitespace-nowrap">Platform/Ledger Name (Optional)</th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    GSTIN of e-commerce operator (Optional)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3] tabular-nums">
                {report.b2cRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#6b6058]">
                      No taxable sales in {activeRange.label}.
                    </td>
                  </tr>
                ) : (
                  report.b2cRows.map((row, idx) => (
                    <tr key={`${row['Invoice Number (for doc summary)']}-${idx}`}>
                      <td className="px-4 py-2.5 font-medium text-[#1f1a17] whitespace-nowrap">
                        {row.State}
                      </td>
                      <td className="px-4 py-2.5">{row.Rate}</td>
                      <td className="px-4 py-2.5 font-medium">{row['Taxable Value'].toFixed(2)}</td>
                      <td className="px-4 py-2.5">{row['HSN Code (Optional)'] || '—'}</td>
                      <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                        {row['Invoice Number (for doc summary)']}
                      </td>
                      <td className="px-4 py-2.5">{row['Quantity (Optional)']}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {row['Platform/Ledger Name (Optional)'] || '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {row['GSTIN of e-commerce operator (Optional)'] || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {previewSheet === 'state' && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Rate %</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Taxable Value</th>
                  <th className="px-4 py-3">CGST</th>
                  <th className="px-4 py-3">SGST</th>
                  <th className="px-4 py-3">IGST</th>
                  <th className="px-4 py-3">Total GST</th>
                  <th className="px-4 py-3">Gross Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3] tabular-nums">
                {report.stateSummary.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-sm text-[#6b6058]">
                      No state-wise data for {activeRange.label}.
                    </td>
                  </tr>
                ) : (
                  <>
                    {report.stateSummary.map((s) => (
                      <tr key={`${s.state}-${s.rate}`}>
                        <td className="px-4 py-2.5 font-medium text-[#1f1a17]">{s.state}</td>
                        <td className="px-4 py-2.5">{s.rate}%</td>
                        <td className="px-4 py-2.5">{s.orders}</td>
                        <td className="px-4 py-2.5">{s.qty}</td>
                        <td className="px-4 py-2.5">{s.taxableValue.toFixed(2)}</td>
                        <td className="px-4 py-2.5">{s.cgst.toFixed(2)}</td>
                        <td className="px-4 py-2.5">{s.sgst.toFixed(2)}</td>
                        <td className="px-4 py-2.5">{s.igst.toFixed(2)}</td>
                        <td className="px-4 py-2.5 font-medium">{s.totalGst.toFixed(2)}</td>
                        <td className="px-4 py-2.5 font-semibold text-[#1f1a17]">
                          {s.grossValue.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#faf8f5] font-semibold text-[#1f1a17]">
                      <td className="px-4 py-3">TOTAL</td>
                      <td className="px-4 py-3">—</td>
                      <td className="px-4 py-3">{report.totals.invoiceCount}</td>
                      <td className="px-4 py-3">{report.totals.totalQty}</td>
                      <td className="px-4 py-3">{report.totals.taxableValue.toFixed(2)}</td>
                      <td className="px-4 py-3">{report.totals.cgst.toFixed(2)}</td>
                      <td className="px-4 py-3">{report.totals.sgst.toFixed(2)}</td>
                      <td className="px-4 py-3">{report.totals.igst.toFixed(2)}</td>
                      <td className="px-4 py-3">{report.totals.totalGst.toFixed(2)}</td>
                      <td className="px-4 py-3">{report.totals.grossSales.toFixed(2)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          )}

          {previewSheet === 'sales' && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Invoice No</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">Payment</th>
                  <th className="px-4 py-3 whitespace-nowrap">Taxable</th>
                  <th className="px-4 py-3 whitespace-nowrap">GST</th>
                  <th className="px-4 py-3 whitespace-nowrap">Gross Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3] tabular-nums">
                {report.includedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-sm text-[#6b6058]">
                      No orders in {activeRange.label}.
                    </td>
                  </tr>
                ) : (
                  report.includedOrders.map((r) => (
                    <tr key={r.orderId}>
                      <td className="px-4 py-2.5 font-medium text-[#1f1a17] whitespace-nowrap">
                        {r.orderId}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.orderDateStr}</td>
                      <td className="px-4 py-2.5">{r.customer}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.state}</td>
                      <td className="px-4 py-2.5">{r.qty}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.status}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.paymentMode}</td>
                      <td className="px-4 py-2.5">{r.taxableValue.toFixed(2)}</td>
                      <td className="px-4 py-2.5">{r.totalGst.toFixed(2)}</td>
                      <td className="px-4 py-2.5 font-semibold text-[#1f1a17]">
                        {r.grossTotal.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {previewSheet === 'cancelled' && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e4ddd3] bg-[#faf8f5] font-semibold text-[#6b6058]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Order ID</th>
                  <th className="px-4 py-3 whitespace-nowrap">Order Date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Cancelled Date</th>
                  <th className="px-4 py-3">By</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Order Total</th>
                  <th className="px-4 py-3">Paid Online</th>
                  <th className="px-4 py-3">Refund Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4ddd3] tabular-nums">
                {report.cancelledOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-sm text-[#6b6058]">
                      No cancelled orders in {activeRange.label}.
                    </td>
                  </tr>
                ) : (
                  report.cancelledOrders.map((r) => (
                    <tr key={r.orderId}>
                      <td className="px-4 py-2.5 font-medium text-[#1f1a17] whitespace-nowrap">
                        {r.orderId}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.orderDateStr}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.cancelledDateStr}</td>
                      <td className="px-4 py-2.5">{r.cancelledBy}</td>
                      <td className="px-4 py-2.5">{r.customer}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.state}</td>
                      <td className="px-4 py-2.5">{r.grossTotal.toFixed(2)}</td>
                      <td className="px-4 py-2.5">{r.paidOnline.toFixed(2)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.refundStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[#6b6058]">
        Note: Prices are treated as GST-inclusive (`Taxable Value = Gross ÷ (1 + Rate/100)`).
        Orders from <strong>{settings.sellerState}</strong> split tax into CGST + SGST; other
        states use IGST. Confirm HSN code &amp; tax rate with your CA before filing.
      </p>
    </div>
  );
}
