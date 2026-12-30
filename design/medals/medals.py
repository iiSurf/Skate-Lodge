"""The practice medals (a drawing, 2026-12-30): bronze, silver and gold, with an emblem for each quarter and a striped ribbon. Our own
shapes, made with design/icons3d/icons.py's helpers. Run: Blender -b -P medals.py -- outdir size [name ...]
Names: winter-gold, spring-silver, autumn-bronze and so on; wear-gold is the one a skater has on, seen from the front."""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../icons3d/icons.py")).read().split("# ---------- the things ----------")
exec(src[0])
exec("def stage():" + src[1].split("def stage():")[1].split("\nfor name in only or ALL:")[0])

METAL = {"gold": ("#f2ae1c", "#ffd35a", "#fff0b8"), "silver": ("#aebbd0", "#d9e2ef", "#ffffff"), "bronze": ("#b8683a", "#de9560", "#ffd2ae")}
RIBBON = {"winter": ("#5a35d6", "#8fc4ff"), "spring": ("#e0559e", "#ffd1e2"), "autumn": ("#c2492f", "#ffc68a")}

def snow(c, y):
    for a in (0, 60, 120): box(.96, .1, .105, c, (0, y, 0), (0, a+30, 0), r=.048, metal=True)
    for a in range(0, 360, 60):
        t = math.radians(a+30)
        for s in (-1, 1): box(.2, .1, .085, c, (.33*math.cos(t)+.065*math.cos(t+s*1.05), y, .33*math.sin(t)+.065*math.sin(t+s*1.05)), (0, -(a+30)-s*60, 0), r=.04, metal=True)
def blossom(c, y):
    for i in range(5):
        a = math.pi/2+i*2*math.pi/5; ball(.2, c, (.27*math.cos(a), y, .27*math.sin(a)), (1.18, .34, .92), (0, -math.degrees(a), 0), metal=True)
    ball(.1, c, (0, y-.05, 0), (1, .6, 1), metal=True)
def leaf(c, y):
    h = [(0, .55), (.1, .34), (.24, .4), (.2, .16), (.5, .24), (.4, .08), (.5, -.02), (.22, -.2), (.26, -.32), (.05, -.27)]
    p = [(x, z, 0) for x, z in h] + [(-x, z, 0) for x, z in reversed(h[1:])]
    shape(p, .12, c, (0, y, 0), b=.035, metal=True); tube([(0, y, -.2), (0, y, -.38), (.05, y, -.54)], .035, c, metal=True)
EMBLEM = {"winter": snow, "spring": blossom, "autumn": leaf}

def strap(x0, z0, x1, z1, w, y, c, stripe):
    for k, col, dy, d in ((1, c, 0, .07), (.34, stripe, -.045, .03)):
        shape([(x0-w*k/2, z0, 0), (x0+w*k/2, z0, 0), (x1+w*k/2, z1, 0), (x1-w*k/2, z1, 0)], d, col, (0, y+dy, 0), b=.014)
def medal(season, metal, worn=False):
    dark, light, shine = METAL[metal]; c, s = RIBBON[season]; z = -.42 if not worn else -1.02; k = 1 if not worn else .62
    cyl(.86*k, .2, dark, (0, 0, z), b=.07, metal=True); ring(.79*k, .085*k, light, (0, -.09, z), metal=True); cyl(.66*k, .05, light, (0, -.1, z), b=.02, metal=True)
    for i in range(40): a = i*math.pi/20; ball(.026*k, shine, (.67*k*math.cos(a), -.13, z+.67*k*math.sin(a)), metal=True)
    was = set(bpy.context.collection.objects); EMBLEM[season](shine, -.15); bpy.context.view_layer.update()
    for o in set(bpy.context.collection.objects)-was: o.matrix_world = Matrix.Translation((0, -.13*(1-k), z)) @ Matrix.Scale(k, 4) @ o.matrix_world
    ring(.13*k, .04*k, dark, (0, -.02, z+.97*k), metal=True)
    if worn: strap(-.62, 1.25, -.03, z+.6, .2, .05, c, s); strap(.62, 1.25, .03, z+.6, .2, .0, c, s)
    else: strap(-.42, 1.22, -.02, z+.94, .4, .1, c, s); strap(.42, 1.22, .02, z+.94, .4, .02, c, s)

SEASONS, METALS = ("winter", "spring", "autumn"), ("bronze", "silver", "gold")
for name in only or [f"{a}-{b}" for a in SEASONS for b in METALS] + ["wear-gold"]:
    a, b = name.split("-"); bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); stage(); before = set(bpy.data.objects)
    medal("winter" if a == "wear" else a, b, a == "wear")
    for at, e, sz in (((-1.5, -6, -2.5), 70, 2.2), ((2.6, -5.5, 3.4), 110, 1.2)):  # something for the metal to shine back
        l = bpy.data.lights.new("l", "AREA"); l.energy = e; l.size = sz; o = bpy.data.objects.new("l", l); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler(); before.add(o)
    g = bpy.data.objects.new("g", None); bpy.context.collection.objects.link(g); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before-{g}: m = o.matrix_world.copy(); o.parent = g; o.matrix_world = m
    g.rotation_euler = (0, 0, math.radians(0 if a == "wear" else 13)); bpy.context.scene.render.filepath = f"{out}/{name}.png"; bpy.ops.render.render(write_still=True)
