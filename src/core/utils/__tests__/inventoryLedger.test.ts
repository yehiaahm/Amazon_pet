import { describe, expect, it } from 'vitest';
import { buildLedgerRows, findStockMismatch, formatLedgerDate, type RawLedgerEntry } from '../inventoryLedger';

const entry = (over: Partial<RawLedgerEntry>): RawLedgerEntry => ({
  id: 'e',
  transactionType: 'SALE_DEDUCTION',
  quantityChange: -1,
  createdAt: '2026-12-15T10:00:00Z',
  ...over,
});

// Newest first, as the server returns it.
const ledger: RawLedgerEntry[] = [
  entry({
    id: '4', transactionType: 'PURCHASE_RECEIPT', quantityChange: 200, createdAt: '2026-12-16T18:01:06Z',
    referenceId: 'pi-b', productVariant: { stockQuantity: 300 },
    inventoryBatch: { purchaseInvoice: { id: 'pi-b', invoiceNumber: 'PI-2', supplierName: 'مورد ب' } },
  }),
  entry({
    id: '3', createdAt: '2026-12-15T18:44:04Z', referenceId: 'INV-77',
    inventoryBatch: { purchaseInvoice: { id: 'pi-a', invoiceNumber: 'PI-1', supplierName: 'مورد أ' } },
  }),
  entry({
    id: '2', transactionType: 'PURCHASE_RECEIPT', quantityChange: 1, createdAt: '2026-12-15T15:46:42Z',
    referenceId: 'pi-a',
    inventoryBatch: { purchaseInvoice: { id: 'pi-a', invoiceNumber: 'PI-1', supplierName: 'مورد أ' } },
  }),
  entry({
    id: '1', transactionType: 'OPENING_ADJUSTMENT', quantityChange: 100, createdAt: '2026-12-15T15:45:09Z',
    referenceId: '00000000-0000-4000-8000-000000000001',
  }),
];

describe('buildLedgerRows', () => {
  it('computes the balance before and after each movement, newest first', () => {
    expect(buildLedgerRows(ledger).map((r) => [r.id, r.balanceBefore, r.balanceAfter])).toEqual([
      ['4', 100, 300],
      ['3', 101, 100],
      ['2', 100, 101],
      ['1', 0, 100],
    ]);
  });

  it('names the purchase invoice only on movements that refer to it', () => {
    const refs = Object.fromEntries(buildLedgerRows(ledger).map((r) => [r.id, r.reference]));
    expect(refs['2']).toBe('PI-1 — مورد أ');
    expect(refs['3']).toBe('INV-77');
    expect(refs['1']).toBe('—');
  });

  it('puts stock in before stock out when both share a timestamp', () => {
    const rows = buildLedgerRows([
      entry({ id: 'out', quantityChange: -5 }),
      entry({ id: 'in', transactionType: 'PURCHASE_RECEIPT', quantityChange: 5 }),
    ]);
    expect(rows.map((r) => [r.id, r.balanceAfter])).toEqual([['out', 0], ['in', 5]]);
  });

  it('does not reorder the array it was given', () => {
    const ids = ledger.map((e) => e.id);
    buildLedgerRows(ledger);
    expect(ledger.map((e) => e.id)).toEqual(ids);
  });
});

describe('findStockMismatch', () => {
  it('returns null when the ledger total equals the recorded stock', () => {
    expect(findStockMismatch(ledger, buildLedgerRows(ledger))).toBeNull();
  });

  it('returns the recorded stock when it differs', () => {
    const off = [{ ...ledger[0], productVariant: { stockQuantity: 290 } }, ...ledger.slice(1)];
    expect(findStockMismatch(off, buildLedgerRows(off))).toBe(290);
  });

  it('returns null for an item with no movements', () => {
    expect(findStockMismatch([], [])).toBeNull();
  });
});

describe('formatLedgerDate', () => {
  it('shows Cairo time in winter and in summer time', () => {
    expect(formatLedgerDate('2026-12-15T15:46:42Z')).toBe('2026-12-15 17:46');
    expect(formatLedgerDate('2026-07-15T22:30:00Z')).toBe('2026-07-16 01:30');
  });
});
