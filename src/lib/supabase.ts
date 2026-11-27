/**
 * Supabase browser client (Vite SPA). See docs/SUPABASE.md.
 *
 * The URL and the *publishable* key are public by design (like the Firebase web
 * config): every visitor's browser receives them. Data access is enforced by RLS
 * in supabase/migrations. NEVER put the service_role / secret key here.
 */
import { createClient } from '@supabase/supabase-js';

const DEFAULT_URL = 'https://vzxgvgvvxdfadodkrrcc.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_FEsbjjclmUNNARQ0dluMYQ_mIX-r58C';

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || DEFAULT_URL;
const SUPABASE_PUBLISHABLE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY;

if (/service_role|sb_secret_/i.test(SUPABASE_PUBLISHABLE_KEY)) {
  // Fail loudly: a privileged key in the browser bypasses every RLS policy.
  throw new Error('Chave privilegiada do Supabase detectada no frontend. Use apenas a publishable/anon key.');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
