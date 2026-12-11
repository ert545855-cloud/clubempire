import { writeFile } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createAthlete } from '../src/rig.js';
// Exporter uses FileReader for binary buffers; Node equivalent.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = x;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(x).toString('base64');
      this.onloadend?.();
    });
  }
};
const mesh = createAthlete();
const glb = await new GLTFExporter().parseAsync(mesh, { binary: true, onlyVisible: false });
await writeFile('assets/athlete-rig.glb', Buffer.from(glb));
