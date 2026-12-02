import { SHAPES } from './visual.js';
import { SCENE } from './palette.js';

export const RISE = 0.4;

const COLOR = { none: SCENE.stone, warn: SCENE.warn, danger: SCENE.danger, ward: SCENE.ward, raised: SCENE.raised };
const GLOW = { raised: 0.9, ward: 0.35 };

// a fixed side for the lean, so a stone never flips between draws
export function sideOf(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 ? 1 : -1;
}

// entries [{ id, look, place }] -> per shape, one plain record per stone. pure
export function instanceData(entries) {
  const out = Object.fromEntries(SHAPES.map((s) => [s, []]));
  for (const { id, look, place } of entries) {
    out[look.shape].push({
      id,
      x: place.x,
      y: look.risen ? RISE : 0,
      z: place.z,
      scaleY: look.height,
      tilt: look.lean ? look.lean * sideOf(id) : 0,
      crack: look.crack,
      pulse: look.pulse ? 1 : 0,
      glow: GLOW[look.tint] ?? 0,
      color: COLOR[look.tint],
    });
  }
  return out;
}

// unit stones, base on y = 0, about 1 wide and 1 tall
function geometries(THREE) {
  const slab = new THREE.Shape();
  slab.moveTo(-0.5, 0).lineTo(0.5, 0).lineTo(0.5, 0.7).absarc(0, 0.7, 0.5, 0, Math.PI, false).lineTo(-0.5, 0);
  const cross = new THREE.Shape();
  [[-0.12, 0], [0.12, 0], [0.12, 0.6], [0.42, 0.6], [0.42, 0.8], [0.12, 0.8], [0.12, 1], [-0.12, 1],
    [-0.12, 0.8], [-0.42, 0.8], [-0.42, 0.6], [-0.12, 0.6]].forEach(([x, y], i) => (i ? cross.lineTo(x, y) : cross.moveTo(x, y)));
  const shield = new THREE.Shape();
  shield.moveTo(0, 0).quadraticCurveTo(0.5, 0.25, 0.5, 0.75).lineTo(0.5, 1).lineTo(-0.5, 1).lineTo(-0.5, 0.75)
    .quadraticCurveTo(-0.5, 0.25, 0, 0);
  const extrude = (shape, depth) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2);
    return g;
  };
  // base on y = 0 and height 1, so scaleY is the height in scene units
  const unit = (g) => {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    g.translate(0, -min.y, 0);
    g.scale(1, 1 / (max.y - min.y), 1);
    return g;
  };
  const lathe = (pts, segs) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);
  const all = {
    slab: extrude(slab, 0.22),
    cross: extrude(cross, 0.16),
    shield: extrude(shield, 0.14),
    urn: lathe([[0, 0], [0.28, 0], [0.3, 0.06], [0.18, 0.14], [0.36, 0.45], [0.3, 0.72], [0.16, 0.8], [0.22, 0.9], [0, 1]], 24),
    obelisk: lathe([[0, 0], [0.32, 0], [0.32, 0.08], [0.24, 0.1], [0.17, 0.86], [0, 1]], 4),
  };
  for (const g of Object.values(all)) unit(g);
  return all;
}

// cracks darken thin lines, glow and pulse add the stone's own color as light
function patch(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aCrack;\nattribute float aGlow;\nattribute float aPulse;\nvarying float vCrack;\nvarying float vGlow;\nvarying vec3 vPos;\nuniform float uPulse;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrack = aCrack;\nvGlow = max(aGlow, aPulse * uPulse);\nvPos = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vCrack;\nvarying float vGlow;\nvarying vec3 vPos;')
    .replace('#include <emissivemap_fragment>', [
      '#include <emissivemap_fragment>',
      'float wob = sin(vPos.y * 9.0 + vPos.x * 4.0) * 0.08 + sin(vPos.y * 23.0) * 0.03;',
      'float seam = abs(fract((vPos.x + wob) * 3.0) - 0.5);',
      'float crackLine = (1.0 - smoothstep(0.0, 0.035, seam)) * step(1.0 - vCrack, fract(vPos.y * 1.7 + vPos.x * 0.37));',
      'diffuseColor.rgb *= 1.0 - 0.8 * crackLine * step(0.01, vCrack);',
      // the fragment stage defines USE_COLOR, not USE_INSTANCING_COLOR, for instance colors
      '#ifdef USE_COLOR',
      'totalEmissiveRadiance += vColor.rgb * vGlow;',
      '#endif',
    ].join('\n'));
}

// one InstancedMesh per shape; rebuilt when the graves change
export function makeStones(THREE, data, uniforms) {
  const geo = geometries(THREE);
  const meshes = {};
  for (const shape of SHAPES) {
    const list = data[shape];
    const g = geo[shape];
    const count = Math.max(1, list.length);
    const attr = (key) => new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => list[i]?.[key] ?? 0), 1);
    g.setAttribute('aCrack', attr('crack'));
    g.setAttribute('aGlow', attr('glow'));
    g.setAttribute('aPulse', attr('pulse'));
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02 });
    mat.onBeforeCompile = (shader) => patch(shader, uniforms);
    const mesh = new THREE.InstancedMesh(g, mat, count);
    mesh.count = list.length;
    mesh.userData.ids = list.map((s) => s.id);
    meshes[shape] = mesh;
  }
  placeStones(THREE, meshes, data);
  return meshes;
}

// matrix and color per stone; called again while stones glide or rise
export function placeStones(THREE, meshes, data) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [shape, mesh] of Object.entries(meshes)) {
    data[shape].forEach((s, i) => {
      q.setFromEuler(e.set(0, 0, s.tilt));
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, s.scaleY, 1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(s.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
