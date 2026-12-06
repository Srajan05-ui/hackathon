begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('0f000000-0000-4000-8000-000000000001', 'phase3-owner@example.test', '{"display_name":"Passenger One"}'),
  ('0f000000-0000-4000-8000-000000000002', 'phase3-other@example.test', '{"display_name":"Passenger Two"}');

insert into public.bookings (owner_id, run_id, from_sequence, to_sequence, reference, idempotency_key, total_paise, status)
select '0f000000-0000-4000-8000-000000000001', id, 1, 3, 'PHASE3-SQL-TEST',
  '0f000000-0000-4000-8000-000000000003', 245000, 'confirmed'
from public.train_runs where service_date = date '2026-12-06'
  and train_id = (select id from public.trains where train_number = 'HSR-101');

insert into public.booking_passengers (booking_id, seat_id, display_name, fare_paise)
select booking.id, seat.id, 'Synthetic passenger', 245000
from public.bookings booking cross join public.seats seat
where booking.reference = 'PHASE3-SQL-TEST'
order by seat.id limit 1;

insert into public.tickets (booking_passenger_id)
select passenger.id from public.booking_passengers passenger
join public.bookings booking on booking.id = passenger.booking_id
where booking.reference = 'PHASE3-SQL-TEST';

insert into public.notifications (recipient_id, event_key, message)
values ('0f000000-0000-4000-8000-000000000001', 'phase3-test', 'Synthetic event');

set local role anon;
do $$
begin
  if (select count(*) from public.stations) < 6 then
    raise exception 'Anonymous client cannot see corridor seed';
  end if;
  if has_table_privilege('public.profiles', 'select')
    or has_table_privilege('public.bookings', 'select') then
    raise exception 'Anonymous private data grant';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000001', true);
do $$
begin
  if (select count(*) from public.profiles where display_name = 'Passenger One') <> 1
    or (select count(*) from public.bookings where reference = 'PHASE3-SQL-TEST') <> 1
    or (select count(*) from public.booking_passengers where display_name = 'Synthetic passenger') <> 1
    or not exists (select 1 from public.tickets)
    or (select count(*) from public.notifications where event_key = 'phase3-test') <> 1 then
    raise exception 'Owner cannot see their records';
  end if;
  update public.profiles set locale = 'hi' where id = auth.uid();
  if not found then raise exception 'Owner cannot update their own profile'; end if;
  update public.profiles set locale = 'hi' where id = '0f000000-0000-4000-8000-000000000002';
  if found then raise exception 'Cross-account profile update succeeded'; end if;
  if has_column_privilege('public.profiles', 'id', 'update') or has_table_privilege('public.bookings', 'insert')
    or has_table_privilege('public.seat_occupancy', 'select') then
    raise exception 'Passenger has a protected grant';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select 1 from public.profiles where display_name = 'Passenger One')
    or exists (select 1 from public.bookings where reference = 'PHASE3-SQL-TEST')
    or exists (select 1 from public.booking_passengers where display_name = 'Synthetic passenger')
    or exists (select 1 from public.tickets)
    or exists (select 1 from public.notifications where event_key = 'phase3-test') then
    raise exception 'Cross-account data exposed';
  end if;
end;
$$;

rollback;
