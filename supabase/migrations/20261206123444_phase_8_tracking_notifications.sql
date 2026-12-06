create function public.tracking_schedule(run_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('number', train.train_number, 'name', train.name, 'stops', jsonb_agg(
    jsonb_build_object('code', station.code, 'sequence', stop.stop_sequence,
      'arrival', stop.arrival_at, 'departure', stop.departure_at, 'platform', stop.platform, 'gate', stop.gate)
    order by stop.stop_sequence))
  from public.train_runs run
  join public.trains train on train.id = run.train_id
  join public.run_stops stop on stop.run_id = run.id
  join public.stations station on station.id = stop.station_id
  where run.id = tracking_schedule.run_id and run.simulated and train.simulated
  group by train.id
  having count(*) >= 2;
$$;

create function public.simulation_targets()
returns setof uuid language sql stable set search_path = '' as $$
  select distinct booking.run_id
  from public.bookings booking join public.train_runs run on run.id = booking.run_id
  where booking.status = 'confirmed' and run.simulated
    and run.service_date between (now() at time zone 'Asia/Kolkata')::date - 1
      and (now() at time zone 'Asia/Kolkata')::date + 1;
$$;

create function public.publish_simulation_events(run_id uuid, events jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.railway_events (run_id, event_key, event_type, effective_at, payload)
  select publish_simulation_events.run_id, event.kind || ':' || event.sequence, event.kind, event.effective_at,
    jsonb_build_object('sequence', event.sequence, 'message', event.message)
  from jsonb_to_recordset(events) as event(kind text, sequence int, effective_at timestamptz, message text)
  where event.effective_at <= now()
    and event.kind in ('departure','boarding','platform','gate','delay','next_station','approaching','arrival')
    and exists (select 1 from public.run_stops stop where stop.run_id = publish_simulation_events.run_id
      and stop.stop_sequence = event.sequence)
  on conflict on constraint railway_events_run_id_event_key_key do nothing;

  insert into public.notifications (recipient_id, booking_id, railway_event_id, event_key, message, created_at)
  select booking.owner_id, booking.id, event.id, booking.id::text || ':' || event.event_key,
    event.payload->>'message', event.effective_at
  from public.bookings booking
  join public.railway_events event on event.run_id = booking.run_id
  where booking.run_id = publish_simulation_events.run_id and booking.status = 'confirmed'
    and booking.created_at <= event.effective_at and event.effective_at <= now()
    and (case
      when event.event_type = 'delay' then true
      when event.event_type in ('departure','boarding','platform','gate') then
        booking.from_sequence = (event.payload->>'sequence')::int
      when event.event_type = 'next_station' then
        (event.payload->>'sequence')::int > booking.from_sequence
        and (event.payload->>'sequence')::int <= booking.to_sequence
      when event.event_type in ('approaching','arrival') then
        booking.to_sequence = (event.payload->>'sequence')::int
      else false
    end)
  on conflict (recipient_id, event_key) do nothing;
end;
$$;

revoke all on function public.tracking_schedule(uuid) from public, anon, authenticated;
grant execute on function public.tracking_schedule(uuid) to anon, authenticated, service_role;
revoke all on function public.simulation_targets(), public.publish_simulation_events(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.simulation_targets(), public.publish_simulation_events(uuid, jsonb) to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
    and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'notifications')
  then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

create or replace function public.booking_history()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', booking.id, 'run_id', run.id, 'reference', booking.reference, 'total_paise', booking.total_paise, 'status', booking.status,
    'service_date', run.service_date, 'train_number', train.train_number, 'train_name', train.name,
    'departure_at', origin.departure_at, 'arrival_at', destination.arrival_at, 'platform', origin.platform, 'gate', origin.gate, 'from_code', source.code, 'to_code', target.code, 'boarded_at', booking.boarded_at, 'from_name', source.name, 'to_name', target.name,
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
