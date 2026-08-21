"""
Assa iluminacao (Cycles -> vertex color) num .blend ja existente, em vez de
montar a cena do zero — o jeito certo de gerar o GLB final depois de uma
edicao manual no Blender (ver README.md, secao "Editar visualmente").

  blender --background --python bake_from_blend.py -- out/office.blend out/office-baked.glb

Sem argumentos, usa out/office.blend -> out/office-baked.glb.
"""
import bpy
import sys
import math
import os
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
BLEND_PATH = argv[0] if len(argv) > 0 else os.path.join(HERE, "out", "office.blend")
OUT_PATH = argv[1] if len(argv) > 1 else os.path.join(HERE, "out", "office-baked.glb")

bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
scene = bpy.context.scene

mesh_objs = [o for o in scene.objects if o.type == "MESH"]
if not mesh_objs:
    raise RuntimeError(f"nenhum mesh encontrado em {BLEND_PATH}")

corners_all = []
for o in mesh_objs:
    corners_all += [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
xs = [c.x for c in corners_all]; ys = [c.y for c in corners_all]; zs = [c.z for c in corners_all]
center = mathutils.Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2))
span_x, span_y, span_z = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
print(f"SCENE_BOUNDS x=[{min(xs):.1f},{max(xs):.1f}] y=[{min(ys):.1f},{max(ys):.1f}] z=[{min(zs):.1f},{max(zs):.1f}]")

# --- device Cycles ----------------------------------------------------------
scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
    print("CYCLES device: GPU/OPTIX")
except Exception as e:
    scene.cycles.device = "CPU"
    print("CYCLES device: CPU (fallback)", e)

# --- luz (recria o que so existia em memoria na hora do save do .blend) ----
world = bpy.data.worlds.new("RenderWorld")
scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes.get("Background")
if bg is None:
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.get("World Output") or nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
bg.inputs[0].default_value = (0.05, 0.05, 0.06, 1)
bg.inputs[1].default_value = 0.6

if not any(o.name == "CampusSun" for o in scene.objects):
    sun_data = bpy.data.lights.new("CampusSun", type="SUN")
    sun_data.energy = 1.6
    sun_data.angle = math.radians(6)
    sun_data.color = (1.0, 0.96, 0.88)
    sun_obj = bpy.data.objects.new("CampusSun", sun_data)
    sun_obj.rotation_euler = (math.radians(35), math.radians(20), 0)
    scene.collection.objects.link(sun_obj)

for obj in list(scene.objects):
    if obj.name.startswith("computerScreen") and obj.type == "MESH" and not obj.name.startswith("VC_"):
        mat = bpy.data.materials.new("ScreenGlow")
        mat.use_nodes = True
        mnt = mat.node_tree
        bsdf = mnt.nodes.get("Principled BSDF")
        if bsdf is None:
            bsdf = mnt.nodes.new("ShaderNodeBsdfPrincipled")
            mout = mnt.nodes.get("Material Output") or mnt.nodes.new("ShaderNodeOutputMaterial")
            mnt.links.new(bsdf.outputs["BSDF"], mout.inputs["Surface"])
        bsdf.inputs["Emission Color"].default_value = (0.25, 0.55, 1.0, 1)
        bsdf.inputs["Emission Strength"].default_value = 1.0
        obj.data.materials.clear()
        obj.data.materials.append(mat)

# --- bake em vertex color ----------------------------------------------------
for obj in mesh_objs:
    if "Bake" not in obj.data.color_attributes:
        obj.data.color_attributes.new(name="Bake", type="BYTE_COLOR", domain="CORNER")
    bake_idx = obj.data.color_attributes.find("Bake")
    obj.data.color_attributes.active_color_index = bake_idx
    obj.data.color_attributes.render_color_index = bake_idx

for o in scene.objects:
    o.select_set(False)
for obj in mesh_objs:
    obj.select_set(True)
bpy.context.view_layer.objects.active = mesh_objs[0]

scene.render.bake.target = "VERTEX_COLORS"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
print(f"BAKING {len(mesh_objs)} objetos...")
bpy.ops.object.bake(type="COMBINED")
print("BAKE OK")

# export_vertex_color="ACTIVE" forca o exportador a mandar o atributo de
# cor ATIVO como COLOR_0, sem depender de detectar um node no grafo do
# material — o jeito "MATERIAL" (default) as vezes sintetiza um COLOR_0
# branco falso e manda o dado de verdade como COLOR_1 (que o three.js nem
# le), aparentemente de forma inconsistente entre sessoes do Blender.
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_PATH,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
    export_vertex_color="ACTIVE",
)
print(f"EXPORTED {OUT_PATH}")
