// Barca de paseo de l'Albufera («albuferenc»): la que lleva a la gente por el lago.
// Hecha a partir de fotos de las barcas de El Palmar y El Saler:
//  · casco de madera de doble punta, fondo casi plano y muy poco calado (el lago apenas cubre un metro)
//  · pintura por franjas que siguen la regala: obra viva oscura, franja blanca y la traca de arriba barnizada
//  · un taco blanco que asoma en la roda; dentro, piso de tablas, bancos corridos a los lados y la proa cubierta
//  · toldo plano de lona sobre postes, con faldón festoneado; algunas llevan el mástil delante con sus vientos
//  · motor fueraborda en una aleta de popa, el patrón de pie junto a él y salvavidas colgados del toldo
// Todo lo fijo se fusiona por material: cada barca son unas pocas llamadas de dibujo más la gente.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HL = 4.6;                       // media eslora: 9,2 m
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- formas del casco (u: -1 popa … 1 proa) ----------
const halfBeam = u => 1.06 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.0 : 2.4)), 0.6);
const keelY = u => -0.27 + 0.30 * Math.pow(Math.abs(u), 4) + 0.06 * Math.pow(Math.max(u, 0), 3);
const sheerY = u => 0.5 + 0.16 * u * u + 0.24 * Math.pow(Math.max(u, 0), 4) + 0.06 * Math.pow(Math.max(-u, 0), 4);   // la proa se levanta más que la popa
const NS = 16;
// sección de media manga: fondo plano, pantoque redondo y costado que abre hasta la regala
function section(u, inset = 0) {
  const hb = Math.max(0, halfBeam(u) - inset), k = keelY(u) + inset, sh = sheerY(u), fb = hb * 0.6, pts = [];
  for (let j = 0; j <= 3; j++) pts.push([fb * j / 3, k + 0.015 * j / 3]);
  const P0 = [fb, k + 0.015], P1 = [hb * 0.99, k + 0.05], P2 = [hb, sh];
  for (let j = 4; j <= NS; j++) {
    const t = (j - 3) / (NS - 3), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    pts.push([a * P0[0] + b * P1[0] + c * P2[0], a * P0[1] + b * P1[1] + c * P2[1]]);
  }
  return pts;
}
// anchura interior a una altura dada
function xAt(u, y, inset = 0.04) {
  const s = section(u, inset);
  for (let j = 1; j < s.length; j++) if (s[j][1] >= y) { const [x0, y0] = s[j - 1], [x1, y1] = s[j]; return x0 + (x1 - x0) * clamp((y - y0) / Math.max(1e-4, y1 - y0), 0, 1); }
  return s[s.length - 1][0];
}
const floorY = u => keelY(u) + 0.13;
const SEAT = 0.2;

function geo(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// una banda de quads a lo largo de la eslora: f(u) da los puntos de cada fila
function strip(u0, u1, n, row, uvOf, flip) {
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
function grainRows(x, X, Y, W, H, base, dark, rng) {   // veta de madera barnizada, a lo largo
  x.fillStyle = base; x.fillRect(X, Y, W, H);
  for (let i = 0; i < H * 1.6; i++) { x.fillStyle = `rgba(${dark},${0.05 + rng() * 0.12})`; x.fillRect(X, Y + rng() * H, W, 0.6 + rng() * 1.2); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,220,170,${rng() * 0.06})`; x.fillRect(X + rng() * W, Y + rng() * H, 30 + rng() * 160, 1); }
}
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// esquemas de color vistos en las fotos
const SCHEMES = [
  { cap: '#ece8de', wood: true, band: '#efece4', bottom: '#151617', nameCol: '#f2efe6' },      // barnizada, franja blanca, obra viva negra
  { cap: '#7a4a26', wood: false, top: '#eeebe3', line: '#2f5d8a', bottom: '#3a2620', nameCol: '#1d2a3a' }, // blanca, filete azul, fondo de patente
  { cap: '#ece8de', wood: true, band: '#3d6b4b', bottom: '#1b2a22', nameCol: '#efece4' },     // barnizada con franja verde
];
const NAMES = ['Sant Pere', 'La Perla', 'Nou Saler', 'Rosa del Palmar', 'Mare Nostra', 'La Gavina'];
const hullTexCache = new Map();
function hullTexture(si, name) {
  const key = si + name; if (hullTexCache.has(key)) return hullTexCache.get(key);
  const s = SCHEMES[si], [c, x] = canvas(1024, 512);
  for (const half of [0, 1]) {
    const Y = half * 256;   // fila = centímetros bajo la regala (256 filas = 1 m)
    if (s.wood) {
      x.fillStyle = s.cap; x.fillRect(0, Y, 1024, 8);
      grainRows(x, 0, Y + 8, 1024, 48, '#7b4522', '60,30,10', rng);
      x.fillStyle = 'rgba(30,15,5,0.5)'; x.fillRect(0, Y + 31, 1024, 1.5);              // junta entre las dos tracas
      x.fillStyle = s.band; x.fillRect(0, Y + 56, 1024, 24);
      x.fillStyle = s.bottom; x.fillRect(0, Y + 80, 1024, 176);
    } else {
      grainRows(x, 0, Y, 1024, 8, s.cap, '40,20,8', rng);
      x.fillStyle = s.top; x.fillRect(0, Y + 8, 1024, 132);
      x.fillStyle = s.line; x.fillRect(0, Y + 30, 1024, 4);
      x.fillStyle = s.bottom; x.fillRect(0, Y + 140, 1024, 116);
    }
    // juntas del forro, desgaste y suciedad que el agua deja abajo
    for (let r = 100; r < 256; r += 26) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, Y + r, 1024, 1); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${rng() < 0.5 ? '255,255,255' : '0,0,0'},${rng() * 0.05})`; x.fillRect(rng() * 1024, Y + 8 + rng() * 248, 2 + rng() * 40, 1 + rng() * 4); }
    const gr = x.createLinearGradient(0, Y + 170, 0, Y + 256); gr.addColorStop(0, 'rgba(70,80,50,0)'); gr.addColorStop(1, 'rgba(70,80,50,0.35)');
    x.fillStyle = gr; x.fillRect(0, Y + 170, 1024, 86);
    // el nombre, cerca de la proa y leyéndose bien desde fuera en cada costado
    x.save(); x.font = 'italic 600 34px Georgia, serif'; x.fillStyle = s.nameCol; x.textBaseline = 'middle';
    const ny = Y + (s.wood ? 120 : 92);
    if (half === 0) { x.textAlign = 'left'; x.fillText(name, 70, ny); } else { x.textAlign = 'right'; x.fillText(name, 1024 - 70, ny); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  hullTexCache.set(key, t); return t;
}
function woodTexture() {   // tablazón barnizada del interior: tablas a lo largo, con juntas y clavos
  const [c, x] = canvas(512, 512);
  for (let p = 0; p < 8; p++) {
    grainRows(x, 0, p * 64, 512, 64, ['#8a5129', '#7f4823', '#93592e', '#86502a'][p % 4], '60,28,8', rng);
    x.fillStyle = 'rgba(25,12,4,0.65)'; x.fillRect(0, p * 64, 512, 2);
    for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(30,20,10,0.7)'; x.beginPath(); x.arc(30 + k * 128 + (p % 2) * 64, p * 64 + 32, 2, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const CANOPY = [['#ece9e0', null], ['#4b5563', null], ['#e9e3d2', '#3f6f52'], ['#e7e2d4', '#8f2f26']];
function canopyTexture(ci) {   // arriba la lona (lisa o a rayas); abajo el faldón festoneado, recortado con alfa
  const [a, b] = CANOPY[ci], [c, x] = canvas(256, 256);
  x.fillStyle = a; x.fillRect(0, 0, 256, 128);
  if (b) { x.fillStyle = b; for (let i = 0; i < 8; i++) x.fillRect(i * 32, 0, 16, 128); }
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(0,0,0,${rng() * 0.035})`; x.fillRect(rng() * 256, rng() * 128, 2 + rng() * 30, 1 + rng() * 3); }
  x.fillStyle = b || a;
  x.fillRect(0, 128, 256, 40);
  for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 32 + 16, 168, 16, 0, Math.PI); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = THREE.RepeatWrapping; return t;
}
function buoyTexture() {
  const [c, x] = canvas(64, 8); x.fillStyle = '#d23a2a'; x.fillRect(0, 0, 64, 8); x.fillStyle = '#f2efe8'; for (let i = 0; i < 4; i++) x.fillRect(i * 16, 0, 6, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createAlbuferenc({ crew, wakeMat, mobile = false, rnd = (a, b) => a + Math.random() * (b - a) }) {
  // ---------- geometría compartida (se hace una vez) ----------
  const NU = 72;
  const sideUV = (side, half) => (u, j, p) => [side > 0 ? (1 - u) / 2 : (1 + u) / 2, half * 0.5 + clamp((sheerY(u) - p[1]) / 1.0, 0, 0.999) * 0.5];
  const shell = (side, inset, flip, uvf) => strip(-1, 1, NU, u => section(u, inset).map(([x, y]) => [side * x, y, u * HL]), uvf, flip);
  const outer = [shell(1, 0, false, sideUV(1, 0)), shell(-1, 0, true, sideUV(-1, 1))];
  const woodUV = (u, j, p) => [u * HL / 2.2, p[0] / 1.1 + p[1] * 0.4];
  const wood = [shell(1, 0.035, true, woodUV), shell(-1, 0.035, false, woodUV)];   // el forro por dentro, barnizado
  // piso de tablas
  wood.push(strip(-0.8, 0.64, 40, u => { const y = floorY(u), w = xAt(u, y); return [[-w, y, u * HL], [w, y, u * HL]]; }, (u, j, p) => [u * HL / 2.2, p[0] / 1.1], true));
  // proa cubierta y su mamparo, y un tabladillo a popa
  const deckRow = u => { const y = sheerY(u) - 0.03, w = xAt(u, y, 0.03); return [[-w, y, u * HL], [w, y, u * HL]]; };
  wood.push(strip(0.62, 0.995, 16, deckRow, (u, j, p) => [u * HL / 2.2, p[0] / 1.1], true));
  wood.push(strip(-0.995, -0.84, 8, deckRow, (u, j, p) => [u * HL / 2.2, p[0] / 1.1], true));
  {
    const u = 0.62, yT = sheerY(u) - 0.03, yB = floorY(u), w0 = xAt(u, yB), w1 = xAt(u, yT, 0.03);
    wood.push(geo([-w0, yB, u * HL, w0, yB, u * HL, -w1, yT, u * HL, w1, yT, u * HL], [0, 0, 1, 0, 0, 0.3, 1, 0.3], [0, 1, 2, 2, 1, 3]));
  }
  // bancos corridos a los dos costados, con su frente
  for (const sd of [-1, 1]) {
    const row = u => { const xo = xAt(u, SEAT) - 0.01, xi = xo - 0.34, yb = floorY(u); return [[sd * xo, SEAT, u * HL], [sd * xi, SEAT, u * HL], [sd * xi, SEAT - 0.04, u * HL], [sd * xi, yb, u * HL]]; };
    wood.push(strip(-0.6, 0.6, 30, row, (u, j, p) => [u * HL / 2.2, j * 0.12], sd < 0));
  }
  // bancadas de través a los extremos de los bancos
  for (const u of [-0.62, 0.58]) { const w = xAt(u, SEAT + 0.02) * 2 - 0.02; wood.push(box(w, 0.045, 0.3, 0, SEAT + 0.005, u * HL)); }
  const woodGeo = mergeGeometries(wood);
  // remates: regala, taco de la roda, codaste
  const capPts = sd => { const p = []; for (let i = 0; i <= 48; i++) { const u = -0.995 + 1.99 * i / 48; p.push(V(sd * (halfBeam(u) - 0.012), sheerY(u) + 0.012, u * HL)); } return p; };
  const trim = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(1)), 64, 0.028, 5), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(-1)), 64, 0.028, 5)];
  const white = [box(0.12, 0.40, 0.18, 0, sheerY(1) + 0.1, HL * 0.975, 0.22), box(0.09, 0.16, 0.12, 0, sheerY(-1) + 0.03, -HL * 0.985, -0.2)];
  const trimGeo = mergeGeometries(trim), whiteGeo = mergeGeometries(white);
  // toldo: armazón, lona con un poco de bolsa entre los arcos, y el faldón alrededor
  const cz0 = -0.56 * HL, cz1 = 0.47 * HL, cw = 0.96, ctop = 2.02, postU = [-0.53, -0.03, 0.45];
  const frame = [];
  for (const u of postU) for (const sd of [-1, 1]) { const x = sd * (xAt(u, SEAT + 0.3) - 0.05); frame.push(rod(V(x, SEAT, u * HL), V(sd * cw * 0.94, ctop - 0.02, u * HL), 0.024)); }
  for (const u of postU) frame.push(rod(V(-cw, ctop - 0.03, u * HL), V(cw, ctop - 0.03, u * HL), 0.02));
  for (const sd of [-1, 1]) frame.push(rod(V(sd * cw, ctop - 0.03, cz0), V(sd * cw, ctop - 0.03, cz1), 0.02));
  const frameGeo = mergeGeometries(frame);
  const fabric = [];
  {
    const nx = 10, nz = 24, pos = [], uv = [], idx = [];
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) {
      const z = cz0 + (cz1 - cz0) * i / nz, x = -cw + 2 * cw * j / nx;
      const bay = postU.map(u => Math.abs(z - u * HL)).reduce((a, b) => Math.min(a, b)), sag = 0.05 * Math.min(1, bay / 1.2) * Math.sin(Math.PI * j / nx);
      pos.push(x, ctop - sag, z); uv.push(j / nx, i / nz * 0.49);
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    fabric.push(geo(pos, uv, idx));
    const val = (a, b) => { const L = a.distanceTo(b), rep = Math.max(1, Math.round(L / 0.5)), p = [], u = [];
      for (const [q, s] of [[a, 0], [b, rep]]) { p.push(q.x, q.y, q.z, q.x, q.y - 0.18, q.z); u.push(s, 0.5, s, 0.72); }
      return geo(p, u, [0, 1, 2, 2, 1, 3]); };
    const c = [V(-cw - 0.01, ctop, cz0), V(cw + 0.01, ctop, cz0), V(cw + 0.01, ctop, cz1), V(-cw - 0.01, ctop, cz1)];
    for (let k = 0; k < 4; k++) fabric.push(val(c[k], c[(k + 1) % 4]));
  }
  const fabricGeo = mergeGeometries(fabric);
  // mástil delante del toldo, con un estay a la roda y obenques a la regala
  const mastTop = V(0, 5.6, 0.53 * HL);
  const mastGeo = mergeGeometries([rod(V(0, floorY(0.53), 0.53 * HL), mastTop, 0.07, 0.045, 8),
    rod(mastTop, V(0, sheerY(1) + 0.15, HL * 0.98), 0.009, 0.009, 3),
    rod(mastTop, V(halfBeam(0.25) - 0.02, sheerY(0.25), 0.25 * HL), 0.008, 0.008, 3), rod(mastTop, V(-halfBeam(0.25) + 0.02, sheerY(0.25), 0.25 * HL), 0.008, 0.008, 3)]);
  // fueraborda en su aleta, a estribor de la popa
  const mx = halfBeam(-0.9) + 0.16, mz = -0.9 * HL;
  const motor = [box(0.26, 0.3, 0.42, mx, 0.86, mz), box(0.2, 0.26, 0.32, mx, 0.6, mz + 0.03), rod(V(mx, 0.45, mz + 0.06), V(mx, -0.42, mz + 0.06), 0.05, 0.045),
    box(0.3, 0.02, 0.36, mx, -0.18, mz + 0.06), box(0.05, 0.28, 0.2, mx, -0.5, mz + 0.02), rod(V(mx, 0.78, mz + 0.24), V(mx - 0.08, 0.9, mz + 0.95), 0.022),
    box(0.3, 0.06, 0.16, halfBeam(-0.9) + 0.02, sheerY(-0.9) - 0.02, mz + 0.06)];
  const cowl = new THREE.SphereGeometry(0.17, 12, 8); cowl.scale(0.85, 0.6, 1.25); cowl.translate(mx, 1.04, mz); motor.push(cowl);
  const motorGeo = mergeGeometries(motor);
  // salvavidas colgados de los postes de popa
  const buoys = [];
  for (const sd of [-1, 1]) { const g = new THREE.TorusGeometry(0.25, 0.055, 8, 24); g.rotateY(Math.PI / 2); g.translate(sd * (cw * 0.94 + 0.07), 1.35, postU[0] * HL); buoys.push(g); }
  const buoyGeo = mergeGeometries(buoys);
  const wakeGeo = new THREE.PlaneGeometry(9, 34); wakeGeo.rotateX(-Math.PI / 2);

  // ---------- materiales ----------
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.42, metalness: 0 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.6 });
  const capMats = SCHEMES.map(s => new THREE.MeshStandardMaterial({ color: s.cap, roughness: s.wood ? 0.6 : 0.42 }));
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.55, metalness: 0.3 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.6 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.35, metalness: 0.25 });
  const buoyMat = new THREE.MeshStandardMaterial({ map: buoyTexture(), roughness: 0.7 });
  const fabricMats = CANOPY.map((_, i) => new THREE.MeshStandardMaterial({ map: canopyTexture(i), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
  const hullMats = new Map();
  const hullMat = (si, name) => { const k = si + name; if (!hullMats.has(k)) hullMats.set(k, new THREE.MeshStandardMaterial({ map: hullTexture(si, name), roughness: 0.5, metalness: 0 })); return hullMats.get(k); };

  function make(o) {
    const g = o.g, si = Math.floor(Math.random() * SCHEMES.length), name = NAMES[Math.floor(Math.random() * NAMES.length)];
    const add = (geom, mat, shadow) => { const m = new THREE.Mesh(geom, mat); if (shadow) m.castShadow = true; g.add(m); return m; };
    const hm = hullMat(si, name); for (const s of outer) add(s, hm, true);
    add(woodGeo, woodMat); add(trimGeo, capMats[si]); add(whiteGeo, whiteMat);
    add(frameGeo, frameMat); add(fabricGeo, fabricMats[Math.floor(Math.random() * fabricMats.length)], true);
    if (Math.random() < 0.55) add(mastGeo, mastMat);
    add(motorGeo, motorMat); add(buoyGeo, buoyMat);
    const w = new THREE.Mesh(wakeGeo, wakeMat); w.position.set(0, 0.03, -HL - 16); w.renderOrder = 2; g.add(w);
    // el patrón, de pie junto al motor con la caña en la mano
    const skip = crew(o, g, halfBeam(-0.78) - 0.35, floorY(-0.78) + 0.02, -0.78 * HL, false, Math.random() < 0.6, Math.PI * 0.12);
    skip.range = 0.5;
    // pasajeros sentados en los bancos, mirando hacia dentro y un poco hacia proa
    const seats = [];
    for (const sd of [-1, 1]) for (let u = -0.5; u <= 0.5; u += 0.2) seats.push([sd, u]);
    const n = Math.min(seats.length, Math.round(mobile ? rnd(2, 5) : rnd(5, 11)));
    seats.sort(() => Math.random() - 0.5).slice(0, n).forEach(([sd, u]) => crew(o, g, sd * (xAt(u, SEAT) - 0.2), SEAT + 0.13, u * HL + rnd(-0.12, 0.12), true, Math.random() < 0.25, sd > 0 ? Math.PI / 2 + 0.3 : -Math.PI / 2 - 0.3));   // de cara al pasillo, con las piernas dentro
    o.v = rnd(2.6, 3.5); o.heel = 0;
    return o;
  }
  return { make, length: HL * 2 };
}
