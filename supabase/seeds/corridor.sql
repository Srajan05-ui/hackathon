-- Phase 3 subset. Application codes are local identifiers.
insert into public.stations (code, name, region, corridor_order) values
  ('BKC', 'Mumbai BKC', 'Maharashtra', 1),
  ('THN', 'Thane', 'Maharashtra', 2),
  ('SUR', 'Surat', 'Gujarat', 3),
  ('BRC', 'Vadodara', 'Gujarat', 4),
  ('ADI', 'Ahmedabad', 'Gujarat', 5),
  ('SBI', 'Sabarmati', 'Gujarat', 6)
on conflict (code) do nothing;
