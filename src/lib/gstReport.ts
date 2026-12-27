import * as XLSX from 'xlsx';
import { INDIA_REGIONS } from '../data/indiaRegions';
import type { OrderRecord } from '../types/store';

export type GstPeriodMode = 'monthly' | 'quarterly' | 'custom';

export interface GstReportSettings {
  hsnCode: string;
  gstRate: number;
  sellerState: string;
  platformName: string;
  ecommerceGstin: string;
  deliveredOnly: boolean;
}

export const DEFAULT_GST_SETTINGS: GstReportSettings = {
  hsnCode: '3406',
  gstRate: 12,
  sellerState: 'BIHAR',
  platformName: 'GAVINA CANDLES WEBSITE',
  ecommerceGstin: '',
  deliveredOnly: false,
};

export interface ParsedOrderRow {
  orderId: string;
  orderDateStr: string;
  timestamp: number;
  customer: string;
  phone: string;
  email: string;
  state: string;
  pincode: string;
  itemsSummary: string;
  qty: number;
  status: string;
  paymentMode: string;
  paymentId: string;
  discount: number;
  grossTotal: number;
  taxableValue: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  awb: string;
  isCancelled: boolean;
  cancelledDateStr: string;
  cancelledBy: string;
  cancelReason: string;
  paidOnline: number;
  refundStatus: string;
}

export interface StateGstSummary {
  state: string;
  rate: number;
  orders: number;
  qty: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  grossValue: number;
}

export interface B2cTemplateRow {
  State: string;
  Rate: number;
  'Taxable Value': number;
  'HSN Code (Optional)': string;
  'Invoice Number (for doc summary)': string;
  'Quantity (Optional)': number;
  'Platform/Ledger Name (Optional)': string;
  'GSTIN of e-commerce operator (Optional)': string;
}

export interface GstReportResult {
  includedOrders: ParsedOrderRow[];
  cancelledOrders: ParsedOrderRow[];
  b2cRows: B2cTemplateRow[];
  stateSummary: StateGstSummary[];
  totals: {
    invoiceCount: number;
    totalQty: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalGst: number;
    grossSales: number;
    cancelledCount: number;
    cancelledAmount: number;
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Parse timestamp reliably from order.createdAt or en-IN order.date (dd/mm/yyyy). */
export function parseOrderTimestamp(order: OrderRecord): number {
  if (typeof order.createdAt === 'number' && Number.isFinite(order.createdAt) && order.createdAt > 0) {
    return order.createdAt;
  }
  const raw = String(order.date || '').trim();
  if (raw) {
    // dd/mm/yyyy or dd-mm-yyyy
    const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]) - 1;
      const year = Number(dmy[3]);
      const dt = new Date(year, month, day, 12, 0, 0);
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function formatDateDdMmYyyy(ts: number, fallback = ''): string {
  if (!ts || !Number.isFinite(ts)) return fallback || '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return fallback || '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

const REGION_MATCH_LIST = [...INDIA_REGIONS].sort((a, b) => b.name.length - a.name.length);

/** Extract UPPERCASE Indian State/UT name from an address string. */
export function extractStateFromAddress(address?: string): string {
  if (!address) return 'UNKNOWN';
  const upper = address.toUpperCase();
  for (const reg of REGION_MATCH_LIST) {
    if (upper.includes(reg.name.toUpperCase())) {
      return reg.name.toUpperCase();
    }
  }
  // Handle common short/alternate spellings
  if (upper.includes('NEW DELHI') || upper.includes('NCR')) return 'DELHI';
  if (upper.includes('ORISSA')) return 'ODISHA';
  if (upper.includes('PONDICHERRY')) return 'PUDUCHERRY';
  if (upper.includes('UTTARANCHAL')) return 'UTTARAKHAND';
  return 'UNKNOWN';
}

function extractPincodeFromAddress(address?: string): string {
  if (!address) return '';
  const match = address.match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

function extractOrderQuantity(order: OrderRecord): number {
  if (Array.isArray(order.orderItems) && order.orderItems.length > 0) {
    const sum = order.orderItems.reduce((acc, item) => acc + Math.max(0, Number(item.qty) || 0), 0);
    if (sum > 0) return sum;
  }
  const text = String(order.items || '');
  const matches = [...text.matchAll(/[x×]\s*(\d+)/gi)];
  if (matches.length > 0) {
    const sum = matches.reduce((acc, m) => acc + (Number(m[1]) || 0), 0);
    if (sum > 0) return sum;
  }
  return 1;
}

function getPaidOnlineAmount(order: OrderRecord): number {
  if (typeof order.advanceAmount === 'number' && Number.isFinite(order.advanceAmount)) {
    return Math.max(0, order.advanceAmount);
  }
  return Math.max(0, Number(order.total) || 0);
}

/** Return inclusive start/end local timestamps for a YYYY-MM month string. */
export function getMonthRange(yearMonth: string): {
  startTs: number;
  endTs: number;
  label: string;
  fileSlug: string;
} {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const start = new Date(year, monthIdx, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIdx + 1, 0, 23, 59, 59, 999);
  const monthName = start.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const slug = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  return { startTs: start.getTime(), endTs: end.getTime(), label: monthName, fileSlug: slug };
}

/** Return inclusive start/end local timestamps for Indian Financial Year quarters (Apr–Mar). */
export function getQuarterRange(
  fyStartYear: number,
  quarter: 1 | 2 | 3 | 4,
): {
  startTs: number;
  endTs: number;
  label: string;
  fileSlug: string;
} {
  const fyShort = String((fyStartYear + 1) % 100).padStart(2, '0');
  let start: Date;
  let end: Date;
  let monthsText: string;

  if (quarter === 1) {
    start = new Date(fyStartYear, 3, 1, 0, 0, 0, 0); // Apr
    end = new Date(fyStartYear, 5, 30, 23, 59, 59, 999); // Jun
    monthsText = `Apr–Jun ${fyStartYear}`;
  } else if (quarter === 2) {
    start = new Date(fyStartYear, 6, 1, 0, 0, 0, 0); // Jul
    end = new Date(fyStartYear, 8, 30, 23, 59, 59, 999); // Sep
    monthsText = `Jul–Sep ${fyStartYear}`;
  } else if (quarter === 3) {
    start = new Date(fyStartYear, 9, 1, 0, 0, 0, 0); // Oct
    end = new Date(fyStartYear, 11, 31, 23, 59, 59, 999); // Dec
    monthsText = `Oct–Dec ${fyStartYear}`;
  } else {
    start = new Date(fyStartYear + 1, 0, 1, 0, 0, 0, 0); // Jan
    end = new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999); // Mar
    monthsText = `Jan–Mar ${fyStartYear + 1}`;
  }

  return {
    startTs: start.getTime(),
    endTs: end.getTime(),
    label: `FY ${fyStartYear}-${fyShort} Q${quarter} (${monthsText})`,
    fileSlug: `FY${fyStartYear}-${fyShort}_Q${quarter}`,
  };
}

/** Return inclusive start/end local timestamps for custom YYYY-MM-DD dates. */
export function getCustomRange(
  fromDate: string,
  toDate: string,
): {
  startTs: number;
  endTs: number;
  label: string;
  fileSlug: string;
} {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const start = new Date(fy, (fm || 1) - 1, fd || 1, 0, 0, 0, 0);
  const end = new Date(ty, (tm || 1) - 1, td || 1, 23, 59, 59, 999);
  const startTs = Number.isNaN(start.getTime()) ? 0 : start.getTime();
  const endTs = Number.isNaN(end.getTime()) ? Date.now() : end.getTime();
  return {
    startTs: Math.min(startTs, endTs),
    endTs: Math.max(startTs, endTs),
    label: `${fromDate} to ${toDate}`,
    fileSlug: `${fromDate}_to_${toDate}`,
  };
}

export function buildGstReport(
  orders: OrderRecord[],
  settings: GstReportSettings,
  startTs: number,
  endTs: number,
): GstReportResult {
  const rate = Math.max(0, Math.min(100, Number(settings.gstRate) || 0));
  const sellerStateUpper = (settings.sellerState || 'BIHAR').trim().toUpperCase();
  const hsnClean = (settings.hsnCode || '').trim();
  const platformClean = (settings.platformName || '').trim();
  const gstinClean = (settings.ecommerceGstin || '').trim().toUpperCase();

  const includedOrders: ParsedOrderRow[] = [];
  const cancelledOrders: ParsedOrderRow[] = [];

  for (const order of orders) {
    const ts = parseOrderTimestamp(order);
    if (ts < startTs || ts > endTs) continue;

    const grossTotal = round2(Math.max(0, Number(order.total) || 0));
    const taxableValue = rate > 0 ? round2(grossTotal / (1 + rate / 100)) : grossTotal;
    const totalGst = round2(grossTotal - taxableValue);
    const state = extractStateFromAddress(order.address);
    const isIntraState = state === sellerStateUpper;
    const cgst = isIntraState ? round2(totalGst / 2) : 0;
    const sgst = isIntraState ? round2(totalGst - cgst) : 0;
    const igst = isIntraState ? 0 : totalGst;

    const isCancelled = order.status === 'Cancelled';
    const row: ParsedOrderRow = {
      orderId: order.orderId || order.id,
      orderDateStr: formatDateDdMmYyyy(ts, order.date),
      timestamp: ts,
      customer: order.customer || '',
      phone: order.phone || '',
      email: order.email && order.email !== 'Guest' ? order.email : '',
      state,
      pincode: extractPincodeFromAddress(order.address),
      itemsSummary: order.items || '',
      qty: extractOrderQuantity(order),
      status: order.status || 'Order Placed',
      paymentMode: order.payment === 'PARTIAL_50' ? '50% Partial COD' : 'Prepaid',
      paymentId: order.paymentId || '',
      discount: round2(Math.max(0, Number(order.discount) || 0)),
      grossTotal,
      taxableValue,
      gstRate: rate,
      cgst,
      sgst,
      igst,
      totalGst,
      awb: order.awb || '',
      isCancelled,
      cancelledDateStr: order.cancelledAt ? formatDateDdMmYyyy(order.cancelledAt) : '—',
      cancelledBy: order.cancelledBy === 'admin' ? 'Seller' : 'Customer',
      cancelReason: order.cancelReason || '—',
      paidOnline: round2(getPaidOnlineAmount(order)),
      refundStatus: order.refundStatus || 'Pending',
    };

    if (isCancelled) {
      cancelledOrders.push(row);
    } else if (!settings.deliveredOnly || order.status === 'Delivered') {
      includedOrders.push(row);
    }
  }

  includedOrders.sort((a, b) => a.timestamp - b.timestamp);
  cancelledOrders.sort((a, b) => a.timestamp - b.timestamp);

  // Sheet 1: Exact 8 columns matching b2c-template_c53f7a11.pdf
  const b2cRows: B2cTemplateRow[] = includedOrders.map((row) => ({
    State: row.state,
    Rate: row.gstRate,
    'Taxable Value': row.taxableValue,
    'HSN Code (Optional)': hsnClean,
    'Invoice Number (for doc summary)': row.orderId,
    'Quantity (Optional)': row.qty,
    'Platform/Ledger Name (Optional)': platformClean,
    'GSTIN of e-commerce operator (Optional)': gstinClean,
  }));

  // Sheet 2: State-wise summary
  const summaryMap = new Map<string, StateGstSummary>();
  for (const row of includedOrders) {
    const key = `${row.state}__${row.gstRate}`;
    const existing = summaryMap.get(key);
    if (existing) {
      existing.orders += 1;
      existing.qty += row.qty;
      existing.taxableValue = round2(existing.taxableValue + row.taxableValue);
      existing.cgst = round2(existing.cgst + row.cgst);
      existing.sgst = round2(existing.sgst + row.sgst);
      existing.igst = round2(existing.igst + row.igst);
      existing.totalGst = round2(existing.totalGst + row.totalGst);
      existing.grossValue = round2(existing.grossValue + row.grossTotal);
    } else {
      summaryMap.set(key, {
        state: row.state,
        rate: row.gstRate,
        orders: 1,
        qty: row.qty,
        taxableValue: row.taxableValue,
        cgst: row.cgst,
        sgst: row.sgst,
        igst: row.igst,
        totalGst: row.totalGst,
        grossValue: row.grossTotal,
      });
    }
  }
  const stateSummary = [...summaryMap.values()].sort((a, b) => b.grossValue - a.grossValue);

  const totals = {
    invoiceCount: includedOrders.length,
    totalQty: includedOrders.reduce((s, r) => s + r.qty, 0),
    taxableValue: round2(includedOrders.reduce((s, r) => s + r.taxableValue, 0)),
    cgst: round2(includedOrders.reduce((s, r) => s + r.cgst, 0)),
    sgst: round2(includedOrders.reduce((s, r) => s + r.sgst, 0)),
    igst: round2(includedOrders.reduce((s, r) => s + r.igst, 0)),
    totalGst: round2(includedOrders.reduce((s, r) => s + r.totalGst, 0)),
    grossSales: round2(includedOrders.reduce((s, r) => s + r.grossTotal, 0)),
    cancelledCount: cancelledOrders.length,
    cancelledAmount: round2(cancelledOrders.reduce((s, r) => s + r.grossTotal, 0)),
  };

  return { includedOrders, cancelledOrders, b2cRows, stateSummary, totals };
}

function setColumnWidths(ws: XLSX.WorkSheet, widths: number[]): void {
  ws['!cols'] = widths.map((wch) => ({ wch }));
}

export function downloadGstExcel(report: GstReportResult, fileSlug: string): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Exact B2C Template matching uploaded PDF
  const b2cHeaders = [
    'State',
    'Rate',
    'Taxable Value',
    'HSN Code (Optional)',
    'Invoice Number (for doc summary)',
    'Quantity (Optional)',
    'Platform/Ledger Name (Optional)',
    'GSTIN of e-commerce operator (Optional)',
  ];
  const wsB2c = XLSX.utils.json_to_sheet(report.b2cRows, { header: b2cHeaders });
  setColumnWidths(wsB2c, [24, 8, 16, 20, 32, 18, 30, 36]);
  XLSX.utils.book_append_sheet(wb, wsB2c, 'B2C GST Template');

  // Sheet 2: State-wise GST Summary
  const summarySheetRows = report.stateSummary.map((s) => ({
    State: s.state,
    'GST Rate %': s.rate,
    Orders: s.orders,
    Quantity: s.qty,
    'Taxable Value': s.taxableValue,
    CGST: s.cgst,
    SGST: s.sgst,
    IGST: s.igst,
    'Total GST': s.totalGst,
    'Gross Invoice Value': s.grossValue,
  }));
  if (summarySheetRows.length > 0) {
    summarySheetRows.push({
      State: 'TOTAL',
      'GST Rate %': 0,
      Orders: report.totals.invoiceCount,
      Quantity: report.totals.totalQty,
      'Taxable Value': report.totals.taxableValue,
      CGST: report.totals.cgst,
      SGST: report.totals.sgst,
      IGST: report.totals.igst,
      'Total GST': report.totals.totalGst,
      'Gross Invoice Value': report.totals.grossSales,
    });
  }
  const wsSummary = XLSX.utils.json_to_sheet(summarySheetRows, {
    header: [
      'State',
      'GST Rate %',
      'Orders',
      'Quantity',
      'Taxable Value',
      'CGST',
      'SGST',
      'IGST',
      'Total GST',
      'Gross Invoice Value',
    ],
  });
  setColumnWidths(wsSummary, [24, 12, 10, 10, 16, 12, 12, 12, 14, 20]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'State-wise Summary');

  // Sheet 3: All Sales Register
  const salesRows = report.includedOrders.map((r) => ({
    'Invoice No': r.orderId,
    Date: r.orderDateStr,
    Customer: r.customer,
    Phone: r.phone,
    Email: r.email,
    State: r.state,
    Pincode: r.pincode,
    Items: r.itemsSummary,
    Qty: r.qty,
    Status: r.status,
    'Payment Mode': r.paymentMode,
    'Payment ID': r.paymentId,
    Discount: r.discount,
    'Gross Total': r.grossTotal,
    'Taxable Value': r.taxableValue,
    'GST Rate %': r.gstRate,
    CGST: r.cgst,
    SGST: r.sgst,
    IGST: r.igst,
    'Total GST': r.totalGst,
    AWB: r.awb,
  }));
  const wsSales = XLSX.utils.json_to_sheet(salesRows, {
    header: [
      'Invoice No',
      'Date',
      'Customer',
      'Phone',
      'Email',
      'State',
      'Pincode',
      'Items',
      'Qty',
      'Status',
      'Payment Mode',
      'Payment ID',
      'Discount',
      'Gross Total',
      'Taxable Value',
      'GST Rate %',
      'CGST',
      'SGST',
      'IGST',
      'Total GST',
      'AWB',
    ],
  });
  setColumnWidths(wsSales, [
    18, 12, 20, 14, 24, 20, 10, 34, 6, 16, 16, 22, 10, 13, 14, 11, 10, 10, 10, 12, 18,
  ]);
  XLSX.utils.book_append_sheet(wb, wsSales, 'All Sales Register');

  // Sheet 4: Cancelled & Refunds
  const cancelledRows = report.cancelledOrders.map((r) => ({
    'Order ID': r.orderId,
    'Order Date': r.orderDateStr,
    'Cancelled Date': r.cancelledDateStr,
    'Cancelled By': r.cancelledBy,
    Reason: r.cancelReason,
    Customer: r.customer,
    State: r.state,
    'Order Total': r.grossTotal,
    'Paid Online': r.paidOnline,
    'Refund Status': r.refundStatus,
    'Payment ID': r.paymentId,
  }));
  const wsCancel = XLSX.utils.json_to_sheet(cancelledRows, {
    header: [
      'Order ID',
      'Order Date',
      'Cancelled Date',
      'Cancelled By',
      'Reason',
      'Customer',
      'State',
      'Order Total',
      'Paid Online',
      'Refund Status',
      'Payment ID',
    ],
  });
  setColumnWidths(wsCancel, [18, 12, 14, 14, 30, 20, 20, 13, 13, 15, 22]);
  XLSX.utils.book_append_sheet(wb, wsCancel, 'Cancelled & Refunds');

  const safeSlug = fileSlug.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `GAVINA_GST_Report_${safeSlug}.xlsx`);
}

export function downloadB2cCsv(report: GstReportResult, fileSlug: string): void {
  const b2cHeaders = [
    'State',
    'Rate',
    'Taxable Value',
    'HSN Code (Optional)',
    'Invoice Number (for doc summary)',
    'Quantity (Optional)',
    'Platform/Ledger Name (Optional)',
    'GSTIN of e-commerce operator (Optional)',
  ];
  const ws = XLSX.utils.json_to_sheet(report.b2cRows, { header: b2cHeaders });
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeSlug = fileSlug.replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = `GAVINA_B2C_GST_${safeSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
