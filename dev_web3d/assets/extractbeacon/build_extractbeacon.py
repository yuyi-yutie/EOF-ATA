"""Build the floating extraction-signal beacon used by dev_web3d.

Game space: X right, Y up, Z forward. Blender mapping used by the existing
asset scripts is (x, -z, y) with Y-up OBJ export, so the model can be rendered
directly by Geo.mesh() without an extra axis conversion.

Run through the Blender MCP bridge, or open this script in Blender's Text Editor.
"""

import bpy
import math
import os

OUT = r"C:\Users\yy197\Documents\GitHub\EOF-ATA\dev_web3d\assets\extractbeacon"
os.makedirs(OUT, exist_ok=True)

PAL = {
    'beacon_dark': (0.105, 0.125, 0.145),
    'beacon_steel': (0.38, 0.42, 0.46),
    'beacon_mid': (0.20, 0.24, 0.27),
    'beacon_rust': (0.42, 0.25, 0.14),
    'glow_amber': (1.0, 0.58, 0.16),
    'glow_cyan': (0.42, 0.88, 1.0),
    'glow_soft': (0.82, 0.96, 1.0),
}

prev_scene = bpy.context.window.scene if bpy.context.window else None
for s in list(bpy.data.scenes):
    if s != prev_scene and s.name.startswith("EOFATA_EXTRACTBEACON"):
        bpy.data.scenes.remove(s)
scene = bpy.data.scenes.new("EOFATA_EXTRACTBEACON")
if bpy.context.window:
    bpy.context.window.scene = scene
if prev_scene and prev_scene.name.startswith("EOFATA_EXTRACTBEACON"):
    prev_scene = None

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
    bsdf.inputs['Roughness'].default_value = 0.55 if key.startswith('glow') else 0.82
    if key.startswith('glow'):
        bsdf.inputs['Emission Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
        bsdf.inputs['Emission Strength'].default_value = 2.4
    mats[key] = m
    return m


def box(x, y, z, sx, sy, sz, key, yaw=0.0, rx=0.0, ry=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, -z, y))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    o.rotation_euler = (rx, ry, yaw)
    o.data.materials.append(get_mat(key))
    objs.append(o)
    return o


def cyl(x, y, z, radius, depth, key, vertices=8, yaw=0.0):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth,
        location=(x, -z, y), rotation=(math.pi * 0.5, 0.0, yaw))
    o = bpy.context.object
    o.data.materials.append(get_mat(key))
    objs.append(o)
    return o


def cone(x, y, z, r1, r2, depth, key, vertices=8, yaw=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth,
        location=(x, -z, y), rotation=(math.pi * 0.5, 0.0, yaw))
    o = bpy.context.object
    o.data.materials.append(get_mat(key))
    objs.append(o)
    return o


def torus(x, y, z, major, minor, key, major_segments=16, minor_segments=4):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor,
        major_segments=major_segments, minor_segments=minor_segments,
        location=(x, -z, y), rotation=(math.pi * 0.5, 0.0, 0.0))
    o = bpy.context.object
    o.data.materials.append(get_mat(key))
    objs.append(o)
    return o


# ---------------------------------------------------------------------------
# Main body: a compact octagonal emitter with a heavy top shroud.
# ---------------------------------------------------------------------------
cyl(0.0, 0.0, 0.0, 0.46, 0.30, 'beacon_dark', vertices=8, yaw=math.pi / 8)
cyl(0.0, 0.0, 0.0, 0.51, 0.10, 'beacon_steel', vertices=8, yaw=math.pi / 8)
cyl(0.0, 0.0, 0.10, 0.48, 0.045, 'glow_amber', vertices=12, yaw=math.pi / 12)
cone(0.0, 0.24, 0.0, 0.42, 0.18, 0.22, 'beacon_dark', vertices=8, yaw=math.pi / 8)
cyl(0.0, 0.38, 0.0, 0.20, 0.08, 'beacon_steel', vertices=12)
cyl(0.0, 0.43, 0.0, 0.12, 0.035, 'glow_amber', vertices=12)
box(0.0, 0.52, 0.0, 0.035, 0.20, 0.035, 'beacon_steel')
box(0.0, 0.64, 0.0, 0.10, 0.045, 0.10, 'glow_soft')

# ---------------------------------------------------------------------------
# Downward emitter cone and lens.
# ---------------------------------------------------------------------------
cone(0.0, -0.20, 0.0, 0.35, 0.11, 0.20, 'beacon_dark', vertices=8, yaw=math.pi / 8)
cyl(0.0, -0.32, 0.0, 0.15, 0.045, 'beacon_steel', vertices=12)
cyl(0.0, -0.36, 0.0, 0.10, 0.035, 'glow_cyan', vertices=12)
cyl(0.0, -0.39, 0.0, 0.045, 0.025, 'glow_soft', vertices=10)

# ---------------------------------------------------------------------------
# Four angled arms / stabiliser fins.  The outer ring keeps the silhouette
# readable from the top-down camera.
# ---------------------------------------------------------------------------
ARM_R = 0.60
TIP_R = 0.92
for i in range(4):
    a = math.pi * 0.25 + i * math.pi * 0.5
    ca, sa = math.cos(a), math.sin(a)
    box(ca * ARM_R, 0.02, sa * ARM_R,
        0.52, 0.10, 0.16, 'beacon_mid', yaw=-a)
    box(ca * TIP_R, 0.03, sa * TIP_R,
        0.20, 0.14, 0.20, 'beacon_dark', yaw=-a)
    cyl(ca * TIP_R, 0.12, sa * TIP_R,
        0.055, 0.055, 'glow_cyan', vertices=8)
    # Small downward thruster under each arm.
    cone(ca * (ARM_R + 0.16), -0.12, sa * (ARM_R + 0.16),
         0.11, 0.045, 0.10, 'beacon_steel', vertices=8)
    cyl(ca * (ARM_R + 0.16), -0.18, sa * (ARM_R + 0.16),
        0.045, 0.025, 'glow_soft', vertices=8)

torus(0.0, -0.02, 0.0, 0.69, 0.028, 'beacon_steel', major_segments=18, minor_segments=4)
torus(0.0, 0.08, 0.0, 0.55, 0.018, 'glow_amber', major_segments=16, minor_segments=3)

# ---------------------------------------------------------------------------
# Join, apply transforms and a tiny low-poly bevel.
# ---------------------------------------------------------------------------
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
obj = bpy.context.object
obj.name = 'extract_beacon_body'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

mod = obj.modifiers.new(name='Bevel', type='BEVEL')
mod.width = 0.008
mod.segments = 1
mod.limit_method = 'ANGLE'
bpy.ops.object.modifier_apply(modifier=mod.name)

# Preserve a clean local origin at the device center.
bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

obj_path = os.path.join(OUT, 'extractbeacon.obj')
bpy.ops.wm.obj_export(
    filepath=obj_path,
    export_selected_objects=True,
    apply_modifiers=True,
    export_materials=True,
    export_triangulated_mesh=True,
    export_normals=False,
    export_uv=False,
    forward_axis='NEGATIVE_Z',
    up_axis='Y',
)

# ---------------------------------------------------------------------------
# Preview-only scene setup; not part of the exported OBJ.
# ---------------------------------------------------------------------------
world = bpy.data.worlds.new('ExtractBeaconWorld')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (0.035, 0.045, 0.055, 1)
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

bpy.ops.object.camera_add(location=(4.8, -5.8, 3.6))
cam = bpy.context.object
cam.data.lens = 62
scene.camera = cam
import mathutils
pt = mathutils.Vector((0, 0, 0.15))
cam.rotation_euler = (pt - cam.location).to_track_quat('-Z', 'Y').to_euler()

blend_path = os.path.join(OUT, 'extractbeacon.blend')
try:
    # Write only this temporary scene, without replacing the user's open file.
    bpy.data.libraries.write(
        blend_path,
        {scene, world, sun.data, sun, fill.data, fill, cam.data, cam, obj, obj.data,
         *mats.values()},
        compress=True,
    )
except Exception:
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, copy=True)

# Compute game-space bounds from the exported object.
bb = [obj.matrix_world @ v.co for v in obj.data.vertices]
xs = [v.x for v in bb]
ys = [v.y for v in bb]
zs = [v.z for v in bb]
print('EXPORTED extractbeacon verts=%d game_size=(%.3f, %.3f, %.3f) center=(%.3f, %.3f, %.3f)' % (
    len(bb),
    max(xs) - min(xs), max(zs) - min(zs), max(ys) - min(ys),
    (max(xs) + min(xs)) * 0.5, (max(zs) + min(zs)) * 0.5, (max(ys) + min(ys)) * 0.5))
print('OBJ', obj_path)
print('BLEND', blend_path)

# Leave the user's Blender session on the scene it had before this build.
if prev_scene and prev_scene.name in bpy.data.scenes:
    bpy.context.window.scene = prev_scene
if scene.name in bpy.data.scenes:
    bpy.data.scenes.remove(scene)
try:
    bpy.data.orphans_purge(do_recursive=True)
except Exception:
    pass
