// Party ledger maths proof. Run: node scripts/test-ledger.mjs
import assert from "node:assert";
import { buildPartyLedgers } from "../lib/core/ledger.ts";

const db = {
  settings: { businessName: "KGS", owner: "", phone: "", address: "" },
  products: [{ id: "p1", name: "Hammer", unit: "pcs", openingQty: 100, minQty: 0, buyPrice: 650, sellPrice: 850 }],
  parties: [
    { id: "c1", name: "Ahmed Traders", type: "customer", phone: "", address: "", openingBalance: 1000, openingType: "debit", openingDate: "2026-12-01", note: "" },
    { id: "v1", name: "Tools Co", type: "vendor", phone: "", address: "", openingBalance: 0, openingType: "credit", openingDate: "", note: "" },
  ],
  sales: [
    { id: "s1", date: "2026-12-02", party: "Ahmed Traders", productId: "p1", qty: 10, rate: 850, paid: 3500, dueDate: "", chequeDate: "", note: "", invoiceNo: "16806" },
    // Name-only customer (no party record yet) must still get a ledger.
    { id: "s2", date: "2026-12-03", party: "Walk-in Customer", productId: "p1", qty: 2, rate: 850, paid: 1700, dueDate: "", chequeDate: "", note: "" },
  ],
  receivables: [
    { id: "r1", date: "2026-12-04", party: "Ahmed Traders", amount: 500, received: 500, dueDate: "", chequeDate: "", note: "" },
  ],
  purchases: [
    { id: "pu1", date: "2026-12-02", vendor: "Tools Co", productId: "p1", qty: 100, rate: 450, paid: 20000, dueDate: "", chequeDate: "", note: "" },
  ],
  payables: [
    { id: "pa1", date: "2026-12-05", vendor: "Tools Co", amount: 5000, paid: 5000, dueDate: "", chequeDate: "", note: "" },
  ],
  employees: [],
  ledgerEntries: [
    // Voice-note example: 50 given, then 50 back — running balance must move.
    { id: "m1", partyId: "c1", date: "2026-12-06", description: "Cash given", debit: 50, credit: 0, note: "" },
    { id: "m2", partyId: "c1", date: "2026-12-07", description: "Cash received back", debit: 0, credit: 50, note: "" },
    { id: "m3", partyId: "v1", date: "2026-12-08", description: "Cash paid to vendor", debit: 25000, credit: 0, note: "" },
  ],
};

const ledgers = buildPartyLedgers(db);
const ahmed = ledgers.find((l) => l.name === "Ahmed Traders");
const tools = ledgers.find((l) => l.name === "Tools Co");
const walkin = ledgers.find((l) => l.name === "Walk-in Customer");
assert.ok(ahmed && tools && walkin, "all parties present");
assert.equal(walkin.stored, false);
assert.equal(walkin.balance, 0, "paid sale settles walk-in ledger");

// Ahmed: opening 1000 Dr, sale 8500 Dr / 3500 Cr, receivable 500/500, +50, -50
assert.deepEqual(ahmed.lines.map((l) => l.balance), [1000, 6000, 6000, 6050, 6000]);
assert.equal(ahmed.balance, 6000);
assert.equal(ahmed.totalDebit, 1000 + 8500 + 500 + 50);
assert.equal(ahmed.totalCredit, 3500 + 500 + 50);

// Tools Co: purchase 45000 Cr / 20000 Dr, payable 5000/5000, manual paid 25000 Dr
assert.deepEqual(tools.lines.map((l) => l.balance), [-25000, -25000, 0]);
assert.equal(tools.balance, 0);

// Edit reverses: change sale paid 3500 -> 8500, balance drops by 5000.
const edited = structuredClone(db);
edited.sales[0].paid = 8500;
assert.equal(buildPartyLedgers(edited).find((l) => l.name === "Ahmed Traders").balance, 1000);

// Delete reverses: removing the sale leaves opening + receivable net + manual net.
const deleted = structuredClone(db);
deleted.sales = deleted.sales.filter((s) => s.id !== "s1");
assert.equal(buildPartyLedgers(deleted).find((l) => l.name === "Ahmed Traders").balance, 1000);

// Delete manual payment: vendor balance goes back to payable.
const deletedManual = structuredClone(db);
deletedManual.ledgerEntries = deletedManual.ledgerEntries.filter((e) => e.id !== "m3");
assert.equal(buildPartyLedgers(deletedManual).find((l) => l.name === "Tools Co").balance, -25000);

// Sales-operator view hides vendor side.
const customerOnly = buildPartyLedgers(db, { includeVendorSide: false });
assert.ok(!customerOnly.some((l) => l.name === "Tools Co"));

console.log("ledger tests: 12/12 pass");
