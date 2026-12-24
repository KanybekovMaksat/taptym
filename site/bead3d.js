// Live 3D of the exact bead that gets printed. Outlines come from beads.json (made by beads.py).
import * as T from '/vendor/three.module.min.js';

const R_CORNER = 2.2, R_TOP = 0.9, CH = 0.5, SEG = 16;

function outline(side, inset) {
  const c = side / 2 - R_CORNER, r = R_CORNER - inset, p = [];
  [[c, c, 0], [-c, c, 1], [-c, -c, 2], [c, -c, 3]].forEach(([x, y, q]) => { for (let i = 0; i <= SEG; i++) { const a = (q + i / SEG) * Math.PI / 2; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } });
  return p;
}
export function loft(side, levels, cap) {
  const n = 4 * (SEG + 1), pos = [], uv = [], idx = [];
  const put = (x, y, z) => { pos.push(x, y, z); uv.push(x / side + 0.5, y / side + 0.5); };
  levels.forEach(([ins, z]) => outline(side, ins).forEach(([x, y]) => put(x, y, z)));
  for (let k = 0; k < levels.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); }
  if (cap) { const z = levels.at(-1)[1], o = pos.length / 3, top = (levels.length - 1) * n; put(0, 0, z); for (let i = 0; i < n; i++) idx.push(o, top + i, top + (i + 1) % n); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const trace = (c, ring) => { ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
export function face(bead, body, pic, S = 1024) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'); c.fillStyle = body; c.fillRect(0, 0, S, S);
  c.setTransform(S / bead.side, 0, 0, -S / bead.side, S / 2, S / 2); c.fillStyle = pic;
  for (const s of bead.shapes) { c.beginPath(); trace(c, s.o); s.h.forEach((h) => trace(c, h)); c.fill('evenodd'); }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Matte PLA: 0.2 mm layer lines on the sides, 0.42 mm toolpaths on the flat top, done in the shader so they stay sharp. */
export function pla(props) {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 0.85, ...props });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm; varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm; varying vec3 vNo;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float flatTop = smoothstep(.97, .995, normalize(vNo).z);
      float fz = vMm.z / .2, fd = (vMm.x + vMm.y) / .594;
      float az = 1. - smoothstep(.25, .75, fwidth(fz)), ad = 1. - smoothstep(.25, .75, fwidth(fd));
      vec3 up = normalize((viewMatrix * vec4(0., 0., 1., 0.)).xyz), dg = normalize((viewMatrix * vec4(.7071, .7071, 0., 0.)).xyz);
      normal = normalize(normal + up * cos(fz * 6.2832) * .2 * az * (1. - flatTop) + dg * cos(fd * 6.2832) * .045 * ad * flatTop);`);
  };
  return m;
}
export function makeBead(bead, body, pic, tex) {
  const g = new T.Group(), cut = bead.h - bead.depth;
  const low = loft(bead.side, [[CH, 0], [0, CH], [0, CH + 0.01], [0, cut]], false);
  const up = [[0, cut]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2, z = bead.h - R_TOP + R_TOP * Math.sin(a); if (z > cut + 0.01) up.push([R_TOP * (1 - Math.cos(a)), z]); }
  up.push([R_TOP + 0.02, bead.h]);
  g.add(new T.Mesh(low, pla({ color: body })), new T.Mesh(loft(bead.side, up, true), pla({ map: face(bead, body, pic, tex) })));
  const foot = new T.Mesh(new T.ShapeGeometry(new T.Shape(outline(bead.side, CH).map(([x, y]) => new T.Vector2(x, y)))), pla({ color: body })); foot.rotation.x = Math.PI; g.add(foot);
  const hole = new T.Mesh(new T.CircleGeometry(0.8, 28), new T.MeshBasicMaterial({ color: '#1a0d12' }));
  for (const s of [1, -1]) { const h = hole.clone(); h.rotation.x = s > 0 ? -Math.PI / 2 : Math.PI / 2; h.position.set(0, s * (bead.side / 2 + 0.01), 1.6); g.add(h); }
  g.traverse((m) => { m.castShadow = true; m.receiveShadow = true; }); return g;
}
export const rand = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
export const pearlMat = (color) => color === 'white'
    ? new T.MeshPhysicalMaterial({ color: '#fff4ec', metalness: 0.5, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.06, iridescence: 0.4, iridescenceIOR: 1.45, iridescenceThicknessRange: [330, 330], envMapIntensity: 2 })
    : new T.MeshPhysicalMaterial({ color: '#0e0a0d', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 });
/** Glass pearls: nacre with a thin-film tint, small differences in size and tone, drilled ends. pts: [x, y, angle of the cord] */
function pearls(pts, color) {
  const g = new T.Group(), n = pts.length, M = new T.Matrix4(), C = new T.Color();
  const mat = pearlMat(color);
  const m = new T.InstancedMesh(new T.SphereGeometry(2, 40, 28), mat, n), ends = new T.InstancedMesh(new T.CylinderGeometry(0.42, 0.42, 4.02, 16), new T.MeshBasicMaterial({ color: color === 'white' ? '#9b8375' : '#000' }), n);
  pts.forEach(([x, y, a], i) => {
    const k = 0.965 + rand(i) * 0.055, q = new T.Quaternion().setFromEuler(new T.Euler(0, 0, a));
    m.setMatrixAt(i, M.compose(new T.Vector3(x, y, 2 * k), q, new T.Vector3(k, k, k)));
    ends.setMatrixAt(i, M.compose(new T.Vector3(x, y, 2 * k), q, new T.Vector3(1, k * 0.985, 1)));
    if (color === 'white') m.setColorAt(i, C.setHSL(0.03 + rand(i + 50) * 0.08, 0.3, 0.955 + rand(i + 9) * 0.045));
  });
  m.castShadow = m.receiveShadow = true; g.add(m, ends); return g;
}
function ring(cx, side, dir, n, color) { // dir: where the bead sits seen from the ring centre, +1 right, -1 left
  const R = (n * 4 + side) / (2 * Math.PI) + 0.35, st = Math.asin((side / 2 + 1.95) / R), near = R * (1 - Math.cos(st)) - 0.15, pts = []; // the first pearl lines up with the hole
  for (let i = 0; i < n; i++) { const a = (dir > 0 ? 0 : Math.PI) + st + (2 * Math.PI - 2 * st) * i / (n - 1), w = 1 + 0.012 * Math.sin(a * 3 + 1); pts.push([cx - dir * (R - near) + R * w * Math.cos(a), R * w * Math.sin(a), a]); }
  return { mesh: pearls(pts, color), R };
}
const tube = (pts, r, mat) => { const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 160, r, 14), mat); m.castShadow = m.receiveShadow = true; return m; };

/** A small studio for reflections: warm paper all round, one big window, one strip light. */
export function studio(rd, tint) {
  const s = new T.Scene(), add = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new T.Mesh(new T.SphereGeometry(40, 32, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { f: { value: new T.Color(tint) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 f;void main(){gl_FragColor=vec4(mix(f*.85,vec3(.78,.74,.76),smoothstep(-.12,.3,p.z)),1.);}' })));
  for (const [x, y] of [[-15, 9], [-11.2, 11.8], [-15, 9]]) add(5.2, 7, x, y, 17, '#fff6e6', 9);
  add(4, 22, 20, -8, 9, '#ffe6ee', 3.2); add(16, 4, 2, -22, 10, '#ffffff', 1.6);
  const p = new T.PMREMGenerator(rd), t = p.fromScene(s, 0.012).texture; p.dispose(); return t;
}

export function viewer(canvas, tint = '#ffc72c') {
  const rd = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); rd.setPixelRatio(Math.min(devicePixelRatio, 2)); rd.shadowMap.enabled = true; rd.shadowMap.type = T.VSMShadowMap;
  rd.toneMapping = T.NeutralToneMapping; rd.toneMappingExposure = 1.13;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 1, 900); cam.up.set(0, 0, 1); sc.environment = studio(rd, tint); sc.environmentIntensity = 0.62;
  const sun = new T.DirectionalLight('#fff1dc', 2.5); sun.position.set(-52, 34, 70); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 220 }); sun.shadow.radius = 2.4; sun.shadow.blurSamples = 14; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.12; sc.add(sun);
  const floor = new T.Mesh(new T.PlaneGeometry(600, 600), new T.ShadowMaterial({ opacity: 0.4, color: '#5a2a00' })); floor.receiveShadow = true; sc.add(floor);
  let grp = new T.Group(), frame = { bead: [0, 0, 24], all: [0, 0, 70] }, zoom = 'bead', cur = null, yaw = -0.28, tilt = 0.72, raf = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw() {
    raf = 0;
    const t = frame[zoom]; if (!cur || calm) cur = [...t]; else cur = cur.map((v, i) => v + (t[i] - v) * 0.16);
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (canvas.width !== Math.round(w * rd.getPixelRatio()) || canvas.height !== Math.round(h * rd.getPixelRatio())) rd.setSize(w, h, false);
    cam.aspect = w / h; const half = Math.tan(cam.fov * Math.PI / 360), d = cur[2] / half / Math.min(1, cam.aspect); cam.updateProjectionMatrix();
    cam.position.set(cur[0] + d * Math.sin(tilt) * Math.sin(yaw), cur[1] - d * Math.sin(tilt) * Math.cos(yaw), d * Math.cos(tilt)); cam.lookAt(cur[0], cur[1], 2);
    rd.render(sc, cam);
    if (cur.some((v, i) => Math.abs(v - t[i]) > 0.02)) kick();
  }
  const kick = () => { raf ||= requestAnimationFrame(draw); };
  let grab = null;
  canvas.addEventListener('pointerdown', (e) => { grab = [e.clientX, e.clientY, yaw, tilt]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!grab) return; yaw = grab[2] - (e.clientX - grab[0]) * 0.008; tilt = Math.min(1.35, Math.max(0.05, grab[3] - (e.clientY - grab[1]) * 0.006)); kick(); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { grab = null; });
  new ResizeObserver(kick).observe(canvas);

  return {
    zoom(z) { zoom = z; kick(); },
    /** st: {beads:[bead data], colors:[[body, picture]], format, counts:[n], pearls:[c]} */
    show(st) {
      sc.remove(grp); grp.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); grp = new T.Group();
      const cord = new T.MeshPhysicalMaterial({ color: '#1c1518', roughness: 0.55, sheen: 0.6, sheenColor: '#a08890', sheenRoughness: 0.5 }), steel = new T.MeshStandardMaterial({ color: '#d5d3d8', roughness: 0.16, metalness: 1, envMapIntensity: 1.5 });
      if (st.beads.length === 2) {
        let far = 0;
        st.beads.forEach((b, i) => { const s = i ? 1 : -1, x = s * (b.side / 2 + 0.02), g = makeBead(b, ...st.colors[i]); g.position.x = x; const r = ring(x, b.side, -s, st.counts[i], st.pearls[i]); grp.add(g, r.mesh); far = Math.max(far, r.R); });
        frame = { bead: [0, 0, 16], all: [0, 0, far + 6] };
        if (canvas.clientWidth) frame.all[2] = Math.max(far + 6, (far * 2 + 16) / Math.max(1, canvas.clientWidth / canvas.clientHeight));
      } else {
        const b = st.beads[0]; grp.add(makeBead(b, ...st.colors[0]));
        if (st.format === 'bracelet') { const r = ring(0, 12, -1, st.counts[0], st.pearls[0]); grp.add(r.mesh); frame = { bead: [2, 0, 13], all: [r.R, 0, r.R + 7] }; }
        if (st.format === 'cord') {
          const R = 29, p = []; for (let a = 192; a <= 528; a += 8) p.push([R + R * Math.cos(a * Math.PI / 180), R * Math.sin(a * Math.PI / 180), 1.6]);
          grp.add(tube([[0, 0, 1.6], ...p, [0, 0, 1.6]], 0.6, cord));
          for (const a of [-0.2, 0.2]) for (let j = -2; j <= 2; j++) { const q = a + j * 0.036, k = new T.Mesh(new T.TorusGeometry(1.02, 0.55, 12, 28), cord); k.position.set(R + R * Math.cos(q), R * Math.sin(q), 1.6); k.rotation.set(Math.PI / 2, q, 0); k.castShadow = true; grp.add(k); }
          frame = { bead: [2, 0, 13], all: [R, 0, R + 7] };
        }
        if (st.format === 'key') {
          grp.add(tube([[0, -5, 1.6], [0, 8, 1.6], [0.4, 14, 1.3], [0, 21, 1.2]], 0.6, cord));
          for (const z of [0.7, 1.9]) { const k = new T.Mesh(new T.TorusGeometry(11, 0.62, 16, 120), steel); k.position.set(0, 31.5, z); k.castShadow = true; grp.add(k); }
          const e = new T.Mesh(new T.SphereGeometry(1.6, 20, 14), cord); e.position.set(0, -7.4, 1.6); grp.add(e); frame = { bead: [0, 0, 12.5], all: [0, 17, 31] };
        }
        if (st.format === 'strap') {
          grp.add(tube([[0, -20, 1.8], [0, 15, 1.8], [2.6, 25, 0.8], [2.4, 34, 0.8], [0, 39, 0.8], [-2.4, 34, 0.8], [-2.6, 25, 0.8], [0, 15, 1.8]], 0.42, cord), pearls([8.1, 12.1, -8.1, -12.1, -16.1].map((y) => [0, y, 0]), 'white'));
          frame = { bead: [0, 0, 12.5], all: [0, 9, 33] };
        }
      }
      sc.add(grp); kick();
    },
  };
}
