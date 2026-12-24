# Ehsan KGS Hardware — Gujranwala

Hardware trading & stock system (Next.js + Supabase).

## Setup (one time)
1. Create a Supabase project.
2. Supabase Dashboard → SQL Editor → run the whole `supabase-setup.sql` file (role: postgres).
3. Authentication → Users: create 4 users, or use "Create account" in the app.
   The FIRST user becomes Admin automatically. Set the other roles in
   Table Editor → `profiles` → `role`: `manager`, `accountant`, `sales_operator`
   (SQL examples are at the end of `supabase-setup.sql`).
4. Env vars (Vercel → Settings → Environment Variables, and `.env.local` locally):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY
   ```
   Values: Supabase Dashboard → Project Settings → API. Never use service_role.
5. Redeploy after adding env vars.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL + anon key
npm run dev
```

## Roles
Admin / Owner, Manager, Accountant, Sales Operator. Screens differ per role;
Edit + Delete is available on every entry for every role.

## Modules
Dashboard, Sale Purchase (Invoices with print in the client's sample layout, Sales, Purchases), Receivable, Payable, Employee Management, Stock, Reports, Settings & Radar, AI Chat board.

Every list has Edit + Delete and Excel Import/Export. Save buttons disable while saving; inserts carry a unique client_key in the database, so double clicks cannot create duplicates. All data lives in Supabase Postgres with Row Level Security — nothing in localStorage.
