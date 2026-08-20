"""
Monta o escritorio inteiro (12 baias + 2 salas de reuniao + war room +
cafeteria + lounge) a partir de content-src/office-demo/office.json, usando
o Kenney Furniture Kit (CC0) para geometria e bake real de Cycles ->
vertex color para iluminacao. Ver README.md nesta pasta.

  blender --background --python build_office.py -- --bake

Sem --bake so monta e exporta rapido (sem luz/bake), pra checar o layout.
"""
import bpy
import sys
import math
import os
import json
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, "kenney-furniture-kit", "Models", "GLTF format")
OUT_DIR = os.path.join(HERE, "out")
os.makedirs(OUT_DIR, exist_ok=True)

with open(os.path.join(HERE, "office.json"), "r", encoding="utf-8") as f:
    CONFIG = json.load(f)

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
DO_BAKE = "--bake" in argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def p(name):
    return os.path.join(KIT, name)

def import_glb(path):
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in scene.objects if o not in before and o.type == "MESH"]
    if not new_objs:
        raise RuntimeError(f"import nao trouxe mesh: {path}")
    if len(new_objs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in new_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = new_objs[0]
        bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active
    else:
        obj = new_objs[0]
    return obj

def bbox_size(obj):
    corners = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    xs = [c.x for c in corners]; ys = [c.y for c in corners]; zs = [c.z for c in corners]
    return (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))

def place(name_path, x, y, z=0.0, rot_z_deg=0.0, scale=1.0, collection=None):
    obj = import_glb(p(name_path))
    placer = bpy.data.objects.new(f"placer_{name_path}", None)
    scene.collection.objects.link(placer)
    obj.parent = placer
    placer.location = (x, y, z)
    placer.rotation_euler = (0, 0, math.radians(rot_z_deg))
    placer.scale = (scale, scale, scale)
    if collection:
        for o in (placer, obj):
            for c in list(o.users_collection):
                c.objects.unlink(o)
            collection.objects.link(o)
    return placer

_dims_cache = {}
def dims(name_path):
    if name_path not in _dims_cache:
        obj = import_glb(p(name_path))
        _dims_cache[name_path] = bbox_size(obj)[:2]
        bpy.data.objects.remove(obj, do_unlink=True)
    return _dims_cache[name_path]

def place_corner(name_path, corner_x, corner_y, z=0.0, rot_z_deg=0.0, scale=1.0, collection=None):
    rot = int(round(rot_z_deg)) % 360
    ox, oy = 0.0, 0.0
    if rot in (0, 90, 180, 270):
        w, d = dims(name_path)
        w *= scale; d *= scale
        if rot == 90:
            ox, oy = -d, 0.0
        elif rot == 180:
            ox, oy = -w, -d
        elif rot == 270:
            ox, oy = 0.0, -w
    return place(name_path, corner_x - ox, corner_y - oy, z, rot_z_deg, scale, collection)

col_shell = bpy.data.collections.new("Shell")
col_furniture = bpy.data.collections.new("Furniture")
scene.collection.children.link(col_shell)
scene.collection.children.link(col_furniture)

probe_wall = import_glb(p("wall.glb"))
TILE_W, _, WALL_H = bbox_size(probe_wall)
bpy.data.objects.remove(probe_wall, do_unlink=True)
TILE = TILE_W

def wall_material():
    mat = bpy.data.materials.new("WallColor")
    mat.diffuse_color = (*CONFIG["wallColor"][:3], 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*CONFIG["wallColor"][:3], 1.0)
    return mat

_wall_mat = wall_material()

def build_room_shell(room):
    ox, oy, w, d, door = room["x"], room["y"], room["w"], room["d"], room.get("door", "south")

    for gx in range(w):
        for gy in range(d):
            place("floorFull.glb", ox + gx * TILE, oy + gy * TILE, 0, 0, 1.0, col_shell)

    south_slot = w // 2
    north_slot = w // 2
    west_slot = d // 2
    east_slot = d // 2

    for gx in range(w):
        piece = "wallDoorway.glb" if (door == "south" and gx == south_slot) else "wall.glb"
        place(piece, ox + gx * TILE, oy, 0, 0.0, 1.0, col_shell)
        piece2 = "wallDoorway.glb" if (door == "north" and gx == north_slot) else "wall.glb"
        place(piece2, ox + (gx + 1) * TILE, oy + d * TILE, 0, 180.0, 1.0, col_shell)

    for gy in range(d):
        piece = "wallDoorway.glb" if (door == "west" and gy == west_slot) else "wall.glb"
        place(piece, ox, oy + gy * TILE, 0, 90.0, 1.0, col_shell)
        piece2 = "wallDoorway.glb" if (door == "east" and gy == east_slot) else "wall.glb"
        place(piece2, ox + w * TILE, oy + (gy + 1) * TILE, 0, -90.0, 1.0, col_shell)

    bpy.ops.mesh.primitive_plane_add(size=1, location=(ox + w * TILE / 2, oy + d * TILE / 2, WALL_H))
    ceiling = bpy.context.active_object
    ceiling.name = f"ceiling_{room['id']}"
    ceiling.scale = (w * TILE / 2, d * TILE / 2, 1)
    ceiling.data.materials.append(_wall_mat)
    for c in list(ceiling.users_collection):
        c.objects.unlink(ceiling)
    col_shell.objects.link(ceiling)

    light_data = bpy.data.lights.new(f"CeilingLight_{room['id']}", type="POINT")
    light_data.energy = 22.0
    light_data.color = (1.0, 0.95, 0.85)
    light_obj = bpy.data.objects.new(f"CeilingLight_{room['id']}", light_data)
    light_obj.location = (ox + w * TILE / 2, oy + d * TILE / 2, WALL_H - 0.15)
    scene.collection.objects.link(light_obj)

    return ceiling

# ---------------------------------------------------------------------------
# Populadores de mobilia por tipo de sala
# ---------------------------------------------------------------------------

def populate_desk_bay(room):
    ox, oy, w, d, door = room["x"], room["y"], room["w"], room["d"], room.get("door", "south")
    desk_w, desk_d = dims("desk.glb")

    # a mesa fica na parede oposta a porta, virada pra ela
    if door == "south":
        desk_min_y = d - desk_d - 0.05
        facing = 180.0
        chair_y = desk_min_y - 0.95
        chair_facing = 0.0
    else:  # north
        desk_min_y = 0.05
        facing = 0.0
        chair_y = desk_min_y + desk_d + 0.95
        chair_facing = 180.0

    desk_min_x = w / 2 - desk_w / 2
    place_corner("desk.glb", ox + desk_min_x, oy + desk_min_y, 0, facing, 1.0, col_furniture)

    chair_w, chair_d = dims("chairDesk.glb")
    place_corner("chairDesk.glb", ox + w / 2 - chair_w / 2, oy + chair_y, 0, chair_facing, 1.0, col_furniture)

    mid_y = desk_min_y + desk_d / 2
    place_corner("computerScreen.glb", ox + w / 2 - 0.17, oy + mid_y - 0.06, 0.384, facing, 1.0, col_furniture)
    place_corner("computerKeyboard.glb", ox + w / 2 - 0.24, oy + mid_y - 0.16, 0.384, facing, 1.0, col_furniture)
    place_corner("computerMouse.glb", ox + w / 2 + 0.12, oy + mid_y - 0.16, 0.384, facing, 1.0, col_furniture)
    place_corner("pottedPlant.glb", ox + 0.3, oy + 0.3, 0, 0.0, 1.8, col_furniture)

def populate_meeting_room(room):
    ox, oy, w, d = room["x"], room["y"], room["w"], room["d"]
    cx, cy = ox + w / 2, oy + d / 2
    place_corner("table.glb", cx - 0.4, cy - 0.4, 0, 0.0, 1.4, col_furniture)
    chair_positions = [
        (cx - 1.1, cy, 0.0), (cx + 1.1, cy, 180.0),
        (cx, cy - 1.1, 90.0), (cx, cy + 1.1, 270.0),
    ]
    for cxp, cyp, rot in chair_positions:
        place_corner("chair.glb", cxp, cyp, 0, rot, 1.0, col_furniture)
    place_corner("computerScreen.glb", ox + w / 2 - 0.2, oy + d - 0.2, WALL_H * 0.55, 180.0, 1.6, col_furniture)

def populate_war_room(room):
    ox, oy, w, d = room["x"], room["y"], room["w"], room["d"]
    cx, cy = ox + w / 2, oy + d / 2
    place_corner("tableCross.glb", cx - 0.6, cy - 0.5, 0, 0.0, 1.8, col_furniture)
    n_side = 3
    for i in range(n_side):
        t = (i + 0.5) / n_side
        place_corner("chair.glb", ox + 0.6, oy + t * d, 0, 90.0, 1.0, col_furniture)
        place_corner("chair.glb", ox + w - 0.6, oy + t * d, 0, 270.0, 1.0, col_furniture)
    place_corner("computerScreen.glb", ox + w / 2 - 0.2, oy + d - 0.2, WALL_H * 0.55, 180.0, 2.0, col_furniture)
    place_corner("pottedPlant.glb", ox + 0.2, oy + d - 0.6, 0, 0.0, 2.0, col_furniture)

def populate_cafeteria(room):
    ox, oy, w, d = room["x"], room["y"], room["w"], room["d"]
    for i in range(w):
        place_corner("kitchenCabinet.glb", ox + i, oy, 0, 0.0, 1.0, col_furniture)
    place_corner("kitchenFridge.glb", ox, oy + d - 0.7, 0, 180.0, 1.0, col_furniture)
    place_corner("kitchenCoffeeMachine.glb", ox + 0.3, oy + 0.2, 0.9, 0.0, 1.0, col_furniture)
    place_corner("tableRound.glb", ox + w - 1.6, oy + d - 1.6, 0, 0.0, 1.0, col_furniture)
    place_corner("stoolBar.glb", ox + w - 2.1, oy + d - 1.3, 0, 0.0, 1.0, col_furniture)
    place_corner("stoolBar.glb", ox + w - 0.9, oy + d - 1.3, 0, 180.0, 1.0, col_furniture)
    place_corner("pottedPlant.glb", ox + w - 0.3, oy + 0.2, 0, 0.0, 1.8, col_furniture)

def populate_lounge(room):
    ox, oy, w, d = room["x"], room["y"], room["w"], room["d"]
    place_corner("loungeSofa.glb", ox + 1.1, oy + 0.9, 0, 180.0, 1.1, col_furniture)
    place_corner("loungeSofa.glb", ox + w - 0.55, oy + 0.9, 0, 270.0, 1.1, col_furniture)
    place_corner("tableCoffee.glb", ox + 1.2, oy + 1.9, 0, 0.0, 1.0, col_furniture)
    place_corner("rugRounded.glb", ox + 0.6, oy + 1.4, 0.005, 0.0, 1.6, col_furniture)
    place_corner("pottedPlant.glb", ox + 0.35, oy + d - 0.6, 0, 0.0, 2.0, col_furniture)
    place_corner("pottedPlant.glb", ox + w - 0.35, oy + d - 0.4, 0, 0.0, 2.0, col_furniture)

POPULATORS = {
    "desk-bay": populate_desk_bay,
    "meeting-room": populate_meeting_room,
    "war-room": populate_war_room,
    "cafeteria": populate_cafeteria,
    "lounge": populate_lounge,
}

for room in CONFIG["layout"]:
    n_before = len(col_furniture.objects)
    build_room_shell(room)
    POPULATORS[room["type"]](room)
    new_furniture = list(col_furniture.objects)[n_before:]
    for placer in new_furniture:
        if placer.type != "EMPTY":
            continue
        mesh_child = next((c for c in placer.children if c.type == "MESH"), None)
        if not mesh_child:
            continue
        bpy.context.view_layer.update()
        corners = [mesh_child.matrix_world @ mathutils.Vector(c) for c in mesh_child.bound_box]
        xs = [c.x for c in corners]; ys = [c.y for c in corners]
        margin = 0.03
        if min(xs) < room["x"] - margin or max(xs) > room["x"] + room["w"] + margin or \
           min(ys) < room["y"] - margin or max(ys) > room["y"] + room["d"] + margin:
            print(f"WARN_OOB room={room['id']} obj={mesh_child.name} x=[{min(xs):.2f},{max(xs):.2f}] y=[{min(ys):.2f},{max(ys):.2f}] room_bounds=[{room['x']},{room['x']+room['w']}]x[{room['y']},{room['y']+room['d']}]")

# --- chao continuo por baixo do escritorio inteiro -------------------------
# Sem isso cada sala fica um bloco isolado flutuando no vazio — nada conecta
# uma porta a outra. O chao cobre a caixa delimitadora de todas as salas
# (com margem) e fica um pouco abaixo do piso das salas (evita z-fighting).
_xs = [r["x"] for r in CONFIG["layout"]] + [r["x"] + r["w"] for r in CONFIG["layout"]]
_ys = [r["y"] for r in CONFIG["layout"]] + [r["y"] + r["d"] for r in CONFIG["layout"]]
_margin = 3.0
gx0, gx1 = min(_xs) - _margin, max(_xs) + _margin
gy0, gy1 = min(_ys) - _margin, max(_ys) + _margin
bpy.ops.mesh.primitive_plane_add(size=1, location=((gx0 + gx1) / 2, (gy0 + gy1) / 2, -0.02))
ground = bpy.context.active_object
ground.name = "ground"
ground.scale = ((gx1 - gx0) / 2, (gy1 - gy0) / 2, 1)
ground_mat = bpy.data.materials.new("GroundColor")
ground_mat.use_nodes = True
ground_bsdf = ground_mat.node_tree.nodes.get("Principled BSDF")
if ground_bsdf:
    ground_bsdf.inputs["Base Color"].default_value = (*CONFIG["groundColor"][:3], 1.0)
ground.data.materials.append(ground_mat)

# --- escala global (kit em ~meia escala) ----------------------------------
root = bpy.data.objects.new("Root", None)
scene.collection.objects.link(root)
for obj in list(scene.objects):
    if obj.name != "Root" and obj.parent is None:
        obj.parent = root
root.scale = (2.0, 2.0, 2.0)

# --- paleta: recolore os materiais compartilhados do kit -------------------
# O importador cria uma copia por peca ("wood", "wood.001", "wood.002"...),
# entao casa pelo nome base (antes do primeiro ".").
def apply_palette():
    palette = CONFIG["palette"]
    for mat in bpy.data.materials:
        base = mat.name.split(".")[0]
        if base in palette and mat.use_nodes:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                color = palette[base]
                rgba = (color[0], color[1], color[2], color[3] if len(color) > 3 else 1.0)
                bsdf.inputs["Base Color"].default_value = rgba

apply_palette()

# Salva um .blend com a geometria e os materiais de verdade (nao o resultado
# achatado do bake) — e o arquivo pra abrir no Blender normal (GUI, nao
# --background) e editar visualmente: selecionar mobilia e arrastar, olhar
# de qualquer angulo, adicionar pecas novas do kit à mão. Editar aqui NAO
# alimenta de volta o office.json — é edição manual avulsa. Pra mudanças
# estruturais (posição de sala, paleta) o fluxo continua sendo editar
# office.json e rodar este script de novo, o que sobrescreve este arquivo.
blend_path = os.path.join(OUT_DIR, "office.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print(f"SAVED_BLEND {blend_path}")

xs = [r["x"] for r in CONFIG["layout"]] + [r["x"] + r["w"] for r in CONFIG["layout"]]
ys = [r["y"] for r in CONFIG["layout"]] + [r["y"] + r["d"] for r in CONFIG["layout"]]
world_w = (max(xs) - min(xs)) * 2
world_d = (max(ys) - min(ys)) * 2
world_h = WALL_H * 2
print(f"OFFICE_SIZE_WORLD width={world_w:.2f} depth={world_d:.2f} height={world_h:.2f} rooms={len(CONFIG['layout'])}")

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
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.05, 0.05, 0.06, 1)
    bg.inputs[1].default_value = 0.6

    # Sol pra iluminar o chao/patio entre as salas — as salas nao tem
    # janela, entao isso quase nao vaza pra dentro (o teto de cada uma
    # cobre), mas sem ele a area externa fica praticamente preta (so
    # sobra o ambient do world, fraco demais pra uma area grande ao ar
    # livre).
    sun_data = bpy.data.lights.new("CampusSun", type="SUN")
    sun_data.energy = 1.6
    sun_data.angle = math.radians(6)
    sun_data.color = (1.0, 0.96, 0.88)
    sun_obj = bpy.data.objects.new("CampusSun", sun_data)
    sun_obj.rotation_euler = (math.radians(35), math.radians(20), 0)
    scene.collection.objects.link(sun_obj)

    for obj in list(scene.objects):
        if obj.name.startswith("computerScreen") and obj.type == "MESH":
            mat = bpy.data.materials.new("ScreenGlow")
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Emission Color"].default_value = (0.25, 0.55, 1.0, 1)
                bsdf.inputs["Emission Strength"].default_value = 1.0
            obj.data.materials.clear()
            obj.data.materials.append(mat)

    mesh_objs = [o for o in scene.objects if o.type == "MESH"]
    for obj in mesh_objs:
        if "Bake" not in obj.data.color_attributes:
            obj.data.color_attributes.new(name="Bake", type="BYTE_COLOR", domain="CORNER")
        bake_idx = obj.data.color_attributes.find("Bake")
        obj.data.color_attributes.active_color_index = bake_idx
        obj.data.color_attributes.render_color_index = bake_idx

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]

    scene.render.bake.target = "VERTEX_COLORS"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    print(f"BAKING {len(mesh_objs)} objetos...")
    bpy.ops.object.bake(type="COMBINED")
    print("BAKE OK")

    # exportador escolhe COLOR_0 pelo que o material referencia, nao pelo
    # atributo "ativo pra render" — sem isso ele sintetiza um branco padrao.
    for obj in mesh_objs:
        vc_mat = bpy.data.materials.new(f"VC_{obj.name}")
        vc_mat.use_nodes = True
        nt = vc_mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        vc_node = nt.nodes.new("ShaderNodeVertexColor")
        vc_node.layer_name = "Bake"
        nt.links.new(vc_node.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 1.0
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
        obj.data.materials.clear()
        obj.data.materials.append(vc_mat)

out_name = "office-baked.glb" if DO_BAKE else "office-preview.glb"
out_path = os.path.join(OUT_DIR, out_name)
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
)
print(f"EXPORTED {out_path}")
