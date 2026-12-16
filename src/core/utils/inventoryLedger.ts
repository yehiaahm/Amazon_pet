/** One row of GET /v1/inventory/fifo/ledger/{variantId} — only the fields the UI reads. */
export interface RawLedgerEntry {
  id: string;
  transactionType: string;
  referenceType?: string | null;
  referenceId?: string | null;
  quantityChange: number;
  totalCost?: number | string | null;
  createdAt: string;
  productVariant?: { stockQuantity?: number | null } | null;
  inventoryBatch?: {
    purchaseInvoice?: { id?: string; invoiceNumber?: string; supplierName?: string } | null;
  } | null;
}

export interface LedgerRow {
  id: string;
  typeLabel: string;
  quantityChange: number;
  balanceBefore: number;
  balanceAfter: number;
  totalCost: number;
  reference: string;
  createdAt: string;
  dateLabel: string;
  /** Everything the table search box should match, joined into one field. */
  searchText: string;
}

const TYPE_LABELS: Record<string, string> = {
  PURCHASE_RECEIPT: 'فاتورة شراء',
  OPENING_ADJUSTMENT: 'رصيد افتتاحي / زيادة تسوية',
  SALE_DEDUCTION: 'بيع',
  CUSTOMER_RETURN: 'مرتجع من عميل',
  SUPPLIER_RETURN: 'مرتجع للمورد',
  SHRINKAGE_ADJUSTMENT: 'عجز / نقص تسوية',
  EXPIRED_WRITE_OFF: 'إعدام منتهي الصلاحية',
  TRANSFER_OUT: 'تحويل صادر',
  TRANSFER_IN: 'تحويل وارد',
};

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Ledger timestamps are UTC instants; show them on the shop's clock, not the device's.
const cairoDateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** `2026-12-15 17:46` in Cairo time. */
export function formatLedgerDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '';
  const parts = Object.fromEntries(cairoDateTime.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function describeReference(entry: RawLedgerEntry): string {
  const refId = entry.referenceId?.trim() ?? '';
  const invoice = entry.inventoryBatch?.purchaseInvoice;
  // A sale also carries the purchase invoice its batch came from, so match on the reference itself.
  if (invoice?.invoiceNumber && invoice.id === refId) {
    return invoice.supplierName ? `${invoice.invoiceNumber} — ${invoice.supplierName}` : invoice.invoiceNumber;
  }
  // Generated ids (write-offs, refunds, stock corrections) mean nothing to the reader.
  if (!refId || UUID_PATTERN.test(refId) || refId === 'COUNT_DISCREPANCY') return '—';
  return refId;
}

/**
 * Turns the server's newest-first ledger into display rows with the stock balance before and after
 * each movement. Balances are summed from zero starting at the oldest movement.
 */
export function buildLedgerRows(entries: RawLedgerEntry[]): LedgerRow[] {
  // Stock in before stock out within the same second, so a tie never shows a false negative balance.
  const oldestFirst = [...entries].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || b.quantityChange - a.quantityChange
  );

  let balance = 0;
  const rows = oldestFirst.map((entry) => {
    const balanceBefore = balance;
    balance += entry.quantityChange;
    const typeLabel = TYPE_LABELS[entry.transactionType] ?? entry.transactionType;
    const reference = describeReference(entry);
    const dateLabel = formatLedgerDate(entry.createdAt);
    return {
      id: entry.id,
      typeLabel,
      quantityChange: entry.quantityChange,
      balanceBefore,
      balanceAfter: balance,
      totalCost: Number(entry.totalCost) || 0,
      reference,
      createdAt: entry.createdAt,
      dateLabel,
      searchText: `${typeLabel} ${reference} ${dateLabel}`,
    };
  });
  return rows.reverse();
}

/**
 * The recorded stock when it disagrees with the ledger total, otherwise null. Read from the ledger
 * response itself so both numbers come from the same moment.
 */
export function findStockMismatch(entries: RawLedgerEntry[], rows: LedgerRow[]): number | null {
  const stock = entries[0]?.productVariant?.stockQuantity;
  if (stock === undefined || stock === null || rows.length === 0) return null;
  return stock === rows[0].balanceAfter ? null : stock;
}
