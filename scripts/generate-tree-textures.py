"""Regenerate the West Lake bark maps and five branch-spray atlases."""

from argparse import ArgumentParser
from math import atan2, cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates


OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "textures"
TILE = 512
SAMPLE = 2
GUARD = 96
ALPHA_CUTOFF = 115  # Mesh alphaTest = .45.
SPECIES = ("broad", "pine", "willow", "plum", "shrub")


def bark():
    rng = np.random.default_rng(1843)
    y, x = np.mgrid[:TILE, :TILE] / TILE

    def noise(w, h):
        grid = rng.uniform(-1, 1, (h, w))
        return map_coordinates(grid, [y * h, x * w], order=3, mode="grid-wrap")

    warp = .049 * noise(9, 5) + .015 * noise(21, 13)
    plate = .5 + .5 * np.cos(2 * pi * (14*x + warp*14 + .25*noise(19, 9)))
    forks = .5 + .5 * np.cos(2 * pi * (37*x + warp*29 + .33*noise(24, 17)))
    fissure = plate**9 * (.63 + .37 * noise(21, 11)) + .31 * forks**8
    flakes = .56 * noise(42, 83) + .27 * noise(105, 153) + .10 * noise(224, 241)
    moss = np.clip((noise(10, 13) + .45 * noise(45, 49) - .49) * .55, 0, .75)
    wash = 12 * noise(13, 17) + flakes * 25 - 52 * fissure
    diffuse = np.array([117, 103, 84]) + wash[..., None] + moss[..., None] * [-21, 3, -16]
    height = gaussian_filter(.36 * flakes - .95 * fissure + moss * .15, .6, mode="wrap")
    dx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    normal = np.stack((-2.7 * dx, 2.7 * dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    rough = 229 + 16 * noise(37, 61) + 12 * fissure - 25 * moss
    for name, values in (("diffuse", diffuse), ("normal", (normal+1)*127.5), ("roughness", rough)):
        image = Image.fromarray(np.uint8(np.clip(values, 0, 255)))
        image.save(OUT / f"tree-bark-{name}.webp", quality=90, method=6)


def point(origin, length, angle):
    return origin[0] + length*cos(angle), origin[1] + length*sin(angle)


def curve(a, b, c, d, count=24):
    return [tuple((1-t)**3 * p + 3*t*(1-t)**2 * q + 3*t*t*(1-t) * r + t**3*s
                  for p,q,r,s in zip(a,b,c,d)) for t in np.linspace(0, 1, count)]


def color(base, tone):
    return tuple(round(min(255, max(0, channel * tone))) for channel in base) + (255,)


class Spray:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        size = (TILE+2*GUARD)*SAMPLE
        self.image = Image.new("RGBA", (size,size))
        self.draw = ImageDraw.Draw(self.image)
        self.full_canopy = False

    @staticmethod
    def scaled(points):
        return [((x+GUARD)*SAMPLE, (y+GUARD)*SAMPLE) for x, y in points]

    def stroke(self, points, width, pigment):
        self.draw.line(self.scaled(points), pigment, width=max(1, round(width*SAMPLE)), joint="curve")

    def twig(self, points, width, palette=(96, 87, 59)):
        for index, (a, b) in enumerate(zip(points, points[1:])):
            self.stroke([a,b], width * (1 - .86*index/len(points)), color(palette, 1))

    def leaf(self, base, angle, length, width, palette, serrated=False):
        rng = self.rng
        start = point(base, length*.12, angle)
        tip = point(base, length, angle + rng.uniform(-.22,.22))
        side = 1 if rng.random() > .5 else -1
        mid = point(start, length*.36, angle)
        shoulder = point(mid, width*.76, angle+side*pi/2)
        belly = point(mid, width*.53, angle-side*pi/2)
        outer = curve(start, point(shoulder,length*.27,angle+pi), shoulder, tip, 10)
        inner = curve(start, point(belly,length*.26,angle+pi), belly, tip, 10)
        if serrated:
            outer = [point(p, width*.065, angle+side*pi/2) if i in (2,4,6,8) else p
                     for i,p in enumerate(outer)]
            inner = [point(p, width*.058, angle-side*pi/2) if i in (2,4,6,8) else p
                     for i,p in enumerate(inner)]
        tone = rng.uniform(.77,1.20)
        self.stroke([base,start], max(length*.029,.9), color(palette,.72*tone))
        self.draw.polygon(self.scaled(outer+inner[::-1]), color(palette,tone))
        rib = curve(start, point(start,length*.30,angle), point(tip,length*.30,angle+pi), tip, 10)
        self.draw.polygon(self.scaled(outer+rib[::-1]), color(palette,tone*1.075))
        self.stroke(rib[:-1], max(.6,length*.012), color(palette,min(tone*1.17,1.29)))
        if self.full_canopy and length>39:
            sheen = [tuple(a*.66+b*.34 for a,b in zip(edge,vein))
                     for edge,vein in zip(outer,rib)]
            self.stroke(sheen[2:7],width*rng.uniform(.046,.09),color(palette,tone*1.14))
        for i in (2,4,6):
            self.stroke([rib[i],outer[i+1]], .72, color(palette,tone*1.16))
            self.stroke([rib[i],inner[i+1]], .66, color(palette,tone*1.08))

    def flower(self, center, radius, pigment, tilt):
        rng = self.rng
        angle = rng.uniform(0, pi)
        def foreshorten(p):
            return p[0], center[1]+(p[1]-center[1])*tilt

        for petal in range(5):
            a = angle+petal*2*pi/5
            lip = point(center, radius*rng.uniform(.89,1.13), a)
            left = point(lip,radius*.57,a-pi/2)
            right = point(lip,radius*.57,a+pi/2)
            shape = curve(center,left,point(lip,radius*.62,a-.53),lip,9) + curve(
                lip,point(lip,radius*.60,a+.64),right,center,9)
            self.draw.polygon(self.scaled([foreshorten(p) for p in shape]), color(pigment,rng.uniform(.91,1.11)))
            shade = foreshorten(point(center,radius*.43,a))
            self.stroke([center,shade], radius*.16, color(pigment,.70))
        for i in range(9):
            a = angle+i*2.399
            end = foreshorten(point(center,radius*rng.uniform(.20,.44),a))
            self.stroke([center,end], 1.05, (248,218,155,255))
            self.stroke([end,point(end,1.1,a)], 1.8, (151,93,61,255))

    def evergreen(self, shrub):
        self.full_canopy = True
        rng = self.rng
        # The front and back leaves share a scalloped outline, with open gaps between lobes.
        lobes = ((158,288,113,134),(357,276,117,142),(245,217,135,158),
                 (253,369,137,96),(153,145,92,101),(344,135,99,95)) if shrub else (
                 (156,286,111,133),(350,252,119,141),(245,209,130,163),
                 (260,360,130,95),(158,148,94,96),(351,125,92,90))
        lobes = [(x+rng.uniform(-10,10),y+rng.uniform(-10,10),w,h) for x,y,w,h in lobes]
        gaps = [(x+rng.uniform(-14,14),y+rng.uniform(-13,13),w,h) for x,y,w,h in (
            (146,237,15,25),(315,187,18,29),(248,302,21,25),(391,277,15,21),
            (194,125,19,16),(282,104,17,22),(322,365,19,21),(112,336,11,20))]

        def in_canopy(x,y):
            return any(((x-cx)/w)**2+((y-cy)/h)**2 < 1 for cx,cy,w,h in lobes)

        def in_gap(x,y):
            return any(((x-cx)/w)**2+((y-cy)/h)**2 < 1 for cx,cy,w,h in gaps)

        root = (256,478)
        for x,y,_,_ in lobes:
            self.twig(curve(root,(248,344),(x+rng.uniform(-52,52),y+44),(x,y)),6,(111,97,69))
        palettes = ((55,93,67),(76,120,80),(117,147,92)) if shrub else (
            (48,93,70),(69,118,81),(114,146,94))
        for layer,palette in enumerate(palettes):
            for _ in range((355,270,124)[layer] if shrub else (187,151,81)[layer]):
                while True:
                    x,y = rng.uniform(23,488,2)
                    if in_canopy(x,y) and not in_gap(x,y):
                        break
                length = rng.uniform(27,62) if shrub else rng.uniform(41,83)
                direction = atan2((y-285)*.8,x-253)+rng.uniform(-1.86,1.86)
                base = point((x,y),length*.44,direction+pi)
                if in_gap(*point((x,y),length*.26,direction)):
                    length *= .58
                width = length*rng.uniform(.59,.92)
                self.leaf(base,direction,length,width,palette,serrated=not shrub)
        if not shrub:
            # Light reaches through irregular openings between neighbouring leaf tips.
            for x,y,w,h in gaps:
                heading = rng.uniform(0,2*pi)
                for i in range(3):
                    turn = heading+i*2.399
                    cx,cy = point((x,y),min(w,h)*rng.uniform(.74,1.40),turn)
                    opening = []
                    for a in np.linspace(0,2*pi,13,endpoint=False):
                        u = cos(a)*w*rng.uniform(.55,.95)
                        v = sin(a)*h*rng.uniform(.43,.80)
                        opening.append((cx+u*cos(turn)-v*sin(turn),cy+u*sin(turn)+v*cos(turn)))
                    self.draw.polygon(self.scaled(opening),(0,0,0,0))

    def plum(self):
        rng = self.rng
        spine = curve((253,486),(196,361),(310,177),(248+rng.uniform(-35,35),54))
        wood = (117,87,72)
        pigments = ((255,245,238),(250,223,227),(247,196,206),(222,133,158))
        self.twig(spine, 11, wood)
        shoots = []
        for i,j in enumerate((5,8,10,13,15,16,19,21,23)):
            root = spine[j]
            side = (-1)**i
            angle = -pi/2 + side*rng.uniform(.69,1.30)
            length = (120+65*sin(j*pi/25))*rng.uniform(.75,1.12)
            tip = point(root,length,angle)
            arm = curve(root,point(root,length*.32,angle+.39*side),
                        point(tip,length*.28,angle+pi+.43*side),tip)
            self.twig(arm,6.1,wood)
            for k in (8,12,15,18,21,23):
                at = angle+rng.uniform(.43,1.28)*(-1)**(k+i)
                base = arm[k]
                bud = point(base,rng.uniform(9,30),at)
                self.twig([base,bud],2.8,wood)
                shoots.append((bud,at))
        for bud,angle in shoots:
            accent = int(rng.choice(4,p=(.23,.31,.34,.12)))
            for i in range(int(rng.integers(2,5))):
                a = angle+i*2.399+rng.uniform(-.53,.53)
                center = point(bud,rng.uniform(4,30),a)
                self.stroke([bud,center],1.7,wood)
                if rng.random() < .84:
                    self.flower(center,rng.uniform(14,28),pigments[accent],rng.uniform(.68,1))
                else:
                    self.stroke([center,point(center,6,a)],rng.uniform(6,10),color(pigments[accent],.76))

    def willow(self):
        rng = self.rng
        for i in range(10):
            dx = (i-4.5)*43
            start = (255 + dx*.28,32 + abs(dx)*.19)
            length = rng.uniform(315,440) - abs(dx)*.22
            end = (255+dx+rng.uniform(-23,23),min(479,start[1]+length))
            shoot = curve(start,(start[0]+dx*.59,start[1]-16),(end[0]+rng.uniform(-67,67),end[1]-145),end,32)
            self.twig(shoot, rng.uniform(2,4), (112,106,66))
            for j in range(3,31):
                a, b = shoot[j], shoot[j+1]
                angle = atan2(b[1]-a[1],b[0]-a[0])+(-1)**j*rng.uniform(.23,1.08)
                length = rng.uniform(40,83)*(1-j*.013)
                self.leaf(a,angle,length,length*rng.uniform(.17,.25),(112,147,77))

    def pine(self):
        rng = self.rng
        start = (254, 474)
        stem = curve(start,(228,352),(269,201),(247,96))
        self.twig(stem,10,(110,90,66))
        for i, j in enumerate((3,6,7,10,11,14,16,17,20,22,23)):
            base = stem[j]
            a = -pi/2 + (-1)**i * rng.uniform(.46,1.29)
            length = rng.uniform(102,157)*(1-.021*i)
            end = point(base,length,a)
            twig = curve(base,point(base,length*.43,a+.18),point(end,length*.24,a+pi),end)
            self.twig(twig,5,(115,93,71))
            for j in (8,12,16,19,22,23):
                bud = twig[j]
                for k in range(19):
                    needle = a + rng.uniform(-1.53,1.53)
                    size = rng.uniform(28,83)
                    tip = point(bud,size,needle+rng.uniform(-.24,.24))
                    middle = point(bud,size*.42,needle)
                    pigment = color((76,116,83),rng.uniform(.72,1.38))
                    self.stroke([bud,middle,tip],rng.uniform(2.5,4.5),pigment)

    def tile(self):
        center = (.5*TILE+GUARD)*SAMPLE
        radius = max(abs(edge-center) for edge in self.image.getbbox())
        scale = min(1, (.475 if self.full_canopy else .455)*TILE*SAMPLE/radius)
        size = round(self.image.width*scale)
        fitted = self.image.resize((size,size),Image.Resampling.LANCZOS)
        margin = (size-TILE*SAMPLE)//2
        image = fitted.crop((margin,margin,margin+TILE*SAMPLE,margin+TILE*SAMPLE)).resize(
            (TILE,TILE),Image.Resampling.LANCZOS)
        rgba = np.array(image)
        rgba[:12,:,3] = rgba[-12:,:,3] = rgba[:,:12,3] = rgba[:,-12:,3] = 0
        if self.full_canopy:
            grain = gaussian_filter(self.rng.normal(0,1,(TILE,TILE)),.8)*5
            rgba[:,:,:3] = np.clip(rgba[:,:,:3]+grain[:,:,None],0,255)
        # Dilate solid edge colors through low-alpha texels and the atlas gutter.
        edge = rgba[:,:,3] < ALPHA_CUTOFF
        y,x = distance_transform_edt(edge,return_distances=False,return_indices=True)
        rgba[edge,:3] = rgba[y[edge],x[edge],:3]
        return Image.fromarray(rgba)


def atlas(kind, seed):
    image = Image.new("RGBA", (TILE*2,TILE*2))
    for i in range(4):
        spray = Spray(seed+i*53)
        if kind in ("broad","shrub"):
            spray.evergreen(kind=="shrub")
        else:
            getattr(spray,kind)()
        image.paste(spray.tile(), ((i%2)*TILE,(i//2)*TILE))
    path = OUT / f"tree-{kind}.webp"
    image.save(path, quality=90, method=6, exact=True)
    with Image.open(path) as encoded:
        return encoded.copy()


def preview(path, atlases):
    panel, inset = 368, 8
    sheet = Image.new("RGB", (panel*3,panel*2), "#e9e8dc")
    draw = ImageDraw.Draw(sheet)
    for i,(kind,image,coverage) in enumerate(atlases):
        x,y = (i%3)*panel+inset,(i//3)*panel+inset
        draw.rectangle((x,y,x+351,y+326), fill="#c9ded7")
        for row in range(2):
            for col in range(2):
                tile = image.crop((TILE*col,TILE*row,TILE*(col+1),TILE*(row+1)))
                # Crop only for preview, leaving the exported atlas gutters intact.
                tile = tile.crop((15,15,497,497)).resize((161,161),Image.Resampling.LANCZOS)
                sheet.paste(tile,(x+8+col*175,y+2+row*162),tile.getchannel("A"))
        draw.text((x+5,y+333), f"{kind.upper()}   "+" / ".join(f"{v:.1f}%" for v in coverage), fill="#26392e")
    sheet.save(path)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path, help="Optional contact sheet of the encoded atlases")
    args = parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    bark()
    atlases = []
    for number, species in enumerate(SPECIES):
        image = atlas(species, 593+173*number)
        alpha = np.asarray(image.getchannel("A"))
        coverage = [100*np.mean(alpha[y:y+TILE,x:x+TILE] >= ALPHA_CUTOFF)
                    for y in (0,TILE) for x in (0,TILE)]
        print(f"{species:6} "+" / ".join(f"{value:.2f}%" for value in coverage))
        atlases.append((species,image,coverage))
    if args.preview:
        preview(args.preview,atlases)
