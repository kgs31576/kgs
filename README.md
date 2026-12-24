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
   - Add the other 3 users the same way (Manager, Accountant, Sales Operator).
   - Login to the app as Admin → **Settings & Radar → Users & Roles** and set
     each user's role there. Admin can also edit name, deactivate a user,
     send a password-reset email, or delete portal access from that list.
     (Creating a brand-new login is only possible in the Supabase Dashboard —
     that needs the service_role key, which is never put in this app.)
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
Edit + Delete is available on every entry for every role. Only Admin sees
Settings → Users & Roles.

## Modules
Dashboard, Sale Purchase (Invoices with print in the client's sample layout, Sales, Purchases), Receivable, Payable, Employee Management, Stock, Reports, Settings & Radar, AI Chat board.

Every list has Edit + Delete and Excel Import/Export. Save buttons disable while saving; inserts carry a unique client_key in the database, so double clicks cannot create duplicates. All data lives in Supabase Postgres with Row Level Security — nothing in localStorage.
