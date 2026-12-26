import type { CollectionName, DB, Party, PartyType } from "./types";

const saleTotal = (s: { qty: number; rate: number }) => s.qty * s.rate;
const purchaseTotal = saleTotal;

/**
 * Party ledger maths.
 *
 * Sign convention: debit increases the balance, credit decreases it.
 * A positive balance is Dr (the party owes the business, receivable);
 * a negative balance is Cr (the business owes the party, payable).
 *
 * Customer side: a sale / receivable is a debit, money received is a credit.
 * Vendor side: a purchase / payable is a credit, money paid is a debit.
 * Manual ledger entries and the party opening balance join the same
 * running balance, so editing or deleting any source record automatically
 * reverses its ledger effect when the ledger is rebuilt.
 */

export const normalizePartyName = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();

export interface LedgerLine {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  /** Running balance after this line (positive = Dr, negative = Cr). */
  balance: number;
  source: "opening" | "sale" | "purchase" | "receivable" | "payable" | "manual";
  sourceId: string;
  collection?: CollectionName;
  editHref?: string;
}

export interface PartyLedger {
  /** Stored party id, or `virtual:<normalized name>` for name-only parties. */
  id: string;
  stored: boolean;
  name: string;
  type: PartyType;
  phone: string;
  address: string;
  openingBalance: number;
  openingType: "debit" | "credit";
  openingDate: string;
  note: string;
  lines: LedgerLine[];
  totalDebit: number;
  totalCredit: number;
  /** Positive = Dr / receivable, negative = Cr / payable. */
  balance: number;
  /** Number of source records behind the lines (for delete guarding). */
  linkedCount: number;
}

export const balanceLabel = (balance: number) =>
  balance > 0 ? "Dr" : balance < 0 ? "Cr" : "Settled";

interface DraftParty {
  party?: Party;
  name: string;
  customer: boolean;
  vendor: boolean;
  address: string;
  lines: Array<Omit<LedgerLine, "balance"> & { sort: number }>;
}

export function buildPartyLedgers(
  db: DB,
  options: { includeVendorSide?: boolean } = {},
): PartyLedger[] {
  const includeVendorSide = options.includeVendorSide ?? true;
  const drafts = new Map<string, DraftParty>();
  let seq = 0;

  const draftFor = (name: string, side: "customer" | "vendor"): DraftParty | null => {
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) return null;
    const key = normalizePartyName(clean);
    let draft = drafts.get(key);
    if (!draft) {
      draft = { name: clean, customer: false, vendor: false, address: "", lines: [] };
      drafts.set(key, draft);
    }
    draft[side] = true;
    return draft;
  };

  for (const party of db.parties) {
    const key = normalizePartyName(party.name);
    if (!key) continue;
    const existing = drafts.get(key);
    const draft: DraftParty = existing ?? {
      name: party.name,
      customer: false,
      vendor: false,
      address: "",
      lines: [],
    };
    draft.party = party;
    draft.name = party.name;
    draft.address = party.address || draft.address;
    if (party.type === "customer" || party.type === "both") draft.customer = true;
    if (party.type === "vendor" || party.type === "both") draft.vendor = true;
    drafts.set(key, draft);
    if (party.openingBalance > 0) {
      draft.lines.push({
        id: `opening:${party.id}`,
        date: party.openingDate || "",
        description: "Opening balance",
        debit: party.openingType === "debit" ? party.openingBalance : 0,
        credit: party.openingType === "credit" ? party.openingBalance : 0,
        source: "opening",
        sourceId: party.id,
        collection: "parties",
        editHref: `/ledgers?edit=${party.id}`,
        sort: -1,
      });
    }
  }

  const productName = (id: string) =>
    db.products.find((p) => p.id === id)?.name ?? "Product";

  for (const sale of db.sales) {
    const draft = draftFor(sale.party, "customer");
    if (!draft) continue;
    if (sale.address && !draft.address) draft.address = sale.address;
    draft.lines.push({
      id: `sale:${sale.id}`,
      date: sale.date,
      description: `Sale${sale.invoiceNo ? ` invoice ${sale.invoiceNo}` : ""} — ${productName(sale.productId)} × ${sale.qty}${sale.paid > 0 ? " (paid shown in Credit)" : ""}${sale.note ? ` · ${sale.note}` : ""}`,
      debit: saleTotal(sale),
      credit: sale.paid,
      source: "sale",
      sourceId: sale.id,
      collection: "sales",
      editHref: `/sales?tab=sales&edit=${sale.id}`,
      sort: seq++,
    });
  }

  for (const receivable of db.receivables) {
    const draft = draftFor(receivable.party, "customer");
    if (!draft) continue;
    draft.lines.push({
      id: `receivable:${receivable.id}`,
      date: receivable.date,
      description: `Receivable${receivable.received > 0 ? " (received shown in Credit)" : ""}${receivable.note ? ` · ${receivable.note}` : ""}`,
      debit: receivable.amount,
      credit: receivable.received,
      source: "receivable",
      sourceId: receivable.id,
      collection: "receivables",
      editHref: `/receivable?edit=${receivable.id}`,
      sort: seq++,
    });
  }

  if (includeVendorSide) {
    for (const purchase of db.purchases) {
      const draft = draftFor(purchase.vendor, "vendor");
      if (!draft) continue;
      draft.lines.push({
        id: `purchase:${purchase.id}`,
        date: purchase.date,
        description: `Purchase — ${productName(purchase.productId)} × ${purchase.qty}${purchase.paid > 0 ? " (paid shown in Debit)" : ""}${purchase.note ? ` · ${purchase.note}` : ""}`,
        debit: purchase.paid,
        credit: purchaseTotal(purchase),
        source: "purchase",
        sourceId: purchase.id,
        collection: "purchases",
        editHref: `/purchases?edit=${purchase.id}`,
        sort: seq++,
      });
    }

    for (const payable of db.payables) {
      const draft = draftFor(payable.vendor, "vendor");
      if (!draft) continue;
      draft.lines.push({
        id: `payable:${payable.id}`,
        date: payable.date,
        description: `Payable${payable.paid > 0 ? " (paid shown in Debit)" : ""}${payable.note ? ` · ${payable.note}` : ""}`,
        debit: payable.paid,
        credit: payable.amount,
        source: "payable",
        sourceId: payable.id,
        collection: "payables",
        editHref: `/payable?edit=${payable.id}`,
        sort: seq++,
      });
    }
  }

  const partyById = new Map(db.parties.map((p) => [p.id, p]));
  for (const entry of db.ledgerEntries) {
    const party = partyById.get(entry.partyId);
    if (!party) continue;
    if (!includeVendorSide && party.type === "vendor") continue;
    const draft = drafts.get(normalizePartyName(party.name));
    if (!draft) continue;
    draft.lines.push({
      id: `manual:${entry.id}`,
      date: entry.date,
      description: `${entry.description || "Ledger entry"}${entry.note ? ` · ${entry.note}` : ""}`,
      debit: entry.debit,
      credit: entry.credit,
      source: "manual",
      sourceId: entry.id,
      collection: "ledgerEntries",
      sort: seq++,
    });
  }

  return [...drafts.values()]
    .filter((d) => includeVendorSide || d.customer)
    .map((draft) => {
      const sorted = [...draft.lines].sort((a, b) => {
        if (a.source === "opening" && b.source !== "opening") return -1;
        if (b.source === "opening" && a.source !== "opening") return 1;
        return a.date.localeCompare(b.date) || a.sort - b.sort;
      });
      let balance = 0;
      const lines: LedgerLine[] = sorted.map(({ sort, ...line }) => {
        void sort;
        balance += line.debit - line.credit;
        return { ...line, balance };
      });
      const type: PartyType =
        draft.customer && draft.vendor ? "both" : draft.vendor ? "vendor" : "customer";
      return {
        id: draft.party?.id ?? `virtual:${normalizePartyName(draft.name)}`,
        stored: Boolean(draft.party),
        name: draft.name,
        type,
        phone: draft.party?.phone ?? "",
        address: draft.party?.address || draft.address,
        openingBalance: draft.party?.openingBalance ?? 0,
        openingType: draft.party?.openingType ?? (type === "vendor" ? "credit" : "debit"),
        openingDate: draft.party?.openingDate ?? "",
        note: draft.party?.note ?? "",
        lines,
        totalDebit: lines.reduce((s, l) => s + l.debit, 0),
        totalCredit: lines.reduce((s, l) => s + l.credit, 0),
        balance,
        linkedCount: lines.filter((l) => l.source !== "opening").length,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
