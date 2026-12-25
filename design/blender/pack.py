"""Makes the skater small enough for a phone: fewer triangles, then one compact file the app's own viewer can read.
File: a JSON header's length (4 bytes), the header, then for each part its points, directions, joints, weights, triangles."""
import sys, os, json, struct, zlib; sys.path.insert(0, os.path.dirname(__file__))
import bpy, numpy as np, studio as S, looks
from skater import Skater
from shapes import grad, step
import shoulders
KEEP = dict(face=2600, top=4600, legs=2600, hair=3600, boot=1500, tongue=160, sole=420, hand=1100, mitten=500, toque=6500, pompom=900, tie=360, waistband=500, pull=60, laces=.30, eyelets=.4)
PLUSH = dict(face=5200, top=9400, legs=3200, mitten=760, pompom=1800)
who, dest = sys.argv[sys.argv.index("--") + 1:][:2]
S.clear(); sk = Skater(dict(getattr(looks, who), cute=int(os.environ.get("CUTE", 3)))).build(); total = 0
for p in sk.parts:
    if "blade" in p:
        ob, X = S.mblade(p["name"], np.eye(4), p["blade"][1], None)
    else:
        ob = S.mesh(p["name"], p["X"], p["F"], None)
        k = KEEP.get(p["name"].split(".")[0])
        if sk.plush: k = PLUSH.get(p["name"].split(".")[0], k)
        if k:
            n = sum(len(f.vertices) - 2 for f in ob.data.polygons)
            d = ob.modifiers.new("fewer", "DECIMATE"); d.ratio = min(1, k if k < 1 else k / n)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    co = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); X = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    T = np.empty(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get("vertices", T)
    if "blade" in p:
        M = p["blade"][0]; X = X @ M[:3, :3].T + M[:3, 3]; T3 = T.reshape(-1, 3); X = X[T]; T = np.arange(len(T)); p["flat"] = True
    if "alpha" in p and p["alpha"] is not None and len(p["alpha"]) != len(X): raise SystemExit("fade lost: " + p["name"])
    p["X"], p["T"], p["F"] = X, T, np.concatenate([T.reshape(-1, 3), T.reshape(-1, 3)[:, 2:]], 1); total += len(T)//3
    if "blade" in p: p.pop("blade")
m = S.Model(sk); fixes = shoulders.fixes(sk, m) if sk.plush else {}; head, body = dict(build=sk.b, bones=S.BONES, bind={b: np.round(sk.J[b].T, 6).ravel().tolist() for b in S.BONES}, parts=[]), []
for p in m.parts:
    X, T, A = p["X"], p["T"].reshape(-1, 3), p["A"]
    N = np.zeros_like(X); fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    for i in range(3): np.add.at(N, T[:, i], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    if sk.plush and p.get("f") and p["name"] not in ("toque", "pompom"):  # the direction of the sculpted surface itself, so fewer triangles still look smooth
        G = grad(p["f"], X); ok = (G*N).sum(1) > .5; N[ok] = G[ok]
    lo, size = X.min(0), np.maximum(np.ptp(X, axis=0), 1e-6)
    o = np.argsort(-A, axis=1)[:, :4]; w = np.take_along_axis(A, o, 1); w /= w.sum(1, keepdims=True); w8 = np.round(w*255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    pad = lambda b: b + bytes(-len(b) % 4)
    d = [pad(np.round((X - lo)/size*65535).astype("<u2").tobytes()), pad(np.round(N*127).astype("i1").tobytes()), pad(o.astype("u1").tobytes()), pad(w8.astype("u1").tobytes()), pad(T.astype("<u2").tobytes())]
    q = dict(name=p["name"], mat=p["mat"], n=len(X), t=len(T), lo=lo.round(6).tolist(), size=size.round(6).tolist())
    if p.get("alpha") is not None: d.append(pad(np.round(np.asarray(p["alpha"])*255).astype("u1").tobytes())); q["fade"] = True
    if p["name"] in fixes:  # the shapes for where an arm points (shoulders.py): which points, how far, and their new directions
        q["fix"] = []
        for I, D, dN in fixes[p["name"]]:
            q["fix"].append(len(I)); d += [pad(I.astype("<u2").tobytes()), pad(np.round(D/shoulders.FAR*32767).astype("<i2").tobytes()), pad(np.round(np.clip(dN, -2, 2)*63).astype("i1").tobytes())]
    assert len(X) < 65536; head["parts"].append(q); body += d
if fixes: head["arms"] = shoulders.table()
h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
raw = struct.pack("<I", len(h)) + h + b"".join(body); open(os.path.join(dest, "skater-1.bin" if who == "NIA" else who + ".skater"), "wb").write(raw)
print("PACKED", who, total, "triangles", len(raw)//1024, "KB,", len(zlib.compress(raw, 9))//1024, "KB sent")
