// Automated acceptance checks that need a browser but not a printer or eyes.
// Drives the builder with Playwright. Run with a Playwright-style runner that
// default-exports (page) => result, against a local server, for example:
//   python3 -m http.server 8765   (in the repo folder)
//   node <browser-automation>/browser.mjs http://127.0.0.1:8765/ --script tests/browser-acceptance.mjs
// Set OUT=/some/folder to keep the downloaded PDFs and set file.

export default async function run(page) {
  const results = {};
  try {
    return await steps(page, results);
  } catch (err) {
    return { ...results, error: String(err).slice(0, 300) };
  }
}

// Some runners evaluate in an isolated world that can't see the app's
// variables, so run code in the page's own world through a script tag and
// pass the JSON result back through the DOM.
let callN = 0;
async function main(page, body) {
  const id = `r${++callN}`;
  await page.addScriptTag({ content: `(async () => { let v; try { v = await (async () => { ${body} })(); } catch (e) { v = { __err: String(e) }; } document.documentElement.setAttribute('data-${id}', JSON.stringify(v ?? null)); })();` });
  await page.waitForFunction((a) => document.documentElement.hasAttribute(a), `data-${id}`, { timeout: 60000 });
  const v = JSON.parse(await page.evaluate((a) => document.documentElement.getAttribute(a), `data-${id}`));
  if (v && v.__err) throw new Error(v.__err);
  return v;
}

async function steps(page, results) {
  const OUT = process.env.OUT || '/tmp';
  const check = (name, ok, detail = '') => { results[name] = ok ? 'pass' : `FAIL ${detail}`; };
  const ready = () => page.waitForSelector('#addGift');
  const app = async () => {
    await ready();
    return main(page, 'return window.hiddenGifts.sheets.length;');
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();

  // --- Test 10: each occasion shows its own papers.
  const counts = {};
  for (const occ of ['Birthday', 'General', 'Christmas']) {
    await page.getByRole('button', { name: /Add a gift/ }).click();
    await page.getByRole('button', { name: new RegExp(occ) }).click();
    counts[occ] = await page.locator('.paper-thumb').count();
    page.once('dialog', (d) => d.accept());
    await page.locator('#wizClose').click();
  }
  check('10 papers per occasion', counts.Christmas >= 8 && counts.Birthday >= 4 && counts.General >= 3, JSON.stringify(counts));

  // --- Test 11: long text warning in the Gift panel.
  await page.getByRole('button', { name: /Add a gift/ }).click();
  await page.getByRole('button', { name: /Christmas/ }).click();
  await page.locator('.paper-thumb').first().click();
  await page.getByRole('button', { name: 'Use this paper' }).click();
  // Size comes before Gift; keep the full letter sheet.
  await page.getByRole('button', { name: /Next/ }).click();
  check('size before gift; room shown', /room for/i.test(await page.locator('[data-room]').innerText()), await page.locator('[data-room]').innerText().catch(() => ''));
  await page.locator('textarea.word').fill('MERRY CHRISTMAS EVERYONE');
  const warn = page.locator('[data-warn]');
  check('11 long-text warning', (await warn.isVisible()) && /shorter|two lines/i.test(await warn.innerText()), await warn.innerText().catch(() => ''));
  await page.locator('textarea.word').fill('ZOO');
  check('11 warning clears for ZOO', !(await warn.isVisible()));
  page.once('dialog', (d) => d.accept());
  await page.locator('#wizClose').click();

  // --- Test 12 / 7: batch mode with four rows, then one PDF.
  await page.getByRole('tab', { name: 'Batch mode' }).click();
  const rows = [
    { to: 'the Smith family', word: 'ZOO', paper: 'snowflakes' },
    { to: 'the Jones family', word: 'POOL', paper: 'holly' },
    { to: 'the Lee family', word: 'SPLASH', paper: 'ornaments' },
    { to: 'the Park family', word: '$', paper: 'bethlehem' },
  ];
  for (const r of rows) {
    await page.getByRole('button', { name: /Add a row/ }).click();
    const tr = page.locator('#batchBody tr').last();
    await tr.locator('[data-k=to]').fill(r.to);
    await tr.locator('[data-k=from]').fill('Grandpa Mike');
    await tr.locator('[data-k=text]').fill(r.word);
    await tr.locator('[data-k=paper]').selectOption(r.paper);
  }
  // Last row: Santa plus a word, and a custom size, and mystery mode with a slip.
  const last = page.locator('#batchBody tr').last();
  await last.locator('[data-k=shape]').selectOption('santa');
  await last.locator('[data-k=size]').selectOption('custom');
  await last.locator('[data-k=w]').fill('7');
  await last.locator('[data-k=h]').fill('10');
  await last.locator('[data-k=mystery]').check();
  check('12 four rows', (await app()) === 4);
  await page.locator('#batchBody tr').nth(1).getByRole('button', { name: 'Copy' }).click();
  check('12 copy row', (await app()) === 5);
  page.once('dialog', (d) => d.accept());
  await page.locator('#batchBody tr').nth(2).getByRole('button', { name: 'Delete' }).click();
  check('12 delete row', (await app()) === 4);
  await main(page, "window.hiddenGifts.sheets[3].mystery.where = 'slip';");

  const [pdf] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.getByRole('button', { name: /Print all/ }).click(),
  ]);
  await pdf.saveAs(`${OUT}/batch.pdf`);
  check('7/12 batch PDF downloaded', pdf.suggestedFilename().endsWith('.pdf'));

  // --- Test 13: save, reload, open, identical pattern.
  const [setFile] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save to file' }).click()]);
  const setPath = `${OUT}/${setFile.suggestedFilename()}`;
  await setFile.saveAs(setPath);
  check('13 set file name', setFile.suggestedFilename() === 'hidden-gifts.giftset.json', setFile.suggestedFilename());
  const fingerprint = () => main(page, `
    const { renderFront } = await import('/src/sheet.js');
    const c = await renderFront(window.hiddenGifts.sheets[0], 50);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) >>> 0;
    return h;`);
  const before = await fingerprint();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();
  check('13 empty after clearing browser data', (await app()) === 0);
  await page.locator('#fileInput').setInputFiles(setPath);
  for (let i = 0; i < 50 && (await app()) !== 4; i++) await page.waitForTimeout(100);
  check('13 reopened set has four sheets', (await app()) === 4);
  check('13 identical pattern after reopening', (await fingerprint()) === before);
  await page.reload();
  await ready();
  check('13 remembered in this browser after reload', (await app()) === 4);

  // --- Test 13a (link half): one-sheet link opens with the sheet filled in.
  const link = await main(page, `
    const r = window.hiddenGifts.toRecipe(window.hiddenGifts.sheets.slice(0, 1));
    delete r.note;
    const b = new TextEncoder().encode(JSON.stringify(r));
    let s = ''; for (const x of b) s += String.fromCharCode(x);
    return location.origin + location.pathname + '#set=' + btoa(s).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');`);
  await page.evaluate(() => localStorage.clear());
  await page.goto('about:blank');
  await page.goto(link);
  await ready();
  const one = await main(page, 'return window.hiddenGifts.sheets[0];');
  check('13a link opens filled in', one.gift.text === 'ZOO' && one.to === 'the Smith family', JSON.stringify(one));

  // --- Test 15: mystery mode leaves the small print off the front.
  const smallPrint = await main(page, `
    const { renderFront } = await import('/src/sheet.js');
    const s = structuredClone(window.hiddenGifts.sheets[0]);
    const ink = async (on) => {
      s.mystery.on = on;
      const c = await renderFront(s, 100);
      // Bottom-right corner, below the picture: where the small print goes.
      const d = c.getContext('2d').getImageData(c.width * 0.5, c.height - 40, c.width * 0.45, 38).data;
      let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200) dark++;
      return dark;
    };
    return { off: await ink(false), on: await ink(true) };`);
  check('15 small print present normally', smallPrint.off > 30, JSON.stringify(smallPrint));
  check('15 small print absent in mystery mode', smallPrint.on === 0, JSON.stringify(smallPrint));

  // --- Test 17: offline after load still makes a PDF.
  await page.context().setOffline(true);
  const [offPdf] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.getByRole('button', { name: 'Download PDF of all sheets' }).click(),
  ]);
  await offPdf.saveAs(`${OUT}/offline.pdf`);
  const { size } = await import('node:fs').then((fs) => fs.promises.stat(`${OUT}/offline.pdf`));
  check('17 PDF made offline', size > 100000, `size=${size}`);
  await page.context().setOffline(false);
  return results;
}
