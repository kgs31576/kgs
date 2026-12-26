# Ehsan KGS Hardware — Gujranwala

Hardware trading & stock system (Next.js + Supabase).

## Setup (one time)
1. Create a Supabase project.
2. Supabase Dashboard → SQL Editor → run the whole `supabase-setup.sql` file (role: postgres).
3. This is a staff portal — **login only, no public signup / Create account**.
   - Authentication → Sign In / Providers (or Settings): turn OFF
     "Allow new users to sign up".
   - Authentication → Users → **Add user**: create the **Admin account first**
     (email + password, tick Auto Confirm User). The first account becomes
     Admin automatically.
   - Login to the app as Admin → **Users** →
     **Create New Account**: create Manager / Accountant / Sales Operator
     accounts right there (name, email, password, role). No need to go to
     the Supabase Dashboard for new users. Admin can also edit name/role,
     deactivate a user, send a password-reset email, or delete portal
     access from that list. Account creation runs through a server API
     route that first verifies the caller is an active Admin.
4. Env vars (Vercel → Settings → Environment Variables, and `.env.local` locally):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-SECRET-KEY
   ```
   Values: Supabase Dashboard → Project Settings → API.
   **SUPABASE_SERVICE_ROLE_KEY is a server-only secret** (needed so the Admin
   can create accounts from Settings). Set it in Vercel env WITHOUT the
   NEXT_PUBLIC_ prefix and never expose it in browser code.
5. Redeploy after adding env vars.

## After deploy — quick check
1. Open the live site: only the login screen should show (no Create account).
2. Sign in as the first Admin created in Supabase.
3. Users → Create New Account: add the remaining
   staff accounts and confirm each role can sign in.
4. Add one product and one sale invoice, then Edit and Delete a test entry
   to confirm stock and balances reverse correctly before handing over.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in Supabase URL + anon key + service_role key
npm run dev
```

## Roles
Admin / Owner, Manager, Accountant, Sales Operator. Screens differ per role;
Edit + Delete is available on every entry for every role. Only Admin sees
Settings → Users & Roles.

## Modules
Dashboard (`/`), Sales (`/sales`, invoices with print in the client's sample layout), Purchases (`/purchases`), Receivable (`/receivable`), Payable (`/payable`), Party Ledgers (`/ledgers`, customer/vendor ledger with debit/credit running balance; add customer/vendor by name, opening balance, manual ledger entries), Employees (`/employees`), Stock (`/stock`), Reports (`/reports`), Radar (`/radar`), AI Chat (`/ai-chat`), Settings (`/settings`), Users (`/users`, Admin only).

Every list has Edit + Delete and Excel Import/Export. Save buttons disable while saving; inserts carry a unique client_key in the database, so double clicks cannot create duplicates. All data lives in Supabase Postgres with Row Level Security — nothing in localStorage.

## Project structure

- `app/` — one route folder per module (`app/sales`, `app/purchases`, …); each `page.tsx` only renders its module.
- `modules/` — one folder per feature (`dashboard`, `sales`, `purchases`, `receivable`, `payable`, `ledgers`, `employees`, `stock`, `reports`, `radar`, `ai-chat`, `settings`, `users`); shared helpers in `modules/shared`.
- `components/layout` — app shell/navigation; `components/auth` — login/setup screens; `components/ui` — shared CRUD table (Edit/Delete/import/export).
- `lib/core` — types, calculations, Excel; `lib/supabase` — Supabase client + data store; `lib/navigation.ts` — module routes and role access.
