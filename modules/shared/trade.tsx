"use client";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { purchaseBalance, purchaseTotal, saleBalance, saleTotal } from "@/lib/core/calc";
import { byDateDesc, fmtMoney, moneyCol, num } from "./helpers";

export function TradeSection({ kind }: { kind: "sales" | "purchases" }) {
  const { db } = useData();
  const isSale = kind === "sales";
  const partyKey = isSale ? "party" : "vendor";
  const partyLabel = isSale ? "Party" : "Vendor";
  const productOptions = db.products.map((p) => ({ value: p.id, label: p.name }));
  const partyNames = [...new Set([
    ...db.parties.filter((p) => p.type === "both" || p.type === (isSale ? "customer" : "vendor")).map((p) => p.name),
    ...(isSale ? db.sales.map((r) => r.party) : db.purchases.map((r) => r.vendor)),
  ].filter(Boolean))].sort();
  const partyOptions = partyNames.map((name) => ({ value: name, label: name }));
  const productName = (id: unknown) => db.products.find((p) => p.id === id)?.name ?? "—";
  const source = isSale ? db.sales : db.purchases;
  const rows: CrudRow[] = byDateDesc(source as unknown as Array<{id:string;productId:string;date:string}>).map((r) => ({
    ...(r as unknown as Record<string, unknown>), id: r.id, productName: productName(r.productId),
    _total: isSale ? saleTotal(r as never) : purchaseTotal(r as never),
    _balance: isSale ? saleBalance(r as never) : purchaseBalance(r as never),
  }));
  return <CrudSection title={isSale ? "Sales" : "Purchases"} collection={kind} rows={rows}
    columns={[{key:"date",label:"Date"},{key:partyKey,label:partyLabel},{key:"productName",label:"Product"},{key:"qty",label:"Qty"},{key:"rate",label:"Rate",format:moneyCol},{key:"_total",label:"Total",format:moneyCol},{key:"paid",label:"Paid",format:moneyCol},{key:"_balance",label:"Balance",format:moneyCol},{key:"dueDate",label:"Due Date"},{key:"chequeDate",label:"Cheque Date"},{key:"note",label:"Note"}]}
    fields={[{key:"date",label:"Date",type:"date",required:true},{key:partyKey,label:partyLabel,required:true,options:partyOptions},{key:"productId",label:"Product",type:"select",options:productOptions,required:true},{key:"qty",label:"Qty",type:"number",required:true},{key:"rate",label:"Rate",type:"number",required:true},{key:"paid",label:"Paid",type:"number"},{key:"dueDate",label:"Due Date",type:"date"},{key:"chequeDate",label:"Cheque Date",type:"date"},{key:"note",label:"Note",type:"textarea"}]}
    exportName={kind}
    summary={<span>Total {kind}: <strong>{fmtMoney(rows.reduce((s,r)=>s+num(r._total),0))}</strong>{"  ·  "}Paid: <strong>{fmtMoney(rows.reduce((s,r)=>s+num(r.paid),0))}</strong>{"  ·  "}Balance: <strong>{fmtMoney(rows.reduce((s,r)=>s+num(r._balance),0))}</strong></span>} />;
}
