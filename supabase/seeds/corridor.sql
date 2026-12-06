-- NHSRCL station list: https://nhsrcl.in/en/faqs
-- Codes are local application identifiers.
begin;

update public.stations set corridor_order = corridor_order + 100
where code in ('BKC','THN','VR','BOR','VAPI','BIL','SUR','BH','BRC','AN','ADI','SBI')
  and corridor_order between 1 and 12;

insert into public.stations (code, name, region, corridor_order) values
  ('BKC', 'Mumbai BKC', 'Maharashtra', 1),
  ('THN', 'Thane', 'Maharashtra', 2),
  ('VR', 'Virar', 'Maharashtra', 3),
  ('BOR', 'Boisar', 'Maharashtra', 4),
  ('VAPI', 'Vapi', 'Gujarat', 5),
  ('BIL', 'Bilimora', 'Gujarat', 6),
  ('SUR', 'Surat', 'Gujarat', 7),
  ('BH', 'Bharuch', 'Gujarat', 8),
  ('BRC', 'Vadodara', 'Gujarat', 9),
  ('AN', 'Anand/Nadiad', 'Gujarat', 10),
  ('ADI', 'Ahmedabad', 'Gujarat', 11),
  ('SBI', 'Sabarmati', 'Gujarat', 12)
on conflict (code) do update set name = excluded.name, region = excluded.region, corridor_order = excluded.corridor_order;

commit;
