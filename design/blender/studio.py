"""Puts skaters in Blender: meshes, how each point follows the joints, colours, light, and pictures."""
import bpy, bmesh, numpy as np, math
from mathutils import Matrix
from rig import joints, BIND, SIDES, HELP

W = lambda X: np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1)  # the app's space (y up) to Blender's (z up)
CORE = ["hips", "torso", "neck", "head"] + [n+k for n in "lr" for k in ("ua", "fa", "hand", "th", "shn", "ft")]
BONES = CORE + [c+"H" for c in HELP]


def share(A):
    """Where a joint and its parent both pull, most of it goes to the halfway joint between them."""
    A = A.copy()
    for c, p in HELP.items():
        i, j, k = BONES.index(p), BONES.index(c), BONES.index(c+"H")
        m = np.minimum(A[:, i], A[:, j]) * .9
        A[:, i] -= m; A[:, j] -= m; A[:, k] += 2*m
    return A


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c] + [1]


def material(name, colour, rough=.6, metal=0, sss=0, sheen=0, alpha=None, emit=False, coat=0):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = lin(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (.018, .007, .004); b.inputs["Subsurface Scale"].default_value = 1
    if sheen: b.inputs["Sheen Weight"].default_value = sheen
    if coat: b.inputs["Coat Weight"].default_value = coat
    if alpha is not None:
        m.surface_render_method = "BLENDED"
        if alpha == "point":
            a = m.node_tree.nodes.new("ShaderNodeAttribute"); a.attribute_name = "fade"
            m.node_tree.links.new(a.outputs["Fac"], b.inputs["Alpha"])
        else: b.inputs["Alpha"].default_value = alpha
    return m


def materials(o):
    k = o["name"]
    M = dict(skin=material(k+"skin", o["skin"], .52, sss=.35), top=material(k+"top", o["top"], .72, sheen=.25), legs=material(k+"legs", o["legs"], .74, sheen=.2),
             hair=material(k+"hair", o["hair"], .56), accent=material(k+"accent", o["accent"], .5, sheen=.2), eye=material(k+"eye", "#1d1517", .9), iris=material(k+"iris", o["iris"], .9),
             white=material(k+"white", "#ffffff", .3), brow=material(k+"brow", o["brow"], .7), blush=material(k+"blush", o["blush"], .6, alpha="point"), mouth=material(k+"mouth", o["mouth"], .5),
             boot=material(k+"boot", o["skates"], .30, coat=.3), sole=material(k+"sole", "#3a2a22", .45), lace=material(k+"lace", o["lace"], .8), steel=material(k+"steel", "#c9d1da", .25, .9),
             blade=material(k+"blade", "#aeb9c6", .34, .85), zip=material(k+"zip", o.get("zip", "#e8edf2"), .4, .3))
    for n, c in (("skirt", "skirt"), ("toque", "toque"), ("pompom", "pompom"), ("gloves", "gloves")):
        if o.get(c): M[n] = material(k+n, o[c], .85, sheen=.3)
    if o.get("skirt"): M["sheer"] = material(k+"sheer", o["sheer"], .5, alpha=.38)
    return M


def mesh(name, X, F, m):
    me = bpy.data.meshes.new(name)
    me.from_pydata(W(np.asarray(X)).tolist(), [], [list(dict.fromkeys(f)) for f in np.asarray(F).tolist()])
    me.update(); me.shade_smooth()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if m: me.materials.append(m)
    return ob


def mblade(name, M, side, m):
    """The blade: a rocker-curved runner with toe picks, posts with windows, and two plates."""
    rock = lambda u: -0.19 + 0.75*(u - 0.04)**2
    us = np.arange(-.128, .191, .006)
    t = rock(.19); r = lambda u: rock(u) + .013
    pick = [(.197, t+.004), (.194, t+.009), (.203, t+.013), (.199, t+.019), (.208, t+.024), (.203, t+.030), (.211, t+.036), (.204, t+.044)]
    frame = [(.196, -.137), (.040, -.137), (.032, -.146), (.024, r(.02)+.012), (.004, r(0)+.004), (-.012, r(-.012)+.010), (-.020, -.156), (-.078, -.156), (-.098, r(-.098)+.006), (-.128, r(-.128)+.001)]
    outer = [(u, rock(u)) for u in us] + pick + frame
    holes = [[(.066, r(.066)+.006), (.168, r(.168)+.008), (.150, -.146), (.074, -.146)], [(-.066, r(-.066)+.006), (-.026, r(-.026)+.006), (-.030, -.163), (-.062, -.163)]]
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = .0019; cu.bevel_depth = .0005; cu.bevel_resolution = 1
    for pts in [outer] + holes:
        s = cu.splines.new("POLY"); s.points.add(len(pts)-1); s.use_cyclic_u = True
        for p, (u, v) in zip(s.points, pts): p.co = (u, v, 0, 1)
    tmp = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(tmp); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    co = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    X = np.stack([co[:, 2], co[:, 1], co[:, 0]], 1); F = [list(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(tmp)
    a = np.linspace(0, 2*np.pi, 28, endpoint=False)
    for z0, z1, v, w in ((.036, .186, -.1365, .029), (-.076, -.010, -.1545, .025)):  # the plates
        b = len(X); c, h = (z0+z1)/2, (z1-z0)/2
        ring = np.stack([np.sign(np.cos(a))*np.abs(np.cos(a))**.7*w, np.full(28, v), c + np.sign(np.sin(a))*np.abs(np.sin(a))**.7*h], 1)
        X = np.concatenate([X, ring, ring + (0, .004, 0)])
        F += [list(range(b, b+28)), list(range(b+55, b+27, -1))] + [[b+i, b+28+i, b+28+(i+1) % 28, b+(i+1) % 28] for i in range(28)]
    X = X @ M[:3, :3].T + M[:3, 3]
    mm = bpy.data.meshes.new(name); mm.from_pydata(W(X).tolist(), [], F); mm.update()
    bm = bmesh.new(); bm.from_mesh(mm); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(mm); bm.free()
    ob = bpy.data.objects.new(name, mm); bpy.context.scene.collection.objects.link(ob); mm.materials.append(m)
    return ob, X


def armature(sk):
    """The joints as Blender bones, in the sculpting pose."""
    J = sk.J
    ad = bpy.data.armatures.new("bones"); ob = bpy.data.objects.new("bones", ad); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode="EDIT")
    at = lambda M, p=(0, 0, 0): W((M @ np.append(p, 1.))[None, :3])[0]
    ends = dict(hips=((0, -.07, 0), (0, .04, 0)), torso=((0, 0, 0), (0, .48, 0)), neck=((0, 0, 0), (0, sk.b["neck"], .01)), head=((0, 0, 0), (0, .14, 0)))
    for n, _ in SIDES:
        ends.update({n+"ua": ((0, 0, 0), (0, -.27*sk.c["arms"], 0)), n+"fa": ((0, 0, 0), (0, -.245*sk.c["arms"], 0)), n+"hand": ((0, 0, 0), (0, -.09, 0)), n+"th": ((0, 0, 0), (0, -.43*sk.c["legs"], 0)), n+"shn": ((0, 0, 0), (0, -.33*sk.c["legs"], 0)), n+"ft": ((0, 0, 0), (0, -.10, .08))})
    par = dict(torso="hips", neck="torso", head="neck")
    for n in "lr": par.update({n+"ua": "torso", n+"fa": n+"ua", n+"hand": n+"fa", n+"th": "hips", n+"shn": n+"th", n+"ft": n+"shn"})
    for b in CORE:
        e = ad.edit_bones.new(b); e.head, e.tail = at(J[b], ends[b][0]), at(J[b], ends[b][1])
        if b in par: e.parent = ad.edit_bones[par[b]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def weights(sk):
    """How much each joint moves each point of the body: Blender's heat method, then softened so bends stay round."""
    X, F = sk.base
    ob, arm = mesh("base", X, F, None), armature(sk)
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    names = {g.index: g.name for g in ob.vertex_groups}
    A = np.zeros((len(X), len(BONES)))
    for v in ob.data.vertices:
        for g in v.groups: A[v.index, BONES.index(names[g.group])] = g.weight
    empty = A.sum(1) < 1e-4
    print("points no bone reached:", int(empty.sum()), "of", len(X))
    F = np.asarray(F); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    cnt = np.bincount(e[:, 0], minlength=len(X))[:, None]
    A[empty, 0] = 1; A /= A.sum(1, keepdims=True)
    for _ in range(9):
        B = np.zeros_like(A)
        for j in range(A.shape[1]): B[:, j] = np.bincount(e[:, 0], A[e[:, 1], j], minlength=len(X))
        A = .4*A + .6*B/np.maximum(cnt, 1)
    for n in "lr":  # the wrist stays straight, as in the app
        A[:, BONES.index(n+"fa")] += A[:, BONES.index(n+"hand")]; A[:, BONES.index(n+"hand")] = 0
    bpy.data.objects.remove(ob); bpy.data.objects.remove(arm)
    return X, A


def follow(sk, base, P):
    from mathutils.kdtree import KDTree
    X, A = base
    if not hasattr(sk, "kd"):
        sk.kd = KDTree(len(X))
        for i, x in enumerate(X): sk.kd.insert(x, i)
        sk.kd.balance()
    out = np.zeros((len(P), A.shape[1]))
    for i, p in enumerate(P):
        for _, j, d in sk.kd.find_n(p, 4): out[i] += A[j] / (d + .002)
    return out / out.sum(1, keepdims=True)


class Model:
    """A skater ready to pose: each part's points and what they follow."""
    def __init__(self, sk):
        self.sk, base = sk, weights(sk)
        self.parts = []
        for p in sk.parts:
            if "blade" in p:
                self.parts.append(p); continue
            X = p["X"]
            if p["rigid"]:
                A = np.zeros((len(X), len(BONES))); A[:, BONES.index(p["rigid"])] = 1
            else:
                A = follow(sk, base, X)
                F = np.asarray(p["F"]); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]])
                n = np.maximum(np.bincount(e[:, 0], minlength=len(X)), 1)[:, None]
                for _ in range(10):  # soften over the garment's own surface, so no edge is ragged
                    A = .4*A + .6*np.stack([np.bincount(e[:, 0], A[e[:, 1], j], minlength=len(X)) for j in range(len(BONES))], 1)/n
                A /= A.sum(1, keepdims=True)
                if p["name"] == "face":  # the head itself is one solid piece; only the neck bends
                    y = (X @ np.linalg.inv(sk.J["head"])[:3, :3].T + np.linalg.inv(sk.J["head"])[:3, 3])
                    y = y * 1.1 / sk.hs
                    h = np.clip((y[:, 1] + .100) / .035, 0, 1); front = np.clip((y[:, 2] + .01)/.04, 0, 1); h = np.maximum(h, front*np.clip((y[:, 1] + .160)/.03, 0, 1))
                    H = np.zeros_like(A); H[:, BONES.index("head")] = 1
                    A = A*(1 - h[:, None]) + H*h[:, None]
                if p["name"] in ("top", "zip") and sk.o["top_style"] != "dress":  # a hem hangs from the hips and is only nudged by the legs
                    for b in ("lth", "rth"):
                        k = BONES.index(b); much = .0 if sk.plush else .7  # a knitted band hugs the hips and goes with them
                        A[:, 0] += A[:, k]*much; A[:, k] *= 1 - much
                if p.get("skirt") is not None:  # the skirt hangs from the hips and is lifted by each thigh
                    t = p["skirt"]; A0, A = A, np.zeros_like(A)
                    side = np.tanh(X[:, 0]/.05); w = .80*t**.7
                    A[:, BONES.index("lth")] = w*(1+side)/2; A[:, BONES.index("rth")] = w*(1-side)/2; A[:, BONES.index("hips")] = 1 - w
                    k = np.clip(t/.45, 0, 1)[:, None]; A = A0*(1-k) + A*k  # at the waist it moves with the body, so no hip shows through
            self.parts.append(dict(p, A=A if p["rigid"] else share(A)))

    def put(self, q, M, at=(0, 0, 0), ry=0):
        """Place the skater in a pose q; M is its set of materials."""
        from rig import mat
        Q = joints(self.sk.b, q); place = mat(at, (0, ry, 0))
        T = np.stack([place @ Q[b] @ np.linalg.inv(self.sk.J[b]) for b in BONES])
        obs = []
        for p in self.parts:
            if "blade" in p:
                obs.append(mblade(p["name"], place @ Q[p["rigid"]], p["blade"][1], M["blade"])[0]); continue
            X = np.concatenate([p["X"], np.ones((len(p["X"]), 1))], 1)
            Y = np.einsum("nb,bij,nj->ni", p["A"], T, X)[:, :3]
            ob = mesh(p["name"], Y, p["F"], M[p["mat"]])
            if p.get("alpha") is not None:
                a = ob.data.attributes.new("fade", "FLOAT", "POINT"); a.data.foreach_set("value", np.asarray(p["alpha"], float))
            if p.get("thick"):
                s = ob.modifiers.new("thick", "SOLIDIFY"); s.thickness = p["thick"]
            obs.append(ob)
        return obs


def studio(w, h, back="#bcd3f0", ice="#c3daf2", engine="BLENDER_EEVEE", samples=64):
    sc = bpy.context.scene
    sc.render.engine = engine
    if engine == "BLENDER_EEVEE":
        sc.eevee.taa_render_samples = samples
        for k, v in (("use_raytracing", True), ("use_shadows", True), ("shadow_ray_count", 2), ("shadow_step_count", 8)):
            if hasattr(sc.eevee, k): setattr(sc.eevee, k, v)
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.view_settings.view_transform = "Standard"
    wd = bpy.data.worlds.new("w"); sc.world = wd
    try: wd.use_nodes = True
    except Exception: pass
    bg = next(n for n in wd.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = lin(back); bg.inputs[1].default_value = .55
    def area(loc, to, size, power, col):
        l = bpy.data.lights.new("a", "AREA"); l.size = size; l.energy = power; l.color = lin(col)[:3]
        o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = loc
        d = Matrix.Translation(loc).to_translation() - Matrix.Translation(to).to_translation(); o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    area((-2.4, -3.2, 3.4), (0, 0, 1.2), 1.7, 170, "#fff1e2")
    area((3.2, -2.6, 2.0), (0, 0, 1.1), 2.6, 34, "#d5e4ff")
    area((1.6, 2.2, 3.4), (0, 0, 1.4), 1.4, 95, "#e6f0ff")
    # One smooth floor that curves up into the background.
    ys = [-6, 2.2] + [2.2 + 1.6*math.sin(a) for a in np.linspace(.1, 1.57, 14)] + [3.8]
    zs = [0, 0] + [1.6 - 1.6*math.cos(a) for a in np.linspace(.1, 1.57, 14)] + [9]
    V = [(x, y, z) for y, z in zip(ys, zs) for x in (-40, 40)]
    me = bpy.data.meshes.new("floor"); me.from_pydata(V, [], [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(ys)-1)]); me.shade_smooth()
    f = bpy.data.objects.new("floor", me); sc.collection.objects.link(f); me.materials.append(material("ice", ice, .35))


def shoot(path, eye, to, lens=70):
    from mathutils import Vector
    sc = bpy.context.scene
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); sc.collection.objects.link(o); sc.camera = o
    c.lens = lens; e, t = Vector(W(np.array([eye], float))[0]), Vector(W(np.array([to], float))[0])
    o.location = e; o.rotation_euler = (e - t).to_track_quat("Z", "Y").to_euler()
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o)
