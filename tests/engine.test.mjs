// Engine checks that run in Node (no browser needed):
//   node tests/engine.test.mjs
import assert from 'node:assert/strict';

globalThis.ImageData = class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
const { renderStereogram, geometry } = await import('../src/stereogram.js');

const P = 100, D = 10;
// A tile where every column has a different colour, so we can read back
// which texture column each output pixel came from.
const tile = new ImageData(P, 1);
for (let x = 0; x < P; x++) { tile.data[x * 4] = x; tile.data[x * 4 + 1] = 255 - x; tile.data[x * 4 + 2] = 7; }
const col = (img, x, y) => img.data[(y * img.width + x) * 4];

function run(depthFn, W = 800, H = 4) {
  const depth = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) depth[y * W + x] = depthFn(x, y);
  return { img: renderStereogram({ depth, width: W, height: H, tile, repeatPx: P, depthPx: D }), depth, W, H };
}

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };

test('far-plane separation is one repeat; near-plane is repeat minus depth', () => {
  const g = geometry(P, D);
  assert.equal(g.sep(0), P);
  assert.equal(g.sep(1), P - D);
});

test('flat paper repeats exactly once per repeat width', () => {
  const { img, W } = run(() => 0);
  for (let x = 0; x + P < W; x++) assert.equal(col(img, x, 0), col(img, x + P, 0));
});

test('a raised block repeats at the shorter spacing inside it', () => {
  const { img } = run((x) => (x >= 300 && x < 600 ? 1 : 0));
  // Well inside the block, both eyes' points are inside it too.
  for (let x = 360; x < 520; x++) assert.equal(col(img, x - 45, 0), col(img, x + 45, 0), `x=${x}`);
});

test('every visible constraint holds: left and right eye points match', () => {
  const g = geometry(P, D);
  const { img, depth, W } = run((x) => (x >= 250 && x < 520 ? 1 : x >= 520 && x < 600 ? 0.5 : 0));
  let checked = 0;
  for (let x = 0; x < W; x++) {
    const z = depth[x];
    const s = g.sep(z);
    const left = x - (s >> 1), right = left + s;
    if (left < 0 || right >= W) continue;
    // Only check points where nothing in between stands in front.
    let hidden = false;
    for (let t = 1; t < s / 2 + 1; t++) {
      const zt = z + (2 * (2 - g.mu * z) * t) / (g.mu * g.E);
      if ((x - t >= 0 && depth[x - t] >= zt) || (x + t < W && depth[x + t] >= zt)) { hidden = true; break; }
    }
    if (hidden) continue;
    assert.equal(col(img, left, 0), col(img, right, 0), `x=${x} left=${left} right=${right}`);
    checked++;
  }
  assert.ok(checked > 500);
});

test('texture is not chopped up: neighbouring pixels mostly come from neighbouring columns', () => {
  const { img, W } = run((x) => (x >= 300 && x < 600 ? 1 : 0));
  let jumps = 0;
  for (let x = 1; x < W; x++) {
    const d = (col(img, x, 0) - col(img, x - 1, 0) + P) % P;
    if (d !== 1) jumps++;
  }
  // Each repeat inside the block skips D columns once, plus a few at edges.
  assert.ok(jumps < 30, `jumps=${jumps}`);
});

console.log(`${passed} engine tests passed`);
