"""One strength of cute per run: the group, a face, and the lunge from the side and from behind."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, studio as S, looks; from skater import Skater; from rig import poses, lunge
q, dest, what = int(sys.argv[-3]), sys.argv[-2], sys.argv[-1]
P = poses(); S.clear()
P["easy"] = dict(P["stand"], torso=[.02, .16, -.03], head=[.02, .10, -.07], lua=[.15, 0, .42], lfa=[-1.0, 0, -.2], rua=[.12, 0, -.24], rfa=[-.30])
P["hello"] = dict(P["stand"], root={"y": 0}, torso=[.02, -.12, .03], head=[.02, .12, .10], rua=[-.35, 0, -1.75], rfa=[-1.0, 0, -.5], lua=[.10, 0, .34], lfa=[-.45])
P["lovely"] = dict(P["glideL"], torso=[.10, .22], head=[-.04, .10, .06], lua=[-.45, 0, 1.45], lfa=[-.25], rua=[-.05, 0, -1.05], rfa=[-.25], rth=[.62, 0, -.10], rshn=[.12], rft=[.40])
def one(who):
    m = S.Model(Skater(dict(getattr(looks, who), cute=q)).build()); return m, S.materials(m.sk.o)
if what == "group":
    S.studio(1200, 900, samples=48)
    for who, pose, x, ry, z in (("NIA", "hello", -.86, .30, 0), ("LIA", "lovely", .02, .20, .15), ("KAI", "easy", .98, -.22, 0)):
        m, M = one(who); m.put(P[pose], M, at=(x, 0, z), ry=ry)
    S.shoot(f"{dest}/C{q}-group.png", (0, 1.25, 6.6), (-.02, .98, 0), 66)
else:
    m, M = one(what); S.studio(600, 700, samples=48); top = m.sk.J["head"][1, 3] - .76*(1 - m.sk.c["legs"])
    obs = m.put(P["stand"], M, ry=.25); S.shoot(f"{dest}/C{q}-{what}-face.png", (.1, top + .08, 1.95), (0, top - .02, 0), 72)
    for o in obs: bpy.data.objects.remove(o)
    if what == "LIA": raise SystemExit
    m.put(lunge(P["lunge"], q), M, ry=1.4); S.shoot(f"{dest}/C{q}-{what}-lunge.png", (.3, .9, 5.0), (.0, .62, 0), 72)
    S.shoot(f"{dest}/C{q}-{what}-boot.png", (-1.05, .30, 1.6), (-.74, .10, .05), 74)
print("done")
