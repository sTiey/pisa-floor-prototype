# Pisa's whole products for the app (Tai 2026-12-11: the single door, the window), as public/pisa-products/*.glb.
# Built by the company's recipe (the spe-product-blender skill), never modelled here:
#   python -I "%USERPROFILE%\.claude\skills\spe-product-blender\scripts\build.py" door.json door.blend   ({"product": "single-door"})
#   python -I "...\build.py" win1.json win1.blend                                                          ({"product": "window", "props": {"w_length": 80.0}})
# then, each:
#   blender -b door.blend --python scripts/pisa-product-glb.py -- public/pisa-products/door.glb
# Every visible mesh as built (the door's foot centred at the origin; the window's frame foot 0.399 m up), Draco,
# its materials named for their Pisa colour ("สีPisa·<code>", "·ปัด" the accent) for render/pisaRailBuild.ts.
# Lighter for a phone (Tai 2026-12-11: the door was 6.5 MB, 441k triangles, 80% of it six copies of the KN-037
# picket at 58k each): copies with the same shape share one mesh (the file keeps it once), and a part over
# DENSE triangles is welded and decimated to DECIMATE of them (only in this copy; the build is untouched).
import bpy, sys
args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
DENSE, DECIMATE = 20000, float(args[1]) if len(args) > 1 else 0.25
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.visible_get()]
def tris(me): return sum(len(p.vertices) - 2 for p in me.polygons)
def sig(me): return (len(me.vertices), len(me.polygons), tuple(round(c, 5) for v in me.vertices[:8] for c in v.co), tuple(m.name if m else '' for m in me.materials))
groups = {}
for o in meshes: groups.setdefault(sig(o.data), []).append(o)
for objs in groups.values():
    user, me = objs[0], objs[0].data
    if tris(me) <= DENSE: continue
    if me.users > 1:  # shared already in the build: a copy of its own to decimate, the rest take it below
        user.data = me = me.copy()
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = user
    user.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = user.modifiers.new('lighter', 'DECIMATE')
    m.ratio = DECIMATE
    before = tris(me)
    bpy.ops.object.modifier_apply(modifier=m.name)
    print('DECIMATED', me.name, before, '->', tris(user.data))
# then the copies take the first one's mesh
for objs in groups.values():
    for o in objs[1:]: o.data = objs[0].data
for o in meshes:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', export_apply=True, export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=6, export_materials='EXPORT', export_texcoords=False, export_image_format='NONE', export_cameras=False, export_lights=False)
print('EXPORTED', out)
