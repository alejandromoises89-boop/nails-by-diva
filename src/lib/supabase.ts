import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_PROJECT_NAME = 'nails-by-diva';
export const SUPABASE_PROJECT_REF = 'stkoctnsbmgxrvpfmozo';
export const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
export const DEFAULT_SUPABASE_REST_API_URL = `${DEFAULT_SUPABASE_URL}/rest/v1/`;
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_WGTQ0jcSwxeb5ebNdgtAqg_iTOcdZqJ';

function normalizeSupabaseOrigin(raw?: string): string {
  if (!raw || raw === 'undefined') return DEFAULT_SUPABASE_URL;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('http')) return DEFAULT_SUPABASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
    return DEFAULT_SUPABASE_URL;
  } catch {
    return DEFAULT_SUPABASE_URL;
  }
}

const envUrl = import.meta.env.VITE_SUPABASE_URL;
const envAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const SUPABASE_URL_ACTIVE = normalizeSupabaseOrigin(envUrl);
export const SUPABASE_REST_API_URL = `${SUPABASE_URL_ACTIVE}/rest/v1/`;

const trimmedKey = typeof envAnonKey === 'string' ? envAnonKey.trim() : '';
const isValidSupabaseKey =
  trimmedKey.startsWith('sb_publishable_') || trimmedKey.startsWith('eyJ');
const supabaseAnonKey = isValidSupabaseKey ? trimmedKey : DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient = createClient(SUPABASE_URL_ACTIVE, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});
