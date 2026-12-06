-- Issuance follows the passenger row in the same transaction as the seat claim.
create function private.issue_passenger_ticket()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tickets (booking_passenger_id) values (new.id)
    on conflict (booking_passenger_id) do nothing;
  return new;
end;
$$;
revoke all on function private.issue_passenger_ticket() from public, anon, authenticated;

create trigger issue_passenger_ticket after insert on public.booking_passengers
for each row execute function private.issue_passenger_ticket();

insert into public.tickets (booking_passenger_id)
select id from public.booking_passengers
on conflict (booking_passenger_id) do nothing;

create function public.booking_tickets(requested_booking uuid default null)
returns jsonb language sql stable set search_path = '' as $$
  with selected as (
    select booking.*
    from public.bookings booking
    where booking.owner_id = (select auth.uid())
      and (booking.id = requested_booking or requested_booking is null)
    order by booking.created_at desc, booking.id
    limit 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'token', ticket.verification_token, 'passenger_name', passenger.display_name,
    'reference', booking.reference, 'train_number', train.train_number, 'train_name', train.name,
    'from_name', source.name, 'to_name', target.name, 'service_date', run.service_date,
    'departure_at', origin.departure_at, 'arrival_at', destination.arrival_at, 'platform', origin.platform,
    'coach', coach.code, 'seat', seat.label, 'status', booking.status
  ) order by coach.code, seat.seat_row, seat.seat_column), '[]'::jsonb)
  from selected booking
  join public.booking_passengers passenger on passenger.booking_id = booking.id
  join public.tickets ticket on ticket.booking_passenger_id = passenger.id
  join public.seats seat on seat.id = passenger.seat_id
  join public.coaches coach on coach.id = seat.coach_id
  join public.train_runs run on run.id = booking.run_id
  join public.trains train on train.id = run.train_id
  join public.run_stops origin on origin.run_id = run.id and origin.stop_sequence = booking.from_sequence
  join public.run_stops destination on destination.run_id = run.id and destination.stop_sequence = booking.to_sequence
  join public.stations source on source.id = origin.station_id
  join public.stations target on target.id = destination.station_id;
$$;
revoke all on function public.booking_tickets(uuid) from public, anon, authenticated;
grant execute on function public.booking_tickets(uuid) to authenticated;

-- The public verifier returns one boolean. Its privileged helper is outside the API schema.
create function private.ticket_is_valid(p_token uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tickets ticket
    join public.booking_passengers passenger on passenger.id = ticket.booking_passenger_id
    join public.bookings booking on booking.id = passenger.booking_id
    join public.train_runs run on run.id = booking.run_id
    where ticket.verification_token = p_token and booking.status = 'confirmed'
      and run.service_date >= (now() at time zone 'Asia/Kolkata')::date
  );
$$;

create function public.verify_ticket(token text)
returns boolean language sql stable set search_path = '' as $$
  select case when token ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then private.ticket_is_valid(token::uuid) else false end;
$$;
revoke all on function private.ticket_is_valid(uuid), public.verify_ticket(text) from public, anon, authenticated;
grant execute on function private.ticket_is_valid(uuid), public.verify_ticket(text) to anon, authenticated;

-- Only demo services use these platform assignments.
update public.run_stops stop set platform = case when train.train_number in ('HSR-201', 'HSR-203') then '1' else '2' end
from public.train_runs run join public.trains train on train.id = run.train_id
where stop.run_id = run.id and stop.departure_at is not null and stop.platform is null
  and run.simulated and train.simulated and train.train_number in ('HSR-201', 'HSR-202', 'HSR-203', 'HSR-204');

create or replace function public.booking_history()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', booking.id, 'reference', booking.reference, 'total_paise', booking.total_paise, 'status', booking.status,
    'service_date', run.service_date, 'train_number', train.train_number, 'train_name', train.name,
    'departure_at', origin.departure_at, 'arrival_at', destination.arrival_at, 'platform', origin.platform, 'from_name', source.name, 'to_name', target.name,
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
