-- Occupancy stays private. Search only receives a count for a valid run segment.
create function private.count_search_seats(
  requested_run uuid, first_stop integer, last_stop integer, requested_class text
) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.train_runs run
  join public.run_stops origin on origin.run_id = run.id and origin.stop_sequence = first_stop
  join public.run_stops destination on destination.run_id = run.id and destination.stop_sequence = last_stop
  join public.coaches coach on coach.train_id = run.train_id and coach.travel_class = requested_class
  join public.seats seat on seat.coach_id = coach.id
  where run.id = requested_run and run.simulated and first_stop < last_stop
    and not exists (
      select 1 from public.seat_occupancy occupancy
      where occupancy.run_id = run.id and occupancy.seat_id = seat.id
        and occupancy.leg_sequence >= first_stop and occupancy.leg_sequence < last_stop
    );
$$;

revoke all on function private.count_search_seats(uuid, integer, integer, text) from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.count_search_seats(uuid, integer, integer, text) to anon, authenticated;

create function public.search_runs(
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
      40000 + abs(source.corridor_order - target.corridor_order) * 17000 +
        case when travel_class = 'business' then 90000 else 0 end,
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

revoke all on function public.search_runs(text, text, date, text, integer) from public;
grant execute on function public.search_runs(text, text, date, text, integer) to anon, authenticated;
