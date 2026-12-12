// Stereogram engine.
//
// Turns a depth map and a texture tile into a single-image stereogram, using
// the constraint-based algorithm with hidden-surface removal from
// Thimbleby, Inglis and Witten (1994), "Displaying 3D Images: Algorithms for
// Single-Image Random-Dot Stereograms", with a texture tile in place of
// random dots.
//
// Depth runs from 0 (the far plane, the plain paper) to 1 (nearest to the
// viewer). On the far plane, copies of the texture sit exactly `repeatPx`
// apart; at depth 1 they sit `repeatPx - depthPx` apart. Keep depthPx small
// (about a tenth of repeatPx) so the image doesn't tear.

/**
 * Separation geometry. Eye separation E is twice the far-plane repeat, and
 * mu is chosen so that depth 1 gives a separation of repeatPx - depthPx.
 */
export function geometry(repeatPx, depthPx) {
  const E = 2 * repeatPx;
  const mu = (2 * depthPx) / (repeatPx + depthPx);
  return { E, mu, sep: (z) => Math.round(((1 - mu * z) * E) / (2 - mu * z)) };
}

/**
 * @param {object} o
 * @param {Float32Array} o.depth   depth values 0..1, row-major, width*height
 * @param {number} o.width
 * @param {number} o.height
 * @param {ImageData} o.tile       texture tile; its width should equal repeatPx
 * @param {number} o.repeatPx      far-plane repeat in pixels (1 inch at print dpi)
 * @param {number} o.depthPx       how much nearer surfaces shrink the repeat
 * @param {number} [o.originX=0]   texture phase, so the pattern lines up with a page
 * @param {number} [o.originY=0]
 * @returns {ImageData}
 */
export function renderStereogram(o) {
  const { depth, width, height, tile, repeatPx, depthPx } = o;
  const originX = o.originX || 0;
  const originY = o.originY || 0;
  const { E, mu, sep } = geometry(repeatPx, depthPx);
  const out = new ImageData(width, height);
  const px = out.data;
  const tw = tile.width;
  const th = tile.height;
  const td = tile.data;
  const same = new Int32Array(width);
  const pix = new Int32Array(width); // texture column for each pixel
  // Precompute separations for quantized depth to save work.
  const LEVELS = 1024;
  const sepTable = new Int32Array(LEVELS + 1);
  for (let i = 0; i <= LEVELS; i++) sepTable[i] = sep(i / LEVELS);
  const step = (2 / (mu * E)); // zt increment factor per t (times (2 - mu z))
  // Highest point in each row: if nothing in the row is above z, no point at
  // depth z can be hidden, so the visibility test can be skipped.
  const rowMax = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    let m = 0;
    for (let x = 0, i = y * width; x < width; x++, i++) if (depth[i] > m) m = depth[i];
    rowMax[y] = m;
  }

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) same[x] = x;
    for (let x = 0; x < width; x++) {
      const z = Math.min(1, Math.max(0, depth[row + x]));
      const s = sepTable[(z * LEVELS) | 0];
      let left = x - ((s + (s & y & 1)) >> 1);
      let right = left + s;
      if (left < 0 || right >= width) continue;
      // Hidden-surface removal: is this point visible to both eyes?
      // (Skipped when nothing in the row stands higher than this point.)
      let visible = true;
      if (rowMax[y] > z) {
        const inc = step * (2 - mu * z);
        let t = 1;
        let zt = z;
        do {
          zt = z + inc * t;
          const a = x - t;
          const b = x + t;
          if ((a >= 0 && depth[row + a] >= zt) || (b < width && depth[row + b] >= zt)) {
            visible = false;
            break;
          }
          t++;
        } while (zt < 1 && t < s);
      }
      if (!visible) continue;
      // Record the constraint that left and right are the same colour.
      for (let k = same[left]; k !== left && k !== right; k = same[left]) {
        if (k < right) left = k;
        else { left = right; right = k; }
      }
      same[left] = right;
    }
    // Fill right to left. Each pixel carries a texture column. A linked pixel
    // copies its partner's column; a free pixel continues on from its right
    // neighbour's column, so the paper flows on smoothly instead of jumping,
    // which keeps the hidden shape from showing through.
    const ty = (((y + originY) % th) + th) % th;
    for (let x = width - 1; x >= 0; x--) {
      if (same[x] !== x) pix[x] = pix[same[x]];
      else if (x === width - 1) pix[x] = x + originX;
      else pix[x] = pix[x + 1] - 1;
      const tx = ((pix[x] % tw) + tw) % tw;
      const o4 = (row + x) * 4;
      const p = (ty * tw + tx) * 4;
      px[o4] = td[p];
      px[o4 + 1] = td[p + 1];
      px[o4 + 2] = td[p + 2];
      px[o4 + 3] = 255;
    }
  }
  return out;
}

/** Repeats the tile flat, with no hidden picture (used for "what it looks like" views). */
export function tileFill(ctx, tileCanvas, x, y, w, h) {
  const pat = ctx.createPattern(tileCanvas, 'repeat');
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
