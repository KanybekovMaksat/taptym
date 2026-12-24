// The opening film: one WebGL stage behind the page, driven by scroll and by the visitor's hand.
// Units are millimetres, the table is z = 0, the camera looks down on it.
import * as T from '/vendor/three.module.min.js';
import { pla, loft, face, makeBead, pearlMat, studio, rand } from '/bead3d.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ss = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const PAPER = ['#ff8fb8', '#ffc72c', '#2447e8', '#fff4e3'], N = 38, GAP = 7.02;

// ---------- a bracelet: a stiff bead and a loop of pearls that trails behind it ----------
class Loop {
  constructor(dir, color, scene) {
    this.dir = dir; this.R = (N * 4 + 14) / (2 * Math.PI) + 0.35;
    const st = Math.asin(8.95 / this.R), near = this.R * (1 - Math.cos(st)) - 0.15;
    this.rest = Array.from({ length: N }, (_, i) => { const a = (dir > 0 ? 0 : Math.PI) + st + (2 * Math.PI - 2 * st) * i / (N - 1), w = 1 + 0.014 * Math.sin(a * 3 + 1); return [-dir * (this.R - near) + this.R * w * Math.cos(a), this.R * w * Math.sin(a)]; });
    this.p = this.rest.map((r) => [...r]); this.o = this.rest.map((r) => [...r]);
    this.b = { x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0 };
    this.mesh = new T.InstancedMesh(new T.SphereGeometry(2, 36, 24), pearlMat(color), N); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.ends = new T.InstancedMesh(new T.CylinderGeometry(0.42, 0.42, 4.02, 12), new T.MeshBasicMaterial({ color: color === 'white' ? '#9b8375' : '#000' }), N); this.ends.frustumCulled = false;
    const C = new T.Color(); if (color === 'white') for (let i = 0; i < N; i++) this.mesh.setColorAt(i, C.setHSL(0.03 + rand(i + 50) * 0.08, 0.3, 0.955 + rand(i + 9) * 0.045));
    scene.add(this.mesh, this.ends);
  }
  world(x, y) { const [u, v] = rot(x, y, this.b.a); return [u + this.b.x, v + this.b.y]; }
  jump() { this.p = this.rest.map(([x, y]) => this.world(x, y)); this.o = this.p.map((r) => [...r]); }
  step(damp) {
    const { p, o, rest } = this;
    for (let i = 0; i < N; i++) { const [gx, gy] = this.world(rest[i][0], rest[i][1]), vx = (p[i][0] - o[i][0]) * damp, vy = (p[i][1] - o[i][1]) * damp; o[i][0] = p[i][0]; o[i][1] = p[i][1]; p[i][0] += vx + (gx - p[i][0]) * 0.021; p[i][1] += vy + (gy - p[i][1]) * 0.021; }
    const A = this.world(0, this.dir * 7), B = this.world(0, -this.dir * 7);
    const pin = (q, c, d) => { const x = q[0] - c[0], y = q[1] - c[1], l = Math.hypot(x, y) || 1, k = (l - d) / l; q[0] -= x * k; q[1] -= y * k; };
    for (let n = 0; n < 5; n++) {
      pin(p[0], A, 1.95); pin(p[N - 1], B, 1.95);
      for (let i = 1; i < N; i++) { const a = p[i - 1], b = p[i], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1, k = (l - 4) / l * 0.5; a[0] += x * k; a[1] += y * k; b[0] -= x * k; b[1] -= y * k; }
    }
  }
  kick(x, y, f) { for (let i = 0; i < N; i++) { const dx = this.p[i][0] - x, dy = this.p[i][1] - y, d = Math.hypot(dx, dy) || 1, k = f * Math.exp(-d / 34); this.o[i][0] -= dx / d * k; this.o[i][1] -= dy / d * k; } }
  draw() {
    const M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 0, 1), one = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i < N; i++) { const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(N - 1, i + 1)], k = 0.965 + rand(i) * 0.055; q.setFromAxisAngle(up, Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2); v.set(this.p[i][0], this.p[i][1], 2 * k); this.mesh.setMatrixAt(i, M.compose(v, q, one.set(k, k, k))); this.ends.setMatrixAt(i, M.compose(v, q, one.set(1, k * 0.985, 1))); }
    this.mesh.instanceMatrix.needsUpdate = this.ends.instanceMatrix.needsUpdate = true;
  }
}

// ---------- the printed base from the real STL, with soft edges ----------
async function baseGeometry() {
  const d = new DataView(await (await fetch('/model/base-l.stl')).arrayBuffer()), n = d.getUint32(80, true), pos = new Float32Array(n * 9), fn = [], at = new Map();
  for (let t = 0; t < n; t++) {
    const v = []; for (let k = 0; k < 3; k++) { const o = 84 + t * 50 + 12 + k * 12; v.push(new T.Vector3(d.getFloat32(o, true), d.getFloat32(o + 4, true), d.getFloat32(o + 8, true))); v[k].toArray(pos, t * 9 + k * 3); }
    fn.push(v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]))); v.forEach((q) => { const key = `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)}`; (at.get(key) ?? at.set(key, []).get(key)).push(t); q.key = key; });
    fn[t].keys = v.map((q) => q.key); fn[t].dir = fn[t].clone().normalize();
  }
  const nor = new Float32Array(n * 9), s = new T.Vector3();
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { s.set(0, 0, 0); for (const u of at.get(fn[t].keys[k])) if (fn[u].dir.dot(fn[t].dir) > 0.72) s.add(fn[u]); s.normalize().toArray(nor, t * 9 + k * 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); return g;
}
const slab = (w, h, r) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };

// ---------- what the phone shows ----------
function screens(photo) {
  const W = 540, H = 1118, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const D = (s, w = 700) => `${w} ${s}px Unbounded, sans-serif`, X = (s, w = 400) => `${w} ${s}px Onest, sans-serif`;
  const lines = (t, x, y, lh) => t.split('\n').forEach((l, i) => c.fillText(l, x, y + i * lh));
  const V = [
    () => { c.fillStyle = '#fff4e3'; c.fillRect(0, 0, W, H); if (photo.complete && photo.naturalWidth) { const h = 430, s = Math.max(W / photo.naturalWidth, h / photo.naturalHeight); c.save(); c.beginPath(); c.rect(0, 0, W, h); c.clip(); c.drawImage(photo, (W - photo.naturalWidth * s) / 2, (h - photo.naturalHeight * s) / 2, photo.naturalWidth * s, photo.naturalHeight * s); c.restore(); }
      c.fillStyle = '#22101a'; c.font = D(48); lines('Прочитай,\nкогда скучно', 42, 520, 56); c.font = X(32); lines('Я сейчас тоже думаю\nо тебе. Вечером идём\nесть лагман.', 42, 660, 46); },
    (k) => { c.fillStyle = '#f03a2e'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = X(36, 600); c.fillText('Мы вместе', 42, 250); c.font = D(196); c.save(); c.translate(30, 470); c.scale(0.92, 1); c.fillText(String(Math.round(365 * k)), 0, 0); c.restore(); c.font = D(50); c.fillText('дней', 42, 560); c.fillStyle = '#ffffff40'; c.fillRect(42, 640, W - 84, 14); c.fillStyle = '#fff'; c.fillRect(42, 640, (W - 84) * k, 14); },
    () => { c.fillStyle = '#ffc72c'; c.fillRect(0, 0, W, H); c.fillStyle = '#22101a'; c.beginPath(); c.arc(W / 2, 330, 118, 0, 7); c.fill(); c.fillStyle = '#ffc72c'; c.beginPath(); c.arc(W / 2, 290, 42, 0, 7); c.fill(); c.beginPath(); c.arc(W / 2, 424, 76, Math.PI, 0); c.fill(); c.fillStyle = '#22101a'; c.textAlign = 'center'; c.font = D(46); c.fillText('Ваше имя', W / 2, 540); c.font = X(32); c.fillText('Профиль, портфолио, сайт', W / 2, 596); c.beginPath(); c.roundRect(110, 660, W - 220, 88, 26); c.fill(); c.fillStyle = '#ffc72c'; c.font = X(32, 600); c.fillText('Открыть', W / 2, 715); c.textAlign = 'left'; },
    (k, t) => { c.fillStyle = '#2447e8'; c.fillRect(0, 0, W, H); c.fillStyle = '#ff8fb8'; c.beginPath(); c.roundRect(60, 170, W - 120, W - 120, 40); c.fill(); c.fillStyle = '#fff4e3'; for (let i = 0; i < 9; i++) { const h = 50 + 150 * Math.abs(Math.sin(t * (2.1 + rand(i) * 2.4) + i * 1.3)); c.beginPath(); c.roundRect(104 + i * 38, 380 - h / 2, 22, h, 11); c.fill(); } c.fillStyle = '#fff'; c.font = D(46); c.fillText('Ваша песня', 60, 680); c.fillStyle = '#ffffff55'; c.beginPath(); c.roundRect(60, 730, W - 120, 10, 5); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(60, 730, (W - 120) * (0.15 + (t * 0.03) % 0.8), 10, 5); c.fill(); },
  ];
  const buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bc = buf.getContext('2d');
  return { cv, draw(step, k, t, prev, on) { // k: how far the new view has slid in
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (k < 1) { V[prev](1, t); bc.drawImage(cv, 0, 0); V[step](k, t); const img = document.createElement('canvas'); img.width = W; img.height = H; img.getContext('2d').drawImage(cv, 0, 0); const e = 1 - (1 - k) ** 4; c.drawImage(buf, 0, -H * e * 0.3); c.drawImage(img, 0, H * (1 - e)); } else V[step](1, t);
    if (on < 1) { c.fillStyle = `rgba(16,8,14,${1 - on})`; c.fillRect(0, 0, W, H); }
    c.fillStyle = '#0a0609'; c.beginPath(); c.roundRect(W / 2 - 74, 26, 148, 42, 21); c.fill();
  } };
}

export async function film({ canvas, words, acts, labels, beads, fall, hooks }) {
  const phoneSized = () => innerWidth < 761, small = phoneSized();
  const rd = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); let dpr = Math.min(devicePixelRatio, small ? 1.75 : 2);
  rd.setPixelRatio(dpr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.VSMShadowMap; rd.toneMapping = T.NeutralToneMapping; rd.toneMappingExposure = 1.13;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 5, 1400); cam.up.set(0, 0, 1);
  const envs = PAPER.map((c) => studio(rd, c)); sc.environment = envs[0]; sc.environmentIntensity = 0.62;
  const sun = new T.DirectionalLight('#fff1dc', 2.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -105, right: 105, top: 105, bottom: -105, near: 10, far: 420 }); sun.shadow.radius = 3; sun.shadow.blurSamples = small ? 8 : 14; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.16; sc.add(sun, sun.target);
  const floor = new T.Mesh(new T.PlaneGeometry(2000, 2000), new T.ShadowMaterial({ opacity: 0.36, color: '#3a0718' })); floor.receiveShadow = true; sc.add(floor);

  // cast
  const Lb = beads['p-heart-L'], Rb = beads['p-heart-R'], WHITE = '#f4f4f2', RED = '#e5322d';
  const L = new Loop(1, 'black', sc), R = new Loop(-1, 'white', sc), gL = new T.Group(), gR = makeBead(Rb, WHITE, RED), whole = makeBead(Lb, WHITE, RED); sc.add(gL, gR); gL.add(whole);
  const parts = new T.Group(); gL.add(parts); parts.visible = false;
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const base = new T.Mesh(await baseGeometry(), pla({ color: WHITE })), lid = new T.Group(), tag = new T.Group(), mags = [];
  const up = [[0, 5.2]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2, z = 5.1 + 0.9 * Math.sin(a); if (z > 5.21) up.push([0.9 * (1 - Math.cos(a)), z]); } up.push([0.92, 6]);
  lid.add(new T.Mesh(loft(14, [[0, 4.6], [0, 5.2]], false), pla({ color: WHITE })), new T.Mesh(loft(14, up, true), pla({ map: face(Lb, WHITE, RED) }))); const under = new T.Mesh(new T.ShapeGeometry(slab(14, 14, 2.2), 12), pla({ color: '#d9d6d2' })); under.rotation.x = Math.PI; under.position.z = 4.6; lid.add(under);
  const film_ = new T.Mesh(new T.CylinderGeometry(5, 5, 0.18, 72), new T.MeshPhysicalMaterial({ color: '#7a3a0c', roughness: 0.35, clearcoat: 0.6 })); film_.rotation.x = Math.PI / 2; tag.add(film_);
  const copper = new T.MeshStandardMaterial({ color: '#ffa04a', metalness: 1, roughness: 0.2, envMapIntensity: 1.7 }); for (let i = 0; i < 10; i++) { const m = new T.Mesh(new T.TorusGeometry(2.1 + i * 0.29, 0.09, 8, 90), copper); m.position.z = 0.1; tag.add(m); }
  const chip = new T.Mesh(new T.BoxGeometry(1.5, 1.5, 0.35), new T.MeshPhysicalMaterial({ color: '#15121a', roughness: 0.2, clearcoat: 1 })); chip.position.z = 0.25; tag.add(chip);
  const chrome = new T.MeshStandardMaterial({ color: '#e6e6ec', metalness: 1, roughness: 0.12, envMapIntensity: 1.7 });
  for (const y of [3.3, -3.3]) { const m = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 2, 48), chrome); m.rotation.z = Math.PI / 2; m.userData.y = y; mags.push(m); parts.add(m); }
  parts.add(base, lid, tag); shade(gL); shade(gR);

  // phone
  const photo = new Image(); photo.src = '/img/photo/hero-tall.webp'; const scr = screens(photo), stex = new T.CanvasTexture(scr.cv); stex.colorSpace = T.SRGBColorSpace; stex.anisotropy = 8;
  const ph = new T.Group(), shell = new T.Mesh(new T.ExtrudeGeometry(slab(69.4, 145.4, 10.4), { depth: 6, bevelThickness: 0.9, bevelSize: 0.9, bevelSegments: 5, curveSegments: 20 }), new T.MeshPhysicalMaterial({ color: '#2a2230', metalness: 0.8, roughness: 0.26, clearcoat: 0.6, envMapIntensity: 1.3 }));
  const glass = new T.Mesh(new T.ShapeGeometry(slab(70.2, 146.2, 10.8), 20), new T.MeshPhysicalMaterial({ color: '#08050a', roughness: 0.08, clearcoat: 1 })); glass.position.z = 6.93;
  const sg = new T.ShapeGeometry(slab(66.4, 142.4, 9), 20), sp = sg.attributes.position, su = sg.attributes.uv; for (let i = 0; i < sp.count; i++) su.setXY(i, sp.getX(i) / 66.4 + 0.5, sp.getY(i) / 142.4 + 0.5);
  const screen = new T.Mesh(sg, new T.MeshBasicMaterial({ map: stex, toneMapped: false })); screen.position.z = 6.98; ph.add(shell, glass, screen); shade(ph); screen.castShadow = false; sc.add(ph); ph.visible = false;

  // rings: the magnet click and the radio field
  const waves = Array.from({ length: 4 }, () => { const m = new T.Mesh(new T.RingGeometry(0.955, 1, 96), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); m.position.z = 0.12; sc.add(m); return m; });
  let click = -9;

  // ---------- layout of the page ----------
  let W = 0, H = 0, tops = [], hs = [], end = 0, asp = 1;
  function measure() { W = innerWidth; H = innerHeight; asp = W / H; tops = acts.map((a) => a.getBoundingClientRect().top + scrollY); hs = acts.map((a) => a.offsetHeight); end = tops[3] + hs[3]; rd.setPixelRatio(dpr); rd.setSize(W, H, false); walls?.(); }
  let walls = null;

  // ---------- pair physics ----------
  const phi = -0.17, home = { x: 0, y: 0 }; let snapped = false, drag = null, born = performance.now(), leave = 0;
  const mateR = (b) => { const [x, y] = rot(GAP * 2, 0, b.a); return { x: b.x + x, y: b.y + y, a: b.a }; }, mateL = (b) => { const [x, y] = rot(-GAP * 2, 0, b.a); return { x: b.x + x, y: b.y + y, a: b.a }; };
  const hl = () => { const [x, y] = rot(-GAP, 0, phi); return { x: home.x + x, y: home.y + y, a: phi }; };
  { const h = hl(); Object.assign(L.b, h, { x: h.x - 78, y: h.y + 26, a: 0.7 }); const r = mateR(h); Object.assign(R.b, r, { x: r.x + 86, y: r.y - 24, a: -1 }); L.jump(); R.jump(); }
  const pull = (b, t, K, z, dt) => { const D = 2 * Math.sqrt(K) * z; b.vx += ((t.x - b.x) * K - b.vx * D) * dt; b.vy += ((t.y - b.y) * K - b.vy * D) * dt; b.va += (turn(t.a - b.a) * K - b.va * D) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; };
  function pairStep(dt, l3) {
    const h = l3 > 0 ? { x: mix(hl().x, 0, l3), y: mix(hl().y, 0, l3), a: mix(phi, -1.05, l3) } : hl(), away = leave > 0.12;
    const want = drag && { x: drag.x - drag.dx, y: drag.y - drag.dy, a: phi + clamp((drag.x - drag.dx - drag.sx) * 0.004, -0.4, 0.4) };
    if (snapped) {
      if (away) { snapped = false; R.b.vx += 60; }
      else {
        const t = !drag ? h : drag.loop === L ? want : mateL(want), far = drag ? Math.hypot(want.x - drag.sx, want.y - drag.sy) : 0;
        if (far > 20) { snapped = false; drag.arm = false; const o = drag.loop === L ? R : L, d = drag.loop === L ? 1 : -1; o.b.vx += 90 * d; o.kick(L.b.x, L.b.y, 0.5); hooks.pulled?.(); }
        else { const s = drag ? { x: mix(h.x, t.x, 0.42), y: mix(h.y, t.y, 0.42), a: t.a } : h; pull(L.b, s, 190, 0.62, dt); Object.assign(R.b, mateR(L.b), { vx: L.b.vx, vy: L.b.vy, va: L.b.va }); return; }
      }
    }
    if (drag) {
      const me = drag.loop, other = me === L ? R : L, mate = me === L ? mateR(me.b) : mateL(me.b), d = Math.hypot(mate.x - other.b.x, mate.y - other.b.y);
      // the magnets let go at 20 mm of pull and catch again only after the hands have really parted
      if (d > 21) drag.arm = true; const near = drag.arm && d < 19; pull(me.b, want, 420, 0.9, dt); pull(other.b, near ? mate : me === L ? mateR(h) : h, near ? 900 / (d + 2) + 120 : 60, near ? 0.6 : 0.8, dt); if (near && d < 0.7) join(); return;
    }
    pull(L.b, h, away ? 120 : 46, 0.8, dt);
    if (away) { const m = mateR(h); pull(R.b, { x: m.x + 150 * leave + 30, y: m.y - 30 * leave, a: m.a - leave }, 60, 0.95, dt); return; }
    const m = mateR(L.b), d = Math.hypot(m.x - R.b.x, m.y - R.b.y); pull(R.b, m, 16 + 2300 / (d + 7), 0.5, dt);
    if (d < 0.9 && Math.abs(turn(m.a - R.b.a)) < 0.25) join();
  }
  function join() { const v = Math.hypot(R.b.vx - L.b.vx, R.b.vy - L.b.vy); snapped = true; const f = clamp(v / 420, 0.25, 0.7); Object.assign(R.b, mateR(L.b)); const m = L.world(GAP, 0); L.kick(m[0], m[1], f * 0.6); R.kick(m[0], m[1], f * 0.6); L.b.va += 1.6 * f; click = performance.now(); hooks.snap?.(f); }

  // ---------- falling beads ----------
  let P = null, world = null, bodies = [], armed = false, joint = null, jb = null, queue = [], held = null;
  async function pile() {
    P = await import('/vendor/cannon-es.js'); world = new P.World({ gravity: new P.Vec3(0, 0, -620) }); world.allowSleep = true; world.solver.iterations = 12; world.defaultContactMaterial.friction = 0.32; world.defaultContactMaterial.restitution = 0.34; world.defaultContactMaterial.contactEquationStiffness = 5e6;
    world.addBody(new P.Body({ type: P.Body.STATIC, shape: new P.Plane() }));
    const ws = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => { const b = new P.Body({ type: P.Body.STATIC, shape: new P.Plane() }); b.quaternion.setFromVectors(new P.Vec3(0, 0, 1), new P.Vec3(x, y, 0)); world.addBody(b); return [b, x, y]; });
    walls = () => { const h = POSE[3]().h, w = h * asp; ws.forEach(([b, x, y]) => { b.position.set(-x * (w - 2), y > 0 ? -(h - (small ? 44 : 25)) : y < 0 ? h - (small ? 18 : 9) : 0, 0); if (!y) b.position.y = 0; }); bodies.forEach((o) => o.b.wakeUp()); };
    jb = new P.Body({ type: P.Body.STATIC, collisionFilterGroup: 0, collisionFilterMask: 0 }); world.addBody(jb);
    bodies = fall.slice(0, small ? 18 : 26).map((d, i) => { const bd = beads[d.sku], g = makeBead(bd, d.body, d.pic, 256); g.visible = false; sc.add(g); const h = bd.side / 2, b = new P.Body({ mass: 1, shape: new P.Box(new P.Vec3(h, h, bd.h / 2)), allowSleep: true, sleepSpeedLimit: 2.5, sleepTimeLimit: 0.6, linearDamping: 0.06, angularDamping: 0.12 }); g.userData.i = i; return { g, b, bd, i, live: false }; }); walls();
  }
  function drop() { const h = POSE[3]().h, w = h * asp; queue = bodies.map((o, i) => ({ o, t: performance.now() + 30 + i * 34 + rand(i) * 60, x: (rand(i * 3.1 + 2) * 2 - 1) * (w - 12), y: mix(-(h - (small ? 54 : 35)), h - (small ? 28 : 19), rand(i * 7.7 + 5)) })); }
  function clearPile() { queue = []; bodies.forEach((o) => { if (o.live) world.removeBody(o.b); o.live = false; o.g.visible = false; }); release(); }
  function release() { if (joint) { world.removeConstraint(joint); joint = null; } held = null; }
  function pileStep(dt) {
    const t = performance.now(); queue = queue.filter((q) => { if (q.t > t) return true; const b = q.o.b; b.position.set(q.x, q.y, 95 + rand(q.x) * 60); b.velocity.set((rand(q.y) - 0.5) * 60, (rand(q.x + 1) - 0.5) * 60, -120); b.angularVelocity.set((rand(q.x + 2) - 0.5) * 12, (rand(q.y + 3) - 0.5) * 12, (rand(q.x + 4) - 0.5) * 8); b.quaternion.setFromEuler((rand(q.y + 6) - 0.5) * 2, (rand(q.x + 7) - 0.5) * 2, rand(q.y + 8) * 6.3); b.wakeUp(); world.addBody(b); q.o.live = q.o.g.visible = true; return false; });
    const n = new P.Vec3(), z = new P.Vec3(0, 0, 1), ax = new P.Vec3();
    for (const o of bodies) if (o.live) { o.b.quaternion.vmult(z, n); if (n.z < 0.985 && o.b.sleepState !== 2 && o.b.position.z < 34) { n.cross(z, ax); if (n.z < -0.9) ax.set(1, 0.3, 0); ax.scale(n.z < 0.4 ? 5200 : 1500, ax); o.b.torque.vadd(ax, o.b.torque); } if (n.z < 0.5 && o.b.sleepState === 2) { o.b.wakeUp(); o.b.velocity.z = 110; } if (o.b.position.z < -5) o.b.position.z = 20; if (o !== held?.o && (n.z < 0.97 || o.b.position.z > o.bd.h / 2 + 1.4) && o.b.velocity.length() < 14 && Math.random() < dt * 2.6) { o.b.wakeUp(); o.b.velocity.set((Math.random() - 0.5) * 95, (Math.random() - 0.5) * 95, 62); } }
    world.step(1 / 60, dt, 4);
    for (const o of bodies) if (o.live) { o.g.quaternion.copy(o.b.interpolatedQuaternion); o.g.position.copy(o.b.interpolatedPosition).add(new T.Vector3(0, 0, -o.bd.h / 2).applyQuaternion(o.g.quaternion)); }
  }

  // ---------- camera ----------
  const wide = () => asp > 1;
  const POSE = [
    () => ({ x: 0, y: wide() ? -7 : -6, z: 2, h: wide() ? Math.max(47, 70 / asp) : 46 / asp, tilt: 0.2, yaw: 0, sx: 0, sy: 0 }),
    () => ({ x: L.b.x, y: L.b.y, z: 9, h: wide() ? 22 : 14.5 / asp, tilt: 1.02, yaw: 1.02, sx: wide() ? 0.24 : 0, sy: wide() ? -0.02 : -0.1 }),
    () => ({ x: wide() ? 26 : 25, y: wide() ? -56 : -48, z: 0, h: wide() ? 71 : 50 / asp, tilt: 0.44, yaw: -0.12, sx: wide() ? 0.36 : 0, sy: wide() ? 0 : -0.16 }),
    () => ({ x: 0, y: 0, z: 0, h: wide() ? 48 : 40 / asp, tilt: 0.13, yaw: 0, sx: 0, sy: 0 }),
  ];
  const look = { x: 0, y: 0 }, soft = { x: 0, y: 0 }, V = new T.Vector3();
  let ys = scrollY, last = 0, raf = 0, step = -1, prev = 0, stepAt = 0, slow = 0, frames = 0, act = 0, acc = 0, shown = false, awake = false, shownAct = -1;
  const seen = labels.map(() => 0);

  function frame(now) {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (scrollY > end - 4) { canvas.style.visibility = 'hidden'; hooks.visible?.(false); return; }
    if (canvas.style.visibility === 'hidden') { canvas.style.visibility = ''; hooks.visible?.(true); ys = scrollY; }
    ys += (scrollY - ys) * (1 - Math.exp(-dt * 9)); if (Math.abs(scrollY - ys) > H * 2.5) ys = scrollY;
    const pr = tops.map((t, i) => clamp((ys - t) / Math.max(1, hs[i] - H))), en = tops.map((t) => clamp(1 - (t - ys) / H)), t2 = ss(en[1], 0, 1), t3 = ss(en[2], 0, 1), t4 = ss(en[3], 0, 1);
    leave = t2; const e = ss(pr[1], 0.02, 0.42) * (1 - ss(pr[1], 0.86, 1)); act = t4 > 0.5 ? 3 : t3 > 0.5 ? 2 : t2 > 0.5 ? 1 : 0; sc.environment = envs[act];

    // each act is a sheet of paper with one giant word; the next sheet slides over the last, the 3D stays on top of both
    const raw = tops.map((t) => clamp(1 - (t - scrollY) / H)); words.forEach((w, i) => { const a = i ? raw[i] : 1, gone = i < 3 && raw[i + 1] >= 1; w.style.visibility = a > 0 && !gone ? 'visible' : 'hidden'; w.style.transform = `translate3d(0,${(1 - a) * 100}%,0)`; });
    if (act !== shownAct) { shownAct = act; hooks.act?.(act); }

    // pair
    if (t4 < 1) { acc = Math.min(acc + dt, 0.05); while (acc > 1 / 120) { pairStep(1 / 120, t3); L.step(0.962); R.step(0.962); acc -= 1 / 120; } const off = t4 * 190; for (const [l, g] of [[L, gL], [R, gR]]) { l.draw(); g.position.set(l.b.x, l.b.y, 0); g.rotation.z = l.b.a; } gL.position.y += off; for (const m of [L.mesh, L.ends]) m.position.y = off; }
    gL.visible = L.mesh.visible = L.ends.visible = t4 < 0.98; gR.visible = R.mesh.visible = R.ends.visible = t2 < 0.99;

    // the bead opens
    whole.visible = e < 0.002; parts.visible = !whole.visible;
    if (parts.visible) { const u = (a, b) => ss(e, a, b), T_ = now / 1000, fl = Math.sin(T_ * 1.3) * 0.35 * e; lid.position.set(-2.5 * u(0, 1), 0, 19.5 * u(0, 1) + fl); lid.rotation.set(0.1 * e, -0.2 * e, 0.12 * e); tag.position.set(-1, 0, 4.1 + 8.4 * u(0.15, 1) + fl * 0.6); tag.rotation.set(0.08 * e, 0, T_ * 0.35 * e); mags.forEach((m, i) => { const k = u(0.2 + i * 0.12, 1); m.position.set(5.4 + 6.4 * k, m.userData.y * (1 + 0.25 * k), 2.1 + 5.2 * Math.sin(k * Math.PI * 0.62) + fl * 0.4); m.rotation.x = k * 2.2; }); }

    // phone
    ph.visible = t3 > 0.02 && t4 < 0.98;
    if (ph.visible) {
      const inn = ss(en[2], 0.35, 1), dip = Math.exp(-(((pr[2] - 0.045) / 0.03) ** 2)); ph.position.set(mix(95, wide() ? 47 : 33, inn) + t4 * 150, mix(-250, wide() ? -84 : -86, inn) + dip * 3 - t4 * 120, mix(70, 13, inn) - dip * 6 + Math.sin(now / 900) * 0.7); ph.rotation.set(mix(-0.5, 0.07, inn), mix(0.4, -0.05, inn), mix(-0.5, 0.13, inn));
      const s = pr[2] < 0.05 ? -1 : Math.min(3, Math.floor((pr[2] - 0.05) / 0.2375)); if (s !== step) { prev = Math.max(0, step); step = s; stepAt = now; hooks.step?.(Math.max(0, s)); }
      const on = step < 0 ? 0 : clamp((now - (prev === 0 && step === 0 ? stepAt : 0)) / 350), k = clamp((now - stepAt) / 620); if (frames % 2 === 0 || k < 1) { scr.draw(Math.max(0, step), prev === step || step < 1 ? (step === 1 ? k : 1) : k, now / 1000, prev, on); stex.needsUpdate = true; }
    }
    const since = (now - click) / 1000, field = t3 > 0.9 && t4 < 0.3 ? 1 - ss(pr[2], 0.9, 1) : 0, m0 = L.world(GAP, 0);
    waves.forEach((w, i) => { if (field > 0) { const u = ((now / 1700 + i / 4) % 1); w.visible = true; w.position.set(L.b.x, L.b.y, 0.12); w.scale.setScalar(8 + u * 46); w.material.opacity = (1 - u) ** 1.6 * 0.75 * field; } else { const u = clamp(since / 0.8 - i * 0.11), v = u > 0 && u < 1 && i < 3; w.visible = v; if (v) { w.position.set(m0[0], m0[1], 0.12); w.scale.setScalar(9 + (1 - (1 - u) ** 3) * 74); w.material.opacity = (1 - u) ** 2 * 0.9; } } });

    // beads
    if (en[2] > 0.1 && !P) pile.busy ??= pile().catch(() => { pile.busy = null; });
    if (world) { if (t4 > 0.42 && !armed) { armed = true; drop(); } if (t4 < 0.08 && armed) { armed = false; clearPile(); hooks.picked?.(null); } if (armed) pileStep(dt); }

    // camera
    soft.x += (look.x - soft.x) * 0.06; soft.y += (look.y - soft.y) * 0.06;
    const A = POSE.map((f) => f()), c = {}; for (const k in A[0]) c[k] = mix(mix(mix(A[0][k], A[1][k], t2), A[2][k], t3), A[3][k], t4);
    c.yaw += (pr[1] - 0.5) * 0.9 * t2 * (1 - t3) + soft.x * 0.09; c.tilt = clamp(c.tilt - soft.y * 0.05, 0.02, 1.4); const kick = since < 0.5 ? Math.exp(-since * 9) * Math.sin(since * 40) * 0.014 : 0;
    const d = c.h * (1 + kick) / Math.tan(cam.fov * Math.PI / 360); cam.aspect = asp; cam.setViewOffset(W, H, -c.sx * W / 2, c.sy * H / 2, W, H);
    cam.position.set(c.x + d * Math.sin(c.tilt) * Math.sin(c.yaw), c.y - d * Math.sin(c.tilt) * Math.cos(c.yaw), c.z + d * Math.cos(c.tilt)); cam.lookAt(c.x, c.y, c.z);
    sun.target.position.set(c.x, c.y, 0); sun.position.set(c.x - 104, c.y + 68, 140); rd.render(sc, cam);

    // labels follow the parts
    const lk = [[lid, 0, 0, 6, 0.3], [tag, 0, 0, 0.3, 0.45], [mags[0], 0, 0, 0, 0.6], [base, 0, -7, 1.6, 0.75]];
    labels.forEach((el, i) => { const [o, x, y, z, at] = lk[i], vis = e > at && t3 < 0.1; if (vis !== !!seen[i]) { seen[i] = vis; el.classList.toggle('on', vis); } if (vis || seen[i] !== 0) { V.set(x, y, z); o.localToWorld(V).project(cam); const sx = (V.x * 0.5 + 0.5) * W; el.classList.toggle('flip', (i === 3 && !small) || sx > W - (small ? 190 : 380)); el.style.transform = `translate3d(${(V.x * 0.5 + 0.5) * W}px,${(-V.y * 0.5 + 0.5) * H}px,0)`; } });

    if (!shown) { shown = true; canvas.classList.add('on'); }
    // drop resolution if the device cannot keep up
    frames++; if (frames > 30 && now - born > 2500) { slow = slow * 0.95 + (dt > 0.026 ? 0.05 : 0); if (slow > 0.6 && dpr > 0.8) { dpr *= 0.8; slow = 0; rd.setPixelRatio(dpr); rd.setSize(W, H, false); } }
    if (awake) kickoff();
  }
  const kickoff = () => { raf ||= requestAnimationFrame(frame); };

  // ---------- the visitor's hand ----------
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 0, 1), -2), hit = new T.Vector3();
  const aim = (e, z = 2) => { ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ndc, cam); plane.constant = -z; return ray.ray.intersectPlane(plane, hit) ? [hit.x, hit.y] : null; };
  const over = ([x, y]) => { let best = null, bd = 6; for (const l of [L, R]) { if (Math.hypot(l.b.x - x, l.b.y - y) < 9) { const s = l === L ? -1 : 1, [u] = rot(x - l.b.x, y - l.b.y, -l.b.a); if (Math.abs(u) < 7.1 || u * s > 0) return l; } for (const p of l.p) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = l; } } } return best; };
  const beadAt = (e) => { ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ndc, cam); const r = ray.intersectObjects(bodies.filter((o) => o.live).map((o) => o.g), true)[0]; if (!r) return null; let g = r.object; while (g.userData.i === undefined) g = g.parent; return { o: bodies[g.userData.i], p: r.point }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (act === 0) { const p = aim(e), l = p && over(p); if (l) { drag = { loop: l, x: p[0], y: p[1], dx: p[0] - l.b.x, dy: p[1] - l.b.y, sx: l.b.x, sy: l.b.y, arm: !snapped }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; } }
    if (act === 3 && world) { const b = beadAt(e); if (b) { const { o, p } = b, off = new P.Vec3(p.x - o.b.position.x, p.y - o.b.position.y, p.z - o.b.position.z), loc = o.b.quaternion.inverse().vmult(off); jb.position.set(p.x, p.y, p.z); joint = new P.PointToPointConstraint(o.b, loc, jb, new P.Vec3(), 900); world.addConstraint(joint); o.b.wakeUp(); held = { o, x: e.clientX, y: e.clientY, far: false, z: p.z }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; } }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { look.x = e.clientX / W * 2 - 1; look.y = e.clientY / H * 2 - 1; }
    if (drag) { const p = aim(e); if (p) [drag.x, drag.y] = p; return; }
    if (held) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 7) held.far = true; if (held.far) { const p = aim(e, 17); if (p) jb.position.set(p[0], p[1], 17); held.o.b.wakeUp(); } return; }
    if (e.target === canvas && e.pointerType === 'mouse') { let c = ''; if (act === 0) { const p = aim(e); if (p && over(p)) c = 'grab'; } else if (act === 3 && beadAt(e)) c = 'grab'; canvas.style.cursor = c; }
  }, { passive: true });
  const up_ = (e) => { drag = null; if (held) { const { o, far } = held; release(); if (!far && e.type === 'pointerup') { o.b.velocity.set(0, 0, 210); o.b.angularVelocity.set(0, 0, 9); hooks.picked?.(o.i); } } canvas.style.cursor = ''; };
  canvas.addEventListener('pointerup', up_); canvas.addEventListener('pointercancel', up_);

  addEventListener('resize', () => { if (small && innerWidth === W && Math.abs(innerHeight - H) < 120) return; measure(); kickoff(); });
  addEventListener('scroll', () => { if (awake && scrollY < end) kickoff(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (!document.hidden) kickoff(); });
  measure(); born = performance.now(); last = born; awake = true; kickoff();
  return {
    toss() { for (const o of bodies) if (o.live) { o.b.wakeUp(); o.b.velocity.set((Math.random() - 0.5) * 150, (Math.random() - 0.5) * 150, 230 + Math.random() * 130); o.b.angularVelocity.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 12); } },
    remeasure: measure, debug: () => ({ act, snapped, live: bodies.filter((o) => o.live).length, dpr, calls: rd.info.render.calls, faceUp: bodies.filter((o) => o.live && new T.Vector3(0, 0, 1).applyQuaternion(o.g.quaternion).z > 0.9).length }),
  };
}
