# Scoria's natural scatter (lane `planet`, D-planet-7): headless Blender build of the forge-world's own
# props, drawn on Scoria in place of the shared kit's trees and rocks (apps/client/src/render/scatter.ts).
# Every mesh is built here from primitives and noise (our own work, CC BY 4.0; no kit, no download):
#
#   blender -b --disable-autoexec --factory-startup --python-exit-code 1 --python build_scatter.py -- --out <dir>
#
# Four kinds, each standing in for one of Scoria's prop kinds at its collider size (planet/props.ts
# PROP_DEFS, scale 1), so placement, colliders and the server stay exactly as they are:
#   deadtree -> petrified trees   (trunk ~0.3 m radius, ~6 m): twisted, charred, ember-cracked
#   boulder  -> basalt columns    (~1.7 m radius, ~2.3 m): hexagonal, stepped
#   spire    -> obsidian shards   (~1.8 m radius, up to ~15 m): glossy, dark, sharp
#   rock     -> slag heaps        (~0.7 m radius, ~0.9 m): lumpy, with cooled drips
# Two or three variants each (three trees, the commonest; nine models, each one instanced draw per level),
# nodes `<name>_L0` and `<name>_L1` (decimated). Frame: Blender Z up, base at Z = 0; glTF puts it Y up. Vertex colour RGB is the paint (linear) and its alpha the glow (0..1):
# the client's scatter material lights `alpha` of the colour above the bloom threshold.
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, noise

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGV[ARGV.index("--out") + 1] if "--out" in ARGV else "/tmp/fl-scatter")
os.makedirs(OUT, exist_ok=True)

C = {
    "ash": (0.34, 0.32, 0.30), "ash_lt": (0.50, 0.47, 0.44), "char": (0.06, 0.05, 0.045), "ember": (1.0, 0.30, 0.04),
    "basalt": (0.06, 0.056, 0.055), "basalt_lt": (0.11, 0.10, 0.095), "basalt_top": (0.2, 0.185, 0.17),
    "obsidian": (0.018, 0.014, 0.024), "obsidian_edge": (0.10, 0.075, 0.15), "slag": (0.12, 0.085, 0.07), "slag_lt": (0.22, 0.15, 0.11),
}


def srgb(x):
    return x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055


class Kit:
    def __init__(self, name, seed):
        self.name = name
        self.rng = random.Random(seed)
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new("Col")

    def _add(self, verts, faces, color, glow=0.0, jitter=0.08, shade=None):
        vs = [self.bm.verts.new(v) for v in verts]
        for f in faces:
            try:
                face = self.bm.faces.new([vs[i] for i in f])
            except ValueError:
                continue
            k = 1 + (self.rng.random() * 2 - 1) * jitter
            for l in face.loops:
                c = shade(l.vert.co) if shade else color
                g = glow(l.vert.co) if callable(glow) else glow
                # Blender's byte colour layer takes sRGB; the palette is linear (what glTF ships).
                l[self.col] = (srgb(min(1, c[0] * k)), srgb(min(1, c[1] * k)), srgb(min(1, c[2] * k)), g)

    def prism(self, base, r0, r1, h, sides, color, top=None, rz=0.0, tilt=(0, 0), glow=0.0, shade=None):
        """A tapered prism (cylinder with `sides`) from `base` up `h`, top radius r1."""
        m = Matrix.Translation(Vector(base)) @ Matrix.Rotation(tilt[0], 4, "X") @ Matrix.Rotation(tilt[1], 4, "Y")
        ring = lambda r, z: [m @ Vector((math.cos(rz + 2 * math.pi * i / sides) * r, math.sin(rz + 2 * math.pi * i / sides) * r, z)) for i in range(sides)]
        a, b = ring(r0, 0), ring(r1, h)
        faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
        self._add(a + b, faces, color, glow, shade=shade)
        if r1 > 1e-4:
            self._add(b, [tuple(range(sides))], top or color, glow)
        return m @ Vector((0, 0, h))

    def shard(self, base, r, h, sides, tilt, rz, color, edge):
        """A sharp faceted shard: a prism that narrows to a point, its upper facets catching light."""
        m = Matrix.Translation(Vector(base)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(tilt[0], 4, "X") @ Matrix.Rotation(tilt[1], 4, "Y")
        ring = [m @ Vector((math.cos(2 * math.pi * i / sides) * r * (0.8 + 0.4 * self.rng.random()), math.sin(2 * math.pi * i / sides) * r * (0.8 + 0.4 * self.rng.random()), 0)) for i in range(sides)]
        tip = m @ Vector((r * 0.15 * (self.rng.random() - 0.5), r * 0.15 * (self.rng.random() - 0.5), h))
        waist = [m @ Vector((math.cos(2 * math.pi * i / sides + 0.2) * r * 0.62, math.sin(2 * math.pi * i / sides + 0.2) * r * 0.62, h * 0.55)) for i in range(sides)]
        verts = ring + waist + [tip]
        faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
        faces += [(sides + i, sides + (i + 1) % sides, 2 * sides) for i in range(sides)]
        self._add(verts, faces, color, 0.0, jitter=0.05, shade=lambda p: edge if (p - m.translation).length > h * 0.5 else color)

    def blob(self, ctr, size, color, sub=1, rough=0.3, seed=0, glow=0.0, shade=None):
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=1.0)
        off = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
        for v in tmp.verts:
            v.co *= 1.0 + rough * noise.noise(v.co * 1.4 + off)
            if v.co.z < -0.45:
                v.co.z = -0.45
        m = Matrix.Translation(Vector(ctr)) @ Matrix.Diagonal(Vector((size[0] / 2, size[1] / 2, size[2] / 2, 1.0)))
        verts = [m @ v.co for v in tmp.verts]
        idx = {v: i for i, v in enumerate(tmp.verts)}
        faces = [tuple(idx[v] for v in f.verts) for f in tmp.faces]
        tmp.free()
        self._add(verts, faces, color, glow, jitter=0.1, shade=shade)

    def limb(self, a, b, r1, r2, color, segs=6, glow=0.0, shade=None):
        a, b = Vector(a), Vector(b)
        d = b - a
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        vs = []
        for rr, z in ((r1, 0.0), (r2, d.length)):
            for i in range(segs):
                ang = 2 * math.pi * i / segs
                vs.append(Vector((math.cos(ang) * rr, math.sin(ang) * rr, z)))
        m = Matrix.Translation(a) @ q.to_matrix().to_4x4()
        vs = [m @ v for v in vs]
        faces = [(i, (i + 1) % segs, segs + (i + 1) % segs, segs + i) for i in range(segs)]
        faces.append(tuple(range(segs, 2 * segs)))
        self._add(vs, faces, color, glow, shade=shade)


# ------------------------------------------------------------------------------------------ the kinds
def crack(k, path, width, outward):
    """A glowing crack: a thin zigzag strip laid just proud of a surface (`path` points, `outward` normals)."""
    verts, faces = [], []
    for n, (p, o) in enumerate(zip(path, outward)):
        side = o.cross(Vector((0, 0, 1))).normalized() * (width / 2)
        verts += [p + o * 0.012 - side, p + o * 0.012 + side]
        if n:
            j = 2 * n
            faces.append((j - 2, j - 1, j + 1, j))
    k._add(verts, faces, C["ember"], 1.0, jitter=0.0)


def trunk_at(pts, z):
    for a, b in zip(pts, pts[1:]):
        if a.z <= z <= b.z:
            t = (z - a.z) / max(b.z - a.z, 1e-6)
            return a.lerp(b, t)
    return pts[-1]


def petrified(i):
    """A petrified tree: a twisted ash-grey trunk charred at the foot, dead limbs, ember cracks in the bark."""
    k = Kit(f"SC_Petrified_{i}", 100 + i)
    rng = k.rng
    H = 5.4 + rng.random() * 1.2
    pts = [Vector((0, 0, -0.3))]
    lean = Vector(((rng.random() - 0.5) * 0.5, (rng.random() - 0.5) * 0.5, 0))
    for s in range(1, 7):
        t = s / 6
        twist = Vector((math.sin(t * 5 + i) * 0.24, math.cos(t * 4 + i) * 0.24, 0))
        pts.append(Vector((0, 0, H * t)) + lean * t * H * 0.3 + twist)
    radius = lambda s: max(0.05, 0.44 * (1 - s * 0.14))
    bark = lambda p: C["char"] if p.z < 0.9 + 0.3 * noise.noise(p * 3) else (C["ash_lt"] if noise.noise(p * 2.3) > 0.2 else C["ash"])
    for s in range(6):
        k.limb(pts[s], pts[s + 1], radius(s), radius(s + 1), C["ash"], segs=7, shade=bark)
    # A snapped crown: a jagged charred stub where the top broke off.
    top = pts[-1]
    k.limb(top, top + Vector((0.15, -0.1, 0.45)), radius(6), 0.02, C["char"], segs=5)
    for b in range(3 + i % 2):
        s = 2 + b % 4
        base = pts[s]
        ang = b * 2.1 + rng.random() * 0.8
        L = 1.1 + rng.random() * 1.3
        tip = base + Vector((math.cos(ang) * L, math.sin(ang) * L, 0.5 + rng.random() * 1.0))
        k.limb(base, tip, 0.14, 0.035, C["ash"], segs=5, shade=bark)
        k.limb(tip, tip + Vector((math.cos(ang + 0.8) * 0.55, math.sin(ang + 0.8) * 0.55, 0.45)), 0.04, 0.012, C["char"], segs=4)
    for r in range(5):
        ang = r * 2 * math.pi / 5 + rng.random() * 0.5
        k.limb((0, 0, 0.75), (math.cos(ang) * 1.0, math.sin(ang) * 1.0, -0.2), 0.2, 0.07, C["char"], segs=5)
    # Ember cracks: two or three zigzag seams up the trunk, still glowing inside the stone.
    for c in range(2 + i % 2):
        ang0 = c * 2.4 + rng.random()
        path, outward = [], []
        z = 0.35
        while z < H * (0.45 + 0.15 * c):
            ang = ang0 + math.sin(z * 2.7 + c) * 0.22
            ctr = trunk_at(pts, z)
            s = min(5.99, max(0, (z + 0.3) / (H + 0.3) * 6))
            r = radius(int(s)) * (1 - (s % 1)) + radius(int(s) + 1) * (s % 1)
            o = Vector((math.cos(ang), math.sin(ang), 0))
            path.append(ctr + o * r * 0.93)
            outward.append(o)
            z += 0.32
        crack(k, path, 0.07, outward)
    return k


def basalt(i):
    """Basalt columns: close-packed hexagonal prisms stepped down from a tall middle, tops lighter and
    flat, joints banded; the bigger variants keep a toppled column at the foot."""
    k = Kit(f"SC_Basalt_{i}", 200 + i)
    rng = k.rng
    r = 0.42
    pitch = r * math.sqrt(3) + 0.03  # flat-to-flat neighbours, a crack between
    rings = 1 if i == 0 else 2
    cells = []
    for q in range(-rings, rings + 1):
        for rr in range(max(-rings, -q - rings), min(rings, -q + rings) + 1):
            x = pitch * (q + rr / 2)
            y = pitch * rr * math.sqrt(3) / 2
            cells.append((x, y, max(abs(q), abs(rr), abs(q + rr))))
    for x, y, ring in cells:
        if ring == 2 and rng.random() < 0.4:
            continue
        step = [2.3, 1.55, 0.85][ring] - rng.random() * 0.35 + (0.25 if rng.random() < 0.2 else 0)
        band = lambda p: C["basalt_lt"] if (p.z % 0.62) < 0.07 else C["basalt"]
        tilt = ((rng.random() - 0.5) * 0.05, (rng.random() - 0.5) * 0.05)
        top = k.prism((x, y, -0.4), r, r * 0.96, step + 0.4, 6, C["basalt"], top=C["basalt"], rz=math.pi / 6, tilt=tilt, shade=band)
        # A worn cap: a short lighter chamfer on each column head.
        k.prism(tuple(top), r * 0.96, r * 0.8, 0.08, 6, C["basalt_top"], top=C["basalt_top"], rz=math.pi / 6, tilt=tilt)
    if i > 0:
        ang = rng.random() * 2 * math.pi
        d = pitch * (rings + 0.9)
        base = Vector((math.cos(ang) * d, math.sin(ang) * d, 0.3))
        m = Matrix.Rotation(ang + math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X")
        verts = []
        L = 1.4
        for z in (0.0, L):
            for j in range(6):
                a = math.pi / 6 + j * math.pi / 3
                verts.append(base + (m @ Vector((math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, z - L / 2))).to_3d())
        faces = [(j, (j + 1) % 6, 6 + (j + 1) % 6, 6 + j) for j in range(6)]
        k._add(verts, faces + [tuple(range(6))[::-1], tuple(range(6, 12))], C["basalt"], shade=lambda p: C["basalt_lt"] if p.z > 0.55 else C["basalt"])
    return k


def obsidian(i):
    """Obsidian shards: a clump of tall black-glass blades leaning out, edges catching a violet sheen."""
    k = Kit(f"SC_Obsidian_{i}", 300 + i)
    rng = k.rng
    k.shard((0, 0, -0.5), 1.05, 11 + i * 2.5, 5, (0.05, 0.03), 0.3 * i, C["obsidian"], C["obsidian_edge"])
    k.shard((0.5, -0.3, -0.5), 0.7, 7 + i * 1.5, 5, (0.12, -0.1), 1.1, C["obsidian"], C["obsidian_edge"])
    for n in range(5 + i):
        ang = n * 2 * math.pi / (5 + i) + rng.random() * 0.4
        d = 0.95 + rng.random() * 0.6
        k.shard((math.cos(ang) * d, math.sin(ang) * d, -0.4), 0.42 + rng.random() * 0.25, 2.5 + rng.random() * 4.5, 5,
                (math.sin(ang) * -0.4, math.cos(ang) * 0.4), rng.random() * 3, C["obsidian"], C["obsidian_edge"])
    return k


def slag(i):
    """A slag heap: lumpy cooled slag with drips run down its sides and a seam still glowing."""
    k = Kit(f"SC_Slag_{i}", 400 + i)
    rng = k.rng
    hot = lambda p: abs(noise.noise(p * 2.6 + Vector((i * 2.0, 1.0, 0)))) < 0.09 and p.z > 0.15
    seam = lambda p: 0.9 if hot(p) else 0.0
    tone = lambda p: C["ember"] if hot(p) else (C["slag_lt"] if noise.noise(p * 4) > 0.3 else C["slag"])
    k.blob((0, 0, 0.3), (1.5, 1.35, 1.1), C["slag"], sub=2, rough=0.35, seed=i, glow=seam, shade=tone)
    for n in range(3):
        ang = rng.random() * 2 * math.pi
        k.blob((math.cos(ang) * 0.55, math.sin(ang) * 0.55, 0.12), (0.7, 0.6, 0.5), C["slag"], sub=1, rough=0.3, seed=i * 7 + n,
               shade=lambda p: C["slag_lt"] if noise.noise(p * 4) > 0.3 else C["slag"])
    for n in range(5):
        ang = n * 2 * math.pi / 5 + rng.random() * 0.6
        top = Vector((math.cos(ang) * 0.42, math.sin(ang) * 0.42, 0.72))
        k.limb(top, top + Vector((math.cos(ang) * 0.38, math.sin(ang) * 0.38, -0.78)), 0.06, 0.11, C["char"], segs=5)
    return k


BUILDERS = [petrified(i) for i in range(3)] + [basalt(i) for i in range(2)] + [obsidian(i) for i in range(2)] + [slag(i) for i in range(2)]


def to_object(name, bm):
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    for p in me.polygons:
        p.use_smooth = False
    ca = me.color_attributes["Col"]
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = me.color_attributes.find("Col")
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for k in BUILDERS:
        tris0 = len(k.bm.faces)
        lod0 = to_object(k.name + "_L0", k.bm.copy())
        lod1 = to_object(k.name + "_L1", k.bm)
        mod = lod1.modifiers.new("dec", "DECIMATE")
        mod.ratio = 0.35
        bpy.context.view_layer.objects.active = lod1
        bpy.ops.object.modifier_apply(modifier="dec")
        print(f"SCATTER {k.name} L0 {sum(len(p.vertices) - 2 for p in lod0.data.polygons)} L1 {sum(len(p.vertices) - 2 for p in lod1.data.polygons)} tris")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "scatter_scoria_raw.glb"), export_format="GLB", export_yup=True, export_apply=True,
                              export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_normals=True, export_texcoords=False, export_animations=False)
    print("EXPORTED", os.path.getsize(os.path.join(OUT, "scatter_scoria_raw.glb")))


main()
