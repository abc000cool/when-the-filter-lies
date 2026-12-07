// One continuous 3D world for "When the Filter Lies" — scroll-driven camera long-take.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const X = V3(1, 0, 0), Y = V3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const win = (s, a, b, f = 0.5) => sm((s - a) / f) * sm((b - s) / f);
const lerp = (a, b, t) => a + (b - a) * t;

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  r.addColorStop(0.6, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function textSprite(str, { size = 40, color = '#9fb4c8', h = 2 } = {}) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const font = `500 ${size}px "IBM Plex Mono", monospace`;
  g.font = font; const w = Math.ceil(g.measureText(str).width) + 24;
  c.width = w; c.height = Math.ceil(size * 1.6);
  const g2 = c.getContext('2d'); g2.font = font; g2.fillStyle = color;
  g2.textBaseline = 'middle'; g2.fillText(str, 12, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 1 });
  const sp = new THREE.Sprite(m); sp.scale.set(h * c.width / c.height, h, 1);
  return sp;
}

function orbitPos(r, inc, node, a, out) {
  out.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  out.applyAxisAngle(X, inc); out.applyAxisAngle(Y, node);
  return out;
}
function orbitLine(r, inc, node, color, opacity, n = 220) {
  const pos = new Float32Array((n + 1) * 3); const v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { orbitPos(r, inc, node, i / n * Math.PI * 2, v); pos.set([v.x, v.y, v.z], i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  return new THREE.Line(geo, mat);
}
function updateOrbitLine(line, r, inc, node) {
  const at = line.geometry.attributes.position; const n = at.count - 1; const v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { orbitPos(r, inc, node, i / n * Math.PI * 2, v); at.setXYZ(i, v.x, v.y, v.z); }
  at.needsUpdate = true;
}

export function init(container, opts = {}) {
  const accentHex = opts.accent || '#4DE3FF';
  const accent = new THREE.Color(accentHex);
  const warn = new THREE.Color('#ff5a3c');
  const fuel = new THREE.Color('#ffb45a');
  const speed = opts.orbitSpeed ?? 1;
  const reduced = opts.motion === 'static' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const copies = [...document.querySelectorAll('[data-fl-copy]')];

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no gl');
  } catch (e) {
    container.style.background = 'radial-gradient(120% 90% at 50% 10%, #0b1226 0%, #05070f 60%)';
    copies.forEach(el => { el.style.opacity = 1; });
    return { dispose() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8));
  renderer.setClearColor(0x05070f, 1);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05070f, 0.0022);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 4000);
  const tGlow = glowTex();

  // ---------- stars ----------
  const starN = 3600; const sPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(lerp(500, 1500, Math.random()));
    sPos.set([v.x, v.y, v.z], i * 3);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ map: tGlow, color: 0xcfe0ff, size: 3.2, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(stars);

  // ---------- Earth ----------
  const earth = new THREE.Group(); scene.add(earth);
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { rim: { value: accent } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 rim; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),2.4); vec3 c=vec3(0.014,0.028,0.062)+rim*f*0.9; gl_FragColor=vec4(c,1.0); }'
  });
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), earthMat));
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(10.03, 28, 18)),
    new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
  earth.add(wire);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(11.6, 48, 32), new THREE.ShaderMaterial({
    uniforms: { rim: { value: accent } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 rim; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),3.0); gl_FragColor=vec4(rim*f,f*0.7); }'
  }));
  earth.add(atmo);
  const band = new THREE.Mesh(new THREE.TorusGeometry(10.45, 0.1, 8, 128),
    new THREE.MeshBasicMaterial({ color: warn, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  band.rotation.x = Math.PI / 2; earth.add(band);

  // ---------- satellites + orbits ----------
  function makeSat(col) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.9), new THREE.MeshBasicMaterial({ color: 0x141e2e }));
    g.add(body);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 })));
    [-1, 1].forEach(s => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.6), new THREE.MeshBasicMaterial({ color: 0x0c1524 }));
      p.position.x = s * 1.15; g.add(p);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.45 })).translateX(s * 1.15));
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, color: col, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(3.4); g.add(glow);
    return g;
  }
  const formGrp = new THREE.Group(); scene.add(formGrp);
  const R1 = 16, INC1 = 0.42;
  const orb1 = orbitLine(R1, INC1, 0, accent, 0.5);
  const orb2 = orbitLine(R1 + 0.35, INC1, 0.06, 0xffffff, 0.3);
  const sat1 = makeSat(accent), sat2 = makeSat(0xdfe8ff);
  formGrp.add(orb1, orb2, sat1, sat2);

  // ---------- ghost / estimate (scene 3) ----------
  const ghostGrp = new THREE.Group(); scene.add(ghostGrp);
  const ghost = makeSat(warn); ghost.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity *= 0.4; } });
  const ell = new THREE.Group();
  ell.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: warn, wireframe: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })));
  ell.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: warn, transparent: true, opacity: 0.06, depthWrite: false })));
  ell.scale.set(2.8, 1.5, 2.0);
  const linkGeo = new THREE.BufferGeometry(); linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const link = new THREE.Line(linkGeo, new THREE.LineBasicMaterial({ color: warn, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, color: fuel, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  puff.scale.setScalar(1.6);
  ghostGrp.add(ghost, ell, link, puff);

  // ---------- thread cloud (scenes 4-5) ----------
  function threadCloud(count, color, seedInc) {
    const segN = 48; const pos = new Float32Array(count * segN * 2 * 3); let k = 0; const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const r = lerp(14, 34, Math.random()), inc = seedInc + (Math.random() - 0.5) * 1.6, node = Math.random() * Math.PI * 2;
      let prev = orbitPos(r, inc, node, 0, new THREE.Vector3());
      for (let j = 1; j <= segN; j++) {
        orbitPos(r, inc, node, j / segN * Math.PI * 2, v);
        pos.set([prev.x, prev.y, prev.z, v.x, v.y, v.z], k); k += 6; prev.copy(v);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  const threads = threadCloud(240, accent.clone().multiplyScalar(0.55), 0.4);
  const redThreads = threadCloud(60, warn, 0.9);
  scene.add(threads, redThreads);

  // ---------- sim grid (scene 4) ----------
  const gridN = 27;
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.7, 1.7),
    new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), gridN);
  const cellCenter = V3(-18, 6, -8); const dummy = new THREE.Object3D();
  scene.add(cells);

  // ---------- chart zone (scenes 6-7) at x=140 ----------
  const chart = new THREE.Group(); chart.position.set(128, 0, -6); scene.add(chart);
  { // axes + floor grid
    const gpos = [];
    for (let i = 0; i <= 8; i++) { gpos.push(i * 3, 0, 0, i * 3, 0, 10); }
    for (let j = 0; j <= 5; j++) { gpos.push(0, 0, j * 2, 24, 0, j * 2); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
    chart.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x2a3a55, transparent: true, opacity: 0.55 })));
    const ax = new THREE.BufferGeometry(); ax.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 15, 0, 0, 0, 0, 24, 0, 0], 3));
    chart.add(new THREE.LineSegments(ax, new THREE.LineBasicMaterial({ color: 0x516a8a, transparent: true, opacity: 0.9 })));
  }
  const CN = 64; const wrongPts = new Float32Array(CN * 3), rightPts = new Float32Array(CN * 3);
  for (let i = 0; i < CN; i++) {
    const x = i / (CN - 1) * 24, wig = Math.sin(i * 0.7) * 0.18;
    wrongPts.set([x, 12.5 - x * 0.38 + wig, 0], i * 3);
    rightPts.set([x, 3.2 + x * 0.4 + wig * 0.6, 0], i * 3);
  }
  const curveGeo = new THREE.BufferGeometry();
  curveGeo.setAttribute('position', new THREE.BufferAttribute(wrongPts.slice(), 3));
  const curveMat = new THREE.LineBasicMaterial({ color: warn, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const curve = new THREE.Line(curveGeo, curveMat); chart.add(curve);
  const curveGlow = new THREE.Points(curveGeo, new THREE.PointsMaterial({ map: tGlow, color: warn, size: 1.1, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  chart.add(curveGlow);
  const labY = textSprite('Δv COST', { color: '#8fa6c0', h: 1.5 }); labY.position.set(-2.2, 15.5, 0); chart.add(labY);
  const labX = textSprite('SENSOR ERROR →', { color: '#8fa6c0', h: 1.4 }); labX.position.set(14, -1.6, 0); chart.add(labX);
  const labOver = textSprite('10,000× OVERCONFIDENT', { color: '#ff5a3c', h: 1.9 }); labOver.position.set(12, 17.5, 0); labOver.material.opacity = 0; chart.add(labOver);
  const labFix = textSprite('CONSISTENCY  8,559 → 4.5', { color: accentHex, h: 1.9 }); labFix.position.set(12, 17.5, 0); labFix.material.opacity = 0; chart.add(labFix);
  // twist ellipsoid pair (filter shrinks, truth grows)
  const twist = new THREE.Group(); twist.position.set(151, 6, 6); scene.add(twist);
  const fEll = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const tErr = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: warn, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const truthDot = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  truthDot.scale.setScalar(1.2); twist.add(fEll, tErr, truthDot);

  // ---------- two currencies (scene 8) at x=240 ----------
  const cur = new THREE.Group(); cur.position.set(240, 3, 0); scene.add(cur);
  const lqrC = V3(-7, 0, 0), mpcC = V3(7, 0, 0);
  [lqrC, mpcC].forEach(c => {
    const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, color: 0x8fb6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    n.scale.setScalar(2.2); n.position.copy(c); cur.add(n);
  });
  const lqrSat = makeSat(fuel), mpcSat = makeSat(accent); cur.add(lqrSat, mpcSat);
  const TRN = 90; const trailPos = new Float32Array(TRN * 3);
  const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: fuel, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  cur.add(trail);
  const errSph = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: warn, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  cur.add(errSph);
  const labLQR = textSprite('LQR · PAYS IN FUEL', { color: '#ffb45a', h: 1.5 }); labLQR.position.set(-7, 7.4, 0); cur.add(labLQR);
  const labMPC = textSprite('MPC · PAYS IN ACCURACY', { color: accentHex, h: 1.5 }); labMPC.position.set(7, 7.4, 0); cur.add(labMPC);

  // ---------- knee curve (scene 9) at x=330 ----------
  const knee = new THREE.Group(); knee.position.set(319, -1, -4); scene.add(knee);
  {
    const gpos = [];
    for (let i = 0; i <= 7; i++) gpos.push(i * 3.2, 0, 0, i * 3.2, 0, 8);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
    knee.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x2a3a55, transparent: true, opacity: 0.5 })));
  }
  const KN = 64; const kPts = new Float32Array(KN * 3);
  for (let i = 0; i < KN; i++) { const x = i / (KN - 1) * 22; kPts.set([x, 2.0 + 9.5 * Math.exp(-x / 3.4), 0], i * 3); }
  const kGeo = new THREE.BufferGeometry(); kGeo.setAttribute('position', new THREE.BufferAttribute(kPts, 3));
  const kCurve = new THREE.Line(kGeo, new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  knee.add(kCurve);
  const kneeX = 8, kneeY = 2.0 + 9.5 * Math.exp(-kneeX / 3.4);
  const kMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  kMark.scale.setScalar(2.4); kMark.position.set(kneeX, kneeY, 0); knee.add(kMark);
  const kRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  kRing.position.copy(kMark.position); knee.add(kRing);
  const labKnee = textSprite('3 to 10 cm GPS', { color: accentHex, h: 1.6 }); labKnee.position.set(kneeX + 4.4, kneeY + 1.6, 0); knee.add(labKnee);
  const labKX = textSprite('SENSOR ACCURACY →', { color: '#8fa6c0', h: 1.3 }); labKX.position.set(12, -1.4, 0); knee.add(labKX);

  // ---------- fade registry ----------
  function mats(root) { const a = []; root.traverse(o => { if (o.material) { o.material.transparent = true; if (o.material.userData.b === undefined) o.material.userData.b = o.material.opacity; a.push(o.material); } }); return a; }
  const F = {
    form: { root: formGrp, m: mats(formGrp) }, ghost: { root: ghostGrp, m: mats(ghostGrp) },
    chart: { root: chart, m: mats(chart) }, twist: { root: twist, m: mats(twist) },
    cur: { root: cur, m: mats(cur) }, knee: { root: knee, m: mats(knee) },
  };
  // labels get custom handling: pull them out of chart fade base by storing base 1
  function setF(e, k) { e.m.forEach(m => m.opacity = m.userData.b * k); e.root.visible = k > 0.015; }

  // ---------- counters ----------
  const counters = [...document.querySelectorAll('[data-count]')].map(el => ({ el, t: +el.dataset.count, max: 0 }));

  // ---------- camera keyframes ----------
  const keys = [
    () => ({ p: V3(0, 3, 30), l: V3(0, 1, 0) }),
    () => ({ p: V3(0, 19, 62), l: V3(0, 0, 0) }),
    () => { const sp = sat1.position; return { p: sp.clone().add(V3(3.2, 1.8, 7)), l: sp.clone().lerp(ghost.position, 0.5) }; },
    () => ({ p: V3(-26, 26, 108), l: V3(-16, 5, -10) }),
    () => ({ p: V3(28, 11, 64), l: V3(4, 1, -4) }),
    () => ({ p: V3(140, 10, 44), l: V3(140, 7, -4) }),
    () => ({ p: V3(154, 13, 36), l: V3(140, 7, -4) }),
    () => ({ p: V3(240, 6, 34), l: V3(240, 4, 0) }),
    () => ({ p: V3(330, 7, 32), l: V3(330, 5, -2) }),
    () => ({ p: V3(16, 8, 52), l: V3(0, 0, 0) }),
  ];

  // ---------- state ----------
  let sTarget = 0, s = 0, raf = 0, t0 = performance.now(), running = true;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  let lastDrift = -1;

  function onScroll() {
    const vh = innerHeight || 1;
    sTarget = clamp(scrollY / vh, 0, 9);
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  function resize() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (reduced) renderOnce();
  }
  addEventListener('resize', resize);

  function fadeCopy() {
    const vh = innerHeight;
    copies.forEach(el => {
      const r = el.getBoundingClientRect();
      const c = r.top + r.height / 2 - vh / 2;
      const d = Math.abs(c) / (vh * 0.58);
      el.style.opacity = clamp(1 - d * d, 0, 1).toFixed(3);
      el.style.transform = `translateY(${(-c * 0.07).toFixed(1)}px)`;
    });
  }

  function update(t) {
    const tt = t * 0.001;
    s += (sTarget - s) * 0.07;
    // --- formation ---
    const drift = sm((s - 0.7) / 1.5);
    if (Math.abs(drift - lastDrift) > 0.004) {
      updateOrbitLine(orb2, R1 + 0.35, INC1 + drift * 0.38, 0.06 + drift * 0.9);
      lastDrift = drift;
    }
    const a1 = tt * 0.10 * speed + 1.15;
    orbitPos(R1, INC1, 0, a1, sat1.position);
    orbitPos(R1 + 0.35, INC1 + drift * 0.38, 0.06 + drift * 0.9, a1 + 0.22, sat2.position);
    sat1.lookAt(0, 0, 0); sat2.lookAt(0, 0, 0);
    setF(F.form, Math.max(win(s, -1, 3.6, 0.7), sm((s - 8.1) / 0.7)));
    band.material.opacity = win(s, 0.35, 2.4, 0.55) * 0.8 * (0.75 + 0.25 * Math.sin(tt * 2));
    wire.material.opacity = 0.05 + win(s, 0.3, 2.5) * 0.05;

    // --- ghost / estimate ---
    const vG = win(s, 1.35, 2.95, 0.45);
    ghost.position.copy(sat1.position).add(tmpA.set(Math.sin(tt * 0.7) * 1.6 + 2.2, Math.cos(tt * 0.5) * 0.8, Math.sin(tt * 0.4) * 1.2));
    ell.position.copy(ghost.position);
    ell.rotation.y = tt * 0.2;
    const lp = link.geometry.attributes.position;
    lp.setXYZ(0, sat1.position.x, sat1.position.y, sat1.position.z);
    lp.setXYZ(1, ghost.position.x, ghost.position.y, ghost.position.z);
    lp.needsUpdate = true;
    const flick = Math.max(0, Math.sin(tt * 11) - 0.55) * 2.2;
    puff.position.copy(sat1.position).addScaledVector(tmpB.copy(ghost.position).sub(sat1.position).normalize(), -0.9);
    puff.material.userData.b = 0.85 * flick;
    setF(F.ghost, vG);

    // --- threads / grid ---
    const vT = win(s, 2.45, 5.75, 0.6);
    threads.material.opacity = vT * 0.16; threads.visible = vT > 0.01;
    threads.rotation.y = tt * 0.02;
    const vR = win(s, 3.65, 5.9, 0.5);
    const dis = sm((s - 4.2) / 1.2);
    redThreads.material.opacity = vR * 0.3 * (1 - dis * 0.5) * (0.7 + 0.3 * Math.sin(tt * 6));
    redThreads.visible = vR > 0.01;
    redThreads.scale.setScalar(1 + dis * 0.55);
    redThreads.rotation.y = -tt * 0.03 - dis * 0.4;
    const vC = win(s, 2.85, 4.75, 0.5);
    cells.material.opacity = vC * 0.65; cells.visible = vC > 0.01;
    const pop = sm((s - 2.9) / 1.0);
    for (let i = 0; i < gridN; i++) {
      const ix = i % 3, iy = (i / 3 | 0) % 3, iz = (i / 9 | 0);
      const p = clamp(pop * 1.8 - i / gridN * 0.8, 0, 1);
      dummy.position.set(cellCenter.x + (ix - 1) * 3.1, cellCenter.y + (iy - 1) * 3.1, cellCenter.z + (iz - 1) * 3.1);
      dummy.scale.setScalar(Math.max(0.001, sm(p)));
      dummy.rotation.set(0, tt * 0.1, 0);
      dummy.updateMatrix(); cells.setMatrixAt(i, dummy.matrix);
    }
    cells.instanceMatrix.needsUpdate = cells.visible;

    // --- chart ---
    const vCh = win(s, 4.45, 7.45, 0.55);
    setF(F.chart, vCh);
    const rise = sm((s - 4.55) / 0.85);
    chart.scale.y = Math.max(0.001, rise);
    const fixT = sm((s - 5.75) / 0.9);
    const cp = curveGeo.attributes.position;
    for (let i = 0; i < CN; i++) {
      cp.setY(i, lerp(wrongPts[i * 3 + 1], rightPts[i * 3 + 1], fixT));
    }
    cp.needsUpdate = true;
    curveGeo.setDrawRange(0, Math.max(2, Math.floor(CN * sm(rise * 1.3))));
    curveMat.color.copy(warn).lerp(accent, fixT);
    curveGlow.material.color.copy(curveMat.color);
    curveMat.userData.b = 0.95; curveGlow.material.userData.b = 0.5;
    labOver.material.opacity = vCh * win(s, 5.0, 6.0, 0.35) * (0.6 + 0.4 * Math.sin(tt * 9));
    labFix.material.opacity = vCh * sm((s - 6.15) / 0.5);
    // twist pair
    const vTw = win(s, 4.85, 6.9, 0.45);
    setF(F.twist, vTw);
    const shrink = sm((s - 5.0) / 0.9);
    const fScale = lerp(lerp(1, 0.06, shrink), 1.05, fixT);
    fEll.scale.setScalar(Math.max(0.02, fScale) * (1 + 0.04 * Math.sin(tt * 3)));
    const eScale = lerp(lerp(0.5, 1.7, shrink), 1.0, fixT);
    tErr.scale.setScalar(eScale);
    tErr.material.opacity = tErr.material.userData.b = 0.3 * (1 - fixT * 0.85);
    truthDot.material.userData.b = 0.9;
    // glitch near s=5.5
    const gl = win(s, 5.25, 5.85, 0.22) * (Math.random() > 0.7 ? 1 : 0.15);

    // --- currencies ---
    const vCu = win(s, 6.45, 8.35, 0.5);
    setF(F.cur, vCu);
    const la = tt * 0.55 * speed;
    lqrSat.position.set(lqrC.x + Math.cos(la) * 4.2, Math.sin(la * 1.7) * 0.5, Math.sin(la) * 4.2);
    mpcSat.position.set(mpcC.x + Math.cos(la * 0.8 + 1) * 4.4 + Math.sin(tt * 0.9) * 0.8, Math.cos(la * 1.1) * 0.7, Math.sin(la * 0.8 + 1) * 4.4);
    lqrSat.scale.setScalar(0.7); mpcSat.scale.setScalar(0.7);
    const tp = trailGeo.attributes.position;
    for (let i = TRN - 1; i > 0; i--) tp.setXYZ(i, tp.getX(i - 1), tp.getY(i - 1), tp.getZ(i - 1));
    tp.setXYZ(0, lqrSat.position.x, lqrSat.position.y, lqrSat.position.z);
    tp.needsUpdate = true;
    trail.material.userData.b = 0.85;
    const pulse = (tt * 0.16) % 1;
    errSph.position.copy(mpcSat.position);
    errSph.scale.setScalar(0.6 + pulse * 2.4);
    errSph.material.opacity = errSph.material.userData.b = 0.35 * (1 - pulse);

    // --- knee ---
    const vK = win(s, 7.45, 9.2, 0.5);
    setF(F.knee, vK);
    kGeo.setDrawRange(0, Math.max(2, Math.floor(KN * sm((s - 7.5) / 0.8))));
    const kp = 0.7 + 0.3 * Math.sin(tt * 2.4);
    kMark.material.opacity = kMark.material.userData.b = 0.95 * kp;
    kRing.scale.setScalar(1 + ((tt * 0.5) % 1) * 2.2);
    kRing.material.opacity = kRing.material.userData.b = 0.5 * (1 - ((tt * 0.5) % 1));
    kRing.lookAt(camera.position);

    // --- counters ---
    const cw = sm((s - 2.95) / 1.0);
    counters.forEach(c => {
      c.max = Math.max(c.max, cw);
      const v = Math.round(c.t * sm(c.max));
      const str = v.toLocaleString('en-US');
      if (c.el.textContent !== str) c.el.textContent = str;
    });

    // --- camera ---
    const i = Math.min(Math.floor(s), 8), f = sm(s - i);
    const A = keys[i](), B = keys[i + 1]();
    tmpA.copy(A.p).lerp(B.p, f); tmpB.copy(A.l).lerp(B.l, f);
    // idle sway + glitch
    tmpA.x += Math.sin(tt * 0.31) * 0.35 + (Math.random() - 0.5) * gl * 0.8;
    tmpA.y += Math.cos(tt * 0.23) * 0.3 + (Math.random() - 0.5) * gl * 0.8;
    camera.position.copy(tmpA);
    camera.lookAt(tmpB);
    stars.position.copy(camera.position);
    stars.rotation.y = tt * 0.004;

    fadeCopy();
    renderer.render(scene, camera);
  }

  function loop(t) { if (!running) return; raf = requestAnimationFrame(loop); update(t); }

  function renderOnce() {
    // static hero frame
    orbitPos(R1, INC1, 0, 1.15, sat1.position);
    orbitPos(R1 + 0.35, INC1, 0.06, 1.37, sat2.position);
    setF(F.form, 1);
    camera.position.set(0, 3, 30); camera.lookAt(0, 1, 0);
    stars.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  resize();
  if (reduced) {
    copies.forEach(el => { el.style.opacity = 1; });
    counters.forEach(c => c.el.textContent = c.t.toLocaleString('en-US'));
    renderOnce();
  } else {
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      else if (!running) { running = true; raf = requestAnimationFrame(loop); }
    });
  }

  return {
    dispose() {
      running = false; cancelAnimationFrame(raf);
      removeEventListener('scroll', onScroll); removeEventListener('resize', resize);
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}
