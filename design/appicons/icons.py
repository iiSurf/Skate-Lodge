"""The app's icons, each a small lit scene on the ice (a drawing; the owner, 2026-12-24: "the app icons are all from the previous
UI design, I believe we should redesign these app icons"). Our own shapes, with the tools of ../icons3d/icons.py.
Run: Blender -b -P icons.py -- outdir size [name ...]"""
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../icons3d/icons.py")).read()
exec(src[:src.index("# ---------- the things ----------")]); exec(src[src.index("def home():"):src.index("def messages():")]); exec(src[src.index("def person("):src.index("def friends():")])

def scene(world="#dfe6ff", bright=.62, lamps=None, eye=(0, -7.4, 1.35), look=(0, 0, 0), lens=85):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 48; s.cycles.use_denoising = True; s.render.film_transparent = True
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices(); [setattr(d, "use", True) for d in pr.devices]; s.cycles.device = "GPU"
    except Exception: pass
    s.render.resolution_x = s.render.resolution_y = int(size); s.view_settings.view_transform = "Standard"; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = lin(world); w.node_tree.nodes["Background"].inputs[1].default_value = bright
    for a, e, sz, c in lamps or (((-3.2, -4.2, 5.2), 300, 3.2, "#fff6ea"), ((4.4, -3, 1.6), 80, 3.5, "#d8e4ff"), ((1.5, 4, 4.5), 260, 3, "#ffffff")):
        l = bpy.data.lights.new("l", "AREA"); l.energy = e; l.size = sz; l.color = lin(c)[:3]; q = bpy.data.objects.new("l", l); bpy.context.collection.objects.link(q); q.location = a; q.rotation_euler = (-Vector(a)).to_track_quat("-Z", "Y").to_euler()
    c = bpy.data.cameras.new("c"); c.lens = lens; q = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(q); q.location = eye; q.rotation_euler = (Vector(look)-q.location).to_track_quat("-Z", "Y").to_euler(); s.camera = q
    return set(bpy.data.objects)
def turn(before, z=0, y=0, k=1, at=(0, 0, 0), x=0):
    g = bpy.data.objects.new("g", None); bpy.context.collection.objects.link(g); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before-{g}: m = o.matrix_world.copy(); o.parent = g; o.matrix_world = m
    g.rotation_euler = [math.radians(a) for a in (x, y, z)]; g.scale = (k, k, k); g.location = at; return g
def melt(objs, v=.045, soft=16):
    """Several balls made into one smooth shape."""
    bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = objs[0]
    m = o.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = v; m.use_smooth_shade = True; m = o.modifiers.new("s", "SMOOTH"); m.factor = .6; m.iterations = soft; return o
def smooth(o, v=.022, soft=14):
    """A cut-out shape without the small creases its rounded edge leaves."""
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target="MESH"); return melt([bpy.context.object], v, soft)
def limb(pts, color, **k):
    """A tube whose thickness changes along it: (x, z, thickness[, y])."""
    o = tube([(p[0], p[3] if len(p) > 3 else 0, p[1]) for p in pts], 1, color, closed=True); o.data.splines[0].use_cyclic_u = False; o.data.use_fill_caps = False
    for b, p in zip(o.data.splines[0].bezier_points, pts): b.radius = p[2]
    for p in (pts[0], pts[-1]): ball(p[2], color, (p[0], p[3] if len(p) > 3 else 0, p[1]))
    return o
V = lambda *p: [(*q, 0) for q in p]
def blade(steel, k=1, at=(0, 0, 0), rot=(0, 0, 0), d=.13):
    """A figure blade: a rockered edge, two posts, and a toe pick."""
    s = lambda pts: [tuple([p[0]*k, p[1]*k]+list(p[2:])) for p in pts]
    shape(s([(-1.02, -.8), (-1.1, -.9), (-.98, -.985), (-.3, -1.03), (.4, -1.015), (.8, -.96)]+V((.9, -.965), (.93, -.9), (1.02, -.905), (1.03, -.835), (1.12, -.82), (1.11, -.74), (1.17, -.7), (1.1, -.62))+[(.98, -.63), (.84, -.74), (.4, -.8), (-.4, -.815)]), d*k, steel, at, rot, b=.035*k, metal=True)
    shape(s(V((-.88, -.5), (-.26, -.5))+[(-.42, -.6), (-.44, -.72)]+V((-.26, -.86), (-.84, -.86))+[(-.68, -.72), (-.7, -.6)]), d*k*.92, steel, at, rot, b=.03*k, metal=True)
    shape(s(V((.16, -.5), (.82, -.46), (.84, -.52))+[(.74, -.6), (.7, -.7)]+V((.9, -.8), (.24, -.86))+[(.4, -.72), (.36, -.6)]), d*k*.92, steel, at, rot, b=.03*k, metal=True)
def boot(lace, sole, steel, leather):
    p = [(-.66, 1.0), (-.36, 1.1), (-.06, 1.06), (.12, .92), (.13, .46), (.3, .12), (.7, -.03), (.94, -.13), (1.04, -.3), (.96, -.46), (.7, -.5), (0, -.49), (-.55, -.5), (-.76, -.34), (-.7, .1), (-.68, .6)]
    smooth(shape(p, .7, leather, (-.08, 0, .06), b=.23)); smooth(shape([(.0, .7), (.02, 1.08), (.12, 1.22), (.24, 1.12), (.22, .7)], .4, leather, (-.12, 0, .04), b=.09))
    box(1.8, .56, .13, sole, (.02, 0, -.47), r=.06); box(.52, .54, .2, sole, (-.56, 0, -.44), r=.07); blade(steel)
    for i, z in enumerate((.7, .43, .16)): tube([(-.08+i*.07, -.37, z+.05), (.13+i*.09, -.31, z-.01), (.17+i*.115, 0, z-.01)], .058, lace)
    for s in (-1, 1): tube([(.02, -.4, .8), (.02+s*.25, -.5, .99), (.02+s*.42, -.5, .78), (.02, -.42, .78)], .056, lace); tube([(.02, -.42, .78), (.02+s*.1, -.5, .62), (.02+s*.2, -.5, .5)], .05, lace)
    ball(.085, lace, (.02, -.46, .8))
def eyes(gap, z, y, r=.13):
    for s in (-1, 1): ball(r, "#17131f", (s*gap, y, z), (1, .62, 1.25)); ball(r*.34, WHITE, (s*gap-.035, y-r*.52, z+r*.5), (1, .6, 1.15)); ball(r*.15, WHITE, (s*gap+.04, y-r*.6, z-r*.35), (1, .6, 1))
def tree(x, y, k, snow=WHITE):
    for i, (r, z) in enumerate(((.52, 0), (.42, .36), (.3, .7))): cyl(r*k, .52*k, "#1f6f6a", (x, y, -.86+(z+.38)*k), (0, 0, 0), r2=.04*k, b=.02); cyl(r*.72*k, .3*k, snow, (x, y, -.86+(z+.53)*k), (0, 0, 0), r2=.03*k, b=.02)

# ---------- the icons; each gives back what stands on the ice, and how high the ice is, to be mirrored ----------
def skate(): b = scene(eye=(0, -7.4, .95), look=(.02, 0, .0)); boot("#ff5f9e", "#26305e", "#cfdaea", "#f7f8ff"); return turn(b, z=-24, k=1.0), -1.03
def black(): b = scene(eye=(0, -7.4, .95), look=(-.02, 0, .0), lamps=(((-3.2, -4.2, 5.2), 420, 3.2, "#fff0ea"), ((4.4, -3, 1.6), 220, 3.5, "#ffc9dd"), ((1.5, 4, 4.5), 520, 3, "#ffffff"))); boot("#ffffff", "#5b2b1a", GOLD, "#23222f"); return turn(b, z=24, k=1.0), -1.03
def lodge():
    b = scene(world="#8b97ff", bright=.5, lamps=(((-3.4, -4.4, 3.6), 210, 3, "#cfdcff"), ((3.6, -3.4, 1.2), 130, 2.4, "#ffcf9a"), ((1.5, 4, 4.2), 420, 3, "#7de8ff")), eye=(0, -7.6, 1.5), look=(0, 0, .12))
    home(); box(.46, .1, .46, "#ffc94d", (-.34, -.57, -.32), r=.05, glow=2.2); box(.05, .13, .46, "#8a4d29", (-.34, -.6, -.32), r=.02); box(.46, .13, .05, "#8a4d29", (-.34, -.6, -.32), r=.02); turn(b, z=26, k=1.04, at=(0, 0, .04)); ball(6, "#f1f5ff", (0, .6, -6.78)); tree(-1.32, 1.1, 1.05); tree(1.34, .9, .85)
    l = bpy.data.lights.new("p", "POINT"); l.energy = 26; l.color = lin("#ffb347")[:3]; q = bpy.data.objects.new("p", l); bpy.context.collection.objects.link(q); q.location = (-.1, -1.25, -.45)
def initial():
    b = scene(world="#f2f6ff", bright=.75, eye=(0, -7.4, .7), look=(0, 0, 0)); tube([(.7, 0, .66), (.34, 0, .98), (-.3, 0, .95), (-.62, 0, .5), (-.26, 0, .1), (.3, 0, -.12), (.64, 0, -.52), (.3, 0, -.95), (-.34, 0, -.98), (-.74, 0, -.62)], .215, BLUE)
    m = bpy.data.materials.new("s"); m.use_nodes = True; t = m.node_tree; p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED"); p.inputs["Roughness"].default_value = .16; p.inputs["Coat Weight"].default_value = .7; c = t.nodes.new("ShaderNodeTexCoord"); x = t.nodes.new("ShaderNodeSeparateXYZ"); t.links.new(c.outputs["Window"], x.inputs[0]); r = t.nodes.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e.new(.5)
    for q, (a, h) in zip(e, ((.16, "#7a2ff5"), (.5, "#2457ff"), (.84, "#12c9c0"))): q.position = a; q.color = lin(h)
    t.links.new(x.outputs["Y"], r.inputs[0]); t.links.new(r.outputs[0], p.inputs["Base Color"])
    for q in set(bpy.data.objects)-b: q.data.materials.clear(); q.data.materials.append(m)
    return turn(b, k=.96), -1.18
def spiral():
    b = scene(world="#e9e2ff", bright=.55, eye=(0, -7.4, .5), look=(.02, 0, .0), lamps=(((-3.2, -4.2, 5.2), 270, 3.2, "#fff2f8"), ((4.4, -3, 1.6), 110, 3.5, "#ffc4e4"), ((1.5, 4, 4.5), 380, 3, "#bfe0ff"))); W = "#fbf7ff"
    limb([(-.1, .0, .185), (.0, -.42, .13), (-.02, -.8, .085), (.03, -.93, .09), (.17, -.96, .07)], W); limb([(-.12, .02, .185), (-.52, .2, .135), (-.92, .52, .085), (-1.08, .72, .06)], W)
    limb([(-.12, .04, .19), (.12, .2, .17), (.42, .42, .185), (.56, .54, .1)], "#ff5f9e"); shape([(-.36, .3), (-.08, .22), (.1, .02), (.06, -.2), (-.16, -.28), (-.42, -.2), (-.5, .06)], .5, "#ff7fb2", b=.14)
    limb([(.44, .46, .075), (.8, .34, .06), (1.16, .52, .045)], W); limb([(.4, .5, .075, .1), (.16, .82, .06, .14), (-.12, 1.06, .045, .16)], W); ball(.2, W, (.74, 0, .74)); ball(.205, "#3a1d5e", (.7, .02, .78), (1, 1, .96)); ball(.1, "#3a1d5e", (.55, .04, .96))
    blade(STEEL, .24, (.08, 0, -.87)); blade(STEEL, .22, (-1.045, 0, .585), (0, -128, 0)); return turn(b, z=-8, k=1.06, at=(.02, 0, .04)), -1.13
def penguin():
    scene(world="#e6f6ff", bright=.72, eye=(0, -7.4, .35), look=(0, 0, .17)); N = "#26356b"; ball(1.12, N, (0, .1, -.1), (1.06, .9, .98))
    melt([ball(.5, WHITE, (-.37, -.56, -.12), (.98, .86, 1)), ball(.5, WHITE, (.37, -.56, -.12), (.98, .86, 1)), ball(.62, WHITE, (0, -.48, -.46), (1.12, .84, .74))]); eyes(.36, -.04, -.98, .165)
    ball(.2, "#ffab2e", (0, -1.06, -.32), (1.15, .8, .62)); ball(.15, "#f08a14", (0, -1.04, -.42), (1, .7, .5))
    for s in (-1, 1): ball(.14, "#ff93a8", (s*.66, -.88, -.36), (1.1, .4, .7), (0, 0, s*32))
    ball(1.0, "#ff4d5e", (0, .14, .56), (1.03, .92, .72)); ring(.88, .19, WHITE, (0, .06, .62), (14, 0, 0)); ball(.26, WHITE, (0, .1, 1.34))
def fox():
    scene(world="#fff0e2", bright=.62, eye=(0, -7.4, .3), look=(0, 0, .1)); O = "#ff8a34"
    for s in (-1, 1):
        shape([(-.42, -.5), (-.36, .1), (-.06, .62), (.08, .62), (.36, .1), (.42, -.5)], .46, O, (s*.66, .06, .86), (0, s*17, 0), b=.17); shape([(-.2, -.4), (-.17, .05), (-.02, .34), (.03, .34), (.18, .05), (.2, -.4)], .2, "#5b2f1c", (s*.665, -.16, .88), (0, s*17, 0), b=.08)
    ball(1.1, O, (0, .1, -.12), (1.08, .9, .92)); melt([ball(.48, "#fff4e6", (-.6, -.5, -.42), (1, .82, .8)), ball(.48, "#fff4e6", (.6, -.5, -.42), (1, .82, .8)), ball(.44, "#fff4e6", (0, -.8, -.42), (1.05, .8, .72))], soft=22)
    ball(.145, "#17131f", (0, -1.14, -.26), (1.2, .7, .85)); eyes(.42, .0, -.86, .165)
    for s in (-1, 1): tube([(0, -1.17, -.4), (s*.045, -1.165, -.49), (s*.13, -1.13, -.5), (s*.19, -1.09, -.43)], .026, "#17131f"); ball(.13, "#ff8fa0", (s*.78, -.86, -.32), (1.1, .4, .7), (0, 0, s*36))
def skater():
    scene(world="#fff4dc", bright=.72, eye=(0, -7.4, .4), look=(0, 0, .08))
    for s in (-1, 1): ball(.4, "#4b3027", (s*.98, .2, -.6), (1, .9, 1)); ring(.2, .09, "#ff5f9e", (s*.8, .1, -.42), (90, s*55, 0))
    person(0, 0, -.2, 1.68, "#6a3df0", "#8a5a3c", "#2a1d18")

ALL = [skate, black, lodge, initial, spiral, penguin, fox, skater]
for f in ALL:
    if only and f.__name__ not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); r = f(); s = bpy.context.scene; s.render.filepath = f"{out}/{f.__name__}.png"; bpy.ops.render.render(write_still=True)
    if r: g, z = r; g.scale.z *= -1; g.location.z = 2*z-g.location.z; s.cycles.samples = 24; s.render.filepath = f"{out}/{f.__name__}-ice.png"; bpy.ops.render.render(write_still=True)
