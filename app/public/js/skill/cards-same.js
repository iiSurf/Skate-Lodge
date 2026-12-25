/* Skills in the newer programs that are the same move as one with a card already, level by level: they share it. With a
   second value, it goes by its own name here. (The owner, 2026-12-24: every level in the record book.) */

export const PROGRAM_SAME = {
  "sam-1": {
    "off-ice-sit-stand": "adaptive-1.fall-get-up", "sit-stand": "basic-1.sit-stand", "march": "basic-1.march",
  },
  "sam-2": {
    "march-long-glide": "sam-1.march-glide", "moving-dip": "basic-1.dip", "bkwd-wiggles": "basic-1.bkwd-wiggles",
    "fwd-swizzles": "basic-1.fwd-swizzles", "two-foot-hop": "basic-1.two-foot-hop",
  },
  "sam-3": {
    "fwd-skating": ["basic-3.fwd-stroking", "Forward skating"], "one-foot-glide": "basic-2.fwd-one-foot-glides",
    "fwd-swizzles": "basic-1.fwd-swizzles", "bkwd-two-foot-glide": "basic-2.bkwd-two-foot-glide", "bkwd-swizzles": "basic-2.bkwd-swizzles",
    "moving-snowplow-stop": "basic-2.moving-snowplow-stop", "curves": "basic-2.curves",
  },
  "sam-4": {
    "fwd-skating": ["basic-3.fwd-stroking", "Forward skating"], "one-foot-glide": "basic-2.fwd-one-foot-glides",
    "bkwd-swizzles": "basic-2.bkwd-swizzles", "rocking-horse": "basic-2.rocking-horse", "two-foot-turns": "basic-2.two-foot-turns",
    "two-foot-hop": "basic-1.two-foot-hop",
  },
  "hockey-1": {
    "fall-recover": ["basic-1.sit-stand", "Fall and get back up"], "march": "basic-1.march", "glide-dips": ["basic-1.dip", "Two foot glide and dip"],
    "double-c-cuts": ["basic-1.fwd-swizzles", "Double C cuts"], "snowplow-standing": "sam-2.snowplow-in-place",
    "turns-standing": "basic-2.two-foot-turns",
  },
  "hockey-2": {
    "push-glide": ["basic-2.fwd-one-foot-glides", "One foot push and glide"],
    "bkwd-hustle-glide": ["basic-2.bkwd-two-foot-glide", "Backward hustle and glide"],
    "bkwd-double-c-cuts": ["basic-2.bkwd-swizzles", "Backward double C cuts"], "two-foot-snowplow": "basic-1.snowplow-stop",
  },
  "hockey-3": {
    "c-cuts-circle": ["basic-3.half-swizzle-pumps", "C cuts on a circle"],
    "bkwd-c-cuts-circle": ["basic-4.bkwd-half-swizzle-pumps", "Backward C cuts on a circle"],
    "one-foot-snowplow": ["basic-2.moving-snowplow-stop", "One foot snowplow stop"],
  },
  "hockey-4": {
    "bkwd-one-foot-glide": "basic-3.bkwd-one-foot-glides", "fwd-xovers": "basic-4.fwd-crossovers", "bkwd-xovers": "basic-5.bkwd-crossovers",
    "hockey-stops": "basic-5.hockey-stop", "mohawk-pivots": ["dance-5.open-mohawk", "Mohawk pivot"],
  },
  "power": {
    "bkwd-c-cuts": ["hockey-2.bkwd-c-cuts", "Strong backward C cuts"],
    "alt-bkwd-xovers": ["free-skate-3.alt-bkwd-xovers-bo", "Alternating backward crossovers"],
    "stops-starts": ["hockey-3.stops-starts", "Fast stops and starts"], "bkwd-v-stops": ["hockey-3.bkwd-v-stop", "Quick backward V stop"],
  },
  "badge-1": {
    "fall-stand": "basic-1.sit-stand", "dip-still": ["sam-1.dip-in-place", "Knee dip"], "march-help": "basic-1.march",
  },
  "badge-2": {
    "march": "basic-1.march", "bkwd-wiggles": "basic-1.bkwd-wiggles", "two-foot-glide": "basic-1.two-foot-glide",
  },
  "badge-3": {
    "bkwd-wiggles": "basic-1.bkwd-wiggles", "fwd-swizzles": "basic-1.fwd-swizzles", "skate-across": ["basic-3.fwd-stroking", "Skate across the rink"],
    "gliding-dip": "basic-1.dip",
  },
  "badge-4": {
    "bkwd-two-foot-glide": "basic-2.bkwd-two-foot-glide", "two-foot-jump": "basic-1.two-foot-hop",
    "one-foot-snowplow": ["basic-2.moving-snowplow-stop", "One foot snowplow stop"], "one-foot-glide": "basic-2.fwd-one-foot-glides",
  },
  "badge-5": {
    "fwd-stroking": "basic-3.fwd-stroking", "bkwd-swizzles": "basic-2.bkwd-swizzles", "curves": "basic-2.curves",
    "two-foot-turn": "basic-2.two-foot-turns",
  },
  "badge-6": {
    "moving-two-foot-turn": "basic-3.moving-two-foot-turns", "half-swizzles": "basic-3.half-swizzle-pumps",
    "bkwd-one-foot-glide": "basic-3.bkwd-one-foot-glides", "fwd-pivot": "basic-3.fwd-pivots",
  },
  "badge-7": {
    "bkwd-stroking": "basic-6.bkwd-stroking", "bkwd-to-fwd-turn": "basic-6.bkwd-to-fwd-two-foot-turn", "t-stop": "basic-6.t-stops",
    "two-foot-turn-circle": "basic-3.moving-two-foot-turns",
  },
  "badge-8": {
    "fwd-xovers": "basic-4.fwd-crossovers", "fo-edge": "basic-4.fo-edge", "bkwd-half-swizzles": "basic-4.bkwd-half-swizzle-pumps",
    "two-foot-spin": "basic-4.two-foot-spin",
  },
  "badge-9": {
    "fo-three-turn": "basic-5.fo-three-turn", "fi-edge": "basic-4.fi-edge", "lunge-or-duck": ["basic-4.fwd-lunges", "Lunge, or shoot the duck"],
    "bunny-hop": "basic-6.bunny-hop",
  },
  "badge-10": {
    "fi-three-turn": "basic-6.fi-three-turn", "bkwd-xovers": "basic-5.bkwd-crossovers", "hockey-stop": "basic-5.hockey-stop",
    "fwd-spiral": "basic-6.fwd-spiral",
  },
  "badge-11": {
    "fo-edges": "hockey-3.fo-half-circles", "fi-edges": "hockey-3.fi-half-circles", "fi-mohawk": ["dance-5.open-mohawk", "Forward inside mohawk"],
  },
  "badge-12": {
    "waltz-jump": "pre-free-skate.waltz-jump", "one-foot-spin": ["basic-6.one-foot-spin", "One foot spin"],
    "xover-mohawk": "pre-free-skate.xover-mohawk-sequence",
  },
  "adaptive-2": {
    "stand": "badge-1.stand", "fall-get-up": "basic-1.sit-stand", "march": "basic-1.march", "dip": "sam-1.dip-in-place",
    "march-glide": "sam-1.march-glide",
  },
  "adaptive-3": {
    "march-glide": "sam-1.march-glide", "fwd-swizzles": "basic-1.fwd-swizzles", "bkwd-wiggles": "basic-1.bkwd-wiggles",
    "snowplow-start": "sam-2.snowplow-in-place",
  },
  "adaptive-4": {
    "scooter-pushes": "basic-2.scooter-pushes", "one-foot-glide": "basic-2.fwd-one-foot-glides", "wiggle-glide": "basic-2.bkwd-two-foot-glide",
    "rocking-horse": "basic-2.rocking-horse",
  },
  "adaptive-5": {
    "bkwd-swizzles": "basic-2.bkwd-swizzles", "two-foot-turn": "basic-2.two-foot-turns", "curves": "basic-2.curves",
    "moving-snowplow-stop": "basic-2.moving-snowplow-stop",
  },
  "adaptive-6": {
    "bkwd-skate-glide": "basic-2.bkwd-two-foot-glide", "fwd-stroking": "basic-3.fwd-stroking", "half-swizzle-pumps": "basic-3.half-swizzle-pumps",
    "moving-two-foot-turn": "basic-3.moving-two-foot-turns",
  },
  "adaptive-7": {
    "fwd-slalom": "basic-3.fwd-slalom", "bkwd-one-foot-glide": "basic-3.bkwd-one-foot-glides",
    "bkwd-half-swizzles": "basic-4.bkwd-half-swizzle-pumps", "fwd-pivot": "basic-3.fwd-pivots", "bkwd-snowplow-stop": "basic-3.bkwd-snowplow-stop",
  },
  "adaptive-8": {
    "fo-edge": "basic-4.fo-edge", "fi-edge": "basic-4.fi-edge", "fwd-xovers": "basic-4.fwd-crossovers",
    "bkwd-one-foot-glide": "basic-3.bkwd-one-foot-glides", "two-foot-spin": "basic-4.two-foot-spin",
  },
  "adaptive-9": {
    "bo-edge": "basic-5.bo-edge", "bi-edge": "basic-5.bi-edge", "fo-three-turn": "basic-5.fo-three-turn", "bkwd-xovers": "basic-5.bkwd-crossovers",
  },
  "adaptive-10": {
    "fo-three-turn": "basic-5.fo-three-turn", "alt-bkwd-pumps": ["hockey-2.bkwd-c-cuts", "Backward half swizzle pumps, changing feet"],
    "side-toe-hop": "basic-5.side-toe-hop", "two-foot-spin": "basic-4.two-foot-spin", "hockey-stop": "basic-5.hockey-stop",
  },
  "adaptive-11": {
    "fi-three-turn": "basic-6.fi-three-turn", "bkwd-to-fwd-turn": "basic-6.bkwd-to-fwd-two-foot-turn",
    "power-stroking": ["free-skate-1.fwd-power-stroking", "Forward power stroking"], "two-to-one-foot-spin": "adult-6.two-foot-to-one-foot-spin",
  },
  "adaptive-12": {
    "fi-three-turn": "basic-6.fi-three-turn", "hop-lunge-duck": ["basic-4.fwd-lunges", "Bunny hop, lunge, or shoot the duck"],
    "fwd-spiral": "basic-6.fwd-spiral", "one-foot-spin": ["basic-6.one-foot-spin", "One foot spin"], "t-stop": "basic-6.t-stops",
  },
  "speed-1": {
    "sit-stand": "basic-1.sit-stand", "march": "basic-1.march", "two-foot-glide": "basic-1.two-foot-glide", "fwd-swizzles": "basic-1.fwd-swizzles",
    "dip": "basic-1.dip", "snowplow-stop": "basic-1.snowplow-stop", "bkwd-march": ["sam-2.bkwd-walk", "March backward"],
    "two-foot-hop": "basic-1.two-foot-hop",
  },
  "speed-2": {
    "scooter-pushes": "basic-2.scooter-pushes", "one-foot-glide": "basic-2.fwd-one-foot-glides", "bkwd-two-foot-glide": "basic-2.bkwd-two-foot-glide",
    "bkwd-swizzles": "basic-2.bkwd-swizzles",
  },
  "speed-3": {
    "fall-recover": ["basic-1.sit-stand", "Fall and get back up"], "slalom": ["basic-3.fwd-slalom", "Two foot slalom"],
  },
  "speed-5": {
    "sculling": ["basic-1.fwd-swizzles", "Sculling"], "two-foot-180": ["basic-3.moving-two-foot-turns", "Two foot half turn"],
  },
  "speed-6": {
    "turn-left": ["basic-5.fo-three-turn", "Half turn on the left leg"], "relay-race": ["speed-5.relay-push", "Relay race"],
  },
  "axel-on": {
    "standstill": ["free-skate-6.beginning-axel", "Axel from a standstill"],
  },
  "synchro-4": {
    "creative": "synchro-3.creative",
  },
  "dance-1": {
    "swing-rolls-6": "adult-5.fwd-swing-rolls",
  },
  "dance-4": {
    "slalom": ["basic-3.fwd-slalom", "Slalom with lilting knees"],
  },
  "dance-5": {
    "swing-rolls-4": "dance-2.swing-rolls-4",
  },
  "dance-6": {
    "fo-edges": "hockey-3.fo-half-circles",
  },
  "pairs-2": {
    "waltz-hold": ["dance-5.waltz-hold", "Waltz hold"],
  },
  "pairs-3": {
    "kilian-holds": ["dance-6.hold-change", "Kilian and reverse Kilian holds"],
  },
};
