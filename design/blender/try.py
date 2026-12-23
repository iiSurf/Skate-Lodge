import sys, os, time; sys.path.insert(0, os.path.dirname(__file__))
import studio as S, looks, bpy; from skater import Skater; from rig import poses
who, dest, shots = sys.argv[sys.argv.index("--") + 1:][:3]
t = time.time(); S.clear(); sk = Skater(dict(getattr(looks, who), cute=1)).build(); P = poses(); m = S.Model(sk); M = S.materials(sk.o); print("built %.1fs" % (time.time()-t))
S.studio(620, 860, samples=32)
VIEWS = dict(front=((1.1, 1.25, 5.2), (0, .95, 0), 82), face=((.35, 1.78, 1.7), (0, 1.68, 0), 72), back=(2.75,), side=(1.45,), three=(.75,), wide=((2.6, 1.3, 5.2), (0, 1.0, 0), 58), skate=((1.1, .35, 1.2), (.05, .13, .05), 80), cuff=((-.3, .85, 1.1), (-.27, .93, .02), 95), boot=((1.3, .5, -.1), (.08, .16, .02), 95))
for s in shots.split(","):
    p, v = s.split(":"); V = VIEWS[v]; turn = len(V) == 1; obs = m.put(P[p], M, ry=(V[0] - P[p].get("root", {}).get("ry", 0)) if turn else 0); S.shoot("%s/%s-%s-%s.png" % (dest, who, p, v), *(((.3, 1.25, 5.6), (0, .95, 0), 76) if turn else V))
    for o in obs: bpy.data.objects.remove(o)
print("done %.1fs" % (time.time()-t))
