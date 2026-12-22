// Exports each preset of the designer (6 kitchens, 4 TV units) exactly as the studio builds it: styles/<id>.glb + styles/<id>.json for style.py.
// SITE=<site folder> URL=<running dev server> node export-styles.cjs [id ...]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SITE = path.resolve(process.env.SITE || '../..'), URL_ = process.env.URL || 'http://localhost:8888', root = SITE + '/node_modules/three/examples/jsm/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('C', m.text()));
  await p.route('**/x/**', (r) => { const f = root + new URL(r.request().url()).pathname.replace('/x/', ''); r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f, 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.min.js'") }); });
  // every prop-building function leaves its name on what it builds, so the scene script can find and rebuild it
  await p.route('**/js/3d/{furnish,decor,tvunit}.js', (r) => {
    let t = fs.readFileSync(SITE + '/public/js/3d/' + new URL(r.request().url()).pathname.split('/').pop(), 'utf8'); const names = [];
    t = t.replace(/^(export )?function (\w+)\((parent|g|group)\b/gm, (m, ex, n, a) => { names.push([ex || '', n]); return `function __${n}(${a}`; });
    r.fulfill({ contentType: 'text/javascript', body: t + '\n' + names.map(([ex, n]) => `${ex}function ${n}(p, ...a) { const b = new Set(); p.traverse((o) => b.add(o)); const r = __${n}(p, ...a); const i = (globalThis.__tag = (globalThis.__tag || 0) + 1); p.traverse((o) => { if (!b.has(o) && !o.userData.tag) o.userData.tag = '${n}' + i; }); return r; }`).join('\n') });
  });
  await p.goto(URL_ + '/catalog'); fs.mkdirSync('styles', { recursive: true });
  const all = await p.evaluate(async () => { const { STYLES, TVSTYLES } = await import('/js/designs.js'); return [...Object.keys(STYLES), ...Object.keys(TVSTYLES).map((k) => 'tv-' + k)]; });
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : all) {
    const res = await p.evaluate(async (id) => {
      const THREE = await import('/vendor/three.module.min.js'), { GLTFExporter } = await import('/x/exporters/GLTFExporter.js');
      const { resolveDesign, CABINETS, WALLS, STYLES } = await import('/js/designs.js'), { createPalette, texturesSettled } = await import('/js/3d/kit.js'), { buildRun, H, sumW } = await import('/js/3d/builders.js');
      const { layoutSpec, tvSpec } = await import('/js/3d/layout.js'), { buildTvRun } = await import('/js/3d/tvunit.js'), { buildRoom } = await import('/js/3d/room.js'), { pendant, linearPendant } = await import('/js/3d/decor.js');
      globalThis.__tag = 0; const tv = id.startsWith('tv-'), D = resolveDesign(tv ? { type: 'tv', tvstyle: id.slice(3) } : { style: id }), P = createPalette(D, { fake: true }), spec = tv ? tvSpec(D) : layoutSpec(D);
      const named = (f, n) => (...a) => { const m = f(...a); m.name = n; return m; }; P.counterMat = named(P.counterMat, 'counter'); P.floorMat = named(P.floorMat, 'floor');
      const g = new THREE.Group(); g.add(buildRoom(P, { windowX: spec.windowX, artZ: 'artZ' in spec ? spec.artZ : 4.1 }));
      const strips = [], stools = [], lamps = [];
      for (const run of spec.runs) {
        const r = tv ? buildTvRun(run, P, D, spec.tv) : buildRun(run, P), q = r.group; q.position.set(...run.pos); q.rotation.y = run.rotY; q.updateMatrixWorld(true); g.add(q);
        const at = (x, y, z) => q.localToWorld(new THREE.Vector3(x, y, z)).toArray();
        for (const [a, c] of r.strips) strips.push({ len: c - a, pos: at((a + c) / 2, r.stripY ?? H.wallBottom - 0.014, r.stripZ ?? 0.3), turn: run.rotY });
        if (!tv) { const L = r.L, seat = run.island || run.peninsula, z0 = seat ? -(run.island ? 0.38 : 0.32) : 0;
          strips.push({ toe: true, len: L - 0.04, pos: at(L / 2, 0.02, 0.535), turn: run.rotY }); if (seat) strips.push({ toe: true, len: L - 0.04, pos: at(L / 2, 0.02, -0.02), turn: run.rotY });
          if (seat) { const n = L > 2.2 ? 3 : 2; for (let i = 0; i < n; i++) stools.push({ pos: at(L * (i + 0.5) / n, 0, z0 - 0.1), turn: run.rotY + Math.PI }); } }
      }
      if (spec.pendants) { const { line, a, len } = spec.pendants, type = P.st.pendant, at = (f) => (line === 'x' ? [a[0] + len * f, a[1]] : [a[0], a[1] + len * f]);
        if (type === 'linear') { const [x, z] = at(0.5); linearPendant(g, P, x, z, len * 0.7, H.ceil, line === 'x' ? 0 : Math.PI / 2); }
        else for (let i = 0; i < 3; i++) { const [x, z] = at((i + 0.5) / 3); pendant(g, P, type, x, z, H.ceil); lamps.push({ type, pos: [x, H.ceil - 0.85, z] }); } }
      await texturesSettled(); P.applyLight({ eve: 1, lamps: 1 }, { real: false });
      const name = (o, pre) => { for (const [k, m] of Object.entries(o)) for (const [i, x] of (Array.isArray(m) ? m : [m]).entries()) if (x?.isMaterial && !x.name) x.name = pre + k + (Array.isArray(m) ? i : ''); }; name(P, 'p.'); if (P.tvm) name(P.tvm, 'tv.');
      const drop = /aoFade|aoBlob|toeGlow|scallop|pool|glow$|\.sky/, gone = []; let n = 0; const seen = {};
      g.updateMatrixWorld(true);
      g.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (drop.test(m.name) || m.isMeshBasicMaterial) { gone.push(o); return; }
        if (!m.name) m.name = `x.${m.color?.getHexString()}${m.map ? '.map' : ''}`; o.name = `${o.userData.tag || 'x'}#${n++}`; o.userData = {}; seen[m.name] = (seen[m.name] || 0) + 1; });
      gone.forEach((o) => o.parent.remove(o));
      const glb = await new GLTFExporter().parseAsync(g, { binary: true, onlyVisible: false, maxTextureSize: 64 }); let s = ''; const u = new Uint8Array(glb); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      const st = P.st;
      return { glb: btoa(s), seen, meta: { id, design: D, color: CABINETS[D.cabinet].color, wood: !!CABINETS[D.cabinet].wood, img: CABINETS[D.cabinet].img, wall: WALLS[D.wall].color, style: { ...st }, runs: spec.runs, view: spec.views.overview, windowX: spec.windowX, plant: spec.plant, tv: spec.tv, sofa: spec.sofa, strips, stools, lamps } };
    }, id);
    fs.writeFileSync(`styles/${id}.glb`, Buffer.from(res.glb, 'base64')); fs.writeFileSync(`styles/${id}.json`, JSON.stringify(res.meta));
    console.log(id, (fs.statSync(`styles/${id}.glb`).size / 1e6).toFixed(1), 'MB', Object.entries(res.seen).map(([k, v]) => k + ':' + v).join(' '));
  }
  await b.close();
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
