-- Two more shops the app lists itself (the owner, 2026-12-24): Sprinker's skate sharpening, and ICELINK in Lynnwood.
--
-- The list a skater sees is in the app (public/js/shops/list.js). This table only keeps which shops are on it and at which
-- rink, so "Is this wrong?" can be answered by skaters of that rink (0031). No phone number, email or address is kept here.
-- No function, permission or other table changes. Safe to run twice.

insert into public.listed_shops (id, rink_id) values
  ('l-sprinker-sharpening', 'sprinker'),
  ('l-icelink', 'lynnwood')
on conflict (id) do nothing;
