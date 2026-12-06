-- Synthetic travel times, capacities, and service numbers for local demonstrations.
begin;

create temporary table sample_services (
  number text, name text, direction integer, start_time time, stop_minutes integer
) on commit drop;

insert into sample_services values
  ('HSR-201', 'Corridor Express', 1, time '08:00', 14),
  ('HSR-203', 'Western Express', 1, time '16:00', 16),
  ('HSR-202', 'Corridor Express', -1, time '08:30', 14),
  ('HSR-204', 'Western Express', -1, time '16:30', 16);

insert into public.trains (train_number, name)
select number, name from sample_services
on conflict (train_number) do nothing;

insert into public.train_runs (train_id, service_date)
select train.id, (now() at time zone 'Asia/Kolkata')::date + offset_days
from public.trains train join sample_services service on service.number = train.train_number
cross join generate_series(0, 90) offset_days
on conflict (train_id, service_date) do nothing;

with schedule as (
  select run.id, station.id as station_id,
    case when service.direction = 1 then station.corridor_order else 13 - station.corridor_order end as sequence,
    (run.service_date + service.start_time) at time zone 'Asia/Kolkata' as start_at,
    service.stop_minutes, service.direction
  from public.train_runs run
  join public.trains train on train.id = run.train_id
  join sample_services service on service.number = train.train_number
  cross join public.stations station
  where station.code in ('BKC','THN','VR','BOR','VAPI','BIL','SUR','BH','BRC','AN','ADI','SBI')
)
insert into public.run_stops (run_id, stop_sequence, station_id, arrival_at, departure_at, platform, gate)
select id, sequence, station_id,
  case when sequence > 1 then start_at + ((sequence - 1) * stop_minutes - 2) * interval '1 minute' end,
  case when sequence < 12 then start_at + ((sequence - 1) * stop_minutes) * interval '1 minute' end,
  case when sequence < 12 then case when direction = 1 then '1' else '2' end end,
  case when sequence < 12 then case when direction = 1 then 'A' else 'B' end end
from schedule
on conflict (run_id, stop_sequence) do nothing;

insert into public.coaches (train_id, code, travel_class)
select train.id, coach.code, coach.class
from public.trains train join sample_services service on service.number = train.train_number
cross join (values ('C1','standard'),('C2','standard'),('C3','business')) coach(code,class)
on conflict (train_id, code) do nothing;

insert into public.seats (coach_id, label, seat_row, seat_column, seat_type)
select coach.id, seat_row || chr(64 + seat_column), seat_row, seat_column,
  case when seat_row = 1 and seat_column = 2 then 'accessible'
    when seat_column in (1, 4) then 'window' else 'aisle' end
from public.coaches coach join public.trains train on train.id = coach.train_id
join sample_services service on service.number = train.train_number
cross join generate_series(1, 5) seat_row cross join generate_series(1, 4) seat_column
on conflict (coach_id, label) do nothing;

commit;
