alter table public.bookings add column boarded_at timestamptz;

create function private.confirm_demo_boarding(p_booking uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  passenger_id uuid := auth.uid();
  recorded_at timestamptz;
begin
  if passenger_id is null then
    raise exception 'Sign in to confirm boarding' using errcode = '42501';
  end if;
  update public.bookings booking
  set boarded_at = coalesce(booking.boarded_at, now())
  from public.train_runs run
  where booking.id = p_booking and booking.owner_id = passenger_id
    and booking.status = 'confirmed' and run.id = booking.run_id and run.simulated
    and run.service_date >= (now() at time zone 'Asia/Kolkata')::date
  returning booking.boarded_at into recorded_at;
  if not found then
    raise exception 'Booking unavailable for boarding' using errcode = 'P0002';
  end if;
  return recorded_at;
end;
$$;

create function public.confirm_boarding(booking_id uuid)
returns timestamptz language sql set search_path = '' as $$
  select private.confirm_demo_boarding(booking_id);
$$;

revoke all on function private.confirm_demo_boarding(uuid), public.confirm_boarding(uuid) from public, anon, authenticated;
grant execute on function private.confirm_demo_boarding(uuid), public.confirm_boarding(uuid) to authenticated;

-- Only the seeded demo services receive these illustrative gate assignments.
update public.run_stops stop
set gate = case stop.platform when '1' then 'A' when '2' then 'B' end
from public.train_runs run join public.trains train on train.id = run.train_id
where stop.run_id = run.id and stop.gate is null and stop.platform in ('1', '2')
  and run.simulated and train.simulated and train.train_number in ('HSR-201', 'HSR-202', 'HSR-203', 'HSR-204');

create or replace function public.booking_history()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', booking.id, 'reference', booking.reference, 'total_paise', booking.total_paise, 'status', booking.status,
    'service_date', run.service_date, 'train_number', train.train_number, 'train_name', train.name,
    'departure_at', origin.departure_at, 'arrival_at', destination.arrival_at, 'platform', origin.platform, 'gate', origin.gate, 'from_code', source.code, 'boarded_at', booking.boarded_at, 'from_name', source.name, 'to_name', target.name,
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

create or replace function private.cancel_simulated_booking(p_booking uuid)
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
  if reservation.boarded_at is not null then
    raise exception 'Boarded journeys cannot be cancelled' using errcode = '22023';
  end if;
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
