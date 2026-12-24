import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { DataProvider } from "@/lib/supabase/store";
import { AppShell } from "@/components/layout/AppShell";
export const metadata: Metadata = { title: "Ehsan KGS Hardware Gujranwala", icons: { icon: "/kgs-logo.png" }, description: "Ehsan KGS Hardware Gujranwala — sale, purchase, stock, receivable, payable and reports system" };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><DataProvider><AppShell>{children}</AppShell></DataProvider></body></html>;
}
