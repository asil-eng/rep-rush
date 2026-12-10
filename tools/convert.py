"""Convert a source model (fbx/obj/blend) to a web-friendly .glb.

Usage:
  Blender -b -P tools/convert.py -- <input> <texture_dir> <output.glb> [max_tex=1024]

- Relinks missing textures by filename from <texture_dir>
- Downscales textures larger than max_tex
- Exports a single binary glTF with embedded textures
"""
import bpy, sys, os, mathutils

argv = sys.argv[sys.argv.index("--") + 1:]
src, texdir, out = argv[0], argv[1], argv[2]
max_tex = int(argv[3]) if len(argv) > 3 else 1024

ext = os.path.splitext(src)[1].lower()
if ext == ".blend":
    bpy.ops.wm.open_mainfile(filepath=src)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=src, automatic_bone_orientation=False)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=src)

# index available textures by lowercase basename (with and without extension)
import re
norm = lambda n: re.sub(r"[^a-z0-9]", "", os.path.splitext(n.lower())[0].replace(".tga", ""))
index = {}
if texdir and os.path.isdir(texdir):
    for f in os.listdir(texdir):
        p = os.path.join(texdir, f)
        index[f.lower()] = p
        index[os.path.splitext(f)[0].lower()] = p
        index[norm(f)] = p

def resolve(img):
    path = bpy.path.abspath(img.filepath) if img.filepath else ""
    if path and os.path.isfile(path):
        return path
    names = [os.path.basename(path).lower(), img.name.lower()]
    for n in names:
        if not n:
            continue
        for key in (norm(n), n, os.path.splitext(n)[0], n + ".png", n + ".jpg", n + ".jpeg"):
            if key in index:
                return index[key]
        # "foo.tga" -> "foo.tga.png" style renames
        for k, p in index.items():
            if k.startswith(os.path.splitext(n)[0]) and n:
                return p
    return None

for img in list(bpy.data.images):
    if img.source != "FILE":
        continue
    cur = bpy.path.abspath(img.filepath) if img.filepath else ""
    if not img.packed_file and (not os.path.isfile(cur) or not img.has_data or img.size[0] == 0):
        p = resolve(img)
        if p:
            img.filepath = p
            img.reload()
    try:
        w, h = img.size
    except Exception:
        w = h = 0
    if w == 0:
        print("MISSING TEXTURE:", img.name, img.filepath)
        continue
    if max(w, h) > max_tex:
        s = max_tex / max(w, h)
        img.scale(max(1, int(w * s)), max(1, int(h * s)))
    try:
        img.pack()
    except Exception as e:
        print("PACK FAILED:", img.name, e)

# optional: remove named objects (comma-separated env DROP)
for name in filter(None, os.environ.get("DROP", "").split(",")):
    ob = bpy.data.objects.get(name)
    if ob:
        bpy.data.objects.remove(ob, do_unlink=True)

# drop objects that are not meshes/armatures/empties (cameras, lights)
for ob in list(bpy.data.objects):
    if ob.type in {"CAMERA", "LIGHT"}:
        bpy.data.objects.remove(ob, do_unlink=True)

# report bounds
mn = mathutils.Vector((1e9,) * 3); mx = mathutils.Vector((-1e9,) * 3)
for ob in bpy.context.scene.objects:
    if ob.type == "MESH":
        for c in ob.bound_box:
            w = ob.matrix_world @ mathutils.Vector(c)
            mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
print("BOUNDS", tuple(round(v, 3) for v in mn), tuple(round(v, 3) for v in mx))
print("OBJECTS", [(o.name, o.type) for o in bpy.context.scene.objects][:40])

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_image_format="WEBP",
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_apply=False,
    export_animations=False,
    export_morph=False,
    export_yup=True,
)
print("WROTE", out, os.path.getsize(out))
