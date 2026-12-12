// Wrapping-paper textures, drawn in code.
//
// Each paper is a seamless square tile exactly one pattern repeat (one inch
// on paper) wide. Tiles are drawn in unit coordinates (0..1), so the same
// paper renders at screen size or at 300 dpi.
//
// A stereogram needs the tile to have no shorter sideways repeat of its own,
// or the eyes can lock on at the wrong spacing. So motifs are placed
// irregularly, stripes vary in width and colour, and every paper gets a
// sprinkle of small speckles to keep it busy.
//
// To add a paper: add one entry to PAPERS. To add an occasion: add one entry
// to OCCASIONS and give some papers that occasion id.

import { makeCanvas } from './depth.js';

export const OCCASIONS = [
  { id: 'christmas', name: 'Christmas', blurb: 'Snowflakes, holly, stars and carols' },
  { id: 'birthday', name: 'Birthday', blurb: 'Balloons, confetti and cake' },
  { id: 'general', name: 'General', blurb: 'Dots, stripes, stars: any occasion' },
];

/** Small seeded random number generator, so a sheet reprints identically. */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- drawing helpers (unit coordinates) ----------

/** Draws a motif nine times, shifted by whole tiles, so it wraps seamlessly. */
function wrap(ctx, fn) {
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
    ctx.save();
    ctx.translate(dx, dy);
    fn();
    ctx.restore();
  }
}

function speckle(ctx, r, colors, n = 220, size = 0.006) {
  for (let i = 0; i < n; i++) {
    const x = r(), y = r(), s = size * (0.5 + r());
    ctx.fillStyle = colors[(r() * colors.length) | 0];
    wrap(ctx, () => {
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function at(ctx, x, y, s, a, fn) {
  wrap(ctx, () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(s, s);
    fn();
    ctx.restore();
  });
}

const pick = (r, list) => list[(r() * list.length) | 0];

function star(ctx, n, ro, ri) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? ri : ro;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    ctx.lineTo(rr * Math.cos(a), rr * Math.sin(a));
  }
  ctx.closePath();
}

function snowflake(ctx, rad, w) {
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const c = Math.cos(a), s = Math.sin(a);
    ctx.moveTo(0, 0);
    ctx.lineTo(rad * c, rad * s);
    const bx = rad * 0.55 * c, by = rad * 0.55 * s;
    for (const d of [0.6, -0.6]) {
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + rad * 0.32 * Math.cos(a + d), by + rad * 0.32 * Math.sin(a + d));
    }
  }
  ctx.stroke();
}

// Ctx text sizes are in tile units, but canvas fonts need >= 1px; the tile
// is drawn at a scale where 1 unit = S pixels, so scale fonts via transform.
function unitText(ctx, text, size, color, font = 'italic 700 1px Georgia, "Times New Roman", serif') {
  ctx.save();
  ctx.scale(size, size);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------- the papers ----------

/**
 * Irregular, fairly even placement that wraps around the tile edges
 * (dart throwing with a minimum spacing).
 */
function dart(r, n, minD) {
  const pts = [];
  for (let tries = 0; pts.length < n && tries < n * 60; tries++) {
    const x = r(), y = r();
    const ok = pts.every((p) => {
      let dx = Math.abs(p.x - x), dy = Math.abs(p.y - y);
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      return dx * dx + dy * dy > minD * minD;
    });
    if (ok) pts.push({ x, y, s: 0.8 + r() * 0.45, a: (r() - 0.5) * 1.2, c: r() });
  }
  return pts;
}

/** Diagonal stripes made of short dashes, so no long edge runs across the tile. */
function dashedStripes(ctx, r, colors, n, width) {
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const c0 = i / n + (r() - 0.5) * 0.04;
    let t = r() * 0.1;
    while (t < 1) {
      const len = 0.05 + r() * 0.1;
      const t1 = Math.min(1, t + len);
      ctx.strokeStyle = pick(r, colors);
      const x0 = c0 + t, x1 = c0 + t1;
      wrap(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x0, t);
        ctx.lineTo(x1, t1);
        ctx.stroke();
      });
      t = t1 + 0.025 + r() * 0.04;
    }
  }
}

function candyCane(ctx) {
  ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0.13);
    ctx.lineTo(0, -0.05);
    ctx.arc(0.045, -0.05, 0.045, Math.PI, 0);
    ctx.lineTo(0.09, -0.03);
  };
  path();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.strokeStyle = RED;
  ctx.lineWidth = 0.05;
  ctx.lineCap = 'butt';
  ctx.setLineDash([0.022, 0.018]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 0.004;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function ornament(ctx, c) {
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.arc(0, 0, 0.065, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-0.062, -0.012, 0.124, 0.024);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(-0.022, -0.026, 0.014, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9c27a';
  ctx.fillRect(-0.018, -0.083, 0.036, 0.022);
  ctx.strokeStyle = '#d9c27a'; ctx.lineWidth = 0.006;
  ctx.beginPath(); ctx.arc(0, -0.093, 0.011, 0, Math.PI * 2); ctx.stroke();
}

function hollySprig(ctx, leaf) {
  ctx.save(); ctx.rotate(-0.5); leaf(ctx); ctx.restore();
  ctx.save(); ctx.rotate(Math.PI + 0.5); leaf(ctx); ctx.restore();
  ctx.save(); ctx.rotate(Math.PI / 2 + 0.1); ctx.scale(0.8, 0.8); leaf(ctx); ctx.restore();
  ctx.fillStyle = RED;
  for (const [bx, by] of [[0, -0.024], [-0.022, 0.006], [0.02, 0.01]]) {
    ctx.beginPath(); ctx.arc(bx, by, 0.02, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (const [bx, by] of [[-0.006, -0.03], [-0.028, 0], [0.014, 0.004]]) {
    ctx.beginPath(); ctx.arc(bx, by, 0.005, 0, Math.PI * 2); ctx.fill();
  }
}

function hollyLeaf(color) {
  return (ctx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 0; i <= 6; i++) ctx.lineTo(i * 0.026, -0.02 - (i % 2) * 0.014);
    for (let i = 6; i >= 0; i--) ctx.lineTo(i * 0.026, 0.02 + (i % 2) * 0.014);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.004;
    ctx.beginPath(); ctx.moveTo(0.01, 0); ctx.lineTo(0.15, 0); ctx.stroke();
  };
}

function snowman(ctx) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#6f9fc2'; ctx.lineWidth = 0.005;
  for (const [y, rad] of [[0.05, 0.05], [-0.022, 0.036], [-0.074, 0.027]]) {
    ctx.beginPath(); ctx.arc(0, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#222';
  ctx.fillRect(-0.026, -0.104, 0.052, 0.009);
  ctx.fillRect(-0.016, -0.136, 0.032, 0.034);
  ctx.beginPath(); ctx.arc(-0.01, -0.08, 0.004, 0, 7); ctx.arc(0.01, -0.08, 0.004, 0, 7); ctx.fill();
  ctx.fillStyle = '#f08a24';
  ctx.beginPath(); ctx.moveTo(0, -0.072); ctx.lineTo(0.036, -0.066); ctx.lineTo(0, -0.062); ctx.fill();
  ctx.fillStyle = RED; ctx.fillRect(-0.032, -0.053, 0.064, 0.011);
  ctx.fillRect(0.012, -0.053, 0.012, 0.035);
}

function dove(ctx) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#9bb4d1'; ctx.lineWidth = 0.004;
  ctx.beginPath();
  ctx.moveTo(-0.1, 0.012);
  ctx.quadraticCurveTo(-0.02, 0.055, 0.066, 0.0);
  ctx.quadraticCurveTo(0.094, -0.022, 0.077, -0.028);
  ctx.quadraticCurveTo(0.044, -0.033, 0.022, -0.006);
  ctx.quadraticCurveTo(-0.044, -0.012, -0.1, 0.012);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.022, -0.006);
  ctx.quadraticCurveTo(-0.055, -0.1, 0.034, -0.11);
  ctx.quadraticCurveTo(0.0, -0.055, 0.022, -0.006);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8a33c';
  ctx.beginPath(); ctx.moveTo(0.086, -0.024); ctx.lineTo(0.105, -0.017); ctx.lineTo(0.086, -0.013); ctx.fill();
  ctx.strokeStyle = '#6fbf63'; ctx.lineWidth = 0.006;
  ctx.beginPath(); ctx.moveTo(0.09, -0.012); ctx.lineTo(0.13, 0.016); ctx.stroke();
  ctx.fillStyle = '#6fbf63';
  for (const t of [0.3, 0.6, 0.9]) {
    ctx.beginPath(); ctx.ellipse(0.09 + 0.04 * t, -0.012 + 0.028 * t + 0.008, 0.008, 0.004, 0.6, 0, 7); ctx.fill();
  }
}

function manger(ctx) {
  ctx.strokeStyle = '#d0a870'; ctx.lineWidth = 0.014; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.07, 0.07); ctx.lineTo(0.025, -0.02);
  ctx.moveTo(0.07, 0.07); ctx.lineTo(-0.025, -0.02);
  ctx.stroke();
  ctx.fillStyle = '#a77b45';
  ctx.beginPath(); ctx.moveTo(-0.07, -0.02); ctx.lineTo(0.07, -0.02); ctx.lineTo(0.052, 0.018); ctx.lineTo(-0.052, 0.018); ctx.fill();
  ctx.strokeStyle = '#f0cf6a'; ctx.lineWidth = 0.006;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const x = -0.06 + i * 0.017; ctx.moveTo(x, -0.018); ctx.lineTo(x + (i % 2 ? 0.01 : -0.01), -0.042); }
  ctx.stroke();
}

function star4(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(0, -a); ctx.lineTo(b, -b); ctx.lineTo(a * 0.8, 0); ctx.lineTo(b, b);
  ctx.lineTo(0, a * 1.6); ctx.lineTo(-b, b); ctx.lineTo(-a * 0.8, 0); ctx.lineTo(-b, -b);
  ctx.closePath();
}

function balloon(ctx, c) {
  ctx.strokeStyle = '#666'; ctx.lineWidth = 0.004;
  ctx.beginPath(); ctx.moveTo(0, 0.04); ctx.quadraticCurveTo(0.025, 0.09, 0, 0.14); ctx.stroke();
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.ellipse(0, -0.02, 0.05, 0.062, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 0.038); ctx.lineTo(0.01, 0.05); ctx.lineTo(-0.01, 0.05); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-0.017, -0.045, 0.01, 0.017, -0.4, 0, Math.PI * 2); ctx.fill();
}

function cake(ctx) {
  ctx.fillStyle = '#8b5a3c'; ctx.fillRect(-0.075, 0.0, 0.15, 0.06);
  ctx.fillStyle = '#fff4f8'; ctx.fillRect(-0.078, -0.008, 0.156, 0.018);
  ctx.fillStyle = '#f06292';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-0.062 + i * 0.025, 0.01, 0.008, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = '#ffd54f'; ctx.fillRect(-0.075, 0.032, 0.15, 0.008);
  ['#2d8fe0', '#f2a623', '#47b35a'].forEach((c, i) => {
    const x = -0.036 + i * 0.036;
    ctx.fillStyle = c; ctx.fillRect(x - 0.006, -0.055, 0.012, 0.048);
    ctx.fillStyle = '#ffb300'; ctx.beginPath(); ctx.ellipse(x, -0.068, 0.008, 0.014, 0, 0, Math.PI * 2); ctx.fill();
  });
}

function sprinkle(ctx, r, n, colors, size) {
  for (let i = 0; i < n; i++) {
    const x = r(), y = r(), a = r() * Math.PI, c = pick(r, colors), k = r();
    at(ctx, x, y, 1, a, () => {
      ctx.fillStyle = c;
      if (k < 0.4) ctx.fillRect(-size, -size * 0.4, size * 2, size * 0.8);
      else if (k < 0.75) { ctx.beginPath(); ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2); ctx.fill(); }
      else { star(ctx, 5, size, size * 0.45); ctx.fill(); }
    });
  }
}

/** Rows of a greeting, two copies per row, staggered, with sprinkles between. */
function greeting(ctx, r, rows, font) {
  const n = rows.length;
  rows.forEach((row, j) => {
    const y = (j + 0.5) / n + (r() - 0.5) * 0.02;
    const x = (j % 2 ? 0.22 : 0.58) + (r() - 0.5) * 0.08;
    at(ctx, x, y, 1, (r() - 0.5) * 0.12, () => unitText(ctx, row.t, row.size, row.color, font));
  });
}

const RED = '#c8102e', GREEN = '#1f7a3a', GOLD = '#e2b33c', CREAM = '#fbf6e9';
const SCRIPT = 'italic 700 1px Georgia, "Times New Roman", serif';
const ROUND = '700 1px "Trebuchet MS", "Helvetica Neue", Arial, sans-serif';
const PARTY = ['#e6394f', '#2d8fe0', '#f2a623', '#47b35a', '#9a4fd1', '#ef6fa8', '#16b5b5'];

export const PAPERS = [
  // ===== Christmas =====
  {
    id: 'candycane', name: 'Candy canes', occasion: 'christmas', bg: '#ffffff', ribbon: GREEN,
    draw(ctx, r) {
      sprinkle(ctx, r, 70, [GREEN, '#2e9c52', RED, '#f3b0bb'], 0.012);
      for (const p of dart(r, 9, 0.27)) at(ctx, p.x, p.y, p.s * 1.15, p.a * 1.4, () => candyCane(ctx));
      speckle(ctx, r, ['#8c0b20', '#2e9c52', '#f3c1c8'], 200, 0.006);
    },
  },
  {
    id: 'snowflakes', name: 'Snowflakes', occasion: 'christmas', bg: '#1d4e89',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#9cc3ee', '#5f8fc8'], 320, 0.008);
      for (const p of dart(r, 13, 0.2)) at(ctx, p.x, p.y, 1, p.a, () => {
        ctx.strokeStyle = p.c > 0.4 ? '#ffffff' : '#a9cdf5';
        snowflake(ctx, 0.05 + p.c * 0.06, 0.012 + p.c * 0.006);
      });
    },
  },
  {
    id: 'holly', name: 'Holly and berries', occasion: 'christmas', bg: CREAM,
    draw(ctx, r) {
      sprinkle(ctx, r, 60, [RED, GREEN, GOLD], 0.01);
      for (const p of dart(r, 9, 0.25)) at(ctx, p.x, p.y, p.s * 1.25, p.a * 3, () => hollySprig(ctx, hollyLeaf(p.c > 0.5 ? GREEN : '#2f8f4a')));
      speckle(ctx, r, ['#e9dfc4', '#9fc28a', '#f1a9a9'], 220, 0.007);
    },
  },
  {
    id: 'plaid', name: 'Tartan with snowflakes', occasion: 'christmas', bg: '#a51c24', ribbon: '#c9a227',
    draw(ctx, r) {
      // Horizontal bands can be crisp (a sideways shift doesn't show in
      // them); upright bands are soft-edged so they don't give the word away.
      const hb = [
        { y: 0.08, h: 0.2, c: 'rgba(20,70,40,0.8)' },
        { y: 0.4, h: 0.05, c: 'rgba(240,200,80,0.85)' },
        { y: 0.58, h: 0.22, c: 'rgba(20,40,70,0.55)' },
        { y: 0.9, h: 0.03, c: 'rgba(255,255,255,0.7)' },
      ];
      for (const b of hb) { ctx.fillStyle = b.c; wrap(ctx, () => ctx.fillRect(0, b.y, 1, b.h)); }
      for (const v of [{ x: 0.15, w: 0.22, a: 0.55 }, { x: 0.62, w: 0.12, a: 0.45 }]) {
        wrap(ctx, () => {
          const g = ctx.createLinearGradient(v.x - v.w / 2, 0, v.x + v.w / 2, 0);
          g.addColorStop(0, 'rgba(20,70,40,0)');
          g.addColorStop(0.5, `rgba(20,70,40,${v.a})`);
          g.addColorStop(1, 'rgba(20,70,40,0)');
          ctx.fillStyle = g;
          ctx.fillRect(v.x - v.w / 2, 0, v.w, 1);
        });
      }
      speckle(ctx, r, ['#ffd84a', '#ffffff', '#0d3b22', '#5c0d12'], 420, 0.007);
      for (const p of dart(r, 11, 0.21)) at(ctx, p.x, p.y, 1, p.a, () => {
        ctx.strokeStyle = p.c > 0.5 ? '#ffffff' : '#ffe08a';
        snowflake(ctx, 0.04 + p.c * 0.03, 0.01);
      });
    },
  },
  {
    id: 'ornaments', name: 'Ornaments', occasion: 'christmas', bg: '#14532d',
    draw(ctx, r) {
      speckle(ctx, r, [GOLD, '#2c7a4b', '#f5e6b0'], 300, 0.007);
      sprinkle(ctx, r, 30, [GOLD, '#ffffff'], 0.012);
      const colors = [RED, GOLD, '#3f7fd1', '#c0c0c8', '#b0388f', '#e86a1c'];
      for (const p of dart(r, 11, 0.22)) at(ctx, p.x, p.y, p.s, p.a * 0.5, () => ornament(ctx, colors[(p.c * colors.length) | 0]));
    },
  },
  {
    id: 'snowmen', name: 'Little snowmen', occasion: 'christmas', bg: '#9fd0ee',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#6fb0d8', '#e8f6ff'], 360, 0.009);
      for (const p of dart(r, 9, 0.24)) at(ctx, p.x, p.y, p.s * 1.25, p.a * 0.4, () => snowman(ctx));
      for (const p of dart(r, 12, 0.12)) at(ctx, p.x, p.y, 1, p.a, () => { ctx.strokeStyle = '#ffffff'; snowflake(ctx, 0.02, 0.006); });
    },
  },
  {
    id: 'bethlehem', name: 'Star of Bethlehem', occasion: 'christmas', bg: '#14244a',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#f6e7a8', '#5b6fa8'], 380, 0.006);
      for (const p of dart(r, 4, 0.4)) at(ctx, p.x, p.y, p.s * 1.3, 0, () => {
        ctx.fillStyle = '#f3cf5a'; star4(ctx, 0.1, 0.018); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,180,0.7)'; ctx.beginPath(); ctx.arc(0, 0, 0.02, 0, 7); ctx.fill();
      });
      for (const p of dart(r, 22, 0.12)) at(ctx, p.x, p.y, p.s, p.a, () => {
        ctx.fillStyle = p.c > 0.5 ? '#ffffff' : GOLD;
        star(ctx, 5, 0.018 + p.c * 0.016, 0.008 + p.c * 0.006); ctx.fill();
      });
    },
  },
  {
    id: 'doves', name: 'Doves of peace', occasion: 'christmas', bg: '#2f5d8a',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#8fb3d9', '#e9d68f'], 340, 0.007);
      for (const p of dart(r, 8, 0.28)) at(ctx, p.x, p.y, p.s * 1.35, p.a * 0.5, () => dove(ctx));
      for (const p of dart(r, 14, 0.14)) at(ctx, p.x, p.y, 1, p.a, () => { ctx.fillStyle = GOLD; star(ctx, 5, 0.016, 0.007); ctx.fill(); });
    },
  },
  {
    id: 'manger', name: 'Manger and star', occasion: 'christmas', bg: '#1b2b55',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#c9d4f2', '#f6e7a8'], 380, 0.006);
      for (const p of dart(r, 6, 0.34)) at(ctx, p.x, p.y, p.s * 1.35, 0, () => {
        manger(ctx);
        ctx.fillStyle = '#f7d96b';
        ctx.save(); ctx.translate(0, -0.13); star(ctx, 8, 0.035, 0.012); ctx.fill(); ctx.restore();
      });
      for (const p of dart(r, 18, 0.12)) at(ctx, p.x, p.y, p.s, p.a, () => { ctx.fillStyle = '#ffffff'; star(ctx, 4, 0.014, 0.005); ctx.fill(); });
    },
  },
  {
    id: 'gloria', name: 'Gloria', occasion: 'christmas', bg: '#f7efdc',
    draw(ctx, r) {
      speckle(ctx, r, ['#e6c66b', '#d9a0a0', '#b9cfb0'], 300, 0.007);
      greeting(ctx, r, [
        { t: 'Gloria', size: 0.16, color: '#9b1c2c' },
        { t: 'Gloria', size: 0.14, color: '#1f6b3a' },
        { t: 'Gloria', size: 0.16, color: '#b8860b' },
        { t: 'Gloria', size: 0.14, color: '#2b4c8c' },
      ], SCRIPT);
      sprinkle(ctx, r, 40, [GOLD, '#9b1c2c', '#1f6b3a'], 0.014);
    },
  },
  {
    id: 'joy', name: 'Joy to the World', occasion: 'christmas', bg: '#fffdf5',
    draw(ctx, r) {
      speckle(ctx, r, ['#f2c94c', '#e6a1a1', '#9fd1ab'], 300, 0.007);
      greeting(ctx, r, [
        { t: 'Joy', size: 0.22, color: RED },
        { t: 'to the World', size: 0.1, color: GREEN },
        { t: 'Joy', size: 0.22, color: '#b8860b' },
        { t: 'to the World', size: 0.1, color: '#2b4c8c' },
      ], SCRIPT);
      for (const p of dart(r, 12, 0.14)) at(ctx, p.x, p.y, 1, p.a, () => { ctx.strokeStyle = '#7fb3d5'; snowflake(ctx, 0.022, 0.006); });
    },
  },
  {
    id: 'merry', name: 'Merry Christmas', occasion: 'christmas', bg: '#b3121f', ribbon: GREEN,
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#f7c3c3', GOLD], 320, 0.007);
      greeting(ctx, r, [
        { t: 'Merry', size: 0.18, color: '#ffffff' },
        { t: 'Christmas', size: 0.13, color: '#ffe9a6' },
        { t: 'Merry', size: 0.18, color: '#ffe9a6' },
        { t: 'Christmas', size: 0.13, color: '#ffffff' },
      ], SCRIPT);
      for (const p of dart(r, 12, 0.14)) at(ctx, p.x, p.y, 1, p.a, () => { ctx.strokeStyle = '#ffffff'; snowflake(ctx, 0.022, 0.006); });
    },
  },
  {
    id: 'holidays', name: 'Happy Holidays', occasion: 'christmas', bg: '#1d6b3c',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', GOLD, '#9fd1ab', RED], 320, 0.007);
      greeting(ctx, r, [
        { t: 'Happy', size: 0.16, color: '#ffffff' },
        { t: 'Holidays', size: 0.14, color: GOLD },
        { t: 'Happy', size: 0.16, color: '#ffd6d6' },
        { t: 'Holidays', size: 0.14, color: '#ffffff' },
      ], ROUND);
      sprinkle(ctx, r, 40, ['#ffffff', GOLD, RED], 0.014);
    },
  },
  // ===== Birthday =====
  {
    id: 'balloons', name: 'Balloons', occasion: 'birthday', bg: '#fff4c7',
    draw(ctx, r) {
      sprinkle(ctx, r, 70, PARTY, 0.011);
      for (const p of dart(r, 10, 0.24)) at(ctx, p.x, p.y, p.s * 1.15, p.a * 0.4, () => balloon(ctx, PARTY[(p.c * PARTY.length) | 0]));
    },
  },
  {
    id: 'confetti', name: 'Confetti', occasion: 'birthday', bg: '#ffffff',
    draw(ctx, r) {
      sprinkle(ctx, r, 260, PARTY, 0.02);
      speckle(ctx, r, PARTY, 200, 0.007);
    },
  },
  {
    id: 'cakes', name: 'Cake and candles', occasion: 'birthday', bg: '#ffd9e6',
    draw(ctx, r) {
      sprinkle(ctx, r, 70, PARTY, 0.011);
      for (const p of dart(r, 9, 0.26)) at(ctx, p.x, p.y, p.s * 1.2, p.a * 0.3, () => cake(ctx));
    },
  },
  {
    id: 'hbday', name: 'Happy Birthday', occasion: 'birthday', bg: '#d9efff',
    draw(ctx, r) {
      speckle(ctx, r, PARTY, 300, 0.007);
      greeting(ctx, r, [
        { t: 'Happy', size: 0.16, color: '#e6394f' },
        { t: 'Birthday', size: 0.14, color: '#2d6fd1' },
        { t: 'Happy', size: 0.16, color: '#9a4fd1' },
        { t: 'Birthday', size: 0.14, color: '#2f9c4a' },
      ], ROUND);
      sprinkle(ctx, r, 50, PARTY, 0.014);
    },
  },
  {
    id: 'streamers', name: 'Streamers', occasion: 'birthday', bg: '#fffaf0',
    draw(ctx, r) {
      sprinkle(ctx, r, 90, PARTY, 0.012);
      ctx.lineWidth = 0.014; ctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const x = r(), y = r(), c = pick(r, PARTY), a = r() * Math.PI;
        at(ctx, x, y, 1, a, () => {
          ctx.strokeStyle = c;
          ctx.beginPath(); ctx.moveTo(-0.1, 0);
          for (let k = 1; k <= 7; k++) ctx.quadraticCurveTo(-0.1 + (k - 0.5) * 0.03, (k % 2 ? 1 : -1) * 0.028, -0.1 + k * 0.03, 0);
          ctx.stroke();
        });
      }
    },
  },
  // ===== General =====
  {
    id: 'dots', name: 'Polka dots', occasion: 'general', bg: '#127c7c',
    draw(ctx, r) {
      speckle(ctx, r, ['#0b5d5d', '#3fb0b0', '#ffe9a6'], 300, 0.007);
      for (const p of dart(r, 26, 0.13)) at(ctx, p.x, p.y, 1, 0, () => {
        ctx.fillStyle = p.c > 0.75 ? '#ffd166' : p.c > 0.55 ? '#ff8fa3' : '#ffffff';
        ctx.beginPath(); ctx.arc(0, 0, 0.022 + p.c * 0.03, 0, Math.PI * 2); ctx.fill();
      });
    },
  },
  {
    id: 'stripes', name: 'Dashed stripes', occasion: 'general', bg: '#ffffff',
    draw(ctx, r) {
      dashedStripes(ctx, r, ['#2d6fd1', '#f2a623', '#16a3a3', '#e6394f', '#9a4fd1'], 9, 0.04);
      speckle(ctx, r, ['#1c3f7a', '#ffe08a', '#e6394f'], 300, 0.007);
    },
  },
  {
    id: 'stars', name: 'Stars', occasion: 'general', bg: '#203a72',
    draw(ctx, r) {
      speckle(ctx, r, ['#ffffff', '#8fb1ea', '#ffe08a'], 320, 0.006);
      for (const p of dart(r, 18, 0.15)) at(ctx, p.x, p.y, p.s, p.a, () => {
        ctx.fillStyle = p.c > 0.55 ? '#ffd166' : p.c > 0.25 ? '#ffffff' : '#9cc3ff';
        star(ctx, 5, 0.035 + p.c * 0.025, 0.015 + p.c * 0.01); ctx.fill();
      });
    },
  },
  {
    id: 'geometric', name: 'Geometric shapes', occasion: 'general', bg: '#f4f0e6',
    draw(ctx, r) {
      const colors = ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51'];
      speckle(ctx, r, colors, 250, 0.007);
      for (const p of dart(r, 30, 0.12)) at(ctx, p.x, p.y, p.s, p.a * 3, () => {
        ctx.fillStyle = ctx.strokeStyle = colors[(p.c * colors.length) | 0];
        const k = (p.c * 97) % 1;
        ctx.beginPath();
        if (k < 0.3) { ctx.moveTo(0, -0.04); ctx.lineTo(0.036, 0.024); ctx.lineTo(-0.036, 0.024); ctx.closePath(); ctx.fill(); }
        else if (k < 0.55) ctx.fillRect(-0.028, -0.028, 0.056, 0.056);
        else if (k < 0.8) { ctx.arc(0, 0, 0.03, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.lineWidth = 0.012; ctx.arc(0, 0, 0.026, 0, Math.PI * 2); ctx.stroke(); }
      });
    },
  },
];

export const paperById = (id) => PAPERS.find((p) => p.id === id) || PAPERS[0];
export const papersFor = (occasion) => PAPERS.filter((p) => p.occasion === occasion);

/**
 * Draws a paper's tile: `size` pixels square (one pattern repeat).
 * bw: convert to black and white.
 */
export function makeTile(paperId, size, seed = 1, bw = false) {
  const paper = paperById(paperId);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = paper.bg;
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.scale(size, size);
  paper.draw(ctx, rng(seed * 7919 + hash(paper.id)));
  ctx.restore();
  if (bw) {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // Luminance with a little extra contrast so the pattern stays busy.
      let l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      l = Math.max(0, Math.min(255, (l - 128) * 1.25 + 128));
      d[i] = d[i + 1] = d[i + 2] = l;
    }
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Ribbon colour that goes with a paper. */
export function ribbonColor(paperId) {
  const p = paperById(paperId);
  if (p.ribbon) return p.ribbon;
  return { christmas: RED, birthday: '#2d6fd1', general: '#c9a227' }[p.occasion] || RED;
}
