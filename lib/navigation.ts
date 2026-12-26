import type { UserRole } from "@/lib/supabase/store";
export interface NavItem { label: string; href: string; roles: UserRole[]; }
const ALL: UserRole[] = ["admin", "manager", "accountant", "sales_operator"];
const NO_SALES: UserRole[] = ["admin", "manager", "accountant"];
const ADMIN_MANAGER: UserRole[] = ["admin", "manager"];
export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", roles: ALL },
  { label: "Sales", href: "/sales", roles: ALL },
  { label: "Purchases", href: "/purchases", roles: NO_SALES },
  { label: "Receivable", href: "/receivable", roles: ALL },
  { label: "Payable", href: "/payable", roles: NO_SALES },
  { label: "Party Ledgers", href: "/ledgers", roles: ALL },
  { label: "Employees", href: "/employees", roles: ADMIN_MANAGER },
  { label: "Stock", href: "/stock", roles: ALL },
  { label: "Reports", href: "/reports", roles: NO_SALES },
  { label: "Radar", href: "/radar", roles: ADMIN_MANAGER },
  { label: "AI Chat", href: "/ai-chat", roles: ALL },
  { label: "Settings", href: "/settings", roles: ADMIN_MANAGER },
  { label: "Users", href: "/users", roles: ["admin"] },
];
export const navForRole = (role: UserRole | null) => role ? NAV_ITEMS.filter((i) => i.roles.includes(role)) : [];
export const canAccess = (role: UserRole | null, pathname: string) => !!role && NAV_ITEMS.some((i) => i.href === pathname && i.roles.includes(role));
export const titleForPath = (pathname: string) => NAV_ITEMS.find((i) => i.href === pathname)?.label ?? "Dashboard";
