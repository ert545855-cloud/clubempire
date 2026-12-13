#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
npm install --no-save --package-lock=false @capacitor/core@8.0.0 @capacitor/cli@8.0.0 @capacitor/android@8.0.0
npm run build
cp index.html style.css ui.css dynasty-mobile.css manifest.webmanifest sw.js dist/
cp -R src assets dist/
npx --no-install cap add android
npx --no-install cap sync android
# Club Empire is a landscape game: lock the Android activity to landscape (either side).
python3 - <<'PY'
from pathlib import Path
m=Path('android/app/src/main/AndroidManifest.xml')
x=m.read_text()
if 'screenOrientation' not in x:
    x=x.replace('<activity','<activity android:screenOrientation="unspecified"',1)
    m.write_text(x)
PY
python3 - <<'PY'
from pathlib import Path
import subprocess
import shutil
res=Path('android/app/src/main/res')
if shutil.which('convert') and shutil.which('identify'):
    for p in res.glob('mipmap-*/*.png'):
        if p.stem not in ('ic_launcher','ic_launcher_round','ic_launcher_foreground'):
            continue
        size=subprocess.check_output(['identify','-format','%wx%h',str(p)],text=True)
        subprocess.run(['convert','-background','#101923','assets/crest.svg','-resize',size,'-gravity','center','-extent',size,str(p)],check=True)
    for p in res.glob('mipmap-anydpi-v26/ic_launcher*.xml'):
        p.unlink()
PY
python3 - <<'PY'
from pathlib import Path
p=Path('android/app/build.gradle')
s=p.read_text().replace('versionCode 1','versionCode 53').replace('versionName "1.0"','versionName "0.5.3"')
p.write_text(s)
PY
cd android
chmod +x gradlew
./gradlew --no-daemon assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk ../SPORTS-DYNASTY-OFFLINE.apk
