import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True only when both public env vars are set (Vercel / .env.local). */
export const supabaseConfigured = Boolean(url && anonKey);

/**
 * Browser Supabase client. Only the public URL + anon key are used;
 * data is protected by Row Level Security (see supabase-setup.sql).
 * Never put a service_role key in this app.
 */
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null;
