"""Run from the Unreal Editor Python environment with the adjacent FBX."""
from pathlib import Path
import unreal

source = Path(__file__).resolve().with_name("DynastyArena.fbx")
folder = "/Game/SportsDynasty"
asset = folder + "/" + source.stem
if not source.is_file():
    raise FileNotFoundError(source)
if unreal.EditorAssetLibrary.does_asset_exist(asset):
    raise RuntimeError("Asset already exists: " + asset)

options = unreal.FbxImportUI()
options.set_editor_property("automated_import_should_detect_type", False)
options.set_editor_property("mesh_type_to_import", unreal.FBXImportType.FBXIT_STATIC_MESH)
options.set_editor_property("import_as_skeletal", False)
options.set_editor_property("import_materials", True)
options.set_editor_property("import_textures", False)
mesh = options.get_editor_property("static_mesh_import_data")
mesh.set_editor_property("combine_meshes", True)
mesh.set_editor_property("auto_generate_collision", False)
task = unreal.AssetImportTask()
for key, value in dict(filename=str(source), destination_path=folder,
                       destination_name=source.stem, automated=True, save=True,
                       replace_existing=False, options=options).items():
    task.set_editor_property(key, value)
unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
paths = task.get_editor_property("imported_object_paths")
if not paths or not isinstance(unreal.load_asset(asset), unreal.StaticMesh):
    raise RuntimeError("Check FBX import log. Imported objects: " + str(paths))
unreal.log("Sports Dynasty arena ready: " + asset)
