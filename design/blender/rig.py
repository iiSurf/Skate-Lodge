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


def joints(b, q):
    """Where every joint is for a build b in a pose q (angles in radians)."""
    r, k, a = q.get("root", {}), b.get("legs", 1), b.get("arms", 1)  # shorter legs drop the hips by as much, so the skates stay on the ice
    J = {"root": mat((r.get("x", 0), r.get("y", 0)*k, r.get("z", 0)), (0, r.get("ry", 0), -r.get("lean", 0)))}
    J["hips"] = J["root"] @ mat((0, 1.0 - .76*(1 - k), 0), q.get("hips", ()))
    J["torso"] = J["hips"] @ mat((0, 0.04, 0), q.get("torso", ()))
    J["neck"] = J["torso"] @ mat((0, 0.50, -0.008), q.get("neck", ()))
    J["head"] = J["neck"] @ mat((0, b["neck"], 0.012), q.get("head", ()))
    for n, s in SIDES:
        J[n+"ua"] = J["torso"] @ mat((b["shx"] * s, b["shy"], -0.006), q.get(n+"ua", ()))
        J[n+"fa"] = J[n+"ua"] @ mat((0, -0.27*a, 0), q.get(n+"fa", ()))
        J[n+"hand"] = J[n+"fa"] @ mat((0, -0.245*a, 0), q.get(n+"hand", ()))
        J[n+"th"] = J["hips"] @ mat((0.075 * s, -0.04, 0), q.get(n+"th", ()))
        J[n+"shn"] = J[n+"th"] @ mat((0, -0.43*k, 0), q.get(n+"shn", ()))
        J[n+"ft"] = J[n+"shn"] @ mat((0, -0.33*k, 0), q.get(n+"ft", ()))
    return J


# The shape the body is sculpted in: arms half out and legs a little apart, so nothing melts together.
BIND = {"lua": [0, 0, 1.05], "rua": [0, 0, -1.05], "lth": [0, 0, .07], "rth": [0, 0, -.07], "lft": [0, 0, -.07], "rft": [0, 0, .07]}


def lunge(q, cute):
    """The lunge for shorter legs: the back leg a little lower, so the boot still rests on the ice."""
    return dict(q, rth=[q["rth"][0] - (0, .018, .040)[cute]] + q["rth"][1:])


def poses():
    return json.load(open(os.path.join(os.path.dirname(__file__), "poses.json")))
