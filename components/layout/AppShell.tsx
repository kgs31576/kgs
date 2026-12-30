"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useData, ROLE_LABELS } from "@/lib/supabase/store";
import { canAccess, navForRole, normalizePath, titleForPath } from "@/lib/navigation";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { SetupScreen } from "@/components/auth/SetupScreen";

export function AppShell({ children }: { children: ReactNode }) {
  const { db, configured, authReady, userEmail, role, error, signOut, ready } = useData();
  const pathname = normalizePath(usePathname() || "/");
  const businessName = (db.settings?.businessName ?? "").trim() || "Ehsan KGS Hardware";
  if (!configured) return <SetupScreen />;
  if (!authReady) return <div className="flex min-h-screen items-center justify-center bg-[#023f30] font-bold text-white">Loading…</div>;
  if (!userEmail) return <LoginScreen />;
  const items = navForRole(role);
  return <div className="min-h-screen bg-[#f0f7f3]">
    <header className="no-print sticky top-0 z-40 bg-[#023f30] text-white shadow">
      <div className="mx-auto flex w-full max-w-[1400px] items-center gap-3 px-3 pt-3 sm:px-4">
        <div className="shrink-0 rounded-lg bg-white px-2 py-1"><img src="/kgs-logo.png" alt="KGS logo" className="h-11 w-24 object-contain" /></div>
        <div className="min-w-0 flex-1"><div className="truncate text-lg font-bold leading-tight sm:text-xl">{businessName}</div>
        <div className="truncate text-xs leading-tight text-green-100 sm:text-sm">Hardware Gujranwala · PTCL 0554808273 · {userEmail}{role ? ` · ${ROLE_LABELS[role]}` : ""}</div></div>
        <button type="button" onClick={() => void signOut()} className="shrink-0 rounded-full border border-white/60 px-4 py-2 text-sm font-semibold hover:bg-white/10">Logout</button>
      </div>
      <nav aria-label="Modules" className="no-scrollbar mx-auto flex w-full max-w-[1400px] flex-nowrap gap-1.5 overflow-x-auto whitespace-nowrap px-3 pb-3 pt-3 sm:px-4">
        {items.map((i) => <Link key={i.href} href={i.href} aria-current={pathname===i.href?"page":undefined} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${pathname===i.href?"bg-[#0b6e4f] text-white":"text-green-50 hover:bg-white/10"}`}>{i.label}</Link>)}
      </nav>
    </header>
    <main className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-4 sm:py-5">
      {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{error}</div>}
      {!ready ? <p className="font-semibold text-[#023f30]">Loading data from Supabase…</p> :
        !canAccess(role, pathname) ? (error && !role ? null : <p className="font-semibold text-red-700">This module is not available for your role.</p>) :
        <><h1 className="mb-4 text-xl font-bold text-[#023f30] sm:text-2xl">{titleForPath(pathname)}</h1>{children}</>}
    </main>
  </div>;
}
