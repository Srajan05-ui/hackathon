begin;

insert into auth.users (id, email) values
  ('0f000000-0000-4000-8000-000000000004', 'phase4-search@example.test');

do $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  test_run uuid;
  test_seat uuid;
  test_booking uuid;
  test_passenger uuid;
begin
  select run.id, seat.id into strict test_run, test_seat
  from public.train_runs run
  join public.trains train on train.id = run.train_id
  join public.coaches coach on coach.train_id = train.id
  join public.seats seat on seat.coach_id = coach.id
  where run.service_date = today and train.train_number = 'HSR-201' and coach.code = 'C1' and seat.label = '1A';

  insert into public.bookings (owner_id, run_id, from_sequence, to_sequence, reference, idempotency_key, total_paise, status)
  values ('0f000000-0000-4000-8000-000000000004', test_run, 1, 2, 'PHASE4-SEARCH-TEST', gen_random_uuid(), 57000, 'confirmed')
  returning id into test_booking;
  insert into public.booking_passengers (booking_id, seat_id, display_name, fare_paise)
  values (test_booking, test_seat, 'Synthetic passenger', 57000)
  returning id into test_passenger;
  insert into public.seat_occupancy (run_id, seat_id, leg_sequence, booking_passenger_id)
  values (test_run, test_seat, 1, test_passenger);
end;
$$;

set local role anon;
do $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if (select count(*) from public.stations) <> 12
    or (select available_seats from public.search_runs('BKC','ADI',today,'standard',1) where train_number = 'HSR-201') is distinct from 39
    or (select available_seats from public.search_runs('THN','ADI',today,'standard',1) where train_number = 'HSR-201') is distinct from 40
    or (select available_seats from public.search_runs('BKC','ADI',today,'business',1) where train_number = 'HSR-201') is distinct from 20
    or (select duration_minutes from public.search_runs('BKC','ADI',today,'standard',1) where train_number = 'HSR-201') is distinct from 138
    or (select fare_paise from public.search_runs('BKC','ADI',today,'business',1) where train_number = 'HSR-201') is distinct from 300000
    or (select cardinality(intermediate_stations) from public.search_runs('BKC','ADI',today,'standard',1) where train_number = 'HSR-201') is distinct from 9
    or (select intermediate_stations[1] from public.search_runs('ADI','BKC',today,'standard',1) where train_number = 'HSR-202') is distinct from 'Anand/Nadiad'
    or has_table_privilege('public.seat_occupancy', 'select')
  then
    raise exception 'Search results or permissions incorrect';
  end if;

  begin
    perform public.search_runs('BKC','BKC',today,'standard',1);
    raise exception 'Same station search accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.search_runs('BKC','ADI',today - 1,'standard',1);
    raise exception 'Past date search accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.search_runs('BKC','ADI',today,'first',7);
    raise exception 'Invalid class and party accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

rollback;
