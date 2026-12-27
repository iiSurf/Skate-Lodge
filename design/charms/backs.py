"""The six backgrounds behind a profile picture, as small 3-D scenes on a clear sky (a drawing, 2026-12-26), made with the shapes of
design/icons3d/icons.py. The sky is put behind them by sheet.mjs. Run: Blender -b -P backs.py -- outdir width [name ...]"""
import os, random
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../icons3d/icons.py")).read()
kit, _ = src.split("for name in only or ALL:")
exec(kit)
SNOW = "#f3f7ff"

def group(f, at, k=1, turn=0):
    before = set(bpy.data.objects); f()
    g = bpy.data.objects.new("g", None); bpy.context.collection.objects.link(g); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before-{g}: m = o.matrix_world.copy(); o.parent = g; o.matrix_world = m
    g.location = at; g.scale = (k, k, k); g.rotation_euler = (0, 0, math.radians(turn))
def tree(x, y, k=1, green="#2b8c74", z=-1):
    cyl(.09*k, .4*k, BROWN, (x, y, z+.15*k), (0, 0, 0))
    for i, (r, h) in enumerate(((.62, .8), (.5, .72), (.36, .66))):
        zz = z+(.55+i*.42)*k; cyl(r*k, h*k, green, (x, y, zz), (0, 0, 0), r2=.05*k, b=.05*k); cyl(r*.62*k, h*.5*k, SNOW, (x, y, zz+.19*k), (0, 0, 0), r2=.04*k, b=.04*k)
def ground(z=-1, color=SNOW): ball(1, color, (0, 3, z-.62), (12, 7, .66))
def hills():
    for x, y, r, h in ((-5.4, 7, 3.4, .5), (0.6, 8.4, 4.2, .42), (5.6, 7.2, 3.2, .52)): ball(r, "#dfe9fb", (x, y, -1.15), (1.2, .6, h))
def lake(at=(0, .2, -.97), sx=3.1, sy=1.25, color="#a9d4fb"): cyl(1, .06, color, at, (0, 0, 0), b=.02).scale = (sx, sy, 1); ring(1, .05, WHITE, (at[0], at[1], at[2]+.02), (0, 0, 0)).scale = (sx, sy, 1)
def lights(z=1.0, y=.6, w=4.4, sag=.5, n=15):
    pts = [(-w+2*w*i/(n-1), y, z-sag*math.sin(math.pi*((i % 7)/6))) for i in range(n)]
    tube(pts, .02, INK)
    for i, p in enumerate(pts): ball(.085, ("#ffd25e", "#ff8fa8", "#8fd0ff", "#a8f0c9")[i % 4], (p[0], p[1]-.02, p[2]-.09), (1, 1, 1.25), glow=3)

def rink():
    ground(color="#cfdcf6"); cyl(1, .1, "#c8e2ff", (0, .5, -.94), (0, 0, 0), b=.03).scale = (3.7, 1.7, 1)
    ring(1, .05, WHITE, (0, .5, -.86), (0, 0, 0)).scale = (3.75, 1.75, 4.6); ring(1, .018, RED, (0, .5, -.64), (0, 0, 0)).scale = (3.75, 1.75, 3); cyl(.5, .02, "#8db9ff", (0, .4, -.88), (0, 0, 0), b=.005); cyl(.44, .03, "#c8e2ff", (0, .4, -.88), (0, 0, 0), b=.005)
    for x in (-4.6, -3.4, 3.4, 4.6): tree(x, 2.6, 1.0, "#1f6f74")
    lights(1.02, 1.1); hills()
def pond():
    ground(); hills(); lake()
    for x, y, k in ((-4.1, 1.2, 1.1), (-3.2, 2.6, .9), (-5.2, 2.6, 1.2), (3.6, 1.6, 1.15), (4.7, .8, 1), (2.7, 3, .85), (5.7, 2.4, 1.2)): tree(x, y, k)
def peaks():
    for x, y, r, h in ((-4.4, 5.2, 2.2, 1.95), (-1.5, 6, 2.6, 2.5), (1.6, 5.4, 2.2, 1.85), (4.4, 6, 2.6, 2.35)):
        c = "#7d86c9" if x < 0 else "#6d77bd"; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r, radius2=.06, depth=h); put(bm, c, (x, y, -1+h/2), (0, 0, x*40), bevel=.12)
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r*.4, radius2=.05, depth=h*.38); put(bm, WHITE, (x, y, -1+h*.83), (0, 0, x*40), bevel=.09)
    ground(-1.02, "#e9effd"); lake((0, .2, -.98), 4.6, 1.35, "#9fc6f3")
    for x, y, k in ((-4.9, 1.5, .8), (-4.2, 2, .65), (4.4, 1.7, .75), (5.2, 1.2, .9)): tree(x, y, k, "#2d7f86")
def hook():
    for i in range(9): box(1.32, .2, 6, ("#c98f58", "#c2864f", "#cf9761")[i % 3], (-5.2+i*1.3, 1.2, 0), r=.05)
    box(3.4, .2, .3, "#8a5636", (0, .98, .98), r=.09)
    for x in (-1.1, 0, 1.1): cyl(.07, .4, STEEL, (x, .75, .95), metal=True); ball(.1, STEEL, (x, .52, .97), metal=True)
    tube([(-.02, .5, .97), (-.3, .45, .62), (-.52, .4, .42)], .035, PINK); tube([(.02, .5, .97), (.28, .45, .5), (.5, .4, .26)], .035, PINK)
    group(skates, (-.62, .35, -.24), .62, -10); group(skates, (.58, .3, -.42), .62, -24); group(heart, (-3.0, .7, -.05), .4, 8); group(medal_star, (3.0, .7, -.05), .42, -10)
def flakes():
    random.seed(4)
    for x, z, k, t in ((-3.9, .35, .62, 10), (-2.2, -.55, .42, -14), (-.9, .5, .36, 20), (.7, -.2, .7, -8), (2.4, .55, .4, 14), (3.7, -.4, .58, -18), (5, .5, .36, 6), (-5.2, -.5, .34, 12)): group(cool, (x, .4, z), k, t)
    for i in range(46): ball(random.uniform(.03, .075), WHITE, (random.uniform(-5.6, 5.6), random.uniform(-.4, 2.5), random.uniform(-1.2, 1.3)))
def cabin():
    ground(); hills(); group(home, (.1, 1.1, -.08), .95, 28)
    for x, y, k in ((-2.4, 1.8, 1.15), (-3.5, 1, 1), (-4.7, 2.2, 1.25), (2.5, 2, 1.2), (3.7, 1.1, 1.05), (4.9, 2, 1.25)): tree(x, y, k, "#287d6c")
    lights(1.12, .2, 5, .42)

S = {"rink": rink, "pond": pond, "peaks": peaks, "skates": hook, "flakes": flakes, "lodge": cabin}
for name in only or S:
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); stage(); s = bpy.context.scene; s.cycles.samples = 48
    s.render.resolution_x = int(size); s.render.resolution_y = round(int(size)*132/360); s.camera.data.lens = 62; s.camera.location = (0, -11.5, 1.5)
    s.camera.rotation_euler = (Vector((0, 0, .1))-s.camera.location).to_track_quat("-Z", "Y").to_euler(); s.camera.data.lens = 50
    for o in bpy.data.objects:
        if o.type == "LIGHT": o.location *= 1.9; o.data.energy *= 4.4; o.data.size *= 2
    if name in ("rink", "lodge"):  # at night: a dark blue light, and the bulbs and windows do the rest
        s.world.node_tree.nodes["Background"].inputs[0].default_value = lin("#5468c8"); s.world.node_tree.nodes["Background"].inputs[1].default_value = .42
        for o in bpy.data.objects:
            if o.type == "LIGHT": o.data.energy *= .36; o.data.color = lin("#8fa6ff")[:3]
        for x in (-2.6, 0, 2.6): l = bpy.data.lights.new("w", "POINT"); l.energy = 46; l.color = lin("#ffc98a")[:3]; l.shadow_soft_size = .5; o = bpy.data.objects.new("w", l); bpy.context.collection.objects.link(o); o.location = (x, -.7, .75)
    S[name](); s.render.filepath = f"{out}/back-{name}.png"; bpy.ops.render.render(write_still=True)
