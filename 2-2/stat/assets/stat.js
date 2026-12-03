// MATH 243 widgets (copied from the 2-1 maths book and adapted): KaTeX, solve-on-paper question cards (step
// reveal, self-grade, redo list), final-answer checking with math.js, optional AI check of a photo of your
// notebook (Amos), mandatory-practice bookkeeping, plus tables and small SVG charts. Load after book.js.

// any script error on the page is recorded on <body data-err> so tools/check.sh can see it
addEventListener('error', e => { document.body.dataset.err = e.message || 'error'; });

// ---------- KaTeX: \( inline \) and \[ display \] ----------
const KX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/'; let kxReady = null;
const loadJs = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
function loadKatex() { if (kxReady) return kxReady; const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = KX + 'katex.min.css'; document.head.append(css); return kxReady = loadJs(KX + 'katex.min.js').then(() => loadJs(KX + 'contrib/auto-render.min.js')); }
function tex(el = document.body) { loadKatex().then(() => renderMathInElement(el, { delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false })).catch(() => {}); }
const host = sel => typeof sel === 'string' ? $(sel) : sel;

// ---------- mandatory-practice bookkeeping (localStorage; pages still work without it) ----------
const PAGE = (() => { const m = /stat\/(.*?)(?:[?#].*)?$/.exec(location.pathname); return (m && m[1]) || location.pathname.split('/').slice(-2).join('/'); })();
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const Must = {
  KEY: 'math243-must', items: {},
  load() { return store.get(this.KEY, {}); },
  save(o) { store.set(this.KEY, o); },
  reg(id, need) { this.items[id] = need; },
  got(id) { return (this.load()[PAGE]?.w?.[id]) || 0; },
  setv(id, v) { const o = this.load(), p = o[PAGE] ||= { w: {} }; p.w ||= {}; p.w[id] = v; this.sync(o); },
  sync(o = this.load()) { const p = o[PAGE] ||= { w: {} }; p.total = Object.values(this.items).reduce((a, b) => a + b, 0); p.done = Object.entries(this.items).reduce((a, [k, n]) => a + Math.min(n, p.w?.[k] || 0), 0); this.save(o); paintToc(o); paintGate(); return p; },
};
function paintToc(o = Must.load()) { document.querySelectorAll('nav.toc a[href]').forEach(a => { const m = /stat\/(.*)$/.exec(a.href); const p = m && o[m[1]]; a.classList.toggle('fin', !!p && p.total > 0 && p.done >= p.total); a.classList.toggle('debt', !!p && !!p.skipped && !(p.done >= p.total)); }); }
function paintGate() {
  const next = document.querySelector('.pager a.next'), old = document.querySelector('.gate'); if (old) old.remove();
  if (!next || !Object.keys(Must.items).length) return;
  const total = Object.values(Must.items).reduce((a, b) => a + b, 0), done = Object.keys(Must.items).reduce((a, k) => a + Math.min(Must.items[k], Must.got(k)), 0);
  if (done >= total || Must.load()[PAGE]?.skipped) { next.style.opacity = ''; next.onclick = null; return; }
  next.style.opacity = .45; next.onclick = e => { e.preventDefault(); document.querySelector('.gate')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const g = document.createElement('div'); g.className = 'gate';
  g.innerHTML = `<b>Practice first: ${done} of ${total} mandatory questions graded.</b> This chapter is finished when every amber box is solved on paper and graded. <button class="must-b" type="button">Skip for now, and log it as debt</button>`;
  g.querySelector('button').onclick = () => { const o = Must.load(); (o[PAGE] ||= { w: {} }).skipped = true; Must.save(o); paintGate(); paintToc(o); };
  next.closest('.pager').before(g);
}

// ---------- grades: one record per question, read by the redo page ----------
// GRADES[page#id] = {g: 'ok'|'slip'|'no', t: time, s: source label, q: plain question text}
const GKEY = 'math243-grades';
const grades = () => store.get(GKEY, {});
function setGrade(id, g, c) { const a = grades(); if (g) a[PAGE + '#' + id] = { g, t: Date.now(), s: c.src || '', q: plain(c.q).slice(0, 160) }; else delete a[PAGE + '#' + id]; store.set(GKEY, a); }

// ---------- final-answer check (math.js, loaded on first use) ----------
// ans: {num: 12.5} or {expr: 'x^2*y + C', vars: ['x','y'], upto: 'const'} ; upto 'const' ignores an added constant, 'scale' a constant factor.
let mjReady = null;
const loadMath = () => mjReady ||= loadJs('https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.js');
const cleanIn = s => String(s).replace(/\s+/g, ' ').replace(/\bln\b/g, 'log').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/×|·/g, '*').replace(/−/g, '-').replace(/\bC\b|\bc\d?\b/g, '0').trim();
async function checkAns(ans, text) {
  await loadMath();
  const ev = (s, sc) => { const v = math.evaluate(cleanIn(s), { ...sc }); return typeof v === 'number' ? v : math.complex(v).re + 1e-7 * math.complex(v).im; };
  try {
    if (ans.num !== undefined) { const v = ev(text, {}); return Math.abs(v - ans.num) <= Math.max(1e-6, Math.abs(ans.num) * (ans.tol ?? 2e-3)); }
    const vars = ans.vars || ['x', 'y', 'z'], pts = [];
    for (let k = 0; k < 6; k++) pts.push(Object.fromEntries(vars.map((v, i) => [v, 0.37 + 0.61 * k + 0.23 * i * (k % 3) + 0.11 * i])));
    const A = pts.map(p => ev(text, p)), B = pts.map(p => ev(ans.expr, p));
    if (A.some(v => !isFinite(v)) || B.some(v => !isFinite(v))) return false;
    const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
    if (ans.upto === 'const') return A.every((a, i) => close(a - A[0], B[i] - B[0]));
    if (ans.upto === 'scale') { const k = A[0] / B[0]; return isFinite(k) && A.every((a, i) => close(a, k * B[i])); }
    return A.every((a, i) => close(a, B[i]));
  } catch { return null; }
}

// ---------- the question card ----------
// c = {id, src: '2023-24 Q1(a) · 10 marks', q: html, steps: [html...], ans?: {...}, fmt?: 'how to type the answer',
//      points?: [key steps the marker looks for; defaults to step text], must: true|false}
function solve(sel, c) {
  const el = host(sel); el.id ||= 'q-' + c.id; el.classList.add('must', 'solve'); if (!c.must) el.classList.add('opt');
  if (c.must) Must.reg(c.id, 1);
  let shown = 0;
  const label = { ok: '✓ got it', slip: '~ small slip', no: '✗ could not' };
  function paint() {
    const g = grades()[PAGE + '#' + c.id]?.g, done = !!g;
    el.classList.toggle('ok', done && g === 'ok');
    el.innerHTML = `<div class="must-h"><span>${c.must ? 'Mandatory · ' : ''}solve on paper${c.src ? ' · ' + c.src : ''}</span><span>${done ? label[g] : ''}</span></div>
      <div class="must-q">${c.q}</div>
      ${c.ans ? `<form class="must-f"><input aria-label="Your final answer" autocomplete="off" spellcheck="false" placeholder="${c.fmt || 'final answer (optional check), e.g. 33.6'}"><button class="must-b" type="submit">Check answer</button></form><div class="must-r" aria-live="polite"></div>` : ''}
      <div class="must-f" style="margin-top:8px"><button class="must-b" type="button" data-step>${shown ? 'Next step' : 'I solved it on paper: show step 1'}</button><button class="must-b" type="button" data-all>Show all steps</button></div>
      <ol class="steps">${c.steps.slice(0, shown).map(s => `<li>${s}</li>`).join('')}</ol>
      <div class="grade" ${shown >= c.steps.length ? '' : 'hidden'}><span class="tracer-hint">Compare with your page, then grade yourself honestly. ✗ and ~ go to the <a href="${ROOT}start/01-redo.html">redo list</a>.</span><div class="must-f"><button class="must-b" data-g="ok" type="button">✓ Got it right</button><button class="must-b" data-g="slip" type="button">~ Small slip</button><button class="must-b" data-g="no" type="button">✗ Could not / wrong method</button>${done ? '<button class="must-b" data-g="" type="button">Reset</button>' : ''}</div></div>`;
    const res = el.querySelector('.must-r');
    el.querySelector('form')?.addEventListener('submit', async e => { e.preventDefault(); const v = el.querySelector('input').value; if (!v.trim()) return; res.className = 'must-r'; res.textContent = 'Checking…'; const r = await checkAns(c.ans, v); res.className = 'must-r ' + (r ? 'good' : 'bad'); res.innerHTML = r === null ? 'Could not read that. Use * for multiply, ^ for powers, sqrt(), sin(), exp(), log() (= ln), pi.' : r ? '<b>Correct final answer.</b> Now check your working against the steps.' : '<b>Not this.</b> Find your first wrong line before opening the steps.'; });
    el.querySelector('[data-step]').onclick = () => { shown = Math.min(c.steps.length, shown + 1); paint(); };
    el.querySelector('[data-all]').onclick = () => { shown = c.steps.length; paint(); };
    el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const v = b.dataset.g; setGrade(c.id, v, c); if (c.must) Must.setv(c.id, v ? 1 : 0); paint(); });
    if (shown >= c.steps.length) aiBox(el.querySelector('.grade'), c);
    tex(el);
  }
  paint(); if (c.must) Must.sync();
}
// worked example: same card, not mandatory (steps start hidden so you try it first)
function worked(sel, c) { solve(sel, { ...c, must: false, id: c.id || 'w' + Math.random().toString(36).slice(2, 7) }); }

// ---------- optional AI check of a photo of your written solution (Amos: free, no key, from the browser) ----------
const AMOS = 'https://api.amos.scira.ai/v1/systemone';
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\s+/g, ' ').trim(); };
const photoB64 = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = im.width * k; cv.height = im.height * k; cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', .85).split(',')[1]); }; im.onerror = () => no(new Error('That file could not be read as an image.')); im.src = u; });
async function amosMark(c, image) {
  const pts = (c.points || c.steps).map(plain), qs = {};
  pts.forEach((p, i) => { qs['kp_' + i] = { type: 'choice', instructions: `Model-solution step: "${p}". Does the handwritten solution in the attached photo contain this step (or an equivalent correct one)? Judge the mathematics, not the notation.`, criteria: { established: 'Present and correct', partial: 'Attempted but incomplete or with an algebra slip', contradicted: 'Present but mathematically wrong', absent: 'Not there' } }; });
  qs.on_topic = { type: 'noul', instructions: 'The photo shows a handwritten attempt at this question.' };
  const body = JSON.stringify({ model: 'amos-1-large', questions: qs, images: [image], state: { question: plain(c.q), model_solution: c.steps.map(plain).join(' | ').slice(0, 12000) } });
  let r; for (let n = 0; n < 4; n++) { r = await fetch(AMOS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); if (![429, 503].includes(r.status) || n === 3) break; await new Promise(ok => setTimeout(ok, Math.min(+r.headers.get('Retry-After') || 2 ** (n + 1), 30) * 1000)); }
  if (!r.ok) throw new Error('The AI service answered ' + r.status + '. Grade it yourself against the steps.');
  const a = (await r.json()).answers;
  return { onTopic: a.on_topic?.noul ?? 1, st: pts.map((p, i) => { const pr = a['kp_' + i]?.probabilities || {}, e = pr.established || 0, m = pr.partial || 0; return [p, (pr.contradicted || 0) >= .5 ? '⚠ wrong' : e >= .7 ? '✓' : e + m <= .3 ? '✗ missing' : '~ partly']; }) };
}
function aiBox(where, c) {
  const box = document.createElement('details'); box.className = 'must-model';
  box.innerHTML = `<summary>AI check of your notebook page (optional)</summary><p class="tracer-hint">Photo goes to Amos (scira.ai), which keeps requests to improve its models: photograph only the working, no name or roll. It can misread handwriting; your own grade is what counts.</p><div class="must-f"><label class="must-b">📷 Choose photo <input type="file" accept="image/*" capture="environment" hidden></label><button class="must-b" type="button">Check my working</button></div><div class="must-r" aria-live="polite"></div>`;
  const file = box.querySelector('input'), go = box.querySelector('button'), out = box.querySelector('.must-r');
  file.onchange = () => { file.closest('label').firstChild.textContent = file.files[0] ? '📷 Photo chosen ' : '📷 Choose photo '; };
  go.onclick = async () => {
    if (!file.files[0]) { out.className = 'must-r bad'; out.textContent = 'Choose a photo first.'; return; }
    go.disabled = true; out.className = 'must-r'; out.textContent = 'Reading your page, about 15 seconds…';
    try {
      const m = await amosMark(c, await photoB64(file.files[0]));
      if (m.onTopic < .3) { out.className = 'must-r bad'; out.textContent = 'This does not look like an attempt at this question. Retake the photo in good light.'; return; }
      out.className = 'must-r'; out.innerHTML = '<ul class="pts">' + m.st.map(([p, s]) => `<li><b>${s}</b> ${p.slice(0, 140)}</li>`).join('') + '</ul>';
    } catch (e) { out.className = 'must-r bad'; out.textContent = e.message || 'Could not reach the AI service.'; }
    finally { go.disabled = false; }
  };
  where.append(box);
}

// ---------- redo list (start/01-redo.html) ----------
function redoList(sel) {
  const el = host(sel), a = grades(), rows = Object.entries(a).filter(([, v]) => v.g !== 'ok').sort((x, y) => (x[1].g === 'no' ? 0 : 1) - (y[1].g === 'no' ? 0 : 1) || x[1].t - y[1].t);
  const ok = Object.values(a).filter(v => v.g === 'ok').length;
  el.innerHTML = `<p class="key">${ok} questions graded ✓ · ${rows.length} to redo.</p>` + (rows.length ? '<ol>' + rows.map(([k, v]) => { const [p, id] = k.split('#'); return `<li><b>${v.g === 'no' ? '✗' : '~'}</b> <a href="${ROOT}${p}#q-${id}">${v.s || p}</a> <span class="tracer-hint">${p}</span><br><span class="tracer-hint">${v.q}</span></li>`; }).join('') + '</ol>' : '<p>Nothing to redo yet. Grade questions in the chapters and the ✗ / ~ ones land here.</p>');
}


// ---------- tables ----------
// tbl(rows, {foot}) -> HTML string. rows[0] is the header; foot: true makes the last row a bold total row.
// Cells are HTML (KaTeX \( \) works). Use inside card steps, or table(sel, rows) to fill a div.
function tbl(rows, { foot = false } = {}) {
  const tr = (r, t) => '<tr>' + r.map(c => `<${t}>${c}</${t}>`).join('') + '</tr>';
  const body = rows.slice(1).map((r, i) => i === rows.length - 2 && foot ? tr(r.map(c => c === '' ? '' : `<b>${c}</b>`), 'td') : tr(r, 'td')).join('');
  return `<div class="tbl"><table class="stbl">${tr(rows[0], 'th')}${body}</table></div>`;
}
function table(sel, rows, o) { host(sel).innerHTML = tbl(rows, o); tex(host(sel)); }
// Build a grouped-data table one column at a time. cols: [{h: header, v: [cells...], t: total or '', cap: caption}]
// The first `start` columns show in frame 1; each later frame adds one column with its caption.
function buildTable(sel, cols, { start = 3 } = {}) {
  const n = cols[0].v.length, frames = [];
  for (let k = start; k <= cols.length; k++) {
    const cs = cols.slice(0, k), rows = [cs.map(c => c.h)];
    for (let i = 0; i < n; i++) rows.push(cs.map(c => c.v[i]));
    rows.push(cs.map(c => c.t ?? ''));
    frames.push({ html: tbl(rows, { foot: true }), cap: cols[k - 1].cap || '' });
  }
  stepper(sel, frames, { interval: 2600 });
  tex(host(sel));
}

// ---------- small SVG charts (colours from book.css, so dark mode works) ----------
// plot(sel, {x:[lo,hi], y:[lo,hi], xt:[ticks], yt:[ticks], xlab, ylab, w, h}, draw(X, Y) -> svg string)
function plot(sel, o, draw) {
  const W = o.w || 560, H = o.h || 300, l = 52, r = 16, t = 14, b = 46;
  const X = v => l + (v - o.x[0]) / (o.x[1] - o.x[0]) * (W - l - r), Y = v => H - b - (v - o.y[0]) / (o.y[1] - o.y[0]) * (H - t - b);
  const fmt = v => +v.toFixed(2);
  let g = `<line class="s-fg" x1="${l}" y1="${H - b}" x2="${W - r}" y2="${H - b}"/><line class="s-fg" x1="${l}" y1="${t}" x2="${l}" y2="${H - b}"/>`;
  for (const v of o.xt || []) g += `<line class="s-fg" x1="${X(v)}" y1="${H - b}" x2="${X(v)}" y2="${H - b + 4}"/><text class="lbl" x="${X(v)}" y="${H - b + 16}" text-anchor="middle">${fmt(v)}</text>`;
  for (const v of o.yt || []) g += `<line class="s-fg dash" style="opacity:.25" x1="${l}" y1="${Y(v)}" x2="${W - r}" y2="${Y(v)}"/><text class="lbl" x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  g += `<text class="lbl" x="${(l + W - r) / 2}" y="${H - 8}" text-anchor="middle">${o.xlab || ''}</text><text class="lbl" transform="translate(14 ${(t + H - b) / 2}) rotate(-90)" text-anchor="middle">${o.ylab || ''}</text>`;
  host(sel).innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="${o.label || o.ylab || 'chart'}">${g}${draw(X, Y)}</svg>`;
}
const ticks = (lo, hi, st) => { const a = []; for (let v = lo; v <= hi + 1e-9; v += st) a.push(+v.toFixed(6)); return a; };
// histogram on class boundaries; poly: also draw the frequency polygon through the mid-points
function hist(sel, { edges, f, ystep = 5, poly = false, ...o }) {
  const top = Math.ceil(Math.max(...f) / ystep) * ystep;
  plot(sel, { x: [edges[0], edges.at(-1)], y: [0, top], xt: edges, yt: ticks(0, top, ystep), ...o }, (X, Y) =>
    f.map((v, i) => `<rect class="cell" x="${X(edges[i])}" y="${Y(v)}" width="${X(edges[i + 1]) - X(edges[i])}" height="${Y(0) - Y(v)}"/><text class="big" x="${(X(edges[i]) + X(edges[i + 1])) / 2}" y="${Y(v) - 5}" text-anchor="middle">${v}</text>`).join('') +
    (poly ? `<polyline class="s-red" points="${f.map((v, i) => `${(X(edges[i]) + X(edges[i + 1])) / 2},${Y(v)}`).join(' ')}"/>` : ''));
}
// less-than ogive: points (upper boundary, cumulative f), starting at (first lower boundary, 0).
// read: {y, text} draws the dashed read-off line at that cumulative frequency and drops it to the x-axis.
function ogive(sel, { edges, F, ystep = 10, read, ...o }) {
  const top = Math.ceil(F.at(-1) / ystep) * ystep, pts = [[edges[0], 0], ...F.map((v, i) => [edges[i + 1], v])];
  plot(sel, { x: [edges[0], edges.at(-1)], y: [0, top], xt: edges, yt: ticks(0, top, ystep), ...o }, (X, Y) => {
    let g = `<polyline class="s-acc" points="${pts.map(([a, b]) => `${X(a)},${Y(b)}`).join(' ')}"/>` + pts.map(([a, b]) => `<circle cx="${X(a)}" cy="${Y(b)}" r="3.5" style="fill:var(--accent)"/>`).join('');
    if (read) {
      const k = pts.findIndex(([, b]) => b >= read.y), [a0, b0] = pts[k - 1], [a1, b1] = pts[k], xr = a0 + (read.y - b0) / (b1 - b0) * (a1 - a0);
      g += `<polyline class="s-red dash" points="${X(edges[0])},${Y(read.y)} ${X(xr)},${Y(read.y)} ${X(xr)},${Y(0)}"/><text class="red" x="${X(edges[0]) + 6}" y="${Y(read.y) - 6}">${read.text || read.y}</text><text class="red big" x="${X(xr) + 5}" y="${Y(0) - 8}">${read.x || +xr.toFixed(2)}</text>`;
    }
    return g;
  });
}
// scatter: pts [[x, y, label]]; line: [a, b] draws y = a + b x across the x range
function scatter(sel, { pts, line, ...o }) {
  plot(sel, o, (X, Y) => (line ? `<line class="s-red dash" x1="${X(o.x[0])}" y1="${Y(line[0] + line[1] * o.x[0])}" x2="${X(o.x[1])}" y2="${Y(line[0] + line[1] * o.x[1])}"/>` : '') +
    pts.map(([a, b, s]) => `<circle cx="${X(a)}" cy="${Y(b)}" r="5" style="fill:var(--accent)"/>${s ? `<text class="lbl" x="${X(a) + 8}" y="${Y(b) - 7}">${s}</text>` : ''}`).join(''));
}
// box plot on a number line: five = [min, Q1, median, Q3, max]; marks = extra labelled points (outliers)
function boxplot(sel, { five, x, xt, xlab = '', w = 560 }) {
  const H = 150, l = 30, r = 30, X = v => l + (v - x[0]) / (x[1] - x[0]) * (w - l - r), [mn, q1, me, q3, mx] = five, y = 60;
  let g = `<line class="s-fg" x1="${l}" y1="112" x2="${w - r}" y2="112"/>` + xt.map(v => `<line class="s-fg" x1="${X(v)}" y1="112" x2="${X(v)}" y2="117"/><text class="lbl" x="${X(v)}" y="130" text-anchor="middle">${v}</text>`).join('');
  g += `<line class="s-fg" x1="${X(mn)}" y1="${y}" x2="${X(q1)}" y2="${y}"/><line class="s-fg" x1="${X(q3)}" y1="${y}" x2="${X(mx)}" y2="${y}"/>` +
    `<line class="s-fg" x1="${X(mn)}" y1="${y - 10}" x2="${X(mn)}" y2="${y + 10}"/><line class="s-fg" x1="${X(mx)}" y1="${y - 10}" x2="${X(mx)}" y2="${y + 10}"/>` +
    `<rect class="cell" x="${X(q1)}" y="${y - 22}" width="${X(q3) - X(q1)}" height="44"/><line class="s-red" x1="${X(me)}" y1="${y - 22}" x2="${X(me)}" y2="${y + 22}"/>`;
  const names = ['Min', 'Q₁', 'Median', 'Q₃', 'Max'];
  five.forEach((v, i) => { g += `<text class="lbl" x="${X(v)}" y="${i % 2 ? y - 28 : y + 36}" text-anchor="middle">${names[i]} ${v}</text>`; });
  host(sel).innerHTML = `<svg viewBox="0 0 ${w} ${H}" width="${w}" role="img" aria-label="box plot">${g}<text class="lbl" x="${w / 2}" y="${H - 4}" text-anchor="middle">${xlab}</text></svg>`;
}
// stem-and-leaf display: rows [[stem, 'right leaves'] or [stem, 'right leaves', 'left leaves']], key: how to read one row.
// Left leaves (back-to-back plot) are given in increasing order and drawn growing away from the stem.
function stemleaf(sel, { rows, key, head }) {
  const lh = 24, cw = 16, dig = t => (t || '').replace(/\s/g, '').split(''), nl = Math.max(0, ...rows.map(r => dig(r[2]).length)), nr = Math.max(...rows.map(r => dig(r[1]).length));
  const sx = 24 + cw * nl + 30, W = Math.max(sx + 22 + cw * nr + 20, 280), H = 40 + lh * rows.length + 30;
  head ||= nl ? ['Leaf', 'Stem', 'Leaf'] : ['Stem', 'Leaf'];
  let g = `<line class="s-fg" x1="${sx + 8}" y1="28" x2="${sx + 8}" y2="${32 + lh * rows.length}"/>` + (nl ? `<line class="s-fg" x1="${sx - 34}" y1="28" x2="${sx - 34}" y2="${32 + lh * rows.length}"/>` : '');
  g += nl ? `<text class="lbl" x="${sx - 42}" y="20" text-anchor="end">${head[0]}</text><text class="lbl" x="${sx - 13}" y="20" text-anchor="middle">${head[1]}</text><text class="lbl" x="${sx + 20}" y="20">${head[2]}</text>`
          : `<text class="lbl" x="${sx}" y="20" text-anchor="end">${head[0]}</text><text class="lbl" x="${sx + 20}" y="20">${head[1]}</text>`;
  rows.forEach(([s, r, l], i) => {
    const y = 48 + lh * i;
    g += `<text class="big" x="${nl ? sx - 13 : sx}" y="${y}" text-anchor="${nl ? 'middle' : 'end'}">${s}</text>` + dig(r).map((d, j) => `<text class="big" x="${sx + 20 + cw * j}" y="${y}">${d}</text>`).join('');
    g += dig(l).map((d, j) => `<text class="big" x="${sx - 50 - cw * j}" y="${y}" text-anchor="end">${d}</text>`).join('');
  });
  g += `<text class="lbl" x="10" y="${H - 8}">${key}</text>`;
  host(sel).innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="stem-and-leaf plot">${g}</svg>`;
}
// tree diagram, drawn the way it goes on the exam script. Returns an SVG string (use in card steps or innerHTML).
// t = {kids: [{e: 'A', p: '0.45', kids: [...]}, ...]}; a leaf may carry end: 'P(A∩V′) = 0.1575' and hl: true (red path).
function tree(t, { dx = 140, dy = 40 } = {}) {
  let leaf = 0, depth = 0, g = '';
  const lay = (n, lvl) => { n.x = 14 + lvl * dx; depth = Math.max(depth, lvl); if (n.kids) { n.kids.forEach(k => lay(k, lvl + 1)); n.y = (n.kids[0].y + n.kids.at(-1).y) / 2; } else n.y = 22 + dy * leaf++; };
  lay(t, 0);
  const endX = 14 + depth * dx + 46;
  const draw = n => (n.kids || []).forEach(k => {
    const x0 = n === t ? n.x : n.x + 34, cls = k.hl ? 's-red' : 's-fg';
    g += `<line class="${cls}" x1="${x0}" y1="${n.y}" x2="${k.x - 4}" y2="${k.y}"/><text class="lbl" x="${(x0 + k.x) / 2 - 4}" y="${(n.y + k.y) / 2 + (k.y > n.y + 1 ? 12 : -5)}" text-anchor="end" style="fill:var(--accent)">${k.p}</text><text class="big${k.hl ? ' red' : ''}" x="${k.x}" y="${k.y + 5}">${k.e}</text>`;
    if (k.end) g += `<text class="${k.hl ? 'big red' : 'lbl'}" x="${endX}" y="${k.y + 4}">${k.end}</text>`;
    draw(k);
  });
  t.y ??= 22; draw(t);
  g = `<circle cx="${t.x}" cy="${t.y}" r="3" style="fill:var(--fg)"/>` + g;
  const W = endX + 200, H = 10 + dy * leaf;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto" role="img" aria-label="tree diagram">${g}</svg>`;
}

// ---------- distribution curve with shaded areas ----------
// curve(sel, {dist: 'normal'|'t'|'chi2'|'F'|'exp'|'unif', mu, sd (normal), a, b (unif), df (t, chi2), df: [v1, v2] (F), beta (exp mean),
//   shade: [a, b] or [[a, b], ...] (null = open end), tails: c (|x| > c for normal/t, x > c for chi2/F),
//   red: true (critical region colour), area: 'text' or ['text', ...] (one per shaded piece),
//   marks: [[x, 'label'], ...] (dashed line, e.g. the calculated z), x: [lo, hi], xt: [ticks], xlab, w, h})
// Normal with mu, sd: ticks at mu ± kσ with a z row under them. Returns the SVG string;
// pass sel = null to use it inside card steps, or a selector to fill a figure.
const lgam = x => { const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgam(1 - x);
  x -= 1; let a = c[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); };
const DENS = {
  normal: (x, o) => Math.exp(-(((x - o.mu) / o.sd) ** 2) / 2) / (o.sd * Math.sqrt(2 * Math.PI)),
  t: (x, { df: v }) => Math.exp(lgam((v + 1) / 2) - lgam(v / 2) - 0.5 * Math.log(v * Math.PI) - (v + 1) / 2 * Math.log(1 + x * x / v)),
  chi2: (x, { df: k }) => x <= 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - k / 2 * Math.LN2 - lgam(k / 2)),
  unif: (x, { a, b }) => x >= a && x <= b ? 1 / (b - a) : 0,
  exp: (x, { beta }) => x < 0 ? 0 : Math.exp(-x / beta) / beta,
  F: (x, { df: [a, b] }) => x <= 0 ? 0 : Math.exp(lgam((a + b) / 2) - lgam(a / 2) - lgam(b / 2) + a / 2 * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - (a + b) / 2 * Math.log(1 + a * x / b)),
};
function curve(sel, o) {
  o = { dist: 'normal', mu: 0, sd: 1, w: 520, h: 200, ...o };
  const pdf = x => DENS[o.dist](x, o), sym = o.dist === 'normal' || o.dist === 't', std = o.dist !== 'normal' || (o.mu === 0 && o.sd === 1);
  const pieces = o.tails != null ? (sym ? [[null, -o.tails], [o.tails, null]] : [[o.tails, null]]) : o.shade ? (Array.isArray(o.shade[0]) ? o.shade : [o.shade]) : [];
  let [lo, hi] = o.x || (o.dist === 'normal' ? [o.mu - 3.6 * o.sd, o.mu + 3.6 * o.sd] : o.dist === 't' ? [-4.2, 4.2]
    : o.dist === 'unif' ? [o.a - (o.b - o.a) / 4, o.b + (o.b - o.a) / 4] : o.dist === 'exp' ? [0, 5 * o.beta] : o.dist === 'chi2' ? [0, Math.max(o.df + 4.5 * Math.sqrt(2 * o.df), 8)] : [0, 5.5]);
  if (!sym && !o.x) for (const v of [...pieces.flat(), ...(o.marks || []).map(m => m[0])]) if (v != null && v > hi * 0.85 && v < hi * 2) hi = v * 1.2;
  const W = o.w, H = o.h, l = 16, r = 16, t = 26, b = std ? 30 : 46;
  const N = 480, xs = Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N);
  const ys = xs.map(pdf), body = Math.max(...xs.filter(x => x >= lo + (hi - lo) * 0.03).map(pdf)), top = Math.min(Math.max(...ys.filter(isFinite)), 2.5 * body) * 1.08;
  const X = v => l + (v - lo) / (hi - lo) * (W - l - r), Y = v => H - b - Math.min(v, top) / top * (H - t - b);
  const fmt = v => String(+(+v).toFixed(4)).replace('-', '−');
  let g = '';
  pieces.forEach(([a, bb], i) => {
    const a0 = Math.max(a ?? lo, lo), b0 = Math.min(bb ?? hi, hi); if (b0 <= a0) return;
    const seg = xs.filter(x => x > a0 && x < b0), pts = [a0, ...seg, b0].map(x => `${X(x).toFixed(1)},${Y(pdf(x)).toFixed(1)}`);
    g += `<polygon points="${X(a0).toFixed(1)},${Y(0)} ${pts.join(' ')} ${X(b0).toFixed(1)},${Y(0)}" style="fill:var(--${o.red ? 'red' : 'accent'});opacity:.32"/>`;
    for (const v of [a, bb]) if (v != null && v > lo && v < hi) g += `<line class="${o.red ? 's-red' : 's-acc'}" x1="${X(v)}" y1="${Y(0)}" x2="${X(v)}" y2="${Y(pdf(v))}"/>`;
    const txt = Array.isArray(o.area) ? o.area[i] : i === 0 ? o.area : null;
    if (txt) {
      const cx = (a == null ? Math.max(lo, b0 - (hi - lo) * 0.09) : bb == null ? Math.min(hi, a0 + (hi - lo) * 0.09) : (a0 + b0) / 2), hpx = Y(0) - Y(pdf(cx));
      const ty = hpx > 46 ? Y(pdf(cx) / 2) + 4 : Y(pdf(cx)) - 8;
      g += `<text class="big ${o.red ? 'red' : 'acc'}" x="${Math.min(Math.max(X(cx), l + 26), W - r - 26)}" y="${ty}" text-anchor="middle" style="paint-order:stroke;stroke:var(--bg);stroke-width:4px">${txt}</text>`;
    }
  });
  g += `<polyline class="s-fg" style="stroke-width:1.8" points="${xs.map((x, i) => `${X(x).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ')}"/>`;
  g += `<line class="s-fg" x1="${l}" y1="${Y(0)}" x2="${W - r}" y2="${Y(0)}"/>`;
  const xt = o.xt || (o.dist === 'normal' ? [-3, -2, -1, 0, 1, 2, 3].map(k => o.mu + k * o.sd) : o.dist === 't' ? [-4, -3, -2, -1, 0, 1, 2, 3, 4] : o.dist === 'exp' ? [0, 1, 2, 3, 4, 5].map(k => k * o.beta) : o.dist === 'unif' ? [0, 1, 2, 3, 4].map(k => o.a + k * (o.b - o.a) / 4) : ticks(0, Math.floor(hi), hi > 24 ? 10 : hi > 12 ? 4 : hi > 6 ? 2 : 1));
  for (const v of xt) if (v >= lo && v <= hi) {
    g += `<line class="s-fg" x1="${X(v)}" y1="${Y(0)}" x2="${X(v)}" y2="${Y(0) + 4}"/><text class="lbl" x="${X(v)}" y="${Y(0) + 16}" text-anchor="middle">${fmt(v)}</text>`;
    if (!std) g += `<text class="lbl" x="${X(v)}" y="${Y(0) + 32}" text-anchor="middle" style="fill:var(--accent)">${fmt(((v - o.mu) / o.sd).toFixed(2))}</text>`;
  }
  if (!std) g += `<text class="lbl" x="${l}" y="${Y(0) + 32}" style="fill:var(--accent)">z</text>`;
  if (o.xlab) g += `<text class="lbl" x="${W - r}" y="${Y(0) - 6}" text-anchor="end">${o.xlab}</text>`;
  for (const [v, s] of o.marks || []) {
    const xv = X(Math.min(Math.max(v, lo), hi)), out = v < lo || v > hi;
    g += `<line class="s-red dash" x1="${xv}" y1="${Y(0)}" x2="${xv}" y2="${t - 4}"/><text class="red big" x="${xv}" y="${t - 10}" text-anchor="${xv > W - 90 ? 'end' : xv < 90 ? 'start' : 'middle'}">${out ? (v < lo ? '← ' : '') + s + (v > hi ? ' →' : '') : s}</text>`;
  }
  const label = { normal: std ? 'standard normal curve' : `normal curve, mean ${o.mu}, s.d. ${o.sd}`, t: `t curve, ${o.df} d.f.`, exp: `exponential curve, mean ${o.beta}`, unif: `uniform density on [${o.a}, ${o.b}]`, chi2: `chi-square curve, ${o.df} d.f.`, F: `F curve, (${o.df}) d.f.` }[o.dist];
  const svg = `<svg class="curve" viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto;display:block;margin:.6em auto" role="img" aria-label="${label}">${g}</svg>`;
  if (sel) host(sel).innerHTML = svg;
  return svg;
}

const ROOT = new URL('..', document.currentScript.src).href;
document.addEventListener('DOMContentLoaded', () => { tex(); paintToc(); });
