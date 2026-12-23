"""Soft shapes, and tracing their surface into a mesh. Everything is in the app's own space: x left, y up, z forward, metres.
Each shape is a distance function: below 0 inside, above 0 outside. No add-ons and no downloads: numpy comes with Blender."""
import numpy as np


def spline(xs, ys, x):
    """A smooth curve through the points of a table (Catmull-Rom), flat past its ends."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    x = np.clip(x, xs[0], xs[-1])
    m = np.gradient(ys, xs)
    i = np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(xs) - 2)
    h = xs[i + 1] - xs[i]
    t = (x - xs[i]) / h
    return ((2*t**3 - 3*t**2 + 1) * ys[i] + (t**3 - 2*t**2 + t) * h * m[i] + (3*t**2 - 2*t**3) * ys[i+1] + (t**3 - t**2) * h * m[i+1])


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def local(P, M):
    """Points in a joint's own space."""
    I = np.linalg.inv(M)
    return P @ I[:3, :3].T + I[:3, 3]


def ell(p, c, r):
    q, r = p - np.asarray(c, float), np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))


def cone(p, a, b, r1, r2):
    """A round-ended cone from a to b (close enough for thin, gently tapering ones)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (r1 + (r2 - r1) * t)


def tube(p, pts, rs, k=0.004, flat=None):
    """A tapering tube along points; flat = (direction, how much thinner that way)."""
    pts = np.asarray(pts, float)
    if flat is not None:
        n = np.asarray(flat[0], float); n /= np.linalg.norm(n)
        s = 1 / flat[1] - 1
        o = pts.mean(axis=0)
        p = p + ((p - o) @ n)[:, None] * n * s
        pts = pts + ((pts - o) @ n)[:, None] * n * s
    d = None
    for i in range(len(pts) - 1):
        e = cone(p, pts[i], pts[i + 1], rs[i], rs[i + 1])
        d = e if d is None else smin(d, e, k)
    return d


def bez(a, b, c, d, n=9):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = (np.asarray(v, float) for v in (a, b, c, d))
    return (1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*d


def loft(p, rows, axis=1):
    """A body part from its outline: rows of (place along the axis, half width, depth in front, depth behind, centre z)."""
    R = np.asarray(sorted(rows), float)
    y = p[:, axis]
    x, z = (p[:, 0], p[:, 2]) if axis == 1 else (p[:, 0], p[:, 1])
    rx, rf, rb, cz = (spline(R[:, 0], R[:, i], y) for i in (1, 2, 3, 4))
    w = z - cz
    rz = np.where(w > 0, rf, rb)
    k0 = np.sqrt((x / rx) ** 2 + (w / rz) ** 2)
    k1 = np.sqrt((x / rx**2) ** 2 + (w / rz**2) ** 2)
    d = np.where(k1 < 1e-6, -np.minimum(rx, rz), k0 * (k0 - 1) / np.maximum(k1, 1e-6))
    e = np.maximum(R[0, 0] - y, y - R[-1, 0])
    return np.where(e > 0, np.sqrt(np.maximum(d, 0) ** 2 + np.maximum(e, 0) ** 2), np.maximum(d, e))


def grad(f, P, e=0.0008):
    g = np.stack([f(P + v) - f(P - v) for v in np.eye(3) * e], axis=1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def trace(f, lo, hi, s, pull=2):
    """The surface where f = 0 inside a box, as points and four-sided faces, each point pulled onto the surface."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / s).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * s for i in range(3)]
    # A coarse look first, so far-away space costs almost nothing.
    c = 4
    cn = [np.arange(0, n[i] + c, c) for i in range(3)]
    G = np.stack(np.meshgrid(*[lo[i] + cn[i] * s for i in range(3)], indexing="ij"), -1)
    CF = f(G.reshape(-1, 3)).reshape(G.shape[:3])
    F = np.repeat(np.repeat(np.repeat(CF, c, 0), c, 1), c, 2)[: n[0], : n[1], : n[2]].astype(np.float32)
    near = np.abs(F) < s * c * 2.6
    I = np.argwhere(near)
    P = np.stack([ax[i][I[:, i]] for i in range(3)], 1)
    V = np.empty(len(P), np.float32)
    for q in range(0, len(P), 400000):
        V[q:q + 400000] = f(P[q:q + 400000])
    F[near] = V
    neg = F < 0
    C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    sl = lambda A, o: A[o[0]: n[0] - 1 + o[0], o[1]: n[1] - 1 + o[1], o[2]: n[2] - 1 + o[2]]
    cnt = sum(sl(neg, o).astype(np.int8) for o in C)
    act = (cnt > 0) & (cnt < 8)
    ids = np.full(act.shape, -1, np.int64)
    A = np.argwhere(act)
    ids[act] = np.arange(len(A))
    S, N = np.zeros((len(A), 3)), np.zeros(len(A))
    val = {o: sl(F, o)[act] for o in C}
    for o in C:
        for a in range(3):
            if o[a]: continue
            q = tuple(o[i] + (i == a) for i in range(3))
            u, v = val[o], val[q]
            m = (u < 0) != (v < 0)
            t = u[m] / (u[m] - v[m])
            pt = np.tile(np.array(o, float), (m.sum(), 1)); pt[:, a] += t
            S[m] += pt; N[m] += 1
    X = lo + (A + S / N[:, None]) * s
    faces = []
    for a in range(3):
        b, c2 = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(1, n[i] - 1) for i in range(3)]; s1 = list(s0); s1[a] = slice(2, n[a])
        d = neg[tuple(s0)] != neg[tuple(s1)]
        E = np.argwhere(d) + 1
        inside = neg[tuple(E.T)]
        def at(db, dc):
            Q = E.copy(); Q[:, b] -= db; Q[:, c2] -= dc
            return ids[tuple(Q.T)]
        f4 = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
        f4[~inside] = f4[~inside][:, ::-1]
        faces.append(f4)
    Q = np.concatenate(faces)
    Q = Q[(Q >= 0).all(1)]
    for _ in range(pull):
        g = grad(f, X)
        X = X - g * np.clip(f(X), -s, s)[:, None]
    return X, Q
