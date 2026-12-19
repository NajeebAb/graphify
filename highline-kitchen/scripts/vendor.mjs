// Copies the Three.js files the site needs from node_modules into public/vendor.
import { cpSync, mkdirSync } from 'node:fs';
const src = 'node_modules/three';
mkdirSync('public/vendor/addons/controls', { recursive: true });
mkdirSync('public/vendor/addons/environments', { recursive: true });
cpSync(`${src}/build/three.module.min.js`, 'public/vendor/three.module.min.js');
cpSync(`${src}/examples/jsm/controls/OrbitControls.js`, 'public/vendor/addons/controls/OrbitControls.js');
cpSync(`${src}/examples/jsm/environments/RoomEnvironment.js`, 'public/vendor/addons/environments/RoomEnvironment.js');
console.log('vendored three', JSON.parse((await import('node:fs')).readFileSync(`${src}/package.json`)).version);
