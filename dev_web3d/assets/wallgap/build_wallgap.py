import bpy
import os
import random

OUT = r"C:\Users\yy197\Documents\GitHub\EOF-ATA\dev_web3d\assets\wallgap"
os.makedirs(OUT, exist_ok=True)

# Game-space footprint: two 2m cells long, one 2m cell wide.
W = 4.00
D = 2.00
WALL_H = 2.40
SIDE_W = 0.44

PAL = {
    'concrete_wall': (0.850, 0.790, 0.710),
    'concrete_dark': (0.480, 0.440, 0.390),
    'concrete_mid': (0.740, 0.690, 0.620),
    'rubble': (0.430, 0.395, 0.345),
    'dirt': (0.260, 0.225, 0.180),
    'rust': (0.440, 0.240, 0.130),
    'steel_dark': (0.180, 0.200, 0.230),
    'ink': (0.090, 0.100, 0.110),
}

prev_scene = bpy.context.window.scene
for s in list(bpy.data.scenes):
    if s != prev_scene and s.name.startswith("EOFATA_WALLGAP"):
        bpy.data.scenes.remove(s)
scene = bpy.data.scenes.new("EOFATA_WALLGAP")
bpy.context.window.scene = scene
if prev_scene.name.startswith("EOFATA_WALLGAP"):
    bpy.data.scenes.remove(prev_scene)
scene.name = "EOFATA_WALLGAP"

try:
    bpy.data.orphans_purge(do_recursive=True)
except Exception:
    for item in list(bpy.data.objects):
        if item.users == 0:
            bpy.data.objects.remove(item)
    for item in list(bpy.data.meshes):
        if item.users == 0:
            bpy.data.meshes.remove(item)
    for item in list(bpy.data.materials):
        if item.users == 0:
            bpy.data.materials.remove(item)

mats = {}
objs = []


def get_mat(key):
    if key in mats:
        return mats[key]
    rgb = PAL[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs['Roughness'].default_value = 0.92
    mats[key] = m
    return m


def box(lx, ly, lz, sx, sy, sz, key, yaw=0.0, rx=0.0, ry=0.0):
    """Create a cube in game coordinates (x, y-up, z).
    Blender mapping: (x, -z, y), so OBJ export with Y-up stays consistent.
    """
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(lx, -lz, ly))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    o.rotation_euler = (rx, ry, yaw)
    o.data.materials.append(get_mat(key))
    objs.append(o)
    return o


# Exposed ground under the breach.
box(0.0, 0.018, 0.0, W - 0.18, 0.036, D - 0.12, 'dirt')
box(-0.20, 0.040, 0.10, 2.25, 0.030, 1.35, 'rubble', yaw=0.04)
box(0.48, 0.042, -0.18, 1.20, 0.028, 0.95, 'concrete_dark', yaw=-0.16)

# Two surviving wall ends at full cell height. These are the collision /
# sight-blocking parts; the clear opening between them is 3.12m wide.
left_x = -(W * 0.5 - SIDE_W * 0.5)
right_x = -left_x
for x in (left_x, right_x):
    box(x, WALL_H * 0.5, 0.0, SIDE_W, WALL_H, D, 'concrete_wall')
    # Darker foundation band, matching the chunky standalone wall look.
    box(x, 0.22, 0.0, SIDE_W + 0.012, 0.44, D + 0.012, 'concrete_dark')
    # A few flush surface chips / rust streaks; deliberately shallow so the
    # central opening stays visually and physically clear.
    box(x, 1.35, D * 0.5 - 0.006, SIDE_W * 0.82, 0.46, 0.012, 'concrete_mid')
    box(x, 0.82, D * 0.5 - 0.010, 0.10, 0.72, 0.016, 'rust')
    box(x, 1.92, -D * 0.5 + 0.008, SIDE_W * 0.74, 0.20, 0.012, 'concrete_mid')

# Rough broken inner lips, kept within the wall-end blocks.
box(left_x + SIDE_W * 0.5 - 0.10, 0.62, 0.58, 0.22, 0.56, 0.62, 'concrete_mid', yaw=0.18)
box(left_x + SIDE_W * 0.5 - 0.08, 0.38, -0.52, 0.20, 0.36, 0.54, 'concrete_dark', yaw=-0.22)
box(right_x - SIDE_W * 0.5 + 0.10, 0.55, -0.48, 0.22, 0.48, 0.60, 'concrete_mid', yaw=-0.16)
box(right_x - SIDE_W * 0.5 + 0.08, 0.32, 0.55, 0.20, 0.30, 0.50, 'concrete_dark', yaw=0.24)

# Scattered rubble in the clear opening. Deterministic so rebuilds stay stable.
random.seed(23)
chunk_keys = ['concrete_wall', 'concrete_mid', 'concrete_dark', 'rubble']
for i in range(26):
    x = random.uniform(-1.18, 1.18)
    z = random.uniform(-0.82, 0.82)
    sx = random.uniform(0.14, 0.42)
    sz = random.uniform(0.14, 0.42)
    sy = random.uniform(0.06, 0.24)
    yaw = random.uniform(-0.9, 0.9)
    key = random.choice(chunk_keys)
    box(x, sy * 0.5 + 0.02, z, sx, sy, sz, key, yaw=yaw)

# A few larger broken slabs lying at angles, still well below knee height.
box(-0.82, 0.12, -0.34, 0.52, 0.22, 0.32, 'concrete_wall', yaw=0.42)
box(0.30, 0.10, 0.36, 0.58, 0.18, 0.28, 'concrete_mid', yaw=-0.38)
box(0.98, 0.13, -0.06, 0.32, 0.24, 0.28, 'concrete_dark', yaw=0.55)

# Rebar / reinforcement sticking out of the rubble, kept low.
for x, z, yaw, length in [
    (-0.72, 0.45, 0.55, 0.54),
    (0.40, -0.42, -0.72, 0.48),
    (0.88, 0.46, 1.12, 0.40),
    (-0.14, -0.64, 0.22, 0.36),
]:
    box(x, 0.09, z, length, 0.035, 0.035, 'steel_dark', yaw=yaw)
    box(x + 0.05, 0.115, z + 0.02, 0.22, 0.032, 0.032, 'rust', yaw=yaw + 0.08)

# Join into one asset mesh.
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
obj = bpy.context.object
obj.name = 'gap_body'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

mod = obj.modifiers.new(name='Bevel', type='BEVEL')
mod.width = 0.008
mod.segments = 1
mod.limit_method = 'ANGLE'
bpy.ops.object.modifier_apply(modifier=mod.name)

# Origin at bottom centre.
bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

path = os.path.join(OUT, 'wallgap.obj')
bpy.ops.wm.obj_export(
    filepath=path,
    export_selected_objects=True,
    apply_modifiers=True,
    export_materials=True,
    export_triangulated_mesh=True,
    export_normals=False,
    export_uv=False,
    forward_axis='NEGATIVE_Z',
    up_axis='Y',
)

# Preview setup for opening the .blend directly (not part of the exported OBJ).
world = bpy.data.worlds.new('WallGapWorld')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (0.055, 0.065, 0.075, 1)
bg.inputs[1].default_value = 0.55

bpy.ops.object.light_add(type='SUN', location=(4, -5, 7))
sun = bpy.context.object
sun.data.energy = 4.0
sun.data.angle = 0.35
sun.rotation_euler = (0.75, 0.15, 0.65)

bpy.ops.object.light_add(type='AREA', location=(-3, -4, 3))
fill = bpy.context.object
fill.data.energy = 500
fill.data.size = 5
fill.rotation_euler = (1.0, 0.0, -0.65)

bpy.ops.object.camera_add(location=(6.2, -7.2, 4.8))
cam = bpy.context.object
cam.data.lens = 58
scene.camera = cam
import mathutils
pt = mathutils.Vector((0, 0, 1.0))
cam.rotation_euler = (pt - cam.location).to_track_quat('-Z', 'Y').to_euler()

blend_path = os.path.join(OUT, 'wallgap.blend')
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

bb = [obj.matrix_world @ v.co for v in obj.data.vertices]
xs = [v.x for v in bb]
ys = [v.y for v in bb]
zs = [v.z for v in bb]
print('EXPORTED wallgap verts=%d game_size=(%.3f, %.3f, %.3f) ground=%.3f' % (
    len(bb), max(xs) - min(xs), max(zs) - min(zs), max(ys) - min(ys), min(zs)))
print('OBJ', path)
print('BLEND', blend_path)
