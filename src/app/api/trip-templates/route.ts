import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";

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

  const { data, error } = await supabase
    .from("trip_templates")
    .select("*")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json({ ok: false, error: "trip_templates table missing. Run migrations." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, templates: data ?? [] });
}

export async function POST(req: Request) {
  const token = getBearerToken(req);
  if (!token) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ ok: false, error: "Invalid auth" }, { status: 401 });
  }

  const role = userData.user.user_metadata?.role;
  if (role === "rider") {
    return NextResponse.json({ ok: false, error: "Riders cannot create trip templates." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload = isRecord(body) ? body : {};
  const days = Array.isArray(payload.days_of_week)
    ? (payload.days_of_week as unknown[]).filter((d): d is number => typeof d === "number" && d >= 0 && d <= 6)
    : [];

  const row = {
    user_id: userData.user.id,
    label: typeof payload.label === "string" ? payload.label.slice(0, 200) : "Commute",
    days_of_week: days,
    time_from: typeof payload.time_from === "string" ? payload.time_from.slice(0, 20) : null,
    time_to: typeof payload.time_to === "string" ? payload.time_to.slice(0, 20) : null,
    start_label: typeof payload.start_label === "string" ? payload.start_label.slice(0, 500) : null,
    end_label: typeof payload.end_label === "string" ? payload.end_label.slice(0, 500) : null,
    start_lat: typeof payload.start_lat === "number" && Number.isFinite(payload.start_lat) ? payload.start_lat : null,
    start_lng: typeof payload.start_lng === "number" && Number.isFinite(payload.start_lng) ? payload.start_lng : null,
    end_lat: typeof payload.end_lat === "number" && Number.isFinite(payload.end_lat) ? payload.end_lat : null,
    end_lng: typeof payload.end_lng === "number" && Number.isFinite(payload.end_lng) ? payload.end_lng : null,
    default_max_gap_m:
      typeof payload.default_max_gap_m === "number" && Number.isFinite(payload.default_max_gap_m)
        ? Math.round(payload.default_max_gap_m)
        : null,
    seats: Math.max(1, Math.floor(Number(payload.seats) || 1)),
    notes: typeof payload.notes === "string" ? payload.notes.slice(0, 2000) : null,
    driver_preferences: isRecord(payload.driver_preferences) ? payload.driver_preferences : null,
    active: payload.active !== false,
    expand_until:
      typeof payload.expand_until === "string" ? payload.expand_until.slice(0, 32) : null,
    distance_m:
      typeof payload.distance_m === "number" && Number.isFinite(payload.distance_m)
        ? Math.round(payload.distance_m)
        : null,
    duration_s:
      typeof payload.duration_s === "number" && Number.isFinite(payload.duration_s)
        ? Math.round(payload.duration_s)
        : null,
    auto_accept_default: Boolean(payload.auto_accept_default),
  };

  const { data, error } = await supabase.from("trip_templates").insert(row).select("*").single();

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json({ ok: false, error: "trip_templates table missing. Run migrations." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, template: data }, { status: 201 });
}

export async function DELETE(req: Request) {
  const token = getBearerToken(req);
  if (!token) return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ ok: false, error: "Invalid auth" }, { status: 401 });
  }

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

  const { error } = await supabase.from("trip_templates").delete().eq("id", id).eq("user_id", userData.user.id);

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
