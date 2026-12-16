"""Build low-poly Money Quest scenes, GLB models, and lightweight PNG backdrops.

Run with:
  blender --background --factory-startup --python assets/blender/build_assets.py
"""
from pathlib import Path
import struct
import math
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "assets" / "models"
RENDER_DIR = ROOT / "assets" / "renders"
MODEL_DIR.mkdir(parents=True, exist_ok=True)
RENDER_DIR.mkdir(parents=True, exist_ok=True)

COLORS = {
    "grass": (0.38, 0.70, 0.40, 1), "grass_light": (0.58, 0.82, 0.46, 1),
    "water": (0.29, 0.69, 0.79, 1), "road": (0.92, 0.77, 0.52, 1),
    "bark": (0.42, 0.25, 0.15, 1), "leaf": (0.20, 0.53, 0.32, 1),
    "leaf_light": (0.42, 0.69, 0.35, 1), "leaf_dark": (0.13, 0.38, 0.27, 1),
    "gold": (1.0, 0.68, 0.12, 1), "gold_light": (1.0, 0.83, 0.34, 1),
    "cream": (1.0, 0.91, 0.69, 1), "red": (0.91, 0.34, 0.25, 1),
    "coral": (0.99, 0.54, 0.39, 1), "blue": (0.30, 0.60, 0.84, 1),
    "blue_light": (0.55, 0.78, 0.91, 1), "mint": (0.42, 0.72, 0.61, 1),
    "purple": (0.59, 0.47, 0.78, 1), "pink": (0.97, 0.59, 0.67, 1),
    "white": (1.0, 0.97, 0.86, 1), "ink": (0.16, 0.23, 0.22, 1),
    "orange": (0.96, 0.51, 0.20, 1), "silver": (0.72, 0.78, 0.76, 1),
    "background": (0.93, 0.94, 0.88, 1), "soil": (0.48, 0.31, 0.19, 1),
}
MATERIALS = {}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def strip_png_metadata(path):
    """Keep PNG image data while dropping timestamps and editor/EXIF metadata."""
    data = path.read_bytes()
    if not data.startswith(PNG_SIGNATURE):
        raise ValueError(f"Not a PNG file: {path}")
    output = bytearray(PNG_SIGNATURE)
    offset = len(PNG_SIGNATURE)
    private_chunks = {b"eXIf", b"tEXt", b"zTXt", b"iTXt"}
    while offset + 12 <= len(data):
        length = struct.unpack(">I", data[offset:offset + 4])[0]
        end = offset + 12 + length
        if end > len(data):
            raise ValueError(f"Truncated PNG chunk: {path}")
        kind = data[offset + 4:offset + 8]
        if kind not in private_chunks:
            output.extend(data[offset:end])
        offset = end
        if kind == b"IEND":
            break
    if offset != len(data):
        raise ValueError(f"Unexpected data after PNG end: {path}")
    path.write_bytes(output)


def material(key):
    if key in MATERIALS:
        return MATERIALS[key]
    mat = bpy.data.materials.new("MQ_" + key)
    mat.diffuse_color = COLORS[key]
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = COLORS[key]
    shader.inputs["Roughness"].default_value = 0.74
    MATERIALS[key] = mat
    return mat


def assign(obj, color):
    obj.data.materials.append(material(color))
    return obj


def cube(name, loc, dims, color, bevel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, color)
    if bevel > 0:
        mod = obj.modifiers.new("Soft low-poly edges", "BEVEL")
        mod.width = bevel
        mod.segments = 1
        obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        normal = obj.modifiers.get("Weighted corner normals")
        if normal:
            bpy.ops.object.modifier_apply(modifier=normal.name)
    return obj


def ico(name, loc, scale, color, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    assign(obj, color)
    return obj


def cylinder(name, loc, radius, depth, color, vertices=12, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    assign(obj, color)
    return obj


def cone(name, loc, radius1, radius2, depth, color, vertices=8, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius1, radius2=radius2, depth=depth, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    assign(obj, color)
    return obj


def beam(name, a, b, radius, color, vertices=8):
    start, end = Vector(a), Vector(b)
    delta = end - start
    obj = cylinder(name, (start + end) / 2, radius, delta.length, color, vertices)
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return obj


def curve_tube(name, points, bevel, color):
    curve = bpy.data.curves.new(name + "Curve", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = bevel
    curve.bevel_resolution = 1
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, coord in zip(spline.points, points):
        point.co = (*coord, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    assign(obj, color)
    return obj


def text_mesh(name, body, loc, size, color, rotation=(math.pi / 2, 0, 0)):
    bpy.ops.object.text_add(location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.body = body
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.012
    bpy.ops.object.convert(target="MESH")
    return assign(bpy.context.object, color)


def tree(name, x, y, z=0.55, size=1.0, color="leaf"):
    cylinder(name + "_trunk", (x, y, z + size * 0.43), size * 0.13, size * 0.95, "bark", 7)
    ico(name + "_crown_low", (x, y, z + size * 0.95), (size * 0.53, size * 0.49, size * 0.43), color, 1)
    ico(name + "_crown_high", (x - size * 0.08, y + size * 0.04, z + size * 1.25), (size * 0.38, size * 0.38, size * 0.35), "leaf_light", 1)


def pine(name, x, y, z=0.55, size=1.0):
    cylinder(name + "_trunk", (x, y, z + size * 0.32), size * 0.12, size * 0.66, "bark", 7)
    cone(name + "_tier1", (x, y, z + size * 0.7), size * 0.46, 0, size * 0.8, "leaf_dark", 7)
    cone(name + "_tier2", (x, y, z + size * 1.12), size * 0.36, 0, size * 0.72, "leaf", 7)


def coin(name, x, y, z, radius=0.24, upright=True):
    rotation = (math.pi / 2, 0, 0) if upright else (0, 0, 0)
    cylinder(name, (x, y, z), radius, radius * 0.22, "gold", 12, rotation)
    cylinder(name + "_stamp", (x, y - (radius * 0.13 if upright else 0), z), radius * 0.52, radius * 0.24, "gold_light", 10, rotation)


def chest(name, x, y, z, opened=False, scale=1.0):
    w, d, h = 0.95 * scale, 0.64 * scale, 0.55 * scale
    cube(name + "_base", (x, y, z + h / 2), (w, d, h), "bark", 0.07 * scale)
    cube(name + "_front_panel", (x, y - d * 0.515, z + h * 0.53), (w * 0.86, 0.035 * scale, h * 0.42), "orange", 0.035 * scale)
    cube(name + "_gold_band", (x, y - d * 0.54, z + h * 0.51), (w * 0.11, 0.045 * scale, h * 0.54), "gold", 0.018 * scale)
    lid = cube(name + "_lid", (x, y, z + h + 0.08 * scale), (w * 1.04, d * 1.05, 0.21 * scale), "orange", 0.07 * scale)
    if opened:
        lid.rotation_euler.x = math.radians(-30)
        lid.location.y += 0.22 * scale
        lid.location.z += 0.19 * scale
        coin(name + "_treasure_coin1", x - 0.18 * scale, y - 0.03 * scale, z + h + 0.42 * scale, 0.17 * scale, False)
        coin(name + "_treasure_coin2", x + 0.16 * scale, y - 0.02 * scale, z + h + 0.37 * scale, 0.14 * scale, False)
        ico(name + "_sparkle1", (x - 0.52 * scale, y, z + h + 0.62 * scale), (0.09, 0.09, 0.09), "gold_light", 1)
        ico(name + "_sparkle2", (x + 0.51 * scale, y, z + h + 0.7 * scale), (0.075, 0.075, 0.075), "white", 1)
    else:
        cube(name + "_lock", (x, y - d * 0.58, z + h * 0.58), (0.18 * scale, 0.08 * scale, 0.21 * scale), "gold", 0.025 * scale)
        cylinder(name + "_keyhole", (x, y - d * 0.64, z + h * 0.56), 0.035 * scale, 0.018 * scale, "bark", 8, (math.pi / 2, 0, 0))


def npc(name, x, y, z=0.58, scale=1.0):
    ico(name + "_body", (x, y, z + 0.52 * scale), (0.3 * scale, 0.25 * scale, 0.43 * scale), "mint", 1)
    ico(name + "_head", (x, y - 0.01 * scale, z + 1.12 * scale), (0.34 * scale, 0.3 * scale, 0.34 * scale), "cream", 1)
    cone(name + "_hat", (x, y, z + 1.48 * scale), 0.34 * scale, 0.04 * scale, 0.32 * scale, "coral", 7)
    for side in (-1, 1):
        ico(name + f"_eye_{side}", (x + side * 0.12 * scale, y - 0.27 * scale, z + 1.16 * scale), (0.035 * scale,) * 3, "ink", 1)
        beam(name + f"_arm_{side}", (x + side * 0.2 * scale, y, z + 0.72 * scale), (x + side * 0.48 * scale, y - 0.02, z + 0.86 * scale), 0.075 * scale, "cream")
    beam(name + "_leg_l", (x - 0.11 * scale, y, z + 0.25 * scale), (x - 0.13 * scale, y, z + 0.03 * scale), 0.07 * scale, "blue")
    beam(name + "_leg_r", (x + 0.11 * scale, y, z + 0.25 * scale), (x + 0.14 * scale, y, z + 0.03 * scale), 0.07 * scale, "blue")
    ico(name + "_smile", (x, y - 0.302 * scale, z + 1.02 * scale), (0.08 * scale, 0.02 * scale, 0.025 * scale), "coral", 1)


def shop_building(x=-2.2, y=0.25, z=0.55, scale=1.0):
    cube("Shop_Building", (x, y, z + 0.9 * scale), (2.5 * scale, 1.6 * scale, 1.8 * scale), "cream", 0.1)
    cube("Shop_Facade", (x, y - 0.83 * scale, z + 0.78 * scale), (2.35 * scale, 0.08 * scale, 1.4 * scale), "mint", 0.04)
    cube("Shop_Awning", (x, y - 0.96 * scale, z + 1.48 * scale), (2.65 * scale, 0.4 * scale, 0.23 * scale), "coral", 0.04)
    for side in (-1, 1):
        cube("Shop_AwningStripe", (x + side * 0.72 * scale, y - 1.0 * scale, z + 1.48 * scale), (0.33 * scale, 0.42 * scale, 0.25 * scale), "white", 0.025)
    cube("Shop_Door", (x + 0.7 * scale, y - 0.9 * scale, z + 0.56 * scale), (0.5 * scale, 0.12 * scale, 0.95 * scale), "bark", 0.035)
    cube("Shop_Window", (x - 0.55 * scale, y - 0.9 * scale, z + 0.75 * scale), (0.78 * scale, 0.1 * scale, 0.66 * scale), "blue_light", 0.04)
    cube("Shop_Sign", (x, y - 1.03 * scale, z + 1.91 * scale), (1.35 * scale, 0.11 * scale, 0.38 * scale), "gold", 0.04)
    text_mesh("Shop_SignText", "SHOP", (x, y - 1.095 * scale, z + 1.91 * scale), 0.22 * scale, "ink")
    # A simple low-poly pitched roof made from two colored panels.
    roof_a = cube("Shop_Roof_L", (x - 0.62 * scale, y, z + 1.98 * scale), (1.45 * scale, 1.86 * scale, 0.16 * scale), "coral", 0.04)
    roof_a.rotation_euler.y = math.radians(-24)
    roof_b = cube("Shop_Roof_R", (x + 0.62 * scale, y, z + 1.98 * scale), (1.45 * scale, 1.86 * scale, 0.16 * scale), "coral", 0.04)
    roof_b.rotation_euler.y = math.radians(24)


def shelf_and_products(x, y, z, suffix="A", scale=1.0):
    w, h = 1.6 * scale, 1.8 * scale
    for sx in (-w / 2, w / 2):
        cube(f"Shelf_{suffix}_post", (x + sx, y, z + h / 2), (0.09 * scale, 0.12 * scale, h), "bark", 0.025)
    for level in range(3):
        zz = z + 0.32 * scale + level * 0.56 * scale
        cube(f"Shelf_{suffix}_shelf_{level}", (x, y - 0.02 * scale, zz), (w + 0.08, 0.48 * scale, 0.1 * scale), "cream", 0.025)
    # Bread loaves.
    for ix in (-0.43, 0.08, 0.45):
        ico(f"Bread_{suffix}", (x + ix * scale, y - 0.13 * scale, z + 0.56 * scale), (0.22 * scale, 0.15 * scale, 0.14 * scale), "orange", 1)
    # Milk cartons and water bottles.
    for ix, color in ((-0.4, "white"), (0.16, "blue_light")):
        cube(f"MilkCarton_{suffix}", (x + ix * scale, y - 0.13 * scale, z + 1.13 * scale), (0.28 * scale, 0.28 * scale, 0.4 * scale), color, 0.02)
        cone(f"MilkCartonTop_{suffix}", (x + ix * scale, y - 0.13 * scale, z + 1.36 * scale), 0.2 * scale, 0, 0.16 * scale, color, 4)
    for ix in (-0.32, 0.35):
        cylinder(f"WaterBottle_{suffix}", (x + ix * scale, y - 0.13 * scale, z + 1.71 * scale), 0.12 * scale, 0.4 * scale, "blue", 10)
        cylinder(f"WaterBottleCap_{suffix}", (x + ix * scale, y - 0.13 * scale, z + 1.94 * scale), 0.07 * scale, 0.09 * scale, "gold", 8)


def basket(x, y, z=0.55, scale=1.0):
    w, d = 0.95 * scale, 0.64 * scale
    cube("ShoppingBasket_Base", (x, y, z + 0.28 * scale), (w, d, 0.12 * scale), "coral", 0.035)
    for side in (-1, 1):
        cube("ShoppingBasket_Wall", (x + side * w * 0.47, y, z + 0.52 * scale), (0.09 * scale, d, 0.52 * scale), "coral", 0.025)
        cube("ShoppingBasket_Wall", (x, y + side * d * 0.46, z + 0.52 * scale), (w, 0.08 * scale, 0.52 * scale), "coral", 0.025)
    curve_tube("ShoppingBasket_Handle", [(x - w * 0.38, y, z + 0.73 * scale), (x - w * 0.35, y, z + 1.15 * scale), (x + w * 0.35, y, z + 1.15 * scale), (x + w * 0.38, y, z + 0.73 * scale)], 0.035 * scale, "bark")
    cube("Basket_PencilBox", (x - 0.16 * scale, y, z + 0.42 * scale), (0.18 * scale, 0.16 * scale, 0.27 * scale), "blue", 0.02)


def sign(name, x, y, z, body, color="red", scale=1.0):
    cylinder(name + "_post", (x, y, z + 0.58 * scale), 0.07 * scale, 1.15 * scale, "bark", 8)
    cube(name + "_board", (x, y - 0.02 * scale, z + 1.02 * scale), (0.88 * scale, 0.14 * scale, 0.68 * scale), color, 0.07)
    text_mesh(name + "_text", body, (x, y - 0.1 * scale, z + 1.02 * scale), 0.43 * scale, "white")


def bank(x, y, z=0.55, scale=1.0):
    cube("SavingsBank_Base", (x, y, z + 0.6 * scale), (2.0 * scale, 1.15 * scale, 1.2 * scale), "mint", 0.08)
    cube("SavingsBank_Steps", (x, y - 0.72 * scale, z + 0.12 * scale), (2.3 * scale, 0.58 * scale, 0.18 * scale), "cream", 0.03)
    cube("SavingsBank_Roof", (x, y, z + 1.28 * scale), (2.32 * scale, 1.38 * scale, 0.18 * scale), "coral", 0.045)
    cone("SavingsBank_Pediment", (x, y - 0.01 * scale, z + 1.58 * scale), 1.14 * scale, 0, 0.58 * scale, "gold", 4, (0, 0, math.pi / 4))
    for ix in (-0.63, -0.21, 0.21, 0.63):
        cylinder("SavingsBank_Column", (x + ix * scale, y - 0.61 * scale, z + 0.65 * scale), 0.075 * scale, 0.92 * scale, "white", 8)
    cube("SavingsBank_Door", (x, y - 0.63 * scale, z + 0.47 * scale), (0.36 * scale, 0.1 * scale, 0.72 * scale), "blue", 0.035)
    text_mesh("SavingsBank_Sign", "SAVE", (x, y - 0.75 * scale, z + 1.06 * scale), 0.2 * scale, "ink")


def piggy_bank(x, y, z=0.55, scale=1.0):
    ico("PiggyBank_Body", (x, y, z + 0.52 * scale), (0.55 * scale, 0.39 * scale, 0.39 * scale), "pink", 2)
    ico("PiggyBank_Snout", (x, y - 0.39 * scale, z + 0.55 * scale), (0.22 * scale, 0.12 * scale, 0.17 * scale), "coral", 1)
    ico("PiggyBank_EarL", (x - 0.3 * scale, y - 0.05 * scale, z + 0.83 * scale), (0.14 * scale, 0.12 * scale, 0.23 * scale), "pink", 1)
    ico("PiggyBank_EarR", (x + 0.3 * scale, y - 0.05 * scale, z + 0.83 * scale), (0.14 * scale, 0.12 * scale, 0.23 * scale), "pink", 1)
    for side in (-1, 1):
        ico("PiggyBank_Eye", (x + side * 0.22 * scale, y - 0.32 * scale, z + 0.68 * scale), (0.04 * scale, 0.025 * scale, 0.04 * scale), "ink", 1)
        cylinder("PiggyBank_Leg", (x + side * 0.31 * scale, y, z + 0.19 * scale), 0.09 * scale, 0.24 * scale, "pink", 7)
    cube("PiggyBank_Slot", (x, y - 0.02 * scale, z + 0.91 * scale), (0.28 * scale, 0.055 * scale, 0.035 * scale), "ink", 0.012)


def coin_tree(x, y, z=0.55, scale=1.0):
    cylinder("CoinTree_Trunk", (x, y, z + 0.78 * scale), 0.2 * scale, 1.55 * scale, "bark", 8)
    ico("CoinTree_Canopy", (x, y, z + 1.62 * scale), (0.95 * scale, 0.75 * scale, 0.85 * scale), "leaf", 1)
    ico("CoinTree_Canopy2", (x - 0.33 * scale, y, z + 1.97 * scale), (0.57 * scale, 0.54 * scale, 0.55 * scale), "leaf_light", 1)
    for ix, iz in ((-0.45, 1.65), (0.1, 1.96), (0.5, 1.53), (-0.12, 1.36)):
        coin("CoinTree_Coin", x + ix * scale, y - 0.66 * scale, z + iz * scale, 0.19 * scale, True)


def garden(x, y, z=0.55, scale=1.0):
    cube("InvestmentGarden_Soil", (x, y, z + 0.09 * scale), (2.3 * scale, 1.45 * scale, 0.18 * scale), "soil", 0.07)
    for ix in (-0.65, 0, 0.65):
        for iy in (-0.38, 0.28):
            beam("Garden_PlantStem", (x + ix * scale, y + iy * scale, z + 0.18 * scale), (x + ix * scale, y + iy * scale, z + 0.68 * scale), 0.045 * scale, "leaf_dark")
            ico("Garden_LeafL", (x + (ix - 0.13) * scale, y + iy * scale, z + 0.52 * scale), (0.16 * scale, 0.1 * scale, 0.07 * scale), "leaf_light", 1)
            ico("Garden_LeafR", (x + (ix + 0.13) * scale, y + iy * scale, z + 0.62 * scale), (0.16 * scale, 0.1 * scale, 0.07 * scale), "leaf", 1)
            ico("Garden_Flower", (x + ix * scale, y + iy * scale, z + 0.77 * scale), (0.16 * scale, 0.16 * scale, 0.11 * scale), "gold", 1)


def coin_sculpture(x, y, z=0.55, scale=1.0):
    cylinder("Coin_TowerBase", (x, y, z + 0.13 * scale), 0.35 * scale, 0.24 * scale, "gold", 10)
    for index in range(4):
        coin("Coin_Tower", x, y, z + (0.32 + index * 0.17) * scale, 0.32 * scale, False)


def road(points, z=0.79, width=0.78):
    for index, (a, b) in enumerate(zip(points, points[1:])):
        start, end = Vector((a[0], a[1], z)), Vector((b[0], b[1], z))
        delta = end - start
        obj = cube(f"Island_Road_{index}", (start + end) / 2, (delta.length + 0.13, width, 0.12), "road", 0.055)
        obj.rotation_euler.z = math.atan2(delta.y, delta.x)


def camera_and_lights(target=(0, 0, 1.2), scale=12.5):
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(10.5, -15.5, 13.0))
    camera = bpy.context.object
    camera.name = "MQ_Ortho_Camera"
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = scale
    scene.camera = camera
    bpy.ops.object.light_add(type="AREA", location=(-4.5, -7.5, 12))
    key = bpy.context.object
    key.name = "MQ_Softbox_Key"
    key.data.energy = 760
    key.data.shape = "DISK"
    key.data.size = 8
    bpy.ops.object.light_add(type="AREA", location=(7, 4, 8))
    fill = bpy.context.object
    fill.name = "MQ_Softbox_Fill"
    fill.data.energy = 300
    fill.data.size = 7
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 780
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = False
    scene.render.filepath = str(RENDER_DIR / "preview.png")
    scene.render.image_settings.compression = 12
    scene.render.resolution_percentage = 85
    scene.render.fps = 24
    scene.render.image_settings.color_depth = "8"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    if scene.world is None:
        scene.world = bpy.data.worlds.new("MoneyQuest_Soft_Background")
    scene.world.color = COLORS["background"][:3]
    if scene.world.use_nodes:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs["Color"].default_value = COLORS["background"]
            bg.inputs["Strength"].default_value = 0.5
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "Medium High Contrast"
    scene.display.shading.light = "STUDIO"
    scene.camera.data.lens = 50


def reset_scene(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = name
    scene.render.engine = "BLENDER_EEVEE"
    return scene


def ground(width, depth):
    bpy.ops.mesh.primitive_plane_add(size=max(width, depth) * 10, location=(0, 0, -0.34))
    obj = bpy.context.object
    obj.name = "Soft_Backdrop_RenderOnly"
    assign(obj, "background")
    obj["skip_export"] = True


def build_island(opened=False):
    label = "treasure_open" if opened else "adventure_island"
    scene = reset_scene(label)
    # Floating island layers.
    cylinder("Island_WaterBase", (0, 0, 0), 4.25, 0.54, "water", 12)
    cylinder("Island_SoilRim", (0, 0, 0.27), 4.02, 0.24, "soil", 12)
    cylinder("Island_GrassTop", (0, 0, 0.42), 3.94, 0.14, "grass", 12)
    road([(-3.1, -1.8), (-1.7, -1.25), (-0.2, -1.4), (1.3, -0.65), (2.8, -0.15)], z=0.56)
    road([(-0.2, -1.4), (-0.9, -0.15), (-1.7, 1.2), (-2.75, 2.0)], z=0.56, width=0.65)
    road([(1.3, -0.65), (1.5, 0.72), (2.1, 1.8)], z=0.56, width=0.65)
    # Three recognizable destination props.
    shop_building(-1.75, 0.9, 0.5, 0.72)
    bank(1.95, 1.1, 0.5, 0.64)
    chest("FinalTreasure", 0.15, -2.5, 0.52, opened, 0.92)
    # Trees and signposts decorate the island.
    tree("IslandTree", -3.05, 0.9, 0.5, 0.8)
    tree("IslandTree", 2.95, 1.0, 0.5, 0.8, "leaf_light")
    pine("IslandPine", -3.0, -1.35, 0.5, 0.88)
    pine("IslandPine", 3.0, -1.65, 0.5, 0.78)
    tree("IslandTree", 0.15, 2.65, 0.5, 0.65)
    coin_sculpture(-0.15, -0.2, 0.53, 0.75)
    npc("MoneyMentor", 1.25, -1.75, 0.54, 0.82)
    sign("IslandSign", -2.55, -0.2, 0.52, "GO!", "gold", 0.65)
    ground(16, 13)
    camera_and_lights((0, 0, 1.3), 12.3)
    save_and_render(scene, label, "treasure_open.png" if opened else "island_map.png")


def build_shop():
    scene = reset_scene("shopping_village")
    ground(12, 9)
    cube("Market_Floor", (0, 0, 0.08), (8.8, 5.6, 0.16), "cream", 0.1)
    shop_building(0, 1.55, 0.16, 0.95)
    # Open front product aisle, shelves and low-cost models.
    shelf_and_products(-2.55, -0.35, 0.17, "A", 0.78)
    shelf_and_products(0.0, -0.35, 0.17, "B", 0.78)
    basket(2.45, -1.25, 0.18, 1.05)
    # Additional toy, candy, stickers and stationery displayed in front.
    cube("ToyCar_Body", (1.85, 0.05, 0.43), (0.72, 0.35, 0.25), "blue", 0.07)
    cube("ToyCar_Window", (1.9, -0.02, 0.61), (0.35, 0.24, 0.18), "blue_light", 0.05)
    for wx in (1.62, 2.08):
        cylinder("ToyCar_Wheel", (wx, -0.11, 0.27), 0.13, 0.12, "ink", 10, (math.pi / 2, 0, 0))
    ico("Candy", (0.4, -1.4, 0.34), (0.2, 0.14, 0.16), "pink", 1)
    cone("Candy_Wrapper", (0.19, -1.4, 0.34), 0.12, 0, 0.28, "coral", 6, (0, math.pi / 2, 0))
    ico("Sticker_Star", (0.78, -1.4, 0.39), (0.15, 0.12, 0.1), "gold", 1)
    for ix, color in ((-0.05, "orange"), (0.1, "blue"), (0.24, "pink")):
        cylinder("Pencil", (-0.8 + ix, -1.2, 0.41), 0.045, 0.62, color, 6, (math.pi / 2, 0, math.pi / 2))
        cone("Pencil_Tip", (-0.8 + ix, -1.54, 0.41), 0.045, 0, 0.12, "bark", 6, (math.pi / 2, 0, math.pi / 2))
    npc("ShopMentor", 3.0, 1.25, 0.17, 0.73)
    coin("ShopCoin", -3.35, -1.75, 0.7, 0.28, True)
    camera_and_lights((0, 0, 1.15), 10.4)
    save_and_render(scene, "shopping_village", "shopping_village.png")


def build_forest():
    scene = reset_scene("finance_forest")
    ground(12, 9)
    # Forest glade and path.
    cylinder("Forest_Glade", (0, 0, 0.1), 4.2, 0.2, "grass_light", 12)
    road([(-3.0, -1.65), (-1.5, -1.0), (0, -0.2), (1.2, 0.8), (2.75, 1.15)], z=0.24, width=0.65)
    bank(-2.15, 1.35, 0.23, 0.78)
    piggy_bank(-0.3, -1.75, 0.26, 1.0)
    coin_tree(1.95, 1.45, 0.22, 0.95)
    garden(2.1, -1.5, 0.24, 0.85)
    sign("RiskSign", 0.25, 1.05, 0.25, "!", "red", 0.9)
    for x, y, size in ((-3.25, -1.1, .9), (-3.25, 2.25, .8), (3.35, 2.25, .82), (3.25, -0.25, .72), (-1.0, 2.9, .7)):
        pine("ForestPine", x, y, 0.22, size)
    npc("ForestMentor", 0.2, -2.7, 0.25, 0.72)
    coin("ForestCoin", -1.3, 0.5, 0.9, 0.22, True)
    camera_and_lights((0, 0, 1.25), 10.3)
    save_and_render(scene, "finance_forest", "finance_forest.png")


def save_and_render(scene, stem, render_name):
    scene.render.filepath = str(RENDER_DIR / render_name)
    bpy.ops.render.render(write_still=True)
    # Export a portable low-poly GLB containing all visible mesh geometry.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in scene.objects:
        if obj.type in {"MESH", "CURVE", "FONT"} and not obj.hide_render and not obj.get("skip_export", False):
            obj.select_set(True)
    bpy.context.view_layer.objects.active = next((obj for obj in scene.objects if obj.select_get()), None)
    bpy.ops.export_scene.gltf(filepath=str(MODEL_DIR / f"{stem}.glb"), export_format="GLB", use_selection=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODEL_DIR / f"{stem}.blend"))
    mesh_count = sum(1 for obj in scene.objects if obj.type == "MESH")
    print(f"MQ_ASSET_OK {stem}: objects={len(scene.objects)} meshes={mesh_count} render={render_name}", flush=True)


if __name__ == "__main__":
    MATERIALS.clear()
    build_island(False)
    MATERIALS.clear()
    build_shop()
    MATERIALS.clear()
    build_forest()
    MATERIALS.clear()
    build_island(True)
    for render_path in RENDER_DIR.glob("*.png"):
        strip_png_metadata(render_path)
