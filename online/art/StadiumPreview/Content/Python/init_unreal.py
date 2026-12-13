"""Bootstrap only this standalone editor project. Never replace an existing map."""
from pathlib import Path
import runpy
import unreal

ROOT = Path(__file__).resolve().parents[2]
MAP = "/Game/SportsDynasty/Academy"
MODEL = "/Game/SportsDynasty/DynastyArena"


def build():
    project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    if project != ROOT or not (ROOT / "StadiumPreview.uproject").exists():
        return
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if unreal.EditorAssetLibrary.does_asset_exist(MAP):
        levels.load_level(MAP)
        return
    if not unreal.EditorAssetLibrary.does_asset_exist(MODEL):
        runpy.run_path(str(ROOT.parent / "import_unreal.py"))
    model = unreal.load_asset(MODEL)
    if not isinstance(model, unreal.StaticMesh):
        raise RuntimeError("DynastyArena static mesh missing")
    scene = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    view = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    if not levels.new_level(MAP):
        raise RuntimeError("Cannot create " + MAP)
    origin = unreal.Vector(0, 0, 0)
    arena = scene.spawn_actor_from_object(model, origin)
    arena.set_actor_label("Sports Dynasty")
    for yaw, lux in [(32, 5.5), (-148, 2.0)]:
        lamp = scene.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 3000),
                                            unreal.Rotator(roll=0, pitch=-46, yaw=yaw))
        light = lamp.get_component_by_class(unreal.DirectionalLightComponent)
        light.set_mobility(unreal.ComponentMobility.MOVABLE)
        light.set_intensity(lux)
        light.set_cast_shadows(lux > 3)
    scene.spawn_actor_from_class(unreal.SkyAtmosphere, origin)
    for name, xyz in [("Tribun", (0, -2950, 1670)), ("Kale", (2220, -1000, 340)),
                      ("Genel", (3400, -4700, 3750))]:
        pos = unreal.Vector(*xyz)
        aim = unreal.MathLibrary.find_look_at_rotation(pos, origin)
        camera = scene.spawn_actor_from_class(unreal.CameraActor, pos, aim)
        camera.set_actor_label(name)
    view.set_level_viewport_camera_info(pos, aim)
    if not levels.save_current_level():
        raise RuntimeError("Failed to save stadium map")


def on_tick(delta):
    unreal.unregister_slate_post_tick_callback(handle)
    build()


handle = unreal.register_slate_post_tick_callback(on_tick)
