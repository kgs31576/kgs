"use client";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { money, payableTotal } from "@/lib/core/calc";
import { moneyFormat, payableBalanceOf } from "@/modules/shared/helpers";
import { SummaryCard } from "@/modules/shared/SummaryCard";
export function PayableModule() {
  const { db } = useData();
  const partyOptions = [...new Set([
    ...db.parties.filter((p) => p.type === "both" || p.type === "vendor").map((p) => p.name),
    ...db.purchases.map((r) => r.vendor),
  ].filter(Boolean))].sort().map((name) => ({ value: name, label: name }));
  const rows: CrudRow[] = db.payables.map((r) => ({ ...r, _balance: payableBalanceOf(r) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <SummaryCard label="Total Payable Entries" value={money(db.payables.reduce((s, r) => s + r.amount, 0))} />
        <SummaryCard label="Paid" value={money(db.payables.reduce((s, r) => s + r.paid, 0))} />
        <SummaryCard label="Balance to Pay (incl. purchases)" value={money(payableTotal(db))} strong />
      </div>
      <CrudSection
        title="Payable"
        collection="payables"
        rows={rows}
        exportName="payable"
        fields={[
          { key: "date", label: "Date", type: "date", required: true },
          { key: "vendor", label: "Vendor / Supplier", type: "text", required: true, options: partyOptions },
          { key: "amount", label: "Amount", type: "number", required: true },
          { key: "paid", label: "Paid", type: "number" },
          { key: "dueDate", label: "Due Date", type: "date" },
          { key: "chequeDate", label: "Cheque Date", type: "date" },
          { key: "note", label: "Note", type: "text" },
        ]}
        columns={[
          { key: "date", label: "Date" },
          { key: "vendor", label: "Vendor" },
          { key: "amount", label: "Amount", format: moneyFormat },
          { key: "paid", label: "Paid", format: moneyFormat },
          { key: "_balance", label: "Balance", format: moneyFormat },
          { key: "dueDate", label: "Due Date", format: (v) => String(v || "-") },
          { key: "chequeDate", label: "Cheque Date", format: (v) => String(v || "-") },
          { key: "note", label: "Note", format: (v) => String(v || "-") },
        ]}
      />
    </div>
  );
}

/* ---------------- Employees ---------------- */

