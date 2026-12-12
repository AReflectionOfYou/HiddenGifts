// The builder page: the sheet list, the "Add a gift" pop-up, batch mode,
// downloads, saving and sharing. Everything stays in the browser.

import { SHAPES, shapesFor, shapeById, shapeDepth, shadeDepth, makeCanvas, answerText } from './depth.js';
import { OCCASIONS, PAPERS, papersFor, paperById, makeTile } from './textures.js';
import {
  SIZE_PRESETS, sheetSize, pageFor, renderFront, renderBack, composePage, renderSlips,
  textWarnings, defaultMessage, messageOf, PRINT_DPI, HOW_TO,
} from './sheet.js';
import { makePdf } from './pdf.js';

const STORE_KEY = 'hiddenGifts.set';
const FORMAT = 'hidden-gifts-set';
const FORMAT_VERSION = 1;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- the set ----------

function newSheet() {
  return {
    id: uid(),
    occasion: 'christmas',
    paper: 'candycane',
    gift: { mode: 'text', text: '', shape: 'santa', number: '40' },
    to: '',
    from: '',
    message: '',
    messageAuto: true,
    size: { preset: 'letter', w: 8.5, h: 11 },
    mystery: { on: false, where: 'back' },
    bw: false,
    guideDots: false,
    seed: Math.floor(Math.random() * 1e9),
  };
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

/** Fills in anything missing from a loaded sheet, and drops unknown values. */
function normalize(s) {
  const d = newSheet();
  const out = { ...d, ...(s && typeof s === 'object' ? s : {}) };
  out.id = uid();
  out.gift = { ...d.gift, ...(s?.gift || {}) };
  if (!['text', 'shape', 'both'].includes(out.gift.mode)) out.gift.mode = 'text';
  if (!shapeById(out.gift.shape)) out.gift.shape = 'santa';
  out.gift.text = String(out.gift.text || '').slice(0, 60);
  out.gift.number = String(out.gift.number || '40').replace(/\D/g, '').slice(0, 3) || '40';
  if (!OCCASIONS.some((o) => o.id === out.occasion)) out.occasion = 'christmas';
  if (!PAPERS.some((p) => p.id === out.paper)) out.paper = papersFor(out.occasion)[0].id;
  out.size = { ...d.size, ...(s?.size || {}) };
  if (!SIZE_PRESETS.some((p) => p.id === out.size.preset)) out.size.preset = 'letter';
  out.size.w = +out.size.w || 8.5;
  out.size.h = +out.size.h || 11;
  out.mystery = { ...d.mystery, ...(s?.mystery || {}) };
  out.mystery.on = !!out.mystery.on;
  if (!['back', 'slip'].includes(out.mystery.where)) out.mystery.where = 'back';
  out.messageAuto = out.messageAuto !== false;
  out.bw = !!out.bw;
  out.guideDots = !!out.guideDots;
  out.seed = Number.isFinite(+out.seed) ? Math.abs(Math.floor(+out.seed)) : d.seed;
  for (const k of ['to', 'from', 'message']) out[k] = String(out[k] || '').slice(0, 200);
  return out;
}

/** The recipe: settings only, no images. */
function toRecipe(list) {
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    note: 'Hidden Gift Sheets set file. Open it in the Hidden Gift Sheets web app to preview, change or print.',
    sheets: list.map((s) => ({
      occasion: s.occasion,
      paper: s.paper,
      gift: { mode: s.gift.mode, text: s.gift.text, shape: s.gift.shape, number: s.gift.number },
      to: s.to,
      from: s.from,
      message: s.messageAuto ? '' : s.message,
      messageAuto: s.messageAuto,
      size: s.size.preset === 'custom' ? { preset: 'custom', w: s.size.w, h: s.size.h } : { preset: s.size.preset },
      mystery: { ...s.mystery },
      bw: s.bw,
      guideDots: s.guideDots,
      seed: s.seed,
    })),
  };
}

function fromRecipe(obj) {
  if (!obj || obj.format !== FORMAT || !Array.isArray(obj.sheets)) throw new Error('That file isn\'t a Hidden Gift Sheets set.');
  if (obj.version > FORMAT_VERSION) throw new Error('That set was made by a newer version of the app. Reload the page and try again.');
  return obj.sheets.map(normalize);
}

let sheets = [];
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved) sheets = fromRecipe(saved);
} catch { /* start empty */ }

function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(toRecipe(sheets))); } catch { /* storage full or blocked */ }
}

// ---------- busy indicator ----------

function busy(text) {
  $('#busy').hidden = !text;
  if (text) $('#busyText').textContent = text;
}

// ---------- sheet list ----------

const PREVIEW_DPI = 40;
let drawQueue = Promise.resolve();

function sheetTitle(s) {
  const ans = answerText(s.gift) || '(no gift yet)';
  return s.to ? `${ans} for ${s.to}` : ans;
}

function sizeLabel(s) {
  const p = SIZE_PRESETS.find((x) => x.id === s.size.preset);
  const { w, h } = sheetSize(s);
  return `${p && p.w ? p.name : 'Custom'} (${w} × ${h} in)`;
}

function renderList() {
  const list = $('#sheetList');
  $('#empty').hidden = sheets.length > 0;
  list.innerHTML = '';
  sheets.forEach((s, i) => {
    const card = document.createElement('article');
    card.className = 'sheet-card';
    card.innerHTML = `
      <h3>${i + 1}. ${esc(sheetTitle(s))}</h3>
      <p class="meta">${esc(paperById(s.paper).name)} · ${esc(sizeLabel(s))}${s.mystery.on ? ' · mystery mode' : ''}${s.from ? ' · from ' + esc(s.from) : ''}</p>
      <div class="pair">
        <figure><div class="ph" data-front>Drawing…</div><figcaption>Front</figcaption></figure>
        <figure><div class="ph" data-back>Drawing…</div><figcaption>Back</figcaption></figure>
      </div>
      <div class="actions">
        <button data-act="edit">Edit</button>
        <button data-act="copy">Copy</button>
        <button data-act="delete">Delete</button>
        <button data-act="png">Front as PNG</button>
        <button data-act="pdf">PDF of this sheet</button>
      </div>`;
    card.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (act) cardAction(act, s.id);
    });
    list.append(card);
    const sheet = s;
    drawQueue = drawQueue.then(async () => {
      if (!card.isConnected) return;
      try {
        const f = await renderFront(sheet, PREVIEW_DPI);
        const b = await renderBack(sheet, PREVIEW_DPI);
        f.setAttribute('aria-label', 'Front of the sheet');
        b.setAttribute('aria-label', 'Back of the sheet');
        $('[data-front]', card)?.replaceWith(f);
        $('[data-back]', card)?.replaceWith(b);
      } catch (err) {
        console.error(err);
      }
    });
  });
}

async function cardAction(act, id) {
  const idx = sheets.findIndex((s) => s.id === id);
  if (idx < 0) return;
  const s = sheets[idx];
  if (act === 'edit') openWizard(s);
  if (act === 'copy') {
    const c = normalize(structuredClone(s));
    sheets.splice(idx + 1, 0, c);
    persist(); renderAll();
  }
  if (act === 'delete') {
    if (!confirm(`Delete the sheet "${sheetTitle(s)}"?`)) return;
    sheets.splice(idx, 1);
    persist(); renderAll();
  }
  if (act === 'png') {
    busy('Drawing the front at print quality…');
    try {
      const c = await renderFront(s, PRINT_DPI);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      c.width = c.height = 0;
      download(blob, `hidden-gift-${slug(sheetTitle(s))}-front.png`);
    } finally { busy(''); }
  }
  if (act === 'pdf') {
    const blob = await buildPdf([s]);
    if (blob) download(blob, `hidden-gift-${slug(sheetTitle(s))}.pdf`);
  }
}

function slug(t) {
  return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sheet';
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- PDF ----------

function problemsFor(list) {
  const out = [];
  list.forEach((s, i) => {
    const { w, h } = sheetSize(s);
    const pf = pageFor(w, h);
    if (pf.error) out.push(`Sheet ${i + 1}: ${pf.error}`);
    if (s.gift.mode !== 'shape' && !s.gift.text.trim()) out.push(`Sheet ${i + 1} has no hidden word yet.`);
  });
  return out;
}

async function buildPdf(list) {
  if (!list.length) { alert('There are no sheets yet. Click "Add a gift" first.'); return null; }
  const problems = problemsFor(list);
  if (problems.length) { alert(problems.join('\n')); return null; }
  const pages = [];
  for (const s of list) {
    pages.push(async () => {
      const f = await renderFront(s, PRINT_DPI);
      const p = composePage(f, s, PRINT_DPI);
      f.width = f.height = 0;
      return p;
    });
    pages.push(async () => {
      const b = await renderBack(s, PRINT_DPI);
      const p = composePage(b, s, PRINT_DPI);
      b.width = b.height = 0;
      return p;
    });
  }
  const slips = list.filter((s) => s.mystery.on && s.mystery.where === 'slip');
  if (slips.length) {
    const n = Math.ceil(slips.length / 8);
    let slipPages = null;
    for (let i = 0; i < n; i++) pages.push(async () => (slipPages ||= renderSlips(slips, PRINT_DPI))[i]);
  }
  try {
    busy(`Making page 1 of ${pages.length}…`);
    return await makePdf(pages, (done, total) => busy(done < total ? `Making page ${done + 1} of ${total}…` : 'Finishing the PDF…'));
  } catch (err) {
    console.error(err);
    alert('Sorry, the PDF could not be made: ' + err.message);
    return null;
  } finally {
    busy('');
  }
}

// ---------- the "Add a gift" pop-up ----------

const STEPS = [
  { id: 'occasion', name: 'Occasion' },
  { id: 'paper', name: 'Wrapping paper' },
  { id: 'size', name: 'Size' },
  { id: 'gift', name: 'Gift' },
  { id: 'preview', name: 'Preview' },
];
let draft = null;
let editingId = null;
let step = 0;
let lastFocus = null;

function openWizard(existing) {
  lastFocus = document.activeElement;
  editingId = existing ? existing.id : null;
  draft = existing ? structuredClone(existing) : newSheet();
  step = existing ? STEPS.findIndex((x) => x.id === 'gift') : 0;
  $('#wizTitle').textContent = existing ? 'Edit gift' : 'Add a gift';
  $('#wizard').hidden = false;
  document.body.style.overflow = 'hidden';
  showStep();
}

function closeWizard() {
  $('#wizard').hidden = true;
  $('#paperView').hidden = true;
  document.body.style.overflow = '';
  draft = null;
  lastFocus?.focus?.();
}

function showStep() {
  const steps = $('#wizSteps');
  steps.innerHTML = STEPS.map((s, i) =>
    `<li><button type="button" data-step="${i}" ${i === step ? 'aria-current="step"' : ''}>${i + 1}. ${s.name}</button></li>`).join('');
  const body = $('#wizBody');
  body.innerHTML = '';
  body.scrollTop = 0;
  const panel = document.createElement('div');
  panel.className = 'panel';
  body.append(panel);
  ({ occasion: panelOccasion, paper: panelPaper, gift: panelGift, size: panelSize, preview: panelPreview })[STEPS[step].id](panel);
  $('#wizBack').disabled = step === 0;
  $('#wizNext').textContent = step === STEPS.length - 1 ? (editingId ? 'Save changes' : 'Add this sheet') : 'Next ›';
  const first = panel.querySelector('[aria-pressed="true"], input, textarea, button');
  first?.focus?.({ preventScroll: true });
}

function go(to) {
  step = Math.max(0, Math.min(STEPS.length - 1, to));
  showStep();
}

$('#wizSteps').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-step]');
  if (b) go(+b.dataset.step);
});
$('#wizBack').addEventListener('click', () => go(step - 1));
$('#wizNext').addEventListener('click', () => {
  if (step < STEPS.length - 1) return go(step + 1);
  // Add / save.
  const problems = problemsFor([draft]);
  if (problems.length) { alert(problems.join('\n').replace('Sheet 1', 'This sheet')); return; }
  if (draft.messageAuto) draft.message = '';
  if (editingId) {
    const i = sheets.findIndex((s) => s.id === editingId);
    if (i >= 0) sheets[i] = draft;
  } else sheets.push(draft);
  persist();
  closeWizard();
  renderAll();
});
$('#wizClose').addEventListener('click', () => {
  if (confirm('Close without saving this sheet?')) closeWizard();
});

// Step 1: occasion
function panelOccasion(panel) {
  panel.innerHTML = '<h3>What\'s the occasion?</h3><div class="choice-grid"></div>';
  const grid = $('.choice-grid', panel);
  for (const o of OCCASIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    b.setAttribute('aria-pressed', String(draft.occasion === o.id));
    b.innerHTML = `<strong>${esc(o.name)}</strong><span>${esc(o.blurb)}</span>`;
    b.addEventListener('click', () => {
      if (draft.occasion !== o.id) {
        draft.occasion = o.id;
        if (paperById(draft.paper).occasion !== o.id) draft.paper = papersFor(o.id)[0].id;
      }
      go(1);
    });
    grid.append(b);
  }
}

// Step 2: wrapping paper
const tileCache = new Map();
function tileCanvas(paperId, px, seed, bw) {
  const key = `${paperId}|${px}|${seed}|${bw}`;
  if (!tileCache.has(key)) tileCache.set(key, makeTile(paperId, px, seed, bw));
  return tileCache.get(key);
}

function panelPaper(panel) {
  const occ = OCCASIONS.find((o) => o.id === draft.occasion);
  panel.innerHTML = `<h3>Pick the wrapping paper (${esc(occ.name)})</h3>
    <p class="note">Tap a paper to see it filling the window.</p><div class="paper-grid"></div>`;
  const grid = $('.paper-grid', panel);
  for (const p of papersFor(draft.occasion)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'paper-thumb';
    b.setAttribute('aria-pressed', String(draft.paper === p.id));
    const c = makeCanvas(400, 300);
    const ctx = c.getContext('2d');
    ctx.fillStyle = ctx.createPattern(tileCanvas(p.id, 120, draft.seed, draft.bw), 'repeat');
    ctx.fillRect(0, 0, 400, 300);
    c.setAttribute('aria-hidden', 'true');
    b.append(c);
    const label = document.createElement('span');
    label.textContent = p.name + (draft.paper === p.id ? ' ✓' : '');
    b.append(label);
    b.addEventListener('click', () => showPaperFull(p.id));
    grid.append(b);
  }
}

let viewingPaper = null;
function showPaperFull(id) {
  viewingPaper = id;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const cssInch = 96;
  const t = tileCanvas(id, Math.round(cssInch * dpr), draft.seed, draft.bw);
  const v = $('#paperView');
  v.style.backgroundImage = `url(${t.toDataURL()})`;
  v.style.backgroundSize = `${cssInch}px ${cssInch}px`;
  $('#paperViewName').textContent = paperById(id).name;
  v.hidden = false;
  $('#paperViewUse').focus();
}
$('#paperViewBack').addEventListener('click', () => {
  $('#paperView').hidden = true;
  showStep();
});
$('#paperViewUse').addEventListener('click', () => {
  draft.paper = viewingPaper;
  $('#paperView').hidden = true;
  go(2);
});

// Step 4: gift
const shapeThumbCache = new Map();
function shapeThumb(id, number) {
  const key = id === 'number' ? `number|${number}` : id;
  if (!shapeThumbCache.has(key)) {
    const S = 120;
    const d = shapeDepth(id, S, S, 60, number);
    const c = makeCanvas(S, S);
    c.getContext('2d').putImageData(shadeDepth(d, S, S), 0, 0);
    shapeThumbCache.set(key, c);
  }
  const src = shapeThumbCache.get(key);
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

function panelGift(panel) {
  const g = draft.gift;
  panel.innerHTML = `
    <p class="ok" data-room></p>
    <h3>What's hidden in the paper?</h3>
    <div class="radios" role="radiogroup" aria-label="What to hide">
      <label><input type="radio" name="mode" value="text"> A word</label>
      <label><input type="radio" name="mode" value="shape"> A shape</label>
      <label><input type="radio" name="mode" value="both"> A shape and a word</label>
    </div>
    <label class="field" data-for="text"><span>Hidden word</span>
      <textarea class="word" rows="3" maxlength="60" placeholder="ZOO" autocomplete="off" autocapitalize="characters" spellcheck="false"></textarea>
      <small class="note">Short, chunky words work best (ZOO, POOL, SPLASH). Press Enter for a new line: up to four lines, if the sheet is big enough.</small>
    </label>
    <div class="warn" data-warn hidden></div>
    <div data-for="shape">
      <h3>Shape</h3>
      <div class="shape-grid"></div>
      <label class="field" data-number hidden><span>The number (one to three digits)</span>
        <input type="number" min="0" max="999" inputmode="numeric" style="max-width:8em"></label>
    </div>
    <div class="two">
      <label class="field"><span>To</span><input type="text" name="to" placeholder="the Smith family" autocomplete="off"></label>
      <label class="field"><span>From</span><input type="text" name="from" placeholder="Grandpa Mike" autocomplete="off"></label>
    </div>
    <label class="field"><span>Small-print answer on the front</span>
      <textarea name="message" rows="2"></textarea>
      <small class="note" data-msgnote></small>
    </label>
    <label class="check"><input type="checkbox" name="mystery"> <span><strong>Mystery mode:</strong> leave the small-print answer off the front.</span></label>
    <div class="radios" data-where hidden style="margin-left:26px">
      <label><input type="radio" name="where" value="back"> Answer on the back only</label>
      <label><input type="radio" name="where" value="slip"> Answer on a separate slip at the end of the set</label>
    </div>
    <label class="check"><input type="checkbox" name="bw"> <span>Black-and-white paper (for a black-and-white printer)</span></label>`;

  const modeInputs = panel.querySelectorAll('input[name=mode]');
  modeInputs.forEach((r) => { r.checked = r.value === g.mode; });
  const word = $('textarea.word', panel);
  word.value = g.text;
  const warnEl = $('[data-warn]', panel);
  const msg = $('textarea[name=message]', panel);
  const msgNote = $('[data-msgnote]', panel);
  const numberField = $('[data-number]', panel);
  const numberInput = $('input', numberField);
  numberInput.value = g.number;

  const room = $('[data-room]', panel);
  const refresh = () => {
    room.textContent = roomText(draft);
    room.hidden = g.mode === 'shape';
    $('[data-for=text]', panel).hidden = g.mode === 'shape';
    $('[data-for=shape]', panel).hidden = g.mode === 'text';
    numberField.hidden = !(g.mode !== 'text' && g.shape === 'number');
    const warns = textWarnings(draft);
    warnEl.hidden = !warns.length;
    warnEl.textContent = warns.join(' ');
    if (draft.messageAuto) msg.value = defaultMessage(draft);
    msgNote.innerHTML = draft.messageAuto
      ? 'Filled in for you from To, From and the gift. Edit it to say more, like "a year of zoo visits".'
      : 'Your own wording. <button type="button" class="link" data-reset>Go back to the automatic wording</button>';
    $('[data-reset]', panel)?.addEventListener('click', () => { draft.messageAuto = true; refresh(); });
  };

  modeInputs.forEach((r) => r.addEventListener('change', () => { g.mode = r.value; refresh(); }));
  word.addEventListener('input', () => {
    const lines = word.value.split('\n');
    if (lines.length > 5) word.value = lines.slice(0, 5).join('\n');
    g.text = word.value;
    refresh();
  });
  numberInput.addEventListener('input', () => {
    g.number = String(numberInput.value).replace(/\D/g, '').slice(0, 3);
    const t = $(`.shape-thumb[data-id=number] canvas`, panel);
    if (t && g.number) t.replaceWith(shapeThumb('number', g.number));
    refresh();
  });

  const grid = $('.shape-grid', panel);
  let lastOcc = null;
  for (const s of shapesFor(draft.occasion)) {
    const own = s.occasion === draft.occasion;
    if (own !== lastOcc) {
      const sep = document.createElement('div');
      sep.className = 'shape-sep';
      sep.textContent = own ? `${OCCASIONS.find((o) => o.id === draft.occasion).name} shapes` : 'More shapes';
      grid.append(sep);
      lastOcc = own;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shape-thumb';
    b.dataset.id = s.id;
    b.setAttribute('aria-pressed', String(g.shape === s.id));
    b.append(shapeThumb(s.id, g.number));
    b.append(document.createTextNode(s.name));
    b.addEventListener('click', () => {
      g.shape = s.id;
      grid.querySelectorAll('.shape-thumb').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      refresh();
    });
    grid.append(b);
  }

  for (const k of ['to', 'from']) {
    const inp = $(`input[name=${k}]`, panel);
    inp.value = draft[k];
    inp.addEventListener('input', () => { draft[k] = inp.value; refresh(); });
  }
  msg.addEventListener('input', () => { draft.messageAuto = false; draft.message = msg.value; refresh(); });
  if (!draft.messageAuto) msg.value = draft.message;

  const myst = $('input[name=mystery]', panel);
  const where = $('[data-where]', panel);
  myst.checked = draft.mystery.on;
  where.hidden = !draft.mystery.on;
  myst.addEventListener('change', () => { draft.mystery.on = myst.checked; where.hidden = !myst.checked; });
  where.querySelectorAll('input').forEach((r) => {
    r.checked = r.value === draft.mystery.where;
    r.addEventListener('change', () => { draft.mystery.where = r.value; });
  });
  const bw = $('input[name=bw]', panel);
  bw.checked = draft.bw;
  bw.addEventListener('change', () => { draft.bw = bw.checked; });
  refresh();
}

/**
 * How much text fits on this sheet, in plain words, found by trying ordinary
 * words against the same check the warnings use. (Wide letters such as M, W
 * and O take a little more room, so the numbers are "about".)
 */
function roomText(sheet) {
  const probe = (text) => textWarnings({ ...sheet, gift: { ...sheet.gift, text } }).length === 0;
  const WORD = 'SPLASHER';
  let letters = 0;
  while (letters < 7 && probe(WORD.slice(0, letters + 1))) letters++;
  const short = Math.min(letters, 4);
  let lines = 0;
  while (short && lines < 4 && probe(Array(lines + 1).fill('POOL'.slice(0, short)).join('\n'))) lines++;
  const size = sizeLabel(sheet);
  if (!letters) return `${size}: this sheet is too small for a hidden word. Pick a shape, or go back and choose a bigger size.`;
  const per = letters >= 7 ? '7' : `${letters}`;
  const rows = lines > 1 ? `, and up to ${lines} lines of ${short}-letter words` : '';
  return `${size}: room for about ${per} letters on a line${rows}.`;
}

// Step 3: size (chosen before the gift: it decides how much text fits)
function panelSize(panel) {
  panel.innerHTML = `
    <h3>How big is the sheet?</h3>
    <p class="note">Pick the size first: it decides how big the hidden word can be. Cereal boxes vary, so measure the back of the box. The pattern stays about one inch wide at every size; only the picture area grows or shrinks.</p>
    <div class="size-list" role="radiogroup" aria-label="Sheet size"></div>
    <div class="custom-dims" data-custom hidden>
      <label>Width <input type="number" name="w" min="4" max="14" step="0.25" inputmode="decimal"> in</label>
      <label>Height <input type="number" name="h" min="4" max="14" step="0.25" inputmode="decimal"> in</label>
    </div>
    <p data-page></p>
    <div class="warn" data-warn hidden></div>
    <label class="check"><input type="checkbox" name="dots"> <span>Also print the two guide dots on the sheet (below the picture). They help beginners: relax your eyes until the two dots look like three.</span></label>`;
  const list = $('.size-list', panel);
  for (const p of SIZE_PRESETS) {
    const l = document.createElement('label');
    l.innerHTML = `<input type="radio" name="size" value="${p.id}"> ${esc(p.name)} <span class="dims">${p.w ? `${p.w} × ${p.h} in` : 'type width and height'}</span>`;
    list.append(l);
  }
  const custom = $('[data-custom]', panel);
  const wIn = $('input[name=w]', panel), hIn = $('input[name=h]', panel);
  wIn.value = draft.size.w; hIn.value = draft.size.h;
  const pageEl = $('[data-page]', panel);
  const warnEl = $('[data-warn]', panel);
  const refresh = () => {
    custom.hidden = draft.size.preset !== 'custom';
    const { w, h } = sheetSize(draft);
    const pf = pageFor(w, h);
    if (pf.error) { pageEl.className = 'err'; pageEl.textContent = pf.error; }
    else {
      const full = Math.abs(pf.page.w - w) < 1e-6 && Math.abs(pf.page.h - h) < 1e-6;
      pageEl.className = 'ok';
      pageEl.textContent = full
        ? `Prints on ${pf.page.name} paper, filling the page.`
        : `Prints on ${pf.page.name} paper (${pf.page.w} × ${pf.page.h} in), centered, with light trim marks so you can cut it to ${w} × ${h} in.`;
    }
    const warns = textWarnings(draft);
    warnEl.hidden = !warns.length;
    warnEl.textContent = warns.join(' ');
  };
  list.querySelectorAll('input').forEach((r) => {
    r.checked = r.value === draft.size.preset;
    r.addEventListener('change', () => {
      draft.size.preset = r.value;
      if (r.value !== 'custom') {
        const p = SIZE_PRESETS.find((x) => x.id === r.value);
        draft.size.w = p.w; draft.size.h = p.h;
        wIn.value = p.w; hIn.value = p.h;
      }
      refresh();
    });
  });
  for (const [inp, k] of [[wIn, 'w'], [hIn, 'h']]) {
    inp.addEventListener('input', () => { draft.size[k] = parseFloat(inp.value) || 0; refresh(); });
  }
  const dots = $('input[name=dots]', panel);
  dots.checked = draft.guideDots;
  dots.addEventListener('change', () => { draft.guideDots = dots.checked; });
  refresh();
}

// Step 5: preview
function panelPreview(panel) {
  const { w, h } = sheetSize(draft);
  const pf = pageFor(w, h);
  panel.innerHTML = `
    <h3>Preview</h3>
    ${pf.error ? `<p class="err">${esc(pf.error)} Go back to Size to fix it.</p>` : ''}
    <div class="preview-wrap">
      <div class="viewer"><p class="note">Drawing the preview…</p></div>
      <div>
        <div class="side-note">
          <strong>How to see it on screen</strong>
          <ol>
            <li>Bring your face close to the picture and relax your eyes, as if looking through it.</li>
            <li>Slowly lean back. Watch the two dots above the picture: when they look like <strong>three</strong>, you're close.</li>
            <li>Hold still and the gift rises out of the paper.</li>
          </ol>
        </div>
        <div class="side-note">
          <strong>Printing:</strong> plain white paper is fine; heavier white card stock or matte photo paper is optional and looks nicer and holds up better taped to a box. Always print at <strong>100% ("Actual size")</strong>, never "Fit to page". Print double-sided, <strong>flipping on the long edge</strong>, so the answer flap on the back folds up over the front the right way up.
        </div>
        <div class="back-prev"><p class="note">Back of the sheet:</p></div>
      </div>
    </div>`;
  if (pf.error) { $('.viewer', panel).innerHTML = ''; return; }
  const sheet = structuredClone(draft);
  (async () => {
    const dpi = 96;
    const f = await renderFront(sheet, dpi);
    if (!panel.isConnected) return;
    // Two dots one pattern-repeat apart, above the picture.
    const band = 40;
    const c = makeCanvas(f.width, f.height + band);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(f, 0, band);
    ctx.fillStyle = '#222';
    for (const x of [c.width / 2 - dpi / 2, c.width / 2 + dpi / 2]) {
      ctx.beginPath(); ctx.arc(x, band / 2, 7, 0, Math.PI * 2); ctx.fill();
    }
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `Front of the sheet: ${paperById(sheet.paper).name} wrapping paper with a hidden 3D picture, and a gift tag.`);
    const v = $('.viewer', panel);
    v.innerHTML = '';
    v.append(c);
    const b = await renderBack(sheet, 60);
    if (!panel.isConnected) return;
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', 'Back of the sheet: how to see it, and the answer on a fold-up flap.');
    $('.back-prev', panel).append(b);
  })().catch((err) => {
    console.error(err);
    $('.viewer', panel).innerHTML = '<p class="err">Sorry, the preview could not be drawn.</p>';
  });
}

// ---------- batch mode ----------

function shapeOptions(selected) {
  return ['<option value="">None (word only)</option>']
    .concat(SHAPES.map((s) => `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)}</option>`))
    .join('');
}

function paperOptions(selected) {
  return OCCASIONS.map((o) => `<optgroup label="${esc(o.name)}">${papersFor(o.id)
    .map((p) => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
}

function sizeOptions(selected) {
  return SIZE_PRESETS.map((p) => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}${p.w ? ` (${p.w}×${p.h})` : ''}</option>`).join('');
}

function renderBatch() {
  const body = $('#batchBody');
  body.innerHTML = '';
  sheets.forEach((s) => {
    const tr = document.createElement('tr');
    const shapeSel = s.gift.mode === 'text' ? '' : s.gift.shape;
    tr.innerHTML = `
      <td><input type="text" data-k="to" aria-label="To" value="${esc(s.to)}"></td>
      <td><input type="text" data-k="from" aria-label="From" value="${esc(s.from)}"></td>
      <td><textarea data-k="text" rows="1" aria-label="Hidden word">${esc(s.gift.mode === 'shape' ? '' : s.gift.text)}</textarea><div class="warn" hidden></div></td>
      <td><select data-k="shape" aria-label="Shape">${shapeOptions(shapeSel)}</select>
        <input type="text" data-k="number" aria-label="Number" placeholder="40" value="${esc(s.gift.number)}" ${s.gift.shape === 'number' && shapeSel ? '' : 'hidden'} style="margin-top:4px"></td>
      <td><select data-k="paper" aria-label="Wrapping paper">${paperOptions(s.paper)}</select></td>
      <td><select data-k="size" aria-label="Size">${sizeOptions(s.size.preset)}</select>
        <div class="custom" ${s.size.preset === 'custom' ? '' : 'hidden'}>
          <input type="number" data-k="w" aria-label="Width in inches" step="0.25" value="${s.size.w}">×
          <input type="number" data-k="h" aria-label="Height in inches" step="0.25" value="${s.size.h}"></div></td>
      <td><input type="checkbox" data-k="mystery" aria-label="Mystery mode" ${s.mystery.on ? 'checked' : ''}></td>
      <td class="acts"><button data-act="copy">Copy</button> <button data-act="delete">Delete</button></td>`;
    const warn = $('.warn', tr);
    const showWarn = () => {
      const w = textWarnings(s);
      warn.hidden = !w.length;
      warn.textContent = w.join(' ');
    };
    const syncMode = () => {
      const text = $('[data-k=text]', tr).value.trim();
      const shape = $('[data-k=shape]', tr).value;
      if (shape) s.gift.shape = shape;
      s.gift.mode = shape ? (text ? 'both' : 'shape') : 'text';
      $('[data-k=number]', tr).hidden = shape !== 'number';
    };
    tr.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      const v = e.target.value;
      if (k === 'to' || k === 'from') s[k] = v;
      if (k === 'text') s.gift.text = v;
      if (k === 'number') s.gift.number = v.replace(/\D/g, '').slice(0, 3);
      if (k === 'paper') { s.paper = v; s.occasion = paperById(v).occasion; }
      if (k === 'size') {
        s.size.preset = v;
        const p = SIZE_PRESETS.find((x) => x.id === v);
        if (p.w) { s.size.w = p.w; s.size.h = p.h; }
        $('.custom', tr).hidden = v !== 'custom';
      }
      if (k === 'w' || k === 'h') s.size[k] = parseFloat(v) || 0;
      if (k === 'mystery') s.mystery.on = e.target.checked;
      syncMode();
      showWarn();
      persist();
    });
    tr.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (!act) return;
      const i = sheets.indexOf(s);
      if (act === 'copy') sheets.splice(i + 1, 0, normalize(structuredClone(s)));
      if (act === 'delete') {
        if (!confirm('Delete this row?')) return;
        sheets.splice(i, 1);
      }
      persist();
      renderBatch();
    });
    body.append(tr);
    showWarn();
  });
}

$('#batchAdd').addEventListener('click', () => {
  const prev = sheets[sheets.length - 1];
  const s = newSheet();
  if (prev) { s.from = prev.from; s.paper = prev.paper; s.occasion = prev.occasion; s.size = { ...prev.size }; }
  sheets.push(s);
  persist();
  renderBatch();
  $('#batchBody tr:last-child input')?.focus();
});
$('#batchPreview').addEventListener('click', () => setView('list'));
$('#batchPdf').addEventListener('click', async () => {
  const blob = await buildPdf(sheets);
  if (blob) download(blob, 'hidden-gift-sheets.pdf');
});

// ---------- views ----------

let view = 'list';
function setView(v) {
  view = v;
  $('#listView').hidden = v !== 'list';
  $('#batchView').hidden = v !== 'batch';
  $('#viewList').setAttribute('aria-selected', String(v === 'list'));
  $('#viewBatch').setAttribute('aria-selected', String(v === 'batch'));
  renderAll();
}
function renderAll() {
  if (view === 'list') renderList(); else renderBatch();
}
$('#viewList').addEventListener('click', () => setView('list'));
$('#viewBatch').addEventListener('click', () => setView('batch'));
$('#addGift').addEventListener('click', () => openWizard(null));

// ---------- files, sharing, links ----------

function setJson() {
  return JSON.stringify(toRecipe(sheets), null, 2);
}
const SET_NAME = 'hidden-gifts.giftset.json';

$('#downloadPdf').addEventListener('click', async () => {
  const blob = await buildPdf(sheets);
  if (blob) download(blob, 'hidden-gift-sheets.pdf');
});
$('#saveFile').addEventListener('click', () => {
  if (!sheets.length) return alert('There are no sheets to save yet.');
  download(new Blob([setJson()], { type: 'application/json' }), SET_NAME);
});
$('#openFile').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const loaded = fromRecipe(JSON.parse(await file.text()));
    if (sheets.length && !confirm(`Replace your ${sheets.length} current sheet(s) with the ${loaded.length} in "${file.name}"?`)) return;
    sheets = loaded;
    persist();
    renderAll();
  } catch (err) {
    alert(err instanceof SyntaxError ? 'That file couldn\'t be read as a set file.' : err.message);
  }
});

function b64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function shareLinkFor(list) {
  const r = toRecipe(list);
  delete r.note;
  return `${location.origin}${location.pathname}#set=${b64url(JSON.stringify(r))}`;
}

async function shareFile(file, title) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
    }
  }
  download(file, file.name);
  return 'downloaded';
}

const shareStatus = (html) => { $('#shareStatus').innerHTML = html; };
$('#shareBtn').addEventListener('click', () => {
  if (!sheets.length) return alert('There are no sheets to share yet.');
  shareStatus('');
  $('#shareLink').disabled = false;
  $('#shareBox').hidden = false;
  $('#shareSet').focus();
});
$('#shareBox').addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target === $('#shareBox')) $('#shareBox').hidden = true;
});
$('#shareSet').addEventListener('click', async () => {
  const file = new File([setJson()], SET_NAME, { type: 'application/json' });
  const r = await shareFile(file, 'Hidden gift sheets');
  shareStatus(r === 'downloaded'
    ? 'This browser has no share menu, so the set file was downloaded instead. Attach it to an email or message.'
    : r === 'shared' ? 'Sent.' : '');
});
$('#sharePdf').addEventListener('click', async () => {
  const blob = await buildPdf(sheets);
  if (!blob) return;
  const file = new File([blob], 'hidden-gift-sheets.pdf', { type: 'application/pdf' });
  // Making the PDF takes a moment, and phones only open the share menu
  // straight after a tap, so ask for one more tap.
  shareStatus('<p>The PDF is ready.</p><button type="button" class="primary" id="sharePdfNow">Share the PDF now</button>');
  $('#sharePdfNow').addEventListener('click', async () => {
    const r = await shareFile(file, 'Hidden gift sheets (PDF)');
    shareStatus(r === 'downloaded' ? 'This browser has no share menu, so the PDF was downloaded instead.' : r === 'shared' ? 'Sent.' : '');
  });
  $('#sharePdfNow').focus();
});
$('#shareLink').addEventListener('click', async () => {
  if (sheets.length > 2) {
    shareStatus('<p>A link works for one or two sheets. For a bigger set, send the set file instead: it holds any number of sheets and opens the same way.</p>');
    return;
  }
  const url = shareLinkFor(sheets);
  if (navigator.share) {
    try { await navigator.share({ url, title: 'Hidden gift sheets' }); shareStatus('Sent.'); return; } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  let copied = false;
  try { await navigator.clipboard.writeText(url); copied = true; } catch { /* show it instead */ }
  shareStatus(`<p>${copied ? 'Link copied. Paste it into an email or message.' : 'Copy this link:'}</p><input type="text" readonly value="${esc(url)}" aria-label="Share link">`);
  $('#shareStatus input').select();
});

function loadFromHash() {
  const m = location.hash.match(/^#set=([A-Za-z0-9_-]+)$/);
  if (!m) return;
  try {
    const loaded = fromRecipe(JSON.parse(unb64url(m[1])));
    if (!sheets.length || confirm(`This link holds ${loaded.length} sheet(s). Replace your current ${sheets.length} sheet(s) with them?`)) {
      sheets = loaded;
      persist();
    }
  } catch {
    alert('That link couldn\'t be read. It may have been cut short when it was copied.');
  }
  history.replaceState(null, '', location.pathname + location.search);
}

// ---------- keyboard ----------

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#paperView').hidden) { $('#paperView').hidden = true; showStep(); return; }
  if (!$('#shareBox').hidden) { $('#shareBox').hidden = true; return; }
  if (!$('#wizard').hidden && confirm('Close without saving this sheet?')) closeWizard();
});

// ---------- start ----------

loadFromHash();
window.addEventListener('hashchange', () => { loadFromHash(); renderAll(); });
renderAll();

// For tests and the console.
window.hiddenGifts = { get sheets() { return sheets; }, buildPdf, toRecipe, fromRecipe, HOW_TO, messageOf };
