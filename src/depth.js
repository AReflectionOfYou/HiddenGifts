// Depth-map makers: hidden words, flat silhouettes and sculpted shapes.
//
// A depth map is a Float32Array of width*height values from 0 (the paper)
// to 1 (nearest to the viewer). Everything here is drawn in code: SVG path
// data, blended ellipsoids and "inflated" silhouettes. No photos, no clip art.

export const FONT_STACK = '"Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif';
const font = (px) => `900 ${px}px ${FONT_STACK}`;

// ---------- small helpers ----------

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Draws with `draw(ctx)` in white on black and returns a 0..1 coverage mask. */
function rasterMask(w, h, draw) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx);
  const d = ctx.getImageData(0, 0, w, h).data;
  const m = new Float32Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] / 255;
  c.width = c.height = 0;
  return m;
}

/** Separable box blur, run twice (close to a Gaussian). Works in place. */
export function blur(a, w, h, r) {
  r = Math.round(r);
  if (r < 1) return a;
  const tmp = new Float32Array(Math.max(w, h));
  const pass = () => {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += a[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[x] = sum / (2 * r + 1);
        sum += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
      }
      for (let x = 0; x < w; x++) a[o + x] = tmp[x];
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += a[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        tmp[y] = sum / (2 * r + 1);
        sum += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x];
      }
      for (let y = 0; y < h; y++) a[y * w + x] = tmp[y];
    }
  };
  pass();
  pass();
  return a;
}

/** Exact Euclidean distance (in pixels) from each inside pixel to the outside. */
function distanceInside(mask, w, h) {
  const INF = 1e20;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] > 0.5 ? INF : 0;
  const edt1 = (n) => {
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1(h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1(w);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x];
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(g[i]);
  return out;
}

const smax = (a, b, k) => {
  const hh = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (hh * hh * k) / 4;
};

/** SVG path data for an ellipse, so shapes can be written as plain paths. */
export const ell = (cx, cy, rx, ry) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

function starPath(cx, cy, n, ro, ri, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + 'Z';
}

function raysPath(cx, cy, n, r0, r1, half) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const p = (r, da) => `${(cx + r * Math.cos(a + da)).toFixed(2)} ${(cy + r * Math.sin(a + da)).toFixed(2)}`;
    d += `M${p(r0, -half)}L${p(r1, 0)}L${p(r0, half)}Z`;
  }
  return d;
}

const HEART = 'M50 90C20 68 4 50 8 29C12 9 37 5 50 25C63 5 88 9 92 29C96 50 80 68 50 90Z';

// ---------- text ----------

/** Splits the gift text into at most a few lines (newlines or " / " split lines). */
export function textLines(text) {
  return String(text || '')
    .toUpperCase()
    .split(/\n|\s\/\s/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

let measureCtx = null;
function measure(line, px) {
  if (!measureCtx) measureCtx = makeCanvas(4, 4).getContext('2d');
  measureCtx.font = font(px);
  const m = measureCtx.measureText(line);
  return {
    width: m.width,
    ascent: m.actualBoundingBoxAscent || px * 0.72,
    descent: m.actualBoundingBoxDescent || 0,
  };
}

// Fonts differ between devices: "Arial Black" is on Macs and Windows but
// not on iPhones, where a lighter bold stands in. So measure how thick this
// device's font really is, and thicken it to a fixed weight (strokes 0.2 of
// the font size) with an outline. That keeps the hidden word chunky enough
// to show up in 3D wherever the sheet is made.
const TARGET_STEM = 0.2;
let stemCache = null;
function stemFraction() {
  if (stemCache !== null) return stemCache;
  const S = 200;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.font = font(S * 0.8);
  ctx.textBaseline = 'middle';
  ctx.fillText('I', S * 0.3, S / 2);
  const d = ctx.getImageData(0, S / 2, S, 1).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) n += d[i] / 255;
  stemCache = n > 2 ? n / (S * 0.8) : TARGET_STEM;
  return stemCache;
}
const padFor = (px) => Math.max(0, (TARGET_STEM - stemFraction()) * px);

/** Largest font size (px) that fits the lines into a w x h box. */
function fitFont(lines, w, h) {
  const ref = 100;
  let maxW = 1;
  let capH = 72;
  for (const l of lines) {
    const m = measure(l, ref);
    maxW = Math.max(maxW, m.width);
    capH = Math.max(capH, m.ascent + m.descent);
  }
  const gap = 0.28; // line gap as a fraction of the cap height
  const totalH = capH * (lines.length + gap * (lines.length - 1));
  return Math.floor(ref * Math.min(w / maxW, h / totalH));
}

/**
 * Plain-words checks for the Gift panel. boxIn = {w, h} in inches: the part of
 * the field the text gets.
 */
export const MAX_LINES = 4;

export function checkText(text, boxIn) {
  const lines = textLines(text);
  const warnings = [];
  if (!lines.length) return { warnings, lines };
  const longest = Math.max(...lines.map((l) => l.length));
  // The real limit is size: every letter must print at least about 1 inch
  // wide with strokes about 1/4 inch thick. A big sheet fits more lines
  // than a small one, so the line count only has a hard cap of four.
  if (lines.length > MAX_LINES) warnings.push(`Use at most ${MAX_LINES} lines. More than that won't come through in 3D.`);
  else if (longest > 7) {
    warnings.push(
      lines.length === 1
        ? 'That\'s long for a hidden word. Try a shorter word (5 to 7 letters works best), or split it over two lines by pressing Enter.'
        : 'One of the lines is long. Keep each line to about 5 to 7 letters, or split it by pressing Enter.'
    );
  }
  if (boxIn && !warnings.length) {
    const dpi = 100;
    const px = fitFont(lines, boxIn.w * dpi * 0.94, boxIn.h * dpi * 0.88);
    const strokeIn = (0.2 * px) / dpi;
    const perLetter = Math.min(
      ...lines.map((l) => measure(l, px).width / dpi / Math.max(1, l.replace(/\s/g, '').length))
    );
    // "About" 1/4 inch strokes and 1 inch letters: allow a little under.
    if (strokeIn < 0.24 || perLetter < 0.9) {
      warnings.push(
        lines.length > 1
          ? 'At this size that many letters would print too thin to show up in 3D. Use fewer lines or shorter words, or pick a bigger sheet.'
          : 'At this size the letters would print too thin to show up in 3D. Shorten the word, split it over two lines, or pick a bigger sheet.'
      );
    }
  }
  return { warnings, lines };
}

/** Flat raised text, all at one height, with slightly softened edges. */
export function textDepth(text, w, h, dpi, opts = {}) {
  const lines = textLines(text);
  if (!lines.length) return new Float32Array(w * h);
  const px = fitFont(lines, w * 0.94, h * 0.88);
  const metrics = lines.map((l) => measure(l, px));
  const capH = Math.max(...metrics.map((m) => m.ascent + m.descent));
  const gap = capH * 0.28;
  const total = capH * lines.length + gap * (lines.length - 1);
  const mask = rasterMask(w, h, (ctx) => {
    ctx.font = font(px);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let y = (h - total) / 2;
    lines.forEach((l, i) => {
      const m = metrics[i];
      const by = y + m.ascent + (capH - m.ascent - m.descent) / 2;
      ctx.fillText(l, w / 2, by);
      const pad = padFor(px);
      if (pad > 0.5) { ctx.lineWidth = pad; ctx.strokeText(l, w / 2, by); }
      y += capH + gap;
    });
  });
  if (opts.rounded) {
    // Big numbers: a rounded, pillowy top instead of a flat one.
    const dist = distanceInside(mask, w, h);
    const r = px * 0.09;
    for (let i = 0; i < mask.length; i++) {
      const t = Math.min(dist[i] / r, 1);
      mask[i] = mask[i] > 0.5 ? 0.25 + 0.75 * Math.sqrt(1 - (1 - t) * (1 - t)) : 0;
    }
    return blur(mask, w, h, Math.max(1, dpi * 0.01));
  }
  return blur(mask, w, h, Math.max(1, dpi * 0.015));
}

// ---------- sculpted shapes ----------
//
// A sculpted shape is a list of parts in a small view box. Each part adds a
// height bump; parts are merged with a soft maximum so they blend like clay.
//   e: ellipsoid [cx, cy, rx, ry, rotationDeg]
//   cone: [cx, cy, rx, ry] pointed bump
//   tube: [[x, y, r], ...] rounded tube through the points
//   path: SVG path data, "inflated" into a pillow (profile round or ridge)
//   carve: a groove pressed into what is already there
// h = height of the part, b = height it starts from.

function evalEllipsoid(acc, w, h, s, p, k) {
  const [cx, cy, rx, ry, rot = 0] = p.e || p.cone;
  const isCone = !!p.cone;
  const X = cx * s, Y = cy * s, RX = rx * s, RY = ry * s;
  const R = Math.max(RX, RY);
  const x0 = Math.max(0, Math.floor(X - R)), x1 = Math.min(w - 1, Math.ceil(X + R));
  const y0 = Math.max(0, Math.floor(Y - R)), y1 = Math.min(h - 1, Math.ceil(Y + R));
  const c = Math.cos((-rot * Math.PI) / 180), sn = Math.sin((-rot * Math.PI) / 180);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - X, dy = y - Y;
      const u = (dx * c - dy * sn) / RX, v = (dx * sn + dy * c) / RY;
      const r2 = u * u + v * v;
      if (r2 >= 1) continue;
      const z = p.b + p.h * (isCone ? 1 - Math.sqrt(r2) : Math.sqrt(1 - r2));
      const i = y * w + x;
      acc[i] = p.hard ? Math.max(acc[i], z) : smax(acc[i], z, k);
    }
  }
}

function evalTube(acc, w, h, s, p, k) {
  const pts = p.tube;
  for (let j = 0; j < pts.length - 1; j++) {
    const [ax, ay, ar] = pts[j].map((v) => v * s);
    const [bx, by, br] = pts[j + 1].map((v) => v * s);
    const R = Math.max(ar, br);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + R));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - R)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + R));
    const vx = bx - ax, vy = by - ay;
    const L2 = vx * vx + vy * vy || 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2));
        const px = ax + t * vx, py = ay + t * vy;
        const r = ar + t * (br - ar);
        const d2 = ((x - px) ** 2 + (y - py) ** 2) / (r * r);
        if (d2 >= 1) continue;
        const z = p.b + p.h * Math.sqrt(1 - d2);
        const i = y * w + x;
        acc[i] = smax(acc[i], z, k);
      }
    }
  }
}

function evalPath(acc, w, h, s, p, k) {
  const mask = rasterMask(w, h, (ctx) => {
    ctx.scale(s, s);
    const path = new Path2D(p.path);
    if (p.stroke) {
      ctx.lineWidth = p.stroke;
      ctx.stroke(path);
    } else ctx.fill(path);
  });
  if (p.carve) {
    blur(mask, w, h, Math.max(1, s * 1.2));
    for (let i = 0; i < acc.length; i++) if (mask[i] > 0.01 && acc[i] > 0) acc[i] = Math.max(0.02, acc[i] - p.carve * mask[i]);
    return;
  }
  const dist = distanceInside(mask, w, h);
  let r = (p.r || 6) * s;
  if (p.profile === 'dome') {
    r = 0;
    for (let i = 0; i < dist.length; i++) if (dist[i] > r) r = dist[i];
  }
  for (let i = 0; i < acc.length; i++) {
    if (mask[i] < 0.5) continue;
    const t = Math.min(dist[i] / r, 1);
    const prof = p.profile === 'ridge' ? t : Math.sqrt(1 - (1 - t) * (1 - t));
    const z = p.b + p.h * prof;
    acc[i] = p.hard ? Math.max(acc[i], z) : smax(acc[i], z, k);
  }
}

function sculptDepth(shape, w, h) {
  const [vw, vh] = shape.vb;
  const s = Math.min(w / vw, h / vh);
  const ow = Math.round(vw * s), oh = Math.round(vh * s);
  const acc = new Float32Array(ow * oh);
  const k = shape.blend ?? 0.08;
  for (const p of shape.parts) {
    if (p.e || p.cone) evalEllipsoid(acc, ow, oh, s, p, k);
    else if (p.tube) evalTube(acc, ow, oh, s, p, k);
    else if (p.path) evalPath(acc, ow, oh, s, p, k);
  }
  for (let i = 0; i < acc.length; i++) acc[i] = Math.min(1, Math.max(0, acc[i]));
  blur(acc, ow, oh, Math.max(1, s * 0.5));
  return placeCentered(acc, ow, oh, w, h);
}

function flatDepth(shape, w, h, dpi) {
  const [vw, vh] = shape.vb;
  const s = Math.min(w / vw, h / vh);
  const ox = (w - vw * s) / 2, oy = (h - vh * s) / 2;
  const mask = rasterMask(w, h, (ctx) => {
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    for (const d of shape.fill || []) ctx.fill(new Path2D(d));
    for (const st of shape.stroke || []) {
      ctx.lineWidth = st.w;
      ctx.stroke(new Path2D(st.d));
    }
  });
  return blur(mask, w, h, Math.max(1, dpi * 0.015));
}

function placeCentered(src, sw, sh, w, h) {
  const out = new Float32Array(w * h);
  const ox = Math.floor((w - sw) / 2), oy = Math.floor((h - sh) / 2);
  for (let y = 0; y < sh; y++) {
    const ty = y + oy;
    if (ty < 0 || ty >= h) continue;
    for (let x = 0; x < sw; x++) {
      const tx = x + ox;
      if (tx < 0 || tx >= w) continue;
      out[ty * w + tx] = src[y * sw + x];
    }
  }
  return out;
}

// ---------- the shape catalogue ----------
// occasion: which occasion lists it first. kind: flat silhouette, sculpted
// relief, or text-based. answer: what the back page calls it.

const petals = [0, 60, 120, 180, 240, 300].map((a) => ({
  e: [50 + 19 * Math.cos((a * Math.PI) / 180), 42 + 19 * Math.sin((a * Math.PI) / 180), 15, 10, a],
  h: 0.5, b: 0.1,
}));

export const SHAPES = [
  // --- Christmas, sculpted ---
  {
    id: 'santa', name: 'Santa', occasion: 'christmas', kind: 'sculpt', answer: 'Santa',
    vb: [104, 100], blend: 0.1,
    parts: [
      { e: [56, 48, 19, 20], h: 0.5, b: 0.1 },              // face
      { e: [74, 52, 10, 15], h: 0.4, b: 0.05 },             // back of the head
      { e: [47, 51, 10, 9], h: 0.65, b: 0.05 },             // cheek
      { e: [31, 49, 9.5, 8.5], h: 0.85, b: 0.05 },          // big round nose
      { e: [39, 61, 15, 6.5, -12], h: 0.72, b: 0.05 },      // moustache
      { e: [53, 75, 26, 19], h: 0.55, b: 0.05 },            // beard, one smooth mass
      { e: [45, 89, 15, 10], h: 0.5, b: 0.05 },             // beard tip
      { tube: [[36, 34, 6.5], [58, 36, 7], [78, 41, 6.5]], h: 0.62, b: 0.1 }, // fur hat band
      { tube: [[42, 28, 11], [57, 17, 10], [73, 11, 8], [87, 16, 6], [93, 28, 4.5]], h: 0.42, b: 0.12 }, // floppy hat
      { e: [93, 36, 8, 8], h: 0.62, b: 0.1 },               // pompom
      { path: ell(42, 44, 2.6, 2.2), carve: 0.18 },         // eye
    ],
  },
  {
    id: 'snowman', name: 'Snowman', occasion: 'christmas', kind: 'sculpt', answer: 'Snowman',
    vb: [80, 112],
    parts: [
      { e: [40, 88, 26, 22], h: 0.5, b: 0, hard: true },
      { e: [40, 56, 19, 17], h: 0.5, b: 0.08, hard: true },
      { e: [40, 32, 14, 13], h: 0.5, b: 0.15, hard: true },
      { path: 'M20 19h40v5H20z', r: 2, h: 0.2, b: 0.5, hard: true },   // hat brim
      { path: 'M27 0h26v20H27z', r: 3, h: 0.22, b: 0.45, hard: true }, // hat crown
      { cone: [48, 33, 9, 2.8], h: 0.32, b: 0.62, hard: true },         // carrot nose
    ],
  },
  {
    id: 'tree', name: 'Christmas tree', occasion: 'christmas', kind: 'sculpt', answer: 'Christmas tree',
    vb: [90, 110],
    parts: [
      { path: 'M37 90h16v16H37z', r: 4, h: 0.3, b: 0, hard: true },
      { path: 'M45 38L86 92L4 92Z', r: 10, h: 0.35, b: 0.05, hard: true },
      { path: 'M45 22L74 64L16 64Z', r: 9, h: 0.35, b: 0.2, hard: true },
      { path: 'M45 8L65 38L25 38Z', r: 8, h: 0.35, b: 0.35, hard: true },
      { path: starPath(45, 9, 5, 10, 4.5), profile: 'ridge', r: 4, h: 0.25, b: 0.62, hard: true },
    ],
  },
  {
    id: 'bell', name: 'Bell', occasion: 'christmas', kind: 'sculpt', answer: 'Bell',
    vb: [100, 100],
    parts: [
      { e: [50, 9, 8, 6], h: 0.4, b: 0.1 },
      { path: 'M50 12C30 12 27 30 25 52C23 66 15 73 11 79L89 79C85 73 77 66 75 52C73 30 70 12 50 12Z', profile: 'dome', h: 0.7, b: 0.05 },
      { path: 'M8 77h84v10H8z', r: 5, h: 0.4, b: 0.15 },
      { e: [50, 91, 8, 7], h: 0.5, b: 0.1 },
    ],
  },
  {
    id: 'candle', name: 'Candle', occasion: 'christmas', kind: 'sculpt', answer: 'Candle',
    vb: [64, 112],
    parts: [
      { e: [32, 103, 28, 7], h: 0.35, b: 0, hard: true },
      { path: 'M17 40h30v62H17z', r: 9, h: 0.5, b: 0.1, hard: true },
      { path: 'M32 4C43 17 45 28 32 37C19 28 21 17 32 4Z', r: 8, h: 0.4, b: 0.45, hard: true },
    ],
  },
  {
    id: 'bethlehem', name: 'Star of Bethlehem', occasion: 'christmas', kind: 'sculpt', answer: 'Star of Bethlehem',
    vb: [84, 112],
    parts: [
      { path: 'M42 2L49 33L82 40L49 47L42 110L35 47L2 40L35 33Z', profile: 'ridge', r: 16, h: 0.85, b: 0.08 },
    ],
  },
  // --- Birthday, sculpted ---
  {
    id: 'cake', name: 'Birthday cake', occasion: 'birthday', kind: 'sculpt', answer: 'Birthday cake',
    vb: [100, 100],
    parts: [
      { path: 'M8 62h84v32H8z', r: 10, h: 0.4, b: 0.05, hard: true },
      { path: 'M20 40h60v24H20z', r: 8, h: 0.4, b: 0.2, hard: true },
      ...[31, 50, 69].flatMap((x) => [
        { path: `M${x - 4.5} 18h9v24h-9z`, r: 3, h: 0.3, b: 0.3, hard: true },
        { path: `M${x} 1C${x + 7} 9 ${x + 7} 14 ${x} 17C${x - 7} 14 ${x - 7} 9 ${x} 1Z`, r: 4, h: 0.3, b: 0.5, hard: true },
      ]),
    ],
  },
  {
    id: 'balloons', name: 'Balloons', occasion: 'birthday', kind: 'sculpt', answer: 'Balloons',
    vb: [100, 120],
    parts: [
      { tube: [[30, 60, 2.2], [46, 116, 2.2]], h: 0.2, b: 0 },
      { tube: [[70, 56, 2.2], [52, 116, 2.2]], h: 0.2, b: 0 },
      { tube: [[50, 86, 2.2], [49, 116, 2.2]], h: 0.2, b: 0 },
      { e: [50, 62, 20, 24], h: 0.55, b: 0.15, hard: true },
      { e: [30, 34, 20, 24], h: 0.55, b: 0.03, hard: true },
      { e: [70, 30, 20, 24], h: 0.55, b: 0.35, hard: true },
    ],
  },
  { id: 'number', name: 'Big number', occasion: 'birthday', kind: 'number', answer: 'Number' },
  // --- General, sculpted ---
  {
    id: 'present', name: 'Wrapped present', occasion: 'general', kind: 'sculpt', answer: 'Present',
    vb: [100, 100],
    parts: [
      { path: 'M12 44h76v50H12z', r: 8, h: 0.35, b: 0.05, hard: true },
      { path: 'M6 30h88v16H6z', r: 6, h: 0.3, b: 0.2, hard: true },
      { path: 'M44 30h12v64H44z', r: 4, h: 0.18, b: 0.42, hard: true },
      { e: [35, 19, 16, 10, 20], h: 0.35, b: 0.35 },
      { e: [65, 19, 16, 10, -20], h: 0.35, b: 0.35 },
      { e: [50, 26, 7, 6], h: 0.4, b: 0.42 },
    ],
  },
  {
    id: 'roundheart', name: 'Rounded heart', occasion: 'general', kind: 'sculpt', answer: 'Heart',
    vb: [100, 96], parts: [{ path: HEART, profile: 'dome', h: 0.9, b: 0.05 }],
  },
  {
    id: 'roundstar', name: 'Rounded star', occasion: 'general', kind: 'sculpt', answer: 'Star',
    vb: [100, 100], parts: [{ path: starPath(50, 53, 5, 48, 21), profile: 'ridge', r: 22, h: 0.85, b: 0.08 }],
  },
  {
    id: 'smilesun', name: 'Smiling sun', occasion: 'general', kind: 'sculpt', answer: 'Sun',
    vb: [100, 100],
    parts: [
      { path: raysPath(50, 50, 12, 28, 48, 0.17), r: 4, h: 0.25, b: 0.05, hard: true },
      { e: [50, 50, 30, 30], h: 0.55, b: 0.25, hard: true },
      { path: 'M35 56Q50 72 65 56', stroke: 5, carve: 0.28 },
      { path: ell(40, 42, 3.5, 4) + ell(60, 42, 3.5, 4), carve: 0.22 },
    ],
  },
  {
    id: 'flower', name: 'Flower', occasion: 'general', kind: 'sculpt', answer: 'Flower',
    vb: [100, 112],
    parts: [
      { tube: [[50, 58, 3.2], [47, 110, 3.2]], h: 0.3, b: 0 },
      { e: [63, 88, 13, 6, -30], h: 0.35, b: 0.02 },
      ...petals,
      { e: [50, 42, 12, 12], h: 0.45, b: 0.45 },
    ],
  },
  { id: 'thankyou', name: 'THANK YOU', occasion: 'general', kind: 'text', text: 'THANK\nYOU', answer: 'Thank you' },
  // --- flat silhouettes (any occasion) ---
  {
    id: 'giftbox', name: 'Gift box', occasion: 'general', kind: 'flat', answer: 'Gift',
    vb: [100, 100],
    fill: [
      'M14 47h72v47H14z', 'M8 28h84v15H8z',
      'M50 28C36 4 14 8 22 22C26 28 40 29 50 28Z', 'M50 28C64 4 86 8 78 22C74 28 60 29 50 28Z',
    ],
  },
  { id: 'dollar', name: 'Dollar sign', occasion: 'general', kind: 'text', text: '$', answer: 'Money' },
  {
    id: 'elephant', name: 'Elephant', occasion: 'general', kind: 'flat', answer: 'Elephant',
    vb: [120, 92],
    fill: [
      ell(72, 44, 34, 24), ell(36, 36, 18, 17), ell(48, 30, 13, 17),
      'M44 54h13v32H44z', 'M61 58h12v28H61z', 'M85 56h12v30H85z', 'M97 52h10v32H97z',
    ],
    stroke: [
      { d: 'M23 42C15 54 11 66 15 78C17 83 24 83 22 76', w: 10 },
      { d: 'M105 38C112 44 112 52 109 58', w: 4 },
    ],
  },
  {
    id: 'wave', name: 'Wave', occasion: 'general', kind: 'flat', answer: 'Wave',
    vb: [120, 84],
    fill: ['M2 80C8 52 30 24 62 16C90 9 114 24 116 46C118 61 103 69 92 61C83 54 88 41 100 45C98 30 78 26 64 35C46 46 46 68 62 80Z'],
  },
  {
    id: 'sun', name: 'Sun', occasion: 'general', kind: 'flat', answer: 'Sun',
    vb: [100, 100], fill: [ell(50, 50, 25, 25), raysPath(50, 50, 10, 29, 48, 0.2)],
  },
  {
    id: 'snowflake', name: 'Snowflake', occasion: 'christmas', kind: 'flat', answer: 'Snowflake',
    vb: [100, 100],
    stroke: [
      { d: [0, 60, 120].map((a) => {
        const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
        return `M${50 - 44 * c} ${50 - 44 * s}L${50 + 44 * c} ${50 + 44 * s}`;
      }).join(''), w: 9 },
      { d: [0, 60, 120, 180, 240, 300].map((a) => {
        const r = (a * Math.PI) / 180;
        const px = 50 + 28 * Math.cos(r), py = 50 + 28 * Math.sin(r);
        const b = (d) => `${px + 13 * Math.cos(r + d)} ${py + 13 * Math.sin(r + d)}`;
        return `M${b(2.4)}L${px} ${py}L${b(-2.4)}`;
      }).join(''), w: 7 },
    ],
  },
  { id: 'heart', name: 'Heart', occasion: 'general', kind: 'flat', answer: 'Heart', vb: [100, 96], fill: [HEART] },
  { id: 'star', name: 'Star', occasion: 'general', kind: 'flat', answer: 'Star', vb: [100, 100], fill: [starPath(50, 53, 5, 48, 20)] },
];

export const shapeById = (id) => SHAPES.find((s) => s.id === id);

/** Shapes for an occasion: that occasion's own first, then all the others. */
export function shapesFor(occasion) {
  return [...SHAPES.filter((s) => s.occasion === occasion), ...SHAPES.filter((s) => s.occasion !== occasion)];
}

/** Depth map for one shape, fitted inside a w x h box. */
export function shapeDepth(id, w, h, dpi, number) {
  const s = shapeById(id);
  if (!s) return new Float32Array(w * h);
  if (s.kind === 'sculpt') return sculptDepth(s, w, h);
  if (s.kind === 'flat') return flatDepth(s, w, h, dpi);
  if (s.kind === 'number') return textDepth(String(number || '40').replace(/\D/g, '').slice(0, 3) || '40', w, h, dpi, { rounded: true });
  return textDepth(s.text, w, h, dpi);
}

/** What the gift says in plain words, for the back page and the small print. */
export function answerText(gift) {
  const word = textLines(gift.text).join(' ');
  const s = shapeById(gift.shape);
  let shapeWord = s ? s.answer : '';
  if (s && s.kind === 'number') shapeWord = String(gift.number || '40');
  if (gift.mode === 'text') return word;
  if (gift.mode === 'shape') return shapeWord;
  return [shapeWord, word].filter(Boolean).join(' + ');
}

// ---------- the whole field ----------

/**
 * Lays out the gift in a field of w x h pixels and returns its depth map.
 * gift = { mode: 'text' | 'shape' | 'both', text, shape, number }
 */
export function giftDepth(gift, w, h, dpi) {
  const out = new Float32Array(w * h);
  // Keep a band of flat paper around the picture. On the left and right it
  // must be at least half a repeat, so both eyes' points for the outermost
  // letters still land inside the field; a little more gives room to lock on.
  const padX = Math.round(Math.min(dpi * 0.6, w * 0.1));
  const padY = Math.round(Math.min(dpi * 0.4, h * 0.06));
  const boxes = layoutBoxes(gift.mode, w - 2 * padX, h - 2 * padY);
  for (const b of boxes) {
    const bw = Math.round(b.w), bh = Math.round(b.h);
    if (bw < 4 || bh < 4) continue;
    const d = b.part === 'text' ? textDepth(gift.text, bw, bh, dpi) : shapeDepth(gift.shape, bw, bh, dpi, gift.number);
    const ox = padX + Math.round(b.x), oy = padY + Math.round(b.y);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const v = d[y * bw + x];
        if (v > out[(y + oy) * w + x + ox]) out[(y + oy) * w + x + ox] = v;
      }
    }
  }
  return out;
}

/** Where the shape and the word go. Shape plus word sit well apart. */
export function layoutBoxes(mode, w, h) {
  if (mode === 'text') return [{ part: 'text', x: 0, y: h * 0.03, w, h: h * 0.94 }];
  if (mode === 'shape') return [{ part: 'shape', x: w * 0.05, y: h * 0.05, w: w * 0.9, h: h * 0.9 }];
  const gap = 0.12;
  if (h >= w) {
    const each = (h * (1 - gap)) / 2;
    return [
      { part: 'shape', x: w * 0.08, y: 0, w: w * 0.84, h: each },
      { part: 'text', x: 0, y: each + h * gap, w, h: each },
    ];
  }
  const each = (w * (1 - gap)) / 2;
  return [
    { part: 'shape', x: 0, y: h * 0.08, w: each, h: h * 0.84 },
    { part: 'text', x: each + w * gap, y: 0, w: each, h },
  ];
}

/** Size, in inches, of the box the text gets, for the text-length check. */
export function textBoxInches(mode, fieldWIn, fieldHIn) {
  const pw = fieldWIn - 2 * Math.min(0.6, fieldWIn * 0.1);
  const ph = fieldHIn - 2 * Math.min(0.4, fieldHIn * 0.06);
  const b = layoutBoxes(mode === 'shape' ? 'text' : mode, pw, ph).find((x) => x.part === 'text');
  return { w: b.w, h: b.h };
}

/** A shaded picture of a depth map, for thumbnails. */
export function shadeDepth(depth, w, h, color = [70, 90, 140]) {
  const img = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const z = depth[i];
      const zx = (depth[i + (x < w - 1 ? 1 : 0)] - depth[i - (x > 0 ? 1 : 0)]) * w * 0.6;
      const zy = (depth[i + (y < h - 1 ? w : 0)] - depth[i - (y > 0 ? w : 0)]) * w * 0.6;
      const n = 1 / Math.sqrt(zx * zx + zy * zy + 1);
      const light = Math.max(0, (-zx * -0.5 + -zy * -0.6 + 0.62) * n);
      const o = i * 4;
      if (z < 0.01) {
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 246;
      } else {
        const k = 0.35 + 0.65 * light;
        img.data[o] = Math.min(255, color[0] + 150 * k);
        img.data[o + 1] = Math.min(255, color[1] + 140 * k);
        img.data[o + 2] = Math.min(255, color[2] + 110 * k);
      }
      img.data[o + 3] = 255;
    }
  }
  return img;
}
