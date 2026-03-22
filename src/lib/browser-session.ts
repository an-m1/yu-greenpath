import type { Session, SupabaseClient } from "@supabase/supabase-js"

function isNetworkLikeError(error: unknown) {
  if (!(error instanceof Error)) return false
  const message = error.message.toLowerCase()
  return (
    message.includes("networkerror") ||
    message.includes("failed to fetch") ||
    message.includes("abort") ||
    message.includes("fetch")
  )
}

export async function safeGetBrowserSession(
  supabase: SupabaseClient,
  options?: { silent?: boolean }
): Promise<Session | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return null
  }

  try {
    const { data, error } = await supabase.auth.getSession()
    if (error) {
      if (!options?.silent) {
        console.warn("[auth] session lookup failed", error.message)
      }
      return null
    }
    return data.session ?? null
  } catch (error) {
    if (!options?.silent && !isNetworkLikeError(error)) {
      console.warn("[auth] session lookup crashed", error)
    }
    return null
  }
}
