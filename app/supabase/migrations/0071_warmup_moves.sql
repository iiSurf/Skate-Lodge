-- Nine more moves for warm-ups: the ones in Learn to Skate USA's National Dynamic Warm-Up that Skate Lodge didn't have (the
-- owner, 2026-12-23). That routine lives in the page; this lets a skater use its moves in routines of their own. Run after 0070.
--
-- What could a stranger do with this? Nothing new. A move is still only a word from this list, in the skater's own record.

create or replace function public.warmup_move_ok(m jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select m is not null and jsonb_typeof(m) = 'string' and (m #>> '{}') in ('march', 'walk', 'jog', 'jacks', 'high-knees', 'butt-kicks', 'arm-circles', 'leg-swing-front',
    'leg-swing-side', 'hip-circles', 'ankle-circles', 'squats', 'lunges', 'skater-hops', 'two-foot-hops',
    'heel-raises', 'twists', 'balance', 'neck-rolls', 'toe-heel', 'knee-hugs', 'quad-pulls', 'glute-pulls',
    'walking-lunges', 'leg-kicks', 'grapevine', 'skips', 'calf', 'quad', 'hamstring', 'hip-flexor', 'figure-four',
    'butterfly', 'child-pose', 'cat-cow', 'shoulder', 'neck', 'breathe');
$$;
