import { safeGetBrowserSession } from "@/lib/browser-session";
import { createSupabaseBrowserClient } from "@/lib/supabaseClient";

export async function authedFetch(input: RequestInfo, init?: RequestInit) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You appear to be offline.")
  }

  const supabase = createSupabaseBrowserClient();
  const session = await safeGetBrowserSession(supabase, { silent: true });
  const token = session?.access_token;

  if (!token) throw new Error("Not logged in");

  return fetch(input, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
}
