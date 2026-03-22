import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";
import { mergeRidePreferences } from "@/lib/preferences-schema";

function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [type, token] = auth.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function GET(req: Request) {
  const token = getBearerToken(req);
  if (!token) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ ok: false, error: "Invalid auth" }, { status: 401 });
  }

  const uid = userData.user.id;

  const { data: row, error } = await supabase
    .from("profiles")
    .select(
      "rider_preferences,driver_preferences,auto_accept_default,driver_verification_status,driver_license_url,vehicle_make,vehicle_model,vehicle_year,vehicle_color,license_plate,onboarding_driver_verification_skipped"
    )
    .eq("id", uid)
    .maybeSingle();

  if (error && error.code !== "PGRST116" && error.code !== "42P01") {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rider = mergeRidePreferences(row?.rider_preferences ?? {});
  const driver = mergeRidePreferences(row?.driver_preferences ?? {});

  return NextResponse.json({
    ok: true,
    profile: {
      id: uid,
      rider_preferences: rider,
      driver_preferences: driver,
      auto_accept_default: Boolean(row?.auto_accept_default),
      driver_verification_status: (row?.driver_verification_status as string) ?? "none",
      driver_license_url: row?.driver_license_url ?? null,
      vehicle_make: row?.vehicle_make ?? "",
      vehicle_model: row?.vehicle_model ?? "",
      vehicle_year: row?.vehicle_year ?? "",
      vehicle_color: row?.vehicle_color ?? "",
      license_plate: row?.license_plate ?? "",
      onboarding_driver_verification_skipped: Boolean(row?.onboarding_driver_verification_skipped),
    },
  });
}

export async function PATCH(req: Request) {
  const token = getBearerToken(req);
  if (!token) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ ok: false, error: "Invalid auth" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload = isRecord(body) ? body : {};
  const uid = userData.user.id;

  const updates: Record<string, unknown> = {};

  if ("rider_preferences" in payload) {
    const merged = mergeRidePreferences(payload.rider_preferences);
    updates.rider_preferences = merged;
  }
  if ("driver_preferences" in payload) {
    const merged = mergeRidePreferences(payload.driver_preferences);
    updates.driver_preferences = merged;
  }
  if ("auto_accept_default" in payload) {
    updates.auto_accept_default = Boolean(payload.auto_accept_default);
  }
  if ("driver_verification_status" in payload && typeof payload.driver_verification_status === "string") {
    const s = payload.driver_verification_status;
    if (["none", "pending", "verified", "rejected"].includes(s)) {
      updates.driver_verification_status = s;
    }
  }
  if ("driver_license_url" in payload) {
    updates.driver_license_url =
      payload.driver_license_url === null ? null : String(payload.driver_license_url).slice(0, 2048);
  }
  for (const key of ["vehicle_make", "vehicle_model", "vehicle_year", "vehicle_color", "license_plate"] as const) {
    if (key in payload && typeof payload[key] === "string") {
      updates[key] = payload[key].slice(0, 200);
    }
  }
  if ("onboarding_driver_verification_skipped" in payload) {
    updates.onboarding_driver_verification_skipped = Boolean(payload.onboarding_driver_verification_skipped);
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ ok: false, error: "No valid fields to update" }, { status: 400 });
  }

  const upsertRow = {
    id: uid,
    ...updates,
  };

  const { data: saved, error } = await supabase.from("profiles").upsert(upsertRow, { onConflict: "id" }).select().single();

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json(
        {
          ok: false,
          error: "profiles table missing. Apply Supabase migration 20260323_mvp_v2_core.sql",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rider = mergeRidePreferences((saved as { rider_preferences?: unknown })?.rider_preferences ?? {});
  const driver = mergeRidePreferences((saved as { driver_preferences?: unknown })?.driver_preferences ?? {});

  return NextResponse.json({
    ok: true,
    profile: {
      id: uid,
      rider_preferences: rider,
      driver_preferences: driver,
      auto_accept_default: Boolean((saved as { auto_accept_default?: boolean }).auto_accept_default),
      driver_verification_status: String((saved as { driver_verification_status?: string }).driver_verification_status ?? "none"),
      driver_license_url: (saved as { driver_license_url?: string | null }).driver_license_url ?? null,
      vehicle_make: String((saved as { vehicle_make?: string }).vehicle_make ?? ""),
      vehicle_model: String((saved as { vehicle_model?: string }).vehicle_model ?? ""),
      vehicle_year: String((saved as { vehicle_year?: string }).vehicle_year ?? ""),
      vehicle_color: String((saved as { vehicle_color?: string }).vehicle_color ?? ""),
      license_plate: String((saved as { license_plate?: string }).license_plate ?? ""),
      onboarding_driver_verification_skipped: Boolean(
        (saved as { onboarding_driver_verification_skipped?: boolean }).onboarding_driver_verification_skipped
      ),
    },
  });
}
