// Murmuración: una gran bandada de estorninos a lo lejos que se retuerce como una sola masa,
// y de vez en cuando confluye, pájaro a pájaro, en las dos figuras del logo, las sostiene unos segundos y se deshace como una ola.
// No está siempre: después de volar un rato baja en reguero al carrizal del fondo, se queda posada (escondida entre las cañas)
// un par de minutos y vuelve a levantarse de golpe, como hacen los estorninos de verdad.
import * as THREE from 'three';

const R = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = k => k * k * (3 - 2 * k);

export function createMurmuration({ scene, camera, logoSrc = 'assets/logo/logo-height.png', count = 3500 }) {
  const N = count;
  // ---------- un pájaro: cuerpo fino y dos alas que baten (en el vertex shader) ----------
  const g = new THREE.BufferGeometry();
  const span = 2.2, len = 1.2;   // medidas reales de un estornino, aumentadas para que a 400 m se vean
  const P = [0, 0, len * 0.6, 0, 0, -len * 0.4, 0.12, 0, 0,  0, 0, len * 0.6, -0.12, 0, 0, 0, 0, -len * 0.4,
    0.05, 0, 0.18, span, 0, -0.10, 0.05, 0, -0.22,  -0.05, 0, 0.18, -0.05, 0, -0.22, -span, 0, -0.10];
  const W = [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1];   // cuánto sube y baja cada vértice con el aleteo
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(W, 1));
  const phase = new Float32Array(N); for (let i = 0; i < N; i++) phase[i] = Math.random() * 100;
  g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  const rest = new Float32Array(N), restAttr = new THREE.InstancedBufferAttribute(rest, 1); restAttr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aRest', restAttr);   // 1 = ya posado entre las cañas: deja de aletear y se pierde de vista
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(0.06, 0.06, 0.07) }, uHaze: { value: new THREE.Color() }, uHazeAmt: { value: 0.18 }, uAmt: { value: 0 } },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `attribute float aWing, aPhase, aRest; uniform float uT; varying float vF; varying float vR;
      void main(){
        vec3 p = position;
        float f = sin(uT * (11.0 + mod(aPhase, 3.0)) + aPhase);
        f *= 1.0 - aRest; vR = aRest;
        p.y += aWing * f * 0.75; p.x *= 1.0 - aWing * 0.25 * max(0.0, f);   // al subir, el ala se recoge un poco
        vF = 0.75 + 0.25 * f;
        gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol, uHaze; uniform float uHazeAmt, uAmt; varying float vF; varying float vR;
      void main(){ gl_FragColor = vec4(mix(uCol * vF, uHaze, uHazeAmt), uAmt * (1.0 - vR)); }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, N); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);

  // ---------- dónde: un plano de cielo frente a la vista inicial, a ~400 m ----------
  const D = 400, fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x), up = new THREE.Vector3(0, 1, 0);
  const center = camera.position.clone().addScaledVector(fwd, D * Math.cos(0.17)).setY(D * Math.sin(0.17));   // por encima del logo de cristal, sin salirse por arriba del encuadre
  const LW = 0.50 * D;
  // el dormidero: una franja de carrizal al fondo, más allá de la bandada, a ras del agua
  const roostC = camera.position.clone().addScaledVector(fwd, D * 1.35).setY(1.6);   // ancho de las figuras: la mitad del encuadre, más o menos

  // ---------- las figuras del logo como nube de puntos: más pájaros donde el dibujo es más denso ----------
  const logo = [];
  new THREE.ImageLoader().load(logoSrc, img => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
    const pts = []; let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let k = 0; pts.length < N && k < N * 400; k++) {
      const px = Math.floor(Math.random() * c.width), py = Math.floor(Math.random() * c.height);
      const h = d[(py * c.width + px) * 4] / 255;
      if (h > 0.08 && Math.random() < Math.pow(h, 2.0)) { pts.push([px, py]); minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
    }
    const s = LW / (maxX - minX), cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    for (const [px, py] of pts) logo.push(new THREE.Vector2((px - cx) * s, (cy - py) * s));
    while (logo.length < N) logo.push(logo[Math.floor(Math.random() * pts.length)].clone());
  });

  // ---------- estado de cada pájaro ----------
  const roost = [];
  const pos = [], vel = [], off = [], slot = new Int32Array(N), delay = new Float32Array(N), wob = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    // posición personal dentro de la masa: un elipsoide aplanado, más denso en el centro
    const a = Math.random() * Math.PI * 2, b = Math.acos(R(-1, 1)), r = Math.pow(Math.random(), 0.6);
    off.push(new THREE.Vector3(Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r * 0.45, Math.sin(b) * Math.sin(a) * r * 0.6));
    pos.push(center.clone().add(off[i].clone().multiplyScalar(80))); vel.push(new THREE.Vector3(R(-5, 5), 0, R(-5, 5)));
    wob[i] = Math.random() * 100;
    roost.push(roostC.clone().addScaledVector(right, R(-170, 170)).addScaledVector(fwd, R(-40, 40)).setY(R(0.8, 2.4)));
  }
  const dummy = new THREE.Object3D(), tgt = new THREE.Vector3(), des = new THREE.Vector3(), mc = new THREE.Vector3(), look = new THREE.Vector3();
  let mode = 'free', tMode = 0, nextForm = 25, formW = 0, formed = false, nextLand = 1e9, nextRise = 0, restDirty = false;

  // centro y forma de la masa libre: se desplaza despacio y se estira, se pliega y gira como una nube de humo
  function massTarget(i, t, out) {
    const o = off[i], k = t * 0.11;
    const sx = 95 + 45 * Math.sin(t * 0.07), sy = 32 + 14 * Math.sin(t * 0.09 + 1), sz = 60;
    let x = o.x + 0.38 * Math.sin(o.y * 3.1 + k * 1.7) + 0.22 * Math.sin(o.z * 4.3 - k * 1.3);
    let y = o.y + 0.30 * Math.sin(o.x * 2.7 + k * 1.1) + 0.15 * Math.cos(o.z * 3.3 + k * 2.1);
    let z = o.z + 0.30 * Math.cos(o.x * 2.3 - k * 1.5);
    const rot = 0.6 * Math.sin(t * 0.045), cr = Math.cos(rot), sr = Math.sin(rot);   // la masa gira sobre sí misma
    const xx = x * cr - z * sr, zz = x * sr + z * cr;
    mc.copy(center).addScaledVector(right, 70 * Math.sin(t * 0.031) + 35 * Math.sin(t * 0.077)).addScaledVector(up, 12 * Math.sin(t * 0.05)).addScaledVector(fwd, 50 * Math.sin(t * 0.023));
    return out.copy(mc).addScaledVector(right, xx * sx).addScaledVector(up, y * sy).addScaledVector(fwd, zz * sz);
  }
  function startForm(t) {
    if (logo.length < N) return false;
    // reparto sin cruces: los pájaros más a la izquierda van a los puntos más a la izquierda
    const bi = [...Array(N).keys()].sort((a, b) => (pos[a].dot(right) + 0.3 * pos[a].y) - (pos[b].dot(right) + 0.3 * pos[b].y));
    const li = [...Array(N).keys()].sort((a, b) => (logo[a].x + 0.3 * logo[a].y) - (logo[b].x + 0.3 * logo[b].y));
    for (let k = 0; k < N; k++) { slot[bi[k]] = li[k]; delay[bi[k]] = R(0, 2.8); }
    mode = 'gather'; tMode = t; return true;
  }

  function update(t, dt, day, rain, hor) {
    const amt = clamp((day - 0.2) / 0.3, 0, 1) * (1 - clamp(rain / 0.3, 0, 1));
    mat.uniforms.uAmt.value += (amt - mat.uniforms.uAmt.value) * Math.min(1, dt * 0.5);
    // ciclo largo: vuelo (con la figura del logo) → bajan al carrizal → posados un rato → se levantan
    const a0 = t - tMode;
    if (mode === 'free' && formed && t > nextLand) {
      mode = 'land'; tMode = t;
      for (let i = 0; i < N; i++) delay[i] = 3.5 * clamp(pos[i].clone().sub(center).dot(right) / 220 + 0.5, 0, 1) + R(0, 2.5);   // bajan en reguero, de un lado al otro
    } else if (mode === 'land' && a0 > 22) { mode = 'roost'; tMode = t; nextRise = t + R(90, 170); for (let i = 0; i < N; i++) { pos[i].copy(roost[i]); vel[i].set(0, 0, 0); rest[i] = 1; } restAttr.needsUpdate = true; }
    else if (mode === 'roost' && t > nextRise) { mode = 'rise'; tMode = t; for (let i = 0; i < N; i++) delay[i] = R(0, 1.6) + 1.2 * Math.abs(roost[i].clone().sub(roostC).dot(right)) / 170; }   // estallan desde el centro
    else if (mode === 'rise' && a0 > 12) { mode = 'free'; tMode = t; formed = false; nextForm = t + R(15, 28); }
    if (mode === 'roost') { mesh.visible = false; return; }   // posados entre las cañas: no se ven, y no se dibujan
    mesh.visible = mat.uniforms.uAmt.value > 0.01; if (!mesh.visible) return;
    mat.uniforms.uT.value = t; if (hor) mat.uniforms.uHaze.value.copy(hor);
    // en equipos lentos se dan varios pasos por fotograma, para que la bandada llegue a la forma a tiempo igualmente
    const steps = Math.min(4, Math.ceil(Math.min(dt, 0.15) / 0.035)); dt = Math.min(dt, 0.15) / steps;

    // ciclo: masa libre → confluyen en el logo → lo sostienen → se deshace en ola
    const a = t - tMode;
    if (mode === 'free' && !formed && t > nextForm && amt > 0.5) { if (!startForm(t)) nextForm = t + 3; }
    else if (mode === 'gather' && a > 11) { mode = 'hold'; tMode = t; }
    else if (mode === 'hold' && a > 8) { mode = 'release'; tMode = t; for (let i = 0; i < N; i++) delay[i] = 1.8 * (logo[slot[i]].x / LW + 0.5) + R(0, 1.2); }   // se suelta de un lado al otro
    else if (mode === 'release' && a > 9) { mode = 'free'; tMode = t; formed = true; nextLand = t + R(14, 26); }
    formW = mode === 'gather' ? ease(clamp(a / 9, 0, 1)) : mode === 'hold' ? 1 : mode === 'release' ? 1 - ease(clamp(a / 7, 0, 1)) : 0;
    const flying = mode === 'land' || mode === 'rise';

    for (let i = 0; i < N; i++) {
      const p = pos[i], v = vel[i];
      let k = 0;
      for (let st = 0; st < steps; st++) {
      massTarget(i, t, tgt);
      k = 0;
      let kL = 0;
      if (flying) {
        // hacia el carrizal (o desde él): cada uno a su ritmo, en picado al bajar y de golpe al subir
        kL = mode === 'land' ? ease(clamp((a - delay[i]) / 7, 0, 1)) : 1 - ease(clamp((a - delay[i]) / 4, 0, 1));
        tgt.lerp(roost[i], kL);
      } else if (mode !== 'free') {
        // cada uno se incorpora (o se suelta) a su ritmo
        k = mode === 'gather' ? ease(clamp((a - delay[i]) / 6.5, 0, 1)) : mode === 'hold' ? 1 : 1 - ease(clamp((a - delay[i]) / 4.5, 0, 1));
        if (k > 0) {
          const L = logo[slot[i]], w = wob[i];
          // en el logo no se quedan clavados: describen circulitos y oscilan, como pájaros que no pueden pararse en el aire
          des.copy(center).addScaledVector(right, L.x + 1.1 * Math.sin(t * 1.3 + w)).addScaledVector(up, L.y + 0.8 * Math.cos(t * 1.1 + w)).addScaledVector(fwd, 2.5 * Math.sin(t * 0.7 + w * 2));
          tgt.lerp(des, k);
        }
      }
      // persiguen su punto con inercia: velocidad y giro limitados, así la masa fluye con retraso y nunca de golpe
      des.copy(tgt).sub(p);
      const dist = des.length(), maxV = 14 + 10 * k + 26 * kL;
      des.multiplyScalar(Math.min(maxV, dist * (0.55 + 1.1 * k + 0.6 * kL)) / Math.max(dist, 1e-3)).sub(v);
      const acc = 9 + 14 * k + 22 * kL; if (des.length() > acc * dt) des.setLength(acc * dt);
      v.add(des);
      // un poco de ruido propio: cada pájaro duda y corrige
      v.x += Math.sin(t * 2.3 + wob[i]) * 0.9 * dt * (1 - k * 0.7); v.y += Math.cos(t * 1.9 + wob[i] * 1.7) * 0.6 * dt * (1 - k * 0.7);
      p.addScaledVector(v, dt);
      }
      if (flying) rest[i] = clamp(1 - p.distanceTo(roost[i]) / 7, 0, 1);   // al tocar las cañas plegan las alas y desaparecen
      // orientado según su vuelo; cuando apenas avanza (en el logo), mira de lado a lado
      if (v.lengthSq() > 0.5) look.copy(p).add(v); else look.set(p.x + Math.sin(t + wob[i]), p.y, p.z + Math.cos(t + wob[i]));
      dummy.position.copy(p); dummy.lookAt(look); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (flying) { restDirty = true; restAttr.needsUpdate = true; } else if (restDirty) { restDirty = false; rest.fill(0); restAttr.needsUpdate = true; }
  }
  return { update, get mode() { return mode; }, form: t => { nextForm = t; }, land: t => { formed = true; nextLand = t; }, rise: t => { nextRise = t; }, center, mesh };
}
