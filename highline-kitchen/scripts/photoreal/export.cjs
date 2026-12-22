// Exports the site's own apartment (real cabinet geometry, sizes and materials) as GLB for Blender.
// see also scene.py
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'); const SITE = path.resolve(process.env.SITE || '../..');
const root = SITE + '/node_modules/three/examples/jsm/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('C', m.text()));
  await p.route('**/x/**', (r) => { const f = root + new URL(r.request().url()).pathname.replace('/x/', ''); r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f, 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.min.js'") }); });
  const fs2 = SITE + '/public/js/3d/';
  await p.route('**/js/3d/{furnish,decor}.js', (r) => { const f = fs2 + new URL(r.request().url()).pathname.split('/').pop(); let t = fs.readFileSync(f, 'utf8'), names = []; t = t.replace(/^export function (\w+)\((parent|g|group|zg)\b/gm, (m, n, a) => { names.push(n); return `function __${n}(${a}`; });
    t = names.reduce((q, n) => q, t) + '\n' + names.map((n) => `export function ${n}(p, ...a) { const w = a[0]?.isObject3D ? a[0] : null, b = new Set(); p.traverse((o) => b.add(o)); w?.traverse((o) => b.add(o)); const r = __${n}(p, ...a); const i = (globalThis.__tag = (globalThis.__tag || 0) + 1); for (const q of [p, w]) q?.traverse((o) => { if (!b.has(o) && !o.userData.tag) o.userData.tag = '${n}' + i; }); return r; }`).join('\n'); r.fulfill({ contentType: 'text/javascript', body: t }); });
  await p.goto('http://localhost:8888/catalog');
  const res = await p.evaluate(async () => {
    const THREE = await import('/vendor/three.module.min.js'), { GLTFExporter } = await import('/x/exporters/GLTFExporter.js');
    const { homePlan, homeDesigns, HOME } = await import('/js/3d/homeplan.js'), { createPalette, texturesSettled } = await import('/js/3d/kit.js'), { buildApartment } = await import('/js/3d/apartment.js');
    const D = homeDesigns(null), plan = homePlan(D);
    // daylight like a real new-build: a wide glazed opening by the dining table and one in the dressing room
    const front = plan.walls.find((w) => w.id === 'front'); front.openings = front.openings.map((o) => (o.kind !== 'window' ? o : { ...o, from: o.from - (o.from < 5 ? 0.75 : 0.35), to: o.to + (o.from < 5 ? 0.75 : 0.35), y0: 0.06, y1: 2.45 }));
    const pal = { kitchen: createPalette(D.kitchen, { fake: true }), living: createPalette(D.tv, { fake: true }), closet: createPalette(D.wardrobe, { fake: true }) };
    const apt = buildApartment(plan, pal); await texturesSettled();
    for (const [z, P] of Object.entries(pal)) { P.applyLight({ eve: 1, lamps: 1 }, { real: false }); for (const [k, m] of Object.entries(P)) { if (m?.isMaterial && !m.name) m.name = `${z}.${k}`; } if (P._fm) for (const [k, m] of Object.entries(P._fm)) for (const [i, x] of (Array.isArray(m) ? m : [m]).entries()) if (x?.isMaterial && !x.name) x.name = `${z}.fm.${k}${Array.isArray(m) ? i : ''}`; }
    const drop = /aoFade|aoBlob|toeGlow|scallop|pool|\.glow|\.sky/, gone = [], named = {}; let n = 0;
    for (const w of apt.outer) { w.full.visible = true; w.stub.parent.remove(w.stub); } for (const o of apt.dollHidden) o.visible = true;
    apt.group.updateMatrixWorld(true);
    apt.group.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (drop.test(m.name) || (m.isMeshBasicMaterial)) { gone.push(o); return; } if (!m.name) { const c = m.color?.getHexString(); m.name = `x.${c}${m.map ? '.map' + m.map.repeat.x.toFixed(1) : ''}${m.emissiveIntensity > 0.1 && m.emissive?.getHex() ? '.em' : ''}`; } o.name = `${o.userData.tag || 'x'}#${n++}`; o.userData = {}; named[m.name] = (named[m.name] || 0) + 1; });
    gone.forEach((o) => o.parent.remove(o));
    const glb = await new GLTFExporter().parseAsync(apt.group, { binary: true, onlyVisible: false, maxTextureSize: 1024 }); let s = ''; const u = new Uint8Array(glb); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { glb: btoa(s), named, plan: JSON.stringify({ size: plan.size, walls: plan.walls, lamps: apt.lamps, strips: apt.strips.map((q) => ({ ...q, pos: q.pos.toArray() })), zones: plan.zones.map((z) => ({ id: z.id, x0: z.x0, x1: z.x1, ox: z.ox, stand: z.stand, sofa: z.spec.sofa, tv: z.spec.tv, island: z.spec.island, pendants: z.spec.pendants, plant: z.spec.plant, windowX: z.spec.windowX, runs: z.spec.runs })) }) };
  });
  fs.writeFileSync('home.glb', Buffer.from(res.glb, 'base64')); fs.writeFileSync('plan.json', res.plan); console.log((fs.statSync('home.glb').size / 1e6).toFixed(1), 'MB', Object.keys(res.named).length, 'materials'); console.log(Object.entries(res.named).map(([k, v]) => k + ':' + v).join('  '));
  await b.close();
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
