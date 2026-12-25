"""The skeleton: the same joints, names and angles as the app's skater (app/public/js/skill/skater.js and poses.js), so
every pose already set for a skill still works."""
import numpy as np, json, os

SIDES = (("l", 1), ("r", -1))


def rot(a):
    x, y, z = (list(a) + [0, 0, 0])[:3]
    c, s = np.cos, np.sin
    X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]])
    Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]])
    Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]])
    return X @ Y @ Z


def mat(t, a=()):
    M = np.eye(4); M[:3, :3] = rot(a); M[:3, 3] = t
    return M


def half(Rb, R):
    """Halfway between two turns."""
    D = Rb.T @ R
    c = np.clip((np.trace(D) - 1) / 2, -1, 1); a = np.arccos(c)
    if a < 1e-6: return Rb
    v = np.array([D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]]) / (2 * np.sin(a)); h = a / 2
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return Rb @ (np.eye(3) + np.sin(h) * K + (1 - np.cos(h)) * K @ K)


# Halfway joints: each turns half as far as the joint it helps, so a shoulder, elbow, hip or knee bends round, not pinched.
HELP = {"torso": "hips", "lua": "torso", "rua": "torso", "lfa": "lua", "rfa": "rua", "lth": "hips", "rth": "hips", "lshn": "lth", "rshn": "rth"}


def joints(b, q):
    """Where every joint is for a build b in a pose q (angles in radians), with the skates where the pose means them."""
    q = plant(b, q) if b.get("legs", 1) != 1 and not q.get("bind") else q
    return bare(b, q)


def ankle(b, q, n):
    """How high an ankle is: only the leg's own turns matter."""
    k, s = b.get("legs", 1), 1 if n == "l" else -1
    R = rot((0, q.get("root", {}).get("ry", 0), -q.get("root", {}).get("lean", 0))) @ rot(q.get("hips", ()))
    T = R @ rot(q.get(n+"th", ()))
    v = R @ np.array([.075*s, -.04, 0]) + T @ np.array([0, -.43*k, 0]) + T @ rot(q.get(n+"shn", ())) @ np.array([0, -.33*k, 0])
    return 1 - .76*(1 - k) + q.get("root", {}).get("y", 0)*k + v[1]


def plant(b, q):
    """Shorter legs, the same skates: a foot near the ice goes back to the height the pose was made for. The straighter leg
    moves the whole skater; the other turns a little at the hip. The app has its own, smoother version (plant in soft.js)."""
    full = dict(b, legs=1); q = dict(q); d = {}
    for n in "lr":
        turned = dict(q); t = list(q.get(n+"th", (0,))) + [0, 0, 0]; turned[n+"th"] = [t[0] + .01, t[1], t[2]]
        want = ankle(full, q, n); d[n] = (want, (ankle(b, turned, n) - ankle(b, q, n)) / .01, np.clip((.46 - want) / .10, 0, 1))
    near = [n for n in "lr" if d[n][2] > 0]
    if not near: return q
    s = min(near, key=lambda n: abs(d[n][1])); r = dict(q.get("root", {}))
    r["y"] = r.get("y", 0) + (d[s][0] - ankle(b, q, s)) * d[s][2] / b["legs"]; q["root"] = r
    for n in near:
        if n != s and abs(d[n][1]) > .12:
            t = list(q.get(n+"th", (0,))) + [0, 0, 0]
            q[n+"th"] = [t[0] + np.clip((d[n][0] - ankle(b, q, n)) * d[n][2] / d[n][1], -.09, .09), t[1], t[2]]
    return q


def lift(a):
    """How far an arm is up, 0 to 1: it takes its shoulder with it, in and up (poseSoft in soft.js does the same)."""
    t = np.clip(((rot(a) @ np.array([0, -1., 0]))[1] + .1) / 1.05, 0, 1)
    return t*t*(3 - 2*t)


def bare(b, q):
    r, k, a = q.get("root", {}), b.get("legs", 1), b.get("arms", 1)  # shorter legs drop the hips by as much, so the skates stay on the ice
    J = {"root": mat((r.get("x", 0), r.get("y", 0)*k, r.get("z", 0)), (0, r.get("ry", 0), -r.get("lean", 0)))}
    J["hips"] = J["root"] @ mat((0, 1.0 - .76*(1 - k), 0), q.get("hips", ()))
    J["torso"] = J["hips"] @ mat((0, 0.04, 0), q.get("torso", ()))
    J["neck"] = J["torso"] @ mat((0, 0.50, -0.008), q.get("neck", ()))
    J["head"] = J["neck"] @ mat((0, b["neck"], 0.012), q.get("head", ()))
    for n, s in SIDES:
        up = lift(q.get(n+"ua", ())) if b.get("rise") else 0
        J[n+"ua"] = J["torso"] @ mat(((b["shx"] - b.get("rise", (0, 0))[0]*up) * s, b["shy"] + b.get("rise", (0, 0))[1]*up, -0.006), q.get(n+"ua", ()))
        J[n+"fa"] = J[n+"ua"] @ mat((0, -0.27*a, 0), q.get(n+"fa", ()))
        J[n+"hand"] = J[n+"fa"] @ mat((0, -0.245*a, 0), q.get(n+"hand", ()))
        J[n+"th"] = J["hips"] @ mat((0.075 * s, -0.04, 0), q.get(n+"th", ()))
        J[n+"shn"] = J[n+"th"] @ mat((0, -0.43*k, 0), q.get(n+"shn", ()))
        J[n+"ft"] = J[n+"shn"] @ mat((0, -0.33*k, 0), q.get(n+"ft", ()))
    for c, p in HELP.items():
        Rp = J[p][:3, :3]; M = J[c].copy(); M[:3, :3] = Rp @ half(rot(BIND.get(c, ())), Rp.T @ J[c][:3, :3]); J[c+"H"] = M
    return J


# The shape the body is sculpted in: arms half out and legs a little apart, so nothing melts together.
BIND = {"bind": True, "lua": [0, 0, 1.05], "rua": [0, 0, -1.05], "lth": [0, 0, .07], "rth": [0, 0, -.07], "lft": [0, 0, -.07], "rft": [0, 0, .07]}


def poses():
    return json.load(open(os.path.join(os.path.dirname(__file__), "poses.json")))
