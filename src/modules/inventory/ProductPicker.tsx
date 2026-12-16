import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

export interface ProductOption {
  variantId: string;
  name: string;
  sku: string;
  barcode: string;
  stock: number;
}

interface ProductPickerProps {
  options: ProductOption[];
  value: ProductOption | null;
  onChange: (option: ProductOption | null) => void;
}

const MAX_RESULTS = 40;

/** Search box that picks one product by name, SKU or barcode. Enter takes the top match, so a scanner works. */
const ProductPicker: React.FC<ProductPickerProps> = ({ options, value, onChange }) => {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options.slice(0, MAX_RESULTS);
    const isExactCode = (o: ProductOption) => [o.sku, o.barcode, o.variantId].some((c) => c.toLowerCase() === q);
    const found = options.filter((o) =>
      [o.name, o.sku, o.barcode, o.variantId].some((field) => field.toLowerCase().includes(q))
    );
    // A full code must win over products that merely contain it.
    return found.sort((a, b) => Number(isExactCode(b)) - Number(isExactCode(a))).slice(0, MAX_RESULTS);
  }, [options, search]);

  const pick = (option: ProductOption) => {
    onChange(option);
    setSearch('');
    setOpen(false);
  };

  return (
    <div ref={rootRef} style={{ maxWidth: 520 }}>
      <label htmlFor="ledger-product" style={{ display: 'block', fontWeight: 'bold', marginBottom: '6px' }}>
        المنتج
      </label>
      <div style={{ position: 'relative' }}>
        <Search
          size={16}
          style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }}
        />
        <input
          id="ledger-product"
          dir="rtl"
          type="text"
          autoComplete="off"
          value={open ? search : value ? `${value.name} — ${value.sku}` : search}
          placeholder="اكتب اسم المنتج أو الـ SKU أو الباركود"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && open && search.trim() && matches[0]) {
              e.preventDefault();
              pick(matches[0]);
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setOpen(false);
              e.currentTarget.blur();
            }
          }}
          style={{ width: '100%', padding: '10px 36px' }}
        />
        {value && (
          <button
            type="button"
            aria-label="مسح المنتج"
            onClick={() => {
              onChange(null);
              setSearch('');
              setOpen(false);
            }}
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', padding: '2px' }}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* In normal flow, not floating: the page's scroll container would clip a floating list. */}
      {open && (
        <div
          style={{ marginTop: '4px', maxHeight: '280px', overflowY: 'auto', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', boxShadow: 'var(--shadow-xl)' }}
        >
          {matches.length === 0 ? (
            <div style={{ padding: '14px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>لا يوجد منتج مطابق</div>
          ) : (
            matches.map((o) => (
              <button
                key={o.variantId}
                type="button"
                onClick={() => pick(o)}
                style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '10px 14px', textAlign: 'start', cursor: 'pointer', border: 'none', borderBottom: '1px solid var(--color-border)', background: o.variantId === value?.variantId ? 'var(--color-primary-light)' : 'transparent', color: 'var(--color-text-primary)' }}
              >
                <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <strong>{o.name}</strong>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>SKU: {o.sku || '—'}</span>
                </span>
                <span style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>الكمية: {o.stock}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default ProductPicker;
