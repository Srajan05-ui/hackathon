insert into public.trains (train_number, name) values ('HSR-101', 'Corridor Express')
on conflict (train_number) do nothing;

insert into public.train_runs (train_id, service_date)
select id, date '2026-12-06' from public.trains where train_number = 'HSR-101'
on conflict (train_id, service_date) do nothing;

insert into public.run_stops (run_id, stop_sequence, station_id, arrival_at, departure_at, platform, gate)
select run.id, stop.sequence, station.id, stop.arrival_at, stop.departure_at, stop.platform, stop.gate
from public.train_runs run
join public.trains train on train.id = run.train_id
cross join (values
  ('BKC', 1, null::timestamptz, '2026-12-06 08:00:00+05:30'::timestamptz, '2', 'B'),
  ('SUR', 2, '2026-12-06 09:01:00+05:30'::timestamptz, '2026-12-06 09:04:00+05:30'::timestamptz, '1', 'A'),
  ('ADI', 3, '2026-12-06 10:07:00+05:30'::timestamptz, null::timestamptz, '1', 'A')
) as stop(code, sequence, arrival_at, departure_at, platform, gate)
join public.stations station on station.code = stop.code
where train.train_number = 'HSR-101' and run.service_date = date '2026-12-06'
on conflict (run_id, stop_sequence) do nothing;

insert into public.coaches (train_id, code, travel_class)
select train.id, coach.code, coach.travel_class
from public.trains train cross join (values ('C1', 'standard'), ('C2', 'business')) coach(code, travel_class)
where train.train_number = 'HSR-101'
on conflict (train_id, code) do nothing;

insert into public.seats (coach_id, label, seat_row, seat_column, seat_type)
select coach.id, row_number || chr(64 + col_number), row_number, col_number,
  case when row_number = 1 and col_number = 2 then 'accessible'
       when col_number in (1, 4) then 'window' else 'aisle' end
from public.coaches coach join public.trains train on train.id = coach.train_id
cross join generate_series(1, 5) row_number cross join generate_series(1, 4) col_number
where train.train_number = 'HSR-101'
on conflict (coach_id, label) do nothing;
