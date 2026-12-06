begin;
insert into auth.users (id, email) values
  ('0f000000-0000-4000-8000-000000000011', 'phase8-owner@example.test'),
  ('0f000000-0000-4000-8000-000000000012', 'phase8-other@example.test');

do $$
declare
  chosen_run uuid;
begin
  select run.id into strict chosen_run from public.train_runs run
  join public.trains train on train.id = run.train_id
  where train.train_number = 'HSR-201' and run.service_date = (now() at time zone 'Asia/Kolkata')::date;
  perform set_config('mahsr.phase8_test_run', chosen_run::text, true);
  insert into public.bookings (owner_id, run_id, from_sequence, to_sequence, reference, idempotency_key, total_paise, status, created_at)
    values ('0f000000-0000-4000-8000-000000000011', chosen_run, 1, 7, 'PHASE8-SQL-TEST',
      gen_random_uuid(), 0, 'confirmed', now() - interval '1 hour');
end;
$$;

set local role service_role;
do $$
declare
  chosen_run uuid := current_setting('mahsr.phase8_test_run')::uuid;
  events jsonb;
begin
  if not exists (select 1 from public.simulation_targets() run_id where run_id = chosen_run) then
    raise exception 'Run excluded from simulator';
  end if;
  select jsonb_agg(jsonb_build_object('kind', kind, 'sequence', stop, 'effective_at', now() - interval '1 minute',
    'message', kind || ' ' || stop)) into events
    from (values ('departure',1), ('boarding',1), ('platform',1), ('gate',1),
      ('delay',1), ('next_station',2), ('approaching',7), ('arrival',7), ('arrival',2),
      ('departure',5), ('next_station',8), ('approaching',8)) sample(kind, stop);
  perform public.publish_simulation_events(chosen_run, events);
  perform public.publish_simulation_events(chosen_run, events);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000011', true);
do $$
begin
  if has_function_privilege('public.publish_simulation_events(uuid,jsonb)', 'execute')
     or (select count(*) from public.notifications) <> 8
     or (select count(*) from public.notifications where message = 'arrival 7') <> 1
     or exists (select 1 from public.notifications where message in ('arrival 2', 'departure 5', 'next_station 8', 'approaching 8')) then
    raise exception 'Notification scope, deduplication or privileges incorrect';
  end if;
  update public.notifications set read_at = now() where message = 'arrival 7';
  if not found then raise exception 'Owner cannot mark an alert read'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '0f000000-0000-4000-8000-000000000012', true);
do $$
begin
  if exists (select 1 from public.notifications) then raise exception 'Another passenger can view alerts'; end if;
end;
$$;
rollback;
