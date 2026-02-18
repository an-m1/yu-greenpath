-- Reconciliation migration: run once to ensure the full trip-request pipeline exists.
-- Safe to run after partial/manual SQL pastes.

begin;

create extension if not exists pgcrypto;

-- 1) trip_requests -----------------------------------------------------------------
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

alter table public.trip_requests alter column trip_id set not null;
alter table public.trip_requests alter column rider_user_id set not null;
alter table public.trip_requests alter column driver_user_id set not null;
alter table public.trip_requests alter column requested_seats set not null;
alter table public.trip_requests alter column needs_luggage set not null;
alter table public.trip_requests alter column status set not null;
alter table public.trip_requests alter column created_at set not null;
alter table public.trip_requests alter column updated_at set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'trip_requests_trip_id_fkey'
      and conrelid = 'public.trip_requests'::regclass
  ) then
    alter table public.trip_requests
      add constraint trip_requests_trip_id_fkey
      foreign key (trip_id) references public.trips(id) on delete cascade;
  end if;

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

-- 2) trip_cancellations -------------------------------------------------------------
create table if not exists public.trip_cancellations (
  trip_id uuid primary key references public.trips(id) on delete cascade,
  cancelled_by_user_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.trip_cancellations add column if not exists trip_id uuid;
alter table public.trip_cancellations add column if not exists cancelled_by_user_id uuid;
alter table public.trip_cancellations add column if not exists created_at timestamptz;
update public.trip_cancellations set created_at = now() where created_at is null;
alter table public.trip_cancellations alter column created_at set default now();
alter table public.trip_cancellations alter column trip_id set not null;
alter table public.trip_cancellations alter column cancelled_by_user_id set not null;
alter table public.trip_cancellations alter column created_at set not null;

create index if not exists trip_cancellations_created_at_idx on public.trip_cancellations (created_at desc);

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

-- 3) trip_request_events ------------------------------------------------------------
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

alter table public.trip_request_events alter column request_id set not null;
alter table public.trip_request_events alter column trip_id set not null;
alter table public.trip_request_events alter column actor_user_id set not null;
alter table public.trip_request_events alter column actor_role set not null;
alter table public.trip_request_events alter column event_type set not null;
alter table public.trip_request_events alter column metadata set not null;
alter table public.trip_request_events alter column created_at set not null;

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

-- 4) Atomic accept function ---------------------------------------------------------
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
