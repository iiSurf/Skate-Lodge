"""The skater, sculpted by script: one soft body, clothes cut from the same surface so they always fit, a drawn face,
sculpted hair, real hands, and laced figure skates. Our own character; names and looks are made up."""
import numpy as np
from shapes import *
from rig import joints, BIND, SIDES

GIRL = dict(kind="girl", neck=0.170, shx=0.128, shy=0.386)
GUY = dict(kind="guy", neck=0.174, shx=0.153, shy=0.396)
# How cute: the head's size, the eyes' size, the legs' and arms' length, and how soft the limbs are.
CUTE = [dict(hs=1.10, eye=1.0, legs=1, arms=1, soft=1, low=0), dict(hs=1.36, eye=1.18, legs=.92, arms=.94, soft=1.07, low=.010), dict(hs=1.62, eye=1.32, legs=.82, arms=.88, soft=1.15, low=.016),
        # The app's skater since 2026-12-25 (the owner: "the shoulder and arm are unnatural and the 3-D model no longer looks cute but kind of scary").
        dict(hs=1.56, eye=1, legs=.83, arms=.89, soft=1.07, low=0, q=1, plush=True)]


class Skater:
    def __init__(self, look, fine=1.0):
        self.o, self.b = look, dict(GIRL if look["build"] == "girl" else GUY)
        self.girl = look["build"] == "girl"
        c = self.c = CUTE[look.get("cute", 0)]; self.hs = c["hs"]
        self.q, self.plush = c.get("q", look.get("cute", 0)), c.get("plush", False)
        if look.get("cute"): self.b.update(neck=.108*self.hs + .030, legs=c["legs"], arms=c["arms"], shx=self.b["shx"]*(1 - .04*self.q))
        if self.plush: self.b.update(neck=.100*self.hs + .030, rise=(.012, .034))
        self.J = joints(self.b, dict(BIND, root={"y": .76*(1 - c["legs"])/c["legs"]}))  # sculpted with the hips always at one height
        self.parts, self.fine = [], fine

    # ---------- the body ----------
    def torso(self, P):
        p = P.copy()
        if self.girl:
            rows = [(.84, .088, .062, .070, -.004), (.90, .134, .078, .096, -.006), (.95, .142, .082, .100, -.004), (1.01, .130, .082, .084, .0),
                    (1.07, .108, .077, .069, .003), (1.13, .095, .074, .063, .003), (1.20, .099, .078, .066, .001), (1.28, .112, .088, .073, -.002),
                    (1.34, .117, .089, .077, -.006), (1.40, .108, .074, .074, -.010), (1.45, .082, .056, .062, -.012), (1.50, .046, .042, .046, -.012)]
        else:
            rows = [(.84, .092, .066, .070, -.004), (.90, .126, .080, .090, -.006), (.95, .130, .082, .092, -.004), (1.01, .124, .081, .082, .0),
                    (1.07, .116, .080, .074, .002), (1.13, .113, .080, .070, .002), (1.20, .120, .084, .074, .0), (1.28, .134, .092, .082, -.004),
                    (1.35, .143, .094, .088, -.008), (1.41, .130, .080, .084, -.012), (1.46, .096, .060, .068, -.014), (1.51, .054, .046, .050, -.014)]
        if self.plush:  # a softer middle: less of a waist, narrower hips, so the coat hangs like a coat
            rows = [(.84, .088, .064, .070, -.004), (.90, .128, .080, .094, -.006), (.95, .129, .084, .096, -.004), (1.01, .119, .083, .087, .0),
                    (1.07, .116, .082, .078, .003), (1.13, .113, .080, .072, .003), (1.20, .111, .081, .072, .001), (1.28, .113, .085, .074, -.002),
                    (1.34, .114, .084, .075, -.006), (1.40, .104, .072, .073, -.010), (1.45, .080, .056, .062, -.012), (1.50, .046, .042, .046, -.012)]
        d = loft(p, rows)
        T = self.J["torso"]
        sx, sy = self.b["shx"], self.b["shy"]
        q = local(P, T)
        for n, s in SIDES:  # from the neck out to the shoulder, one soft slope
            if self.plush:  # it ends where the shoulder really is, so a raised arm keeps a round shoulder
                e = (np.linalg.inv(T) @ self.J[n+"ua"][:, 3])[:3]
                d = smin(d, cone(q, (.026*s, .448, -.014), (e[0]*.86, e[1] - .004, -.008), .032, .039), .065)
            else: d = smin(d, cone(q, (.030*s, .462, -.014), (sx*.96*s, sy - .004, -.008), .030, .036 if self.girl else .042), .055)
        return d

    def neckd(self, P):
        r = .0365 if self.girl else .046
        if self.plush: r = .0460  # wide enough to carry the head
        q, h = local(P, self.J["torso"]), local(P, self.J["head"])
        a = (0, .43, -.014); H = self.J["head"]; e = (H @ np.array([0, -.03, -.012, 1]))[:3]
        e = (np.linalg.inv(self.J["torso"]) @ np.append(e, 1))[:3]
        return cone(q, a, e, r * 1.12, r)

    def arm(self, P, s):
        n = "l" if s > 0 else "r"
        p = local(P, self.J[n+"ua"]); p[:, 1] /= -self.c["arms"]
        k = (1.0 if self.girl else 1.17)*self.c["soft"]
        rows = [(-.012, .040, .040, .042, 0), (.03, .0415, .042, .044, 0), (.09, .039, .041, .041, .001), (.17, .034, .036, .035, .001), (.235, .030, .031, .031, 0), (.27, .0295, .030, .031, -.001),
                (.32, .031, .032, .031, 0), (.38, .029, .029, .028, .001), (.45, .0225, .021, .021, .002), (.505, .0185, .0155, .0155, .003), (.53, .019, .015, .015, .003)]
        if self.plush:  # a soft sleeve: round at the shoulder, hardly thinner at the elbow, and a real cuff
            rows = [(.004, .0385, .0395, .0405, 0), (.03, .0405, .0410, .0420, 0), (.09, .0385, .0400, .0400, .0005), (.17, .0355, .0370, .0365, .0008), (.25, .0335, .0350, .0345, .001), (.33, .0320, .0330, .0325, .0012),
                    (.41, .0300, .0300, .0300, .0016), (.47, .0270, .0262, .0262, .002), (.505, .0245, .0235, .0235, .0025), (.53, .0235, .0225, .0225, .003)]
        d = loft(p, [(y, x*k, f*k, b*k, c) for y, x, f, b, c in rows])
        return smin(d, ell(p, (0, .004, 0), np.array([.0405, .0400, .0420])*k), .016) if self.plush else d  # a round top, never a corner

    def leg(self, P, s):
        n = "l" if s > 0 else "r"
        p = local(P, self.J[n+"th"]); p[:, 1] /= -self.c["legs"]
        k = 1.0 if self.girl else 1.03
        if self.plush:  # round at the hip, then one soft line down to the boot
            return loft(p, [(-.03, .058, .070, .080, -.004), (.03, .0700, .0755, .087, -.005), (.09, .0725, .0755, .085, -.004), (.15, .0695, .0735, .078, -.001), (.22, .0630, .0690, .069, .001), (.32, .0530, .0580, .056, .003), (.39, .0475, .0510, .049, .004),
                (.44, .0450, .0480, .0465, .002), (.50, .0455, .0455, .0520, -.002), (.57, .0465, .0430, .0560, -.004), (.63, .0435, .0400, .0530, -.004), (.69, .0375, .0355, .0430, -.002), (.74, .0325, .0325, .0345, 0), (.78, .031, .032, .033, 0)])
        rows = [(-.03, .070, .076, .080, -.004), (.04, .076, .080, .084, -.004), (.12, .074, .079, .080, -.001), (.22, .066, .071, .069, .002), (.32, .055, .059, .056, .004), (.39, .048, .051, .047, .005),
                (.43, .0465, .051, .044, .004), (.48, .046, .046, .049, -.002), (.55, .0485, .043, .060, -.006), (.61, .046, .040, .058, -.006), (.68, .038, .035, .043, -.003), (.74, .032, .032, .034, 0), (.78, .031, .032, .033, 0)]
        return loft(p, [(y, x*k, f*k, b*k, c) for y, x, f, b, c in rows])

    def hand(self, P, s):
        """A relaxed hand: a soft palm, four fingers a little curled, a thumb."""
        n = "l" if s > 0 else "r"
        p = local(P, self.J[n+"fa"]) - np.array([0, -.245*self.c["arms"], .003])
        k = (1.02 if self.girl else 1.16)*self.c["soft"]
        p = p / k
        p[:, 0] *= s  # both hands from the left one; the palm faces the body (-x)
        d = ell(p, (.0, -.040, .001), (.0125, .034, .0265))
        d = smin(d, cone(p, (0, .012, 0), (0, -.022, 0), .0155, .0150), .018)
        for i, (z, l, r) in enumerate([(.0178, .038, .0078), (.0062, .043, .0081), (-.0056, .041, .0078), (-.0166, .032, .0068)]):
            a = np.array([.001, -.060 + abs(i - 1.3) * .003, z * .92])
            m = a + np.array([-.005, -l * .52, -z * .04]); e = m + np.array([-.013, -l * .42, -z * .05])
            f = smin(cone(p, a, m, r, r * .93), cone(p, m, e, r * .93, r * .72), .004)
            d = smin(d, f, .0055)
        t0, t1, t2 = (-.004, -.020, .016), (-.012, -.043, .032), (-.016, -.064, .036)
        d = smin(d, smin(cone(p, t0, t1, .0105, .0085), cone(p, t1, t2, .0085, .0062), .004), .010)
        return d * k

    def headd(self, P):
        p = local(P, self.J["head"]) / self.hs
        g = self.girl
        d = ell(p, (0, .036, -.006), (.117, .121, .121))
        if self.plush: return self.softhead(p, d) * self.hs
        d = smin(d, ell(p, (0, -.030, .020), (.087 if g else .092, .080, .088)), .055)
        d = smin(d, ell(p, (0, -.082, .046), (.041, .027, .034) if g else (.044, .030, .037)), .05)
        q = self.q
        for s in (-1, 1):  # cheeks: fuller and lower, the cuter
            d = smin(d, ell(p, ((.047 + .010*q)*s, -.036 - .004*q, .062 - .003*q), (.034 + .003*q, .032 + .002*q, .034)), .04)
            e = ell(p, (.111*s, -.010, -.006), (.012, .026, .018))
            e = smax(e, -ell(p, (.121*s, -.008, .000), (.007, .016, .010)), .006)
            d = smin(d, e, .012)
        d = smin(d, ell(p, (0, -.0275, .1135), np.array([.0078, .0058, .0062])*(1 - .10*q)), .013)
        return d * self.hs

    def body(self, P, hands=True):
        d = self.torso(P)
        for _, s in SIDES:
            d = smin(d, self.leg(P, s), .042 if self.plush else .045)
        d = smin(d, self.neckd(P), .035)
        for n, s in SIDES:
            k = .045
            if self.plush:  # joined softly at the shoulder; further down, an arm at the side stays its own
                t = -local(P, self.J[n+"ua"])[:, 1]; k = .055 - .047*step(.045, .13, t)
            d = smin(d, self.arm(P, s), k)
        if hands:
            for _, s in SIDES:
                d = smin(d, self.hand(P, s), .012)
        return d

    # ---------- making parts ----------
    def add(self, name, X, F, mat, rigid=None, inflate=0, **k):
        self.parts.append(dict(name=name, X=X, F=F, mat=mat, rigid=rigid, **k))

    def part(self, name, f, lo, hi, s, mat, rigid=None, **k):
        X, F = trace(f, lo, hi, s * self.fine)
        self.add(name, X, F, mat, rigid, f=f, **k)

    def alongarm(self, P):
        """How far down the nearer arm a point is, and how far from its middle line."""
        s = np.where(P[:, 0] > 0, 1, -1)
        t, r = np.empty(len(P)), np.empty(len(P))
        for n, sg in SIDES:
            m = s == sg
            p = local(P[m], self.J[n+"ua"]); t[m] = -p[:, 1]/self.c["arms"]; r[m] = np.hypot(p[:, 0], p[:, 2])
        return t, r

    def build(self):
        o, g = self.o, self.girl
        box = ((-.74, .10, -.17), (.74, 1.66, .17))
        self.base = trace(lambda P: self.body(P, True), *box, .0085)
        H = self.J["head"]
        # Skin: what shows. The rest is under the clothes.
        def skin(P):
            d = smin(self.headd(P), self.neckd(P), .028)
            if self.plush and o["top_style"] == "jacket": return smax(d, 1.475 - P[:, 1], .008)  # nothing under the coat that could show through it
            return smax(smin(d, self.torso(P), .035), 1.36 - P[:, 1], .01)
        self.part("face", skin, (-.17 - .15*(self.hs - 1.1), 1.34, -.17 - .15*(self.hs - 1.1)), (.17 + .15*(self.hs - 1.1), 1.92 + .5*(self.hs - 1.1), .19 + .15*(self.hs - 1.1)), .0040*max(1, self.hs/1.3), "skin")
        for n, s in SIDES:
            c = self.J[n+"hand"][:3, 3]
            fh = lambda P, s=s: smax(smin(self.arm(P, s), self.hand(P, s), .012), .47 - self.alongarm(P)[0], .003)
            if o.get("gloves"):
                fm = lambda P, s=s: self.mitten(P, s)
                self.part("mitten."+n, fm, c - .14, c + .14, .0034, "gloves")
            else:
                self.part("hand."+n, fh, c - .13, c + .13, .0022, "skin")
        self.top(); self.legs()
        for n, s in SIDES: self.skate(n, s)
        self.face(); self.hair()
        if o.get("skirt"): self.skirt()
        if o.get("toque"): self.toque()
        return self

    def mitten(self, P, s):
        n = "l" if s > 0 else "r"
        p = local(P, self.J[n+"fa"]) - np.array([0, -.245*self.c["arms"], .003]); p[:, 0] *= s
        if self.plush:  # a big soft mitten with a round thumb
            d = ell(p, (-.004, -.064, .000), (.0320, .056, .0465))
            d = smin(d, cone(p, (0, .006, 0), (0, -.03, 0), .027, .031), .022)
            d = smin(d, cone(p, (-.007, -.028, .028), (-.012, -.052, .057), .0190, .0175), .012)
            cuff = ell(p, (0, .016, 0), (.0390, .0225, .0380))
            return smin(d, cuff + .0003*np.sin(np.arctan2(p[:, 2], p[:, 0])*22), .005)
        d = ell(p, (-.004, -.062, .001), (.021, .052, .034))
        d = smin(d, cone(p, (0, .006, 0), (0, -.03, 0), .023, .024), .02)
        d = smin(d, cone(p, (-.008, -.022, .020), (-.014, -.056, .044), .014, .0125), .012)
        cuff = ell(p, (0, .018, 0), (.0305, .021, .0285))
        return smin(d, cuff + .0007*np.sin(np.arctan2(p[:, 2], p[:, 0])*26), .004)

    def top(self):
        o, g = self.o, self.girl
        jacket = o["top_style"] == "jacket"
        th = .0125 if jacket else .0050
        hem = .985 if jacket else 1.0
        def f(P):
            x, y, z = P.T
            t, r = self.alongarm(P)
            d = self.body(P, False) - th
            if self.plush:  # a soft coat: a little fuller above a knitted band that hugs the hips
                m = np.abs(x) < .2; band = 1 - step(1.012, 1.024, y)
                d -= m*(.0065*np.exp(-((y - 1.052)/.034)**2)*(1 - band) - band*(.0030 + .0009*np.sin(np.arctan2(x, z)*46)))
            elif jacket:  # a little ease at the waist and cuffs
                d -= .008 * np.exp(-((y - 1.10) / .07) ** 2) * (np.abs(x) < .2)
                d += .0016 * np.sin(z*60 + y*150) * np.exp(-((t - .27) / .05) ** 2) * (r < .08)
            # A dress goes on under its skirt, cut high at the leg; anything else ends at a hem.
            d = np.where(np.abs(x) < .22, smax(d, (.895 + .62*np.maximum(np.abs(x) - .035, 0) if o["top_style"] == "dress" else hem) - y, .005), d)
            sleeve = (t - (.500 if jacket else .492)) * 1.0
            d = np.where((np.abs(x) > .2) & (r < .09), smax(d, sleeve, .005), d)
            if o["top_style"] == "dress":      # a soft scoop at the neck
                line = 1.497 - .100 * np.exp(-(np.abs(x) / .078) ** 3) * step(-.02, .05, z) - .085 * np.exp(-(np.abs(x) / .070) ** 3) * step(.01, -.05, z)
                d = smax(d, y - line, .004)
            elif o["top_style"] == "tee":
                line = 1.505 - .030 * step(-.02, .05, z)
                d = smax(d, y - line, .004)
            else:                              # a stand-up collar, open a little at the front
                nk = self.neckd(P) - .0165
                col = smax(smax(np.abs(nk) - .0045, y - (1.560 - .016 * step(.0, .05, z)), .005), 1.47 - y, .01)
                d = smax(d, y - 1.545, .02)
                d = smin(d, col, .014)
            return d
        self.f_top = f
        self.part("top", f, (-.70, .82, -.18), (.70, 1.62, .18), .0042, "top")
        if jacket:
            X, F = self.strip(f, 0, .998, 1.538, .0042, .0026)
            self.add("zip", X, F, "zip")
            q = X.copy(); zf = X[np.argmax(X[:, 1])]
            f2 = lambda P: ell(P, zf + np.array([0, -.016, .003]), (.0038, .010, .0028))
            self.part("pull", f2, zf - .03, zf + .03, .0016, "zip")

    def strip(self, f, x0, y0, y1, w, h, n=90):
        """A narrow raised band up the front of a garment."""
        ys = np.linspace(y0, y1, n)
        X = []
        for u in (-1, -.6, 0, .6, 1):
            P = np.stack([np.full(n, x0 + u*w), ys, np.full(n, .3)], 1)
            P[:, 2] = self.hit(f, P)
            P[:, 2] += h * (1 - u*u) + .0004
            X.append(P)
        X = np.concatenate(X); F = [[a*n+i, (a+1)*n+i, (a+1)*n+i+1, a*n+i+1] for a in range(4) for i in range(n-1)]
        return X, np.array(F)

    def hit(self, f, P, d=(0, 0, -1), it=60):
        """Walk from each point along d until the surface; gives the z (or the points, for another direction)."""
        P = P.copy(); d = np.asarray(d, float)
        d = np.broadcast_to(d, P.shape)
        for _ in range(it):
            P = P + d * (np.clip(f(P), -.05, .05) * .8)[:, None]
        return P[:, 2] if np.allclose(d, (0, 0, -1)) else P

    def legs(self):
        o, g = self.o, self.girl
        th = .0034 if g else .0075
        def f(P):
            x, y, z = P.T
            d = self.torso(P)
            for n, s in SIDES:
                l = self.leg(P, s)
                p = local(P, self.J[n+"th"]); t = -p[:, 1]/self.c["legs"]  # how far down the leg
                if o["leg_style"] == "pants":
                    l = l - .011 * step(.40, .74, t)            # straighter from the knee, over the boot's top
                    l = l + .0022 * np.sin(t*95 + p[:, 2]*30) * np.exp(-((t - .70) / .045) ** 2)
                else: l = l + .0060 * step(.655, .700, t)       # slimmer inside the boot, so a bent ankle never shows through
                d = smin(d, smax(l, t - .725, .005), .042 if self.plush else .045)
            top = 1.004 if self.plush else 1.052 if g else 1.02  # just inside the coat's band, so it never shows through
            return smax(d - th, y - top, .004)
        self.part("legs", f, (-.24, .16, -.16), (.24, 1.07, .16), .0044, "legs")

    # ---------- the face: drawn on the head ----------
    def decal(self, name, uv, F, mat, off, alpha=None):
        """A flat drawing (x, y on the face) laid onto the head's own curve."""
        P = np.concatenate([uv * self.hs, np.full((len(uv), 1), .30)], 1)
        f = lambda q: self.headd(q @ self.J["head"][:3, :3].T + self.J["head"][:3, 3])
        P[:, 2] = self.hit(f, P)
        P += grad(f, P) * off
        self.add(name, P @ self.J["head"][:3, :3].T + self.J["head"][:3, 3], F, mat, "head", alpha=alpha)

    @staticmethod
    def disc(c, r, n=48, m=8, turn=0, power=2.0):
        a = np.linspace(0, 2*np.pi, n, endpoint=False)
        ca, sa = np.cos(a), np.sin(a)
        e = 2 / power
        X = [np.zeros((1, 2))] + [np.stack([np.sign(ca)*np.abs(ca)**e*r[0], np.sign(sa)*np.abs(sa)**e*r[1]], 1) * (i / m) for i in range(1, m+1)]
        X = np.concatenate(X)
        c2, s2 = np.cos(turn), np.sin(turn)
        X = X @ np.array([[c2, s2], [-s2, c2]]) + np.asarray(c)
        F = [[0, 1+i, 1+(i+1) % n, 1+(i+1) % n] for i in range(n)]
        F += [[1+(k-1)*n+i, 1+k*n+i, 1+k*n+(i+1) % n, 1+(k-1)*n+(i+1) % n] for k in range(1, m) for i in range(n)]
        rad = np.concatenate([[0], np.repeat(np.arange(1, m+1)/m, n)])
        return X, F, rad

    @staticmethod
    def stroke(pts, w):
        """A pen stroke that swells and thins: pts along it, w its half width at each."""
        pts, w = np.asarray(pts, float), np.asarray(w, float)
        t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
        nn = np.stack([-t[:, 1], t[:, 0]], 1)
        k = len(pts); L = [-1, -.5, 0, .5, 1]
        X = np.concatenate([pts + nn * (w * u)[:, None] for u in L])
        F = [[a*k+i, a*k+i+1, (a+1)*k+i+1, (a+1)*k+i] for a in range(4) for i in range(k-1)]
        return X, F

    def softhead(self, p, d):
        """A soft cartoon head (the owner's reference faces, 2026-12-25): full cheeks, a small chin, a button nose, round ears,
        and eyes that are round under the skin, each with a real lid over it."""
        d = smin(d, ell(p, (0, -.032, .012), (.094, .078, .091)), .055)
        d = smin(d, ell(p, (0, -.078, .040), (.043, .026, .037)), .05)
        d = smin(d, ell(p, (0, -.0380, .1095), np.array([.0130, .0102, .0115])), .014)
        ex, ey, rx, ry = self.eyes()
        for s in (-1, 1):
            d = smin(d, ell(p, (.058*s, -.043, .053), (.040, .034, .038)), .045)
            e = ell(p, (.119*s, -.014, -.006), (.0150, .0285, .0210))
            d = smin(d, smax(e, -ell(p, (.1330*s, -.012, .003), (.0100, .0185, .0125)), .006), .012)
            q = p - np.array([ex*s, ey, .0830]); w = .40*s; q = np.stack([q[:, 0]*np.cos(w) - q[:, 2]*np.sin(w), q[:, 1], q[:, 0]*np.sin(w) + q[:, 2]*np.cos(w)], 1)
            d = smin(d, ell(q, (0, 0, 0), (rx*1.10, ry*1.08, .0240)), .008)
            a = np.linspace(2.95, .20, 9); P = np.stack([np.cos(a)*rx*1.12*s, np.sin(a)*ry*np.where(np.sin(a) > 0, .97, 1.08)], 1)
            z = .0240*np.sqrt(np.clip(1 - (P[:, 0]/(rx*1.28))**2 - (P[:, 1]/(ry*1.26))**2, 0, 1)); near = np.abs(q[:, 0]) + np.abs(q[:, 1]) < .09
            if near.any():
                r = q[near]; l = np.full(len(r), 9.)
                for i in range(8): l = np.minimum(l, cone(r, (*P[i], z[i]), (*P[i+1], z[i+1]), .0034, .0034))
                d[near] = smin(d[near], l, .005)
        return d

    def eyes(self):
        """Where an eye is on the face, and half its width and height (hair.py draws lashes and makeup round it)."""
        q, e, g = self.q, self.c["eye"], self.girl
        if self.plush: return .0470, -.0095, .0232, .0246
        return .0445 + .0025*q, -.0070 - self.c["low"], (.0182 if g else .0162 + .0008*q)*e, (.0250 if g else .0212 + .0012*q)*e

    def softface(self):
        """Whites, a round iris that sits under the lid (white all round it would stare), a light, soft thick brows, a wide smile."""
        ex, ey, rx, ry = self.eyes()
        for n, s in SIDES:
            c = np.array([ex*s, ey])
            def put(name, d, r, mat, off, alpha=None, power=2.0, c=c, n=n):
                X, F, k = self.disc(c + np.array(d), r, power=power, n=40, m=7)
                y = (X - c)/(rx, ry); y[:, 1] /= np.where(y[:, 1] > 0, .88, 1); far = np.hypot(*y.T); X = c + (X - c)/np.maximum(far, 1)[:, None]  # nothing leaves the eye, and the lid rests on it
                self.decal(name + "." + n, X, F, mat, off, alpha=None if alpha is None else alpha(k))
            ix, iy = -.0014*s, .0004
            put("ball", (0, 0), (rx*1.02, ry*1.02), "sclera", .0007)
            put("eye", (ix, iy), (.0196, .0206), "eye", .0011)
            put("iris", (ix, iy), (.0179, .0189), "iris", .0015)
            put("pupil", (ix, iy), (.0104, .0110), "eye", .0019)
            put("glow", (ix, iy - .0098), (.0100, .0050), "glow", .0021, alpha=lambda r: 1 - r**2)
            put("glint", (ix + .0054, iy + .0068), (.0050, .0054), "white", .0026)
            put("glint2", (ix - .0056, iy - .0070), (.0023, .0025), "white", .0026)
            a = np.linspace(2.92, .22, 30); u = np.linspace(0, 1, 30)
            P = np.stack([np.cos(a)*rx*1.03*s, np.sin(a)*ry*np.where(np.sin(a) > 0, .90, 1)], 1) + c
            X, F = self.stroke(P, .0011 + .0013*np.sin(np.pi*np.clip(u*1.05, 0, 1))**.7 + .0006*u); self.decal("lid."+n, X, F, "eye", .0016)
            t = np.linspace(-1, 1, 26)  # the same eye closed, for a blink (the app hides it otherwise)
            P = np.stack([(ex + t*rx*1.02)*s, ey - .0030 - .0066*(1 - t**2) + .0012*t], 1)
            X, F = self.stroke(P, .0010 + .0017*np.clip(1 - t**2, 0, 1)**.5 + .0004*t); self.decal("shut."+n, X, F, "eye", .0020)
            t = np.linspace(-1, 1, 24)
            P = np.stack([(ex + .0005 + t*.0185)*s, ey + ry + .0105 + .0068*(1 - (t - .12)**2) - .0010*t], 1)
            X, F = self.stroke(P, .0043*np.clip(1 - np.abs(t)**3.2, .06, 1)**.6 * (1 - .28*t)); self.decal("brow."+n, X, F, "brow", .0018)
            X, F, r = self.disc((.0690*s, -.0545), (.0250, .0180)); self.decal("blush."+n, X, F, "blush", .0008, alpha=(1 - r**1.3) * .66)
        X, F, r = self.disc((0, -.0380), (.0125, .0095)); self.decal("nose", X, F, "blush", .0007, alpha=(1 - r**2) * .38)
        t = np.linspace(-1, 1, 40)
        X, F = self.stroke(np.stack([t*.0265, -.0755 + .0125*np.abs(t)**2.0], 1), .0012 + .0015*np.sqrt(np.clip(1 - t**2, 0, 1))); self.decal("mouth", X, F, "mouth", .0014)
        # A laugh, for the happiest poses: the app shows this or the smile, never both.
        top = lambda t: -.0700 + .0072*t**2; low = lambda t: top(t) - .0225*(1 - np.abs(t)**2.8)**.50; K = np.linspace(0, 1, 9)
        def fill(name, mat, w, up, down, off):
            X = np.concatenate([np.stack([t*w, down(t) + (up(t) - down(t))*k], 1) for k in K]); F = [[i*40 + j, i*40 + j + 1, (i+1)*40 + j + 1, (i+1)*40 + j] for i in range(8) for j in range(39)]; self.decal(name, X, F, mat, off)
        fill("laugh", "laugh", .0265, top, low, .0012); fill("teeth", "teeth", .0232, lambda t: top(t*.876) - .0012, lambda t: top(t*.876) - .0012 - .0068*(1 - np.abs(t)**3.2), .0018)
        fill("tongue", "tongue", .0150, lambda t: low(t*.566) + .0012 + .0072*(1 - np.abs(t)**2.4), lambda t: low(t*.566) + .0012, .0016)
        X, F, r = self.disc((0, -.0828), (.0110, .0036)); self.decal("lip", X, F, "blush", .0008, alpha=(1 - r**2) * .45)

    def face(self):
        if self.plush: return self.softface()
        g = self.girl
        q = self.q; e = self.c["eye"]
        ex, ey, rx, ry = self.eyes()
        for n, s in SIDES:
            c = np.array([ex*s, ey])
            X, F, r = self.disc(c, (rx, ry), power=2.15); self.decal("eye."+n, X, F, "eye", .0010)
            X, F, r = self.disc(c + (0, -.0045*e), (rx*.80, ry*.72)); self.decal("iris."+n, X, F, "iris", .0014)
            X, F, r = self.disc(c + (0, -.0020*e), (rx*.46, ry*.48)); self.decal("pupil."+n, X, F, "eye", .0018)
            X, F, r = self.disc(c + (.0055*e, .0100*e), (.0052*e, .0064*e)); self.decal("glint."+n, X, F, "white", .0023)
            X, F, r = self.disc(c + (-.0062*e, -.0104*e), (.0025*e, .0029*e)); self.decal("glint2."+n, X, F, "white", .0023)
            # The upper lid: one line, thicker outward, with a small flick for the girls' look.
            a = np.linspace(2.75, .42, 26) if s > 0 else np.linspace(.39, 2.72, 26)
            pts = c + np.stack([np.cos(a)*rx*1.07, np.sin(a)*ry*1.05], 1)
            u = np.linspace(0, 1, 26); u = u if s > 0 else 1 - u
            if g:
                tip = pts[-1] if s > 0 else pts[0]
                fl = np.array([tip + (.0034*s, .0010), tip + (.0072*s, .0042)])
                pts = np.concatenate([pts, fl]) if s > 0 else np.concatenate([fl[::-1], pts])
                w = np.append(.0008 + .0022*np.linspace(0, 1, 26)**1.2, [.0021, .0002]); w = w if s > 0 else w[::-1]
            else:
                w = .0007 + .0014*u
            X, F = self.stroke(pts, w); self.decal("lid."+n, X, F, "eye", .0021)
            # Brow: soft and a little raised, so the face is friendly.
            t = np.linspace(-1, 1, 20)
            by = (.0320 if g else .0290) + (ry - (.0250 if g else .0212)) - self.c["low"]*.75
            pts = np.stack([(ex + .001 + t*(.0165 if g else .0175)*(1 - .14*q))*s, by + .0062*(1 - (t - .15)**2) - .0012*t], 1)
            X, F = self.stroke(pts, (.0024 if g else .0034) * np.sqrt(np.clip(1 - t**4, .02, 1)) * (1 - .35*t)); self.decal("brow."+n, X, F, "brow", .0016)
            X, F, r = self.disc(((.0640 + .0045*q)*s, -.0410 - self.c["low"]*.9), (.0200 + .0012*q, .0145)); self.decal("blush."+n, X, F, "blush", .0008, alpha=(1 - r**1.6) * .62)
        t = np.linspace(-1, 1, 30)
        pts = np.stack([t*(.0165 - .0028*q), -.0665 + .0066*t**2 + (.0012 if not q else 0)*t + .001*q], 1)
        X, F = self.stroke(pts, .0006 + .0016*(1 - t**2)); self.decal("mouth", X, F, "mouth", .0014)
        X, F, r = self.disc((0, -.0765 + .001*q), (.0085, .0022)); self.decal("lip", X, F, "blush", .0008, alpha=(1 - r**2) * .45)

    # ---------- hair ----------
    def headspace(self, name, f, lo, hi, s, mat):
        """A part shaped in the head's own space."""
        X, F = trace(f, lo, hi, s * self.fine)
        H = self.J["head"]; self.add(name, X * self.hs @ H[:3, :3].T + H[:3, 3], F, mat, "head", f=lambda P: f((P - H[:3, 3]) @ H[:3, :3] / self.hs) * self.hs)

    def scalp(self, p, up):
        d = ell(p, (0, .036, -.006), (.117 + up, .121 + up, .121 + up))
        return smin(d, ell(p, (0, -.022, -.030), (.092 + up*.6, .070, .076 + up*.6)), .04)

    def hair(self):
        if self.girl: self.hair_bun()
        else: self.hair_short()

    def hair_bun(self):
        B = np.array([0, .128, -.092]); ax = B / np.linalg.norm(B)
        e1 = np.array([1., 0, 0]); e2 = np.cross(ax, e1)
        hat = bool(self.o.get("toque"))
        if hat: B = np.array([0, -.052, -.128]); ax = B / np.linalg.norm(B); e2 = np.cross(ax, e1)
        part = .030
        locks = []
        # A soft swept fringe from a side parting, tucked back over the ears.
        for i, (a, h, w) in enumerate([(0, .0, .021), (.35, -.006, .020), (.7, -.012, .018)]):
            locks.append((bez((part + .002, .139 - a*.012, .062 + a*.022), (-.020, .132 - a*.01, .108 + a*.012), (-.084, .092 + h, .092 + a*.006), (-.119, .022 + h*1.5, .026 + a*.012), 12), np.linspace(.013, .010, 12) * (w/.02)))
        for i, (a, w) in enumerate([(0, .020), (.5, .017)]):
            locks.append((bez((part, .139 - a*.012, .062 + a*.022), (.056, .130 - a*.01, .098 + a*.012), (.098, .086 - a*.01, .080 + a*.008), (.1185, .022, .024 + a*.012), 12), np.linspace(.012, .010, 12) * (w/.02)))
        def f(p):
            x, y, z = p.T
            line = -.066 + .150 * step(-.010, .098, z) + .012 * np.exp(-((x - part) / .03) ** 2) * step(.05, .1, z)
            q = p - 0
            ang = np.arctan2(q @ e2 * 1.0 + .0, q @ e1)
            far = np.linalg.norm(p - B, axis=1)
            groove = (.0015*np.sin(ang*34) + .0011*np.sin(ang*19 + 1.3)) * step(.03, .09, far)
            d = self.scalp(p, .0125) + groove
            d = smax(d, line - y, .012)
            for s in (-1, 1): d = smax(d, -ell(p, (.118*s, -.014, .002), (.022, .030, .021)), .006)
            for L, r in locks:
                d = smin(d, tube(p, L, r, .006, flat=((L.mean(0) - np.array([0, .02, 0])), .62)), .006)
            for s in (-1, 1):  # a fine loose strand in front of each ear
                L = bez((.108*s, .050, .046), (.117*s, .018, .056), (.112*s, -.020, .060), (.104*s, -.058, .066), 10)
                d = smin(d, tube(p, L, np.linspace(.0062, .0012, 10), .003), .005)
            if not hat:
                b = p - (B + ax*.026)
                h, u, v = b @ ax, b @ e1, b @ e2
                rr = np.hypot(u, v); th = np.arctan2(v, u)
                coil = np.sqrt((rr - .0265)**2 + (h*.95)**2) - (.0215 + .0022*np.sin(th*3 + h*150 + rr*70) + .0011*np.sin(th*11 + h*260))
                mid = np.sqrt(rr**2 + (h - .010)**2) - (.0205 + .0012*np.sin(th*5 + rr*300))
                bun = smin(coil, mid, .007)
                d = smin(d, bun, .010)
            else:  # a low bun that sits under a hat
                b = p - (B + ax*.012); h, u, v = b @ ax, b @ e1, b @ e2
                rr = np.hypot(u, v); th = np.arctan2(v, u)
                d = smin(d, np.sqrt((rr - .020)**2 + h**2) - (.0185 + .002*np.sin(th*3 + h*150 + rr*70)), .010)
                d = smin(d, np.sqrt(rr**2 + (h - .008)**2) - .017, .008)
            return d
        self.headspace("hair", f, (-.16, -.16, -.20), (.16, .27, .16), .0030, "hair")
        if not hat:
            def tie(p):
                b = p - (B + ax*.003); h = b @ ax; rr = np.hypot(b @ e1, b @ e2); th = np.arctan2(b @ e2, b @ e1)
                return np.sqrt((rr - .036)**2 + h**2) - (.0085 + .0014*np.sin(th*16))
            self.headspace("tie", tie, (-.08, .05, -.18), (.08, .21, -.01), .0024, "accent")

    def hair_short(self):
        rng = np.random.default_rng(7)
        hat = bool(self.o.get("toque"))
        locks = []
        def on(a, e, up):  # a place on the head: a round from the front, e up from the brow
            v = np.array([np.sin(a)*np.cos(e), np.sin(e), np.cos(a)*np.cos(e)])
            return np.array([0, .036, -.006]) + v * (np.array([.117, .121, .121]) + up)
        if not hat:
            for i, a in enumerate(np.linspace(-1.0, 1.05, 9)):           # the front, swept up and to the side
                j = rng.uniform(-1, 1)
                s0, s1 = on(a - .25, 1.15, .012), on(a*.80 + .05, .72 + j*.03, .026)
                e = on(a*.92 + .24, .44 + .05*j - .05*abs(a), .020); m = on(a*.86 + .10, .58, .030)
                locks.append((bez(s0, s1, m, e, 9), np.array([.012, .0165, .0185, .0190, .018, .016, .0125, .008, .003]) * (1 + .08*j)))
            for i, a in enumerate(np.linspace(-2.6, 2.9, 11)):            # the crown
                j = rng.uniform(-1, 1)
                locks.append((bez(on(a - .5, 1.38, .010), on(a - .3, 1.12, .020), on(a, .85, .018), on(a + .20, .58 + .04*j, .010), 8), np.linspace(.016, .004, 8)))
        def f(p):
            x, y, z = p.T
            line = -.058 + .142 * step(-.004, .092, z) + .012*step(.07, .11, np.abs(x))*step(.02, .07, z)
            a = np.arctan2(x, z)
            d = self.scalp(p, .0085) + .0010*np.sin(a*46 + y*40) + .0006*np.sin(a*25 - y*70)
            d = smax(d, line - y, .008)
            for s in (-1, 1): d = smax(d, -ell(p, (.118*s, -.016, .004), (.024, .034, .023)), .005)
            for L, r in locks: d = smin(d, tube(p, L, r, .006), .009)
            for s in (-1, 1): d = smin(d, tube(p, [(.1135*s, .030, .040), (.1105*s, -.004, .040)], [.007, .004], flat=((1, 0, 0), .6)), .006)
            return d
        self.headspace("hair", f, (-.17, -.12, -.17), (.17, .21, .18), .0030, "hair")

    def toque(self):
        def f(p):
            x, y, z = p.T
            a = np.arctan2(x, z + .006)
            rib = .0019*np.abs(np.sin(a*21))
            q = p.copy(); q[:, 1] -= .10*z*0
            dome = ell(q, (0, .058, -.010), (.136, .142, .139)) - rib*step(.21, .12, y)
            dome = smax(dome, .062 - y, .01)
            r = np.hypot(x/.1375, (z + .008)/.1400)
            tilt = y - (.066 + .10*(z)*.35)
            band = smax(np.abs((r - 1)*.138) - .0085, np.abs(tilt) - .0225, .012) - .003 - rib*1.2
            return smin(dome, band, .004)
        self.headspace("toque", f, (-.17, .01, -.18), (.17, .22, .17), .0030, "toque")
        rng = np.random.default_rng(3)
        D = rng.normal(size=(150, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
        def pom(p):
            q = p - np.array([0, .222, -.010]); r = np.linalg.norm(q, axis=1)
            u = q / np.maximum(r, 1e-6)[:, None]
            m = (u @ D.T).max(1)
            return (r - .037 - .010*step(.93, 1.0, m)) * .8
        self.headspace("pompom", pom, (-.06, .16, -.07), (.06, .28, .05), .0024, "pompom")

    # ---------- a skirt ----------
    def skirt(self):
        n, m = 132, 15
        a = np.linspace(0, 2*np.pi, n, endpoint=False); T = np.linspace(0, 1, m)
        for li, (len_, flare, wv, ph, am, mat) in enumerate([(.205, .115, 11, 0, .017, "skirt"), (.150, .125, 13, .9, .018, "sheer")]):
            X = []
            for t in T:
                y = 1.046 - .004*li - len_*t*(1 + .10*np.cos(a + np.pi)*1.0) - .05*t*t*0
                P = np.stack([np.sin(a)*.3, np.minimum(y, 1.05), np.cos(a)*.3], 1)
                d = -np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)
                P2 = P.copy(); P2[:, 1] = np.maximum(P[:, 1], .955)       # over the hips, then falling free
                Q = self.hit(lambda q: self.torso(q) - .0100 - .002*li, P2, d, 40)
                R = np.hypot(Q[:, 0], Q[:, 2]) + flare*t**1.35 + am*t**1.3*np.sin(a*wv + ph) + .005*t*np.sin(a*5 + ph*3)
                X.append(np.stack([np.sin(a)*R, P[:, 1] + .006*t*np.cos(a*wv + ph), np.cos(a)*R*.94], 1))
            X = np.concatenate(X)
            F = [[k*n+i, (k+1)*n+i, (k+1)*n+(i+1) % n, k*n+(i+1) % n] for k in range(m-1) for i in range(n)]
            self.add("skirt%d" % li, X, F, mat, None, skirt=np.repeat(T, n), thick=.0018)
        f = lambda P: smax(np.abs(self.torso(P) - .0105) - .0026, np.abs(P[:, 1] - 1.043) - .0065, .003)
        self.part("waistband", f, (-.17, 1.02, -.13), (.17, 1.065, .13), .0026, "accent")

    # ---------- skates ----------
    def skate(self, n, s):
        M = self.J[n+"ft"]
        put = lambda X: X @ M[:3, :3].T + M[:3, 3]
        def outline(p, grow=0):
            z = p[:, 2]
            w = spline([-.082, -.074, -.05, -.01, .04, .09, .125, .16, .185, .200], [.004, .018, .0305, .0325, .0315, .0385, .0405, .0360, .0235, .004], z) + grow
            c = spline([-.08, 0, .10, .2], [0, 0, .002, -.004], z) * s
            return np.maximum(np.abs(p[:, 0] - c) - w, np.maximum(-.080 - grow - z, z - .199 - grow)) * .85
        def boot(p, plain=False):
            shaft = loft(p, [(-.075, .036, .062, .066, .006), (-.03, .0365, .054, .065, .002), (.01, .0360, .047, .060, .002), (.045, .0385, .046, .056, .006), (.085, .0430, .050, .056, .010)])
            fp = p.copy(); fp[:, 0] -= spline([-.08, 0, .10, .2], [0, 0, .002, -.004], p[:, 2]) * s
            foot = loft(fp, [(-.078, .012, .030, .02, -.105), (-.06, .031, .050, .03, -.105), (-.01, .0345, .062, .03, -.104), (.04, .0340, .052, .03, -.104), (.09, .0405, .038, .03, -.104), (.13, .0420, .029, .03, -.106), (.165, .0370, .023, .03, -.108), (.190, .0230, .015, .02, -.110), (.199, .008, .006, .01, -.112)], axis=2)
            d = smin(shaft, foot, .045)
            d = smax(d, -.127 - p[:, 1], .010)
            d = smax(d, p[:, 1] - .078 - .10*(p[:, 2] - .01), .010)
            return d if plain else smax(d, -smax(shaft + .0075, .040 - p[:, 1], .006), .003)  # hollow at the top, where the leg goes in
        slit = lambda p: smax(boot(p), -smax(smax(np.abs(np.abs(p[:, 0]) - .0165) - .0010, -.0028 - boot(p, True), .001), np.maximum(.030 - p[:, 2], p[:, 2] - .135), .001), .0012)
        col = lambda p: smin(slit(p), np.abs(boot(p, True)) + np.abs(p[:, 1] - .067 - .10*(p[:, 2] - .01))*.75 - .0085, .006)
        X, F = trace(col, (-.075, -.14, -.095), (.075, .10, .215), .0028*self.fine); self.add("boot."+n, put(X), F, "boot", n+"ft")
        tongue = lambda p: smax(loft(p, [(.02, .024, .010, .008, .046), (.07, .0255, .009, .008, .0545), (.098, .0225, .0075, .0065, .0625), (.110, .0165, .006, .005, .0665), (.117, .007, .003, .003, .069)]), .02 - p[:, 1], .004)
        X, F = trace(tongue, (-.04, .01, .02), (.04, .13, .09), .0026*self.fine); self.add("tongue."+n, put(X), F, "boot", n+"ft")
        # A stacked sole and a tall heel.
        sole = lambda p: smax(outline(p, .0015), np.abs(p[:, 1] + .1305) - .0040, .002)
        heel = lambda p: smax(smax(outline(p, -.001 + 0*p[:, 0]) , p[:, 2] - .002 - .25*(p[:, 1] + .13), .003), np.abs(p[:, 1] + .1420) - .0100, .003)
        X, F = trace(lambda p: np.minimum(sole(p), heel(p)), (-.06, -.158, -.09), (.06, -.12, .21), .0022*self.fine); self.add("sole."+n, put(X), F, "sole", n+"ft")
        # Laces, laid on the boot: crossing up the foot, then round the hooks.
        fb = lambda p: boot(p, True)
        base = bez((0, -.052, .150), (0, -.036, .098), (0, -.018, .070), (0, .062, .060), 10)
        dirs = np.linspace(0, 1, 10)[:, None]; dirs = (1-dirs)*np.array([0, -1, -.25]) + dirs*np.array([0, -.10, -1.]); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        def lay(P, d): return self.hit(fb, P - d*.06, d, 50)
        row = np.stack([lay(base + np.array([x*.0175, 0, 0]), dirs) for x in (-1, 0, 1)])   # left, middle, right of each row
        L = []
        for i in range(9):
            up = lambda q, i: q - dirs[i]*.0032
            L.append((np.array([up(row[0][i], i), up((row[1][i] + row[1][i+1])/2, i) - dirs[i]*.0012, up(row[2][i+1], i+1)])))
            L.append((np.array([up(row[2][i], i), up((row[1][i] + row[1][i+1])/2, i) - dirs[i]*.0002, up(row[0][i+1], i+1)])))
        top = row[1][9] - dirs[9]*.006
        for q in (-1, 1):
            L.append(np.array([top, top + (.012*q, .012, .008), top + (.022*q, .006, .012), top + (.016*q, -.010, .010), top]))
            L.append(np.array([top, top + (.007*q, -.016, .008), top + (.012*q, -.034, .010)]))
        def smooth(P, k=8):
            t = np.arange(len(P)); u = np.linspace(0, len(P)-1, (len(P)-1)*k + 1)
            return np.stack([spline(t, P[:, i], u) for i in range(3)], 1)
        self.add("laces."+n, *self.wires([put(smooth(q)) for q in L], .0019), "lace", n+"ft")
        eye = [row[k][i] - dirs[i]*.0008 for i in range(8) for k in (0, 2)]
        X0, F0 = self.ball(8, 6)
        self.add("eyelets."+n, put(np.concatenate([X0*.0036 + e for e in eye])), np.concatenate([np.array(F0) + i*len(X0) for i in range(len(eye))]), "steel", n+"ft")
        self.parts.append(dict(name="blade."+n, blade=(M, s), mat="blade", rigid=n+"ft"))

    @staticmethod
    def ball(n, m):
        X, F = [], []
        for j in range(m+1):
            for i in range(n):
                t, p = np.pi*j/m, 2*np.pi*i/n
                X.append((np.sin(t)*np.cos(p), np.cos(t), np.sin(t)*np.sin(p)))
        for j in range(m):
            for i in range(n): F.append([j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i])
        return np.array(X), F

    @staticmethod
    def wires(lines, r, n=8):
        X, F, b = [], [], 0
        for P in lines:
            t = np.gradient(P, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
            u = np.cross(t, (.31, .17, .93)); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(t, u)
            for i in range(len(P)):
                for a in np.linspace(0, 2*np.pi, n, endpoint=False): X.append(P[i] + r*(np.cos(a)*u[i] + np.sin(a)*v[i]))
            for i in range(len(P)-1):
                for k in range(n): F.append([b+i*n+k, b+i*n+(k+1) % n, b+(i+1)*n+(k+1) % n, b+(i+1)*n+k])
            b += len(P)*n
        return np.array(X), np.array(F)
