-- MVP v2: profiles, saved routes, trip templates, trips/trip_requests extensions, RLS.
-- Requires prior migrations (trips, trip_requests, auth.users).

begin;

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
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

create index if not exists profiles_driver_verification_idx on public.profiles (driver_verification_status);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles for select to authenticated
using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles for insert to authenticated
with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.set_profiles_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_profiles_updated_at();

-- ---------------------------------------------------------------------------
-- saved_routes
-- ---------------------------------------------------------------------------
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

create index if not exists saved_routes_user_id_idx on public.saved_routes (user_id);

alter table public.saved_routes enable row level security;

drop policy if exists "saved_routes_own" on public.saved_routes;
create policy "saved_routes_own"
on public.saved_routes for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop trigger if exists trg_saved_routes_updated_at on public.saved_routes;
create trigger trg_saved_routes_updated_at
before update on public.saved_routes
for each row execute function public.set_profiles_updated_at();

-- ---------------------------------------------------------------------------
-- trip_templates (recurring series definitions)
-- ---------------------------------------------------------------------------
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

create index if not exists trip_templates_user_id_idx on public.trip_templates (user_id);

alter table public.trip_templates enable row level security;

drop policy if exists "trip_templates_own" on public.trip_templates;
create policy "trip_templates_own"
on public.trip_templates for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop trigger if exists trg_trip_templates_updated_at on public.trip_templates;
create trigger trg_trip_templates_updated_at
before update on public.trip_templates
for each row execute function public.set_profiles_updated_at();

-- ---------------------------------------------------------------------------
-- trips: auto_accept, template link, optional recurrence marker
-- ---------------------------------------------------------------------------
alter table public.trips add column if not exists auto_accept boolean not null default false;
alter table public.trips add column if not exists trip_template_id uuid references public.trip_templates (id) on delete set null;
alter table public.trips add column if not exists recurrence_instance_date date;

-- ---------------------------------------------------------------------------
-- trip_requests: snapshot for ranking / explainability
-- ---------------------------------------------------------------------------
alter table public.trip_requests add column if not exists rider_preferences_snapshot jsonb;
alter table public.trip_requests add column if not exists rider_start_lat double precision;
alter table public.trip_requests add column if not exists rider_start_lng double precision;
alter table public.trip_requests add column if not exists rider_end_lat double precision;
alter table public.trip_requests add column if not exists rider_end_lng double precision;

commit;
