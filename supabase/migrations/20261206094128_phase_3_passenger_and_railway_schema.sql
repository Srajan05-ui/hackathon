create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr', 'gu')),
  created_at timestamptz not null default now()
);

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  region text not null,
  corridor_order integer not null unique check (corridor_order > 0)
);

create table public.trains (
  id uuid primary key default gen_random_uuid(),
  train_number text not null unique,
  name text not null,
  simulated boolean not null default true
);

create table public.train_runs (
  id uuid primary key default gen_random_uuid(),
  train_id uuid not null references public.trains(id),
  service_date date not null,
  simulated boolean not null default true,
  unique (train_id, service_date)
);

create table public.run_stops (
  run_id uuid not null references public.train_runs(id) on delete cascade,
  stop_sequence integer not null check (stop_sequence > 0),
  station_id uuid not null references public.stations(id),
  arrival_at timestamptz,
  departure_at timestamptz,
  platform text,
  gate text,
  primary key (run_id, stop_sequence),
  unique (run_id, station_id),
  check (arrival_at is not null or departure_at is not null),
  check (arrival_at <= departure_at)
);

create table public.coaches (
  id uuid primary key default gen_random_uuid(),
  train_id uuid not null references public.trains(id),
  code text not null,
  travel_class text not null check (travel_class in ('standard', 'business')),
  unique (train_id, code)
);

create table public.seats (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches(id),
  label text not null,
  seat_row integer not null check (seat_row > 0),
  seat_column integer not null check (seat_column > 0),
  seat_type text not null check (seat_type in ('window', 'aisle', 'accessible')),
  unique (coach_id, label),
  unique (coach_id, seat_row, seat_column)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  run_id uuid not null references public.train_runs(id),
  from_sequence integer not null,
  to_sequence integer not null,
  reference text not null unique,
  idempotency_key uuid not null,
  total_paise integer not null check (total_paise >= 0),
  status text not null check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (owner_id, idempotency_key),
  foreign key (run_id, from_sequence) references public.run_stops(run_id, stop_sequence),
  foreign key (run_id, to_sequence) references public.run_stops(run_id, stop_sequence),
  check (from_sequence < to_sequence)
);

create table public.booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  seat_id uuid not null references public.seats(id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  fare_paise integer not null check (fare_paise >= 0),
  unique (booking_id, seat_id)
);

create table public.seat_occupancy (
  run_id uuid not null,
  seat_id uuid not null references public.seats(id),
  leg_sequence integer not null,
  booking_passenger_id uuid not null references public.booking_passengers(id) on delete cascade,
  primary key (run_id, seat_id, leg_sequence),
  foreign key (run_id, leg_sequence) references public.run_stops(run_id, stop_sequence)
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  booking_passenger_id uuid not null unique references public.booking_passengers(id) on delete cascade,
  verification_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.railway_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.train_runs(id),
  event_key text not null,
  event_type text not null,
  effective_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  unique (run_id, event_key)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  railway_event_id uuid references public.railway_events(id) on delete set null,
  event_key text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, event_key)
);

create index run_stops_station_departure_idx on public.run_stops (station_id, departure_at);
create index bookings_owner_created_idx on public.bookings (owner_id, created_at desc);
create index bookings_run_from_idx on public.bookings (run_id, from_sequence);
create index bookings_run_to_idx on public.bookings (run_id, to_sequence);
create index booking_passengers_seat_idx on public.booking_passengers (seat_id);
create index seat_occupancy_passenger_idx on public.seat_occupancy (booking_passenger_id);
create index seat_occupancy_run_leg_idx on public.seat_occupancy (run_id, leg_sequence);
create index seat_occupancy_seat_idx on public.seat_occupancy (seat_id);
create index railway_events_run_time_idx on public.railway_events (run_id, effective_at);
create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);
create index notifications_booking_idx on public.notifications (booking_id);
create index notifications_railway_event_idx on public.notifications (railway_event_id);

alter table public.profiles enable row level security;
alter table public.stations enable row level security;
alter table public.trains enable row level security;
alter table public.train_runs enable row level security;
alter table public.run_stops enable row level security;
alter table public.coaches enable row level security;
alter table public.seats enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_passengers enable row level security;
alter table public.seat_occupancy enable row level security;
alter table public.tickets enable row level security;
alter table public.railway_events enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles, public.stations, public.trains, public.train_runs,
  public.run_stops, public.coaches, public.seats, public.bookings, public.booking_passengers,
  public.seat_occupancy, public.tickets, public.railway_events, public.notifications from public, anon, authenticated;

grant select on public.stations, public.trains, public.train_runs, public.run_stops to anon, authenticated;
grant select on public.coaches, public.seats, public.profiles, public.bookings,
  public.booking_passengers, public.tickets, public.notifications to authenticated;
grant select, insert, update, delete on public.profiles, public.stations, public.trains, public.train_runs,
  public.run_stops, public.coaches, public.seats, public.bookings, public.booking_passengers,
  public.seat_occupancy, public.tickets, public.railway_events, public.notifications to service_role;
grant update (display_name, locale) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Read stations" on public.stations for select to anon, authenticated using (true);
create policy "Read trains" on public.trains for select to anon, authenticated using (true);
create policy "Read runs" on public.train_runs for select to anon, authenticated using (true);
create policy "Read stops" on public.run_stops for select to anon, authenticated using (true);
create policy "Read coaches" on public.coaches for select to authenticated using (true);
create policy "Read layout seats" on public.seats for select to authenticated using (true);

create policy "Read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read own bookings" on public.bookings for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "Read own passengers" on public.booking_passengers for select to authenticated
  using (exists (select 1 from public.bookings booking where booking.id = booking_id));
create policy "Read own tickets" on public.tickets for select to authenticated
  using (exists (select 1 from public.booking_passengers passenger where passenger.id = booking_passenger_id));
create policy "Read own notifications" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "Update own notification read state" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Only the auth.users insert trigger can call this. Metadata supplies a display label.
create function private.create_passenger_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 80), ''), 'Passenger'))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.create_passenger_profile() from public, anon, authenticated;
create trigger create_passenger_profile after insert on auth.users
  for each row execute function private.create_passenger_profile();

insert into public.profiles (id, display_name)
select id, coalesce(nullif(left(btrim(raw_user_meta_data ->> 'display_name'), 80), ''), 'Passenger')
from auth.users
on conflict (id) do nothing;
