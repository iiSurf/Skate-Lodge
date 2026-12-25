"""Hair, beards and makeup for the skater (the owner, 2026-12-24: "more hairstyle options for the 3-D models"). Each one is
its own small part on the same head, so any of them can be swapped. Everything here is our own shape, sculpted by script.
Blender -b -P hair.py -- <folder> <name> [name...]     a name is a style, or "face" for eyes, makeup and beards.
Space: the head's own, before its size: x left, y up, z forward; the brow is at y .03, the chin at -.11, the ears at x .11."""
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from shapes import *
from skater import Skater
import looks

SK = Skater(dict(looks.NIA, cute=3)); HS, H = SK.hs, SK.J["head"]
C, R0 = np.array([0, .036, -.006]), np.array([.117, .121, .121])
rng = np.random.default_rng(11)
FAR = 9.


def u(a, e):  # a direction: a round from the front (left is +), e up
    return np.array([np.sin(a)*np.cos(e), np.sin(e), np.cos(a)*np.cos(e)])
def on(a, e, up=0.): return C + u(a, e)*(R0 + up)
def slerp(d0, d1, n):
    w = np.arccos(np.clip(d0 @ d1, -1, 1)); t = np.linspace(0, 1, n)[:, None]
    return (np.sin((1-t)*w)*d0 + np.sin(t*w)*d1)/np.sin(w) if w > 1e-4 else np.repeat(d0[None], n, 0)
def over(d0, d1, up0, up1, n=9):
    """Along the head from one direction to another."""
    t = np.linspace(0, 1, n)[:, None]
    return C + slerp(d0, d1, n)*(R0 + up0 + (up1 - up0)*t)
def mid(m): return u(0, m) if m < np.pi/2 else u(np.pi, np.pi - m)  # the parting: m from the brow over the crown to the nape
def ease(t): return t*t*(3 - 2*t)


def fall(P, end, out=0., back=0., wave=0., turns=1.6, ph=0., n=9):
    """From a lock's last point, straight down to a height, with a drift outward and a wave."""
    a = P[-1]; r = np.array([a[0], 0, a[2]]); r /= np.linalg.norm(r); side = np.array([r[2], 0, -r[0]])
    t = np.linspace(0, 1, n+1)[1:, None]
    Q = a + np.array([0, 1, 0])*(end - a[1])*t + r*(out*np.sin(t*np.pi*.5) + wave*.7*np.sin(ph + t*turns*2*np.pi)*t**.5) + np.array([0, 0, back])*t + side*wave*np.cos(ph + t*turns*2*np.pi)*t**.5
    return np.concatenate([P, Q])


class Locks:
    """Many tapering tubes, each only worked out near itself."""
    def __init__(self, k=.006): self.k, self.L = k, []
    def add(self, pts, r, flat=None, k=None):
        pts = np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), (len(pts),)) if np.ndim(r) == 0 else np.interp(np.linspace(0, 1, len(pts)), np.linspace(0, 1, len(r)), r)
        c = (pts.max(0) + pts.min(0))/2; self.L.append((pts, np.array(r), flat, c, np.linalg.norm(pts - c, axis=1).max() + r.max() + .045, k or self.k))
        return self
    def onto(self, p, d):
        for pts, r, flat, c, R, k in self.L:
            m = np.linalg.norm(p - c, axis=1) < R
            if not m.any(): continue
            q = p[m]; t = np.full(len(q), FAR)
            for i in range(len(pts) - 1):  # each short piece only for the points beside it
                g = np.linalg.norm(q - (pts[i] + pts[i+1])/2, axis=1) < np.linalg.norm(pts[i+1] - pts[i])/2 + max(r[i], r[i+1]) + .045
                if g.any(): t[g] = smin(t[g], cone(q[g], pts[i], pts[i+1], r[i], r[i+1]), .005)
            d[m] = smin(d[m], t, k)
        return d


def cord(p, pts, R, kind, pitch, d, k=.003):
    """A plait of three, or a twist of two, along a path; R along it."""
    pts = np.asarray(pts, float); n = len(pts); R = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(R)), R) if np.ndim(R) else np.full(n, R)
    c = (pts.max(0) + pts.min(0))/2; m = np.linalg.norm(p - c, axis=1) < np.linalg.norm(pts - c, axis=1).max() + R.max() + .045
    if not m.any(): return d
    q = p[m]; T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    r = np.array([pts[:, 0], np.zeros(n), pts[:, 2] + .02]).T; r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6)  # outward from the head
    V = r - (r*T).sum(1, keepdims=True)*T; V /= np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-6); U = np.cross(T, V)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    best = np.full(len(q), 1e9); s, a, b, rr = (np.zeros(len(q)) for _ in range(4)); past = np.zeros(len(q))
    for i in range(n - 1):
        ab = pts[i+1] - pts[i]; raw = (q - pts[i]) @ ab/(ab @ ab); t = np.clip(raw, 0, 1); w = q - pts[i] - t[:, None]*ab; e = np.linalg.norm(w, axis=1)
        g = e < best; best[g] = e[g]; tg = t[g][:, None]
        vv, uu = V[i]*(1-tg) + V[i+1]*tg, U[i]*(1-tg) + U[i+1]*tg
        a[g], b[g] = (w[g]*uu).sum(1), (w[g]*vv).sum(1); s[g] = L[i] + t[g]*(L[i+1] - L[i]); rr[g] = R[i] + t[g]*(R[i+1] - R[i]); past[g] = np.maximum(np.maximum(raw[g] - 1, -raw[g])*(np.linalg.norm(ab)), 0)
    w = 2*np.pi/pitch; out = None
    for j in range(3 if kind == "plait" else 2):
        th = w*s + 2*np.pi*j/(3 if kind == "plait" else 2)
        if kind == "plait": ca, cb, rs = rr*.56*np.sin(th), rr*.30*np.sin(2*th), rr*.56
        else: ca, cb, rs = rr*.50*np.cos(th), rr*.50*np.sin(th), rr*.60
        e = (np.sqrt((a - ca)**2 + (b - cb)**2 + past**2) - rs)*.72
        out = e if out is None else smin(out, e, k*.6)
    d[m] = smin(d[m], out, k)
    return d


def cap(p, up=.0125, part=None, back=-.066, front=.084, ears=.02, groove=None, sides=None):
    """Hair lying close to the head: a hairline that is high over the brow and low at the nape."""
    x, y, z = p.T
    line = back + (front - back)*step(-.010, .098, z)
    if part is not None: line = line + .010*np.exp(-((x - part)/.026)**2)*step(.05, .1, z)
    d = SK.scalp(p, up)
    if groove is not None: d = d + groove(p)
    if part is not None: d = d + .0065*np.exp(-((x - part)/.0045)**2)*step(-.09, -.03, z)*step(.05, .08, y)
    d = smax(d, line - y, .012)
    for s in (-1, 1): d = smax(d, -ell(p, (.118*s, -.014, .002), (ears + .002, .030, ears + .001)), .006)
    return d
def combed(to, a=.0015):
    """Fine lines that all run toward a point."""
    B = np.asarray(to, float); ax = B/np.linalg.norm(B); e1 = np.cross([0, 0, 1.], ax); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    def g(p):
        th = np.arctan2(p @ e2, p @ e1); far = np.linalg.norm(p - B, axis=1)
        return (a*np.sin(th*34) + a*.7*np.sin(th*19 + 1.3))*step(.03, .09, far)
    return g
def coil(p, B, r, w, twist=3, seed=0.):
    """A wound bun around a place, facing away from the head."""
    B = np.asarray(B, float); ax = B - C; ax /= np.linalg.norm(ax); e1 = np.cross(ax, [.13, .2, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    b = p - B; h, a, c = b @ ax, b @ e1, b @ e2; rr = np.hypot(a, c); th = np.arctan2(c, a) + seed
    k = np.sqrt((rr - r)**2 + (h*.95)**2) - (w + w*.11*np.sin(th*twist + h*150 + rr*70) + w*.05*np.sin(th*11 + h*260))
    m = np.sqrt(rr**2 + (h - w*.45)**2) - (w*.95 + w*.06*np.sin(th*5 + rr*300))
    return smin(k, m, .007)


def strands(L, n=2, end=-.055, x=.106, z=.050, r=.006):
    """Fine loose pieces in front of the ears."""
    for s in (-1, 1):
        for i in range(n): L.add(bez((x*.99*s, .056 - .01*i, z - .004), (x*1.09*s, .02, z + .010 + .006*i), (x*1.03*s, end*.4, z + .014), (x*(.96 - .05*i)*s, end + .02*i, z + .018 + .006*i), 10), [r, r*.9, r*.5, .0012])
    return L


# ---------- the styles ----------
def fringe(L, part=.03, long=1.0):
    for a, h, w in ((0, 0, .021), (.35, -.006, .020), (.7, -.012, .018)):
        L.add(bez((part + .002, .139 - a*.012, .062 + a*.022), (-.020, .132 - a*.01, .108 + a*.012), (-.084, .092 + h*long, .092 + a*.006), (-.119, .022 + h*1.5*long, .026 + a*.012), 12), np.array([.013, .010])*(w/.02), None)
    for a, w in ((0, .020), (.5, .017)):
        L.add(bez((part, .139 - a*.012, .062 + a*.022), (.056, .130 - a*.01, .098 + a*.012), (.098, .086 - a*.01, .080 + a*.008), (.1185, .022, .024 + a*.012), 12), np.array([.012, .010])*(w/.02))
    return L

def long_hair(end, wave, r, n=12, out=.012, turns=1.5, part=0., k=.007, chop=0., back=.012):
    L = Locks(k)
    for lay in range(2):
        for s in (-1, 1):
            for i in range(n):
                f = (i + .5*lay)/(n - 1)
                if f > 1: continue
                j = rng.uniform(-1, 1); a = s*(1.02 + 2.1*f)
                d0 = mid(.70 + 1.75*f) + np.array([part*6*(1 - f), 0, 0]); d0 /= np.linalg.norm(d0)
                P = over(d0, u(a, -.22), .012, .017 + .004*lay, 10)
                e = end*(1 - .10*(1 - f)) + .014*j + chop*rng.uniform(0, 1)
                L.add(fall(P, e, out*(1.2 - .5*f), back*np.sin(min(f*1.6, 1)*np.pi/2)*(1 if f < .5 else .6), wave*(1 + .2*j), turns, ph=i*1.1 + lay*2, n=12), [r*.55, r, r*1.05, r, r*.8, .003], None)
    return L

def loose(p):
    d = cap(p, .014, part=.0); return LOOSE.onto(p, d)
def waves(p):
    d = cap(p, .015, part=.0); return WAVES.onto(p, d)
def shoulder_curls(n, end, coilr, tr, turns, seed, top=.0):
    L = []; g = np.random.default_rng(seed)
    for s in (-1, 1):
        for i in range(n):
            f = i/(n - 1); a = s*(1.0 + 2.12*f) + g.uniform(-.05, .05)
            for lay in range(2):
                b = on(a, .30 - .42*lay + g.uniform(-.08, .08), .016 + .006*lay); r = np.array([b[0], 0, b[2]]); r /= np.linalg.norm(r); sd = np.array([r[2], 0, -r[0]])
                e = end + g.uniform(-.02, .02) + .02*(1 - f) + .05*(1 - lay); ph = g.uniform(0, 6.3); t = np.linspace(0, 1, 110)[:, None]
                c = b + np.array([0, 1, 0])*(e - b[1])*t + r*(.030*np.sin(t*np.pi*.6) + .006*lay)
                w = turns*(b[1] - e)*2*np.pi*t + ph; q = coilr*np.minimum(1, t*5 + .2)
                L.append(c + r*q*np.cos(w) + sd*q*np.sin(w)*s)
    return L
def curls(p):
    d = cap(p, .017, part=.0, groove=lambda q: .0022*np.sin(q[:, 0]*95 + 5*np.sin(q[:, 2]*38))*np.sin(q[:, 1]*80 + 4*np.sin(q[:, 2]*50)))
    return d
def springs():
    """Little curls that frame the face: one in front of each ear, and a few short ones over the brow. None crosses an eye."""
    L = []
    for a, e0, y1, cr, n, out in [(s*x, e, y, .0105, q, o) for s in (-1, 1) for x, e, y, q, o in ((1.10, .42, -.088, 6.0, .006), (.98, .60, -.030, 4.2, .008))] + [(x, .74 - .10*abs(x), .072 - .012*abs(x), .0088, 1.9, .010) for x in (-.66, -.34, -.02, .32, .64)]:
        b = on(a, e0, .014); t = np.linspace(0, 1, 60)[:, None]; r_ = np.array([np.sin(a), 0, np.cos(a)]); sd = np.array([r_[2], 0, -r_[0]]); y = b[1] + (y1 - b[1])*t
        w = np.sqrt(np.clip(1 - ((y - C[1])/(R0[1] + .012))**2, .05, 1)); c = np.concatenate([(R0[0] + .010)*w*np.sin(a), y, C[2] + (R0[2] + .010)*w*np.cos(a)], 1) + r_*out*t
        L.append(c + (r_*np.cos(n*2*np.pi*t) + sd*np.sin(n*2*np.pi*t))*cr*np.minimum(1, t*4 + .3))
    return L
def twist_paths():
    out = []; g = np.random.default_rng(4)
    for row, (e, n, r0) in enumerate([(1.02, 5, .010), (.55, 8, .012), (.12, 10, .010)]):
        for s in (-1, 1):
            for i in range(n):
                f = i/(n - 1); a = s*((.62, .98, 1.12)[row] + (2.3, 2.06, 1.98)[row]*f) + g.uniform(-.03, .03)
                d1 = u(a if row else s*(1.12 + 1.95*f), -.12); P = over(u(a, e), d1, r0, .020 + .010*(2 - row)/2, 9)
                out.append(fall(P, -.150 + g.uniform(-.016, .016) + .012*(1 - f), .026 - .006*row, 0, .003, 1, g.uniform(0, 6), n=9))
    for a, e0, s in ((.25, 1.12, 1), (-.10, 1.12, -1)):  # two that fall beside the face
        out.append(fall(over(u(a, e0), u(1.0*s, .05), .012, .020, 9), -.135, .010, 0, .003, 1, 0, n=9))
    return out
def twists(p): return cap(p, .012, groove=lambda q: .0016*np.sin(q[:, 0]*120)*np.sin(q[:, 2]*120))
def ropes(paths, R, pitch=None, sides=6, step_=.0085):
    """Thin cords made straight as tubes: a twist of two (pitch), or a plain curl. Points, triangles, and a shade each."""
    XX, TT, SS, at = [], [], [], 0
    for P in paths:
        P = np.asarray(P, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(4, int(L[-1]/step_)); l = np.linspace(0, L[-1], n)
        P = np.stack([np.interp(l, L, P[:, i]) for i in range(3)], 1); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        V = P - C; V[:, 1] *= .2; V -= (V*T).sum(1, keepdims=True)*T; V /= np.linalg.norm(V, axis=1, keepdims=True); U = np.cross(T, V)
        rr = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(R)), R); fi = np.arange(sides)*2*np.pi/sides
        if pitch: de = fi[None] - (l*2*np.pi/pitch)[:, None]; k = np.maximum(*[.50*np.cos(de + q) + np.sqrt(np.maximum(.36 - .25*np.sin(de + q)**2, .0)) for q in (0, np.pi)])
        else: k = np.ones((n, sides))
        X = P[:, None] + (rr[:, None]*k)[..., None]*(U[:, None]*np.cos(fi)[None, :, None] + V[:, None]*np.sin(fi)[None, :, None])
        sh = np.clip((k - .55)*1.4 + .30, 0, 1)*.62 + .38*(np.sin(fi)[None]*.5 + .5) if pitch else np.repeat((np.sin(fi)*.30 + .72)[None], n, 0)
        X, sh = np.concatenate([X.reshape(-1, 3), P[:1], P[-1:] + T[-1:]*.006]), np.concatenate([sh.ravel(), [.5, .6]])
        i, j = np.meshgrid(np.arange(n - 1), np.arange(sides), indexing="ij"); a, b = i*sides + j, i*sides + (j + 1) % sides
        F = np.concatenate([np.stack([a, b, a + sides], -1).reshape(-1, 3), np.stack([b, b + sides, a + sides], -1).reshape(-1, 3), [[n*sides, (q + 1) % sides, q] for q in range(sides)], [[n*sides + 1, (n-1)*sides + q, (n-1)*sides + (q + 1) % sides] for q in range(sides)]])
        XX.append(X); TT.append(F + at); SS.append(sh); at += len(X)
    return np.concatenate(XX), np.concatenate(TT), np.concatenate(SS)
def below(paths): return [q for q in (P[np.argmax((P[:, 1] < .040 + .035*P[:, 2]) | (np.arange(len(P)) > len(P) - 6)):] for P in paths) if len(q) > 3]
def tuft(L, a, b, r): return L.add([a, (np.array(a) + b)/2, b], [r*.7, r, .002])
def hang(s, end=-.275, x0=.108, y0=-.050, z0=.006):
    return bez((x0*s, y0, z0), (.128*s, y0 - .055, z0 + .040), (.104*s, end + .10, .104), (.092*s, end, .100), 30)
def braids(p):
    d = cap(p, .0135, part=.0, groove=combed((0, -.02, -.10)))
    d = BRAIDS.onto(p, d)
    for s in (-1, 1): d = cord(p, hang(s), [.0215, .0235, .0235, .020, .0145], "plait", .062, d, .003)
    d = cord(p, np.concatenate([over(u(1.45, .10), u(.0, 1.02), .014, .017, 14), over(u(0, 1.02), u(-1.45, .10), .017, .014, 14)[1:]]), [.0135, .0155, .0135], "plait", .044, d, .003)
    return d
def french(p):
    d = cap(p, .0105, part=.0, groove=lambda q: .0013*np.sin(q[:, 2]*150 + np.abs(q[:, 0])*60))
    d = FRENCH.onto(p, d)
    for s in (-1, 1):
        A = over(u(.30*s, .80), u(1.35*s, .62), .010, .013, 10); B = over(u(1.35*s, .62), u(2.25*s, -.32), .013, .012, 10)[1:]
        d = cord(p, np.concatenate([A, B]), [.0130, .0165, .0175, .0165], "plait", .043, d, .003)
        q = B[-1]; d = cord(p, bez(q, q + (.022*s, -.05, .02), (.112*s, -.17, .085), (.094*s, -.265, .100), 28), [.0165, .0180, .0170, .0120], "plait", .050, d, .003)
    return d
def buns(p):
    d = cap(p, .0115, part=.0, groove=lambda q: np.where(q[:, 0] > 0, combed((.09, .14, -.02))(q), combed((-.09, .14, -.02))(q)))
    for s in (-1, 1): d = smin(d, coil(p, on(.95*s*1.5, .92, .024), .0245, .0200, 3, s), .010)
    return BUNS.onto(p, d)
def messy(p):
    d = cap(p, .0135, groove=combed((.026, .030, -.126)))
    B = (.030, .030, -.150); d = smin(d, coil(p, B, .034, .0230, 2, .7), .012)
    return MESSY.onto(p, d)
def topknot(p):
    d = cap(p, .0140, groove=combed((0, .17, -.03)))
    d = smin(d, coil(p, (0, .194, -.030), .030, .0275, 3, .3), .012)
    return TOP.onto(p, d)
def pony(p):
    d = cap(p, .0115, groove=combed((0, .118, -.112)))
    return PONY.onto(p, d)
def bun(p):
    B = np.array([0, .128, -.092]); d = cap(p, .0125, groove=combed(B)); d = smin(d, coil(p, B*1.16, .0265, .0215), .010)
    return BUN.onto(p, d)

def fade(p, top=.012, low=.0012, a=.07, b=.0):
    """Clipped sides: thick above, close to nothing by the ears and nape."""
    x, y, z = p.T
    up = low + (top - low)*step(b, a, y)
    d = SK.headd(p*HS @ H[:3, :3].T + H[:3, 3])/HS - up
    line = -.052 + .142*step(-.004, .092, z) + .010*step(.07, .11, np.abs(x))*step(.02, .07, z)
    d = smax(d, line - y, .004)
    for s in (-1, 1): d = smax(d, -ell(p, (.118*s, -.016, .004), (.022, .032, .021)), .004)
    return d
def grown(p, up=.0095):
    x, y, z = p.T
    line = -.062 + .146*step(-.004, .092, z) + .010*step(.07, .11, np.abs(x))*step(.02, .07, z); a = np.arctan2(x, z)
    d = SK.scalp(p, up) + .0010*np.sin(a*46 + y*40) + .0006*np.sin(a*25 - y*70); d = smax(d, line - y, .008)
    for s in (-1, 1): d = smax(d, -ell(p, (.118*s, -.016, .004), (.023, .033, .022)), .005)
    return d
def chunk(L, a0, e0, a1, e1, r, up0=.008, up1=.020, lift=.016, j=.0):
    P0, P1 = on(a0, e0, up0), on(a1, e1, up1); m = u((a0 + a1)/2, (e0 + e1)/2)
    A = slerp(u(a0, e0), u(a1, e1), 7); t = np.linspace(0, 1, 7)[:, None]
    return L.add(C + A*(R0 + up0 + (up1 - up0)*t + lift*np.sin(t*np.pi*.8)), np.array([.7, 1, 1.05, .90, .34])*r*(1 + j))
def crown(p, y0): return smax(SK.scalp(p, .0095) + .0010*np.sin(np.arctan2(p[:, 0], p[:, 2])*46), y0 - .030*step(-.02, -.10, p[:, 2]) + .022*step(.05, .10, p[:, 2]) - p[:, 1], .012)
def crop(p): return CROP.onto(p, crown(p, .074))
def quiff(p): return QUIFF.onto(p, crown(p, .080))
def shag(p): return SHAG.onto(p, grown(p, .012))
def sweep(p): return SWEEP.onto(p, grown(p, .011))
def curly(p): return CURLY.onto(p, grown(p, .015))
def buzz(p):
    d = fade(p, .0034, .0014, .05, -.01); return d + .0004*np.sin(p[:, 0]*400)*np.sin(p[:, 1]*400)*np.sin(p[:, 2]*400)
def coils(p):
    x, y, z = p.T; q = p - np.array([0, .052, -.020]); line = -.060 + .148*step(-.004, .098, z)
    d = ell(p, (0, .060, -.022), (.158, .152, .150))
    n = np.linalg.norm(q, axis=1)[:, None]; m = ((q/np.maximum(n, 1e-6)) @ COILS.T).max(1); d = d - .0125*step(.9905, 1.0, m)
    d = smax(d, line - y - .015*step(.10, .15, np.abs(x)), .018)
    for s in (-1, 1): d = smax(d, -ell(p, (.132*s, -.020, .024), (.030, .034, .032)), .010)
    return smin(d, grown(p, .008), .010)


def make():
    global LOOSE, WAVES, CURLS, TWISTS, BRAIDS, FRENCH, BUNS, MESSY, TOP, PONY, BUN, CROP, QUIFF, SHAG, SWEEP, CURLY, COILS, PEEK
    LOOSE = long_hair(-.300, .006, .0205, 11, .012, 1.0); WAVES = long_hair(-.150, .015, .0195, 11, .024, 1.25)
    CURLS = shoulder_curls(9, -.215, .0135, .0098, 20, 5); TWISTS = twist_paths(); CURLS = CURLS + springs()
    BRAIDS = strands(Locks(.004), 2, -.075)
    for s in (-1, 1):
        e = hang(s)[-1]; tuft(BRAIDS, e, e + (0, -.042, .004), .016)
    FRENCH = strands(Locks(.004), 2, -.090, r=.005)
    for s in (-1, 1): tuft(FRENCH, (.094*s, -.265, .100), np.array([.092*s, -.305, .101]), .0125)
    BUNS = Locks(.004)
    for s in (-1, 1): BUNS.add(bez((.030*s, .140, .080), (.090*s, .112, .112), (.112*s, .02, .086), (.101*s, -.092, .094), 16), [.0085, .0105, .0098, .0078, .0024])
    MESSY = strands(fringe(Locks(.006), .036, 1.6), 2, -.085, r=.0065)
    for i in range(7):
        a = i*.9 + .3; B = np.array([.032, .030, -.165]); q = np.array([np.cos(a), np.sin(a), .1])
        MESSY.add(bez(B + q*.012, B + q*.052 + (0, 0, -.032), B + q*(.074 + .012*(i % 3)) + (0, .006, -.004), B + q*(.062 + .026*(i % 2)) + (.012, .016, .012), 9), [.008, .009, .006, .0014])
    TOP = strands(fringe(Locks(.006), .020, 2.2), 2, -.110, r=.0068)
    for i in range(9):
        a = i*.7; B = np.array([0, .206, -.030]); q = np.array([np.cos(a), .25*np.sin(a*2), np.sin(a)])
        TOP.add(bez(B + q*.004 + (0, .018, 0), B + q*.040 + (0, .040, 0), B + q*.064 + (0, .010, 0), B + q*.046 + (0, -.030, 0), 9), [.0075, .0100, .0095, .0060])
    PONY = strands(Locks(.006), 1, -.060); T0 = np.array([0, .122, -.120])
    PONY.add([T0 + (0, -.004, .016), T0 + (0, .010, -.020)], [.020, .0185])
    for i in range(9):
        a = (i - 4)*.42; w = np.array([np.sin(a), 0, 0]); g = rng.uniform(-1, 1)
        PONY.add(bez(T0 + w*.008 + (0, .008, -.012), T0 + w*.040 + (0, .062 - .006*abs(i - 4), -.060), T0 + w*.058 + (0, -.05, -.118 + .010*abs(i - 4)), (w[0]*.046 + .010*g, -.205 + .020*abs(g) + .010*abs(i - 4), -.128 + .006*(i % 2)), 14), [.011, .0175, .0190, .0165, .003])
    BUN = strands(fringe(Locks(.006)), 1, -.058)
    CROP = Locks(.0055); g = np.random.default_rng(2)
    for i in range(8): f = i/7 - .5; j = g.uniform(-1, 1); chunk(CROP, f*1.5 + .30, 1.30, f*2.2 + .06*j, .76 + .05*j, .0175, .010, .016, .012, .1*j)
    for i in range(8):  # a soft fringe, brushed to one side
        f = i/7 - .5; j = g.uniform(-1, 1); chunk(CROP, f*1.5 + .34, 1.02, f*2.05 - .06 + .05*j, .25 + .10*abs(f) + .045*j, .0165, .010, .012, .012, .1*j)
    for q, (e0, e1, n) in enumerate(((1.30, .80, 9), (.95, .46, 13), (.70, .26, 14))):
        for i in range(n): a = np.pi + (i - (n-1)/2)*(4.3/n); j = g.uniform(-1, 1); chunk(CROP, a, e0, a + .1*j, e1 + .05*j, .0145, .008, .008, .006, .1*j)
    QUIFF = Locks(.006)
    for r in range(3):
        for i in range(8):
            f = i/7 - .5; j = g.uniform(-1, 1); b = on(f*1.75, .62 + r*.26, .006); t = np.array([f*.048 + .010 + .005*j, .052 - .010*r + .005*j, .010 - .036*r - .012*abs(f)])
            QUIFF.add(bez(b, b + (f*.03, .030, .030 - .008*r), b + t*.8 + (0, .012, .012), b + t + (.005, -.004 + .003*j, -.020), 9), np.array([.013, .0180, .0175, .0130, .0050])*(1 + .08*j))
    for i in range(11): a = np.pi + (i - 5)*.33; j = g.uniform(-1, 1); chunk(QUIFF, a, 1.42, a + .12*j, .74 + .05*j, .0155, .012, .012, .010, .1*j)
    for i in range(13): a = np.pi + (i - 6)*.33; j = g.uniform(-1, 1); chunk(QUIFF, a, .98, a + .12*j, .44 + .05*j, .0150, .009, .008, .006, .1*j)
    SHAG = Locks(.0055)
    for r, (e0, e1, n, w) in enumerate([(1.10, .235, 9, .95), (1.25, .36, 8, .80)]):
        for i in range(n): f = (i/(n - 1) - .5)*2; j = g.uniform(-1, 1); chunk(SHAG, f*w*.55 - .12, e0, f*w + .12 + .06*j, e1 + .05*j - .02*abs(f), .0150, .012, .017 + .005*r, .016, .1*j)
    for s in (-1, 1):
        for i in range(10): f = i/9; j = g.uniform(-1, 1); a = s*(1.08 + 2.0*f); L1 = over(mid(1.2 + 1.0*f), u(a, -.10 - .28*f + .06*j), .012, .020, 9); SHAG.add(fall(L1, L1[-1][1] - .020 - .022*f, .014, -.006*f, .003, 1, i, n=4), [.009, .0155, .0165, .0150, .0024])
    SWEEP = Locks(.0060)
    way = lambda x, m: (lambda v: v/np.linalg.norm(v))(np.array([x, np.sin(m), np.cos(m)]))
    for i in range(15):  # off the brow, up a little, and back to the nape
        x = (i/14 - .5)*2; j = g.uniform(-1, 1); w = x*abs(x)**.35*2.1; m = np.linspace(.60 - .40*x*x, 2.75 - .20*abs(x) + .08*j, 17); up = .010 + (.022 - .014*x*x)*np.exp(-((m - .98)/.40)**2) + .003*np.sin(m*3 + i) - .012*(1 - step(.0, .30, m - m[0]))
        SWEEP.add(np.array([C + way(w*(1 - .30*step(.9, 2.6, q)) + .05*np.sin(q*2.4 + j), q)*(R0 + k) for q, k in zip(m, up)]), np.array([.0050, .0150, .0180, .0170, .0150, .0120, .0040])*(1 + .06*j))
    SWEEP.add(over(u(.20, .95), u(.46, .16), .016, .009, 10) + np.array([0, 0, .010])*np.sin(np.linspace(0, 1, 10)*np.pi)[:, None], [.0060, .0082, .0070, .0016])  # and one piece that never stays back
    PEEK = Locks(.0045); g = np.random.default_rng(4)
    for i in range(6): f = i/5 - .5; j = g.uniform(-1, 1); chunk(PEEK, f*1.50 + .26, .40, f*1.75 + .03*j, -.045 + .10*abs(f) + .05*j, .0130, .004, .006, .005, .08*j)
    for s in (-1, 1):
        for i in range(2): chunk(PEEK, s*(1.18 + .16*i), .36, s*(1.20 + .14*i), -.13 + .09*i, .0110, .003, .006, .003)
    CURLY = Locks(.0035); G = 250
    for i in range(G):
        y = 1 - 1.62*(i + .5)/G; a = i*2.39996; e = np.arcsin(np.clip(y, -1, 1)); a = (a + np.pi) % (2*np.pi) - np.pi
        if e < .50 - .62*step(.75, 1.25, abs(a)) - .32*step(1.7, 2.6, abs(a)): continue
        j = g.uniform(-1, 1, 4); b = on(a, e, .014); n_ = b - C; n_ /= np.linalg.norm(n_); s1 = np.cross(n_, [j[0], 1, j[1]]); s1 /= np.linalg.norm(s1); s2 = np.cross(n_, s1); t = np.linspace(0, 1, 13)[:, None]*(1.55 + .3*j[2])*2*np.pi + j[3]*3
        CURLY.add(b + (s1*np.cos(t) + s2*np.sin(t))*np.linspace(.0145, .0035, 13)[:, None] + n_*(t - t[0])/(2*np.pi)*.0075, [.0060, .0082, .0088, .0080])
    k = np.arange(300) + .5; ph = np.arccos(1 - 2*k/300); th = np.pi*(1 + 5**.5)*k; COILS = np.stack([np.cos(th)*np.sin(ph), np.cos(ph), np.sin(th)*np.sin(ph)], 1)


LONG, SHORT = ((-.20, -.36, -.24), (.20, .29, .19)), ((-.19, -.13, -.19), (.19, .24, .19))
STYLES = dict(loose=(loose, LONG, 7600), waves=(waves, LONG, 7600), curls=(curls, LONG, 5200), twists=(twists, LONG, 2400), braids=(braids, LONG, 8600), french=(french, LONG, 8800), buns=(buns, LONG, 5200),
              messy=(messy, ((-.19, -.16, -.29), (.20, .24, .19)), 7000), topknot=(topknot, ((-.19, -.16, -.19), (.19, .32, .19)), 6600), pony=(pony, ((-.19, -.27, -.30), (.19, .24, .19)), 5600), bun=(bun, ((-.19, -.13, -.22), (.19, .27, .19)), 5000),
              crop=(crop, SHORT, 5200), quiff=(quiff, SHORT, 5600), shag=(shag, SHORT, 5600), sweep=(sweep, SHORT, 5200), curly=(curly, SHORT, 9000), buzz=(buzz, SHORT, 2200), coils=(coils, ((-.21, -.13, -.22), (.21, .26, .19)), 9000))


CLIPPED = dict(crop=lambda p: fade(p), quiff=lambda p: fade(p, .012, .0012, .080, .012))
ROPES = dict(twists=lambda: (TWISTS, [.0092, .0100, .0100, .0092, .0066, .0030], .030, 7, .0075), curls=lambda: (CURLS, [.0072, .0098, .0098, .0094, .0050], None, 5, .0095))
def under_hat(f, peek=False):
    """The same hair with a hat on: tucked inside the knit, and nothing standing above its band. Short hair shows a little of
    its fringe, so nobody looks bald in a hat."""
    if peek: h = f; f = lambda p: PEEK.onto(p, h(p))
    def g(p):
        x, y, z = p.T; r = np.hypot(x, z + .008)
        ok = np.minimum(y - (.050 + .035*z) + 2.2*np.maximum(r - .135, 0), ell(p, (0, .058, -.010), (.127, .133, .130)))
        return smax(f(p), ok, .004)
    return g


# ---------- small files ----------
import bpy
BONES = None
def traced(f, box, s=.0030):
    X, F = trace(f, *box, s); n = grad(f, X)
    return X, F, n
def shade(f, X, N):
    """How open each point is: the grooves between locks come out darker."""
    s = np.zeros(len(X))
    for h, w in ((.005, .40), (.011, .35), (.022, .25)): s += w*np.clip(f(X + N*h)/h, 0, 1)
    return np.clip(.42 + .62*s, 0, 1)
def fewer(X, F, tris):
    me = bpy.data.meshes.new("m"); me.from_pydata(X.tolist(), [], [list(dict.fromkeys(q)) for q in F.tolist()]); me.update()
    ob = bpy.data.objects.new("m", me); bpy.context.scene.collection.objects.link(ob)
    n = sum(len(q.vertices) - 2 for q in me.polygons); d = ob.modifiers.new("fewer", "DECIMATE"); d.ratio = min(1, tris/n)
    m2 = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m2.calc_loop_triangles()
    co = np.empty(len(m2.vertices)*3); m2.vertices.foreach_get("co", co); T = np.empty(len(m2.loop_triangles)*3, int); m2.loop_triangles.foreach_get("vertices", T)
    bpy.data.objects.remove(ob); return co.reshape(-1, 3), T.reshape(-1, 3)
BIND = SK.J; NAMES = ["hips", "torso", "neck", "head", "lua", "lfa", "lhand", "lth", "lshn", "lft", "rua", "rfa", "rhand", "rth", "rshn", "rft", "torsoH", "luaH", "ruaH", "lfaH", "rfaH", "lthH", "rthH", "lshnH", "rshnH"]
def write(path, parts):
    """The same layout as the skater's own file, with a shade for each point."""
    pad = lambda b: b + bytes(-len(b) % 4); head, body = dict(bones=NAMES, parts=[]), []
    for q in parts:
        X, T, sh, long = q["X"], q["T"], q["shade"], q.get("long")
        N = np.zeros_like(X); fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
        for i in range(3): np.add.at(N, T[:, i], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        t = step(-.075, -.235, X[:, 1]) if long else np.zeros(len(X))  # the ends of long hair rest on the shoulders
        W = X*HS @ H[:3, :3].T + H[:3, 3]; lo, size = W.min(0), np.maximum(np.ptp(W, axis=0), 1e-6); w1 = np.round(t*255).astype(int)
        o = np.tile([3, 1, 0, 0], (len(X), 1)); w8 = np.stack([255 - w1, w1, 0*w1, 0*w1], 1)
        d = [pad(np.round((W - lo)/size*65535).astype("<u2").tobytes()), pad(np.round(N*127).astype("i1").tobytes()), pad(o.astype("u1").tobytes()), pad(w8.astype("u1").tobytes()), pad(T.astype("<u2").tobytes()), pad(np.round(np.clip(sh, 0, 1)*255).astype("u1").tobytes())]
        assert len(X) < 65536; head["parts"].append(dict(name=q["name"], mat=q["mat"], n=len(X), t=len(T), lo=lo.round(6).tolist(), size=size.round(6).tolist(), **({"fade": True} if q.get("fade") else {"shade": True}))); body += d
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" "*(-len(h) % 4); raw = struct.pack("<I", len(h)) + h + b"".join(body); open(path, "wb").write(raw); return len(raw)

def decal(uv, F, off, a=None, name="", mat="", fade=False):
    """A flat drawing (x, y on the face) laid on the head's own curve."""
    hd = lambda q: SK.headd(q*HS @ H[:3, :3].T + H[:3, 3])/HS
    P = np.concatenate([uv, np.full((len(uv), 1), .22)], 1); P[:, 2] = SK.hit(hd, P); P += grad(hd, P)*off
    ok = np.abs(hd(P) - off) < .0012  # only where the drawing really meets the head
    T = np.array([t for q in F for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]]) if len(set(t)) == 3 and ok[t].all()]); P[~ok] = P[ok].mean(0)
    return dict(name=name, mat=mat, X=P, T=T, shade=np.ones(len(P)) if a is None else np.asarray(a, float), fade=fade)
def patch(x0, x1, y0, y1, nx, ny, alpha):
    x, y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny), indexing="ij"); uv = np.stack([x.ravel(), y.ravel()], 1); i, j = np.meshgrid(np.arange(nx-1), np.arange(ny-1), indexing="ij"); a = (i*ny + j).ravel()
    al = alpha(uv[:, 0], uv[:, 1]); F = np.stack([a, a + ny, a + ny + 1, a + 1], 1); return uv, F[(al[F] > .004).any(1)], al
def faces():
    ex, ey, rx, ry = SK.eyes(); out = []
    for n, s in (("l", 1), ("r", -1)):
        c = np.array([ex*s, ey]); arc = lambda a, kx, ky: c + np.stack([np.cos(a)*rx*kx*s, np.sin(a)*ry*ky*np.where(np.sin(a) > 0, .90, 1)], 1)  # under the lid, as in softface()
        a = np.linspace(2.92, .22, 30); u_ = np.linspace(0, 1, 30); w = .0011 + .0013*np.sin(np.pi*np.clip(u_*1.05, 0, 1))**.7 + .0006*u_
        X, F = SK.stroke(arc(a, 1.03, 1.00), w); out.append(decal(X, F, .0021, name="lid." + n, mat="eye"))
        # Eyeliner: the lid's line, a little thicker outward, with a small wing (softer since 2026-12-24: "the cuteness went away").
        a = np.linspace(2.70, .24, 30); P = arc(a, 1.05, 1.02); tip = P[-1]; P = np.concatenate([P, [tip + (.0032*s, .0024), tip + (.0074*s, .0068)]]); w = np.concatenate([.0014 + .0016*np.linspace(0, 1, 30)**1.2, [.0022, .0004]])
        X, F = SK.stroke(P, w); out.append(decal(X, F, .0024, name="liner." + n, mat="liner"))
        # Lashes: three short, round-tipped curls that grow out of the lid at the outer corner.
        for t, l in ((1.00, .0054), (.68, .0068), (.38, .0066)):
            b = arc(np.array([t]), 1.04, 1.01)[0]; d = np.array([np.cos(t*.80)*s, np.sin(t*.80)*.85]); d /= np.linalg.norm(d); k = np.linspace(0, 1, 9)[:, None]; P = b + d*l*k + np.array([-.0004*s, .0030])*k**2
            X, F = SK.stroke(P, .00165*(1 - .72*k[:, 0]**1.4)); out.append(decal(X, F, .0026, name="lash." + n, mat="eye"))
        # Eye shadow: only on the lid, from the lash line up, gone before the brow. Never over the eye itself.
        def lidded(x, y, s=s):
            X_, Y_ = (x - ex*s)*s, y - ey; Y_ = np.where(Y_ > 0, Y_/.88, Y_); r = np.hypot(X_/rx, Y_/ry); q = np.hypot((X_ - .0010)/(rx*1.30), (Y_ - .0030)/(ry*1.34))
            return np.clip(1 - step(.74, 1.02, q), 0, 1)*step(1.00, 1.06, r)*step(-.004, .010, Y_)
        x0, x1 = sorted((ex*s - .034*s, ex*s + .038*s)); X, F, al = patch(x0, x1, ey - .006, ey + .048, 44, 34, lidded); out.append(decal(X, F, .0008, al*.80, "shadow." + n, "shadow", True))
        t = np.linspace(-1, 1, 20); by = ey + ry + .0105; P = np.stack([(ex + .0005 + t*.0195)*s, by + .0070*(1 - (t - .12)**2) - .0010*t], 1)
        X, F = SK.stroke(P, .0058*np.clip(1 - np.abs(t)**3.2, .06, 1)**.6*(1 - .26*t)); out.append(decal(X, F, .0017, name="brow." + n, mat="brow"))
        for x_, y_, r_ in ((.0190, -.0465, .8), (.0380, -.0555, 1.0), (.0460, -.0600, .85), (.0540, -.0550, 1.1), (.0620, -.0605, .9), (.0695, -.0545, 1.0), (.0545, -.0660, .75)):  # over the cheeks, below the eyes
            j = .0012*np.sin(x_*900 + s); q = np.array([s*(x_ + j), y_ + j*.6]); X, F, r = SK.disc(q, (.00125*r_,)*2, 10, 2); out.append(decal(X, F, .0011, (1 - r**3)*.72, "freckles." + n, "freckles", True))
        for i, t in enumerate((.02, -.36, -.72)):  # three little stones round the outer corner, as skaters wear to compete
            q = c + np.array([np.cos(t)*rx*1.34*s, np.sin(t)*ry*1.27]); X, F, r = SK.disc(q, ((.0021, .0017, .0013)[i],)*2, 10, 2); d = decal(X, F, .0016, name="gems." + n, mat="gems"); d["X"] = d["X"] + np.stack([0*r, 0*r, (1 - r)*.0014], 1); out.append(d)
    # Lips: the skater's own small smile, with color on it. The corners stay up.
    t = np.linspace(-1, 1, 34); my = lambda t: -.0755 + .0125*t**2; W_ = .0250
    top = my(t) + .0036*(1 - np.abs(t)**1.8)*(1 - .30*np.exp(-(t/.16)**2)); bot = my(t) - .0062*(1 - t**2)**.8; K = np.linspace(0, 1, 7)
    X = np.concatenate([np.stack([t*W_, bot + (top - bot)*k], 1) for k in K]); F = [[i*34 + j, i*34 + j + 1, (i+1)*34 + j + 1, (i+1)*34 + j] for i in range(6) for j in range(33)]; out.append(decal(X, F, .0013, .90 + .10*np.abs(np.repeat(K, 34) - .5)*2, "lips", "lips"))
    X, F = SK.stroke(np.stack([t*(W_ + .0012), my(t) + .0001], 1), .0003 + .0008*(1 - t**2)); out.append(decal(X, F, .0018, name="smile", mat="smile"))
    # The same color round a laugh (softface() in skater.py draws the laugh itself).
    up = lambda t: -.0700 + .0072*t**2; dn = lambda t: up(t) - .0225*(1 - np.abs(t)**2.8)**.50; a = np.sin(np.linspace(-1, 1, 40)*np.pi/2)
    for f, w in ((up, .0015), (dn, .0021)):
        X, F = SK.stroke(np.stack([a*.0272, f(a)], 1), np.full(40, w)); out.append(decal(X, F, .0022, name="laughlips", mat="lips"))
    # Beards. Where hair grows on a jaw: below a line from the ear to the corner of the mouth, not on the lips.
    def grows(x, y, soft=.012, up=0.):
        ax = np.abs(x); line = -.063 + up + .040*step(.050, .098, ax) + .014*np.exp(-(ax/.020)**2)*0
        chin = step(0, soft, line - y); must = 1 - step(-.0012, .0042, np.abs(y + .0605 + 5.0*ax**2 + .0010*np.exp(-(ax/.0035)**2)) - .0050*(1 - np.minimum(ax/.0290, 1)**2.6))*1.0; must = must*(1 - step(.0255, .0300, ax)); side = step(.0, .010, ax - .020)
        lips = np.hypot(x/.0320, (y + .0800)/.0150); m = np.maximum(chin, must); return m*step(.86, 1.10, lips), must, chin, lips
    X, F, al = patch(-.104, .104, -.118, -.012, 90, 56, lambda x, y: grows(x, y)[0]*(1 - step(-.108, -.117, y)*0)); out.append(decal(X, F, .0009, al*.50, "beard-stubble", "beard", True))
    hd = lambda p: SK.headd(p*HS @ H[:3, :3].T + H[:3, 3])/HS
    def grown_beard(thick, low_, tex, jaw=True, must=True, chinonly=False):
        def f(p):
            x, y, z = p.T; ax = np.abs(x); m, mu, ch, lips = grows(x, y, .016, .002)
            front = step(-.030, .020, z); q = (ch if jaw else 0*ch)
            if chinonly: q = ch*(1 - step(.030, .042, ax))
            grow = np.maximum(q*(1 + low_*np.exp(-(ax/.045)**2)*step(-.075, -.105, y)), (mu*.72 if must else 0*mu))*step(.84, 1.14, lips)*front
            a = np.arctan2(x, z - .02); return hd(p) - (thick*grow - .0016) - tex*np.sin(a*46 + 6*np.sin(y*90))*grow
        return f
    for n, k in (("short", dict(thick=.0062, low_=.35, tex=.0005)), ("full", dict(thick=.0108, low_=.85, tex=.0010)), ("goatee", dict(thick=.0072, low_=.9, tex=.0006, chinonly=True)), ("mustache", dict(thick=.0100, low_=0, tex=.0006, jaw=False))):
        f = grown_beard(**k); g = lambda p, f=f: smax(f(p), -(p[:, 2] + .020), .004); X, F, N = traced(g, ((-.13, -.17, -.03), (.13, .012, .16)), .0021)
        keep = hd(X) > -.0011; F = F[keep[F].all(1)]; used = np.unique(F); re = np.full(len(X), -1); re[used] = np.arange(len(used)); Y, T = fewer(X[used], re[F], min(4000, max(900, len(F)//5))); out.append(dict(name="beard-" + n, mat="beard", X=Y, T=T, shade=np.clip(.72 + .28*step(.0, thick_of(k), hd(Y)), 0, 1)))
    # Glasses: two soft round rims, a bridge, and arms to the ears. And small hoops.
    def rims(p):
        d = np.full(len(p), FAR)
        for s in (-1, 1):
            q = p - np.array([.0480*s, ey - .001, .1245]); yaw = .30*s; X_ = q[:, 0]*np.cos(yaw) - q[:, 2]*np.sin(yaw); Z = q[:, 0]*np.sin(yaw) + q[:, 2]*np.cos(yaw)
            rr = (np.abs(X_/.0385)**2.6 + np.abs(q[:, 1]/.0365)**2.6)**(1/2.6); d = np.minimum(d, np.sqrt(((rr - 1)*.037)**2 + Z**2) - .0027)
            d = smin(d, tube(p, [(.0835*s, ey + .010, .1110), (.1050*s, ey + .011, .072), (.1160*s, ey + .010, .010)], [.0023, .0023, .0021]), .003)
        return smin(d, tube(p, [(-.0115, ey + .006, .1355), (0, ey + .010, .1390), (.0115, ey + .006, .1355)], [.0024]*3), .003)
    X, F, N = traced(rims, ((-.14, -.075, -.01), (.14, .06, .155)), .0019); Y, T = fewer(X, F, 3200); out.append(dict(name="glasses", mat="glasses", X=Y, T=T, shade=np.ones(len(Y))))
    for n, s in (("l", 1), ("r", -1)):
        t = np.linspace(0, 2*np.pi, 25); X, T, sh = ropes([np.array([.1215*s, -.0560, -.002]) + np.stack([0*t, np.sin(t)*.0145, np.cos(t)*.0145], 1)], [.0021], None, 6, .004); out.append(dict(name="hoops." + n, mat="hoops", X=X, T=T, shade=sh*0 + 1))
    # one part for each name
    by = {}
    for q in out:
        if q["name"] in by: o = by[q["name"]]; o["T"] = np.concatenate([o["T"], q["T"] + len(o["X"])]); o["X"] = np.concatenate([o["X"], q["X"]]); o["shade"] = np.concatenate([o["shade"], q["shade"]])
        else: by[q["name"]] = q
    return list(by.values())
def thick_of(k): return k["thick"]*.7

if __name__ == "__main__":
    import time; out, *names = sys.argv[sys.argv.index("--") + 1:]; make()
    for n in names:
        if n == "face": print("MADE face", write(os.path.join(out, "face.bin"), faces())//1024, "KB", flush=True); continue
        t0 = time.time(); f, box, tris = STYLES[n]; parts = []
        for hat in (0, 1):
            g = under_hat(f, n in ('crop', 'quiff', 'sweep', 'shag')) if hat else f; X, F, N = traced(g, box, .0034 if n in ("twists", "curls", "curly") else .0032); sh = shade(g, X, N)
            Y, T = fewer(X, F, tris*(.8 if hat else 1))
            # each kept point's shade: worked out again where it now is
            m = np.zeros_like(Y); fn = np.cross(Y[T[:, 1]] - Y[T[:, 0]], Y[T[:, 2]] - Y[T[:, 0]])
            for i in range(3): np.add.at(m, T[:, i], fn)
            m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12)
            parts.append(dict(name="hat" if hat else "bare", mat="hair", X=Y, T=T, shade=shade(g, Y, m), long=box is LONG))
            if n in CLIPPED:
                g2 = under_hat(CLIPPED[n]) if hat else CLIPPED[n]; X, F, N = traced(g2, box, .0036); Y, T = fewer(X, F, 2600); parts.append(dict(name=parts[-1]["name"], mat="hair", X=Y, T=T, shade=.55 + .43*step(-.040, .050, Y[:, 1]), fade=True))
            if n in ROPES:
                paths, R, pitch, sides, st = ROPES[n](); X2, T2, S2 = ropes(below(paths) if hat else paths, R, pitch, sides, st); q = parts[-1]
                q.update(T=np.concatenate([q["T"], T2 + len(q["X"])]), X=np.concatenate([q["X"], X2]), shade=np.concatenate([q["shade"], S2]))
        print("MADE", n, [len(q["T"]) for q in parts], write(os.path.join(out, n + ".bin"), parts)//1024, "KB", round(time.time() - t0, 1), "s", flush=True)
