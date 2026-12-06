alter table public.bookings add column request_fingerprint text;

create function private.demo_fare_paise(station_distance integer, requested_class text)
returns integer language sql immutable set search_path = '' as $$
  select 40000 + station_distance * 17000
    + case when requested_class = 'business' then 90000 else 0 end;
$$;

revoke all on function private.demo_fare_paise(integer, text) from public, anon, authenticated;
grant execute on function private.demo_fare_paise(integer, text) to anon, authenticated;

create function private.booking_segment(p_run uuid, p_from text, p_to text, p_class text)
returns table (train_id uuid, train_number text, train_name text, service_date date, first_stop integer,
  last_stop integer, departure_at timestamptz, arrival_at timestamptz, fare_paise integer)
language sql stable set search_path = '' as $$
  select train.id, train.train_number, train.name, run.service_date, origin.stop_sequence,
    destination.stop_sequence, origin.departure_at, destination.arrival_at,
    private.demo_fare_paise(abs(source.corridor_order - target.corridor_order), p_class)
  from public.train_runs run
  join public.trains train on train.id = run.train_id
  join public.run_stops origin on origin.run_id = run.id
  join public.run_stops destination on destination.run_id = run.id
  join public.stations source on source.id = origin.station_id
  join public.stations target on target.id = destination.station_id
  where run.id = p_run and run.simulated and train.simulated and source.code = p_from and target.code = p_to
    and origin.stop_sequence < destination.stop_sequence and destination.arrival_at > origin.departure_at
    and run.service_date between (now() at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date + 90
    and p_class in ('standard', 'business');
$$;

revoke all on function private.booking_segment(uuid, text, text, text) from public, anon, authenticated;

-- Public geometry and availability only. No booking, passenger or occupancy rows are returned.
create function private.seat_map(p_run uuid, p_from text, p_to text, p_class text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'train_number', segment.train_number, 'train_name', segment.train_name,
    'service_date', segment.service_date, 'departure_at', segment.departure_at,
    'arrival_at', segment.arrival_at, 'fare_paise', segment.fare_paise,
    'seats', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', seat.id, 'coach', coach.code, 'label', seat.label, 'row', seat.seat_row,
        'column', seat.seat_column, 'type', seat.seat_type,
        'available', not exists (
          select 1 from public.seat_occupancy occupied
          where occupied.run_id = p_run and occupied.seat_id = seat.id
            and occupied.leg_sequence >= segment.first_stop and occupied.leg_sequence < segment.last_stop
        )
      ) order by coach.code, seat.seat_row, seat.seat_column)
      from public.coaches coach join public.seats seat on seat.coach_id = coach.id
      where coach.train_id = segment.train_id and coach.travel_class = p_class
    ), '[]'::jsonb)
  )
  from private.booking_segment(p_run, p_from, p_to, p_class) segment;
$$;

create function public.get_seat_map(run_id uuid, from_code text, to_code text, travel_class text)
returns jsonb language sql stable set search_path = '' as $$
  select private.seat_map(run_id, from_code, to_code, travel_class);
$$;

revoke all on function private.seat_map(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.get_seat_map(uuid, text, text, text) from public, anon, authenticated;
grant execute on function private.seat_map(uuid, text, text, text),
  public.get_seat_map(uuid, text, text, text) to anon, authenticated;

create function private.confirm_simulated_booking(
  p_run uuid, p_from text, p_to text, p_class text, p_passengers jsonb, p_key uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  passenger_id uuid := auth.uid();
  selected_segment record;
  requested_seats jsonb;
  fingerprint text;
  reservation public.bookings%rowtype;
  conflicting_constraint text;
begin
  if passenger_id is null then
    raise exception 'Sign in to book' using errcode = '42501';
  end if;
  if p_run is null or p_from is null or p_to is null or p_class is null or p_key is null
    or jsonb_typeof(p_passengers) is distinct from 'array'
  then
    raise exception 'Invalid booking details' using errcode = '22023';
  end if;
  if jsonb_array_length(p_passengers) not between 1 and 6
    or exists (
      select 1 from jsonb_array_elements(p_passengers) entry
      where jsonb_typeof(entry) is distinct from 'object'
        or jsonb_typeof(entry->'name') is distinct from 'string'
        or char_length(btrim(entry->>'name')) not between 1 and 100
        or not coalesce(pg_input_is_valid(entry->>'seat_id', 'uuid'), false)
    )
  then
    raise exception 'Invalid passengers or seats' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object('seat_id', (entry->>'seat_id')::uuid, 'name', btrim(entry->>'name'))
    order by (entry->>'seat_id')::uuid)
  into requested_seats from jsonb_array_elements(p_passengers) entry;
  if (select count(distinct entry->>'seat_id') from jsonb_array_elements(requested_seats) entry)
    <> jsonb_array_length(requested_seats)
  then
    raise exception 'Choose a different seat for each passenger' using errcode = '22023';
  end if;

  fingerprint := encode(sha256(convert_to(jsonb_build_array(p_run, p_from, p_to, p_class, requested_seats)::text, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended(passenger_id::text || ':' || p_key::text, 0));
  select booking.* into reservation from public.bookings booking
    where booking.owner_id = passenger_id and booking.idempotency_key = p_key;
  if found then
    if reservation.request_fingerprint is distinct from fingerprint then
      raise exception 'Booking request already used' using errcode = '22023';
    end if;
  else
    select * into selected_segment from private.booking_segment(p_run, p_from, p_to, p_class);
    if not found or (
      select count(*) from jsonb_array_elements(requested_seats) entry
      join public.seats seat on seat.id = (entry->>'seat_id')::uuid
      join public.coaches coach on coach.id = seat.coach_id
      where coach.train_id = selected_segment.train_id and coach.travel_class = p_class
    ) <> jsonb_array_length(requested_seats)
    then
      raise exception 'Seats do not match this journey' using errcode = '22023';
    end if;

    insert into public.bookings
      (owner_id, run_id, from_sequence, to_sequence, reference, idempotency_key, total_paise, status, request_fingerprint)
    values (passenger_id, p_run, selected_segment.first_stop, selected_segment.last_stop,
      'MAHSR-' || upper(replace(gen_random_uuid()::text, '-', '')), p_key,
      selected_segment.fare_paise * jsonb_array_length(requested_seats), 'confirmed', fingerprint)
    returning * into reservation;

    with passengers as (
      insert into public.booking_passengers (booking_id, seat_id, display_name, fare_paise)
      select reservation.id, (entry->>'seat_id')::uuid, entry->>'name', selected_segment.fare_paise
      from jsonb_array_elements(requested_seats) entry
      returning id, seat_id
    )
    insert into public.seat_occupancy (run_id, seat_id, leg_sequence, booking_passenger_id)
    select p_run, passenger.seat_id, leg, passenger.id
    from passengers passenger
    cross join generate_series(selected_segment.first_stop, selected_segment.last_stop - 1) as leg
    order by passenger.seat_id, leg;
  end if;
  return jsonb_build_object('id', reservation.id, 'reference', reservation.reference,
    'total_paise', reservation.total_paise, 'status', reservation.status);
exception when unique_violation then
  get stacked diagnostics conflicting_constraint = constraint_name;
  if conflicting_constraint = 'seat_occupancy_pkey' then
    raise exception 'Seats are no longer available' using errcode = '23505';
  end if;
  raise;
end;
$$;

create function public.create_booking(
  run_id uuid, from_code text, to_code text, travel_class text, passengers jsonb, idempotency_key uuid
) returns jsonb language sql set search_path = '' as $$
  select private.confirm_simulated_booking(run_id, from_code, to_code, travel_class, passengers, idempotency_key);
$$;

create function private.cancel_simulated_booking(p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  passenger_id uuid := auth.uid();
  reservation public.bookings%rowtype;
begin
  if passenger_id is null then
    raise exception 'Sign in to cancel' using errcode = '42501';
  end if;
  select booking.* into reservation from public.bookings booking where booking.id = p_booking
    and booking.owner_id = passenger_id and booking.request_fingerprint is not null for update;
  if not found then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if reservation.status = 'cancelled' then return; end if;
  if exists (select 1 from public.train_runs run where run.id = reservation.run_id
      and run.service_date < (now() at time zone 'Asia/Kolkata')::date)
  then
    raise exception 'Past journeys cannot be cancelled' using errcode = '22023';
  end if;

  delete from public.seat_occupancy occupancy using public.booking_passengers passenger
    where occupancy.booking_passenger_id = passenger.id and passenger.booking_id = reservation.id;
  update public.bookings set status = 'cancelled' where id = reservation.id;
end;
$$;

create function public.cancel_booking(booking_id uuid)
returns void language sql set search_path = '' as $$
  select private.cancel_simulated_booking(booking_id);
$$;

create function public.booking_history()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', booking.id, 'reference', booking.reference, 'total_paise', booking.total_paise, 'status', booking.status,
    'service_date', run.service_date, 'train_name', train.name, 'from_name', source.name, 'to_name', target.name,
    'seats', array(
      select coach.code || ' ' || seat.label
      from public.booking_passengers passenger
      join public.seats seat on seat.id = passenger.seat_id
      join public.coaches coach on coach.id = seat.coach_id
      where passenger.booking_id = booking.id
      order by coach.code, seat.seat_row, seat.seat_column
    )
  ) order by booking.created_at desc, booking.id), '[]'::jsonb)
  from public.bookings booking
  join public.train_runs run on run.id = booking.run_id
  join public.trains train on train.id = run.train_id
  join public.run_stops origin on origin.run_id = run.id and origin.stop_sequence = booking.from_sequence
  join public.run_stops destination on destination.run_id = run.id and destination.stop_sequence = booking.to_sequence
  join public.stations source on source.id = origin.station_id
  join public.stations target on target.id = destination.station_id
  where booking.owner_id = (select auth.uid());
$$;

revoke all on function private.confirm_simulated_booking(uuid, text, text, text, jsonb, uuid),
  public.create_booking(uuid, text, text, text, jsonb, uuid), private.cancel_simulated_booking(uuid),
  public.cancel_booking(uuid), public.booking_history() from public, anon, authenticated;
grant execute on function private.confirm_simulated_booking(uuid, text, text, text, jsonb, uuid),
  public.create_booking(uuid, text, text, text, jsonb, uuid), private.cancel_simulated_booking(uuid),
  public.cancel_booking(uuid), public.booking_history() to authenticated;

-- Inventory quotes and search results use the same fare calculation.
create or replace function public.search_runs(
  from_code text, to_code text, travel_date date, travel_class text, party_size integer
) returns table (
  run_id uuid, train_number text, train_name text, departure_at timestamptz,
  arrival_at timestamptz, duration_minutes integer, fare_paise integer,
  available_seats integer, intermediate_stations text[]
)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if from_code is null or to_code is null or from_code = to_code
    or travel_date is null or travel_date not between today and today + 90
    or travel_class is null or travel_class not in ('standard', 'business')
    or party_size is null or party_size not between 1 and 6
    or not exists (select 1 from public.stations station where station.code = from_code)
    or not exists (select 1 from public.stations station where station.code = to_code)
  then
    raise exception 'Invalid train search parameters' using errcode = '22023';
  end if;

  return query
    select run.id, train.train_number, train.name, origin.departure_at, destination.arrival_at,
      (extract(epoch from (destination.arrival_at - origin.departure_at)) / 60)::integer,
      private.demo_fare_paise(abs(source.corridor_order - target.corridor_order), travel_class),
      availability.seats,
      array(
        select station.name
        from public.run_stops intermediate
        join public.stations station on station.id = intermediate.station_id
        where intermediate.run_id = run.id
          and intermediate.stop_sequence > origin.stop_sequence
          and intermediate.stop_sequence < destination.stop_sequence
        order by intermediate.stop_sequence
      )
    from public.train_runs run
    join public.trains train on train.id = run.train_id
    join public.run_stops origin on origin.run_id = run.id
    join public.run_stops destination on destination.run_id = run.id and destination.stop_sequence > origin.stop_sequence
    join public.stations source on source.id = origin.station_id and source.code = from_code
    join public.stations target on target.id = destination.station_id and target.code = to_code
    cross join lateral (
      select private.count_search_seats(run.id, origin.stop_sequence, destination.stop_sequence, travel_class) as seats
    ) availability
    where run.service_date = travel_date and run.simulated and train.simulated
      and destination.arrival_at > origin.departure_at and availability.seats >= party_size
    order by origin.departure_at, train.train_number;
end;
$$;
