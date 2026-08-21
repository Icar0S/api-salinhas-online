"""
Monta uma sala (apartamento-que-virou-escritorio) a partir do Kenney Furniture
Kit (CC0) e exporta um GLB. Ver README.md nesta pasta para baixar o kit antes
de rodar. Roda dentro do Blender:
  blender --background --python assemble_room.py -- --bake
Sem --bake so monta e exporta rapido, pra checar o layout antes do bake caro.
Com --render tira uma foto Cycles (dollhouse) em vez de assar vertex color.
"""
import bpy
import sys
import math
import os
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, "kenney-furniture-kit", "Models", "GLTF format")
OUT_DIR = os.path.join(HERE, "out")
os.makedirs(OUT_DIR, exist_ok=True)

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
DO_BAKE = "--bake" in argv

# --- limpa a cena default -----------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def p(name):
    return os.path.join(KIT, name)

def import_glb(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH"]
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
    corners = [obj.matrix_world @ __import__("mathutils").Vector(c) for c in obj.bound_box]
    xs = [c.x for c in corners]; ys = [c.y for c in corners]; zs = [c.z for c in corners]
    return (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))

def place(name_path, x, y, z=0.0, rot_z_deg=0.0, scale=1.0, collection=None):
    # O objeto importado mantem o rotation_euler que o importador do glTF
    # aplicou (conversao Y-up -> Z-up) intocado — sobrescrever isso
    # diretamente bagunca a orientacao. Em vez disso, criamos um Empty
    # "placer" e aplicamos posicao/rotacao/escala nele, com o objeto
    # importado como filho.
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

def measure_wd(name_path):
    obj = import_glb(p(name_path))
    corners = [obj.matrix_world @ __import__("mathutils").Vector(c) for c in obj.bound_box]
    xs = [c.x for c in corners]; ys = [c.y for c in corners]
    w = max(xs) - min(xs); d = max(ys) - min(ys)
    bpy.data.objects.remove(obj, do_unlink=True)
    return w, d

_dims_cache = {}
def dims(name_path):
    if name_path not in _dims_cache:
        _dims_cache[name_path] = measure_wd(name_path)
    return _dims_cache[name_path]

def place_corner(name_path, corner_x, corner_y, z=0.0, rot_z_deg=0.0, scale=1.0, collection=None):
    # Todas as pecas do kit sao ancoradas num canto local (0,0), nao no
    # centro. Girar em torno de Z em multiplos de 90 desloca esse canto pra
    # um quadrante diferente (ver calibrate.py/calibrate2.py) — sem
    # compensar isso, mobilia rotacionada aparece fora do lugar. corner_x/y
    # aqui e onde o canto de referencia do objeto (antes de girar) deve
    # cair no mundo; a funcao resolve o deslocamento internamente.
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

# --- colecoes -------------------------------------------------------------
col_shell = bpy.data.collections.new("Shell")
col_furniture = bpy.data.collections.new("Furniture")
scene.collection.children.link(col_shell)
scene.collection.children.link(col_furniture)

# --- mede um tile de parede/piso pra calibrar a grade ----------------------
probe_wall = import_glb(p("wall.glb"))
wall_w, wall_thick, wall_h = bbox_size(probe_wall)
probe_floor = import_glb(p("floorFull.glb"))
floor_w, floor_d, floor_thick = bbox_size(probe_floor)
bpy.data.objects.remove(probe_wall, do_unlink=True)
bpy.data.objects.remove(probe_floor, do_unlink=True)
print(f"CALIBRACAO wall_w={wall_w:.3f} wall_h={wall_h:.3f} floor_w={floor_w:.3f} floor_d={floor_d:.3f}")

WIDTH = 4   # tiles em X
DEPTH = 3   # tiles em Y
TILE = floor_w  # ~1.0

# --- piso -------------------------------------------------------------
for gx in range(WIDTH):
    for gy in range(DEPTH):
        place("floorFull.glb", gx * TILE, gy * TILE, 0, 0, 1.0, col_shell)

# --- paredes (sul y=0 olhando +Y, norte y=DEPTH olhando -Y,
#              oeste x=0 olhando +X, leste x=WIDTH olhando -X) -----------
# janela no meio da parede sul, porta no meio da parede oeste
south_window_slot = WIDTH // 2
west_door_slot = DEPTH // 2

## Pivot de wall.glb calibrado (ver calibrate.py): a rotacao de 90 graus nao
## so gira a peca, tambem muda o sinal do intervalo local (0..1 vira -1..0
## em alguns eixos). Sem compensar isso, paredes ficam deslocadas um tile
## inteiro. Offsets medidos por rotacao (rot -> quanto somar na coordenada
## que "anda" ao longo da parede):
##   rot=0   (sul):   x soma 0
##   rot=180 (norte): x soma +1 tile (intervalo local vira negativo em X)
##   rot=90  (oeste): y soma 0
##   rot=-90 (leste): y soma +1 tile (intervalo local vira negativo em Y)
for gx in range(WIDTH):
    piece = "wallWindow.glb" if gx == south_window_slot else "wall.glb"
    place(piece, gx * TILE, 0, 0, 0.0, 1.0, col_shell)
    place("wall.glb", (gx + 1) * TILE, DEPTH * TILE, 0, 180.0, 1.0, col_shell)

for gy in range(DEPTH):
    piece = "wallDoorway.glb" if gy == west_door_slot else "wall.glb"
    place(piece, 0, gy * TILE, 0, 90.0, 1.0, col_shell)
    place("wall.glb", WIDTH * TILE, (gy + 1) * TILE, 0, -90.0, 1.0, col_shell)

# --- teto (plano simples, o kit nao tem peca de teto) --------------------
bpy.ops.mesh.primitive_plane_add(size=1, location=(WIDTH * TILE / 2, DEPTH * TILE / 2, wall_h))
ceiling = bpy.context.active_object
ceiling.name = "ceiling"
ceiling.scale = (WIDTH * TILE / 2, DEPTH * TILE / 2, 1)
mat = bpy.data.materials.new("CeilingMat")
mat.diffuse_color = (0.92, 0.91, 0.88, 1.0)
ceiling.data.materials.append(mat)
for c in list(ceiling.users_collection):
    c.objects.unlink(ceiling)
col_shell.objects.link(ceiling)

# --- mobilia: canto "escritorio" (mesa contra parede leste) --------------
place_corner("desk.glb", 3.9, 1.7, 0, 90.0, 1.0, col_furniture)
place_corner("chairDesk.glb", 3.0, 2.2, 0, -90.0, 1.0, col_furniture)
place_corner("computerScreen.glb", 3.85, 1.9, 0.384, 90.0, 1.0, col_furniture)
place_corner("computerKeyboard.glb", 3.6, 1.85, 0.384, 90.0, 1.0, col_furniture)
place_corner("computerMouse.glb", 3.6, 2.05, 0.384, 90.0, 1.0, col_furniture)
place_corner("bookcaseOpen.glb", 1.2, 2.9, 0, 180.0, 1.0, col_furniture)
place_corner("laptop.glb", 3.65, 2.1, 0.384, 45.0, 0.8, col_furniture)

# --- mobilia: canto "sala" (sofa perto da janela, longe da porta) --------
place_corner("loungeSofa.glb", 1.18, 0.7, 0, 180.0, 1.0, col_furniture)
place_corner("pillow.glb", 0.5, 0.55, 0.35, 20.0, 1.0, col_furniture)
place_corner("pillowBlue.glb", 0.85, 0.55, 0.35, -15.0, 1.0, col_furniture)
place_corner("tableCoffee.glb", 0.3, 1.0, 0, 0.0, 1.0, col_furniture)
place_corner("rugRectangle.glb", 0.1, 0.6, 0.005, 0.0, 1.0, col_furniture)
place_corner("sideTable.glb", 0.0, 0.1, 0, 0.0, 1.0, col_furniture)
place_corner("lampRoundFloor.glb", 0.05, 0.75, 0, 0.0, 1.0, col_furniture)
place_corner("pottedPlant.glb", 3.9, 2.95, 0, 0.0, 2.2, col_furniture)
place_corner("pottedPlant.glb", 0.05, 2.95, 0, 0.0, 2.2, col_furniture)

# --- escala global (kit em ~meia escala) ----------------------------------
root = bpy.data.objects.new("Root", None)
scene.collection.objects.link(root)
for obj in list(scene.objects):
    if obj.name != "Root" and obj.parent is None:
        obj.parent = root
root.scale = (2.0, 2.0, 2.0)

world_w, world_d, world_h = WIDTH * TILE * 2, DEPTH * TILE * 2, wall_h * 2
print(f"ROOM_SIZE_NATIVE width={WIDTH*TILE:.2f} depth={DEPTH*TILE:.2f} height={wall_h:.2f}")
print(f"ROOM_SIZE_WORLD width={world_w:.2f} depth={world_d:.2f} height={world_h:.2f}")

DO_RENDER = "--render" in argv

def setup_lighting(target):
    world = bpy.data.worlds.new("RenderWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.045, 0.045, 0.07, 1)
    bg.inputs[1].default_value = 0.35

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 2.6
    sun_data.angle = math.radians(8)
    sun_data.color = (1.0, 0.9, 0.72)
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.location = (world_w * 0.7, -world_d * 0.6, world_h * 1.8)
    scene.collection.objects.link(sun_obj)
    con = sun_obj.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"

    for obj in list(scene.objects):
        if obj.name.startswith("computerScreen") and obj.type == "MESH":
            mat = bpy.data.materials.new("ScreenGlow")
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Emission Color"].default_value = (0.25, 0.55, 1.0, 1)
                bsdf.inputs["Emission Strength"].default_value = 1.1
            obj.data.materials.clear()
            obj.data.materials.append(mat)

    lamp_placer = next((o for o in scene.objects if o.name.startswith("placer_lampRoundFloor")), None)
    if lamp_placer:
        lp = lamp_placer.matrix_world.translation
        point_data = bpy.data.lights.new("LampGlow", type="POINT")
        point_data.energy = 15.0
        point_data.color = (1.0, 0.68, 0.38)
        point_obj = bpy.data.objects.new("LampGlow", point_data)
        point_obj.location = (lp.x, lp.y, lp.z + 1.3)
        scene.collection.objects.link(point_obj)

def setup_cycles():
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

if DO_BAKE:
    # Bake real: GI/sombra suave do Cycles assada direto em vertex color.
    # Sem UV/atlas neste kit (materiais chapados, sem textura, ver
    # inspecao em kenney-furniture) — vertex color e o alvo certo aqui,
    # cada vertice guarda a cor final iluminada, sem precisar desenrolar
    # UV pra nenhuma das 140 pecas do kit.
    bake_center = mathutils.Vector((world_w * 0.5, world_d * 0.5, world_h * 0.5))
    bake_target = bpy.data.objects.new("BakeTarget", None)
    scene.collection.objects.link(bake_target)
    bake_target.location = bake_center
    setup_lighting(bake_target)
    setup_cycles()

    mesh_objs = [o for o in scene.objects if o.type == "MESH" and o.name != "ceiling"]
    # o teto tambem deve ser assado (fica visivel de cima na camera
    # isometrica) — so nao usamos ele como alvo de camera/luz.
    mesh_objs.append(ceiling)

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
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    print(f"BAKING {len(mesh_objs)} objetos...")
    bpy.ops.object.bake(type="COMBINED")
    print("BAKE OK")

    # O exportador de gltf decide COLOR_0 pelo que o MATERIAL referencia,
    # nao so pelo atributo "ativo pra render" — sem um node de vertex color
    # ligado na Base Color, ele sintetiza um branco padrao pro COLOR_0 e
    # manda o atributo de verdade como um COLOR_1 informativo. Troca o
    # material de cada objeto assado por um que le "Bake" de verdade.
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

    floor_obj = next(o for o in mesh_objs if o.name.startswith("floorFull"))
    ca = floor_obj.data.color_attributes.get("Bake")
    print(f"DEBUG color_attributes: {[c.name for c in floor_obj.data.color_attributes]}")
    print(f"DEBUG active_color_index: {floor_obj.data.attributes.active_color.name if floor_obj.data.attributes.active_color else None}")
    if ca:
        vals = [tuple(round(v, 3) for v in ca.data[i].color) for i in range(min(5, len(ca.data)))]
        print(f"DEBUG Bake attr sample (domain={ca.domain}): {vals}")

if DO_RENDER:
    ceiling.hide_render = True

    # Sala e uma caixa totalmente fechada (4 paredes) — pra ver o interior
    # de fora precisa remover as duas paredes mais proximas da camera
    # (sul e oeste), do jeito que corte dollhouse costuma fazer, em vez de
    # tentar um angulo de camera que "espie por cima" (funciona mal com
    # paredes de altura real).
    for obj in list(scene.objects):
        if obj.name.startswith("placer_wall"):
            pos = obj.matrix_world.translation
            if pos.y < 0.5 or pos.x < 0.5:
                obj.hide_render = True
                for child in obj.children:
                    child.hide_render = True

    center = mathutils.Vector((world_w * 0.44, world_d * 0.42, world_h * 0.38))
    target = bpy.data.objects.new("CamTarget", None)
    scene.collection.objects.link(target)
    target.location = center

    world = bpy.data.worlds.new("RenderWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.015, 0.015, 0.035, 1)
    bg.inputs[1].default_value = 0.25

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 2.6
    sun_data.angle = math.radians(8)
    sun_data.color = (1.0, 0.9, 0.72)
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.location = (world_w * 0.7, -world_d * 0.6, world_h * 1.8)
    scene.collection.objects.link(sun_obj)
    con = sun_obj.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"

    for obj in list(scene.objects):
        if obj.name.startswith("computerScreen") and obj.type == "MESH":
            mat = bpy.data.materials.new("ScreenGlow")
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Emission Color"].default_value = (0.25, 0.55, 1.0, 1)
                bsdf.inputs["Emission Strength"].default_value = 1.1
            obj.data.materials.clear()
            obj.data.materials.append(mat)

    lamp_placer = next((o for o in scene.objects if o.name.startswith("placer_lampRoundFloor")), None)
    if lamp_placer:
        lp = lamp_placer.matrix_world.translation
        point_data = bpy.data.lights.new("LampGlow", type="POINT")
        point_data.energy = 3.0
        point_data.color = (1.0, 0.68, 0.38)
        point_obj = bpy.data.objects.new("LampGlow", point_data)
        point_obj.location = (lp.x, lp.y, lp.z + 1.3)
        scene.collection.objects.link(point_obj)

    cam_data = bpy.data.cameras.new("RenderCam")
    cam_obj = bpy.data.objects.new("RenderCam", cam_data)
    cam_obj.location = (center.x - world_w * 0.75, center.y - world_d * 0.85, world_h * 1.75)
    cam_data.lens = 32
    scene.collection.objects.link(cam_obj)
    con2 = cam_obj.constraints.new("TRACK_TO")
    con2.target = target
    con2.track_axis = "TRACK_NEGATIVE_Z"
    con2.up_axis = "UP_Y"
    scene.camera = cam_obj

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
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 900
    scene.render.filepath = os.path.join(OUT_DIR, "quality_check.png")
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {scene.render.filepath}")

# --- export ----------------------------------------------------------------
out_name = "room-baked.glb" if DO_BAKE else "room-preview.glb"
out_path = os.path.join(OUT_DIR, out_name)

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
    export_vertex_color="ACTIVE",
)
print(f"EXPORTED {out_path}")
