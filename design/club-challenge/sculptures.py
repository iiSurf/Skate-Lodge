"""The week's prize for the club challenge: ice sculptures, and the block they're carved out of (a drawing, 2026-12-25). Our own
shapes. Run: Blender -b -P sculptures.py -- outdir size name[:left[:gold]] ...   left: how much of the block is still there, 0 to 1."""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector
out, size, *want = sys.argv[sys.argv.index("--") + 1:]
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../icons3d/icons.py")).read().split("\nfor name in only or ALL:")[0]
exec(compile(src, "icons", "exec"))

def limb(pts, radii, steps=26):
    """A soft tapered shape along a curve: balls close together, joined later."""
    P = [Vector(p) for p in pts]; n = len(P)-1
    for k in range(steps*n+1):
        t = k/steps; i = min(int(t), n-1); u = t-i; a, b, c, d = P[max(i-1, 0)], P[i], P[i+1], P[min(i+2, n)]
        q = .5*((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radii[i]+(radii[i+1]-radii[i])*u); put(bm, WHITE, q)

def swan():
    ball(.62, WHITE, (.12, 0, -.38), (1.32, .82, .68)); limb([(.6, 0, -.3), (.98, 0, -.05), (1.18, 0, .2)], [.3, .17, .05])
    limb([(-.45, 0, -.35), (-.86, 0, -.02), (-.72, 0, .4), (-.46, 0, .72), (-.62, 0, .98), (-.82, 0, .9)], [.34, .2, .145, .125, .14, .15]); limb([(-.9, 0, .88), (-1.16, 0, .74)], [.09, .035])
    for s in (-1, 1):
        for i, (x, z) in enumerate(((.98, .34), (.82, .58), (.56, .76), (.26, .82))): limb([(-.2+.04*i, s*.4, -.3), (.22-.05*i, s*(.56+.02*i), .05+.05*i), (x, s*(.42+.05*i), z)], [.2, .19, .05])
def bear():
    ball(.62, WHITE, (0, 0, -.32), (1, .86, .98)); ball(.46, WHITE, (0, -.12, .5), (1.05, .95, .92)); ball(.2, WHITE, (0, -.52, .4), (1.05, .8, .8)); ball(.07, WHITE, (0, -.68, .46))
    for s in (-1, 1):
        ball(.17, WHITE, (s*.36, -.05, .88), (1, .6, 1)); limb([(s*.42, -.2, .02), (s*.55, -.5, -.22), (s*.3, -.68, -.36)], [.2, .18, .15]); limb([(s*.38, -.2, -.72), (s*.52, -.62, -.78), (s*.55, -.78, -.66)], [.26, .22, .19])
    ball(.05, WHITE, (-.16, -.56, .62)); ball(.05, WHITE, (.16, -.56, .62))
def orca():
    limb([(.98, 0, -.7), (.62, 0, .1), (0, 0, .52), (-.6, 0, .48), (-.98, 0, .24)], [.09, .27, .42, .36, .14]); limb([(.02, 0, .8), (.2, 0, 1.12), (.42, 0, 1.24)], [.2, .1, .04])
    for s in (-1, 1): limb([(-.35, s*.3, .28), (-.3, s*.62, -.05), (-.1, s*.72, -.3)], [.16, .13, .05]); limb([(.98, 0, -.68), (1.12, s*.28, -.82), (1.3, s*.46, -.74)], [.1, .1, .04])
    for a in range(0, 360, 30):
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a)); h = .3+.14*math.sin(a*.7); limb([(.86+.3*c, .3*d, -.98), (.86+.44*c, .44*d, -.98+h*.7), (.86+.62*c, .6*d, -.98+h)], [.17, .1, .05], 12)
    ball(.5, WHITE, (.86, 0, -1.0), (1.2, 1.1, .34))
def lodge(): home()
def skate(): skates()
def flake(): cool()
MAKE = {k: globals()[k] for k in "swan bear orca lodge skate flake".split()}
TURN = {"swan": 24, "bear": 18, "orca": 20, "lodge": 30, "skate": -18, "flake": 16}

def ice_mat(gold=False):
    m = bpy.data.materials.new("ice"); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    lw = N.new("ShaderNodeLayerWeight"); lw.inputs[0].default_value = .42; r = N.new("ShaderNodeValToRGB"); L.new(lw.outputs["Facing"], r.inputs[0])
    stops = ((0, "#f3a712"), (.55, "#ffcf52"), (1, "#fff3c0")) if gold else ((0, "#7cc3f8"), (.42, "#c4e6ff"), (.8, "#ffffff"))
    r.color_ramp.elements[0].color = lin(stops[0][1]); r.color_ramp.elements[1].color = lin(stops[2][1]); r.color_ramp.elements[1].position = stops[2][0]; e = r.color_ramp.elements.new(stops[1][0]); e.color = lin(stops[1][1])
    L.new(r.outputs[0], b.inputs["Base Color"]); L.new(r.outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = .16 if gold else .26
    b.inputs["Roughness"].default_value = .2; b.inputs["Metallic"].default_value = .55 if gold else 0; b.inputs["Coat Weight"].default_value = 1; b.inputs["Coat Roughness"].default_value = .04
    if not gold: b.inputs["Transmission Weight"].default_value = .28; b.inputs["IOR"].default_value = 1.2
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 5; u = N.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .1; L.new(n.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"]); return m
def block_mat():
    """Clouded ice you can half see through: clearer in the middle, white at its edges."""
    m = bpy.data.materials.new("block"); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = next(n for n in N if n.type == "BSDF_PRINCIPLED"); o = next(n for n in N if n.type == "OUTPUT_MATERIAL")
    b.inputs["Base Color"].default_value = lin("#cfeaff"); b.inputs["Emission Color"].default_value = lin("#9fd2ff"); b.inputs["Emission Strength"].default_value = .22; b.inputs["Roughness"].default_value = .16; b.inputs["Coat Weight"].default_value = 1
    tr = N.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value = lin("#d3ecff"); mx = N.new("ShaderNodeMixShader"); lw = N.new("ShaderNodeLayerWeight"); lw.inputs[0].default_value = .35
    ns = N.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 2.2; ns.inputs["Detail"].default_value = 6; mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = .35; mr.inputs[2].default_value = .75; mr.inputs[3].default_value = .2; mr.inputs[4].default_value = .5
    ad = N.new("ShaderNodeMath"); ad.operation = "ADD"; ad.use_clamp = True; L.new(ns.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], ad.inputs[0]); L.new(lw.outputs["Facing"], ad.inputs[1])
    L.new(ad.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(b.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
    u = N.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .25; L.new(ns.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"]); return m

for spec in want:
    name, left, kind = (spec.split(":")+["0", ""])[:3] if spec.count(":") < 2 else spec.split(":"); left = float(left or 0)
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); stage(); before = set(bpy.data.objects); MAKE[name](); bpy.context.view_layer.update()
    mine = [o for o in bpy.data.objects if o not in before]
    for o in mine: o.select_set(True)
    bpy.context.view_layer.objects.active = mine[0]; bpy.ops.object.convert(target="MESH"); bpy.ops.object.join(); s = bpy.context.view_layer.objects.active; s.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = s.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = .022; r.use_smooth_shade = True; sm = s.modifiers.new("sm", "SMOOTH"); sm.factor = .5; sm.iterations = 9 if name in ("swan", "bear", "orca") else 2
    s.data.materials.clear(); s.data.materials.append(ice_mat(kind == "gold")); s.rotation_euler[2] = math.radians(TURN[name]); bpy.context.view_layer.update()
    ev = s.evaluated_get(bpy.context.evaluated_depsgraph_get()); bb = [ev.matrix_world @ Vector(c) for c in ev.bound_box]; lo = min(v.z for v in bb); hi = max(v.z for v in bb)
    k = 1.9/(hi-lo); s.scale = (k, k, k); s.location.z = -.95-lo*k
    cyl(1.42, .3, WHITE, (0, 0, -1.08), (0, 0, 0), b=.13); cyl(1.22, .12, "#dbe9fb", (0, 0, -.93), (0, 0, 0), b=.05)
    if left:
        random.seed(4); h = 2.05*left; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(2.42, 1.56, h), verts=bm.verts)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
        for v in bm.verts:
            if v.co.z > h/2-.001: v.co.z += random.uniform(-.09, .07) if left < .99 else random.uniform(-.03, .03)
            v.co += Vector((random.uniform(-.022, .022), random.uniform(-.022, .022), 0))
        b = put(bm, SKY, (0, 0, -.9+h/2), (0, 0, 14), bevel=.05); b.data.materials.clear(); b.data.materials.append(block_mat())
        for p in b.data.polygons: p.use_smooth = False
        cm = mat(SKY); cm = ice_mat()
        for i in range(16 if left < .99 else 0):
            a = random.uniform(math.pi*1.02, math.pi*1.98); d = random.uniform(1.12, 1.34); c = box(*[random.uniform(.06, .17) for _ in range(3)], WHITE, (d*math.cos(a), d*math.sin(a)*.98, -.86), [random.uniform(0, 90) for _ in range(3)], r=.02); c.data.materials.clear(); c.data.materials.append(cm)
    c = bpy.context.scene.camera; c.location = (0, -9.2, 1.5); c.rotation_euler = (Vector((0, 0, -.1))-c.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.cycles.samples = 48; bpy.context.scene.cycles.transparent_max_bounces = 16
    bpy.context.scene.render.filepath = f"{out}/{name}{'-'+str(round(left*100)) if left else ''}{'-gold' if kind == 'gold' else ''}.png"; bpy.ops.render.render(write_still=True)
