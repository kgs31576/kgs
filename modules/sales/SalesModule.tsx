"use client";
import { useEffect, useState } from "react";
import { Invoices } from "./Invoice";
import { TradeSection } from "@/modules/shared/trade";
export function SalesModule() {
  const [tab, setTab] = useState<"invoices" | "sales">("invoices");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // Deep-link from Dashboard/Reports/Radar Edit buttons.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (q.get("tab") === "sales" || q.get("edit")) setTab("sales");
  }, []);
  const btn = (a: boolean) => `rounded-t border border-b-0 px-5 py-2 text-sm font-medium ${a ? "border-green-700 bg-green-700 text-white" : "border-gray-300 bg-white text-green-800 hover:bg-green-50"}`;
  return <div>
    <div className="flex gap-1" role="tablist" aria-label="Sales">
      <button type="button" role="tab" aria-selected={tab==="invoices"} className={btn(tab==="invoices")} onClick={()=>setTab("invoices")}>Invoices</button>
      <button type="button" role="tab" aria-selected={tab==="sales"} className={btn(tab==="sales")} onClick={()=>setTab("sales")}>Sales</button>
    </div>
    {tab === "invoices" ? <div className="rounded border border-gray-200 bg-white p-4"><Invoices /></div> : <TradeSection kind="sales" />}
  </div>;
}
