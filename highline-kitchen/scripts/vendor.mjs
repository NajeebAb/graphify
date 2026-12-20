// Copies the Three.js files the site needs (and their relative imports) into public/vendor.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
const src = 'node_modules/three';
const entry = ['controls/OrbitControls.js', 'environments/RoomEnvironment.js', 'geometries/RoundedBoxGeometry.js',
  'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js', 'postprocessing/GTAOPass.js', 'postprocessing/OutputPass.js',
  'postprocessing/UnrealBloomPass.js', 'lights/RectAreaLightUniformsLib.js'];
rmSync('public/vendor', { recursive: true, force: true });
mkdirSync('public/vendor/addons', { recursive: true });
cpSync(`${src}/build/three.module.min.js`, 'public/vendor/three.module.min.js');
const seen = new Set(), queue = [...entry];
while (queue.length) {
  const rel = normalize(queue.shift());
  if (seen.has(rel)) continue; seen.add(rel);
  const from = join(src, 'examples/jsm', rel), to = join('public/vendor/addons', rel);
  // Point bare 'three' imports at the vendored build, so no import map is needed (older Safari lacks them).
  const code = readFileSync(from, 'utf8');
  mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, code.replace(/from\s+'three'/g, "from '/vendor/three.module.min.js'"));
  for (const m of code.matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) queue.push(join(dirname(rel), m[1]));
}
console.log('vendored three', JSON.parse(readFileSync(`${src}/package.json`)).version, [...seen].join(', '));
