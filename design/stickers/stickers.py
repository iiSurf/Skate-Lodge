"""The pond's stickers as small 3-D things (a drawing, 2026-12-26), with the shapes of design/icons3d and design/charms.
The penguin, fox, frog and snowman are the buddies' own pictures. Run: Blender -b -P stickers.py -- outdir size [name ...]"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
_file = __file__
__file__ = os.path.join(HERE, "../charms/charms.py")
exec(open(__file__).read().split("\nALL = {")[0])
__file__ = _file

def pine():
    cyl(.17, .5, "#8a5232", (0, 0, -1.0), (0, 0, 0), b=.05)
    for z, r, c in ((-.5, .9, "#1f7a5c"), (.06, .7, "#259069"), (.56, .48, "#2fa87a")):
        cyl(r, .8, c, (0, 0, z), (0, 0, 0), r2=.09, b=.1)
        for i in range(7):
            a = math.radians(i*360/7+(38 if z < 0 else 12)); ball(.13, WHITE, (r*.86*math.cos(a), r*.86*math.sin(a), z-.3), (1.3, 1.3, .6))
    shape(soft_star(.27), .13, GOLD, (0, -.05, 1.08), b=.04); face(0, -.56, -.69, .86, .25)
def fire(): warmup()
def icecube():
    box(1.6, 1.3, 1.5, "#a9dcff", r=.28); box(.5, .06, .13, WHITE, (-.36, -.66, .5), r=.05); face(0, -.1, -.68, 1.15, .28)
def snowcloud():
    for x, z, r in ((-.62, .1, .5), (0, .36, .68), (.62, .14, .52), (.05, .0, .6), (-.3, -.02, .5), (.36, -.02, .5)): ball(r, "#eef4ff", (x, 0, z+.2))
    face(0, .3, -.72, 1.05, .27)
    for x, z in ((-.6, -.72), (0, -.92), (.6, -.72)):
        for a in (0, 60, 120): box(.4, .1, .09, "#8cc4ff", (x, 0, z), (0, a, 0), r=.035)
def disc(c="#d9ebff"): cyl(1.12, .26, c, (0, .16, 0), b=.1); ring(1.08, .06, SKY, (0, .05, 0))
def eight():
    disc(); n = 14
    tube([(.42*math.sin(2*t), -.03, .74*math.cos(t)) for t in [2*math.pi*i/n for i in range(n)]], .08, BLUE, closed=True)
def swirl():
    disc(); tube([((.1+.68*i/22)*math.cos(i*.72), -.03, (.1+.68*i/22)*math.sin(i*.72)) for i in range(23)], .075, PURPLE)
def loops():
    disc(); tube([(-.82, -.03, -.22), (-.3, -.03, -.3), (.3, -.03, .1), (.3, -.03, .58), (0, -.03, .74), (-.3, -.03, .58), (-.3, -.03, .1), (.3, -.03, -.3), (.82, -.03, -.22)], .08, "#ff4f7d")
def bulb():
    ball(.78, "#ffd75a", (0, 0, .28), glow=.6); cyl(.42, .34, "#ffd75a", (0, 0, -.42), (0, 0, 0), r2=.6, b=.05, glow=.6); face(0, .22, -.8, 1.05, .28, "#ff9d6b")
    for z in (-.66, -.82, -.98): cyl(.36, .13, "#aeb9d6", (0, 0, z), (0, 0, 0), b=.05, metal=True)
    ball(.17, "#7a86a8", (0, 0, -1.08))
def candle():
    cyl(.94, .16, GOLD, (0, 0, -1.0), (0, 0, 0), b=.06); ring(.2, .07, GOLD, (.98, 0, -.92), (90, 0, 0))
    cyl(.44, 1.25, "#fff3df", (0, 0, -.34), (0, 0, 0), b=.13); ball(.17, "#fff3df", (.3, -.32, -.02), (.8, .6, 1.7)); tube([(0, 0, .28), (0, 0, .45)], .035, DARK)
    drop(.62, "#ff9a3d", (0, 0, .78)); face(0, -.42, -.44, .82, .22)
def sparkles():
    def spark(R, at, c): shape([((R if i % 2 == 0 else R*.27)*math.sin(math.radians(i*45)), (R if i % 2 == 0 else R*.27)*math.cos(math.radians(i*45))) for i in range(8)], .24*R+.1, c, at, b=.07)
    spark(1.02, (-.2, 0, -.12), "#ffd24d"); spark(.5, (.8, -.05, .72), "#ffe08a"); spark(.38, (.74, -.05, -.84), "#ffb84d")
def lodge(): home()
def scarf():
    ring(.62, .27, RED, (0, 0, .32), (62, 0, 0)); box(.46, .24, 1.15, RED, (.34, -.52, -.52), (0, -8, 0), r=.1); box(.44, .22, .8, "#d93a4e", (-.12, -.42, -.36), (0, 10, 0), r=.1)
    for z in (-.36, -.68): box(.48, .27, .12, WHITE, (.34+(z+.52)*-.14, -.52, z), (0, -8, 0), r=.04)
    for i in range(4): tube([(.26+i*.11, -.52, -1.06), (.25+i*.12, -.52, -1.26)], .04, WHITE)
def aurora():
    cyl(1.12, .28, "#141a4d", (0, .16, 0), b=.1); ring(1.08, .06, "#3d4aa8", (0, .03, 0))
    for k, c, o in ((0, "#3fe0b0", .34), (1, "#5cc8ff", .02), (2, "#a77bff", -.3)): tube([(x, -.02-.03*k, o+.17*math.sin(x*3.4+k)) for x in [-.78+i*.195 for i in range(9)]], .11, c, glow=.7)
    for x, z in ((-.5, .74), (.42, .78), (.02, -.72), (-.55, -.58), (.6, -.5)): ball(.05, WHITE, (x, -.02, z))
def comet():
    for d, c, w, l in ((-.24, "#ffb14d", .26, 1.75), (.04, "#ff8a5c", .3, 2.1), (.3, "#ffd75a", .2, 1.5)):
        q = l*.354-.2; cyl(w, l, c, (-.1+d+q*.9, .08, -.1-d+q*.9), (0, 45, 0), r2=.05, b=.04)
    ball(.66, "#ffd24d", (-.42, -.1, -.42), glow=.3); face(-.42, -.46, -.78, .95, .25, "#ff9d6b")

ALL = {f.__name__.rstrip("_"): f for f in (pine, fire, icecube, snowcloud, eight, swirl, loops, bulb, candle, sparkles, lodge, scarf, aurora, comet, star_, flake, skate, cocoa, moon)}
ALL["heart"] = heart
TILT = {k: 10 for k in ALL}; TILT.update(skate=-16, eight=14, swirl=14, loops=14, aurora=14, scarf=6)
exec("for name in only or ALL:" + rest)
