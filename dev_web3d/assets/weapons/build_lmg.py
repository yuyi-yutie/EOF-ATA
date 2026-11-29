# Blender 5.3 LMG builder for EOFATA.
# Run inside Blender (Blender MCP):
#   import bpy
#   __file__ = r"...\dev_web3d\assets\weapons\build_lmg.py"
#   exec(compile(open(__file__, encoding="utf-8").read(), __file__, "exec"))
#
# Builds a low-poly box machine gun (bottom box magazine, carry handle,
# heat shroud, folded bipod), saves eofata_lmg.blend, exports
# js/weaponmodels.js for the game, and renders a preview.

import bpy, math, os, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else \
    r"C:\Users\yy197\Documents\GitHub\EOF-ATA\dev_web3d\assets\weapons"
ROOT = os.path.dirname(os.path.dirname(HERE))  # dev_web3d
JS_OUT = os.path.join(ROOT, "js", "weaponmodels.js")
BLEND_OUT = os.path.join(HERE, "eofata_lmg.blend")
PREVIEW_OUT = os.path.join(HERE, "preview_lmg.png")
OBJ_OUT = os.path.join(HERE, "lmg.obj")

# ------------------------------------------------------------
# palette / materials
# ------------------------------------------------------------
GUN = [0.18, 0.20, 0.23]
GUNL = [0.33, 0.36, 0.40]
STEEL = [0.45, 0.48, 0.52]
DARK = [0.105, 0.115, 0.135]
ACCENT = [0.87, 0.89, 0.92]
MAG = [0.19, 0.21, 0.24]
MAGBASE = [0.33, 0.36, 0.40]

MATS = {}


def mat_for(color, emis=False, rough=0.55, metal=0.35):
    key = (tuple(round(c, 4) for c in color), bool(emis))
    if key in MATS:
        return MATS[key]
    name = "lmg_%02x%02x%02x%s" % (
        int(color[0] * 255), int(color[1] * 255), int(color[2] * 255), "_e" if emis else "")
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (color[0], color[1], color[2], 1)
    m.use_nodes = True
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b:
        b.inputs['Base Color'].default_value = (color[0], color[1], color[2], 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        if emis:
            if 'Emission Color' in b.inputs:
                b.inputs['Emission Color'].default_value = (color[0], color[1], color[2], 1)
            if 'Emission Strength' in b.inputs:
                b.inputs['Emission Strength'].default_value = 1.2
    MATS[key] = m
    return m


# ------------------------------------------------------------
# scene
# ------------------------------------------------------------
old = bpy.data.scenes.get("EOFATA_LMG")
if old:
    for o in list(old.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(old)
# purge leftovers from previous runs so names stay exact (no .001 suffixes)
for o in list(bpy.data.objects):
    if o.users == 0:
        bpy.data.objects.remove(o, do_unlink=True)
scene = bpy.data.scenes.new("EOFATA_LMG")
bpy.context.window.scene = scene
scene.render.fps = 24
scene.frame_start = 0
scene.frame_end = 36
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.film_transparent = False
if not scene.world:
    scene.world = bpy.data.worlds.new("EOFATA_LMG_World")
scene.world.color = (0.035, 0.042, 0.052)

# ground for the preview
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
floor = bpy.context.object
floor.name = "LMG_PreviewFloor"
floor.data.materials.append(mat_for([0.08, 0.09, 0.11], False, 0.9, 0.0))

# gun root: local game origin = grip, placed above the preview floor
root = bpy.data.objects.new("GunRoot", None)
scene.collection.objects.link(root)
root.empty_display_size = 0.12
root.location = (0, 0, 0.66)

# magazine control: local game mag rest (x=0, up=-0.31, forward=0.03)
mag_rest_game = (0.0, -0.31, 0.03)
mag_root = bpy.data.objects.new("MagCtl", None)
scene.collection.objects.link(mag_root)
mag_root.empty_display_size = 0.08
mag_root.parent = root
mag_root.location = (mag_rest_game[0], -mag_rest_game[2], mag_rest_game[1])

PARTS = []


def add(name, x, y, z, sx, sy, sz, color, opts=None, parent=None,
        local_game=False, base_game=None):
    """Add a box. Coordinates are game-space; local_game is relative to base_game."""
    opts = opts or {}
    if local_game:
        bx, by, bz = base_game or (0, 0, 0)
        gx, gy, gz = bx + x, by + y, bz + z
        bl = (x, -z, y)
    else:
        gx, gy, gz = x, y, z
        bl = (x, -z, y)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    o = bpy.context.object
    o.name = name
    o.scale = (sx, sz, sy)
    o.data.materials.append(mat_for(color, bool(opts.get("emis"))))
    o.parent = parent if parent is not None else root
    o.location = bl
    rec = {
        "name": name,
        "x": round(gx, 5), "y": round(gy, 5), "z": round(gz, 5),
        "sx": round(sx, 5), "sy": round(sy, 5), "sz": round(sz, 5),
        "color": [round(c, 5) for c in color],
    }
    if opts.get("outline") is not None:
        rec["outline"] = opts["outline"]
    if opts.get("emis"):
        rec["emis"] = True
    if opts.get("mag"):
        rec["mag"] = True
    PARTS.append(rec)
    return o


# ------------------------------------------------------------
# receiver / feed / controls
# ------------------------------------------------------------
add("receiver_main", 0, 0.02, 0.09, 0.17, 0.20, 0.48, GUN)
add("receiver_top", 0, 0.14, 0.09, 0.19, 0.07, 0.44, GUNL)
add("receiver_rail_l", -0.088, 0.02, 0.09, 0.012, 0.13, 0.38, GUNL, {"outline": 0})
add("receiver_rail_r", 0.088, 0.02, 0.09, 0.012, 0.13, 0.38, GUNL, {"outline": 0})
add("receiver_rear_plate", 0, 0.02, -0.16, 0.16, 0.19, 0.03, DARK, {"outline": 0})
add("feed_cover", 0, 0.18, 0.25, 0.14, 0.05, 0.15, GUNL)
add("feed_latch", 0, 0.215, 0.29, 0.06, 0.03, 0.06, ACCENT, {"outline": 0})
add("feed_chute", 0, -0.10, 0.02, 0.08, 0.10, 0.12, DARK, {"outline": 0})

# side ejection port + charging handle
add("eject_port", -0.088, 0.04, 0.20, 0.012, 0.055, 0.13, DARK, {"outline": 0})
add("charge_handle", 0.10, 0.06, 0.24, 0.07, 0.035, 0.07, STEEL, {"outline": 0})
add("charge_knob", 0.15, 0.06, 0.24, 0.035, 0.055, 0.055, DARK, {"outline": 0})

# receiver side vents
for i, z in enumerate((0.00, 0.08, 0.16)):
    add("rec_vent_l_%d" % i, -0.089, 0.02, z, 0.008, 0.035, 0.045, DARK, {"outline": 0})
    add("rec_vent_r_%d" % i, 0.089, 0.02, z, 0.008, 0.035, 0.045, DARK, {"outline": 0})

# kinetic status light
add("kinetic_light", 0, 0.185, 0.06, 0.045, 0.016, 0.055, ACCENT, {"outline": 0, "emis": True})

# ------------------------------------------------------------
# heavy barrel / heat shroud / muzzle
# ------------------------------------------------------------
add("barrel_heavy", 0, 0.045, 0.62, 0.06, 0.06, 0.58, STEEL)
add("barrel_step", 0, 0.045, 0.39, 0.09, 0.09, 0.10, GUNL)
add("heat_shroud", 0, 0.045, 0.52, 0.14, 0.14, 0.30, GUN)
add("shroud_ring_front", 0, 0.045, 0.665, 0.155, 0.155, 0.035, GUNL, {"outline": 0})
add("shroud_ring_rear", 0, 0.045, 0.375, 0.155, 0.155, 0.035, GUNL, {"outline": 0})
for i, z in enumerate((0.44, 0.50, 0.56, 0.62)):
    add("vent_l_%d" % i, -0.073, 0.045, z, 0.008, 0.075, 0.042, DARK, {"outline": 0})
    add("vent_r_%d" % i, 0.073, 0.045, z, 0.008, 0.075, 0.042, DARK, {"outline": 0})

add("muzzle_brake", 0, 0.04, 0.95, 0.13, 0.12, 0.14, DARK)
add("muzzle_port_l", -0.072, 0.04, 0.94, 0.018, 0.065, 0.06, STEEL, {"outline": 0})
add("muzzle_port_r", 0.072, 0.04, 0.94, 0.018, 0.065, 0.06, STEEL, {"outline": 0})
add("muzzle_face", 0, 0.04, 1.025, 0.09, 0.08, 0.02, ACCENT, {"outline": 0})

# sights
add("front_sight_base", 0, 0.145, 0.82, 0.05, 0.06, 0.05, GUN)
add("front_sight_blade", 0, 0.19, 0.82, 0.025, 0.06, 0.03, ACCENT, {"outline": 0})
add("rear_sight_base", 0, 0.17, 0.30, 0.08, 0.05, 0.05, GUN)
add("rear_sight_l", -0.028, 0.205, 0.30, 0.016, 0.045, 0.05, ACCENT, {"outline": 0})
add("rear_sight_r", 0.028, 0.205, 0.30, 0.016, 0.045, 0.05, ACCENT, {"outline": 0})

# ------------------------------------------------------------
# carry handle
# ------------------------------------------------------------
add("handle_post_front", 0, 0.30, 0.32, 0.045, 0.16, 0.05, GUN)
add("handle_post_rear", 0, 0.30, 0.02, 0.045, 0.16, 0.05, GUN)
add("handle_top", 0, 0.385, 0.17, 0.055, 0.045, 0.36, GUNL)

# ------------------------------------------------------------
# stock / grip / trigger
# ------------------------------------------------------------
add("stock_body", 0, 0.02, -0.23, 0.14, 0.18, 0.24, GUN)
add("stock_butt", 0, 0.02, -0.365, 0.16, 0.22, 0.05, DARK)
add("stock_top_rail", 0, 0.115, -0.21, 0.06, 0.04, 0.22, GUNL, {"outline": 0})
add("pistol_grip", 0, -0.17, -0.055, 0.09, 0.22, 0.09, DARK)
add("grip_ridge", 0, -0.18, -0.015, 0.10, 0.04, 0.10, GUNL, {"outline": 0})
add("trigger_guard_front", 0, -0.13, 0.055, 0.05, 0.12, 0.028, DARK, {"outline": 0})
add("trigger_guard_bottom", 0, -0.18, 0.015, 0.05, 0.028, 0.105, DARK, {"outline": 0})
add("trigger_guard_rear", 0, -0.13, -0.025, 0.05, 0.12, 0.028, DARK, {"outline": 0})

# ------------------------------------------------------------
# magazine well + folded bipod
# ------------------------------------------------------------
add("magwell_l", -0.10, -0.16, 0.02, 0.02, 0.11, 0.20, GUN)
add("magwell_r", 0.10, -0.16, 0.02, 0.02, 0.11, 0.20, GUN)
add("magwell_front", 0, -0.16, 0.115, 0.20, 0.11, 0.02, GUN)
add("magwell_rear", 0, -0.16, -0.075, 0.20, 0.11, 0.02, GUN)
add("magwell_lip", 0, -0.22, 0.02, 0.22, 0.03, 0.22, DARK, {"outline": 0})

add("bipod_hinge", 0, -0.10, 0.38, 0.16, 0.06, 0.06, GUNL)
add("bipod_leg_l", -0.10, -0.10, 0.52, 0.035, 0.035, 0.24, STEEL)
add("bipod_leg_r", 0.10, -0.10, 0.52, 0.035, 0.035, 0.24, STEEL)
add("bipod_foot_l", -0.10, -0.10, 0.665, 0.05, 0.045, 0.04, DARK, {"outline": 0})
add("bipod_foot_r", 0.10, -0.10, 0.665, 0.05, 0.045, 0.04, DARK, {"outline": 0})

# ------------------------------------------------------------
# bottom box magazine (static parts; skipped while reloading)
# ------------------------------------------------------------
add("mag_body", 0, 0, 0, 0.18, 0.40, 0.16, MAG,
    {"outline": 0.011, "mag": True}, parent=mag_root,
    local_game=True, base_game=mag_rest_game)
add("mag_base", 0, -0.205, 0, 0.20, 0.035, 0.18, MAGBASE,
    {"outline": 0.009, "mag": True}, parent=mag_root,
    local_game=True, base_game=mag_rest_game)
add("mag_latch", 0, 0.195, 0.075, 0.07, 0.035, 0.012, ACCENT,
    {"outline": 0, "mag": True}, parent=mag_root,
    local_game=True, base_game=mag_rest_game)

# ------------------------------------------------------------
# camera / lights / render
# ------------------------------------------------------------
# frame the whole gun (all mesh children of GunRoot)
mn = Vector((1e9, 1e9, 1e9))
mx = Vector((-1e9, -1e9, -1e9))
for o in scene.objects:
    if o.type != 'MESH' or o.name.startswith('LMG_PreviewFloor'):
        continue
    for c in o.bound_box:
        v = o.matrix_world @ Vector(c)
        mn.x = min(mn.x, v.x); mn.y = min(mn.y, v.y); mn.z = min(mn.z, v.z)
        mx.x = max(mx.x, v.x); mx.y = max(mx.y, v.y); mx.z = max(mx.z, v.z)
target = (mn + mx) * 0.5 + Vector((0, 0, 0.06))
size = mx - mn
max_dim = max(size.x, size.y, size.z)

cam_data = bpy.data.cameras.new("LMG_Cam")
cam_data.type = 'ORTHO'
cam_data.ortho_scale = max_dim * 1.75
cam = bpy.data.objects.new("LMG_Cam", cam_data)
scene.collection.objects.link(cam)
cam.location = target + Vector((1.0, 0.35, 0.55)).normalized() * (max_dim * 3.0)
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

sun_data = bpy.data.lights.new("LMG_Key", 'SUN')
sun_data.energy = 4.0
sun = bpy.data.objects.new("LMG_Key", sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(48), math.radians(8), math.radians(-38))

fill_data = bpy.data.lights.new("LMG_Fill", 'AREA')
fill_data.energy = 260
fill_data.size = 4
fill = bpy.data.objects.new("LMG_Fill", fill_data)
scene.collection.objects.link(fill)
fill.location = (-3.5, 1.5, 3.0)
fill.rotation_euler = (math.radians(52), 0, math.radians(-125))

try:
    engines = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    for e in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'BLENDER_WORKBENCH'):
        if e in engines:
            scene.render.engine = e
            break
except Exception:
    pass

# ------------------------------------------------------------
# export JS parts
# ------------------------------------------------------------
payload = {
    "lmg": {
        "source": "Blender MCP",
        "parts": PARTS,
        "mag": {
            "x": 0, "y": -0.31, "z": 0.03,
            "sx": 0.18, "sy": 0.40, "sz": 0.16,
            "color": MAG, "base": MAGBASE, "baseH": 0.035
        }
    }
}
js = "/* Generated by Blender MCP from assets/weapons/eofata_lmg.blend. Do not hand-edit. */\n"
js += "'use strict';\n\nconst WEAPON_MODELS = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n"
with open(JS_OUT, "w", encoding="utf-8") as f:
    f.write(js)

# save blend
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)

# render preview
scene.render.filepath = PREVIEW_OUT
bpy.ops.render.render(write_still=True)

# optional OBJ export for reference
try:
    bpy.ops.object.select_all(action='DESELECT')
    for o in scene.objects:
        if o.type == 'MESH' and not o.name.startswith('LMG_PreviewFloor'):
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
    bpy.ops.wm.obj_export(filepath=OBJ_OUT, export_selected_objects=True,
                          export_materials=True,
                          export_uv=False, export_normals=True)
except Exception as exc:
    print("OBJ export skipped:", exc)

print("LMG parts:", len(PARTS))
print("LMG JS:", JS_OUT)
print("LMG blend:", BLEND_OUT)
print("LMG preview:", PREVIEW_OUT)
