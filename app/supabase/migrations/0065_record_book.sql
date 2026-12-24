-- The skills in the Learn to Skate USA Skater record book (the owner, 2026-12-23). Eight adult skills were missing from the
-- lists, so a coach couldn't set them as homework:
--   adult-1.sit-stand, adult-1.rocking-horse, adult-1.dip, adult-2.two-foot-turns,
--   adult-3.moving-two-foot-turns, adult-4.bkwd-half-swizzle-pumps, adult-5.fwd-swing-rolls, adult-6.power-pull.
-- No skill was taken out and no id changed (the mohawk moved to Basic 6 and kept its id), so no skater's record is touched.
-- Run it again any time: it only replaces the list.
-- tests/second-look-sql.test.js checks this list against public/data/skills.

create or replace function public.is_skill(p_skill text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_skill = any (array[
    'adult-1.sit-stand', 'adult-1.march', 'adult-1.two-foot-glide', 'adult-1.fwd-swizzles',
    'adult-1.rocking-horse', 'adult-1.dip', 'adult-1.snowplow-stop', 'adult-2.fwd-skating-width',
    'adult-2.fwd-one-foot-glides', 'adult-2.fwd-slalom', 'adult-2.bkwd-skating', 'adult-2.bkwd-swizzles',
    'adult-2.two-foot-turns', 'adult-3.fwd-stroking', 'adult-3.half-swizzle-pumps', 'adult-3.moving-two-foot-turns',
    'adult-3.bkwd-to-two-foot-glide', 'adult-3.fwd-chasses', 'adult-3.bkwd-snowplow-stop', 'adult-4.fo-edge',
    'adult-4.fi-edge', 'adult-4.fwd-crossovers', 'adult-4.bkwd-one-foot-glides', 'adult-4.bkwd-half-swizzle-pumps',
    'adult-4.hockey-stop', 'adult-5.bo-edge', 'adult-5.bi-edge', 'adult-5.bkwd-crossovers',
    'adult-5.fo-three-turn', 'adult-5.fwd-swing-rolls', 'adult-5.two-foot-spin', 'adult-6.fwd-stroking-xover-ends',
    'adult-6.bkwd-stroking-xover-ends', 'adult-6.fi-three-turn', 'adult-6.power-pull', 'adult-6.t-stop',
    'adult-6.lunge', 'adult-6.two-foot-to-one-foot-spin', 'basic-1.sit-stand', 'basic-1.march',
    'basic-1.two-foot-glide', 'basic-1.dip', 'basic-1.fwd-swizzles', 'basic-1.bkwd-wiggles',
    'basic-1.snowplow-stop', 'basic-1.two-foot-hop', 'basic-2.scooter-pushes', 'basic-2.fwd-one-foot-glides',
    'basic-2.bkwd-two-foot-glide', 'basic-2.rocking-horse', 'basic-2.bkwd-swizzles', 'basic-2.two-foot-turns',
    'basic-2.moving-snowplow-stop', 'basic-2.curves', 'basic-3.fwd-stroking', 'basic-3.half-swizzle-pumps',
    'basic-3.moving-two-foot-turns', 'basic-3.bkwd-one-foot-glides', 'basic-3.bkwd-snowplow-stop', 'basic-3.fwd-slalom',
    'basic-3.fwd-pivots', 'basic-4.fo-edge', 'basic-4.fi-edge', 'basic-4.fwd-crossovers',
    'basic-4.bkwd-half-swizzle-pumps', 'basic-4.bkwd-one-foot-glides', 'basic-4.two-foot-spin', 'basic-4.fwd-lunges',
    'basic-5.bo-edge', 'basic-5.bi-edge', 'basic-5.bkwd-crossovers', 'basic-5.fo-three-turn',
    'basic-5.adv-two-foot-spin', 'basic-5.hockey-stop', 'basic-5.side-toe-hop', 'pre-free-skate.fi-open-mohawk',
    'basic-6.fi-three-turn', 'basic-6.bkwd-to-fwd-two-foot-turn', 'basic-6.bkwd-stroking', 'basic-6.one-foot-spin',
    'basic-6.t-stops', 'basic-6.bunny-hop', 'basic-6.fwd-spiral', 'basic-6.shoot-the-duck',
    'pre-free-skate.bkwd-xovers-bo-glide', 'pre-free-skate.bo-to-fo-transition', 'pre-free-skate.xover-mohawk-sequence', 'pre-free-skate.one-foot-upright-spin',
    'pre-free-skate.mazurka', 'pre-free-skate.waltz-jump', 'pre-free-skate.bkwd-inside-pivots', 'free-skate-1.fwd-power-stroking',
    'free-skate-1.consecutive-edges', 'free-skate-1.bo-three-turns', 'free-skate-1.upright-spin-back-xovers', 'free-skate-1.half-flip',
    'free-skate-1.toe-loop', 'free-skate-1.bonus-jump-options', 'free-skate-2.alt-spirals', 'free-skate-2.bkwd-consecutive-edges',
    'free-skate-2.bi-three-turns', 'free-skate-2.beginning-backspin', 'free-skate-2.half-lutz', 'free-skate-2.salchow',
    'free-skate-2.spiral-variation', 'free-skate-3.alt-bkwd-xovers-bo', 'free-skate-3.mohawk-crossover-sequence', 'free-skate-3.waltz-three-turns',
    'free-skate-3.advanced-backspin', 'free-skate-3.loop-jump', 'free-skate-3.waltz-toe-or-sal-toe', 'free-skate-3.toe-step-sequence',
    'free-skate-4.fwd-power-three-turns', 'free-skate-4.waltz-eight', 'free-skate-4.fwd-to-bkwd-upright-spin', 'free-skate-4.sit-spin',
    'free-skate-4.half-loop', 'free-skate-4.flip', 'free-skate-4.split-stag-leaf', 'free-skate-5.bkwd-power-three-turns',
    'free-skate-5.five-step-mohawk', 'free-skate-5.camel-spin', 'free-skate-5.waltz-loop-combo', 'free-skate-5.lutz',
    'free-skate-5.loop-loop', 'free-skate-6.fwd-power-pulls', 'free-skate-6.creative-step-sequence', 'free-skate-6.camel-sit-combo',
    'free-skate-6.layback-attitude-cross-foot', 'free-skate-6.waltz-half-loop-sal-sequence', 'free-skate-6.beginning-axel', 'free-skate-6.bkwd-outside-pivot']), false);
$$;
-- Still only for our own functions, as in 0022.
revoke execute on function public.is_skill(text) from public, anon, authenticated;
