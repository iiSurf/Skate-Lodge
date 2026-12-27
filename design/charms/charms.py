"""The eight charms as small 3-D things (a drawing, 2026-12-26), made with the shapes of design/icons3d/icons.py.
Run: Blender -b -P charms.py -- outdir size [name ...]"""
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../icons3d/icons.py")).read()
kit, rest = src.split("for name in only or ALL:")
exec(kit)
DARK = "#2a2140"

def face(x, z, y, k=1, gap=.3, blush="#ffb0c0"):
    """Two shiny eyes, a small smile and blushes, on the front."""
    for s in (-1, 1):
        ball(.105*k, DARK, (x+s*gap*k, y, z), (1, .6, 1.2)); ball(.036*k, WHITE, (x+s*gap*k-.03*k, y-.066*k, z+.045*k))
        ball(.1*k, blush, (x+s*(gap+.19)*k, y+.05, z-.17*k), (1.2, .4, .75))
    tube([(x-.075*k, y-.02, z-.1*k), (x, y-.035, z-.15*k), (x+.075*k, y-.02, z-.1*k)], .021*k, DARK)

def skate(): skates()
def flake(): cool()
def star_(): medal_star(); face(0, .02, -.32, 1.0, .27, "#ff9d6b")
def bunny():
    ball(.82, WHITE, (0, 0, -.22), (1.08, .92, .92))
    for s in (-1, 1): ball(.23, WHITE, (s*.36, .04, .86), (1, .72, 2.55), (0, s*9, 0)); ball(.13, "#ffb3c4", (s*.365, -.085, .84), (1, .6, 2.7), (0, s*9, 0))
    face(0, -.17, -.76, 1.18, .29); ball(.07, "#ff7f9d", (0, -.8, -.25), (1.2, .7, .85))
    for s in (-1, 1): ball(.2, WHITE, (s*.44, -.52, -.86), (1.15, 1, .75))
def tracing():
    cyl(1.12, .26, "#d9ebff", (0, .16, 0), b=.1); ring(1.08, .06, SKY, (0, .05, 0))
    h = [(0, .42), (.28, .7), (.64, .62), (.74, .24), (.46, -.26), (0, -.7), (-.46, -.26), (-.74, .24), (-.64, .62), (-.28, .7)]
    tube([(x, -.03, z) for x, z in h], .085, "#ff4f7d", closed=True)
def cocoa():
    cyl(.66, 1.2, RED, (-.12, 0, -.28), (0, 0, 0), r2=.72, b=.14); ring(.34, .11, RED, (.72, 0, -.26), (90, 0, 0)); ring(.69, .06, "#ff8a7d", (-.12, 0, .3), (0, 0, 0))
    cyl(.63, .1, "#7a4630", (-.12, 0, .3), (0, 0, 0), b=.02)
    for x, y, z, r in ((-.36, -.2, .44, 12), (.06, -.3, .43, -18), (-.1, .14, .46, 30), (.24, .06, .42, 8)): box(.3, .3, .26, WHITE, (x, y, z), (8, r, r*2), r=.09)
    face(-.12, -.3, -.72, .95, .24, "#ffb0a0")
    for x, k in ((-.42, 1), (.0, 1.25), (.36, .9)): tube([(x, .1, .72), (x+.1, .1, .72+.16*k), (x-.06, .1, .72+.32*k), (x+.04, .1, .72+.46*k)], .05, "#eef3ff")
def mitten():
    p = [(-.52, -.62), (-.62, .1), (-.56, .66), (-.2, .98), (.2, .92), (.44, .55), (.46, .1), (.68, .34), (.92, .32), (.98, .06), (.72, -.34), (.46, -.62)]
    shape(p, .62, "#23a083", (0, 0, .06), b=.24); box(1.16, .72, .4, WHITE, (-.03, 0, -.74), r=.18)
    for x in (-.42, -.16, .1, .36): box(.1, .74, .34, "#e3ebf7", (x, 0, -.74), r=.045)
    for a in (0, 60, 120): box(.66, .08, .09, WHITE, (-.08, -.33, .28), (0, a+30, 0), r=.035)
def moon():
    pts = [(1.0*math.cos(a), 0, 1.0*math.sin(a)) for a in [math.radians(52+i*(256/12)) for i in range(13)]]
    o = tube([(x*.92, y, z*.92) for x, y, z in pts], .36, GOLD, (.12, 0, 0), (0, -22, 0)); sp = o.data.splines[0]
    for i, b in enumerate(sp.bezier_points): b.radius = .16+.84*math.sin(math.pi*i/12)**.8
    for e in [e for e in bpy.data.objects if e.name.startswith("o")]: e.scale = (.16, .16, .16)
    for x, z, k in ((.62, .36, .36), (.22, -.12, .2), (.62, -.38, .15)): shape(soft_star(k), .16, "#fff0b8", (x, -.05, z), (0, 10, 0), b=.05)

ALL = {"skate": skate, "flake": flake, "star": star_, "bunny": bunny, "heart": tracing, "cocoa": cocoa, "mitten": mitten, "moon": moon}
TILT = {"skate": -16, "flake": 14, "star": 10, "bunny": 8, "heart": 12, "cocoa": 12, "mitten": 14, "moon": 12}
exec("for name in only or ALL:" + rest)
