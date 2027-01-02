"""Small 3-D objects for the pages' icons, in the same soft style as the skater (a drawing, 2026-12-24). Our own shapes, made of
rounded boxes, balls and tubes. Run: Blender -b -P icons.py -- outdir size [name ...]"""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix, Euler

out, size, *only = sys.argv[sys.argv.index("--") + 1:]
WHITE, CREAM, STEEL, GOLD, RED, INK = "#ffffff", "#fff3dc", "#c3cedb", "#ffc53d", "#f2574b", "#26305e"
BLUE, SKY, TEAL, MINT, PURPLE, LILAC, PINK, CORAL, ORANGE, BROWN = "#3f6bff", "#8fc4ff", "#22b8b0", "#7fe0c0", "#7a52e0", "#c9b4ff", "#ff6f9f", "#ff7a62", "#ff9a3d", "#a9683f"


def lin(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c] + [1]

mats = {}
def mat(h, metal=False, glow=0):
    k = (h, metal, glow)
    if k not in mats:
        m = bpy.data.materials.new(h); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = lin(h); b.inputs["Roughness"].default_value = .28 if metal else .42; b.inputs["Metallic"].default_value = .75 if metal else 0
        b.inputs["Coat Weight"].default_value = .25; b.inputs["Coat Roughness"].default_value = .25
        if glow: b.inputs["Emission Color"].default_value = lin(h); b.inputs["Emission Strength"].default_value = glow
        mats[k] = m
    return mats[k]

def put(bm, color, at=(0, 0, 0), rot=(0, 0, 0), smooth=0, metal=False, glow=0, bevel=0, seg=5):
    me = bpy.data.meshes.new("m"); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("o", me); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_euler = [math.radians(a) for a in rot]; me.materials.append(mat(color, metal, glow))
    for p in me.polygons: p.use_smooth = True
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = math.radians(35); b.harden_normals = False
    if smooth: s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = smooth
    return o

def box(x, y, z, color, at=(0, 0, 0), rot=(0, 0, 0), r=.12, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
    return put(bm, color, at, rot, bevel=min(r, x/2.05, y/2.05, z/2.05), seg=8, **k)
def cyl(r, h, color, at=(0, 0, 0), rot=(90, 0, 0), r2=None, b=.05, **k):  # rot (90,0,0): its end faces you
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=72, radius1=r, radius2=r if r2 is None else r2, depth=h)
    return put(bm, color, at, rot, bevel=b, **k)
def ball(r, color, at=(0, 0, 0), s=(1, 1, 1), rot=(0, 0, 0), **k):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=r); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    return put(bm, color, at, rot, **k)
def ring(R, r, color, at=(0, 0, 0), rot=(90, 0, 0), **k):
    bm = bmesh.new(); n, m = 72, 20
    v = [[bm.verts.new(((R+r*math.cos(b))*math.cos(a), (R+r*math.cos(b))*math.sin(a), r*math.sin(b))) for b in [j*2*math.pi/m for j in range(m)]] for a in [i*2*math.pi/n for i in range(n)]]
    for i in range(n):
        for j in range(m): bm.faces.new((v[i][j], v[(i+1) % n][j], v[(i+1) % n][(j+1) % m], v[i][(j+1) % m]))
    return put(bm, color, at, rot, **k)
def tube(pts, r, color, at=(0, 0, 0), rot=(0, 0, 0), closed=False, **k):
    cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.resolution_u = 24; cu.use_fill_caps = True
    s = cu.splines.new("BEZIER"); s.bezier_points.add(len(pts)-1); s.use_cyclic_u = closed
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = "AUTO"
    o = bpy.data.objects.new("t", cu); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = [math.radians(a) for a in rot]; cu.materials.append(mat(color, k.get("metal", False)))
    if not closed:
        for p in (pts[0], pts[-1]):
            e = ball(r, color, metal=k.get("metal", False)); e.location = Vector(at) + Euler([math.radians(a) for a in rot]).to_matrix() @ Vector(p)
    return o
def shape(pts, depth, color, at=(0, 0, 0), rot=(0, 0, 0), b=.08, smooth=True, **k):
    """A flat outline (x, z) made thick, its corners rounded; smooth: the outline is a flowing curve."""
    cu = bpy.data.curves.new("s", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = max(.001, depth/2-b); cu.bevel_depth = b; cu.bevel_resolution = 8; cu.resolution_u = 18; cu.offset = -b
    s = cu.splines.new("BEZIER"); s.bezier_points.add(len(pts)-1); s.use_cyclic_u = True
    for q, p in zip(s.bezier_points, pts):
        q.co = (p[0], p[1], 0); t = "AUTO" if smooth and len(p) < 3 else "VECTOR"; q.handle_left_type = q.handle_right_type = t
    o = bpy.data.objects.new("s", cu); bpy.context.collection.objects.link(o); cu.materials.append(mat(color, k.get("metal", False)))
    o.matrix_world = Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Rotation(math.radians(90), 4, "X"); return o
star = lambda R, r=.5: [(R*(1 if i % 2 == 0 else r)*math.sin(i*math.pi/5), R*(1 if i % 2 == 0 else r)*math.cos(i*math.pi/5), 0) for i in range(10)]

# ---------- the things ----------
def ice():
    box(1.75, .42, 1.6, WHITE, (0, 0, -.08), r=.2); box(1.77, .46, .5, BLUE, (0, 0, .56), r=.19)
    for x in (-.42, .42): cyl(.09, .42, STEEL, (x, -.02, .86), (0, 0, 0), metal=True)
    for a in (0, 60, 120): box(.95, .1, .12, BLUE, (0, -.24, -.25), (0, a, 0), r=.049)
    for a in range(0, 360, 60): ball(.085, BLUE, (.47*math.cos(math.radians(a)), -.25, -.25+.47*math.sin(math.radians(a))))
def calendar():  # the club's: days in colors, so it isn't taken for Ice (the owner, 2027-01-01)
    box(1.75, .42, 1.7, WHITE, (0, 0, -.05), r=.2); box(1.77, .46, .5, CORAL, (0, 0, .62), r=.19)
    for x in (-.42, .42): cyl(.09, .42, STEEL, (x, -.02, .92), (0, 0, 0), metal=True)
    for i, c in enumerate(["#d5dcec", TEAL, "#d5dcec", GOLD, "#d5dcec", PURPLE, CORAL, "#d5dcec", TEAL]): box(.37, .12, .28, c, (-.5+(i % 3)*.5, -.23, .15-(i//3)*.38), r=.059)
def rinkmap():
    cyl(.95, .2, WHITE, (0, .1, -.78), (0, 0, 0), b=.09); cyl(.74, .22, SKY, (0, .1, -.76), (0, 0, 0), b=.03)
    n = 40; prof = [(0, -.8)] + [(.62*math.cos(a), .42+.62*math.sin(a)) for a in [math.radians(-28 + i*(118/n)) for i in range(n+1)]]
    bm = bmesh.new(); vs = [bm.verts.new((x, 0, z)) for x, z in prof]; es = [bm.edges.new((vs[i], vs[i+1])) for i in range(len(vs)-1)]
    bmesh.ops.spin(bm, geom=vs+es, axis=(0, 0, 1), cent=(0, 0, 0), dvec=(0, 0, 0), angle=2*math.pi, steps=72); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    put(bm, TEAL, (0, 0, .05), bevel=0); ball(.29, WHITE, (0, -.44, .5), (1, .9, 1))
def passport():
    box(1.35, .26, 1.7, CREAM, (.05, .05, 0), r=.09); box(1.42, .1, 1.78, BLUE, (0, -.12, 0), r=.049); box(1.42, .1, 1.78, "#2f55d8", (0, .22, 0), r=.049); box(.14, .42, 1.78, BLUE, (-.68, .05, 0), r=.069)
    ring(.34, .055, GOLD, (0, -.2, .28)); shape(star(.21), .1, GOLD, (0, -.2, .28), b=.025); box(.72, .08, .11, GOLD, (0, -.18, -.42), r=.039); box(.46, .08, .11, GOLD, (0, -.18, -.64), r=.039)
def skates():
    p = [(-.62, .98), (-.1, 1.02), (.12, .9), (.16, .45), (.32, .1), (.72, -.05), (.98, -.24), (.98, -.44), (.7, -.52), (0, -.5), (-.55, -.52), (-.74, -.36), (-.7, .1), (-.66, .6)]
    shape(p, .62, WHITE, (-.08, 0, .1), b=.2); box(.88, .5, .16, CREAM, (-.33, 0, 1.03), (0, 3, 0), r=.079)
    box(1.72, .5, .14, BROWN, (.04, 0, -.46), r=.065); box(.36, .48, .16, BROWN, (-.56, 0, -.55), r=.06)
    for x in (-.55, .52): box(.17, .13, .3, STEEL, (x, 0, -.7), r=.05, metal=True)
    tube([(-1.0, 0, -.86), (-.4, 0, -.9), (.4, 0, -.9), (.92, 0, -.84), (1.08, 0, -.66)], .07, STEEL, metal=True)
    for i, z in enumerate((.72, .47, .22)): tube([(-.02+i*.05, -.32, z+.03), (.16+i*.08, -.27, z-.02), (.2+i*.1, 0, z-.02)], .045, PINK)
    for s in (-1, 1): tube([(.05, -.34, .78), (.05+s*.2, -.42, .95), (.05+s*.34, -.42, .78), (.05, -.36, .76)], .042, PINK)
def practice():
    box(1.5, .2, 1.86, CORAL, (0, .08, -.04), r=.1); box(1.26, .1, 1.5, WHITE, (0, -.06, -.12), r=.049); box(.62, .26, .26, STEEL, (0, -.08, .84), r=.1, metal=True); ball(.1, STEEL, (0, -.08, 1.0), metal=True)
    for i, (z, c) in enumerate(((.32, "#1fbf88"), (-.14, "#1fbf88"), (-.6, "#d5dcec"))):
        if i < 2: tube([(-.45, -.14, z), (-.36, -.14, z-.1), (-.18, -.14, z+.13)], .05, c)
        else: ring(.105, .035, "#aab6d2", (-.32, -.13, z))
        box(.5 if i != 1 else .4, .08, .11, "#c6d0e8", (.24 if i != 1 else .19, -.12, z), r=.039)
def sessions():
    ring(.74, .15, TEAL, (0, 0, -.02)); cyl(.74, .24, WHITE, (0, .02, -.02), b=.04)
    for x in (-.48, .48): ball(.27, GOLD, (x, 0, .84), (1, .85, .72), (0, 38 if x > 0 else -38, 0)); box(.13, .16, .3, TEAL, (x*1.05, 0, -.84), (0, -30 if x > 0 else 30, 0), r=.06)
    for a in range(0, 360, 90): ball(.055, "#9fb0cf", (.54*math.cos(math.radians(a)), -.13, -.02+.54*math.sin(math.radians(a))))
    tube([(0, -.17, -.02), (0, -.17, .4)], .06, INK); tube([(0, -.17, -.02), (.28, -.17, -.14)], .06, RED); ball(.09, INK, (0, -.18, -.02))
def drop(k, color, at, bend=.2, flat=.62, rot=0):
    """A flame: a drop, wide at the bottom, its tip swaying to one side."""
    bm = bmesh.new(); n, m = 60, 56
    def p(i, j):
        t = i/n; a = 2*math.pi*j/m; r = .66*math.sin(math.pi*min(1, t**.62))**.8*(1-.28*t); z = -1+2*t
        return ((r*math.cos(a)+bend*math.sin((t-.25)*3.4)*max(0, t-.25)*1.5)*k, r*math.sin(a)*flat*k, z*k)
    v = [[bm.verts.new(p(i, j)) for j in range(m)] for i in range(n+1)]
    for i in range(n):
        for j in range(m): bm.faces.new((v[i][j], v[i][(j+1) % m], v[i+1][(j+1) % m], v[i+1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return put(bm, color, at, (0, rot, 0))
def warmup():
    drop(.98, "#ff7a2e", (.06, 0, .02), .26); drop(.62, "#ff7a2e", (-.36, 0, -.26), -.2, rot=-10); drop(.6, "#ffc53d", (.02, -.28, -.36), .24); drop(.32, "#fff3c4", (.04, -.5, -.6), .2)
def jumplab():
    box(1.42, .7, 1.05, PINK, (-.2, 0, -.12), r=.24); shape([(0, .2, 0), (.5, .42, 0), (.5, -.42, 0), (0, -.2, 0)], .5, "#e84a82", (.5, 0, -.12), b=.1)
    for x, r in ((-.52, .3), (.1, .24)): cyl(r, .36, "#e84a82", (x, 0, .62), b=.08); cyl(r*.42, .4, WHITE, (x, 0, .62), b=.05)
    shape([(-.17, .24, 0), (.24, 0, 0), (-.17, -.24, 0)], .2, WHITE, (-.24, -.36, -.12), b=.06)
def music():
    for x, z in ((-.52, -.62), (.5, -.44)): ball(.32, PURPLE, (x, 0, z), (1.12, .82, .84), (0, -18, 0))
    for x, z in ((-.24, .05), (.78, .23)): cyl(.085, 1.36, PURPLE, (x, 0, z), (0, 0, 0), b=.03)
    shape([(-.325, .52, 0), (.865, .73, 0), (.865, 1.05, 0), (-.325, .84, 0)], .28, "#9a78f5", b=.07)
def coach():
    cyl(.62, .56, ORANGE, (.26, 0, -.18), b=.14); box(1.2, .56, .44, ORANGE, (-.42, 0, .22), r=.13); box(.3, .6, .48, "#ffd9a8", (-.92, 0, .22), r=.1); cyl(.3, .6, "#ffd9a8", (.26, 0, -.18), b=.06); box(.34, .5, .12, INK, (-.1, 0, .42), r=.05)
    ring(.15, .05, STEEL, (.86, 0, .26), metal=True); tube([(.95, 0, .34), (.9, 0, .8), (.4, .1, .98), (-.2, .15, .84), (-.62, .2, .98)], .055, BLUE)
def home():
    box(1.42, 1.0, .9, BROWN, (0, .1, -.36), r=.07)
    for i in range(4): cyl(.125, 1.56, "#b9764a" if i % 2 else "#a4633c", (0, -.42, -.68+i*.225), (0, 90, 0), b=.04)
    g = shape([(-.86, 0, 0), (.86, 0, 0), (0, .8, 0)], 1.12, "#b9764a", (0, .08, .04), b=.05)
    for s in (-1, 1): box(1.3, 1.44, .24, WHITE, (s*.46, .02, .52), (0, s*43, 0), r=.115)
    box(.26, .26, .55, "#8d93b8", (.5, .25, .86), r=.05); box(.36, .36, .15, WHITE, (.5, .25, 1.1), r=.07)
    box(.36, .12, .62, RED, (.28, -.55, -.5), r=.05); ball(.04, GOLD, (.38, -.63, -.5)); box(.42, .1, .42, "#ffd873", (-.34, -.55, -.32), r=.05, glow=.6); box(.05, .13, .42, WHITE, (-.34, -.56, -.32), r=.02); box(.42, .13, .05, WHITE, (-.34, -.56, -.32), r=.02)
    box(1.95, 1.7, .14, WHITE, (0, 0, -.86), r=.069)
def messages():
    box(1.3, .4, .92, SKY, (.32, .28, .36), r=.19); shape([(0, .2, 0), (.42, .2, 0), (.36, -.3, 0)], .3, SKY, (.36, .28, -.1), b=.05)
    box(1.42, .44, 1.0, TEAL, (-.2, -.16, -.12), r=.21); shape([(-.2, .2, 0), (.24, .2, 0), (-.2, -.36, 0)], .34, TEAL, (-.5, -.16, -.62), b=.05)
    for x in (-.56, -.2, .16): ball(.115, WHITE, (x, -.4, -.12), (1, .7, 1))
def person(x, y, z, k, hat, skin, hair):
    a = lambda dx, dy, dz: (x+dx*k, y+dy*k, z+dz*k)
    ball(.56*k, skin, a(0, 0, 0), (1, .92, .96)); ball(.585*k, hair, a(0, .1, .04), (1, .92, .98)); ball(.6*k, hat, a(0, .04, .22), (1, .98, .88))
    o = ring(.52*k, .14*k, WHITE, a(0, .03, .2), (8, 0, 0)); ball(.17*k, WHITE, a(0, .05, .82))
    for s in (-1, 1): ball(.075*k, "#1d1517", a(s*.2, -.5, -.09), (1, .6, 1.35)); ball(.024*k, WHITE, a(s*.2+.025, -.555, -.045)); ball(.085*k, "#ff9d92", a(s*.34, -.42, -.22), (1, .4, .62))
    tube([a(-.08, -.515, -.24), a(0, -.525, -.275), a(.08, -.515, -.24)], .017*k, "#7a2f2a")
def friends():
    person(.42, .3, .16, .98, GOLD, "#8a5a3c", "#2b1c16"); person(-.36, -.3, -.22, 1.12, BLUE, "#f0c0a0", "#8c4a2c")
def club():
    cyl(.075, 2.1, STEEL, (-.72, 0, -.02), (0, 0, 0), b=.03, metal=True); ball(.15, GOLD, (-.72, 0, 1.06)); cyl(.42, .16, WHITE, (-.72, 0, -1.0), (0, 0, 0), b=.07)
    bm = bmesh.new(); n = 40; f = lambda i, j: (-.66+1.62*i/n, .15*math.sin(i/n*5.6)*(.25+i/n), .92-1.12*j/10+.05*math.sin(i/n*5.6))
    v = [[bm.verts.new(f(i, j)) for j in range(11)] for i in range(n+1)]
    for i in range(n):
        for j in range(10): bm.faces.new((v[i][j], v[i+1][j], v[i+1][j+1], v[i][j+1]))
    o = put(bm, PURPLE); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .15; s.offset = 0; b = o.modifiers.new("b", "BEVEL"); b.width = .06; b.segments = 5; b.angle_limit = math.radians(50)
    shape(star(.33), .16, GOLD, (.12, -.09, .37), (0, 4, -8), b=.045)
def trophies():
    p = [(0, -.32), (.2, -.3), (.42, -.1), (.58, .28), (.64, .92), (.56, .92), (.5, .3), (0, .1)]
    bm = bmesh.new(); vs = [bm.verts.new((x, 0, z)) for x, z in p]; es = [bm.edges.new((vs[i], vs[i+1])) for i in range(len(vs)-1)]
    bmesh.ops.spin(bm, geom=vs+es, axis=(0, 0, 1), cent=(0, 0, 0), dvec=(0, 0, 0), angle=2*math.pi, steps=72); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(bm, GOLD, bevel=.03)
    for s in (-1, 1): tube([(s*.56, 0, .74), (s*.98, 0, .7), (s*.92, 0, .22), (s*.46, 0, .04)], .085, GOLD)
    cyl(.13, .42, "#f0ae22", (0, 0, -.45), (0, 0, 0), b=.03); cyl(.36, .16, GOLD, (0, 0, -.62), (0, 0, 0), b=.07); box(.98, .8, .32, PURPLE, (0, 0, -.84), r=.1); shape(star(.24), .14, WHITE, (0, -.58, .42), b=.035)
def explore():
    ring(.82, .15, BLUE); cyl(.8, .22, WHITE, (0, .03, 0), b=.04)
    for a in range(0, 360, 90): ball(.06, "#9fb0cf", (.58*math.cos(math.radians(a)), -.12, .58*math.sin(math.radians(a))))
    for s, c in ((1, RED), (-1, SKY)): shape([(-.17, 0, 0), (.17, 0, 0), (0, .58*s, 0)][::s], .14, c, (0, -.17, 0), (0, 38, 0), b=.035)
    ball(.1, WHITE, (0, -.27, 0)); ring(.15, .055, BLUE, (0, 0, 1.08))
def journal():
    box(1.34, .3, 1.66, CREAM, (.04, 0, 0), r=.08); box(1.4, .1, 1.74, PURPLE, (0, -.17, 0), r=.049); box(1.4, .1, 1.74, "#6440c8", (0, .17, 0), r=.049); box(.15, .42, 1.74, "#6440c8", (-.66, 0, 0), r=.07)
    box(.74, .06, .42, CREAM, (.06, -.23, .4), r=.028); box(.42, .05, .08, "#b9a6ef", (.06, -.27, .46), r=.02); box(.28, .05, .08, "#b9a6ef", (.0, -.27, .32), r=.02)
    r = (0, 40, 0); d = Vector((math.sin(math.radians(40)), 0, math.cos(math.radians(40)))); c0 = Vector((.52, -.38, -.34))
    cyl(.11, 1.0, GOLD, c0, r, b=.02); cyl(.112, .2, PINK, c0+d*.6, r, b=.05); cyl(.012, .24, CREAM, c0-d*.62, r, r2=.11, b=0); ball(.035, INK, c0-d*.72)
def programs():
    box(1.9, .24, 1.36, WHITE, (0, .1, -.1), r=.115); box(1.66, .1, 1.12, "#dbeaff", (0, -.02, -.1), r=.049)
    tube([(-.62, -.13, -.42), (-.5, -.13, .1), (-.12, -.13, .12), (-.1, -.13, -.32), (.24, -.13, -.44), (.36, -.13, .0), (.62, -.13, .2)], .065, PINK)
    ball(.12, WHITE, (-.62, -.14, -.42)); ball(.075, PINK, (-.62, -.24, -.42)); shape(star(.27), .2, GOLD, (.62, -.2, .26), b=.05)
    for x in (-.5, .5): cyl(.07, .3, STEEL, (x, .05, .66), (0, 0, 0), b=.02, metal=True)
def wardrobe():
    p = [(-.3, .78), (-.62, .68), (-1.02, .3), (-.78, 0), (-.56, .14), (-.56, -.84), (.56, -.84), (.56, .14), (.78, 0), (1.02, .3), (.62, .68), (.3, .78), (0, .58)]
    shape([(x, z, 0) if abs(x) > .5 else (x, z) for x, z in p], .5, PURPLE, b=.14); shape(star(.28), .14, GOLD, (0, -.27, .08), b=.04); box(1.1, .5, .16, "#9a78f5", (0, 0, -.78), r=.07)
def shops():
    box(1.6, .9, 1.1, CREAM, (0, .1, -.36), r=.08); box(.46, .12, .74, BLUE, (.4, -.36, -.5), r=.05); box(.66, .12, .5, SKY, (-.3, -.36, -.36), r=.05); box(1.86, 1.2, .14, WHITE, (0, 0, -.92), r=.069)
    for i in range(5): box(.37, .66, .3, RED if i % 2 == 0 else WHITE, (-.72+i*.36, -.32, .3), (24, 0, 0), r=.1)
    box(1.7, .9, .24, RED, (0, .12, .5), r=.1)

def pond():
    cyl(1.06, .24, WHITE, (0, 0, -.62), (0, 0, 0), b=.11); cyl(.84, .26, SKY, (.04, -.04, -.6), (0, 0, 0), b=.03)
    for r0, z in ((.44, -.14), (.35, .18), (.25, .46)): cyl(r0, .42, "#1f9a7a", (-.52, .42, z), (0, 0, 0), r2=.03, b=.03); cyl(r0*.62, .24, WHITE, (-.52, .42, z+.115), (0, 0, 0), r2=.03, b=.02)
    cyl(.09, .3, BROWN, (-.52, .42, -.42), (0, 0, 0))
    ball(.34, WHITE, (.4, .12, -.26)); ball(.25, WHITE, (.4, .1, .2)); ring(.2, .07, RED, (.4, .1, .02), (0, 0, 0)); cyl(.05, .2, ORANGE, (.4, -.22, .2), (90, 0, 0), r2=.01, b=0)
    for s in (-1, 1): ball(.034, INK, (.4+s*.09, -.12, .28))
    cyl(.24, .05, INK, (.4, .1, .4), (0, 0, 0), b=.02); cyl(.16, .24, INK, (.4, .1, .52), (0, 0, 0), b=.03)
    tube([(-.42, -.52, -.465), (-.1, -.68, -.465), (.3, -.5, -.465)], .022, WHITE)
def learn():
    box(.98, .98, .5, "#2f3f8f", (0, .02, -.22), (0, 0, 45), r=.2); box(1.5, 1.5, .13, BLUE, (0, 0, .12), (0, 0, 45), r=.06); ball(.09, GOLD, (0, 0, .22), (1, 1, .6))
    tube([(0, 0, .2), (.42, -.4, .22), (.62, -.6, .12), (.64, -.66, -.42)], .038, GOLD); cyl(.05, .4, GOLD, (.64, -.66, -.6), (0, 0, 0), r2=.13, b=.02); ball(.09, GOLD, (.64, -.66, -.4))
def privacy():
    p = lambda k: [(0, .98*k), (.38*k, .8*k), (.8*k, .72*k), (.76*k, 0), (.44*k, -.62*k), (0, -.98*k), (-.44*k, -.62*k), (-.76*k, 0), (-.8*k, .72*k), (-.38*k, .8*k)]
    shape(p(1), .42, BLUE, b=.12); shape(p(.76), .14, SKY, (0, -.2, .02), b=.05); tube([(-.27, -.33, .02), (-.07, -.33, -.2), (.3, -.33, .27)], .08, WHITE)
def account():
    person(0, 0, -.12, 1.5, PURPLE, "#e8b48f", "#4a2c1d")
def skill():
    for s in (-1, 1): box(.42, .1, .95, PINK if s < 0 else "#ff8fb4", (s*.3, .16, .56), (0, s*-22, 0), r=.045)
    cyl(.7, .24, GOLD, (0, 0, -.3), b=.08, metal=False); cyl(.54, .1, "#ffdb7a", (0, -.12, -.3), b=.03); shape(star(.4), .16, WHITE, (0, -.2, -.3), b=.05)
def bake():
    cyl(.5, .78, PINK, (0, 0, -.55), (0, 0, 0), r2=.72, b=.06)
    for i in range(14): x = i/14*2*math.pi; box(.075, .05, .74, "#ffb3cb", (.615*math.cos(x), .615*math.sin(x), -.55), (15.5, 0, math.degrees(x)+90), r=.02)
    for R, r, z in ((.52, .27, -.06), (.36, .25, .24), (.18, .22, .5)): ring(R, r, CREAM, (0, 0, z), (0, 0, 0)); ball(R, CREAM, (0, 0, z), (1, 1, .5))
    ball(.2, RED, (0, 0, .82)); tube([(0, 0, .96), (.05, 0, 1.08), (.16, 0, 1.16)], .025, "#1f9a7a")
    for a, R, r, z, c, t in ((-100, .52, .27, -.06, BLUE, 30), (-62, .52, .27, -.02, GOLD, -40), (-128, .52, .27, -.02, TEAL, 70), (-84, .36, .25, .28, GOLD, 60), (-52, .36, .25, .26, BLUE, 10), (-118, .36, .25, .26, PINK, -30)):
        x = math.radians(a); box(.15, .07, .07, c, ((R+r)*math.cos(x), (R+r)*math.sin(x), z), (0, t, a+90), r=.03)
def cool():
    for a in (0, 60, 120): box(1.9, .24, .2, SKY, (0, 0, 0), (0, a+30, 0), r=.09)
    for a in range(0, 360, 60):
        t = math.radians(a+30); c, d = math.cos(t), math.sin(t)
        for s in (-1, 1): box(.42, .22, .15, "#5a9cff", (.68*c+.13*math.cos(t+s*1.05), 0, .68*d+.13*math.sin(t+s*1.05)), (0, -(a+30)-s*60, 0), r=.07)
    ball(.2, WHITE, (0, -.06, 0))
def soft_star(R, r=.56):
    p = []
    for i in range(5):
        a = i*2*math.pi/5
        for d, k in ((-.085, .955), (.085, .955)): p.append((R*k*math.sin(a+d), R*k*math.cos(a+d)))
        p.append((R*r*math.sin(a+math.pi/5), R*r*math.cos(a+math.pi/5), 0))
    return p
def medal_star(): shape(soft_star(1.05), .46, GOLD, b=.13); shape(soft_star(.66), .1, "#ffe08a", (0, -.22, 0), b=.04)
def bell():
    p = [(0, .74), (.2, .72), (.4, .52), (.5, .1), (.58, -.3), (.82, -.56), (.8, -.68), (0, -.68)]
    bm = bmesh.new(); vs = [bm.verts.new((x, 0, z)) for x, z in p]; es = [bm.edges.new((vs[i], vs[i+1])) for i in range(len(vs)-1)]
    bmesh.ops.spin(bm, geom=vs+es, axis=(0, 0, 1), cent=(0, 0, 0), dvec=(0, 0, 0), angle=2*math.pi, steps=72); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(bm, GOLD, smooth=2)
    ring(.17, .07, "#f0ae22", (0, 0, .86)); ball(.21, "#f0ae22", (0, -.04, -.78)); ring(.74, .055, "#ffdb7a", (0, 0, -.54), (0, 0, 0))
def heart(): shape([(0, .5, 0), (.34, .84), (.8, .74), (.94, .3), (.62, -.3), (.1, -.8), (-.1, -.8), (-.62, -.3), (-.94, .3), (-.8, .74), (-.34, .84)], .56, "#ff5f86", b=.2); ball(.15, "#ffc2d2", (-.5, -.27, .46), (1.2, .35, .8), (0, 35, 0))

ALL = {k: globals()[k] for k in "ice calendar pond rinkmap passport skates practice sessions warmup jumplab music coach home messages friends club trophies explore journal programs wardrobe shops learn privacy account skill bake cool bell heart".split()} | {"star": medal_star}
TILT = {"skates": -16, "home": 30, "coach": -14, "jumplab": 16, "music": 10, "friends": 0, "trophies": 8, "rinkmap": 0, "warmup": 10, "club": 8, "account": 0, "learn": 0, "skill": 12, "bake": 0, "cool": 14, "star": 14, "bell": -10, "heart": 14, "privacy": 16}

def stage():
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 40; s.cycles.use_denoising = True; s.render.film_transparent = True
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices(); [setattr(d, "use", True) for d in pr.devices]; s.cycles.device = "GPU"
    except Exception: pass
    s.render.resolution_x = s.render.resolution_y = int(size); s.view_settings.view_transform = "Standard"; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = lin("#dfe6ff"); w.node_tree.nodes["Background"].inputs[1].default_value = .62
    for at, e, sz, c in (((-3.2, -4.2, 5.2), 330, 3.2, "#fff6ea"), ((4.4, -3, 1.6), 90, 3.5, "#d8e4ff"), ((1.5, 4, 4.5), 190, 3, "#ffffff")):
        l = bpy.data.lights.new("l", "AREA"); l.energy = e; l.size = sz; l.color = lin(c)[:3]; o = bpy.data.objects.new("l", l); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()
    c = bpy.data.cameras.new("c"); c.lens = 85; o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o); o.location = (0, -7.4, 2.05); o.rotation_euler = (Vector((0, 0, .02))-o.location).to_track_quat("-Z", "Y").to_euler(); s.camera = o

for name in only or ALL:
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); stage(); before = set(bpy.data.objects); ALL[name]()
    g = bpy.data.objects.new("g", None); bpy.context.collection.objects.link(g); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before-{g}: m = o.matrix_world.copy(); o.parent = g; o.matrix_world = m
    g.rotation_euler = (0, 0, math.radians(TILT.get(name, 22))); bpy.context.scene.render.filepath = f"{out}/{name}.png"; bpy.ops.render.render(write_still=True)
