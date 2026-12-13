"""Usage: python package_preview.py out SportsDynasty-UE5.zip"""
import json
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

here = Path(__file__).resolve().parent
project = here / 'StadiumPreview'
source, target = map(Path, sys.argv[1:])
items = [here / p for p in ('README.md', 'import_unreal.py', 'stadium.py', 'package_preview.py',
         'StadiumPreview/StadiumPreview.uproject','StadiumPreview/Config/DefaultEngine.ini',
         'StadiumPreview/Content/Python/init_unreal.py')]
json.loads((project / 'StadiumPreview.uproject').read_text())
assets = [source / ('DynastyArena.' + ext) for ext in ('fbx', 'glb', 'blend')]
for item in items + assets:
    assert item.stat().st_size
    if item.suffix == '.py':
        compile(item.read_bytes(), str(item), 'exec')
with ZipFile(target, 'w', ZIP_DEFLATED) as z:
    for item in items:
        z.write(item, item.relative_to(here))
    for item in assets:
        z.write(item, item.name)
