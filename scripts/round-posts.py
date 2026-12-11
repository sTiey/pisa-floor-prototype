# -*- coding: utf-8 -*-
"""
Round the posts' corners in the app's copies of Pisa's post files (Tai 2026-12-11: "ปรับแก้โมเดลเสาให้มีมุมที่มน
ให้สามารถรับแสง rimlight ได้"): a square tube's four standing corners and the edge round its top get a 4 mm
round, as a real tube has, so the steel's rim lights (render/steel.ts) run a line down each corner. The base
plate and its pattern are left as they are. Pisa's own files are never touched: run on public/rail only
(scripts/sync-rail-system.mjs runs it after copying).

    blender -b --factory-startup --python scripts/round-posts.py -- <post.glb> [...]
"""
import bmesh
import bpy
import math
import sys

RADIUS = 0.004  # m: a 76 mm tube with a 2 mm wall rounds about twice its wall
SEGMENTS = 3
SHARP = math.radians(60)
NEAR = 0.0015  # m: how close to the tube's outline an edge must run to be one of its corners

for path in sys.argv[sys.argv.index("--") + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    rounded = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        me = o.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # the file splits its points at every sharp edge
        W = o.matrix_world
        z = lambda v: (W @ v.co).z
        zs = [z(v) for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        # the tube's outline: its points in the upper half (a plain tube has points at its ends only)
        mid = [W @ v.co for v in bm.verts if z(v) > (z0 + z1) / 2]
        x0, x1 = min(p.x for p in mid), max(p.x for p in mid)
        y0, y1 = min(p.y for p in mid), max(p.y for p in mid)

        def on_corner(v):
            p = W @ v.co
            return min(abs(p.x - x0), abs(p.x - x1)) < NEAR and min(abs(p.y - y0), abs(p.y - y1)) < NEAR

        def on_top_rim(v):
            p = W @ v.co
            return z1 - p.z < NEAR and (min(abs(p.x - x0), abs(p.x - x1)) < NEAR or min(abs(p.y - y0), abs(p.y - y1)) < NEAR)

        edges = []
        for e in bm.edges:
            if not e.is_manifold or e.calc_face_angle(0) < SHARP:
                continue
            a, b = e.verts
            standing = on_corner(a) and on_corner(b) and abs(z(a) - z(b)) > 0.02
            if standing or (on_top_rim(a) and on_top_rim(b)):
                edges.append(e)
        if not edges:  # a file's other parts (a base plate kept as its own object): as they are
            bm.free()
            continue
        rounded += len(edges)
        res = bmesh.ops.bevel(bm, geom=edges, offset=RADIUS, offset_type='OFFSET', segments=SEGMENTS, profile=0.5, affect='EDGES', clamp_overlap=True)
        rounds = set(res['faces'])
        # the file's own normals go (they were for the sharp corners); everything shades by angle as Blender
        # would, then the rounds smooth across and sharp where they meet the flat faces (an angle alone made
        # the whole face shade round with them, a tube read as a pipe)
        if me.has_custom_normals:
            bpy.context.view_layer.objects.active = o
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            fs = e.link_faces
            inside = [f in rounds for f in fs]
            if len(fs) == 2 and inside[0] != inside[1]:
                e.smooth = False
            elif len(fs) == 2 and not any(inside):
                e.smooth = e.calc_face_angle(0) < math.radians(30)
            else:
                e.smooth = True
        bm.to_mesh(me)
        bm.free()
        print(f"{path}: {o.name} rounded {len(edges)} edges")
    if not rounded:
        raise SystemExit(f"{path}: no tube corners found")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True)
