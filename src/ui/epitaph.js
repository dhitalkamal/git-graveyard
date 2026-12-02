import { PLAQUE } from './framing.js';

// words on the plaque at the foot of each stone. the text parts are pure
export const LINES = 3;
export const WIDTH = 18;

const WITH_COMMITS = new Set(['lost-commits', 'deleted-branch']);

function words(text) {
  const clean = String(text ?? '').replace(/[^ -~]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.split(' ').flatMap((w) => w.match(new RegExp(`.{1,${WIDTH}}`, 'g'))) : [];
}

// the newest commit subject for lost commits and deleted branches, else the headline
export function epitaphFor(g) {
  const source = WITH_COMMITS.has(g.kind) && g.commits?.length ? g.commits[0].subject : g.headline;
  const lines = [];
  for (const w of words(source)) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + w.length <= WIDTH) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  if (!lines.length) return ['(no words)'];
  if (lines.length <= LINES) return lines;
  const kept = lines.slice(0, LINES);
  kept[LINES - 1] = `${kept[LINES - 1].slice(0, WIDTH - 3).trimEnd()}...`;
  return kept;
}

// where stone i of n sits in the texture atlas
export function atlasCell(i, n) {
  const cols = Math.ceil(Math.sqrt(n));
  return { col: i % cols, row: Math.floor(i / cols), cols, rows: Math.ceil(n / cols) };
}

const CELL_W = 320;
const CELL_H = 112;

function atlas(THREE, texts) {
  const { cols, rows } = atlasCell(0, Math.max(1, texts.length));
  const canvas = document.createElement('canvas');
  canvas.width = cols * CELL_W;
  canvas.height = rows * CELL_H;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "bold 28px Georgia, 'Times New Roman', serif";
  texts.forEach((lines, i) => {
    const { col, row } = atlasCell(i, texts.length);
    lines.forEach((line, n) => {
      const x = col * CELL_W + CELL_W / 2;
      const y = row * CELL_H + CELL_H / 2 + (n - (lines.length - 1) / 2) * 33;
      ctx.fillStyle = '#05070d';
      ctx.fillText(line, x + 1, y + 1);
      ctx.fillStyle = '#dfe4ee';
      ctx.fillText(line, x, y);
    });
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return { tex, cols, rows };
}

// one InstancedMesh of plaques and one of text, both placed from the stone records
export function makeEpitaphs(THREE, entries) {
  const n = Math.max(1, entries.length);
  const { tex, cols, rows } = atlas(THREE, entries.map((e) => e.lines));
  const plaque = new THREE.InstancedMesh(new THREE.BoxGeometry(PLAQUE.halfW * 2, 0.48, 0.05),
    new THREE.MeshStandardMaterial({ color: '#2a2f3a', roughness: 1 }), n);
  const geo = new THREE.PlaneGeometry(PLAQUE.halfW * 2 - 0.04, 0.455);
  const cells = new Float32Array(n * 2);
  entries.forEach((e, i) => {
    const c = atlasCell(i, entries.length);
    cells.set([c.col, rows - 1 - c.row], i * 2);
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrid = { value: new THREE.Vector2(cols, rows) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nuniform vec2 uGrid;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + aCell) / uGrid;');
  };
  const text = new THREE.InstancedMesh(geo, mat, n);
  plaque.count = entries.length;
  text.count = entries.length;
  const ids = entries.map((e) => e.id);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, 0, 0));
  // stone records move while stones glide or rise; the plaques follow
  const place = (data) => {
    const at = new Map(Object.values(data).flat().map((s) => [s.id, s]));
    ids.forEach((id, i) => {
      const s = at.get(id);
      if (!s) return;
      m.compose(new THREE.Vector3(s.x, 0.22, s.z + PLAQUE.front), q, new THREE.Vector3(1, 1, 1));
      plaque.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(s.x, 0.22, s.z + PLAQUE.front), q, new THREE.Vector3(1, 1, 1))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.03));
      text.setMatrixAt(i, m);
    });
    plaque.instanceMatrix.needsUpdate = true;
    text.instanceMatrix.needsUpdate = true;
  };
  const dispose = () => {
    for (const x of [plaque, text]) {
      x.geometry.dispose();
      x.material.dispose();
    }
    tex.dispose();
  };
  return { meshes: [plaque, text], place, dispose };
}
