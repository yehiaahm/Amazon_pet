import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../core/api/endpoints';
import DataTable from '../../components/ui/DataTable';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import { formatMoney } from '../../core/utils/money';
import { useProducts, useVariants } from '../../core/hooks/useERPData';
import { buildLedgerRows, findStockMismatch } from '../../core/utils/inventoryLedger';
import ProductPicker, { type ProductOption } from './ProductPicker';

type FifoPanel = 'VALUATION' | 'LEDGER' | 'STRATEGY';

const FifoInventoryAdmin: React.FC = () => {
  const qc = useQueryClient();
  const [panel, setPanel] = useState<FifoPanel>('VALUATION');
  const [product, setProduct] = useState<ProductOption | null>(null);
  const variantId = product?.variantId ?? '';

  const { data: products } = useProducts();
  const { data: variants } = useVariants();
  const productOptions = useMemo<ProductOption[]>(() => {
    const byId = new Map((products || []).map((p) => [p.id, p]));
    return (variants || []).map((v) => {
      const p = byId.get(v.productId);
      return {
        variantId: v.id,
        name: p?.name || v.name,
        sku: p?.sku || '',
        barcode: v.barcode || '',
        stock: v.stockQuantity,
      };
    });
  }, [products, variants]);

  const { data: valuation, isLoading: loadingValuation } = useQuery({
    queryKey: ['fifoValuation'],
    queryFn: () => api.getFifoValuation(),
    enabled: panel === 'VALUATION',
  });

  const { data: strategy } = useQuery({
    queryKey: ['fifoStrategy'],
    queryFn: () => api.getFifoDeductionStrategy(),
    enabled: panel === 'STRATEGY',
  });

  const { data: ledger, isLoading: loadingLedger, error: ledgerError } = useQuery({
    queryKey: ['fifoLedger', variantId],
    queryFn: () => api.getFifoLedger(variantId),
    enabled: panel === 'LEDGER' && !!variantId,
  });
  const ledgerRows = useMemo(() => buildLedgerRows(ledger || []), [ledger]);
  const recordedStock = useMemo(() => findStockMismatch(ledger || [], ledgerRows), [ledger, ledgerRows]);

  const strategyMutation = useMutation({
    mutationFn: (s: 'FIFO' | 'FEFO') => api.setFifoDeductionStrategy(s),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fifoStrategy'] }),
  });

  const reconcileMutation = useMutation({
    mutationFn: () => api.reconcileInventory(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['variants'] });
      qc.invalidateQueries({ queryKey: ['fifoValuation'] });
    },
  });

  const panelBtn = (id: FifoPanel, label: string) => (
    <button
      type="button"
      onClick={() => setPanel(id)}
      style={{
        padding: '8px 12px',
        border: 'none',
        background: 'transparent',
        borderBottom: panel === id ? '2px solid var(--color-primary)' : 'none',
        color: panel === id ? 'var(--color-primary)' : 'var(--color-text-secondary)',
        fontWeight: panel === id ? 'bold' : 'normal',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid var(--color-border)' }}>
        {panelBtn('VALUATION', 'تقييم المخزون')}
        {panelBtn('LEDGER', 'دفتر الحركات')}
        {panelBtn('STRATEGY', 'FIFO / FEFO')}
      </div>

      {panel === 'VALUATION' && (
        <div style={{ padding: '16px', background: 'var(--color-surface)', borderRadius: '8px' }}>
          {loadingValuation ? (
            <p>جاري التحميل...</p>
          ) : (
            <>
              <p style={{ fontSize: '1.1rem', marginBottom: '8px' }}>
                إجمالي تقييم المخزون (من دفعات FIFO):
              </p>
              <strong style={{ fontSize: '1.5rem', color: 'var(--color-primary)' }}>
                {formatMoney(Number(valuation?.totalValuation) || 0)}
              </strong>
              <div style={{ display: 'flex', gap: '24px', marginTop: '12px', flexWrap: 'wrap' }}>
                <span>الدفعات النشطة: <strong>{valuation?.totalActiveBatches ?? '—'}</strong></span>
                <span>إجمالي الوحدات: <strong>{valuation?.totalQuantityInStock ?? '—'}</strong></span>
              </div>
              <p style={{ marginTop: '8px', color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
                المصدر: <code>inventory_batches</code> — متزامن مع كميات المخزون المعروضة.
              </p>
              <div style={{ marginTop: '12px' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => reconcileMutation.mutate()}
                  disabled={reconcileMutation.isPending}
                >
                  {reconcileMutation.isPending ? 'جاري المزامنة...' : 'مزامنة المخزون مع الدفعات'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {panel === 'LEDGER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <ProductPicker options={productOptions} value={product} onChange={setProduct} />

          {!product && (
            <p style={{ color: 'var(--color-text-secondary)' }}>اختر منتج عشان تظهر كل حركاته ورصيده قبل وبعد كل حركة.</p>
          )}
          {product && loadingLedger && <p>جاري التحميل...</p>}
          {product && ledgerError && (
            <p style={{ color: 'var(--color-danger)' }}>
              تعذر تحميل الحركات: {ledgerError instanceof Error ? ledgerError.message : 'خطأ غير معروف'}
            </p>
          )}
          {product && ledger && ledgerRows.length === 0 && <p>لا توجد حركات مسجلة لهذا المنتج.</p>}
          {product && ledgerRows.length > 0 && (
            <>
              <p>
                الرصيد بعد آخر حركة: <strong>{ledgerRows[0].balanceAfter}</strong>
              </p>
              {recordedStock !== null && (
                <p dir="rtl" style={{ color: 'var(--color-danger)' }}>
                  تنبيه: الكمية المسجلة في أرصدة المخزون ({recordedStock}) مختلفة عن مجموع الحركات (
                  {ledgerRows[0].balanceAfter})، فالرصيد قبل وبعد ممكن ما يكونش دقيق. راجع المنتج ده.
                </p>
              )}
              <DataTable
                key={variantId}
                data={ledgerRows}
                rowKey="id"
                columns={[
                  { header: 'التاريخ (القاهرة)', accessor: 'dateLabel' as const, key: 'dateLabel' },
                  { header: 'الحركة', accessor: 'typeLabel' as const, key: 'typeLabel' },
                  { header: 'الرصيد قبل', accessor: 'balanceBefore' as const, key: 'balanceBefore' },
                  {
                    header: 'التغير',
                    accessor: (r) => (
                      <strong
                        dir="ltr"
                        style={{ color: r.quantityChange < 0 ? 'var(--color-danger)' : 'var(--color-success)' }}
                      >
                        {r.quantityChange > 0 ? `+${r.quantityChange}` : String(r.quantityChange)}
                      </strong>
                    ),
                    key: 'quantityChange',
                  },
                  { header: 'الرصيد بعد', accessor: 'balanceAfter' as const, key: 'balanceAfter' },
                  { header: 'المرجع', accessor: 'reference' as const, key: 'reference' },
                  { header: 'التكلفة', accessor: (r) => formatMoney(r.totalCost), key: 'totalCost' },
                ]}
                searchField="searchText"
                searchPlaceholder="ابحث برقم الفاتورة أو المورد أو النوع..."
              />
            </>
          )}
        </div>
      )}

      {panel === 'STRATEGY' && (
        <div style={{ maxWidth: 400, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p>طريقة خصم الدفعات عند البيع:</p>
          <Select
            label="الاستراتيجية"
            value={strategy?.strategy || 'FIFO'}
            onChange={(e) => strategyMutation.mutate(e.target.value as 'FIFO' | 'FEFO')}
            options={[
              { value: 'FIFO', label: 'FIFO — أقدم شراء أولاً' },
              { value: 'FEFO', label: 'FEFO — أقرب انتهاء أولاً' },
            ]}
          />
          {strategyMutation.isPending && <span>جاري الحفظ...</span>}
        </div>
      )}
    </div>
  );
};

export default FifoInventoryAdmin;
