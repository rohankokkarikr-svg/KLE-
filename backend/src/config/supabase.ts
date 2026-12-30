import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';

let cachedPublicClient: SupabaseClient | null = null;
let cachedAdminClient: SupabaseClient | null = null;

/**
 * Public Supabase client using the publishable/anon key.
 * Used for auth endpoints (signUp, signInWithPassword, getClaims, getUser).
 */
export function getSupabasePublicClient(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLIC_KEY) {
    throw new Error('Supabase URL and publishable/anon key must be configured in backend/.env');
  }
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLIC_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedPublicClient;
}

/**
 * Service-role Supabase client that bypasses RLS.
 * ONLY use on trusted server paths after explicit authorization checks or for system audit/usage logging.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in backend/.env');
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

/**
 * Creates a user-scoped Supabase client forwarding the caller's access JWT.
 * PostgreSQL Row Level Security (RLS) evaluates auth.uid() under this exact user's identity.
 */
export function createUserSupabaseClient(accessToken: string): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLIC_KEY) {
    throw new Error('Supabase URL and publishable/anon key must be configured in backend/.env');
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLIC_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
