# Anvil Rest, Scoria's walled arrival outpost (lane `planet`, D-planet-1): headless Blender build of its
# prefabs in the structure-site format the client already draws (render/townAssets.ts): one GLB with
# a node per prefab (primitive "town_opaque", COLOR_0 = linear tint + material slot in alpha, UVs in
# metres), two layer strips (colour and normal, 256 px layers stacked vertically) and a JSON of each
# prefab's collider solids and size for the shared data (gen_anvil.mjs). Every mesh and every texel is
# made here from primitives and noise (our own work, CC BY 4.0; no kit, no download):
#
#   blender -b --disable-autoexec --factory-startup --python-exit-code 1 --python build_anvil.py -- --out <dir>
#
# Frame: Blender X = right, Y = back, Z = up, base at Z = 0; the front (-Y) faces south at yaw 0, like
# every outpost prefab. Solids are TownSolids: [shape 0 box | 1 cylinder, cx, cz, hx, hz, y0, y1, yaw°]
# in the prefab frame (x right, z front = -Y, y up).
import bpy, bmesh, sys, os, math, json, random
import numpy as np

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGV[ARGV.index("--out") + 1] if "--out" in ARGV else "/tmp/fl-anvil")
os.makedirs(OUT, exist_ok=True)
LAYER = 256

# ------------------------------------------------------------------------------------------ slots
# name, layer, linear tint, rough, metal, normal strength, glow (> 0: glows in its tint above the bloom).
LAYERS = ["basalt", "iron", "timber", "ember", "paving", "cloth"]
SLOTS = [
    ("MI_Basalt", 0, (0.34, 0.31, 0.3), 0.9, 0.0, 1.0, 0.0),
    ("MI_BasaltDark", 0, (0.15, 0.135, 0.13), 0.85, 0.0, 1.0, 0.0),
    ("MI_Iron", 1, (0.36, 0.32, 0.3), 0.5, 0.65, 0.8, 0.0),
    ("MI_Timber", 2, (0.38, 0.24, 0.14), 0.9, 0.0, 0.8, 0.0),
    ("MI_Ember", 3, (1.0, 0.32, 0.05), 0.6, 0.0, 0.2, 3.0),
    ("MI_Paving", 4, (0.38, 0.35, 0.33), 0.92, 0.0, 1.0, 0.0),
    ("MI_Cloth", 5, (0.55, 0.16, 0.07), 0.95, 0.0, 0.6, 0.0),
    ("MI_Obsidian", 0, (0.03, 0.028, 0.035), 0.25, 0.1, 0.5, 0.0),
    ("MI_Brass", 1, (0.55, 0.36, 0.12), 0.4, 0.8, 0.6, 0.0),
]
SLOT = {s[0]: i for i, s in enumerate(SLOTS)}


def strips():
    """The colour and normal layer strips: each layer a tiling 256 px texture made from value noise."""
    rng = np.random.default_rng(5005)
    n = LAYER

    def vnoise(cells, seed):
        g = np.random.default_rng(seed).random((cells, cells))
        x = np.linspace(0, cells, n, endpoint=False)
        i = np.floor(x).astype(int)
        f = x - i
        f = f * f * (3 - 2 * f)
        a = g[np.ix_(i % cells, i % cells)]
        b = g[np.ix_(i % cells, (i + 1) % cells)]
        c = g[np.ix_((i + 1) % cells, i % cells)]
        d = g[np.ix_((i + 1) % cells, (i + 1) % cells)]
        fx = f[None, :]
        fy = f[:, None]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

    def fbm(seed, base=4, oct=4):
        s = np.zeros((n, n))
        amp = 0.5
        for o in range(oct):
            s += vnoise(base * 2 ** o, seed + o) * amp
            amp *= 0.5
        return s / (1 - 0.5 ** oct)

    yy, xx = np.mgrid[0:n, 0:n] / n
    colors, heights = [], []
    for name in LAYERS:
        if name == "basalt":
            # Blocks (4 courses, staggered), mortar lines, a grainy face.
            row = np.floor(yy * 4)
            col = np.floor(xx * 2 + row * 0.5)
            mortar = np.minimum(np.abs((yy * 4) % 1 - 0.5), np.abs((xx * 2 + row * 0.5) % 1 - 0.5))
            line = np.clip((0.47 - (0.5 - mortar)) * 40 + 1, 0, 1)
            grain = fbm(11, 8, 4)
            blockv = vnoise(4, 3)[(row * 64).astype(int) % n, (col * 32).astype(int) % n]
            v = 0.55 + 0.35 * grain + 0.15 * blockv
            v = v * (1 - 0.6 * (1 - line))
            c = np.stack([v, v * 0.97, v * 0.95], -1)
            h = grain * 0.6 + line * 0.4
        elif name == "iron":
            plate = (np.abs((xx * 2) % 1 - 0.5) > 0.47) | (np.abs((yy * 2) % 1 - 0.5) > 0.47)
            rivet = ((((xx * 8) % 1 - 0.5) ** 2 + (((yy * 8) % 1) - 0.5) ** 2) < 0.02) & ((np.abs((yy * 2) % 1 - 0.5) > 0.4) | (np.abs((xx * 2) % 1 - 0.5) > 0.4))
            rust = fbm(21, 6, 4)
            v = 0.6 + 0.3 * rust - 0.3 * plate + 0.25 * rivet
            c = np.stack([v * (1 + 0.25 * (rust - 0.5)), v, v * (1 - 0.2 * (rust - 0.5))], -1)
            h = 0.5 + 0.3 * rivet - 0.3 * plate
        elif name == "timber":
            plank = np.floor(xx * 5)
            grain = vnoise(6, 31)[(yy * n).astype(int) % n, ((xx * 5 % 1) * 8 + plank * 13).astype(int) % n]
            seam = np.abs((xx * 5) % 1 - 0.5) > 0.46
            char = fbm(33, 5, 3)
            v = (0.5 + 0.4 * grain) * (0.6 + 0.4 * char) * (1 - 0.5 * seam)
            c = np.stack([v, v * 0.85, v * 0.7], -1)
            h = grain * 0.5 + (1 - seam) * 0.5
        elif name == "ember":
            # Molten seams in a cooling crust: bright where the noise ridges.
            r = 1 - np.abs(fbm(41, 4, 4) * 2 - 1)
            v = np.clip(r ** 3 * 1.4 + 0.25, 0, 1)
            c = np.stack([np.ones_like(v) * v ** 0.3, v ** 0.9, v ** 2.2 * 0.6], -1)
            h = 1 - v
        elif name == "paving":
            row = np.floor(yy * 3)
            mortar = np.minimum(np.abs((yy * 3) % 1 - 0.5), np.abs((xx * 3 + row * 0.33) % 1 - 0.5))
            line = np.clip((0.46 - (0.5 - mortar)) * 30 + 1, 0, 1)
            crack = (1 - np.abs(fbm(51, 6, 3) * 2 - 1)) ** 12
            v = (0.55 + 0.3 * fbm(53, 8, 3)) * (1 - 0.5 * (1 - line)) * (1 - 0.6 * crack)
            c = np.stack([v, v * 0.96, v * 0.93], -1)
            h = line * 0.6 + fbm(53, 8, 3) * 0.4
        else:  # cloth
            weave = 0.5 + 0.25 * np.sin(xx * n * 0.8) * np.sin(yy * n * 0.8)
            v = (0.55 + 0.35 * fbm(61, 4, 3)) * (0.85 + 0.3 * weave)
            c = np.stack([v, v, v], -1)
            h = weave
        colors.append(np.clip(c, 0, 1))
        heights.append(h)
    col = np.concatenate([np.concatenate([c, np.ones((n, n, 1))], -1) for c in colors], 0)
    nrm = []
    for h in heights:
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.0
        gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.0
        v = np.stack([-gx, -gy, np.ones_like(h)], -1)
        v /= np.linalg.norm(v, axis=-1, keepdims=True)
        nrm.append(np.concatenate([v * 0.5 + 0.5, np.ones((n, n, 1))], -1))
    nrm = np.concatenate(nrm, 0)
    for arr, name, srgb in ((col, "scoria_color.webp", True), (nrm, "scoria_normal.webp", False)):
        h_, w_ = arr.shape[:2]
        img = bpy.data.images.new(name, w_, h_, alpha=True)
        img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
        # Blender's pixels run bottom-up; the strip's rows run top-down (glTF UVs: v = 0 at the top).
        img.pixels.foreach_set(np.flipud(arr).astype(np.float32).ravel())
        img.filepath_raw = os.path.join(OUT, name)
        img.file_format = "WEBP"
        bpy.context.scene.render.image_settings.quality = 88
        img.save(quality=88)


# ------------------------------------------------------------------------------------------ mesh kit
class Kit:
    """One prefab: a bmesh with per-corner tint + slot colours and metre UVs, and its collider solids."""

    def __init__(self, name, cls="static", seed=1):
        self.name, self.cls = name, cls
        self.rng = random.Random(seed)
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new("Col")
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.solids = []

    def _face(self, verts, slot, tint=None, jitter=0.06):
        bm = self.bm
        vs = [bm.verts.new(v) for v in verts]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        s = SLOTS[SLOT[slot]]
        t = tint or s[2]
        k = 1 + (self.rng.random() * 2 - 1) * jitter
        rgba = (min(1, t[0] * k), min(1, t[1] * k), min(1, t[2] * k), SLOT[slot] / 255.0)
        f.normal_update()
        nx, ny, nz = (abs(c) for c in f.normal)
        for l in f.loops:
            l[self.col] = rgba
            co = l.vert.co
            # Box projection, 2 m to a texture repeat.
            if nz >= nx and nz >= ny:
                u, v = co.x, co.y
            elif nx >= ny:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            l[self.uv].uv = (u / 2.0, -v / 2.0)

    def box(self, cx, cy, z0, hx, hy, z1, slot, yaw=0.0, tint=None, solid=False, top=None):
        c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        P = lambda x, y, z: (cx + x * c - y * s, cy + x * s + y * c, z)
        v = [P(-hx, -hy, z0), P(hx, -hy, z0), P(hx, hy, z0), P(-hx, hy, z0), P(-hx, -hy, z1), P(hx, -hy, z1), P(hx, hy, z1), P(-hx, hy, z1)]
        for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self._face([v[i] for i in f], slot, tint)
        self._face([v[4], v[5], v[6], v[7]], top or slot, tint if not top else None)
        self._face([v[3], v[2], v[1], v[0]], slot, tint)
        if solid:
            self.solids.append([0, round(cx, 3), round(-cy, 3), round(hx, 3), round(hy, 3), round(z0, 3), round(z1, 3), round(-yaw, 2)])

    def cyl(self, cx, cy, z0, r, z1, slot, n=10, r1=None, tint=None, solid=False, top=None):
        r1 = r if r1 is None else r1
        ring0 = [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n), z0) for i in range(n)]
        ring1 = [(cx + r1 * math.cos(2 * math.pi * i / n), cy + r1 * math.sin(2 * math.pi * i / n), z1) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            self._face([ring0[i], ring0[j], ring1[j], ring1[i]], slot, tint)
        self._face(ring1, top or slot, tint if not top else None)
        self._face(list(reversed(ring0)), slot, tint)
        if solid:
            self.solids.append([1, round(cx, 3), round(-cy, 3), round(max(r, r1), 3), round(max(r, r1), 3), round(z0, 3), round(z1, 3), 0])

    def prism(self, cx, cy, z0, hx, hy, z1, ridge, slot, yaw=0.0):
        """A gable roof: a box base from z0 to z1 with a ridge `ridge` m higher along X."""
        c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        P = lambda x, y, z: (cx + x * c - y * s, cy + x * s + y * c, z)
        a, b, cc, d = P(-hx, -hy, z1), P(hx, -hy, z1), P(hx, hy, z1), P(-hx, hy, z1)
        e, f = P(-hx, 0, z1 + ridge), P(hx, 0, z1 + ridge)
        self._face([a, b, f, e], slot)
        self._face([cc, d, e, f], slot)
        self._face([b, cc, f], slot)
        self._face([d, a, e], slot)

    def solid(self, shape, cx, cy, hx, hy, z0, z1, yaw=0.0):
        self.solids.append([shape, round(cx, 3), round(-cy, 3), round(hx, 3), round(hy, 3), round(z0, 3), round(z1, 3), round(-yaw, 2)])


# ------------------------------------------------------------------------------------------ prefabs
def p_pad():
    k = Kit("s_pad")
    n = 24
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        for r0, r1, slot, z in ((0, 8.75, "MI_Paving", 0.02), (8.75, 8.95, "MI_Ember", 0.03), (8.95, 10.3, "MI_BasaltDark", 0.02)):
            pts = [(r0 * math.cos(a0), r0 * math.sin(a0), z), (r1 * math.cos(a0), r1 * math.sin(a0), z), (r1 * math.cos(a1), r1 * math.sin(a1), z), (r0 * math.cos(a1), r0 * math.sin(a1), z)]
            k._face(pts if r0 > 0 else pts[1:], slot)
        # The rim's skirt down into the ground.
        k._face([(10.3 * math.cos(a1), 10.3 * math.sin(a1), 0.02), (10.3 * math.cos(a0), 10.3 * math.sin(a0), 0.02), (10.3 * math.cos(a0), 10.3 * math.sin(a0), -1.5), (10.3 * math.cos(a1), 10.3 * math.sin(a1), -1.5)], "MI_BasaltDark")
    # An anvil-mark inlay in the middle: iron, its edge glowing.
    k.box(0, 0, 0.02, 1.6, 0.5, 0.05, "MI_Iron")
    k.box(0, 0, 0.02, 0.5, 1.4, 0.05, "MI_Iron")
    k.box(0, 0, 0.05, 1.2, 0.08, 0.06, "MI_Ember")
    return k


def p_gate():
    k = Kit("s_gate", seed=2)
    for sx in (-1, 1):
        x = 3.391 * sx
        k.box(x, 0, -1.5, 0.781, 1.004, 7.436, "MI_Basalt", top="MI_BasaltDark")
        k.solid(0, x, 0, 0.781, 1.004, -1.5, 7.436)
        for z in (1.6, 3.6, 5.6):
            k.box(x, 0, z, 0.86, 1.08, z + 0.18, "MI_Iron")
        k.box(x - 0.7 * sx, -0.4, 2.4, 0.08, 0.08, 4.6, "MI_Ember")
    k.box(0, 0, 7.436, 4.4, 1.15, 8.3, "MI_Iron")
    k.box(0, 0, 8.3, 3.6, 0.9, 9.3, "MI_BasaltDark")
    k.box(0, -0.92, 7.6, 1.2, 0.05, 8.1, "MI_Ember")
    return k


def p_hall():
    """The Forge Hall: thick basalt walls, an iron roof, a glowing forge mouth and a tall chimney."""
    k = Kit("s_hall", "static", seed=3)
    hx, hy, h = 6.0, 4.2, 5.6
    k.box(0, 0, -1.5, hx, hy, h, "MI_Basalt", top="MI_Iron")
    k.solid(0, 0, 0, hx, hy, -1.5, h)
    k.prism(0, 0, h, hx + 0.5, hy + 0.6, h, 2.0, "MI_Iron")
    for x in (-hx, hx):
        k.box(x, 0, -1.5, 0.5, hy + 0.3, h + 0.2, "MI_BasaltDark")
    k.box(0, -hy - 0.05, 0.4, 1.0, 0.1, 1.3, "MI_Ember")  # the forge mouth (front)
    k.box(0, -hy - 0.1, 1.6, 1.6, 0.12, 2.8, "MI_Iron")
    k.box(0, -hy - 0.2, 2.8, 2.2, 0.3, 3.3, "MI_Iron")
    for x in (-3.8, 3.8):
        k.box(x, -hy - 0.04, 2.0, 0.7, 0.06, 3.4, "MI_Iron")  # shuttered windows, the fire showing through a slit
        k.box(x, -hy - 0.08, 2.6, 0.5, 0.06, 2.72, "MI_Ember")
    k.cyl(hx - 1.4, hy - 1.2, h, 1.0, h + 7.5, "MI_BasaltDark", n=8, r1=0.8)
    k.cyl(hx - 1.4, hy - 1.2, h + 7.5, 0.82, h + 7.9, "MI_Ember", n=8)
    k.box(-2.0, -hy - 1.6, 0, 0.9, 0.6, 0.9, "MI_Iron")  # an anvil before the door
    k.box(-2.0, -hy - 1.6, 0.9, 1.2, 0.4, 1.25, "MI_Iron")
    k.solid(0, -2.0, -hy - 1.6, 1.2, 0.6, -1.5, 1.25)
    return k


def p_house(name, seed, w, d, h):
    k = Kit(name, "static", seed=seed)
    k.box(0, 0, -1.5, w, d, h, "MI_Basalt")
    k.solid(0, 0, 0, w, d, -1.5, h)
    k.prism(0, 0, h, w + 0.4, d + 0.4, h, 1.6, "MI_Timber")
    k.box(0, -d - 0.04, 0, 0.7, 0.06, 2.2, "MI_Timber")  # door
    k.box(w * 0.55, -d - 0.04, 1.4, 0.45, 0.06, 2.1, "MI_Iron")  # shuttered window, a lit slit
    k.box(w * 0.55, -d - 0.08, 1.7, 0.32, 0.06, 1.8, "MI_Ember")
    k.box(-w - 0.04, 0, 1.4, 0.06, 0.45, 2.1, "MI_Iron")
    k.box(w * 0.5, d * 0.3, h + 0.6, 0.35, 0.35, h + 2.2, "MI_BasaltDark")
    return k


def p_shop():
    """The Cooling Rack: a basalt counter under a canvas awning on iron posts, a glass-chilled tonic pit beside it."""
    k = Kit("s_shop", "prop", seed=4)
    k.box(0, 0, -1.5, 1.8, 0.45, 1.05, "MI_Basalt", top="MI_Iron")
    k.solid(0, 0, 0, 1.8, 0.45, -1.5, 1.05)
    for sx in (-1, 1):
        k.box(1.95 * sx, 1.1, 0, 0.09, 0.09, 2.95, "MI_Iron")
        k.box(1.95 * sx, -0.6, 0, 0.09, 0.09, 2.6, "MI_Iron")
        k.solid(1, 1.95 * sx, 1.1, 0.12, 0.12, -1.5, 2.95)
        k.solid(1, 1.95 * sx, -0.6, 0.12, 0.12, -1.5, 2.6)
    k._face([(-2.2, -0.8, 2.6), (2.2, -0.8, 2.6), (2.2, 1.3, 3.0), (-2.2, 1.3, 3.0)], "MI_Cloth")
    k._face([(-2.2, 1.3, 3.0), (2.2, 1.3, 3.0), (2.2, -0.8, 2.6), (-2.2, -0.8, 2.6)], "MI_Cloth")
    # Racks of cooling blades behind the counter, and a glass pit of tonics.
    k.box(0, 1.45, 0, 1.5, 0.12, 2.0, "MI_Timber")
    for x in (-1.0, -0.4, 0.2, 0.8):
        k.box(x, 1.32, 0.6, 0.05, 0.03, 1.8, "MI_Brass")
    k.box(-1.2, 0, 1.05, 0.35, 0.25, 1.3, "MI_Obsidian")
    k.box(1.0, 0, 1.05, 0.3, 0.2, 1.2, "MI_Ember")
    return k


def p_brazier():
    k = Kit("s_brazier", "prop", seed=5)
    k.cyl(0, 0, -0.5, 0.32, 1.6, "MI_Iron", n=8, r1=0.22)
    k.cyl(0, 0, 1.6, 0.25, 2.0, "MI_Iron", n=8, r1=0.6)
    k.cyl(0, 0, 1.95, 0.5, 2.15, "MI_Ember", n=8, r1=0.3)
    k.solid(1, 0, 0, 0.32, 0.32, -1.5, 2.15)
    return k


def p_anvil():
    """The great anvil the outpost is named for, on a stepped plinth at the plaza's edge."""
    k = Kit("s_anvil", "static", seed=6)
    k.box(0, 0, -1.5, 1.9, 1.3, 0.45, "MI_Basalt")
    k.box(0, 0, 0.45, 1.3, 0.8, 1.0, "MI_BasaltDark")
    k.box(0, 0, 1.0, 0.55, 0.45, 1.9, "MI_Iron")
    k.box(0.2, 0, 1.9, 1.6, 0.55, 2.4, "MI_Iron")
    k.box(-1.75, 0, 2.0, 0.45, 0.32, 2.35, "MI_Iron")
    k.box(0.2, 0, 2.4, 1.2, 0.5, 2.45, "MI_Ember")
    k.solid(0, 0, 0, 1.9, 1.3, -1.5, 1.0)
    k.solid(0, 0, 0, 1.6, 0.6, 1.0, 1.5)
    return k


def p_cairn():
    """The lava-ward cairn beside the main pad (where Orla stands): stacked basalt with an ember heart."""
    k = Kit("s_cairn", "prop", seed=7)
    k.cyl(0, 0, -0.5, 0.75, 0.6, "MI_Basalt", n=7, r1=0.6)
    k.cyl(0.05, 0, 0.6, 0.55, 1.15, "MI_BasaltDark", n=7, r1=0.42)
    k.cyl(-0.03, 0.02, 1.15, 0.38, 1.6, "MI_Basalt", n=6, r1=0.22)
    k.box(0, -0.5, 0.5, 0.2, 0.08, 0.8, "MI_Ember")
    k.solid(1, 0, 0, 0.75, 0.75, -1.5, 1.6)
    return k


def p_ingots():
    k = Kit("s_ingots", "prop", seed=8)
    for i, (x, y, z) in enumerate([(-0.5, 0, 0), (0.5, 0, 0), (0, 0, 0.32), (-0.5, 0.7, 0), (0.5, 0.7, 0)]):
        k.box(x, y, z, 0.45, 0.28, z + 0.32, "MI_Iron" if i % 2 else "MI_Brass")
    k.solid(0, 0, 0.35, 1.0, 0.65, -1.5, 0.64)
    return k


def p_ringwall():
    k = Kit("s_ringwall", "static", seed=9)
    k.box(0, 0, -4, 2.1, 0.4, 3.0, "MI_Basalt")
    k.box(0, 0, 3.0, 2.15, 0.48, 3.6, "MI_BasaltDark")
    for x in (-1.4, 0, 1.4):
        k.box(x, 0, 3.6, 0.35, 0.42, 4.0, "MI_BasaltDark")
    k.box(0, -0.42, 1.2, 1.6, 0.04, 1.3, "MI_Iron")
    k.solid(0, 0, 0, 2.1, 0.4, -4, 3.6)
    return k


def p_ringpost():
    k = Kit("s_ringpost", "static", seed=10)
    k.cyl(0, 0, -4, 0.75, 4.2, "MI_BasaltDark", n=8)
    k.cyl(0, 0, 4.2, 0.85, 4.45, "MI_Iron", n=8)
    k.cyl(0, 0, 4.45, 0.3, 4.75, "MI_Ember", n=6)
    k.solid(1, 0, 0, 0.75, 0.75, -4, 4.2)
    return k


def p_ringgate():
    k = Kit("s_ringgate", "static", seed=11)
    for sx in (-1, 1):
        k.box(2.8 * sx, 0, -4, 0.7, 0.9, 5.6, "MI_Basalt", top="MI_BasaltDark")
        k.solid(0, 2.8 * sx, 0, 0.7, 0.9, -4, 5.6)
        k.box(2.8 * sx, -0.92, 3.2, 0.25, 0.05, 4.6, "MI_Ember")
        k.cyl(2.8 * sx, 0, 5.6, 0.45, 6.2, "MI_Iron", n=6)
        k.cyl(2.8 * sx, 0, 6.2, 0.3, 6.6, "MI_Ember", n=6)
    k.box(0, 0, 5.0, 3.5, 0.6, 5.7, "MI_Iron")
    return k


def p_waystone():
    k = Kit("s_waystone", "prop", seed=12)
    k.box(0, 0, -0.5, 0.55, 0.55, 0.3, "MI_BasaltDark")
    k._face([(-0.32, -0.32, 0.3), (0.32, -0.32, 0.3), (0.0, 0.0, 2.6)], "MI_Obsidian")
    k._face([(0.32, -0.32, 0.3), (0.32, 0.32, 0.3), (0.0, 0.0, 2.6)], "MI_Obsidian")
    k._face([(0.32, 0.32, 0.3), (-0.32, 0.32, 0.3), (0.0, 0.0, 2.6)], "MI_Obsidian")
    k._face([(-0.32, 0.32, 0.3), (-0.32, -0.32, 0.3), (0.0, 0.0, 2.6)], "MI_Obsidian")
    k.box(0, -0.2, 1.0, 0.06, 0.03, 1.6, "MI_Ember")
    k.solid(1, 0, 0, 0.45, 0.45, -1.5, 2.0)
    return k


def p_banner():
    k = Kit("s_banner", "prop", seed=13)
    k.cyl(0, 0, -0.5, 0.12, 5.4, "MI_Iron", n=6)
    k._face([(0.1, 0, 5.2), (1.4, 0, 5.2), (1.4, 0, 2.8), (0.1, 0, 2.8)], "MI_Cloth")
    k._face([(0.1, 0, 2.8), (1.4, 0, 2.8), (1.4, 0, 5.2), (0.1, 0, 5.2)], "MI_Cloth")
    k.solid(1, 0, 0, 0.2, 0.2, -1.5, 5.4)
    return k


PREFABS = [p_pad, p_gate, p_hall, lambda: p_house("s_house", 21, 3.0, 2.4, 3.8), lambda: p_house("s_lodge", 22, 3.6, 2.8, 4.2), p_shop, p_brazier,
           p_anvil, p_cairn, p_ingots, p_ringwall, p_ringpost, p_ringgate, p_waystone, p_banner]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    strips()
    mat = bpy.data.materials.new("town_opaque")
    info = []
    for make in PREFABS:
        k = make()
        bmesh.ops.triangulate(k.bm, faces=k.bm.faces[:])
        me = bpy.data.meshes.new(k.name)
        k.bm.to_mesh(me)
        ca = me.color_attributes["Col"]
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = me.color_attributes.find("Col")
        me.materials.append(mat)
        ob = bpy.data.objects.new(k.name, me)
        bpy.context.scene.collection.objects.link(ob)
        xs = [v.co for v in k.bm.verts]
        height = max(v.z for v in xs)
        radius = max(math.hypot(v.x, v.y) for v in xs)
        info.append({"name": k.name, "cls": k.cls, "tris": [len(k.bm.faces), 0], "height": round(height, 2), "radius": round(radius, 2), "solids": k.solids})
        print(f"PREFAB {k.name} tris {len(k.bm.faces)} height {height:.2f} radius {radius:.2f} solids {len(k.solids)}")
        k.bm.free()
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "scoria_raw.glb"), export_format="GLB", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_normals=True, export_texcoords=True, export_materials="EXPORT", export_yup=True, export_apply=False)
    with open(os.path.join(OUT, "anvil.json"), "w") as f:
        json.dump({"prefabs": info, "layers": LAYERS, "layerSize": LAYER,
                   "slots": [{"name": s[0], "layer": s[1], "tint": [1, 1, 1], "rough": s[3], "metal": s[4], "normal": s[5], "emissive": [0, 0, 0, 0], "night": [0, 0, 0, 0], "cutout": False, "glow": s[6]} for s in SLOTS]}, f, indent=1)
    print("EXPORTED", OUT)


main()
