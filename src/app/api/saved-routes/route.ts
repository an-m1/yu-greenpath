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
    .from("saved_routes")
    .select("*")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json({ ok: false, error: "saved_routes table missing. Run migrations." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, routes: data ?? [] });
}

export async function POST(req: Request) {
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
  const label = typeof payload.label === "string" ? payload.label.trim() : "";
  if (!label) {
    return NextResponse.json({ ok: false, error: "label is required" }, { status: 400 });
  }

  const row = {
    user_id: userData.user.id,
    label: label.slice(0, 200),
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
    default_departure_window:
      typeof payload.default_departure_window === "string" ? payload.default_departure_window.slice(0, 200) : null,
  };

  const { data, error } = await supabase.from("saved_routes").insert(row).select("*").single();

  if (error) {
    if (error.code === "42P01") {
      return NextResponse.json({ ok: false, error: "saved_routes table missing. Run migrations." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, route: data }, { status: 201 });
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
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
  }

  const { error } = await supabase.from("saved_routes").delete().eq("id", id).eq("user_id", userData.user.id);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
