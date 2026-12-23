"""The pictures for the owner: three skaters together, and each in skating poses."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, studio as S, looks; from skater import Skater; from rig import poses
which, dest = sys.argv[sys.argv.index("--") + 1:][:2]
P = poses()
P["hello"] = dict(P["stand"], root={"y": 0}, torso=[.02, -.12, .03], head=[.02, .12, .10], rua=[-.35, 0, -1.75], rfa=[-1.0, 0, -.5], lua=[.10, 0, .30], lfa=[-.55])
P["easy"] = dict(P["stand"], torso=[.02, .16, -.03], head=[.02, .10, -.07], lua=[.15, 0, .42], lfa=[-1.15, 0, -.35], rua=[.12, 0, -.20], rfa=[-.30], lth=[-.10, 0, .10], lshn=[.16], lft=[-.06, .3])
P["lovely"] = dict(P["glideL"], torso=[.10, .22], head=[-.04, .10, .06], lua=[-.45, 0, 1.45], lfa=[-.25], rua=[-.05, 0, -1.05], rfa=[-.25], rth=[.62, 0, -.10], rshn=[.12], rft=[.55])
def one(who):
    m = S.Model(Skater(getattr(looks, who)).build()); return m, S.materials(m.sk.o)
S.clear()
if which == "HERO":
    S.studio(1640, 1000, samples=64)
    for who, pose, x, ry, z in (("NIA", "hello", -.98, .30, 0), ("LIA", "lovely", .02, .20, .15), ("KAI", "easy", 1.05, -.22, 0)):
        m, M = one(who); m.put(P[pose], M, at=(x, 0, z), ry=ry)
    S.shoot(dest + "/HERO.png", (0, 1.25, 6.6), (-.05, .98, 0), 57)
else:
    m, M = one(which); S.studio(620, 860, samples=48)
    views = dict(LIA=[("spiral", 1.45), ("layback", 1.2), ("sit", .8)], KAI=[("airIn", .3), ("land", .7)], NIA=[("lunge", 1.4), ("stand", 2.7)])[which]
    for pose, ry in views:
        obs = m.put(P[pose], M, ry=ry - P[pose].get("root", {}).get("ry", 0)); S.shoot(f"{dest}/F-{which}-{pose}.png", (.3, 1.25, 5.6), (0, .95, 0), 74)
        for o in obs: bpy.data.objects.remove(o)
    m.put(P["stand"], M, ry=.25); S.shoot(f"{dest}/F-{which}-face.png", (.1, 1.76, 1.75), (0, 1.66 if which != "NIA" else 1.70, 0), 72 if which != "NIA" else 64)
print("done", which)
