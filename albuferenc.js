// Barca de l'Albufera (la de vela latina que hoy pasea gente desde El Palmar).
// Sacada de fotos de las barcas amarradas y navegando:
//  · casco largo, bajo y estrecho, de fondo plano y doble punta; la regala casi recta, que sólo se levanta en los extremos
//  · la roda sube por encima de la regala como un poste curvo, pintado (rojo o blanco); a popa, un codaste más bajo
//  · pintura: blanca con la traca de arriba negra, madera barnizada oscura con filete rojo, verde o negra
//  · mástil adelantado e inclinado hacia proa, con estay a la roda y obenques; muchas llevan la antena latina arriada
//  · un toldo blanco liso y tenso sobre varillas finas, algo más ancho que la barca; motor fueraborda a popa
// Todo lo fijo se fusiona por material: cada barca son unas pocas llamadas de dibujo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HL = 4.7;                       // media eslora: 9,4 m
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- formas del casco (u: -1 popa … 1 proa) ----------
const halfBeam = u => 0.98 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.1 : 2.6)), 0.85);   // entradas finas, acabadas en punta
const keelY = u => -0.2 + 0.42 * Math.pow(Math.abs(u), u > 0 ? 3.5 : 4.5);   // el pie de roda sale del agua: proa lanzada
const sheerY = u => 0.5 + 0.08 * u * u + 0.3 * Math.pow(Math.max(u, 0), 3.5) + 0.14 * Math.pow(Math.max(-u, 0), 3.5);
// lanzamiento de roda y codaste: cerca de los extremos, cuanto más alto más sale el casco hacia fuera
const rake = (u, y) => { const f = clamp((Math.abs(u) - 0.55) / 0.45, 0, 1); return Math.sign(u) * f * f * Math.max(0, y - keelY(u)) * (u > 0 ? 0.7 : 0.35); };
const zOf = (u, y) => u * HL + rake(u, y);
const NS = 12;
// sección de media manga: fondo plano, pantoque de radio corto y costado que abre un poco hasta la regala
function section(u, inset = 0) {
  const hb = Math.max(0, halfBeam(u) - inset), k = keelY(u) + inset, sh = sheerY(u), fb = hb * 0.72, pts = [];
  for (let j = 0; j <= 2; j++) pts.push([fb * j / 2, k]);
  const P0 = [fb, k], P1 = [hb * 0.9, k + 0.01], P2 = [hb, sh];
  for (let j = 3; j <= NS; j++) {
    const t = (j - 2) / (NS - 2), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    pts.push([a * P0[0] + b * P1[0] + c * P2[0], a * P0[1] + b * P1[1] + c * P2[1]]);
  }
  return pts;
}
function xAt(u, y, inset = 0.04) {   // anchura interior a una altura dada
  const s = section(u, inset);
  for (let j = 1; j < s.length; j++) if (s[j][1] >= y) { const [x0, y0] = s[j - 1], [x1, y1] = s[j]; return x0 + (x1 - x0) * clamp((y - y0) / Math.max(1e-4, y1 - y0), 0, 1); }
  return s[s.length - 1][0];
}
const floorY = u => keelY(u) + 0.1;
const SEAT = 0.2;

function geo(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function strip(u0, u1, n, row, uvOf, flip) {   // una banda de quads a lo largo de la eslora
  const pos = [], uv = [], idx = []; let m = 0;
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, r = row(u); m = r.length;
    r.forEach((p, j) => { pos.push(...p); uv.push(...uvOf(u, j, p)); });
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m, c = a + 1, d = b + 1;
    if (flip) idx.push(a, b, c, c, b, d); else idx.push(a, c, b, c, d, b);
  }
  return geo(pos, uv, idx);
}
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const rod = (a, b, r0, r1 = r0, seg = 6) => {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().lerp(b, 0.5); g.translate(m.x, m.y, m.z); return g;
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- texturas pintadas ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function grainRows(x, X, Y, W, H, base, dark) {   // veta de madera barnizada, a lo largo
  x.fillStyle = base; x.fillRect(X, Y, W, H);
  for (let i = 0; i < H * 1.6; i++) { x.fillStyle = `rgba(${dark},${0.05 + rng() * 0.12})`; x.fillRect(X, Y + rng() * H, W, 0.6 + rng() * 1.2); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,220,170,${rng() * 0.06})`; x.fillRect(X + rng() * W, Y + rng() * H, 30 + rng() * 160, 1); }
}
// esquemas vistos en las fotos. Filas: centímetros bajo la regala (256 = 1 m)
const SCHEMES = [
  { top: '#17191b', topH: 11, body: '#ebe8e0', line: '#17191b', lineY: 17, cap: '#202224', post: '#efece6' },          // blanca con la traca negra (la de la foto)
  { wood: '#4a2a17', line: '#b3291f', lineY: 6, cap: '#2a1a10', post: '#b3291f' },                                     // barnizada oscura, filete rojo
  { top: '#efece4', topH: 5, body: '#3f6e57', line: null, cap: '#2d241c', post: '#efece4' },                          // verde con filete blanco
  { top: '#b3291f', topH: 4, body: '#191a1c', line: null, cap: '#191a1c', post: '#b3291f' },                          // negra con filete rojo
];
const hullTexCache = new Map();
function hullTexture(si) {
  if (hullTexCache.has(si)) return hullTexCache.get(si);
  const s = SCHEMES[si], [c, x] = canvas(1024, 512);
  for (const half of [0, 1]) {
    const Y = half * 256;
    if (s.wood) {
      for (let p = 0; p < 6; p++) { grainRows(x, 0, Y + p * 18, 1024, 18, ['#4a2a17', '#55311b', '#432614'][p % 3], '30,14,4'); x.fillStyle = 'rgba(15,6,2,0.6)'; x.fillRect(0, Y + p * 18, 1024, 1.2); }
      grainRows(x, 0, Y + 108, 1024, 148, '#3c2213', '20,10,3');
    } else {
      x.fillStyle = s.body; x.fillRect(0, Y, 1024, 256);
      for (let r = 18; r < 256; r += 18) { x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(0, Y + r, 1024, 1); }   // juntas del forro bajo la pintura
      x.fillStyle = s.top; x.fillRect(0, Y, 1024, s.topH);
    }
    if (s.line) { x.fillStyle = s.line; x.fillRect(0, Y + s.lineY, 1024, 2.5); }
    // desgaste, chorretones y el verdín de la línea de agua
    for (let i = 0; i < 320; i++) { x.fillStyle = `rgba(${rng() < 0.5 ? '255,255,255' : '0,0,0'},${rng() * 0.05})`; x.fillRect(rng() * 1024, Y + 4 + rng() * 250, 2 + rng() * 40, 1 + rng() * 3); }
    for (let i = 0; i < 60; i++) { const sx = rng() * 1024, sy = Y + 20 + rng() * 40; x.fillStyle = `rgba(60,45,30,${0.04 + rng() * 0.06})`; x.fillRect(sx, sy, 1 + rng() * 2, 20 + rng() * 60); }
    const gr = x.createLinearGradient(0, Y + 120, 0, Y + 256); gr.addColorStop(0, 'rgba(60,70,40,0)'); gr.addColorStop(1, 'rgba(60,70,40,0.45)');
    x.fillStyle = gr; x.fillRect(0, Y + 120, 1024, 136);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  hullTexCache.set(si, t); return t;
}
function woodTexture() {   // tablazón barnizada del interior: tablas a lo largo, con juntas y clavos
  const [c, x] = canvas(512, 512);
  for (let p = 0; p < 8; p++) {
    grainRows(x, 0, p * 64, 512, 64, ['#7a4824', '#70401f', '#83502a', '#774623'][p % 4], '50,24,6');
    x.fillStyle = 'rgba(25,12,4,0.65)'; x.fillRect(0, p * 64, 512, 2);
    for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(30,20,10,0.7)'; x.beginPath(); x.arc(30 + k * 128 + (p % 2) * 64, p * 64 + 32, 2, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const CANOPY = ['#f1eee6', '#ebe5d6', '#e4e2dc'];
function canopyTexture(col) {   // lona lisa, con las costuras de los paños y algo de mugre
  const [c, x] = canvas(256, 256);
  x.fillStyle = col; x.fillRect(0, 0, 256, 256);
  for (let i = 1; i < 5; i++) { x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(i * 51, 0, 1.5, 256); }
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(60,50,30,${rng() * 0.03})`; x.fillRect(rng() * 256, rng() * 256, 2 + rng() * 30, 1 + rng() * 3); }
  x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 0, 256, 3); x.fillRect(0, 253, 256, 3); x.fillRect(0, 0, 3, 256); x.fillRect(253, 0, 3, 256);   // dobladillo
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createAlbuferenc({ wakeMat, mobile = false }) {
  // ---------- geometría compartida (se hace una vez) ----------
  const NU = mobile ? 48 : 72;
  const sideUV = (side, half) => (u, j, p) => [side > 0 ? (1 - u) / 2 : (1 + u) / 2, half * 0.5 + clamp((sheerY(u) - p[1]) / 1.0, 0, 0.999) * 0.5];
  const shell = (side, inset, flip, uvf) => strip(-1, 1, NU, u => section(u, inset).map(([x, y]) => [side * x, y, zOf(u, y)]), uvf, flip);
  const outer = [shell(1, 0, false, sideUV(1, 0)), shell(-1, 0, true, sideUV(-1, 1))];
  const plankUV = (u, j, p) => [u * HL / 2.2, p[0] / 1.1];
  const wood = [shell(1, 0.03, true, (u, j, p) => [u * HL / 2.2, p[0] / 1.1 + p[1] * 0.4]), shell(-1, 0.03, false, (u, j, p) => [u * HL / 2.2, p[0] / 1.1 + p[1] * 0.4])];
  // piso de tablas, la proa cubierta con su mamparo y un tabladillo a popa
  wood.push(strip(-0.84, 0.72, 40, u => { const y = floorY(u), w = xAt(u, y); return [[-w, y, u * HL], [w, y, u * HL]]; }, plankUV, true));
  const deckRow = u => { const y = sheerY(u) - 0.03, w = xAt(u, y, 0.03); return [[-w, y, zOf(u, y)], [w, y, zOf(u, y)]]; };
  wood.push(strip(0.7, 0.995, 14, deckRow, plankUV, true));
  wood.push(strip(-0.995, -0.86, 8, deckRow, plankUV, true));
  { const u = 0.7, yT = sheerY(u) - 0.03, yB = floorY(u), w0 = xAt(u, yB), w1 = xAt(u, yT, 0.03);
    wood.push(geo([-w0, yB, u * HL, w0, yB, u * HL, -w1, yT, u * HL, w1, yT, u * HL], [0, 0, 1, 0, 0, 0.3, 1, 0.3], [0, 1, 2, 2, 1, 3])); }
  // bancos corridos a los dos costados y bancadas de través
  for (const sd of [-1, 1]) {
    const row = u => { const xo = xAt(u, SEAT) - 0.01, xi = xo - 0.3, yb = floorY(u); return [[sd * xo, SEAT, u * HL], [sd * xi, SEAT, u * HL], [sd * xi, SEAT - 0.04, u * HL], [sd * xi, yb, u * HL]]; };
    wood.push(strip(-0.66, 0.6, 30, row, (u, j) => [u * HL / 2.2, j * 0.12], sd < 0));
  }
  for (const u of [-0.68, 0.0, 0.64]) { const w = xAt(u, SEAT + 0.02) * 2 - 0.02; wood.push(box(w, 0.045, 0.26, 0, SEAT + 0.005, u * HL)); }
  // cuadernas a la vista por dentro, cada medio metro
  for (let z = -3.6; z <= 3.0; z += 0.5) { const u = z / HL; for (const sd of [-1, 1]) { const y0 = floorY(u), y1 = sheerY(u) - 0.04;
    wood.push(rod(V(sd * (xAt(u, y0, 0.05) - 0.01), y0, z), V(sd * (xAt(u, y1, 0.05) - 0.01), y1, z), 0.022, 0.022, 4)); } }
  const woodGeo = mergeGeometries(wood);
  // regala: un listón redondeado de punta a punta
  const capPts = sd => { const p = []; for (let i = 0; i <= 48; i++) { const u = -0.99 + 1.98 * i / 48; p.push(V(sd * (halfBeam(u) - 0.01), sheerY(u) + 0.015, zOf(u, sheerY(u)))); } return p; };
  const capGeo = mergeGeometries([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(1)), 64, 0.032, 5), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(-1)), 64, 0.032, 5)]);
  // roda: sube desde la quilla y sobresale de la regala curvándose hacia atrás; codaste a popa, más bajo
  const post = (s, top, lean) => {
    const pts = [], z0 = s * HL;
    const k = keelY(s) + 0.03;
    for (let i = 0; i <= 12; i++) { const t = i / 12, y = k + (top - k) * t, sh = Math.max(0, y - sheerY(s)); pts.push(V(0, y, zOf(s * 0.995, Math.min(y, sheerY(s))) + s * sh * 0.5 - s * lean * Math.pow(sh / (top - sheerY(s)), 2))); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.05, 6);
  };
  const postGeo = mergeGeometries([post(1, sheerY(1) + 0.42, 0.14), post(-1, sheerY(-1) + 0.2, 0.05)]);
  // toldo: lona tensa con una caballera baja en el centro y los bordes que caen un poco, sobre varillas finas
  const cz0 = -0.74 * HL, cz1 = 0.34 * HL, cw = 1.12, ctop = 1.95, postU = [-0.7, -0.2, 0.3];
  const frame = [];
  for (const u of postU) for (const sd of [-1, 1]) {
    const xb = sd * (halfBeam(u) - 0.05), xt = sd * cw * 0.96;
    frame.push(rod(V(xb, sheerY(u), u * HL), V(xt, ctop - 0.1, u * HL), 0.018));
  }
  for (const u of postU) frame.push(rod(V(-cw, ctop - 0.1, u * HL), V(0, ctop + 0.03, u * HL), 0.014), rod(V(0, ctop + 0.03, u * HL), V(cw, ctop - 0.1, u * HL), 0.014));
  const frameGeo = mergeGeometries(frame);
  const fabricGeo = (() => {
    const nx = 12, nz = 24, pos = [], uv = [], idx = [];
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) {
      const z = cz0 + (cz1 - cz0) * i / nz, x = -cw + 2 * cw * j / nx, ax = Math.abs(x) / cw;
      const bay = postU.map(u => Math.abs(z - u * HL)).reduce((a, b) => Math.min(a, b)), endz = Math.min(z - cz0, cz1 - z);
      const y = ctop + 0.03 - 0.13 * ax - 0.035 * Math.min(1, bay / 1.3) * Math.sin(Math.PI * ax) - 0.06 * Math.max(0, 1 - endz / 0.5) * ax;
      pos.push(x, y, z); uv.push(j / nx, i / nz * 2);
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = geo(pos, uv, idx);
    // la lona tiene grosor: un borde fino alrededor para que no desaparezca de canto
    const hem = [];
    for (const [a, b] of [[V(-cw, ctop - 0.1, cz0), V(cw, ctop - 0.1, cz0)], [V(-cw, ctop - 0.1, cz1), V(cw, ctop - 0.1, cz1)], [V(-cw, ctop - 0.1, cz0), V(-cw, ctop - 0.1, cz1)], [V(cw, ctop - 0.1, cz0), V(cw, ctop - 0.1, cz1)]]) hem.push(rod(a, b, 0.012, 0.012, 4));
    return [g, mergeGeometries(hem)];
  })();
  // mástil adelantado y caído a proa, con estay a la roda y obenques a la regala
  const mBase = V(0, floorY(0.46), 0.46 * HL), mTop = V(0, 6.4, 0.46 * HL + 0.6);
  const rig = [rod(mBase, mTop, 0.075, 0.04, 8),
    rod(mTop, V(0, sheerY(1) + 0.36, zOf(0.995, sheerY(1)) + 0.08), 0.008, 0.008, 3),
    rod(mTop.clone().lerp(mBase, 0.08), V(halfBeam(0.25) - 0.02, sheerY(0.25), 0.25 * HL), 0.008, 0.008, 3),
    rod(mTop.clone().lerp(mBase, 0.08), V(-halfBeam(0.25) + 0.02, sheerY(0.25), 0.25 * HL), 0.008, 0.008, 3)];
  const mastGeo = mergeGeometries(rig);
  // antena latina arriada: la verga larga casi horizontal, con la vela aferrada a ella
  const yA = V(0.3, 1.6, HL * 1.13), yB = V(0.3, 3.3, -HL * 0.9), yardGeo = rod(yA, yB, 0.06, 0.035, 6);
  const furl = rod(yA.clone().lerp(yB, 0.1).add(V(0, -0.05, 0)), yA.clone().lerp(yB, 0.85).add(V(0, -0.05, 0)), 0.1, 0.07, 7);
  const halyard = rod(mTop.clone().lerp(mBase, 0.05), yA.clone().lerp(yB, 0.25), 0.008, 0.008, 3);
  // fueraborda en su aleta, a estribor de la popa
  const mx = halfBeam(-0.88) + 0.14, mz = -0.88 * HL;
  const motor = [box(0.22, 0.26, 0.36, mx, 0.78, mz), box(0.17, 0.22, 0.28, mx, 0.56, mz + 0.03), rod(V(mx, 0.42, mz + 0.05), V(mx, -0.36, mz + 0.05), 0.045, 0.04),
    box(0.26, 0.02, 0.3, mx, -0.16, mz + 0.05), box(0.045, 0.24, 0.17, mx, -0.44, mz + 0.02),
    box(0.26, 0.05, 0.14, halfBeam(-0.88) + 0.02, sheerY(-0.88) - 0.02, mz + 0.05)];
  const cowl = new THREE.SphereGeometry(0.15, 12, 8); cowl.scale(0.85, 0.6, 1.25); cowl.translate(mx, 0.94, mz); motor.push(cowl);
  const motorGeo = mergeGeometries(motor);
  const wakeGeo = new THREE.PlaneGeometry(8, 30); wakeGeo.rotateX(-Math.PI / 2);

  // ---------- materiales ----------
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.45 });
  const sparMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.6 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.6 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xe8e1cf, roughness: 0.95 });
  const capMats = SCHEMES.map(s => new THREE.MeshStandardMaterial({ color: s.cap, roughness: 0.5 }));
  const postMats = SCHEMES.map(s => new THREE.MeshStandardMaterial({ color: s.post, roughness: 0.55 }));
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.45, metalness: 0.5 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.35, metalness: 0.25 });
  const fabricMats = CANOPY.map(c => new THREE.MeshStandardMaterial({ map: canopyTexture(c), side: THREE.DoubleSide, roughness: 0.92 }));
  const hullMats = SCHEMES.map((_, i) => new THREE.MeshStandardMaterial({ map: hullTexture(i), roughness: i === 1 ? 0.38 : 0.5 }));

  function make(o) {
    const g = o.g, si = Math.floor(Math.random() * SCHEMES.length);
    const add = (geom, mat, shadow) => { const m = new THREE.Mesh(geom, mat); if (shadow) m.castShadow = true; g.add(m); return m; };
    for (const s of outer) add(s, hullMats[si], true);
    add(woodGeo, woodMat); add(capGeo, capMats[si]); add(postGeo, postMats[si]);
    const fm = fabricMats[Math.floor(Math.random() * fabricMats.length)];
    add(frameGeo, frameMat); add(fabricGeo[0], fm, true); add(fabricGeo[1], fm);
    add(mastGeo, darkWoodMat, true);
    if (Math.random() < 0.6) { add(yardGeo, sparMat, true); add(furl, sailMat, true); add(halyard, darkWoodMat); }
    add(motorGeo, motorMat);
    const w = new THREE.Mesh(wakeGeo, wakeMat); w.position.set(0, 0.03, -HL - 14); w.renderOrder = 2; g.add(w);
    o.v = 2.4 + Math.random() * 1.0; o.heel = 0;
    return o;
  }
  return { make, length: HL * 2 };
}
