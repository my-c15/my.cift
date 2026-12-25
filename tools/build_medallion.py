"""
Reproducible Blender 5.x sculpture generator for my.cift's 3D Bitcoin Vault Medallion.
Exports a clean, multi-part PBR .glb whose sub-meshes are choreographed in Three.js:
  - CoinCore        : stepped brushed-metal medallion disc (front & back)
  - BtcEmblem       : beveled 3D Bitcoin B relief on both faces
  - InnerOrbitRing  : counter-rotating machined gimbal ring with 4 cardinal indices
  - OuterRing       : 36-flute haute-horlogerie bezel ring
  - VaultShard_0..7 : 8 interlocking beveled vault armor petals that shatter outward on OPEN

Usage:
  blender --background --python tools/build_medallion.py -- assets/models/vault_medallion.glb [preview.png]
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(name, base_color, metallic, roughness):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def set_smooth_with_bevel(obj, bevel_width=0.008, segments=2):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if bevel_width > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.select_set(False)


def link_mesh(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def build_lathe_ring(name, profile_rz, mat, steps=72):
    """Revolves a closed 2D (radius, z) profile around the Z axis."""
    bm = bmesh.new()
    rings = []
    for s in range(steps):
        ang = (2.0 * math.pi * s) / steps
        ca, sa = math.cos(ang), math.sin(ang)
        ring_verts = [bm.verts.new((r * ca, r * sa, z)) for (r, z) in profile_rz]
        rings.append(ring_verts)

    n_prof = len(profile_rz)
    for s in range(steps):
        r0 = rings[s]
        r1 = rings[(s + 1) % steps]
        for p in range(n_prof):
            p_next = (p + 1) % n_prof
            bm.faces.new((r0[p], r1[p], r1[p_next], r0[p_next]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = link_mesh(name, bm, mat)
    set_smooth_with_bevel(obj, bevel_width=0.0, segments=1)
    return obj


def build_coin_core(mat_core, mat_rim):
    # Stepped watch-dial disc facing +Z and -Z (symmetric front & back)
    profile = [
        (0.002, 0.052),
        (0.68, 0.052),
        (0.71, 0.078),
        (0.82, 0.082),
        (0.86, 0.064),
        (0.86, -0.064),
        (0.82, -0.082),
        (0.71, -0.078),
        (0.68, -0.052),
        (0.002, -0.052),
    ]
    coin = build_lathe_ring("CoinCore", profile, mat_core, steps=96)

    # Fine engraved inner dial ring on both faces for crisp specular highlight
    dial_profile = [
        (0.60, 0.050),
        (0.60, 0.063),
        (0.628, 0.063),
        (0.628, 0.050),
    ]
    front_ring = build_lathe_ring("DialRingF", dial_profile, mat_rim, steps=72)
    back_ring = build_lathe_ring("DialRingB", [(r, -z) for (r, z) in dial_profile], mat_rim, steps=72)

    bpy.ops.object.select_all(action="DESELECT")
    coin.select_set(True)
    front_ring.select_set(True)
    back_ring.select_set(True)
    bpy.context.view_layer.objects.active = coin
    bpy.ops.object.join()
    coin.name = "CoinCore"
    return coin


def make_beveled_box(bm, sx, sy, sz, loc=(0, 0, 0), rot_z=0.0):
    mat = Matrix.Translation(loc) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_arc_ribbon(bm, cx, cy, r_in, r_out, z_mid, thickness, ang_start, ang_end, segs=24):
    z0 = z_mid - thickness * 0.5
    z1 = z_mid + thickness * 0.5
    grid = []
    for i in range(segs + 1):
        t = i / segs
        a = ang_start + (ang_end - ang_start) * t
        ca, sa = math.cos(a), math.sin(a)
        v_in_b = bm.verts.new((cx + r_in * ca, cy + r_in * sa, z0))
        v_out_b = bm.verts.new((cx + r_out * ca, cy + r_out * sa, z0))
        v_out_t = bm.verts.new((cx + r_out * ca, cy + r_out * sa, z1))
        v_in_t = bm.verts.new((cx + r_in * ca, cy + r_in * sa, z1))
        grid.append((v_in_b, v_out_b, v_out_t, v_in_t))

    for i in range(segs):
        a0, a1, a2, a3 = grid[i]
        b0, b1, b2, b3 = grid[i + 1]
        bm.faces.new((a0, b0, b1, a1))  # bottom
        bm.faces.new((a3, a2, b2, b3))  # top
        bm.faces.new((a1, b1, b2, a2))  # outer
        bm.faces.new((a0, a3, b3, b0))  # inner

    # End caps
    bm.faces.new((grid[0][0], grid[0][1], grid[0][2], grid[0][3]))
    bm.faces.new((grid[-1][0], grid[-1][3], grid[-1][2], grid[-1][1]))


def build_btc_emblem(mat_gold):
    """Builds a sculpted, beveled 3D Bitcoin ₿ emblem on both front (+Z) and back (-Z)."""
    bm = bmesh.new()
    for side in (1.0, -1.0):
        z_mid = side * 0.068
        thick = 0.044

        # Main vertical spine of B
        make_beveled_box(bm, 0.092, 0.54, thick, loc=(-0.155, 0.0, z_mid))
        # Left top & bottom serif bars
        make_beveled_box(bm, 0.25, 0.082, thick, loc=(-0.08, 0.23, z_mid))
        make_beveled_box(bm, 0.26, 0.082, thick, loc=(-0.07, -0.23, z_mid))
        # Center crossbar
        make_beveled_box(bm, 0.26, 0.076, thick, loc=(-0.06, 0.012, z_mid))

        # Top bowl arc (centered at x=0.03, y=0.12)
        add_arc_ribbon(bm, 0.035, 0.121, 0.065, 0.150, z_mid, thick, -math.pi * 0.5, math.pi * 0.5, segs=24)
        # Bottom bowl arc (slightly wider classic Bitcoin proportion, centered at x=0.05, y=-0.112)
        add_arc_ribbon(bm, 0.050, -0.110, 0.074, 0.162, z_mid, thick, -math.pi * 0.5, math.pi * 0.5, segs=24)

        # Twin Bitcoin vertical prongs (top & bottom)
        for px in (-0.095, 0.035):
            make_beveled_box(bm, 0.058, 0.125, thick, loc=(px, 0.305, z_mid))
            make_beveled_box(bm, 0.058, 0.125, thick, loc=(px, -0.305, z_mid))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = link_mesh("BtcEmblem", bm, mat_gold)
    set_smooth_with_bevel(obj, bevel_width=0.011, segments=3)
    # Subtle iconic Bitcoin 11-degree tilt
    obj.rotation_euler = (0.0, 0.0, math.radians(-10.0))
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(rotation=True)
    obj.select_set(False)
    return obj


def build_inner_orbit_ring(mat_rim):
    profile = [
        (0.935, 0.042),
        (0.960, 0.064),
        (1.020, 0.064),
        (1.045, 0.042),
        (1.045, -0.042),
        (1.020, -0.064),
        (0.960, -0.064),
        (0.935, -0.042),
    ]
    ring = build_lathe_ring("InnerOrbitRing", profile, mat_rim, steps=96)

    # 4 beveled cardinal diamond indices
    bm = bmesh.new()
    for k in range(4):
        ang = k * (math.pi * 0.5)
        r = 0.99
        loc = (r * math.cos(ang), r * math.sin(ang), 0.0)
        mat = (
            Matrix.Translation(loc)
            @ Matrix.Rotation(ang + math.pi * 0.25, 4, "Z")
            @ Matrix.Diagonal((0.082, 0.082, 0.155, 1.0))
        )
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    markers = link_mesh("OrbitMarkers", bm, mat_rim)
    set_smooth_with_bevel(markers, bevel_width=0.012, segments=2)

    bpy.ops.object.select_all(action="DESELECT")
    ring.select_set(True)
    markers.select_set(True)
    bpy.context.view_layer.objects.active = ring
    bpy.ops.object.join()
    ring.name = "InnerOrbitRing"
    return ring


def build_outer_fluted_ring(mat_gold):
    profile = [
        (1.115, 0.062),
        (1.150, 0.092),
        (1.235, 0.092),
        (1.275, 0.060),
        (1.275, -0.060),
        (1.235, -0.092),
        (1.150, -0.092),
        (1.115, -0.062),
    ]
    ring = build_lathe_ring("OuterRing", profile, mat_gold, steps=96)

    # 36 radial watch-bezel flutes around the outer perimeter
    bm = bmesh.new()
    flutes = 36
    for i in range(flutes):
        ang = (2.0 * math.pi * i) / flutes
        r = 1.272
        loc = (r * math.cos(ang), r * math.sin(ang), 0.0)
        mat = Matrix.Translation(loc) @ Matrix.Rotation(ang, 4, "Z") @ Matrix.Diagonal((0.042, 0.046, 0.145, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    flute_obj = link_mesh("BezelFlutes", bm, mat_gold)
    set_smooth_with_bevel(flute_obj, bevel_width=0.008, segments=2)

    bpy.ops.object.select_all(action="DESELECT")
    ring.select_set(True)
    flute_obj.select_set(True)
    bpy.context.view_layer.objects.active = ring
    bpy.ops.object.join()
    ring.name = "OuterRing"
    return ring


def build_vault_shards(mat_gold):
    """Builds 8 interlocking curved beveled petals around the outer ring for 3D shatter choreography."""
    shards = []
    count = 8
    arc_span = (2.0 * math.pi / count) * 0.78
    for i in range(count):
        center_ang = (2.0 * math.pi * i) / count
        bm = bmesh.new()
        add_arc_ribbon(
            bm,
            0.0,
            0.0,
            1.33,
            1.47,
            0.0,
            0.105,
            center_ang - arc_span * 0.5,
            center_ang + arc_span * 0.5,
            segs=14,
        )
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        shard = link_mesh(f"VaultShard_{i}", bm, mat_gold)
        set_smooth_with_bevel(shard, bevel_width=0.012, segments=2)
        shards.append(shard)
    return shards


def render_preview(preview_path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.04, 0.05, 0.06, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    # Camera angled slightly to show bevel depth
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 65
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (1.15, -1.05, 4.6)
    direction = Vector((0, 0, 0)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    # 3-point luxury jewelry studio lighting
    lights = [
        ("KeyLight", "AREA", (3.2, 2.4, 4.2), 260, (1.0, 0.93, 0.78), 3.0),
        ("RimLight", "AREA", (-3.5, -1.8, 2.8), 180, (0.78, 0.88, 1.0), 2.5),
        ("FillLight", "AREA", (0.0, -3.4, 3.2), 110, (1.0, 0.90, 0.72), 3.5),
    ]
    for lname, ltype, loc, energy, color, size in lights:
        ld = bpy.data.lights.new(lname, type=ltype)
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = preview_path
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    if not extra:
        raise SystemExit("Usage: blender --background --python tools/build_medallion.py -- <out.glb> [preview.png]")

    out_glb = os.path.abspath(extra[0])
    preview_png = os.path.abspath(extra[1]) if len(extra) > 1 else None
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)

    clear_scene()

    # MYC15 / my.cora Champagne Gold PBR materials
    mat_gold = make_pbr_material("Mat_PrimaryMetal", (0.85, 0.72, 0.45), metallic=0.96, roughness=0.20)
    mat_core = make_pbr_material("Mat_SatinCore", (0.62, 0.51, 0.30), metallic=0.90, roughness=0.34)
    mat_rim = make_pbr_material("Mat_AccentRim", (0.94, 0.85, 0.64), metallic=1.0, roughness=0.12)

    build_coin_core(mat_core, mat_rim)
    build_btc_emblem(mat_gold)
    build_inner_orbit_ring(mat_rim)
    build_outer_fluted_ring(mat_gold)
    build_vault_shards(mat_gold)

    # Export clean binary GLB (keep coin facing +Z with B upright on +Y in Three.js camera space)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_materials="EXPORT",
        export_normals=True,
        export_yup=False,
    )
    print(f"Exported sculpted medallion GLB -> {out_glb} ({os.path.getsize(out_glb)} bytes)")

    if preview_png:
        os.makedirs(os.path.dirname(preview_png), exist_ok=True)
        render_preview(preview_png)
        print(f"Rendered Blender preview -> {preview_png}")


if __name__ == "__main__":
    main()
