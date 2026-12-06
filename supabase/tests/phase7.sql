begin;

insert into auth.users (id, email) values
  ('0f000000-0000-4000-8000-000000000007', 'phase7-owner@example.test'),
  ('0f000000-0000-4000-8000-000000000008', 'phase7-other@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000007', true);
do $$
declare
  travel_date date := (now() at time zone 'Asia/Kolkata')::date;
  scheduled_run uuid;
  seat_id text;
  booking_id uuid;
  boarding_time timestamptz;
  booking_details jsonb;
begin
  select run_id into strict scheduled_run from public.search_runs('BKC','ADI',travel_date,'standard',1)
    where train_number = 'HSR-201';
  select entry->>'id' into strict seat_id from jsonb_array_elements(public.get_seat_map(scheduled_run,'BKC','ADI','standard')->'seats') entry
    where entry->>'coach' = 'C1' and entry->>'label' = '1A';
  booking_id := (public.create_booking(scheduled_run, 'BKC','ADI','standard',
    jsonb_build_array(jsonb_build_object('seat_id',seat_id,'name','Synthetic Phase 7 Passenger')), gen_random_uuid())->>'id')::uuid;
  perform set_config('mahsr.phase7_test_booking', booking_id::text, true);
  boarding_time := public.confirm_boarding(booking_id);
  if boarding_time is null or public.confirm_boarding(booking_id) is distinct from boarding_time then
    raise exception 'Boarding confirmation was not idempotent';
  end if;
  booking_details := public.booking_history()->0;
  if booking_details->>'from_code' is distinct from 'BKC'
     or booking_details->>'platform' is distinct from '1' or booking_details->>'gate' is distinct from 'A'
     or (booking_details->>'boarded_at')::timestamptz is distinct from boarding_time then
    raise exception 'Boarding assignment is missing from history';
  end if;
  begin
    perform public.cancel_booking(booking_id);
    raise exception 'A boarded reservation was cancellable';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000008', true);
do $$
begin
  begin
    perform public.confirm_boarding(current_setting('mahsr.phase7_test_booking')::uuid);
    raise exception 'Another passenger was able to confirm boarding';
  exception when no_data_found then null;
  end;
  if public.booking_history() <> '[]'::jsonb then
    raise exception 'Booking history exposed a different passenger reservation';
  end if;
end;
$$;

set local role anon;
do $$
begin
  if has_function_privilege('public.confirm_boarding(uuid)', 'execute') then
    raise exception 'Anonymous boarding access was granted';
  end if;
end;
$$;
rollback;
