begin;

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- profiles
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  rider_preferences jsonb not null default '{}'::jsonb,
  driver_preferences jsonb not null default '{}'::jsonb,
  auto_accept_default boolean not null default false,
  driver_verification_status text not null default 'none'
    check (driver_verification_status in ('none', 'pending', 'verified', 'rejected')),
  driver_license_url text,
  vehicle_make text,
  vehicle_model text,
  vehicle_year text,
  vehicle_color text,
  license_plate text,
  onboarding_driver_verification_skipped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists rider_preferences jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists driver_preferences jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists auto_accept_default boolean not null default false;
alter table public.profiles add column if not exists driver_verification_status text not null default 'none';
alter table public.profiles add column if not exists driver_license_url text;
alter table public.profiles add column if not exists vehicle_make text;
alter table public.profiles add column if not exists vehicle_model text;
alter table public.profiles add column if not exists vehicle_year text;
alter table public.profiles add column if not exists vehicle_color text;
alter table public.profiles add column if not exists license_plate text;
alter table public.profiles add column if not exists onboarding_driver_verification_skipped boolean not null default false;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

update public.profiles
set driver_verification_status = 'none'
where driver_verification_status is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_driver_verification_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_driver_verification_status_check
      check (driver_verification_status in ('none', 'pending', 'verified', 'rejected'));
  end if;
end $$;

create index if not exists profiles_driver_verification_idx
  on public.profiles (driver_verification_status);

create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_profiles_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- ------------------------------------------------------------
-- saved_routes
-- ------------------------------------------------------------
create table if not exists public.saved_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  start_label text,
  end_label text,
  start_lat double precision,
  start_lng double precision,
  end_lat double precision,
  end_lng double precision,
  default_max_gap_m integer,
  default_departure_window text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.saved_routes add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.saved_routes add column if not exists label text;
alter table public.saved_routes add column if not exists start_label text;
alter table public.saved_routes add column if not exists end_label text;
alter table public.saved_routes add column if not exists start_lat double precision;
alter table public.saved_routes add column if not exists start_lng double precision;
alter table public.saved_routes add column if not exists end_lat double precision;
alter table public.saved_routes add column if not exists end_lng double precision;
alter table public.saved_routes add column if not exists default_max_gap_m integer;
alter table public.saved_routes add column if not exists default_departure_window text;
alter table public.saved_routes add column if not exists created_at timestamptz not null default now();
alter table public.saved_routes add column if not exists updated_at timestamptz not null default now();

create index if not exists saved_routes_user_id_idx
  on public.saved_routes (user_id);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'saved_routes_label_not_blank_check'
      and conrelid = 'public.saved_routes'::regclass
  ) then
    alter table public.saved_routes
      add constraint saved_routes_label_not_blank_check
      check (length(trim(label)) > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'saved_routes_default_max_gap_m_check'
      and conrelid = 'public.saved_routes'::regclass
  ) then
    alter table public.saved_routes
      add constraint saved_routes_default_max_gap_m_check
      check (default_max_gap_m is null or default_max_gap_m > 0);
  end if;
end $$;

drop trigger if exists trg_saved_routes_updated_at on public.saved_routes;
create trigger trg_saved_routes_updated_at
before update on public.saved_routes
for each row execute function public.set_profiles_updated_at();

alter table public.saved_routes enable row level security;

drop policy if exists "saved_routes_own" on public.saved_routes;
create policy "saved_routes_own"
on public.saved_routes
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- trip_templates
-- ------------------------------------------------------------
create table if not exists public.trip_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text,
  days_of_week smallint[] not null default '{}',
  time_from text,
  time_to text,
  start_label text,
  end_label text,
  start_lat double precision,
  start_lng double precision,
  end_lat double precision,
  end_lng double precision,
  default_max_gap_m integer,
  seats integer not null default 1,
  notes text,
  driver_preferences jsonb,
  active boolean not null default true,
  expand_until date,
  distance_m integer,
  duration_s integer,
  auto_accept_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.trip_templates add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.trip_templates add column if not exists label text;
alter table public.trip_templates add column if not exists days_of_week smallint[] not null default '{}';
alter table public.trip_templates add column if not exists time_from text;
alter table public.trip_templates add column if not exists time_to text;
alter table public.trip_templates add column if not exists start_label text;
alter table public.trip_templates add column if not exists end_label text;
alter table public.trip_templates add column if not exists start_lat double precision;
alter table public.trip_templates add column if not exists start_lng double precision;
alter table public.trip_templates add column if not exists end_lat double precision;
alter table public.trip_templates add column if not exists end_lng double precision;
alter table public.trip_templates add column if not exists default_max_gap_m integer;
alter table public.trip_templates add column if not exists seats integer not null default 1;
alter table public.trip_templates add column if not exists notes text;
alter table public.trip_templates add column if not exists driver_preferences jsonb;
alter table public.trip_templates add column if not exists active boolean not null default true;
alter table public.trip_templates add column if not exists expand_until date;
alter table public.trip_templates add column if not exists distance_m integer;
alter table public.trip_templates add column if not exists duration_s integer;
alter table public.trip_templates add column if not exists auto_accept_default boolean not null default false;
alter table public.trip_templates add column if not exists created_at timestamptz not null default now();
alter table public.trip_templates add column if not exists updated_at timestamptz not null default now();

create index if not exists trip_templates_user_id_idx
  on public.trip_templates (user_id);

create index if not exists trip_templates_user_active_idx
  on public.trip_templates (user_id, active);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'trip_templates_seats_check'
      and conrelid = 'public.trip_templates'::regclass
  ) then
    alter table public.trip_templates
      add constraint trip_templates_seats_check
      check (seats > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'trip_templates_default_max_gap_m_check'
      and conrelid = 'public.trip_templates'::regclass
  ) then
    alter table public.trip_templates
      add constraint trip_templates_default_max_gap_m_check
      check (default_max_gap_m is null or default_max_gap_m > 0);
  end if;
end $$;

drop trigger if exists trg_trip_templates_updated_at on public.trip_templates;
create trigger trg_trip_templates_updated_at
before update on public.trip_templates
for each row execute function public.set_profiles_updated_at();

alter table public.trip_templates enable row level security;

drop policy if exists "trip_templates_own" on public.trip_templates;
create policy "trip_templates_own"
on public.trip_templates
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- trips: route + matching + recurring support
-- ------------------------------------------------------------
alter table public.trips add column if not exists start_label text;
alter table public.trips add column if not exists end_label text;
alter table public.trips add column if not exists start_lat double precision;
alter table public.trips add column if not exists start_lng double precision;
alter table public.trips add column if not exists end_lat double precision;
alter table public.trips add column if not exists end_lng double precision;
alter table public.trips add column if not exists distance_m integer;
alter table public.trips add column if not exists duration_s integer;
alter table public.trips add column if not exists route_geojson jsonb;
alter table public.trips add column if not exists max_gap_m integer;
alter table public.trips add column if not exists driver_preferences jsonb;
alter table public.trips add column if not exists auto_accept boolean not null default false;
alter table public.trips add column if not exists trip_template_id uuid references public.trip_templates(id) on delete set null;
alter table public.trips add column if not exists recurrence_instance_date date;

create index if not exists trips_user_id_idx on public.trips (user_id);
create index if not exists trips_trip_template_id_idx on public.trips (trip_template_id);
create index if not exists trips_recurrence_instance_date_idx on public.trips (recurrence_instance_date);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'trips_seats_check'
      and conrelid = 'public.trips'::regclass
  ) then
    alter table public.trips
      add constraint trips_seats_check
      check (coalesce(seats, 1) > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'trips_max_gap_m_check'
      and conrelid = 'public.trips'::regclass
  ) then
    alter table public.trips
      add constraint trips_max_gap_m_check
      check (max_gap_m is null or max_gap_m > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'trips_distance_m_check'
      and conrelid = 'public.trips'::regclass
  ) then
    alter table public.trips
      add constraint trips_distance_m_check
      check (distance_m is null or distance_m > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'trips_duration_s_check'
      and conrelid = 'public.trips'::regclass
  ) then
    alter table public.trips
      add constraint trips_duration_s_check
      check (duration_s is null or duration_s > 0);
  end if;
end $$;

create unique index if not exists trips_unique_template_instance_idx
  on public.trips (trip_template_id, recurrence_instance_date)
  where trip_template_id is not null and recurrence_instance_date is not null;

-- ------------------------------------------------------------
-- trip_requests
-- ------------------------------------------------------------
create table if not exists public.trip_requests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  rider_user_id uuid not null,
  driver_user_id uuid not null,
  rider_name text,
  driver_name text,
  requested_seats integer not null default 1,
  needs_luggage boolean not null default false,
  message text,
  status text not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.trip_requests add column if not exists trip_id uuid;
alter table public.trip_requests add column if not exists rider_user_id uuid;
alter table public.trip_requests add column if not exists driver_user_id uuid;
alter table public.trip_requests add column if not exists rider_name text;
alter table public.trip_requests add column if not exists driver_name text;
alter table public.trip_requests add column if not exists requested_seats integer;
alter table public.trip_requests add column if not exists needs_luggage boolean;
alter table public.trip_requests add column if not exists message text;
alter table public.trip_requests add column if not exists status text;
alter table public.trip_requests add column if not exists created_at timestamptz;
alter table public.trip_requests add column if not exists updated_at timestamptz;
alter table public.trip_requests add column if not exists rider_preferences_snapshot jsonb;
alter table public.trip_requests add column if not exists rider_start_lat double precision;
alter table public.trip_requests add column if not exists rider_start_lng double precision;
alter table public.trip_requests add column if not exists rider_end_lat double precision;
alter table public.trip_requests add column if not exists rider_end_lng double precision;

update public.trip_requests set requested_seats = 1 where requested_seats is null;
update public.trip_requests set needs_luggage = false where needs_luggage is null;
update public.trip_requests set status = 'PENDING' where status is null;
update public.trip_requests set created_at = now() where created_at is null;
update public.trip_requests set updated_at = now() where updated_at is null;

alter table public.trip_requests alter column requested_seats set default 1;
alter table public.trip_requests alter column needs_luggage set default false;
alter table public.trip_requests alter column status set default 'PENDING';
alter table public.trip_requests alter column created_at set default now();
alter table public.trip_requests alter column updated_at set default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'trip_requests_requested_seats_check'
      and conrelid = 'public.trip_requests'::regclass
  ) then
    alter table public.trip_requests
      add constraint trip_requests_requested_seats_check
      check (requested_seats > 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'trip_requests_status_check'
      and conrelid = 'public.trip_requests'::regclass
  ) then
    alter table public.trip_requests
      add constraint trip_requests_status_check
      check (status in ('PENDING','ACCEPTED','REJECTED','CANCELLED','EXPIRED'));
  end if;
end $$;

create index if not exists trip_requests_trip_id_idx on public.trip_requests (trip_id);
create index if not exists trip_requests_rider_user_id_idx on public.trip_requests (rider_user_id);
create index if not exists trip_requests_driver_user_id_idx on public.trip_requests (driver_user_id);
create index if not exists trip_requests_status_idx on public.trip_requests (status);
create index if not exists trip_requests_trip_id_status_idx on public.trip_requests (trip_id, status);

create unique index if not exists trip_requests_one_active_per_rider_trip
  on public.trip_requests (trip_id, rider_user_id)
  where status in ('PENDING', 'ACCEPTED');

create or replace function public.set_trip_requests_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_trip_requests_updated_at on public.trip_requests;
create trigger trg_trip_requests_updated_at
before update on public.trip_requests
for each row execute function public.set_trip_requests_updated_at();

alter table public.trip_requests enable row level security;

drop policy if exists "trip_requests_select_participants" on public.trip_requests;
create policy "trip_requests_select_participants"
on public.trip_requests
for select
to authenticated
using (auth.uid() = rider_user_id or auth.uid() = driver_user_id);

drop policy if exists "trip_requests_insert_rider" on public.trip_requests;
create policy "trip_requests_insert_rider"
on public.trip_requests
for insert
to authenticated
with check (auth.uid() = rider_user_id);

drop policy if exists "trip_requests_update_participants" on public.trip_requests;
create policy "trip_requests_update_participants"
on public.trip_requests
for update
to authenticated
using (auth.uid() = rider_user_id or auth.uid() = driver_user_id)
with check (auth.uid() = rider_user_id or auth.uid() = driver_user_id);

-- ------------------------------------------------------------
-- trip_cancellations
-- ------------------------------------------------------------
create table if not exists public.trip_cancellations (
  trip_id uuid primary key references public.trips(id) on delete cascade,
  cancelled_by_user_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.trip_cancellations add column if not exists trip_id uuid;
alter table public.trip_cancellations add column if not exists cancelled_by_user_id uuid;
alter table public.trip_cancellations add column if not exists created_at timestamptz;

create index if not exists trip_cancellations_created_at_idx
  on public.trip_cancellations (created_at desc);

alter table public.trip_cancellations enable row level security;

drop policy if exists "trip_cancellations_select_participants" on public.trip_cancellations;
create policy "trip_cancellations_select_participants"
on public.trip_cancellations
for select
to authenticated
using (
  exists (
    select 1
    from public.trips t
    where t.id = trip_cancellations.trip_id
      and t.user_id = auth.uid()
  )
  or exists (
    select 1
    from public.trip_requests tr
    where tr.trip_id = trip_cancellations.trip_id
      and tr.rider_user_id = auth.uid()
  )
);

drop policy if exists "trip_cancellations_insert_driver" on public.trip_cancellations;
create policy "trip_cancellations_insert_driver"
on public.trip_cancellations
for insert
to authenticated
with check (
  cancelled_by_user_id = auth.uid()
  and exists (
    select 1
    from public.trips t
    where t.id = trip_cancellations.trip_id
      and t.user_id = auth.uid()
  )
);

-- ------------------------------------------------------------
-- trip_request_events
-- ------------------------------------------------------------
create table if not exists public.trip_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.trip_requests(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor_user_id uuid not null,
  actor_role text not null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.trip_request_events add column if not exists request_id uuid;
alter table public.trip_request_events add column if not exists trip_id uuid;
alter table public.trip_request_events add column if not exists actor_user_id uuid;
alter table public.trip_request_events add column if not exists actor_role text;
alter table public.trip_request_events add column if not exists event_type text;
alter table public.trip_request_events add column if not exists metadata jsonb;
alter table public.trip_request_events add column if not exists created_at timestamptz;

update public.trip_request_events set metadata = '{}'::jsonb where metadata is null;
update public.trip_request_events set created_at = now() where created_at is null;

alter table public.trip_request_events alter column metadata set default '{}'::jsonb;
alter table public.trip_request_events alter column created_at set default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'trip_request_events_actor_role_check'
      and conrelid = 'public.trip_request_events'::regclass
  ) then
    alter table public.trip_request_events
      add constraint trip_request_events_actor_role_check
      check (actor_role in ('rider', 'driver'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'trip_request_events_event_type_check'
      and conrelid = 'public.trip_request_events'::regclass
  ) then
    alter table public.trip_request_events
      add constraint trip_request_events_event_type_check
      check (
        event_type in (
          'REQUEST_CREATED',
          'REQUEST_UPDATED',
          'REQUEST_CANCELLED_BY_RIDER',
          'REQUEST_ACCEPTED',
          'REQUEST_REJECTED',
          'TRIP_CANCELLED_BY_DRIVER'
        )
      );
  end if;
end $$;

create index if not exists trip_request_events_request_id_idx on public.trip_request_events (request_id);
create index if not exists trip_request_events_trip_id_idx on public.trip_request_events (trip_id);
create index if not exists trip_request_events_created_at_idx on public.trip_request_events (created_at desc);
create index if not exists trip_request_events_event_type_idx on public.trip_request_events (event_type);

alter table public.trip_request_events enable row level security;

drop policy if exists "trip_request_events_select_participants" on public.trip_request_events;
create policy "trip_request_events_select_participants"
on public.trip_request_events
for select
to authenticated
using (
  exists (
    select 1
    from public.trip_requests tr
    where tr.id = trip_request_events.request_id
      and (tr.rider_user_id = auth.uid() or tr.driver_user_id = auth.uid())
  )
);

drop policy if exists "trip_request_events_insert_actor" on public.trip_request_events;
create policy "trip_request_events_insert_actor"
on public.trip_request_events
for insert
to authenticated
with check (actor_user_id = auth.uid());

-- ------------------------------------------------------------
-- rider_requests
-- Optional but recommended for match fallback/history
-- ------------------------------------------------------------
create table if not exists public.rider_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_text text,
  to_text text,
  start_lat double precision,
  start_lng double precision,
  end_lat double precision,
  end_lng double precision,
  rider_route_geojson jsonb,
  rider_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists rider_requests_user_id_created_at_idx
  on public.rider_requests (user_id, created_at desc);

alter table public.rider_requests enable row level security;

drop policy if exists "rider_requests_own_select" on public.rider_requests;
create policy "rider_requests_own_select"
on public.rider_requests
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "rider_requests_own_insert" on public.rider_requests;
create policy "rider_requests_own_insert"
on public.rider_requests
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "rider_requests_own_update" on public.rider_requests;
create policy "rider_requests_own_update"
on public.rider_requests
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "rider_requests_own_delete" on public.rider_requests;
create policy "rider_requests_own_delete"
on public.rider_requests
for delete
to authenticated
using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- trips_public view
-- Important: drop/recreate avoids column-order replace errors
-- ------------------------------------------------------------
drop view if exists public.trips_public;

create view public.trips_public
with (security_invoker = true)
as
select
  t.id,
  t.user_id,
  t.from_text,
  t.to_text,
  t.start_label,
  t.end_label,
  t.departure_time,
  t.seats,
  t.notes,
  t.created_at,
  t.start_lat,
  t.start_lng,
  t.end_lat,
  t.end_lng,
  t.distance_m,
  t.duration_s,
  t.route_geojson,
  t.max_gap_m,
  t.driver_preferences,
  t.auto_accept,
  t.trip_template_id,
  t.recurrence_instance_date
from public.trips t;

grant select on public.trips_public to authenticated;

-- ------------------------------------------------------------
-- realtime support
-- ------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.trip_requests;
  exception
    when duplicate_object then
      null;
  end;
end $$;

-- ------------------------------------------------------------
-- atomic accept function
-- ------------------------------------------------------------
create or replace function public.accept_trip_request_atomic(
  p_request_id uuid,
  p_driver_user_id uuid
)
returns table (
  ok boolean,
  error text,
  trip_id uuid,
  request_id uuid,
  seats_total integer,
  seats_taken integer,
  seats_left integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip_id uuid;
  v_driver_user_id uuid;
  v_status text;
  v_requested_seats integer;
  v_seats_total integer;
  v_seats_taken integer;
begin
  select tr.trip_id, tr.driver_user_id, tr.status, tr.requested_seats, greatest(1, coalesce(t.seats, 1))
  into v_trip_id, v_driver_user_id, v_status, v_requested_seats, v_seats_total
  from public.trip_requests tr
  join public.trips t on t.id = tr.trip_id
  where tr.id = p_request_id
  for update of tr, t;

  if not found then
    return query select false, 'Ride request not found.', null::uuid, p_request_id, 0, 0, 0;
    return;
  end if;

  if v_driver_user_id <> p_driver_user_id then
    return query select false, 'Only the driver can review this request.', v_trip_id, p_request_id, v_seats_total, 0, v_seats_total;
    return;
  end if;

  if exists (select 1 from public.trip_cancellations tc where tc.trip_id = v_trip_id) then
    return query select false, 'Trip has been cancelled by the driver.', v_trip_id, p_request_id, v_seats_total, 0, 0;
    return;
  end if;

  if v_status <> 'PENDING' then
    return query select false, 'Request is no longer pending.', v_trip_id, p_request_id, v_seats_total, 0, v_seats_total;
    return;
  end if;

  select coalesce(sum(requested_seats), 0)
  into v_seats_taken
  from public.trip_requests
  where trip_id = v_trip_id
    and status = 'ACCEPTED'
    and id <> p_request_id;

  if v_seats_taken + v_requested_seats > v_seats_total then
    return query select false,
      format('Not enough seats left. Requested %s, only %s left.', v_requested_seats, greatest(0, v_seats_total - v_seats_taken)),
      v_trip_id,
      p_request_id,
      v_seats_total,
      v_seats_taken,
      greatest(0, v_seats_total - v_seats_taken);
    return;
  end if;

  update public.trip_requests
  set status = 'ACCEPTED', updated_at = now()
  where id = p_request_id
    and status = 'PENDING';

  if not found then
    return query select false, 'Request is no longer pending.', v_trip_id, p_request_id, v_seats_total, v_seats_taken, greatest(0, v_seats_total - v_seats_taken);
    return;
  end if;

  v_seats_taken := v_seats_taken + v_requested_seats;

  return query
  select true,
         null::text,
         v_trip_id,
         p_request_id,
         v_seats_total,
         v_seats_taken,
         greatest(0, v_seats_total - v_seats_taken);
end;
$$;

grant execute on function public.accept_trip_request_atomic(uuid, uuid) to authenticated;

commit;
