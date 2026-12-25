-- Every level in the record book (the owner, 2026-12-24): Snowplow Sam, hockey and power, adaptive skating and its badges,
-- speed, the Axel, synchronized, ice dance, pairs, theatre on ice, and artistry in motion. 345 skills more, 477 in all.
--
-- 1. is_skill: a coach can give any of them as homework, or show one in a video (0022, 0066).
-- 2. is_jump_skill: which of them are jumps, so homework on one counts landings and the others count stars (0021).
-- 3. jump_of: the same jump in two programs is one jump, so its first landing pays experience once (0008). The three hops
--    are in more than one program too, and count once as well.
--
-- No skill was taken out and no id changed, so no skater's record is touched. No table changes. Safe to run twice.
-- tests/second-look-sql.test.js, tests/hunt-sql.test.js and tests/game.test.js check these lists against the app's.

create or replace function public.is_skill(p_skill text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_skill = any (array[
    'adult-1.sit-stand', 'adult-1.march', 'adult-1.two-foot-glide', 'adult-1.fwd-swizzles', 'adult-1.rocking-horse', 'adult-1.dip',
    'adult-1.snowplow-stop', 'adult-2.fwd-skating-width', 'adult-2.fwd-one-foot-glides', 'adult-2.fwd-slalom', 'adult-2.bkwd-skating',
    'adult-2.bkwd-swizzles', 'adult-2.two-foot-turns', 'adult-3.fwd-stroking', 'adult-3.half-swizzle-pumps', 'adult-3.moving-two-foot-turns',
    'adult-3.bkwd-to-two-foot-glide', 'adult-3.fwd-chasses', 'adult-3.bkwd-snowplow-stop', 'adult-4.fo-edge', 'adult-4.fi-edge',
    'adult-4.fwd-crossovers', 'adult-4.bkwd-one-foot-glides', 'adult-4.bkwd-half-swizzle-pumps', 'adult-4.hockey-stop', 'adult-5.bo-edge',
    'adult-5.bi-edge', 'adult-5.bkwd-crossovers', 'adult-5.fo-three-turn', 'adult-5.fwd-swing-rolls', 'adult-5.two-foot-spin',
    'adult-6.fwd-stroking-xover-ends', 'adult-6.bkwd-stroking-xover-ends', 'adult-6.fi-three-turn', 'adult-6.power-pull', 'adult-6.t-stop',
    'adult-6.lunge', 'adult-6.two-foot-to-one-foot-spin', 'basic-1.sit-stand', 'basic-1.march', 'basic-1.two-foot-glide', 'basic-1.dip',
    'basic-1.fwd-swizzles', 'basic-1.bkwd-wiggles', 'basic-1.snowplow-stop', 'basic-1.two-foot-hop', 'basic-2.scooter-pushes',
    'basic-2.fwd-one-foot-glides', 'basic-2.bkwd-two-foot-glide', 'basic-2.rocking-horse', 'basic-2.bkwd-swizzles', 'basic-2.two-foot-turns',
    'basic-2.moving-snowplow-stop', 'basic-2.curves', 'basic-3.fwd-stroking', 'basic-3.half-swizzle-pumps', 'basic-3.moving-two-foot-turns',
    'basic-3.bkwd-one-foot-glides', 'basic-3.bkwd-snowplow-stop', 'basic-3.fwd-slalom', 'basic-3.fwd-pivots', 'basic-4.fo-edge', 'basic-4.fi-edge',
    'basic-4.fwd-crossovers', 'basic-4.bkwd-half-swizzle-pumps', 'basic-4.bkwd-one-foot-glides', 'basic-4.two-foot-spin', 'basic-4.fwd-lunges',
    'basic-5.bo-edge', 'basic-5.bi-edge', 'basic-5.bkwd-crossovers', 'basic-5.fo-three-turn', 'basic-5.adv-two-foot-spin', 'basic-5.hockey-stop',
    'basic-5.side-toe-hop', 'pre-free-skate.fi-open-mohawk', 'basic-6.fi-three-turn', 'basic-6.bkwd-to-fwd-two-foot-turn', 'basic-6.bkwd-stroking',
    'basic-6.one-foot-spin', 'basic-6.t-stops', 'basic-6.bunny-hop', 'basic-6.fwd-spiral', 'basic-6.shoot-the-duck',
    'pre-free-skate.bkwd-xovers-bo-glide', 'pre-free-skate.bo-to-fo-transition', 'pre-free-skate.xover-mohawk-sequence',
    'pre-free-skate.one-foot-upright-spin', 'pre-free-skate.mazurka', 'pre-free-skate.waltz-jump', 'pre-free-skate.bkwd-inside-pivots',
    'free-skate-1.fwd-power-stroking', 'free-skate-1.consecutive-edges', 'free-skate-1.bo-three-turns', 'free-skate-1.upright-spin-back-xovers',
    'free-skate-1.half-flip', 'free-skate-1.toe-loop', 'free-skate-1.bonus-jump-options', 'free-skate-2.alt-spirals',
    'free-skate-2.bkwd-consecutive-edges', 'free-skate-2.bi-three-turns', 'free-skate-2.beginning-backspin', 'free-skate-2.half-lutz',
    'free-skate-2.salchow', 'free-skate-2.spiral-variation', 'free-skate-3.alt-bkwd-xovers-bo', 'free-skate-3.mohawk-crossover-sequence',
    'free-skate-3.waltz-three-turns', 'free-skate-3.advanced-backspin', 'free-skate-3.loop-jump', 'free-skate-3.waltz-toe-or-sal-toe',
    'free-skate-3.toe-step-sequence', 'free-skate-4.fwd-power-three-turns', 'free-skate-4.waltz-eight', 'free-skate-4.fwd-to-bkwd-upright-spin',
    'free-skate-4.sit-spin', 'free-skate-4.half-loop', 'free-skate-4.flip', 'free-skate-4.split-stag-leaf', 'free-skate-5.bkwd-power-three-turns',
    'free-skate-5.five-step-mohawk', 'free-skate-5.camel-spin', 'free-skate-5.waltz-loop-combo', 'free-skate-5.lutz', 'free-skate-5.loop-loop',
    'free-skate-6.fwd-power-pulls', 'free-skate-6.creative-step-sequence', 'free-skate-6.camel-sit-combo', 'free-skate-6.layback-attitude-cross-foot',
    'free-skate-6.waltz-half-loop-sal-sequence', 'free-skate-6.beginning-axel', 'free-skate-6.bkwd-outside-pivot', 'sam-1.off-ice-sit-stand',
    'sam-1.sit-stand', 'sam-1.march-in-place', 'sam-1.march', 'sam-1.march-glide', 'sam-1.dip-in-place', 'sam-2.march-long-glide', 'sam-2.moving-dip',
    'sam-2.bkwd-walk', 'sam-2.bkwd-wiggles', 'sam-2.fwd-swizzles', 'sam-2.snowplow-in-place', 'sam-2.two-foot-hop', 'sam-3.fwd-skating',
    'sam-3.one-foot-glide', 'sam-3.fwd-swizzles', 'sam-3.bkwd-two-foot-glide', 'sam-3.bkwd-swizzles', 'sam-3.moving-snowplow-stop', 'sam-3.curves',
    'sam-4.fwd-skating', 'sam-4.one-foot-glide', 'sam-4.bkwd-swizzles', 'sam-4.rocking-horse', 'sam-4.two-foot-turns', 'sam-4.two-foot-hop',
    'hockey-1.fall-recover', 'hockey-1.stance', 'hockey-1.march', 'hockey-1.glide-dips', 'hockey-1.double-c-cuts', 'hockey-1.t-push',
    'hockey-1.snowplow-standing', 'hockey-1.turns-standing', 'hockey-2.fwd-strides', 'hockey-2.push-glide', 'hockey-2.c-cuts',
    'hockey-2.bkwd-hustle-glide', 'hockey-2.bkwd-double-c-cuts', 'hockey-2.bkwd-c-cuts', 'hockey-2.two-foot-snowplow', 'hockey-2.scooter-circle',
    'hockey-3.lateral-march', 'hockey-3.c-cuts-circle', 'hockey-3.fo-half-circles', 'hockey-3.fi-half-circles', 'hockey-3.bkwd-c-cuts-circle',
    'hockey-3.bkwd-v-stop', 'hockey-3.one-foot-snowplow', 'hockey-3.stops-starts', 'hockey-4.v-starts', 'hockey-4.bkwd-one-foot-glide',
    'hockey-4.fwd-xover-glide', 'hockey-4.bkwd-xover-glide', 'hockey-4.fwd-xovers', 'hockey-4.bkwd-xovers', 'hockey-4.hockey-stops',
    'hockey-4.mohawk-pivots', 'power.bkwd-c-cuts', 'power.alt-fwd-xovers', 'power.alt-bkwd-xovers', 'power.tight-turns', 'power.lateral-pivots',
    'power.stops-starts', 'power.bkwd-v-stops', 'adaptive-1.stand', 'adaptive-1.fall-get-up', 'adaptive-1.dip', 'adaptive-1.march',
    'adaptive-1.balance', 'adaptive-2.stand', 'adaptive-2.fall-get-up', 'adaptive-2.march', 'adaptive-2.dip', 'adaptive-2.march-glide',
    'adaptive-3.march-glide', 'adaptive-3.fwd-swizzles', 'adaptive-3.bkwd-wiggles', 'adaptive-3.snowplow-start', 'adaptive-4.scooter-pushes',
    'adaptive-4.one-foot-glide', 'adaptive-4.wiggle-glide', 'adaptive-4.rocking-horse', 'adaptive-5.bkwd-swizzles', 'adaptive-5.two-foot-turn',
    'adaptive-5.curves', 'adaptive-5.moving-snowplow-stop', 'adaptive-6.bkwd-skate-glide', 'adaptive-6.fwd-stroking', 'adaptive-6.half-swizzle-pumps',
    'adaptive-6.moving-two-foot-turn', 'adaptive-7.fwd-slalom', 'adaptive-7.bkwd-one-foot-glide', 'adaptive-7.bkwd-half-swizzles',
    'adaptive-7.fwd-pivot', 'adaptive-7.bkwd-snowplow-stop', 'adaptive-8.fo-edge', 'adaptive-8.fi-edge', 'adaptive-8.fwd-xovers',
    'adaptive-8.bkwd-one-foot-glide', 'adaptive-8.two-foot-spin', 'adaptive-9.bo-edge', 'adaptive-9.bi-edge', 'adaptive-9.fo-three-turn',
    'adaptive-9.bkwd-xovers', 'adaptive-10.fo-three-turn', 'adaptive-10.alt-bkwd-pumps', 'adaptive-10.side-toe-hop', 'adaptive-10.two-foot-spin',
    'adaptive-10.hockey-stop', 'adaptive-11.fi-three-turn', 'adaptive-11.bkwd-to-fwd-turn', 'adaptive-11.power-stroking',
    'adaptive-11.two-to-one-foot-spin', 'adaptive-12.fi-three-turn', 'adaptive-12.hop-lunge-duck', 'adaptive-12.fwd-spiral',
    'adaptive-12.one-foot-spin', 'adaptive-12.t-stop', 'badge-1.stand', 'badge-1.fall-stand', 'badge-1.dip-still', 'badge-1.march-help',
    'badge-2.march', 'badge-2.swizzle-still', 'badge-2.bkwd-wiggles', 'badge-2.two-foot-glide', 'badge-3.bkwd-wiggles', 'badge-3.fwd-swizzles',
    'badge-3.skate-across', 'badge-3.gliding-dip', 'badge-4.bkwd-two-foot-glide', 'badge-4.two-foot-jump', 'badge-4.one-foot-snowplow',
    'badge-4.one-foot-glide', 'badge-5.fwd-stroking', 'badge-5.bkwd-swizzles', 'badge-5.curves', 'badge-5.two-foot-turn',
    'badge-6.moving-two-foot-turn', 'badge-6.half-swizzles', 'badge-6.bkwd-one-foot-glide', 'badge-6.fwd-pivot', 'badge-7.bkwd-stroking',
    'badge-7.bkwd-to-fwd-turn', 'badge-7.t-stop', 'badge-7.two-foot-turn-circle', 'badge-8.fwd-xovers', 'badge-8.fo-edge',
    'badge-8.bkwd-half-swizzles', 'badge-8.two-foot-spin', 'badge-9.fo-three-turn', 'badge-9.fi-edge', 'badge-9.lunge-or-duck', 'badge-9.bunny-hop',
    'badge-10.fi-three-turn', 'badge-10.bkwd-xovers', 'badge-10.hockey-stop', 'badge-10.fwd-spiral', 'badge-11.fo-edges', 'badge-11.fi-edges',
    'badge-11.fi-mohawk', 'badge-11.bo-edges', 'badge-11.bi-edges', 'badge-12.waltz-jump', 'badge-12.one-foot-spin', 'badge-12.xover-mohawk',
    'badge-12.three-moves', 'speed-1.sit-stand', 'speed-1.march', 'speed-1.two-foot-glide', 'speed-1.fwd-swizzles', 'speed-1.dip',
    'speed-1.snowplow-stop', 'speed-1.bkwd-march', 'speed-1.basic-position', 'speed-1.two-foot-hop', 'speed-2.scooter-pushes',
    'speed-2.one-foot-glide', 'speed-2.bkwd-two-foot-glide', 'speed-2.position-glide', 'speed-2.bkwd-swizzles', 'speed-2.side-extension',
    'speed-3.arm-swing', 'speed-3.start-position', 'speed-3.start', 'speed-3.fall-recover', 'speed-3.track', 'speed-3.slalom', 'speed-3.corner-glide',
    'speed-3.line-glide', 'speed-3.stride', 'speed-4.corner-extension', 'speed-4.corner-hold', 'speed-4.right-push', 'speed-4.left-push',
    'speed-4.crossover', 'speed-4.bkwd-position-glide', 'speed-5.sculling', 'speed-5.two-foot-180', 'speed-5.four-laps', 'speed-5.start-lap',
    'speed-5.three-lap-trial', 'speed-5.relay-push', 'speed-5.bkwd-one-foot-glide', 'speed-6.one-foot-slalom', 'speed-6.up-downs',
    'speed-6.corner-up-downs', 'speed-6.turn-right', 'speed-6.turn-left', 'speed-6.seven-laps', 'speed-6.relay-race', 'axel-off.takeoff-edge',
    'axel-off.takeoff-step', 'axel-off.air', 'axel-off.landing', 'axel-off.walk-through', 'axel-off.floor-axel', 'axel-on.takeoff-edge',
    'axel-on.takeoff-step', 'axel-on.air', 'axel-on.landing', 'axel-on.straddle-backspin', 'axel-on.standstill', 'axel-on.back-xovers',
    'synchro-1.block', 'synchro-1.circle', 'synchro-1.line', 'synchro-1.wheel', 'synchro-1.intersection', 'synchro-2.block', 'synchro-2.circle',
    'synchro-2.line', 'synchro-2.wheel', 'synchro-2.intersection', 'synchro-2.line-to-block', 'synchro-2.holds', 'synchro-3.block',
    'synchro-3.circle', 'synchro-3.line', 'synchro-3.wheel', 'synchro-3.intersection', 'synchro-3.line-block-intersection', 'synchro-3.creative',
    'synchro-4.block', 'synchro-4.circle', 'synchro-4.line', 'synchro-4.wheel', 'synchro-4.intersection', 'synchro-4.all-four', 'synchro-4.creative',
    'dance-1.swing-rolls-6', 'dance-1.progressives-6', 'dance-1.kilian', 'dance-1.dutch-corner', 'dance-1.dutch-waltz', 'dance-2.progressive-chasses',
    'dance-2.slide-chasses', 'dance-2.swing-rolls-4', 'dance-2.cross-rolls', 'dance-2.reverse-kilian', 'dance-2.canasta-tango', 'dance-3.promenade',
    'dance-3.inside-swing-rolls', 'dance-3.lilt', 'dance-3.cross-behinds', 'dance-3.rhythm-blues', 'dance-4.inside-chasse', 'dance-4.four-beat-edge',
    'dance-4.slalom', 'dance-4.cha-cha-end', 'dance-4.cha-cha', 'dance-5.swing-rolls-4', 'dance-5.open-mohawk', 'dance-5.bo-swing-rolls',
    'dance-5.bkwd-chasse', 'dance-5.waltz-hold', 'dance-5.swing-dance', 'dance-6.swing-roll-change', 'dance-6.closed-mohawk',
    'dance-6.cross-behind-slide', 'dance-6.fiesta-end', 'dance-6.fo-edges', 'dance-6.hold-change', 'dance-6.fiesta-tango', 'pairs-1.hand-hold',
    'pairs-1.stroking', 'pairs-1.stroking-hands', 'pairs-1.fwd-xovers-eight', 'pairs-1.fi-pivots', 'pairs-1.bunny-hops', 'pairs-2.waltz-hold',
    'pairs-2.bkwd-xovers-bo', 'pairs-2.bkwd-xovers-bo-hands', 'pairs-2.bkwd-xovers-eight', 'pairs-2.two-foot-spins', 'pairs-2.waltz-jumps',
    'pairs-3.kilian-holds', 'pairs-3.progressive-chasses', 'pairs-3.edges-together', 'pairs-3.spirals', 'pairs-3.circling-spin', 'pairs-3.salchows',
    'pairs-4.dance-lift', 'pairs-4.bo-edges-together', 'pairs-4.kilian-spiral', 'pairs-4.waltz-spin', 'pairs-4.scratch-spins', 'pairs-4.toe-loops',
    'theatre-1.joy', 'theatre-1.repetition', 'theatre-1.allegro', 'theatre-1.program', 'theatre-2.instrument', 'theatre-2.canon', 'theatre-2.soft',
    'theatre-2.program', 'theatre-3.traveling', 'theatre-3.mirroring', 'theatre-3.unison', 'theatre-3.program', 'theatre-4.rhythm',
    'theatre-4.call-response', 'theatre-4.percussive', 'theatre-4.program', 'artistry-1.dance-basics', 'artistry-1.rhythm', 'artistry-1.expression',
    'artistry-1.levels', 'artistry-1.program', 'artistry-2.classical-music', 'artistry-2.torso', 'artistry-2.arms', 'artistry-2.classical-moves',
    'artistry-2.choreography', 'artistry-3.jazz', 'artistry-3.contemporary', 'artistry-3.connecting', 'artistry-3.footwork',
    'artistry-3.spiral-sequence', 'artistry-3.interpreting', 'artistry-4.presentation', 'artistry-4.spins', 'artistry-4.level-sequence',
    'artistry-4.program']), false);
$$;

create or replace function public.is_jump_skill(p_skill text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_skill = any (array[
    'basic-1.two-foot-hop', 'basic-5.side-toe-hop', 'basic-6.bunny-hop', 'pre-free-skate.waltz-jump', 'free-skate-1.half-flip',
    'free-skate-1.toe-loop', 'free-skate-1.bonus-jump-options', 'free-skate-2.half-lutz', 'free-skate-2.salchow', 'free-skate-3.loop-jump',
    'free-skate-3.waltz-toe-or-sal-toe', 'free-skate-4.half-loop', 'free-skate-4.flip', 'free-skate-4.split-stag-leaf',
    'free-skate-5.waltz-loop-combo', 'free-skate-5.lutz', 'free-skate-5.loop-loop', 'free-skate-6.waltz-half-loop-sal-sequence',
    'free-skate-6.beginning-axel', 'sam-2.two-foot-hop', 'sam-4.two-foot-hop', 'adaptive-10.side-toe-hop', 'badge-4.two-foot-jump',
    'badge-9.bunny-hop', 'badge-12.waltz-jump', 'speed-1.two-foot-hop', 'axel-on.straddle-backspin', 'axel-on.standstill', 'axel-on.back-xovers',
    'pairs-1.bunny-hops', 'pairs-2.waltz-jumps', 'pairs-3.salchows', 'pairs-4.toe-loops']), false);
$$;

create or replace function public.jump_of(p_skill text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_skill
    when 'pre-free-skate.waltz-jump' then 'waltz'
    when 'free-skate-1.toe-loop' then 'toe-loop'
    when 'free-skate-2.salchow' then 'salchow'
    when 'free-skate-3.loop-jump' then 'loop'
    when 'free-skate-4.flip' then 'flip'
    when 'free-skate-5.lutz' then 'lutz'
    when 'free-skate-6.beginning-axel' then 'axel'
    when 'badge-12.waltz-jump' then 'waltz'
    when 'pairs-2.waltz-jumps' then 'waltz'
    when 'pairs-4.toe-loops' then 'toe-loop'
    when 'pairs-3.salchows' then 'salchow'
    when 'axel-on.standstill' then 'axel'
    when 'axel-on.back-xovers' then 'axel'
    when 'basic-1.two-foot-hop' then 'two-foot-hop'
    when 'sam-2.two-foot-hop' then 'two-foot-hop'
    when 'sam-4.two-foot-hop' then 'two-foot-hop'
    when 'badge-4.two-foot-jump' then 'two-foot-hop'
    when 'speed-1.two-foot-hop' then 'two-foot-hop'
    when 'basic-6.bunny-hop' then 'bunny-hop'
    when 'badge-9.bunny-hop' then 'bunny-hop'
    when 'pairs-1.bunny-hops' then 'bunny-hop'
    when 'basic-5.side-toe-hop' then 'side-toe-hop'
    when 'adaptive-10.side-toe-hop' then 'side-toe-hop'
  end;
$$;

-- Still only for our own functions, as before.
revoke execute on function public.is_skill(text), public.is_jump_skill(text), public.jump_of(text) from public, anon, authenticated;
