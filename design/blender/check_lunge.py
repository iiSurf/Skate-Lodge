"""How far each part of the skates is above the ice in the lunge, in cm, at every cuteness."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, studio as S, looks
from skater import Skater
from rig import joints, poses, lunge
q = poses()["lunge"]; S.clear()
for c in (0, 1, 2):
    sk = Skater(dict(looks.NIA, cute=c)); sk.skate("l", 1); sk.skate("r", -1); J = joints(sk.b, lunge(q, c))
    out = {}
    for p in sk.parts:
        M = J[p["rigid"]]
        X = S.mblade("b", M, p["blade"][1], None)[1] if "blade" in p else (np.c_[p["X"], np.ones(len(p["X"]))] @ (M @ np.linalg.inv(sk.J[p["rigid"]])).T)[:, :3]
        out[p["name"]] = round(float(X[:, 1].min()) * 100, 1)
    print("CHECK cute", c, {k: out[k] for k in ("blade.l", "boot.r", "sole.r", "laces.r", "blade.r")})
