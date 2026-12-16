import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../../../core/api/endpoints';
import FifoInventoryAdmin from '../FifoInventoryAdmin';

vi.mock('../../../core/api/endpoints', () => ({
  api: { getFifoValuation: vi.fn(), getFifoLedger: vi.fn(), getProducts: vi.fn(), getVariants: vi.fn() },
}));

const openLedger = async () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FifoInventoryAdmin />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: 'دفتر الحركات' }));
  await user.click(screen.getByLabelText('المنتج'));
  await screen.findByRole('button', { name: /puppy pads/ });
  return user;
};

describe('stock movement ledger', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(api.getFifoValuation).mockResolvedValue({ totalValuation: 0 });
    vi.mocked(api.getProducts).mockResolvedValue([
      { id: 'p-0', sku: '91000000000017', name: 'other' },
      { id: 'p-1', sku: '1000000000017', name: 'puppy pads' },
    ] as any);
    vi.mocked(api.getVariants).mockResolvedValue([
      { id: 'v-0', productId: 'p-0', name: 'Default', stockQuantity: 1 },
      { id: 'v-1', productId: 'p-1', name: 'Default', stockQuantity: 101 },
    ] as any);
    vi.mocked(api.getFifoLedger).mockResolvedValue([
      {
        id: 'b', transactionType: 'PURCHASE_RECEIPT', quantityChange: 1, createdAt: '2026-12-15T15:46:42Z',
        referenceId: 'pi-a', productVariant: { stockQuantity: 101 },
        inventoryBatch: { purchaseInvoice: { id: 'pi-a', invoiceNumber: 'PI-1', supplierName: 'مورد' } },
      },
      { id: 'a', transactionType: 'OPENING_ADJUSTMENT', quantityChange: 100, createdAt: '2026-12-15T15:45:09Z' },
    ]);
  });

  it('finds a product by its full SKU and shows the balance around each movement', async () => {
    const user = await openLedger();
    await user.keyboard('1000000000017{Enter}');

    const row = (await screen.findByText('PI-1 — مورد')).closest('tr')!;
    expect(api.getFifoLedger).toHaveBeenCalledWith('v-1');
    expect(within(row).getByText('100')).toBeInTheDocument();
    expect(within(row).getByText('+1')).toBeInTheDocument();
    expect(within(row).getByText('101')).toBeInTheDocument();
    expect(screen.queryByText(/تنبيه/)).not.toBeInTheDocument();
  });

  it('finds a product by name', async () => {
    const user = await openLedger();
    await user.keyboard('PUPPY');
    expect(screen.queryByRole('button', { name: /other/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /puppy pads/ }));
    expect(await screen.findByText('PI-1 — مورد')).toBeInTheDocument();
  });
});
