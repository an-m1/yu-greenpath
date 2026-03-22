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

/** Build ISO departure time: date (local) + time "HH:MM" */
function combineDateAndTime(date: Date, timeHHMM: string | null | undefined): string | null {
  if (!timeHHMM || !/^\d{1,2}:\d{2}/.test(timeHHMM)) {
    const d = new Date(date);
    d.setHours(8, 0, 0, 0);
    return d.toISOString();
  }
  const [h, m] = timeHHMM.split(":").map((x) => Number(x));
  const d = new Date(date);
  d.setHours(Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0, 0, 0);
  return d.toISOString();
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
    return NextResponse.json({ ok: false, error: "Riders cannot expand templates." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload = isRecord(body) ? body : {};
  const templateId = typeof payload.template_id === "string" ? payload.template_id : "";
  const daysForward = Math.min(60, Math.max(1, Math.floor(Number(payload.days_forward) || 14)));

  if (!templateId) {
    return NextResponse.json({ ok: false, error: "template_id required" }, { status: 400 });
  }

  const { data: tpl, error: tplErr } = await supabase
    .from("trip_templates")
    .select("*")
    .eq("id", templateId)
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (tplErr || !tpl) {
    return NextResponse.json({ ok: false, error: tplErr?.message || "Template not found" }, { status: 404 });
  }

  const t = tpl as Record<string, unknown>;
  const daysOfWeek = Array.isArray(t.days_of_week)
    ? (t.days_of_week as number[]).filter((d) => d >= 0 && d <= 6)
    : [];

  if (!daysOfWeek.length) {
    return NextResponse.json({ ok: false, error: "Template has no days_of_week set." }, { status: 400 });
  }

  const startLat = typeof t.start_lat === "number" ? t.start_lat : null;
  const startLng = typeof t.start_lng === "number" ? t.start_lng : null;
  const endLat = typeof t.end_lat === "number" ? t.end_lat : null;
  const endLng = typeof t.end_lng === "number" ? t.end_lng : null;
  const maxGap = typeof t.default_max_gap_m === "number" && t.default_max_gap_m > 0 ? Math.round(t.default_max_gap_m as number) : 10000;
  const distance_m =
    typeof t.distance_m === "number" && Number.isFinite(t.distance_m) ? Math.round(t.distance_m as number) : 5000;
  const duration_s =
    typeof t.duration_s === "number" && Number.isFinite(t.duration_s) ? Math.round(t.duration_s as number) : 900;

  if (
    startLat === null ||
    startLng === null ||
    endLat === null ||
    endLng === null ||
    typeof t.start_label !== "string" ||
    typeof t.end_label !== "string"
  ) {
    return NextResponse.json(
      { ok: false, error: "Template needs start/end labels and coordinates to expand trips." },
      { status: 400 }
    );
  }

  const fromText = String(t.start_label);
  const toText = String(t.end_label);
  const timeFrom = typeof t.time_from === "string" ? t.time_from : "08:00";

  const createdIds: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < daysForward; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dow = d.getDay();
    if (!daysOfWeek.includes(dow)) continue;

    const departureTime = combineDateAndTime(d, timeFrom);
    const insertPayload: Record<string, unknown> = {
      user_id: userData.user.id,
      from_text: fromText,
      to_text: toText,
      departure_time: departureTime,
      seats: Math.max(1, Number(t.seats) || 1),
      notes: typeof t.notes === "string" ? t.notes : null,
      start_label: t.start_label,
      end_label: t.end_label,
      start_lat: startLat,
      start_lng: startLng,
      end_lat: endLat,
      end_lng: endLng,
      distance_m,
      duration_s,
      max_gap_m: maxGap,
      driver_preferences: t.driver_preferences ?? null,
      trip_template_id: templateId,
      recurrence_instance_date: d.toISOString().slice(0, 10),
      auto_accept: Boolean(t.auto_accept_default),
    };

    let { data: trip, error: insErr } = await supabase.from("trips").insert(insertPayload).select("id").single();

    if (insErr?.code === "42703") {
      const { trip_template_id: _a, recurrence_instance_date: _b, auto_accept: _c, ...rest } = insertPayload;
      const retry = await supabase.from("trips").insert(rest).select("id").single();
      trip = retry.data;
      insErr = retry.error;
    }

    if (!insErr && trip && typeof (trip as { id?: string }).id === "string") {
      createdIds.push((trip as { id: string }).id);
    }
  }

  return NextResponse.json({ ok: true, created_trip_ids: createdIds, count: createdIds.length });
}
