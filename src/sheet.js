// Lays out and draws one gift sheet: the wrapped-present front and the
// "how to see it" back, at any size and resolution. All sizes in inches
// unless a name ends in Px.

import { renderStereogram } from './stereogram.js';
import { giftDepth, answerText, makeCanvas, textBoxInches, checkText } from './depth.js';
import { makeTile, ribbonColor, paperById } from './textures.js';

export const PRINT_DPI = 300;
export const REPEAT_IN = 1; // pattern repeat on paper
export const DEPTH_FRACTION = 0.1; // depth range as a fraction of the repeat
export const COPYRIGHT = '© 2026 Michael A. Heroux. Code under MIT, content under CC BY 4.0.';

export const SIZE_PRESETS = [
  { id: 'letter', name: 'Full letter sheet', w: 8.5, h: 11 },
  { id: 'small', name: 'Cereal box, small', w: 6.5, h: 9.5 },
  { id: 'regular', name: 'Cereal box, regular', w: 7.5, h: 11 },
  { id: 'family', name: 'Cereal box, family size', w: 8, h: 12 },
  { id: 'custom', name: 'Custom size' },
];

const PAGES = [
  { name: 'letter', w: 8.5, h: 11 },
  { name: 'letter (landscape)', w: 11, h: 8.5 },
  { name: 'legal', w: 8.5, h: 14 },
  { name: 'legal (landscape)', w: 14, h: 8.5 },
];

export function sheetSize(sheet) {
  const p = SIZE_PRESETS.find((s) => s.id === sheet.size.preset);
  if (p && p.w) return { w: p.w, h: p.h };
  return { w: +sheet.size.w || 8.5, h: +sheet.size.h || 11 };
}

/** Which paper a sheet prints on, or a plain-words reason it can't. */
export function pageFor(w, h) {
  if (!(w >= 4 && h >= 4)) return { error: 'The sheet needs to be at least 4 × 4 inches for the 3D picture to fit.' };
  const page = PAGES.find((p) => w <= p.w + 1e-6 && h <= p.h + 1e-6);
  if (!page) return { error: 'That is bigger than legal paper (8.5 × 14 in), so it can\'t be printed. Try a smaller size.' };
  return { page };
}

export function layout(w, h) {
  const k = Math.max(0.6, Math.min(1.15, Math.min(w / 8.5, h / 11)));
  const m = Math.min(0.75, w * 0.11);
  const top = 1.75 * k;
  const bottom = 0.75;
  const field = { x: m, y: top, w: w - 2 * m, h: h - top - bottom };
  const gap = 0.1;
  const band = 0.2 * k;
  const bow = { x: m + field.w * 0.26, y: top - gap - band / 2, s: 1.05 * k };
  const tagX = bow.x + 0.95 * bow.s;
  const tag = { x: tagX, y: 0.22 * k, w: Math.min(3.1 * k, w - m * 0.6 - tagX), h: Math.min(1.05 * k, top - gap - band - 0.34 * k) };
  return { k, m, top, bottom, field, gap, band, bow, tag };
}

export function fieldSize(sheet) {
  const { w, h } = sheetSize(sheet);
  return layout(w, h).field;
}

/** Text-length warnings for a sheet, at its chosen size. */
export function textWarnings(sheet) {
  if (sheet.gift.mode === 'shape') return [];
  const f = fieldSize(sheet);
  return checkText(sheet.gift.text, textBoxInches(sheet.gift.mode, f.w, f.h)).warnings;
}

export function defaultMessage(sheet) {
  const ans = answerText(sheet.gift) || 'your gift';
  const to = sheet.to ? `To ${sheet.to}: ` : '';
  const from = sheet.from ? ` From ${sheet.from}` : '';
  return `${to}${ans}.${from}`.trim();
}

export function messageOf(sheet) {
  return sheet.messageAuto !== false ? defaultMessage(sheet) : sheet.message || '';
}

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = wd; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// ---------- front ----------

/**
 * Draws the front of a sheet at `dpi` and returns the canvas.
 * Yields to the browser once before the heavy work so the page can repaint.
 */
export async function renderFront(sheet, dpi) {
  const { w, h } = sheetSize(sheet);
  const L = layout(w, h);
  const u = (v) => v * dpi;
  const c = makeCanvas(u(w), u(h));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  await nextFrame();

  // The 3D field.
  const fx = Math.round(u(L.field.x)), fy = Math.round(u(L.field.y));
  const fw = Math.round(u(L.field.w)), fh = Math.round(u(L.field.h));
  const repeatPx = Math.round(REPEAT_IN * dpi);
  const depthPx = Math.max(2, Math.round(repeatPx * DEPTH_FRACTION));
  const depth = giftDepth(sheet.gift, fw, fh, dpi);
  const tile = makeTile(sheet.paper, repeatPx, sheet.seed, sheet.bw);
  const tileData = tile.getContext('2d').getImageData(0, 0, repeatPx, repeatPx);
  const img = renderStereogram({
    depth, width: fw, height: fh, tile: tileData, repeatPx, depthPx,
    originX: Math.round((sheet.seed % 997) / 997 * repeatPx), originY: 0,
  });
  ctx.putImageData(img, fx, fy);
  tile.width = tile.height = 0;

  drawRibbonFrame(ctx, L, u, sheet);
  drawTag(ctx, L, u, sheet, w);
  drawBow(ctx, L, u, sheet);

  // Small-print answer, bottom right, outside the field.
  if (!sheet.mystery?.on) {
    const msg = messageOf(sheet);
    if (msg) {
      ctx.save();
      const fs = u(0.085);
      ctx.font = `${fs}px ${SANS}`;
      ctx.fillStyle = '#6b6b6b';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      const lines = wrapText(ctx, msg, u(L.field.w * 0.55)).slice(0, 3);
      const baseY = u(h) - u(L.bottom) * 0.38;
      lines.forEach((l, i) => ctx.fillText(l, u(w - L.m), baseY - (lines.length - 1 - i) * fs * 1.25));
      ctx.restore();
    }
  }

  // Optional guide dots, bottom left, one repeat apart.
  if (sheet.guideDots) {
    const y = u(h) - u(L.bottom) * 0.3; // below the ribbon
    const r = u(0.06);
    ctx.fillStyle = '#222';
    for (const x of [L.m + 0.3, L.m + 0.3 + REPEAT_IN]) {
      ctx.beginPath(); ctx.arc(u(x), y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  return c;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function drawRibbonFrame(ctx, L, u, sheet) {
  const col = ribbonColor(sheet.paper);
  const { field, gap, band } = L;
  const x0 = field.x - gap - band, y0 = field.y - gap - band;
  const W = field.w + 2 * (gap + band), H = field.h + 2 * (gap + band);
  ctx.save();
  // Band: an outer rectangle minus the inner one.
  ctx.beginPath();
  ctx.rect(u(x0), u(y0), u(W), u(H));
  ctx.rect(u(x0 + band), u(y0 + band), u(W - 2 * band), u(H - 2 * band));
  ctx.fillStyle = col;
  ctx.fill('evenodd');
  // Satin sheen: a light line down the middle of the band.
  ctx.strokeStyle = shade(col, 0.45);
  ctx.lineWidth = u(band * 0.12);
  ctx.strokeRect(u(x0 + band / 2), u(y0 + band / 2), u(W - band), u(H - band));
  ctx.strokeStyle = shade(col, -0.3);
  ctx.lineWidth = Math.max(1, u(0.008));
  ctx.strokeRect(u(x0), u(y0), u(W), u(H));
  ctx.strokeRect(u(x0 + band), u(y0 + band), u(W - 2 * band), u(H - 2 * band));
  ctx.restore();
}

function drawBow(ctx, L, u, sheet) {
  const col = ribbonColor(sheet.paper);
  const dark = shade(col, -0.35);
  const light = shade(col, 0.35);
  const { x, y, s } = L.bow;
  const maxTail = L.gap + L.band / 2 - 0.02; // tails stop short of the field
  ctx.save();
  ctx.translate(u(x), u(y));
  ctx.lineJoin = 'round';
  // Tails, lying along the ribbon.
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(u(dir * 0.62 * s), u(maxTail));
    ctx.lineTo(u(dir * 0.52 * s), u(maxTail * 0.35));
    ctx.lineTo(u(dir * 0.66 * s), u(-0.08 * s));
    ctx.closePath();
    ctx.fillStyle = dir < 0 ? dark : col;
    ctx.fill();
  }
  // Loops.
  for (const dir of [-1, 1]) {
    const lp = (k) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(u(dir * 0.18 * s * k), u(-0.62 * s * k), u(dir * 0.86 * s * k), u(-0.7 * s * k), u(dir * 0.8 * s * k), u(-0.2 * s * k));
      ctx.bezierCurveTo(u(dir * 0.77 * s * k), u(0.06 * s * k), u(dir * 0.35 * s * k), u(0.1 * s * k), 0, 0);
      ctx.closePath();
    };
    lp(1);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1, u(0.012));
    ctx.stroke();
    lp(0.62);
    ctx.fillStyle = dark;
    ctx.fill();
    // highlight
    ctx.beginPath();
    ctx.moveTo(u(dir * 0.1 * s), u(-0.18 * s));
    ctx.quadraticCurveTo(u(dir * 0.35 * s), u(-0.58 * s), u(dir * 0.7 * s), u(-0.45 * s));
    ctx.strokeStyle = light;
    ctx.lineWidth = u(0.035 * s);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // Knot.
  ctx.beginPath();
  ctx.ellipse(0, u(-0.03 * s), u(0.15 * s), u(0.13 * s), 0, 0, Math.PI * 2);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, u(0.012));
  ctx.stroke();
  ctx.restore();
}

function drawTag(ctx, L, u, sheet, w) {
  const t = L.tag;
  if (t.w < 1 || t.h < 0.4) return;
  const k = L.k;
  ctx.save();
  // String from the bow knot to the tag's hole.
  const hole = { x: t.x + 0.2 * k, y: t.y + t.h / 2 };
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = Math.max(1, u(0.014));
  ctx.beginPath();
  ctx.moveTo(u(L.bow.x + 0.05), u(L.bow.y - 0.05));
  ctx.bezierCurveTo(u(L.bow.x + 0.45 * k), u(L.bow.y + 0.05), u(hole.x - 0.45 * k), u(hole.y + 0.35 * k), u(hole.x), u(hole.y));
  ctx.stroke();

  ctx.translate(u(t.x), u(t.y));
  ctx.rotate((-2.5 * Math.PI) / 180);
  const cut = Math.min(0.28 * k, t.h * 0.3);
  const shapeTag = () => {
    ctx.beginPath();
    ctx.moveTo(u(cut), 0);
    ctx.lineTo(u(t.w), 0);
    ctx.lineTo(u(t.w), u(t.h));
    ctx.lineTo(u(cut), u(t.h));
    ctx.lineTo(0, u(t.h - cut));
    ctx.lineTo(0, u(cut));
    ctx.closePath();
  };
  shapeTag();
  ctx.fillStyle = '#fbf3df';
  ctx.fill();
  ctx.strokeStyle = '#b89a62';
  ctx.lineWidth = Math.max(1, u(0.016));
  ctx.stroke();
  // Hole with a reinforcing ring.
  ctx.beginPath();
  ctx.arc(u(0.2 * k), u(t.h / 2), u(0.06 * k), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#c9b27f';
  ctx.lineWidth = Math.max(1, u(0.025));
  ctx.stroke();

  // To and From, in plain readable text.
  const x0 = 0.42 * k;
  const maxW = t.w - x0 - 0.15 * k;
  const lines = [['To:', sheet.to || ''], ['From:', sheet.from || '']];
  let fs = 0.2 * Math.min(1, k * 1.05); // about 14pt on a full sheet
  const labelFont = (f) => `italic ${u(f)}px ${SERIF}`;
  const nameFont = (f) => `600 ${u(f)}px ${SANS}`;
  const widthAt = (f) => Math.max(...lines.map(([a, b]) => {
    ctx.font = labelFont(f); const wa = ctx.measureText(a + ' ').width;
    ctx.font = nameFont(f); return wa + ctx.measureText(b).width;
  }));
  while (fs > 0.12 && widthAt(fs) > u(maxW)) fs -= 0.005;
  const lineH = fs * 1.55;
  const startY = t.h / 2 - lineH / 2 + fs * 0.35;
  lines.forEach(([label, name], i) => {
    const y = u(startY + i * lineH);
    ctx.font = labelFont(fs);
    ctx.fillStyle = '#7a5c2e';
    ctx.fillText(label, u(x0), y);
    const lw = ctx.measureText(label + ' ').width;
    ctx.font = nameFont(fs);
    ctx.fillStyle = '#2b2b2b';
    let text = name;
    while (text && ctx.measureText(text).width > u(maxW) - lw) text = text.slice(0, -2) + '…';
    if (text) ctx.fillText(text, u(x0) + lw, y);
    else {
      ctx.strokeStyle = '#b89a62';
      ctx.lineWidth = Math.max(1, u(0.01));
      ctx.beginPath(); ctx.moveTo(u(x0) + lw, y + u(0.03)); ctx.lineTo(u(x0 + maxW), y + u(0.03)); ctx.stroke();
    }
  });
  ctx.restore();
}

// ---------- back ----------

export const HOW_TO = [
  'Hold the front of the sheet right up to your nose. It will look blurry: that\'s fine.',
  'Relax your eyes and stare "through" the paper, as if at something far away behind it.',
  'Very slowly move the sheet away from your face. Keep your eyes relaxed; don\'t focus on the pattern.',
  'When the wrapping paper starts to look deep, hold still. The hidden gift will float up out of it.',
];

/** Draws the back of a sheet. The answer sits on a fold-up flap at the bottom. */
export async function renderBack(sheet, dpi) {
  const { w, h } = sheetSize(sheet);
  const L = layout(w, h);
  const u = (v) => v * dpi;
  const c = makeCanvas(u(w), u(h));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  await nextFrame();
  const k = L.k;
  const m = Math.max(0.5, L.m);
  const col = ribbonColor(sheet.paper);
  const flapH = h * 0.4;
  const foldY = h - flapH;
  const textW = w - 2 * m;

  // Top part: how to see it.
  let y = m + 0.1;
  ctx.fillStyle = shade(col, -0.2);
  ctx.font = `700 ${u(0.3 * k)}px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('There\'s a gift hidden in this wrapping paper', u(m), u(y + 0.25 * k), u(textW));
  y += 0.55 * k;
  ctx.fillStyle = '#333';
  ctx.font = `600 ${u(0.17 * k)}px ${SANS}`;
  ctx.fillText('How to see it', u(m), u(y));
  y += 0.32 * k;
  const fs = 0.145 * k;
  ctx.font = `${u(fs)}px ${SANS}`;
  HOW_TO.forEach((step, i) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(u(m + 0.11 * k), u(y - fs * 0.35), u(0.11 * k), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${u(fs * 0.95)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), u(m + 0.11 * k), u(y - fs * 0.35 + fs * 0.34));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#333';
    ctx.font = `${u(fs)}px ${SANS}`;
    const lines = wrapText(ctx, step, u(textW - 0.35 * k));
    lines.forEach((l, j) => ctx.fillText(l, u(m + 0.35 * k), u(y + j * fs * 1.35)));
    y += lines.length * fs * 1.35 + fs * 0.6;
  });
  ctx.fillStyle = '#555';
  ctx.font = `italic ${u(fs * 0.92)}px ${SANS}`;
  const tips = [
    sheet.guideDots
      ? 'Tip: look at the two dots at the bottom and relax your eyes until they look like three.'
      : 'Tip: give it a minute or two. Some people see it at once, some take a while, and some never do.',
  ];
  for (const t of tips) for (const l of wrapText(ctx, t, u(textW))) { ctx.fillText(l, u(m), u(y)); y += fs * 1.3; }
  y += fs * 0.4;
  // To / From.
  ctx.fillStyle = '#333';
  ctx.font = `600 ${u(fs * 1.1)}px ${SANS}`;
  if (sheet.to) { ctx.fillText(`To: ${sheet.to}`, u(m), u(y), u(textW)); y += fs * 1.5; }
  if (sheet.from) { ctx.fillText(`From: ${sheet.from}`, u(m), u(y), u(textW)); y += fs * 1.5; }

  // Copyright, just above the fold.
  ctx.fillStyle = '#888';
  ctx.font = `${u(0.075)}px ${SANS}`;
  ctx.fillText(COPYRIGHT, u(m), u(foldY - 0.14), u(textW));

  // Fold line.
  ctx.strokeStyle = '#999';
  ctx.lineWidth = Math.max(1, u(0.01));
  ctx.setLineDash([u(0.08), u(0.06)]);
  ctx.beginPath(); ctx.moveTo(u(0.25), u(foldY)); ctx.lineTo(u(w - 0.25), u(foldY)); ctx.stroke();
  ctx.setLineDash([]);

  // The flap, printed upside down so it reads the right way up when folded
  // over the front.
  ctx.save();
  ctx.translate(u(w), u(h));
  ctx.rotate(Math.PI);
  ctx.translate(0, 0);
  drawFlap(ctx, sheet, u, w, flapH, k, m, col);
  ctx.restore();
  ctx.fillStyle = '#888';
  ctx.font = `italic ${u(0.085)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('✂ fold this strip up over the front to peek at the answer', u(w / 2), u(foldY - 0.03 - 0.0), u(textW));
  return c;
}

function drawFlap(ctx, sheet, u, w, flapH, k, m, col) {
  // Coordinates here run from the bottom edge of the sheet (now at top).
  const textW = w - 2 * m;
  let y = 0.45;
  ctx.textAlign = 'center';
  ctx.fillStyle = shade(col, -0.2);
  ctx.font = `700 ${u(0.22 * k)}px ${SERIF}`;
  ctx.fillText('Peek here if you\'re stuck', u(w / 2), u(y), u(textW));
  y += 0.15;
  if (sheet.mystery?.on && sheet.mystery.where === 'slip') {
    ctx.fillStyle = '#444';
    ctx.font = `${u(0.16 * k)}px ${SANS}`;
    ctx.fillText('The answer is on a separate answer slip.', u(w / 2), u(y + 0.6), u(textW));
    return;
  }
  // Silhouette of the hidden shape, left; answer text, right.
  // (A hidden word alone needs no silhouette: the answer says it plainly.)
  const silH = flapH - y - 0.5;
  const silW = sheet.gift.mode === 'text' ? 0 : Math.min(textW * 0.42, silH * 1.1);
  if (silW > 0.5 && silH > 0.5) {
    const dpi = 60;
    const pw = Math.round(silW * dpi), ph = Math.round(silH * dpi);
    const d = giftDepth(sheet.gift, pw, ph, dpi);
    const sc = makeCanvas(pw, ph);
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(pw, ph);
    const n = parseInt('3a3f4b', 16);
    for (let i = 0; i < d.length; i++) {
      const a = Math.min(1, Math.max(0, (d[i] - 0.03) * 12));
      img.data[i * 4] = n >> 16; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255;
      img.data[i * 4 + 3] = a * 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sc, u(m), u(y), u(silW), u(silH));
  }
  const ax = m + silW + (textW - silW) / 2;
  const aw = textW - silW - (silW ? 0.2 : 0);
  const ans = answerText(sheet.gift) || '';
  ctx.fillStyle = '#222';
  let fs = 0.55 * k;
  ctx.font = `900 ${u(fs)}px ${SANS}`;
  while (fs > 0.2 && ctx.measureText(ans).width > u(aw)) { fs -= 0.02; ctx.font = `900 ${u(fs)}px ${SANS}`; }
  const ay = y + silH * 0.42;
  ctx.fillText(ans, u(ax), u(ay));
  const msg = messageOf(sheet);
  if (msg) {
    ctx.fillStyle = '#444';
    const mf = 0.15 * k;
    ctx.font = `${u(mf)}px ${SANS}`;
    wrapText(ctx, msg, u(aw)).slice(0, 4).forEach((l, i) => ctx.fillText(l, u(ax), u(ay + 0.4 * k + i * mf * 1.35)));
  }
  ctx.textAlign = 'left';
}

// ---------- pages ----------

/**
 * Puts a sheet canvas in the middle of its printer page, with light trim
 * marks where the page is bigger than the sheet.
 */
export function composePage(sheetCanvas, sheet, dpi) {
  const { w, h } = sheetSize(sheet);
  const { page } = pageFor(w, h);
  const u = (v) => v * dpi;
  const c = makeCanvas(u(page.w), u(page.h));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const ox = (page.w - w) / 2, oy = (page.h - h) / 2;
  ctx.drawImage(sheetCanvas, Math.round(u(ox)), Math.round(u(oy)));
  drawTrimMarks(ctx, u, ox, oy, w, h, page);
  return { canvas: c, page };
}

function drawTrimMarks(ctx, u, ox, oy, w, h, page) {
  // Marks sit outside the sheet where there's printable room. Where the
  // sheet runs to (or nearly to) the page edge, printers can't print there,
  // so the mark goes just inside the sheet's white border instead, along
  // the cut line.
  const off = 0.06, len = 0.3, room = 0.35, edge = 0.28;
  ctx.strokeStyle = '#9a9a9a';
  ctx.lineWidth = Math.max(1, u(0.006));
  ctx.beginPath();
  const seg = (x0, y0, x1, y1) => { ctx.moveTo(u(x0), u(y0)); ctx.lineTo(u(x1), u(y1)); };
  // Left and right cut lines (only if the sheet is narrower than the page).
  if (ox > 0.01) for (const x of [ox, ox + w]) {
    if (oy >= room) {
      seg(x, oy - off, x, oy - Math.min(off + len, oy));
      seg(x, oy + h + off, x, oy + h + Math.min(off + len, oy));
    } else {
      const top = Math.max(oy, edge), bot = Math.min(oy + h, page.h - edge);
      seg(x, top, x, top + len);
      seg(x, bot, x, bot - len);
    }
  }
  // Top and bottom cut lines (only if the sheet is shorter than the page).
  if (oy > 0.01) for (const y of [oy, oy + h]) {
    if (ox >= room) {
      seg(ox - off, y, ox - Math.min(off + len, ox), y);
      seg(ox + w + off, y, ox + w + Math.min(off + len, ox), y);
    } else {
      const left = Math.max(ox, edge), right = Math.min(ox + w, page.w - edge);
      seg(left, y, left + len, y);
      seg(right, y, right - len, y);
    }
  }
  ctx.stroke();
}

/** A page of cut-apart answer slips for mystery-mode sheets. */
export function renderSlips(sheets, dpi) {
  const u = (v) => v * dpi;
  const pages = [];
  const perPage = 8;
  for (let p = 0; p < sheets.length; p += perPage) {
    const c = makeCanvas(u(8.5), u(11));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#444';
    ctx.font = `600 ${u(0.18)}px ${SANS}`;
    ctx.fillText('Answer slips: cut apart and hand out when someone is stuck', u(0.5), u(0.7));
    sheets.slice(p, p + perPage).forEach((s, i) => {
      const x = 0.5 + (i % 2) * 3.85, y = 1.0 + Math.floor(i / 2) * 2.35;
      ctx.strokeStyle = '#aaa';
      ctx.setLineDash([u(0.06), u(0.05)]);
      ctx.lineWidth = Math.max(1, u(0.01));
      ctx.strokeRect(u(x), u(y), u(3.6), u(2.1));
      ctx.setLineDash([]);
      ctx.fillStyle = '#7a5c2e';
      ctx.font = `italic ${u(0.15)}px ${SERIF}`;
      ctx.fillText(s.to ? `For ${s.to}` : 'The hidden gift', u(x + 0.2), u(y + 0.38), u(3.2));
      ctx.fillStyle = '#222';
      ctx.font = `900 ${u(0.34)}px ${SANS}`;
      ctx.fillText(answerText(s.gift), u(x + 0.2), u(y + 0.95), u(3.2));
      ctx.fillStyle = '#444';
      ctx.font = `${u(0.13)}px ${SANS}`;
      wrapText(ctx, messageOf(s), u(3.2)).slice(0, 4).forEach((l, j) => ctx.fillText(l, u(x + 0.2), u(y + 1.3 + j * 0.18)));
    });
    ctx.fillStyle = '#888';
    ctx.font = `${u(0.075)}px ${SANS}`;
    ctx.fillText(COPYRIGHT, u(0.5), u(10.6));
    pages.push({ canvas: c, page: { name: 'letter', w: 8.5, h: 11 } });
  }
  return pages;
}

export function nextFrame() {
  return new Promise((r) => setTimeout(r, 0));
}

export { paperById };
