"use client";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { stockQty } from "@/lib/core/calc";
import type { DB, Product } from "@/lib/core/types";
import { num, fmtMoney, moneyCol } from "@/modules/shared/helpers";
const useDb=()=>useData().db; const currentQty=(db:DB,p:Product)=>stockQty(db,p.id);
export function StockModule() {
  const db = useDb();

  const rows: CrudRow[] = db.products.map((p) => {
    const qty = currentQty(db, p);
    return {
      ...(p as unknown as Record<string, unknown>),
      id: p.id,
      _qty: qty,
      _status: qty <= num(p.minQty) ? 'Low' : 'OK',
      _value: Math.max(0, qty) * num(p.buyPrice),
    };
  });

  const totalValue = rows.reduce((s, r) => s + num(r._value), 0);
  const lowCount = rows.filter((r) => r._status === 'Low').length;

  return (
    <CrudSection
      title="Stock"
      collection="products"
      rows={rows}
      columns={[
        { key: 'name', label: 'Product' },
        { key: 'unit', label: 'Unit' },
        { key: 'openingQty', label: 'Opening Qty' },
        { key: '_qty', label: 'Current Qty' },
        { key: 'minQty', label: 'Min Qty' },
        { key: 'buyPrice', label: 'Buy Price', format: moneyCol },
        { key: 'sellPrice', label: 'Sell Price', format: moneyCol },
        { key: '_value', label: 'Stock Value', format: moneyCol },
        {
          key: '_status',
          label: 'Status',
          format: (v) =>
            v === 'Low' ? (
              <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Low</span>
            ) : (
              <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">OK</span>
            ),
        },
      ]}
      fields={[
        { key: 'name', label: 'Product Name', required: true },
        { key: 'unit', label: 'Unit' },
        { key: 'openingQty', label: 'Opening Qty', type: 'number' },
        { key: 'minQty', label: 'Min Qty', type: 'number' },
        { key: 'buyPrice', label: 'Buy Price', type: 'number' },
        { key: 'sellPrice', label: 'Sell Price', type: 'number' },
      ]}
      exportName="stock"
      summary={
        <span>
          Total stock value: <strong>{fmtMoney(totalValue)}</strong>
          {'  ·  '}Low stock items: <strong>{lowCount}</strong>
        </span>
      }
    />
  );
}
