"""A shoulder that stays a shoulder. Bending one sculpted shape leaves a bony point when an arm hangs and swallows the shoulder
when it's raised. So the coat is sculpted again with the arm in each of these places, and the difference is kept: the app
(poseSoft in soft.js) mixes them by where the upper arm points."""
import numpy as np
from rig import bare, BIND, rot
from shapes import grad, step

FAR = .12  # no point moves further than this, in metres
# Where the left upper arm is, as in a pose (the right one is its mirror). The sculpting pose itself needs no change.
KEYS = [[0, 0, .10], [0, 0, 1.57], [0, 0, 2.15], [0, 0, 2.75], [-1.4, 0, .25], [-2.6, 0, .45], [.70, 0, .25], [-1.2, 0, 1.0], [-.55, 0, .40]]
points = lambda a: rot(a) @ np.array([0, -1., 0])


def table():
    """Where each place points, and the numbers that turn a direction into how much of each shape to use."""
    at = np.array([points(k) for k in KEYS] + [points(BIND["lua"])]); n = len(at)
    A = np.ones((n + 1, n + 1)); A[:n, :n] = np.linalg.norm(at[:, None] - at[None], axis=2); A[n, n] = 0
    return dict(far=FAR, at=np.round(at, 5).tolist(), mix=np.round(np.linalg.inv(A)[:n - 1], 5).tolist())


def fixes(sk, m):
    from studio import BONES
    base, out = sk.J, {"top": [], "zip": [], "pull": []}
    parts = {p["name"]: p for p in m.parts if p["name"] in out}
    top = parts["top"]; X, T, A = top["X"], np.asarray(top["T"]).reshape(-1, 3), top["A"]
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); n = np.maximum(np.bincount(e[:, 0], minlength=len(X)), 1)[:, None]
    near = lambda D: np.stack([np.bincount(e[:, 0], D[e[:, 1], i], minlength=len(X)) for i in range(3)], 1)/n
    N0 = grad(top["f"], X)
    for key in KEYS:
        for side, s in (("l", 1), ("r", -1)):
            q = dict(BIND, root={"y": .76*(1 - sk.c["legs"])/sk.c["legs"]}); q[side+"ua"] = [key[0], -key[1]*s, key[2]*s]
            Q = bare(sk.b, q); B = np.stack([Q[b] @ np.linalg.inv(base[b]) for b in BONES]); M = np.einsum("nb,bij->nij", A, B)
            P = np.einsum("nij,nj->ni", M[:, :3, :3], X) + M[:, :3, 3]
            c = base[side+"ua"][:3, 3]; t = -(np.c_[X, np.ones(len(X))] @ np.linalg.inv(base[side+"ua"]).T)[:, 1]
            w = (1 - step(.17, .30, np.linalg.norm(X - c, axis=1))) * (1 - step(1.500, 1.535, X[:, 1])) * (1 - (1 - step(.066, .098, np.hypot(X[:, 0], X[:, 2] + .014)))*step(1.455, 1.480, X[:, 1])) * step(-.012, .045, X[:, 0]*s)
            sk.J = Q; f = sk.f_top; D = np.zeros_like(P); on = w > 0
            for i in range(26):
                R = P[on] + D[on]; D[on] -= grad(f, R)*np.clip(f(R), -.02, .02)[:, None]
                if i < 12: D = (.45*D + .55*near(D))*(w > 0)[:, None]
                elif i < 22: k = (.6*np.sqrt(w))[:, None]; D = D*(1 - k) + (near(P + D) - P)*k  # even the points out, so nothing is folded over
            G = N0.copy(); G[on] = grad(f, P[on] + D[on]); sk.J = base
            D *= w[:, None]; D *= np.minimum(1, FAR*.98/np.maximum(np.linalg.norm(D, axis=1), 1e-9))[:, None]
            I = np.linalg.inv(M[:, :3, :3]); back = np.einsum("nij,nj->ni", I, D); g = np.einsum("nij,nj->ni", I, G); g /= np.linalg.norm(g, axis=1, keepdims=True)
            keep = np.flatnonzero(np.linalg.norm(back, axis=1) > 1e-4); out["top"].append((keep, back[keep], ((g - N0)*w[:, None])[keep]))
            for name in ("zip", "pull"):  # the zip lies on the coat and goes with it
                Z = parts[name]["X"]; d = np.linalg.norm(Z[:, None] - X[None], axis=2); j = np.argsort(d, axis=1)[:, :5]; u = 1/(np.take_along_axis(d, j, 1) + .002); u /= u.sum(1, keepdims=True)
                dz = (back[j]*u[:, :, None]).sum(1); k = np.flatnonzero(np.linalg.norm(dz, axis=1) > 1e-4); out[name].append((k, dz[k], np.zeros((len(k), 3))))
            print("shoulder", key, side, len(keep), "points, furthest", round(float(np.linalg.norm(back, axis=1).max())*100, 1), "cm")
    return out
