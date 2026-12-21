import { createClient, SupabaseClient } from '@supabase/supabase-js';

// `import.meta.env` only exists under Vite — node:test imports this module too.
const env = import.meta.env ?? {};
const url = env.VITE_ADMIN_SUPABASE_URL || '';
const anonKey = env.VITE_ADMIN_SUPABASE_ANON_KEY || '';

export const isAdminSupabaseConfigured: boolean = Boolean(
  url && anonKey && !url.includes('placeholder') && url.startsWith('http')
);

let instance: SupabaseClient | null = null;
if (isAdminSupabaseConfigured) {
  instance = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

export const adminSupabase = instance;

export async function adminSignOut(): Promise<void> {
  if (instance) {
    try {
      await instance.auth.signOut();
    } catch {
      // signing out of a dead session is still a signed-out session
    }
  }
}
