import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { CookieOptions } from "@supabase/ssr";

function mustGetEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
}

const supabaseUrl = mustGetEnv("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = mustGetEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceRoleKey = mustGetEnv("SUPABASE_SERVICE_ROLE_KEY");

/** Admin client (bypasses RLS). Server-only. */
export const supabaseAdmin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

type CookieToSet = {
  name: string;
  value: string;
  options?: CookieOptions;
};

/**
 * Session-aware server client (respects RLS).
 * IMPORTANT: async because `cookies()` is Promise-typed in your Next setup.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
}

/** Token-based server client for API routes using Bearer auth. */
export function createSupabaseServerClientWithToken(token: string) {
  return createSupabaseClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
}
