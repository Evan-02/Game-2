"""Build an original, child-friendly Money Quest character pack and GLB.

Run from the project root:
  blender --background --python assets/blender/build_character_pack.py

The seven characters are authored from Blender primitives and custom meshes; no
third-party character geometry or textures are included.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "models"
OUT.mkdir(parents=True, exist_ok=True)
BLEND = OUT / "money_quest_characters.blend"
GLB = OUT / "money_quest_characters.glb"
PREVIEW = ROOT / "assets" / "renders" / "money_quest_characters.png"
PREVIEW.parent.mkdir(parents=True, exist_ok=True)

PALETTE = {
    "gold": (0.96, 0.66, 0.16, 1), "gold_light": (1.0, 0.83, 0.36, 1),
    "gold_dark": (0.55, 0.31, 0.12, 1), "skin_light": (1.0, 0.88, 0.67, 1),
    "cream": (1.0, 0.95, 0.82, 1), "ink": (0.17, 0.12, 0.1, 1),
    "white": (1.0, 0.99, 0.92, 1), "blue": (0.19, 0.40, 0.61, 1),
    "blue_light": (0.36, 0.62, 0.79, 1), "brown": (0.37, 0.22, 0.14, 1),
    "brown_light": (0.60, 0.39, 0.24, 1), "brown_dark": (0.22, 0.16, 0.12, 1),
    "apron": (0.71, 0.52, 0.33, 1), "leaf": (0.28, 0.53, 0.29, 1),
    "leaf_light": (0.47, 0.69, 0.35, 1), "teal": (0.22, 0.65, 0.67, 1),
    "teal_light": (0.49, 0.84, 0.81, 1), "purple": (0.47, 0.35, 0.68, 1),
    "pink": (0.91, 0.48, 0.48, 1), "silver": (0.63, 0.69, 0.7, 1),
    "wood": (0.47, 0.29, 0.17, 1), "green": (0.24, 0.52, 0.35, 1),
    "sky": (0.52, 0.82, 0.9, 1), "stone": (0.46, 0.49, 0.5, 1),
}
MATS = {}
ROOTS = []


def material(key, rough=0.66, metallic=0.0):
    cache_key = (key, rough, metallic)
    if cache_key not in MATS:
        mat = bpy.data.materials.new("MQ_" + key)
        mat.diffuse_color = PALETTE.get(key, (0.8, 0.8, 0.8, 1))
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = PALETTE.get(key, (0.8, 0.8, 0.8, 1))
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metallic
        MATS[cache_key] = mat
    return MATS[cache_key]


def parent(obj, root):
    obj.parent = root
    obj.matrix_parent_inverse = root.matrix_world.inverted()
    return obj


def uv(root, name, pos, scale, key, seg=20, rings=14, smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(material(key))
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    parent(obj, root)
    return obj


def ico(root, name, pos, scale, key, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(material(key))
    parent(obj, root)
    return obj


def box(root, name, pos, scale, key, bevel=0.04, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material(key))
    if rotation:
        obj.rotation_euler = rotation
    if bevel:
        mod = obj.modifiers.new("Soft rounded edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    parent(obj, root)
    return obj


def cone(root, name, pos, radius, depth, key, vertices=9, rotation=None, radius2=0.025):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=depth, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material(key))
    if rotation:
        obj.rotation_euler = rotation
    for face in obj.data.polygons:
        face.use_smooth = False
    parent(obj, root)
    return obj


def cylinder(root, name, pos, radius, depth, key, vertices=12, rotation=None, bevel=0.025):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material(key))
    if rotation:
        obj.rotation_euler = rotation
    if bevel:
        mod = obj.modifiers.new("Soft edge", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    parent(obj, root)
    return obj


def rod(root, name, a, b, radius, key, vertices=9):
    a, b = Vector(a), Vector(b)
    delta = b - a
    obj = cylinder(root, name, (a + b) / 2, radius, delta.length, key, vertices, bevel=0.01)
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return obj


def torus(root, name, pos, major, minor, key, rotation=(math.pi/2, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=20, minor_segments=8, location=pos, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material(key, rough=0.32, metallic=0.22))
    for face in obj.data.polygons:
        face.use_smooth = True
    parent(obj, root)
    return obj


def mesh_piece(root, name, verts, faces, key):
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material(key, rough=0.48))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    parent(obj, root)
    return obj


def make_root(name, x):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    # Build parts in actor-local coordinates, then separate roots for the Blender preview.
    root.location.x = 0
    root["preview_x"] = x
    root.empty_display_type = "PLAIN_AXES"
    ROOTS.append(root)
    return root


def eyes(root, prefix, y= -0.47, z=1.47, spacing=.22, iris="brown_dark", sleepy=False):
    for side in (-1, 1):
        x = side * spacing
        uv(root, prefix+"_EyeWhite", (x,y,z), (.135,.075,.17), "white", 20, 14)
        uv(root, prefix+"_Iris", (x,y-.065,z-.012), (.078,.035,.095), "brown", 16, 12)
        uv(root, prefix+"_Pupil", (x,y-.092,z-.012), (.038,.022,.06), "ink", 12, 10)
        uv(root, prefix+"_EyeGlint", (x-.022,y-.113,z+.035), (.021,.014,.027), "white", 10, 8)
        box(root,prefix+"_Brow",(x,y-.02,z+.23),(.16,.045,.045),"brown_dark",.02,(0,0,side*.1))


def build_money_monster():
    r = make_root("MQ_MoneyMonster_Player", 0)
    uv(r,"MoneyMonster_Body",(0,0,.85),(.58,.48,.68),"gold",24,16)
    uv(r,"MoneyMonster_Head",(0,-.025,1.48),(.65,.54,.58),"gold_light",24,16)
    # Coin ears and rounded inner ears.
    for s in (-1,1):
        x=s*.59
        uv(r,"MoneyMonster_Ear",(x,.02,1.48),(.27,.15,.16),"gold",20,12)
        uv(r,"MoneyMonster_InnerEar",(x,-.105,1.48),(.16,.045,.085),"pink",16,10)
        cone(r,"MoneyMonster_Horn",(s*.31,-.02,1.99),.15,.42,"gold_dark",10,(0,s*.23,s*-.18),.028)
    eyes(r,"MoneyMonster",-.49,1.51,.235,"brown_dark")
    uv(r,"MoneyMonster_Muzzle",(0,-.57,1.29),(.20,.115,.12),"skin_light",18,12)
    uv(r,"MoneyMonster_Nose",(0,-.68,1.34),(.085,.045,.055),"pink",14,10)
    # A small curved smile, kept clear of the eye region.
    for s in (-1,1):
        uv(r,"MoneyMonster_Smile",(s*.07,-.672,1.20),(.075,.022,.026),"brown_dark",12,8)
    # The coin slot is a dark inset surrounded by a brass rim on the crown.
    box(r,"MoneyMonster_SlotRim",(0,-.03,2.055),(.35,.13,.06),"gold_dark",.035)
    box(r,"MoneyMonster_CoinSlot",(0,-.035,2.09),(.23,.035,.018),"ink",.012)
    # Denim overalls, chest bib, curved straps, pocket, stitching and brass hardware.
    uv(r,"MoneyMonster_Overalls",(0,-.12,.63),(.51,.42,.42),"blue",22,14)
    box(r,"MoneyMonster_Bib",(0,-.545,.82),(.48,.09,.42),"blue_light",.07)
    box(r,"MoneyMonster_Pocket",(0,-.604,.68),(.25,.028,.18),"blue",.035)
    for s in (-1,1):
        rod(r,"MoneyMonster_Strap",(s*.2,-.49,.92),(s*.29,-.48,1.23),.055,"blue_light",10)
        cylinder(r,"MoneyMonster_BrassButton",(s*.2,-.565,1.04),.07,.035,"gold_light",16,(math.pi/2,0,0))
        uv(r,"MoneyMonster_Hand",(s*.67,-.04,.82),(.17,.16,.17),"gold",16,12)
        uv(r,"MoneyMonster_Arm",(s*.57,-.03,.99),(.16,.17,.33),"gold",18,12)
        uv(r,"MoneyMonster_Boot",(s*.23,-.11,.15),(.20,.31,.15),"brown",18,12)
        box(r,"MoneyMonster_BootSole",(s*.23,-.17,.075),(.38,.42,.055),"brown_dark",.025)
        uv(r,"MoneyMonster_Knee",(s*.23,-.1,.43),(.17,.19,.18),"blue",16,10)
    # Coin pouch pack, clasp, side pockets, and a short curled tail.
    box(r,"MoneyMonster_Backpack",(0,.47,.92),(.48,.28,.53),"brown",.09)
    box(r,"MoneyMonster_PackFlap",(0,.635,1.02),(.40,.035,.19),"brown_light",.035)
    cylinder(r,"MoneyMonster_PackCoin",(0,.68,.99),.12,.045,"gold_light",18,(math.pi/2,0,0))
    torus(r,"MoneyMonster_CoinEmblem",(0,-.622,.83),.105,.022,"gold_light")
    box(r,"MoneyMonster_PackClasp",(0,.704,.82),(.12,.04,.08),"gold",.018)
    for s in (-1,1):
        box(r,"MoneyMonster_PackPocket",(s*.29,.49,.82),(.13,.22,.19),"brown_light",.035)
        rod(r,"MoneyMonster_PackStitch",(s*.22,.47,.71),(s*.34,.47,.71),.012,"gold_light",6)
        rod(r,"MoneyMonster_BibStitch",(s*.18,-.603,.59),(s*.18,-.603,.76),.009,"blue_light",6)
    for i,(x,z,size) in enumerate([(-.16,1.98,.10),(0,2.035,.13),(.15,1.98,.09)]):
        uv(r,"MoneyMonster_Forelock",(x,-.11,z),(size,.085,size*1.35),"gold",14,10)
    rod(r,"MoneyMonster_Tail",(.18,.35,.55),(.34,.72,.42),.09,"gold_dark",10)
    uv(r,"MoneyMonster_TailTip",(.36,.76,.40),(.12,.13,.11),"gold",14,10)


def build_raccoon():
    r=make_root("MQ_NPC_Shopkeeper_Raccoon",4)
    uv(r,"Raccoon_Body",(0,0,.78),(.48,.4,.63),"brown_light",22,16)
    uv(r,"Raccoon_Belly",(0,-.39,.74),(.30,.09,.43),"cream",18,12)
    uv(r,"Raccoon_Head",(0,-.04,1.45),(.53,.46,.49),"brown_light",22,16)
    for s in (-1,1):
        cone(r,"Raccoon_Ear",(s*.35,-.03,1.84),.17,.34,"brown_dark",8,(0,s*.15,s*-.2),.02)
        uv(r,"Raccoon_InnerEar",(s*.35,-.17,1.84),(.085,.035,.12),"pink",12,8)
        uv(r,"Raccoon_Mask",(s*.22,-.443,1.50),(.23,.055,.15),"brown_dark",16,10)
    eyes(r,"Raccoon",-.50,1.50,.22)
    uv(r,"Raccoon_Muzzle",(0,-.52,1.30),(.25,.14,.14),"cream",18,12)
    uv(r,"Raccoon_Nose",(0,-.66,1.36),(.07,.045,.05),"ink",12,8)
    # Shopkeeper apron, pocket, receipt and coin bag.
    box(r,"Raccoon_Shirt",(0,-.36,.86),(.76,.12,.49),"teal",.06)
    box(r,"Raccoon_Apron",(0,-.46,.68),(.62,.12,.47),"apron",.055)
    box(r,"Raccoon_ApronPocket",(0,-.532,.58),(.28,.028,.16),"brown_light",.02)
    for s in (-1,1):
        rod(r,"Raccoon_ApronStrap",(s*.22,-.43,.83),(s*.27,-.40,1.08),.035,"gold",8)
        uv(r,"Raccoon_Hand",(s*.54,-.04,.64),(.14,.14,.15),"brown_light",14,10)
        uv(r,"Raccoon_Boot",(s*.23,-.12,.13),(.18,.22,.12),"brown_dark",14,10)
        rod(r,"Raccoon_Whisker",(s*.16,-.58,1.30),(s*.43,-.57,1.32),.009,"cream",5)
        rod(r,"Raccoon_Whisker",(s*.17,-.58,1.27),(s*.45,-.57,1.25),.008,"cream",5)
        uv(r,"Raccoon_ApronButton",(s*.24,-.532,.93),(.035,.025,.035),"gold_light",8,6)
    for z in (.50,.67,.84):
        rod(r,"Raccoon_ApronSeam",(-.27,-.525,z),(.27,-.525,z),.009,"gold_light",5)
    # Signature ringed tail behind the right hip.
    for i,(x,z,key) in enumerate([(.42,.38,"brown_dark"),(.53,.44,"cream"),(.65,.50,"brown_dark"),(.76,.56,"cream")]):
        uv(r,"Raccoon_TailSegment",(x,.4,z),(.21,.16,.15),key,14,10)
    # A tiny market-price board prop anchors the role silhouette.
    box(r,"Raccoon_PriceBoard",(-.68,-.12,.48),(.43,.08,.52),"brown_dark",.035)
    box(r,"Raccoon_PriceBoardFace",(-.68,-.174,.49),(.35,.025,.40),"leaf_light",.015)
    for i in range(3): box(r,"Raccoon_PriceLine",(-.68,-.195,.60-i*.11),(.21-i*.025,.018,.025),"cream",.01)


def build_owl():
    r=make_root("MQ_NPC_Banker_Owl",8)
    uv(r,"Owl_Body",(0,0,.83),(.54,.47,.67),"brown",22,16)
    uv(r,"Owl_Chest",(0,-.40,.79),(.37,.10,.48),"cream",18,12)
    uv(r,"Owl_Head",(0,-.08,1.47),(.55,.47,.50),"brown_light",22,16)
    for s in (-1,1):
        cone(r,"Owl_FeatherTuft",(s*.34,-.04,1.88),.14,.29,"brown_dark",7,(0,s*.12,s*-.2),.02)
        uv(r,"Owl_FaceDisc",(s*.22,-.493,1.53),(.23,.055,.25),"cream",18,12)
        torus(r,"Owl_Glasses",(s*.22,-.56,1.52),.157,.025,"gold")
        uv(r,"Owl_GlassEye",(s*.22,-.566,1.52),(.079,.035,.095),"brown_dark",14,10)
        uv(r,"Owl_GlassGlint",(s*.22-.025,-.595,1.56),(.022,.015,.025),"white",8,6)
        # Three layered feathers define each wing rather than a generic arm.
        uv(r,"Owl_Wing",(s*.48,-.02,.84),(.18,.28,.46),"brown_dark",16,12)
        for i in range(3): uv(r,"Owl_WingFeather",(s*(.51+i*.035),-.205,.60+i*.16),(.11,.07,.16),"brown_light",12,8)
        uv(r,"Owl_Foot",(s*.22,-.1,.12),(.18,.23,.10),"gold",14,8)
        for t in range(3): cone(r,"Owl_Toe",(s*.22+(t-1)*.08,-.27,.10),.045,.16,"gold",6,(math.pi/2,0,0),.012)
    # Layered crest feathers and a thin bridge make the scholar silhouette readable in-game.
    for i in range(5):
        x=(i-2)*.13
        uv(r,"Owl_CrestFeather",(x,-.12,1.87-abs(i-2)*.025),(.09,.11,.22),"brown_light" if i%2 else "brown_dark",12,8)
    rod(r,"Owl_GlassesBridge",(-.08,-.57,1.52),(.08,-.57,1.52),.022,"gold",8)
    cone(r,"Owl_Beak",(0,-.61,1.31),.11,.23,"gold",5,(math.pi/2,0,0),.018)
    # Waistcoat, bowtie, buttons, ledger and savings counter.
    box(r,"Owl_Vest",(0,-.50,.79),(.48,.055,.45),"brown_dark",.04)
    for z in (.66,.80,.94): uv(r,"Owl_VestButton",(.05,-.545,z),(.027,.025,.027),"gold_light",8,6)
    torus(r,"Owl_BowLeft",(-.075,-.59,1.11),.067,.024,"brown_dark")
    torus(r,"Owl_BowRight",(.075,-.59,1.11),.067,.024,"brown_dark")
    box(r,"Owl_Ledger",(.50,-.31,.70),(.24,.08,.32),"brown_light",.025)
    box(r,"Owl_LedgerPage",(.50,-.36,.70),(.19,.025,.26),"cream",.012)
    for i in range(3): box(r,"Owl_LedgerLine",(.50,-.38,.77-i*.07),(.12,.01,.012),"teal",.005)
    uv(r,"Owl_SavingsJar",(-.55,-.25,.36),(.19,.15,.20),"pink",14,10)
    box(r,"Owl_CoinSlot",(-.55,-.40,.54),(.13,.025,.025),"brown_dark",.009)


def build_sloth():
    r=make_root("MQ_NPC_ForestGuardian_Sloth",12)
    uv(r,"Sloth_Body",(0,0,.81),(.55,.46,.68),"brown",22,16)
    uv(r,"Sloth_Head",(0,-.04,1.45),(.52,.45,.49),"brown_light",22,16)
    uv(r,"Sloth_FaceMask",(0,-.43,1.47),(.39,.08,.29),"cream",18,12)
    for s in (-1,1):
        uv(r,"Sloth_EyePatch",(s*.17,-.50,1.52),(.14,.035,.095),"brown_dark",14,10)
        uv(r,"Sloth_Eye",(s*.17,-.53,1.53),(.065,.023,.04),"cream",10,8)
    uv(r,"Sloth_Nose",(0,-.55,1.35),(.11,.06,.065),"brown_dark",12,8)
    # Hooded leaf cloak: overlapping tapered leaves make a readable silhouette.
    uv(r,"Sloth_Hood",(0,.09,1.54),(.60,.42,.49),"leaf",18,12)
    uv(r,"Sloth_Cloak",(0,.20,.87),(.63,.26,.65),"leaf",18,12)
    for row in range(3):
        for col in range(-2,3):
            x=col*.19; z=1.10-row*.22
            leaf=cone(r,"Sloth_CloakLeaf",(x,-.06,z),.12,.30,"leaf_light" if (row+col)%2 else "green",5,(0,0,col*.10),.008)
            leaf.rotation_euler.x=math.radians(22)
    # Extra scalloped shoulder leaves and stitched cape trim add layered depth.
    for row in range(2):
        for col in range(-3,4):
            x=col*.15;z=1.16-row*.13
            cone(r,"Sloth_ShoulderLeaf",(x,-.28,z),.085,.22,"leaf_light" if (row+col)%2 else "leaf",5,(math.radians(18),0,col*.08),.006)
    rod(r,"Sloth_CloakSeam",(-.51,-.17,.42),(.51,-.17,.42),.014,"gold_dark",6)
    # A carved staff and natural leaf tip.
    rod(r,"Sloth_Staff",(.56,-.04,.10),(.56,-.04,1.52),.045,"wood",8)
    rod(r,"Sloth_StaffCurl",(.56,-.04,1.48),(.75,-.04,1.62),.045,"wood",8)
    uv(r,"Sloth_StaffLeaf",(.78,-.05,1.65),(.12,.05,.07),"leaf_light",10,8)
    for i in range(7): uv(r,"Sloth_Bead",(-.3+i*.1,-.50,1.08+abs(3-i)*.015),(.035,.03,.04),"gold_dark",8,6)
    for s in (-1,1):
        uv(r,"Sloth_ClawHand",(s*.55,-.10,.68),(.16,.15,.14),"brown_light",14,10)
        for i in range(2): cone(r,"Sloth_Claw",(s*.55+(i-.5)*.08,-.20,.64),.035,.13,"cream",5,(math.pi/2,0,0),.006)


def build_beaver():
    r=make_root("MQ_NPC_Architect_Beaver",16)
    uv(r,"Beaver_Body",(0,0,.78),(.52,.46,.65),"brown_light",22,16)
    uv(r,"Beaver_Belly",(0,-.39,.72),(.32,.08,.44),"skin_light",18,12)
    uv(r,"Beaver_Head",(0,-.05,1.43),(.52,.44,.48),"brown_light",22,16)
    for s in (-1,1):
        uv(r,"Beaver_Ear",(s*.40,-.14,1.64),(.12,.08,.13),"brown_dark",12,8)
        uv(r,"Beaver_EyeWhite",(s*.18,-.45,1.52),(.115,.05,.12),"white",14,10)
        uv(r,"Beaver_Eye",(s*.18,-.50,1.52),(.05,.025,.07),"brown_dark",10,8)
        torus(r,"Beaver_SafetyGoggle",(s*.18,-.495,1.52),.13,.025,"silver")
        rod(r,"Beaver_Whisker",(s*.16,-.55,1.32),(s*.43,-.53,1.36),.008,"cream",5)
        rod(r,"Beaver_Whisker",(s*.16,-.55,1.29),(s*.44,-.53,1.28),.008,"cream",5)
    uv(r,"Beaver_Muzzle",(0,-.49,1.32),(.25,.13,.13),"skin_light",16,10)
    uv(r,"Beaver_Nose",(0,-.61,1.37),(.08,.05,.06),"brown_dark",10,8)
    for s in (-1,1): box(r,"Beaver_Tooth",(s*.055,-.604,1.22),(.075,.04,.12),"cream",.018)
    # Distinctive yellow hard hat with a front ridge and rivets.
    uv(r,"Beaver_Helmet",(0,-.04,1.88),(.48,.40,.20),"gold",20,12)
    cylinder(r,"Beaver_HelmetBrim",(0,-.08,1.79),.49,.07,"gold_light",16)
    box(r,"Beaver_HelmetRidge",(0,-.43,1.90),(.31,.045,.06),"gold_light",.025)
    for s in (-1,1): uv(r,"Beaver_HelmetBolt",(s*.34,-.39,1.81),(.045,.025,.04),"gold_dark",8,6)
    box(r,"Beaver_ToolBelt",(0,-.45,.52),(.78,.08,.19),"brown_dark",.035)
    box(r,"Beaver_BeltBuckle",(0,-.505,.52),(.15,.035,.12),"gold_light",.025)
    for s in (-1,1):
        box(r,"Beaver_ToolPouch",(s*.29,-.51,.57),(.20,.10,.25),"apron",.03)
        uv(r,"Beaver_Arm",(s*.50,-.03,.84),(.16,.17,.36),"brown_light",16,12)
        uv(r,"Beaver_Hand",(s*.61,-.16,.63),(.15,.14,.15),"brown_dark",14,10)
    # Broad beaver tail with engraved cross-lines.
    uv(r,"Beaver_Tail",(0,.44,.36),(.48,.16,.32),"brown_dark",18,12)
    for i in range(-3,4): rod(r,"Beaver_TailGroove",(i*.10,.29,.22),(i*.10,.29,.49),.009,"brown_light",5)
    # Blueprint roll and hammer.
    cylinder(r,"Beaver_Blueprint",(.48,-.02,.96),.085,.38,"cream",12,(0,0,math.pi/2))
    rod(r,"Beaver_HammerHandle",(-.64,-.04,.55),(-.64,-.04,.91),.035,"wood",8)
    box(r,"Beaver_HammerHead",(-.64,-.05,.94),(.28,.10,.12),"silver",.035)
    box(r,"Beaver_TapeMeasure",(.65,-.12,.56),(.16,.12,.13),"gold",.035)
    torus(r,"Beaver_TapeMeasureRing",(.65,-.19,.57),.045,.012,"silver")


def build_dragon():
    r=make_root("MQ_NPC_Treasurekeeper_CrystalDragon",20)
    uv(r,"Dragon_Body",(0,0,.78),(.52,.48,.63),"teal",22,16)
    uv(r,"Dragon_Belly",(0,-.40,.73),(.34,.09,.43),"cream",18,12)
    uv(r,"Dragon_Head",(0,-.08,1.45),(.54,.48,.50),"teal_light",22,16)
    uv(r,"Dragon_Snout",(0,-.50,1.29),(.28,.18,.18),"teal_light",18,12)
    for s in (-1,1):
        uv(r,"Dragon_EyeWhite",(s*.21,-.50,1.52),(.13,.055,.15),"white",16,12)
        uv(r,"Dragon_Eye",(s*.21,-.55,1.52),(.065,.027,.09),"purple",12,10)
        uv(r,"Dragon_EyePupil",(s*.21,-.57,1.52),(.032,.018,.06),"ink",10,8)
        cone(r,"Dragon_Horn",(s*.31,-.05,1.91),.14,.45,"purple",6,(0,s*.24,s*-.20),.01)
        cone(r,"Dragon_SideFin",(s*.52,-.03,1.25),.17,.34,"teal",5,(0,s*.12,s*-.9),.01)
        uv(r,"Dragon_Foot",(s*.30,-.12,.14),(.20,.27,.14),"teal",14,10)
        for i in range(3): cone(r,"Dragon_Claw",(s*.3+(i-1)*.07,-.36,.13),.035,.11,"cream",5,(math.pi/2,0,0),.006)
    # Crystal forehead gem and layered dorsal spines.
    ico(r,"Dragon_ForeheadCrystal",(0,-.525,1.83),(.11,.055,.17),"purple",1)
    for i in range(5):
        ico(r,"Dragon_BackCrystal",(0,.12+i*.09,1.17-i*.15),(.10,.09,.17),"sky" if i%2 else "purple",1)
    for i in range(4):
        z=.53+i*.12
        box(r,"Dragon_BellyScale",(0,-.497,z),(.36-i*.035,.025,.045),"gold_light",.018)
    # Low-poly wing membrane with raised ribs.
    for s in (-1,1):
        verts=[(s*.34,.0,1.25),(s*1.02,.14,1.42),(s*1.10,.17,.77),(s*.54,.07,.92)]
        mesh_piece(r,"Dragon_WingMembrane",verts,[(0,1,2,3)],"teal_light")
        rod(r,"Dragon_WingRib",(s*.34,.0,1.25),(s*1.10,.17,.77),.027,"teal",7)
        rod(r,"Dragon_WingRib",(s*.34,.0,1.25),(s*.70,.10,.90),.025,"teal",7)
        rod(r,"Dragon_Arm",(s*.40,-.04,.92),(s*.57,-.18,.68),.09,"teal",9)
    # Curling tail and treasure key held near the body.
    rod(r,"Dragon_Tail",(.20,.30,.55),(.48,.66,.50),.13,"teal",10)
    rod(r,"Dragon_TailTip",(.48,.66,.50),(.57,.80,.70),.09,"teal_light",9)
    ico(r,"Dragon_TailCrystal",(.58,.81,.78),(.12,.10,.17),"purple",1)
    torus(r,"Dragon_KeyRing",(.42,-.57,.64),.105,.025,"gold_light")
    rod(r,"Dragon_KeyShaft",(.42,-.60,.53),(.42,-.60,.35),.025,"gold_light",8)
    rod(r,"Dragon_KeyTooth",(.42,-.60,.39),(.50,-.60,.39),.025,"gold_light",8)
    # Tiny opal markings along the cheeks and shoulders catch the soft game light.
    for side in (-1,1):
        for i in range(4):
            x=side*(.37+i*.035);z=1.23+i*.13
            ico(r,"Dragon_OpalScale",(x,-.47,z),(.045,.022,.035),"sky" if i%2 else "teal",1)
    for i in range(4):
        ico(r,"Dragon_TailScale",(.32+i*.075,.49+i*.045,.48+i*.035),(.06,.045,.06),"sky" if i%2 else "purple",1)


def build_fairy():
    r=make_root("MQ_NPC_MarketFairy",24)
    uv(r,"Fairy_Body",(0,0,.77),(.42,.34,.57),"teal_light",18,12)
    uv(r,"Fairy_Head",(0,-.03,1.40),(.46,.40,.43),"teal_light",18,12)
    eyes(r,"Fairy",-.43,1.43,.18)
    uv(r,"Fairy_Nose",(0,-.53,1.27),(.08,.045,.06),"pink",10,8)
    for s in (-1,1):
        verts=[(s*.28,.02,1.25),(s*.78,.09,1.56),(s*.73,.12,1.02),(s*.34,.04,.96)]
        mesh_piece(r,"Fairy_Wing",verts,[(0,1,2,3)],"cream")
        rod(r,"Fairy_WingVein",(s*.31,.0,1.22),(s*.73,.12,1.05),.018,"teal",6)
        uv(r,"Fairy_Shoe",(s*.18,-.04,.15),(.14,.18,.11),"purple",12,8)
    for i in range(5):
        a=i*math.tau/5
        uv(r,"Fairy_FlowerCrown",(math.cos(a)*.20,-.04,1.80+math.sin(a)*.08),(.09,.08,.11),["pink","gold_light","leaf_light"][i%3],10,8)
    torus(r,"Fairy_MarketPouch",(0,-.40,.70),.15,.035,"gold")


def make_preview_setup():
    bpy.ops.mesh.primitive_plane_add(size=34, location=(12,0,-.03))
    floor=bpy.context.object; floor.name="Preview_Floor"; floor.data.materials.append(material("cream"))
    bpy.ops.object.camera_add(location=(12,-20,6.0))
    camera=bpy.context.object; camera.name="Preview_Camera"; camera.data.type="ORTHO"; camera.data.ortho_scale=29
    target=Vector((12,0,1.05)); camera.rotation_euler=(target-Vector(camera.location)).to_track_quat("-Z","Y").to_euler()
    bpy.context.scene.camera=camera
    for name,loc,power,size,color in [
        ("Key",(6,-8,12),1500,8,(1.0,.83,.63)),
        ("Fill",(23,-5,8),1000,7,(.69,.84,1.0)),
        ("Rim",(12,5,10),1300,6,(.93,1.0,.82)),
    ]:
        bpy.ops.object.light_add(type="AREA",location=loc); light=bpy.context.object; light.name="Preview_"+name
        light.data.energy=power; light.data.shape="DISK"; light.data.size=size; light.data.color=color
        light.rotation_euler=(Vector((12,0,1))-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    scene=bpy.context.scene
    scene.render.engine="BLENDER_EEVEE"
    scene.render.resolution_x=2940; scene.render.resolution_y=1250; scene.render.resolution_percentage=100
    camera.data.ortho_scale=28.0
    scene.render.image_settings.file_format="PNG"; scene.render.filepath=str(PREVIEW)
    scene.world.color=(0.68,0.76,0.82)
    scene.view_settings.view_transform="AgX"


def select_actor_hierarchy():
    bpy.ops.object.select_all(action="DESELECT")
    for root in ROOTS:
        root.select_set(True)
        for child in root.children_recursive:
            child.select_set(True)
    bpy.context.view_layer.objects.active=ROOTS[0]


def main():
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name=="Collection": collection.name="Money Quest Characters"
    build_money_monster(); build_raccoon(); build_owl(); build_sloth(); build_beaver(); build_dragon(); build_fairy()
    for root in ROOTS: root.location.x = root["preview_x"]
    make_preview_setup()
    # Keep the editable .blend with its camera and lighting; export only the actors.
    select_actor_hierarchy()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    bpy.ops.export_scene.gltf(filepath=str(GLB), export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_materials="EXPORT",
                              export_cameras=False, export_lights=False, export_animations=False)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=bpy.context.scene.camera
    bpy.context.scene.render.filepath=str(PREVIEW)
    bpy.ops.render.render(write_still=True)
    print("MQ_CHARACTER_PACK", GLB, "ROOTS", len(ROOTS), "PREVIEW", PREVIEW)


if __name__=="__main__":
    main()
