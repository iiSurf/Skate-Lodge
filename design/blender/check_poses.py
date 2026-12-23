"""Every pose, at the chosen cuteness: is each skate where the pose means it to be? The old length of leg is the truth."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, studio as S, looks
from skater import Skater
from rig import joints, poses
S.clear(); sk = Skater(dict(looks.NIA, cute=1)); sk.skate("l", 1); sk.skate("r", -1)
full = dict(sk.b, legs=1); pts = {}
for p in sk.parts:
    X = S.mblade("b", np.eye(4), p["blade"][1], None)[1] if "blade" in p else (np.c_[p["X"], np.ones(len(p["X"]))] @ np.linalg.inv(sk.J[p["rigid"]]).T)[:, :3]
    pts.setdefault(p["rigid"], []).append(X)
pts = {k: np.concatenate(v) for k, v in pts.items()}; low = lambda M, X: float((X @ M[:3, :3].T + M[:3, 3])[:, 1].min())*100
worst, n = 0, 0
for name, q in poses().items():
    A, B = joints(full, q), joints(sk.b, q)
    for f in ("lft", "rft"):
        a, b = low(A[f], pts[f]), low(B[f], pts[f])
        if a < 6:
            n += 1; worst = max(worst, abs(a-b))
            if abs(a - b) > .5: print("CHECK", name, f, "meant %.1f cm, is %.1f cm" % (a, b))
print("CHECK", n, "skates near the ice; furthest off %.2f cm" % worst)
