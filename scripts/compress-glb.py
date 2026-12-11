# -*- coding: utf-8 -*-
"""
Draco-compress big parts in the app's copies of Pisa's files (public/rail): the oval picket KN-75DLE is 13 MB a
file, too much for a phone. Same parts, same material names (the accent faces stay accent), the points stored
compressed. Pisa's own files are never touched (scripts/sync-rail-system.mjs runs it on the copies).

    blender -b --factory-startup --python scripts/compress-glb.py -- <part.glb> [...]
"""
import bpy
import os
import sys

for path in sys.argv[sys.argv.index("--") + 1:]:
    before = os.path.getsize(path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=False, export_apply=True,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=16, export_draco_normal_quantization=12, export_draco_texcoord_quantization=10,
    )
    print(f"{path}: {before // 1024} KB -> {os.path.getsize(path) // 1024} KB")
