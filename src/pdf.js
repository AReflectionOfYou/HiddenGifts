// A tiny PDF writer: one full-page JPEG image per page. No libraries, so the
// app works offline and sends nothing anywhere.

/**
 * @param {(() => Promise<{canvas: HTMLCanvasElement, page: {w: number, h: number}}>)[]} pages
 *   one function per page, called in turn, so only one full-size page image
 *   is in memory at a time. Page sizes in inches; each canvas fills its page.
 * @returns {Promise<Blob>}
 */
export async function makePdf(pages, onProgress) {
  const enc = new TextEncoder();
  const parts = [];
  let offset = 0;
  const offsets = [];
  const push = (chunk) => {
    const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(b);
    offset += b.length;
  };
  const obj = (n, body) => {
    offsets[n] = offset;
    push(`${n} 0 obj\n`);
    for (const b of [].concat(body)) push(b);
    push('\nendobj\n');
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  // Objects: 1 catalog, 2 pages, then per page: page, content, image.
  const n = pages.length;
  const pageIds = pages.map((_, i) => 3 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < n; i++) {
    const { canvas, page } = await pages[i]();
    const W = (page.w * 72).toFixed(2), H = (page.h * 72).toFixed(2);
    const jpeg = await canvasJpeg(canvas);
    const cw = canvas.width, ch = canvas.height;
    canvas.width = canvas.height = 0; // free the memory (matters on phones)
    const id = pageIds[i];
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    const content = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(id + 1, [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
    obj(id + 2, [
      `<< /Type /XObject /Subtype /Image /Width ${cw} /Height ${ch} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    ]);
    if (onProgress) onProgress(i + 1, n);
  }
  const xref = offset;
  const count = 3 + n * 3;
  let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

function canvasJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (b) => {
      if (!b) return reject(new Error('Could not encode the page image.'));
      resolve(new Uint8Array(await b.arrayBuffer()));
    }, 'image/jpeg', 0.92);
  });
}
