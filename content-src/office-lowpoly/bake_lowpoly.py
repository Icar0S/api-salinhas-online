"""
Recolore (tema escritorio de TI/QA, ver style.json) e assa iluminacao real
de Cycles (GI, sombra suave) no asset "low poly office" (BlendSwap #81253),
em vertex color — mesma tecnica de office-demo/quality-test-room.

  blender --background --python bake_lowpoly.py -- --bake

Sem --bake so recolore e exporta rapido (sem luz), pra checar a paleta.
"""
import bpy
import sys
import math
import os
import json
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "source", "office project 7 aug 2015.blend")
OUT_DIR = os.path.join(HERE, "out")
os.makedirs(OUT_DIR, exist_ok=True)

with open(os.path.join(HERE, "style.json"), "r", encoding="utf-8") as f:
    STYLE = json.load(f)

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
DO_BAKE = "--bake" in argv

bpy.ops.wm.open_mainfile(filepath=SRC)
scene = bpy.context.scene

# --- paleta ------------------------------------------------------------
# Este .blend e de 2015 (Blender 2.75) — os materiais usam node "Diffuse
# BSDF" (Cycles pre-Principled, que nem existia ainda). O exportador de
# gltf so entende "Principled BSDF"; com Diffuse BSDF ele nao exporta cor
# nenhuma (material sai vazio, tudo cinza default). Reconstroi cada
# material do zero com um Principled BSDF de verdade em vez de tentar
# editar o node antigo.
palette = STYLE["palette"]
for mat in bpy.data.materials:
    if mat.name not in palette and mat.name != "screen":
        continue
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if mat.name == "screen":
        ec = STYLE["screenEmissionColor"]
        bsdf.inputs["Base Color"].default_value = (0.01, 0.01, 0.01, 1.0)
        bsdf.inputs["Emission Color"].default_value = (ec[0], ec[1], ec[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = STYLE["screenEmissionStrength"]
    else:
        c = palette[mat.name]
        bsdf.inputs["Base Color"].default_value = (c[0], c[1], c[2], c[3] if len(c) > 3 else 1.0)
        if mat.name == "glass" and len(c) > 3:
            mat.blend_method = "BLEND"
            bsdf.inputs["Alpha"].default_value = c[3]

blend_path = os.path.join(OUT_DIR, "lowpoly-office.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print(f"SAVED_BLEND {blend_path}")

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
corners_all = []
for o in meshes:
    corners_all += [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
xs = [c.x for c in corners_all]; ys = [c.y for c in corners_all]; zs = [c.z for c in corners_all]
center = mathutils.Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2))
print(f"BOUNDS x=[{min(xs):.1f},{max(xs):.1f}] y=[{min(ys):.1f},{max(ys):.1f}] z=[{min(zs):.1f},{max(zs):.1f}]")

out_name = "lowpoly-office-baked.glb" if DO_BAKE else "lowpoly-office-preview.glb"
out_path = os.path.join(OUT_DIR, out_name)

if DO_BAKE:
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

    world = bpy.data.worlds.new("RenderWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    if bg is None:
        bg = nt.nodes.new("ShaderNodeBackground")
        out = nt.nodes.get("World Output") or nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    bg.inputs[0].default_value = (0.06, 0.06, 0.08, 1)
    bg.inputs[1].default_value = 0.5

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 1.8
    sun_data.angle = math.radians(6)
    sun_data.color = (0.95, 0.97, 1.0)  # levemente frio, tema tech
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.rotation_euler = (math.radians(45), math.radians(15), 0)
    scene.collection.objects.link(sun_obj)

    # algumas luzes de teto pra cobrir a planta de 17x17 de forma mais
    # uniforme do que so o sol (o "room" so tem ~1.46m de altura, meio-parede
    # de baia, entao o sol sozinho deixaria cantos mal cobertos)
    for gx in (-5, 0, 5):
        for gy in (-5, 0, 5):
            ld = bpy.data.lights.new(f"Ceiling_{gx}_{gy}", type="AREA")
            ld.energy = 80
            ld.size = 3
            ld.color = (1.0, 0.98, 0.94)
            lo = bpy.data.objects.new(f"Ceiling_{gx}_{gy}", ld)
            lo.location = (center.x + gx, center.y + gy, max(zs) + 3.0)
            lo.rotation_euler = (0, 0, 0)
            scene.collection.objects.link(lo)

    for obj in meshes:
        if "Bake" not in obj.data.color_attributes:
            obj.data.color_attributes.new(name="Bake", type="BYTE_COLOR", domain="CORNER")
        bake_idx = obj.data.color_attributes.find("Bake")
        obj.data.color_attributes.active_color_index = bake_idx
        obj.data.color_attributes.render_color_index = bake_idx

    for o in scene.objects:
        o.select_set(False)
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]

    scene.render.bake.target = "VERTEX_COLORS"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    print(f"BAKING {len(meshes)} objetos...")
    bpy.ops.object.bake(type="COMBINED")
    print("BAKE OK")

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
    # "ACTIVE" so faz sentido depois do bake real (existe um atributo "Bake"
    # de verdade); sem --bake nao ha vertex color nenhum, e por padrao o
    # exportador SINTETIZA um COLOR_0 falso pra "manter o material
    # inalterado" (export_all_vertex_colors=True) — isso sobrescreve os
    # materiais de verdade na hora de ver no navegador. "NONE" desliga
    # vertex color de vez pro preview rapido.
    export_vertex_color="ACTIVE" if DO_BAKE else "NONE",
)
print(f"EXPORTED {out_path}")
