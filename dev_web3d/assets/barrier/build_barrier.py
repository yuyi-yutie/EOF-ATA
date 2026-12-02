import bpy
import os

OUT = r"C:\Users\yy197\Documents\GitHub\EOF-ATA\dev_web3d\assets\barrier"
os.makedirs(OUT, exist_ok=True)

# Game-space size: width 2.4m, depth 0.9m, height 0.75m.
W = 2.40
D = 0.90
H = 0.75

PAL = {
    'wood': (0.460, 0.330, 0.205),
    'wood_light': (0.580, 0.445, 0.280),
    'steel': (0.740, 0.770, 0.800),
    'steel_dark': (0.320, 0.350, 0.380),
    'ink': (0.090, 0.100, 0.110),
    'amber': (0.940, 0.690, 0.300),
}

prev_scene = bpy.context.window.scene
for s in list(bpy.data.scenes):
    if s != prev_scene and s.name.startswith("EOFATA_BARRIER"):
        bpy.data.scenes.remove(s)
scene = bpy.data.scenes.new("EOFATA_BARRIER")
bpy.context.window.scene = scene
if prev_scene.name.startswith("EOFATA_BARRIER"):
    bpy.data.scenes.remove(prev_scene)
scene.name = "EOFATA_BARRIER"

# Drop orphaned meshes / materials from earlier rebuilds so names stay clean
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


def get_mat(key, glow=False):
    name = key + ('_glow' if glow else '')
    if name in mats:
        return mats[name]
    rgb = PAL[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    if glow:
        try:
            bsdf.inputs['Emission Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
            bsdf.inputs['Emission Strength'].default_value = 1.0
        except Exception:
            pass
    mats[name] = m
    return m


def box(lx, ly, lz, sx, sy, sz, key, yaw=0.0, rx=0.0, ry=0.0, glow=False):
    """Create a cube in game coordinates (x, y-up, z).
    Blender mapping: (x, -z, y), so OBJ export with Y-up stays consistent.
    """
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(lx, -lz, ly))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    o.rotation_euler = (rx, ry, yaw)
    o.data.materials.append(get_mat(key, glow))
    objs.append(o)
    return o


# Base skid / metal frame
box(0, 0.040, 0, W, 0.080, D, 'steel_dark')
# Main timber body, sunk 1cm into the base and cap so faces are never coplanar
box(0, 0.350, 0, W - 0.12, 0.560, D - 0.10, 'wood')
# Heavy top cap (light steel, so the cover reads clearly from the game camera)
box(0, 0.680, 0, W + 0.02, 0.080, D + 0.04, 'steel')
# Top skid rails: total height stays exactly 0.75
for z in (-0.300, 0.300):
    box(0, 0.7325, z, W - 0.10, 0.035, 0.095, 'steel_dark')
# Corner posts
for x in (-1.150, 1.150):
    for z in (-0.415, 0.415):
        box(x, 0.375, z, 0.120, 0.740, 0.120, 'steel')
# Recessed front / back panels, slightly proud of the timber body
for z in (-0.418, 0.418):
    box(0, 0.360, z, W - 0.36, 0.430, 0.032, 'steel')
# Front / back horizontal ribs
for z in (-0.455, 0.455):
    for y in (0.195, 0.375, 0.555):
        box(0, y, z, W - 0.34, 0.058, 0.042, 'steel_dark')
    # Vertical ribs
    for x in (-0.560, 0.560):
        box(x, 0.375, z, 0.072, 0.455, 0.042, 'steel_dark')
    # Amber warning strip
    box(0, 0.625, z + (0.010 if z > 0 else -0.010),
        1.52, 0.050, 0.022, 'amber')
# Side panels / ribs
for x in (-1.168, 1.168):
    box(x, 0.360, 0, 0.030, 0.470, D - 0.24, 'steel_dark')
for x in (-1.198, 1.198):
    box(x, 0.375, 0, 0.044, 0.060, D - 0.34, 'steel')
    box(x, 0.565, 0, 0.044, 0.060, D - 0.50, 'steel')
# Small side handles
for x in (-1.215, 1.215):
    box(x, 0.500, 0, 0.035, 0.055, 0.250, 'ink')
# Amber corner markers on the cap
for x in (-0.940, 0.940):
    for z in (-0.355, 0.355):
        box(x, 0.735, z, 0.090, 0.018, 0.090, 'amber', glow=True)

# Join everything into one exportable mesh
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
obj = bpy.context.object
obj.name = 'barrier_body'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Small bevel keeps the blocky silhouette readable at game distance
mod = obj.modifiers.new(name='Bevel', type='BEVEL')
mod.width = 0.010
mod.segments = 1
mod.limit_method = 'ANGLE'
bpy.ops.object.modifier_apply(modifier=mod.name)

# Origin at bottom centre
bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

path = os.path.join(OUT, 'barrier.obj')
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

# Preview setup for opening the .blend directly (not part of the exported OBJ)
world = bpy.data.worlds.new('BarrierWorld')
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

bpy.ops.object.camera_add(location=(4.8, -5.8, 3.2))
cam = bpy.context.object
cam.data.lens = 58
scene.camera = cam
import mathutils
pt = mathutils.Vector((0, 0, 0.38))
cam.rotation_euler = (pt - cam.location).to_track_quat('-Z', 'Y').to_euler()

# Save the Blender source next to the exported files
blend_path = os.path.join(OUT, 'barrier.blend')
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

bb = [obj.matrix_world @ v.co for v in obj.data.vertices]
xs = [v.x for v in bb]
ys = [v.y for v in bb]
zs = [v.z for v in bb]
print('EXPORTED barrier verts=%d size=(%.3f, %.3f, %.3f) min_y=%.3f' % (
    len(bb), max(xs) - min(xs), max(zs) - min(zs), max(ys) - min(ys), min(ys)))
print('OBJ', path)
print('BLEND', blend_path)
