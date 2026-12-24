"use client";
import { useEffect, useRef, useState } from "react";
import { useData } from "@/lib/supabase/store";
import { money, stockQty, receivableTotal, payableTotal } from "@/lib/core/calc";
import type { DB } from "@/lib/core/types";
import { saleAmount, purchaseAmount, saleBalanceOf as saleBalanceLocal, purchaseBalanceOf as purchaseBalanceLocal, receivableBalanceOf, payableBalanceOf, employeeBalance, todayKey, weekStartKey, monthStartKey } from "@/modules/shared/helpers";
const CHIPS = [
  "How much receivable is pending?",
  "How much payable is pending?",
  "Sales today",
  "Sales this week",
  "Low stock items",
  "Top party",
  "Top vendor",
  "Total employee salary",
  "Profit estimate",
  "Help",
];

function topBy<T>(rows: T[], name: (r: T) => string, value: (r: T) => number): [string, number][] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const n = name(r).trim();
    if (!n) continue;
    map.set(n, (map.get(n) || 0) + value(r));
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function answerQuestion(qRaw: string, db: DB): string {
  const q = qRaw.toLowerCase();
  const today = todayKey();
  const sumBetween = <T extends { date: string }>(rows: T[], from: string, to: string, get: (r: T) => number) =>
    rows.filter((r) => r.date >= from && r.date <= to).reduce((s, r) => s + get(r), 0);
  const countBetween = <T extends { date: string }>(rows: T[], from: string, to: string) =>
    rows.filter((r) => r.date >= from && r.date <= to).length;

  if (/(help|what can you|options|menu)/.test(q)) {
    return [
      "I can answer from your data (read-only):",
      "• Receivable pending / who owes the most",
      "• Payable pending / who we owe the most",
      "• Sales today, this week, this month",
      "• Stock and low-stock items",
      "• Top party and top vendor",
      "• Employee count and total salary",
      "• Profit estimate (sales − purchases)",
      "Tap a suggestion below or type your question.",
    ].join("\n");
  }

  if (/(low stock|stock.*low|khatam|running out)/.test(q)) {
    const low = db.products
      .map((p) => ({ name: p.name, qty: stockQty(db, p.id), min: p.minQty, unit: p.unit }))
      .filter((r) => r.qty <= r.min)
      .sort((a, b) => a.qty - b.qty);
    if (!low.length) return "No low-stock items right now. All stock is above its alert level.";
    return `Low stock (${low.length} item${low.length > 1 ? "s" : ""}):\n` +
      low.map((r) => `• ${r.name}: ${r.qty} ${r.unit} left (alert level ${r.min})`).join("\n");
  }

  if (/(stock|inventory|godown)/.test(q)) {
    if (!db.products.length) return "No stock items found in your data yet.";
    const value = db.products.reduce((s, p) => s + Math.max(0, stockQty(db, p.id)) * p.buyPrice, 0);
    const lines = db.products.slice(0, 10)
      .map((p) => `• ${p.name}: ${stockQty(db, p.id)} ${p.unit}`);
    return `You have ${db.products.length} stock item${db.products.length > 1 ? "s" : ""}, total stock value about ${money(value)} (at buy price).\n${lines.join("\n")}${db.products.length > 10 ? `\n…and ${db.products.length - 10} more.` : ""}`;
  }

  if (/(receivable|udhaar|udhar|lena|receive|owes us)/.test(q)) {
    const top = topBy(
      [...db.sales.map((r) => ({ name: r.party, balance: saleBalanceLocal(r) })),
       ...db.receivables.map((r) => ({ name: r.party, balance: receivableBalanceOf(r) }))],
      (r) => r.name, (r) => r.balance,
    ).filter(([, v]) => v > 0).slice(0, 5);
    if (!top.length) return "No receivable is pending. All parties are clear.";
    return `Total receivable pending: ${money(receivableTotal(db))}.\nBiggest balances:\n` +
      top.map(([n, v]) => `• ${n}: ${money(v)}`).join("\n");
  }

  if (/(payable|dena|owe)/.test(q)) {
    const top = topBy(
      [...db.purchases.map((r) => ({ name: r.vendor, balance: purchaseBalanceLocal(r) })),
       ...db.payables.map((r) => ({ name: r.vendor, balance: payableBalanceOf(r) }))],
      (r) => r.name, (r) => r.balance,
    ).filter(([, v]) => v > 0).slice(0, 5);
    if (!top.length) return "No payable is pending. All vendors are clear.";
    return `Total payable pending: ${money(payableTotal(db))}.\nBiggest balances:\n` +
      top.map(([n, v]) => `• ${n}: ${money(v)}`).join("\n");
  }

  if (/(profit|munafa|earning|margin)/.test(q)) {
    const s = db.sales.reduce((a, r) => a + saleAmount(r), 0);
    const p = db.purchases.reduce((a, r) => a + purchaseAmount(r), 0);
    const sMonth = sumBetween(db.sales, monthStartKey(), today, saleAmount);
    const pMonth = sumBetween(db.purchases, monthStartKey(), today, purchaseAmount);
    return `Profit estimate (sales − purchases, before expenses):\n• All time: ${money(s)} − ${money(p)} = ${money(s - p)}\n• This month: ${money(sMonth)} − ${money(pMonth)} = ${money(sMonth - pMonth)}\nThis is a rough estimate from your entries, not final accounts.`;
  }

  if (/(top party|best party|best customer|top customer|biggest party)/.test(q)) {
    const top = topBy(db.sales, (r) => r.party, saleAmount).slice(0, 5);
    if (!top.length) return "No sales entries yet, so there is no top party.";
    return "Top parties by total sales:\n" + top.map(([n, v], i) => `${i + 1}. ${n}: ${money(v)}`).join("\n");
  }

  if (/(top vendor|best vendor|top supplier|biggest vendor)/.test(q)) {
    const top = topBy(db.purchases, (r) => r.vendor, purchaseAmount).slice(0, 5);
    if (!top.length) return "No purchase entries yet, so there is no top vendor.";
    return "Top vendors by total purchases:\n" + top.map(([n, v], i) => `${i + 1}. ${n}: ${money(v)}`).join("\n");
  }

  if (/(employee|staff|salary|salaries|tankhwah)/.test(q)) {
    if (!db.employees.length) return "No employees in your data yet.";
    const salary = db.employees.reduce((s, r) => s + r.salary, 0);
    const balance = db.employees.reduce((s, r) => s + employeeBalance(r), 0);
    return `You have ${db.employees.length} employee${db.employees.length > 1 ? "s" : ""}. Total monthly salary: ${money(salary)}. Salary balance still to pay (after advances): ${money(balance)}.`;
  }

  if (/(sale|sales|bikri|becha)/.test(q)) {
    if (/(week|hafta)/.test(q)) {
      const v = sumBetween(db.sales, weekStartKey(), today, saleAmount);
      const n = countBetween(db.sales, weekStartKey(), today);
      return `Sales this week: ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"} (${weekStartKey()} to ${today}).`;
    }
    if (/(month|mahina|mahine)/.test(q)) {
      const v = sumBetween(db.sales, monthStartKey(), today, saleAmount);
      const n = countBetween(db.sales, monthStartKey(), today);
      return `Sales this month: ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"}.`;
    }
    if (/(total|all|overall)/.test(q)) {
      return `Total sales (all time): ${money(db.sales.reduce((s, r) => s + saleAmount(r), 0))} across ${db.sales.length} entries.`;
    }
    const v = sumBetween(db.sales, today, today, saleAmount);
    const n = countBetween(db.sales, today, today);
    return `Sales today (${today}): ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"}.`;
  }

  if (/(purchase|khareed|kharid)/.test(q)) {
    if (/(today|aaj)/.test(q)) return `Purchases today (${today}): ${money(sumBetween(db.purchases, today, today, purchaseAmount))}.`;
    if (/(week|hafta)/.test(q)) return `Purchases this week: ${money(sumBetween(db.purchases, weekStartKey(), today, purchaseAmount))}.`;
    if (/(month|mahina)/.test(q)) return `Purchases this month: ${money(sumBetween(db.purchases, monthStartKey(), today, purchaseAmount))}.`;
    return `Total purchases (all time): ${money(db.purchases.reduce((s, r) => s + purchaseAmount(r), 0))} across ${db.purchases.length} entries.`;
  }

  if (/^(hi|hello|salam|assalam|hey)\b/.test(q)) {
    return "Hello! Ask me about receivable, payable, sales, stock, top party/vendor, salaries, or profit. Type \"help\" for the full list.";
  }

  return "I could not match that to your data. Try asking about receivable, payable, sales today/week, stock or low stock, top party, top vendor, employee salary, or profit estimate. Type \"help\" for suggestions.";
}

type ChatMessage = { id: number; role: "user" | "assistant"; text: string };

export function AiChatModule() {
  const { db } = useData();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, role: "assistant", text: "Hello! Ask me about your receivable, payable, sales, stock, top party/vendor, salaries, or profit. Type \"help\" to see everything I can answer." },
  ]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const nextId = useRef(1);
  const [input, setInput] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    boardRef.current?.scrollTo({ top: boardRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text) return;
    setMessages((m) => [...m, { id: nextId.current++, role: "user", text }, { id: nextId.current++, role: "assistant", text: answerQuestion(text, db) }]);
    setInput("");
  };

  const deleteMessage = (id: number) => setMessages((m) => m.filter((x) => x.id !== id));
  const saveEdit = (id: number) => {
    const text = editText.trim();
    if (!text) return;
    setMessages((m) => {
      const idx = m.findIndex((x) => x.id === id);
      if (idx < 0) return m;
      const next = m.map((x) => (x.id === id ? { ...x, text } : x));
      if (next[idx].role === "user" && next[idx + 1]?.role === "assistant") next[idx + 1] = { ...next[idx + 1], text: answerQuestion(text, db) };
      return next;
    });
    setEditingId(null);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-green-100 bg-white">
      <div className="border-b border-green-50 bg-[#023f30] px-4 py-3 text-white">
        <div className="text-base font-bold">AI Chat</div>
        <div className="text-xs text-green-100">
          Local AI assistant — answers from your data, no external AI key. Read-only: it never changes your entries.
        </div>
      </div>

      <div ref={boardRef} className="h-[52vh] min-h-[320px] space-y-3 overflow-y-auto bg-[#f0f7f3] px-3 py-4 sm:px-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === "user"
                  ? "rounded-br-sm bg-[#0b6e4f] text-white"
                  : "rounded-bl-sm border border-green-100 bg-white text-gray-800"
              }`}
            >
              {editingId === m.id ? (
                <span className="block">
                  <input value={editText} onChange={(e) => setEditText(e.target.value)} aria-label="Edit message"
                    className="w-full rounded border border-green-200 px-2 py-1 text-sm text-gray-900 outline-none" />
                  <span className="mt-2 flex gap-2">
                    <button type="button" onClick={() => saveEdit(m.id)} className="rounded bg-[#0b6e4f] px-3 py-1 text-xs font-semibold text-white">Save</button>
                    <button type="button" onClick={() => setEditingId(null)} className="rounded border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700">Cancel</button>
                  </span>
                </span>
              ) : (
                <>
                  {m.text}
                  <span className="mt-2 flex gap-2">
                    <button type="button" onClick={() => { setEditingId(m.id); setEditText(m.text); }}
                      className={`rounded border px-2.5 py-0.5 text-xs font-semibold ${m.role === "user" ? "border-white/60 hover:bg-white/10" : "border-green-700 text-green-800 hover:bg-green-50"}`}>Edit</button>
                    <button type="button" onClick={() => deleteMessage(m.id)}
                      className={`rounded border px-2.5 py-0.5 text-xs font-semibold ${m.role === "user" ? "border-white/60 hover:bg-white/10" : "border-red-300 text-red-600 hover:bg-red-50"}`}>Delete</button>
                  </span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="no-print flex flex-wrap gap-1.5 border-t border-green-50 px-3 py-2.5">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" onClick={() => send(chip)}
            className="rounded-full border border-green-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#023f30] hover:bg-[#f0f7f3]">
            {chip}
          </button>
        ))}
      </div>

      <div className="no-print flex items-center gap-2 border-t border-green-50 px-3 py-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder="Ask about receivable, sales, stock, profit..."
          className="min-w-0 flex-1 rounded-lg border border-green-200 px-3 py-2.5 text-sm outline-none focus:border-[#0b6e4f]"
        />
        <button type="button" onClick={() => send()} disabled={!input.trim()}
          className="shrink-0 rounded-lg bg-[#0b6e4f] px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          Send
        </button>
      </div>
    </div>
  );
}
