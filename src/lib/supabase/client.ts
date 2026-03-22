import { processLock } from "@supabase/auth-js";
import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let browserClient: ReturnType<typeof createBrowserClient> | null = null;

export function createSupabaseBrowserClient() {
  if (!supabaseUrl || !anonKey) {
    if (typeof window !== "undefined") {
      console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
    }
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }

  if (!browserClient) {
    browserClient = createBrowserClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: true,
        persistSession: true,
        lock: processLock,
      },
    });
  }

  return browserClient;
}

function isYorkEmail(email: string) {
  const e = email.trim().toLowerCase();
  return e.endsWith("@my.yorku.ca") || e.endsWith("@yorku.ca");
}



export async function signUp(email: string, password: string) {
  if (!isYorkEmail(email)) {
    return { error: "Use your York email (@my.yorku.ca or @yorku.ca)." };
  }

  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: "http://localhost:3000/auth/callback",
    },
  });

  return { error: error?.message };
}
