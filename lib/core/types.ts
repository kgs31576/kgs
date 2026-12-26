/**
 * Core data model for the trading system.
 *
 * Dates are ISO calendar dates in `yyyy-mm-dd` form (empty string when not
 * set, e.g. no due date). All money amounts are plain numbers in PKR and
 * all quantities are plain numbers in the product's unit.
 */

export interface Product {
  id: string;
  name: string;
  /** Unit of measure, e.g. "bag", "kg", "tin", "pcs". */
  unit: string;
  /** Stock on hand before any recorded purchase/sale. */
  openingQty: number;
  /** Reorder level — stock at or below this is flagged as low. */
  minQty: number;
  buyPrice: number;
  sellPrice: number;
}

export interface Sale {
  id: string;
  date: string;
  party: string;
  productId: string;
  qty: number;
  rate: number;
  /** Amount already received against this sale. */
  paid: number;
  dueDate: string;
  chequeDate: string;
  note: string;
  invoiceNo?: string;
  address?: string;
  saleType?: string;
  previousBalance?: number;
}

export interface Purchase {
  id: string;
  date: string;
  vendor: string;
  productId: string;
  qty: number;
  rate: number;
  /** Amount already paid against this purchase. */
  paid: number;
  dueDate: string;
  chequeDate: string;
  note: string;
}

export interface Receivable {
  id: string;
  date: string;
  party: string;
  amount: number;
  /** Amount already received against this receivable. */
  received: number;
  dueDate: string;
  chequeDate: string;
  note: string;
}

export interface Payable {
  id: string;
  date: string;
  vendor: string;
  amount: number;
  /** Amount already paid against this payable. */
  paid: number;
  dueDate: string;
  chequeDate: string;
  note: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  /** Monthly salary in PKR. */
  salary: number;
  /** Advance already given against salary. */
  advance: number;
  joinDate: string;
}

export type PartyType = "customer" | "vendor" | "both";

export interface Party {
  id: string;
  name: string;
  type: PartyType;
  phone: string;
  address: string;
  /** Opening amount, always stored positive; openingType gives its side. */
  openingBalance: number;
  openingType: "debit" | "credit";
  openingDate: string;
  note: string;
}

export interface LedgerEntry {
  id: string;
  partyId: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  note: string;
}

export interface Settings {
  businessName: string;
  owner: string;
  phone: string;
  address?: string;
}

export interface DB {
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  receivables: Receivable[];
  payables: Payable[];
  employees: Employee[];
  parties: Party[];
  ledgerEntries: LedgerEntry[];
  settings: Settings;
}

/** Names of the record collections (everything except settings). */
export type CollectionName =
  | "products"
  | "sales"
  | "purchases"
  | "receivables"
  | "payables"
  | "employees"
  | "parties"
  | "ledgerEntries";

/** The record type stored in a given collection. */
export type CollectionItem<C extends CollectionName> = DB[C][number];
