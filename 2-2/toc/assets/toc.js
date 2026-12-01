// CSE 211 widgets: automaton drawing, string traces, "try it", subset construction, practice cards.
// FA is a pure object (no DOM) so tools/check.js can load it with node's vm.
//
// Spec format (compact):  { start:'q0', accept:'q2,q3', t:'q0 -a,b-> q1; q1 -ε-> q2', pos:{q0:[0,0]}, down:['q1'] }
//   t      edges "from -labels-> to" separated by ';'. labels are comma-separated one-char symbols, ε for epsilon.
//   states optional list (fixes the order); otherwise order of first appearance.
//   pos    optional grid positions [col,row] (fractions allowed); default is a row (two rows above 5 states).
//   down   states whose self-loop is drawn below instead of above.
const FA = (() => {
  const EPS = 'ε';
  const list = v => Array.isArray(v) ? v : String(v || '').split(',').map(s => s.trim()).filter(Boolean);

  function mk(o) {
    if (o.edges) return o;
    const seen = [], add = s => { if (!seen.includes(s)) seen.push(s); }, byKey = {}, edges = [];
    list(o.states).forEach(add);
    if (o.start) add(o.start);
    for (const part of String(o.t || '').split(';')) {
      if (!part.trim()) continue;
      const g = part.trim().match(/^(\S+)\s+-(.*?)->\s*(\S+)$/);
      if (!g) throw new Error('bad edge: ' + part);
      add(g[1]); add(g[3]);
      const k = g[1] + '\u0000' + g[3];
      let e = byKey[k];
      if (!e) { e = byKey[k] = { from: g[1], to: g[3], syms: [] }; edges.push(e); }
      for (const s of g[2].split(',').map(x => x.trim()).filter(Boolean)) if (!e.syms.includes(s)) e.syms.push(s);
    }
    list(o.accept).forEach(add);
    const m = { states: seen, start: o.start || seen[0], accept: list(o.accept), edges, pos: o.pos || {}, down: o.down || [] };
    const cnt = {};
    m.isNFA = edges.some(e => e.syms.some(s => s === EPS || (cnt[e.from + '|' + s] = (cnt[e.from + '|' + s] || 0) + 1) > 1));
    return m;
  }
  const alphabet = m => [...new Set(m.edges.flatMap(e => e.syms).filter(s => s !== EPS))].sort();
  const idx = (m, s) => m.states.indexOf(s);
  const sorted = (m, set) => [...set].sort((a, b) => idx(m, a) - idx(m, b));

  function closure(m, set) {
    const out = new Set(set), st = [...set];
    while (st.length) {
      const q = st.pop();
      for (const e of m.edges) if (e.from === q && e.syms.includes(EPS) && !out.has(e.to)) { out.add(e.to); st.push(e.to); }
    }
    return sorted(m, out);
  }
  const raw = (m, set, a) => sorted(m, new Set(m.edges.filter(e => set.includes(e.from) && e.syms.includes(a)).map(e => e.to)));
  const move = (m, set, a) => closure(m, raw(m, set, a));
  const isAcc = (m, set) => set.some(q => m.accept.includes(q));

  // run a string: steps[k] = set of live states after k symbols
  function run(m, w) {
    let cur = closure(m, [m.start]);
    const steps = [{ sym: null, set: cur }];
    for (const c of w) { cur = move(m, cur, c); steps.push({ sym: c, set: cur }); }
    return { steps, ok: isAcc(m, cur) };
  }

  const fmt = (set, m) => set.length === 0 ? '∅' : (m && m.isNFA) || set.length > 1 ? '{' + set.join(',') + '}' : set[0];

  // subset construction. rows in discovery order; log = one entry per (row, symbol) in processing order.
  function subset(m) {
    const alpha = alphabet(m), key = s => s.join(','), start = closure(m, [m.start]);
    const rows = [{ set: start, name: 'A', seenAt: -1 }], at = new Map([[key(start), 0]]), log = [];
    const nm = i => String.fromCharCode(65 + i);
    for (let i = 0; i < rows.length; i++) {
      for (const a of alpha) {
        const r = raw(m, rows[i].set, a), c = closure(m, r), k = key(c);
        let j = at.get(k), isNew = false;
        if (j === undefined) { j = rows.length; at.set(k, j); rows.push({ set: c, name: nm(j), seenAt: log.length }); isNew = true; }
        log.push({ from: i, a, raw: r, clo: c, to: j, isNew });
      }
    }
    rows.forEach(r => { r.acc = isAcc(m, r.set); if (!r.set.length) r.name = '∅'; });
    return { alpha, rows, log };
  }
  function toDFA(m) {
    const s = subset(m), name = i => s.rows[i].name;
    const t = s.log.map(l => `${name(l.from)} -${l.a}-> ${name(l.to)}`).join('; ');
    return mk({ states: s.rows.map(r => r.name), start: 'A', accept: s.rows.filter(r => r.acc).map(r => r.name), t });
  }

  // ---------- drawing (returns an SVG string) ----------
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  function svg(m, o = {}) {
    const R = 22, GX = 118, GY = 106, X0 = 74, Y0 = 76, hl = o.hl || [];
    const n = m.states.length, cols = n <= 5 ? n : Math.ceil(n / 2), P = {};
    m.states.forEach((s, i) => { const p = m.pos[s] || [i % cols, Math.floor(i / cols)]; P[s] = { x: X0 + p[0] * GX, y: Y0 + p[1] * GY }; });
    const W = Math.max(...Object.values(P).map(p => p.x)) + 58, H = Math.max(...Object.values(P).map(p => p.y)) + 72;
    const f = v => Math.round(v * 10) / 10;
    let edges = '', labels = '', nodes = '';
    for (const e of m.edges) {
      const lab = e.syms.join(',');
      if (e.from === e.to) {
        const { x, y } = P[e.from], sg = m.down.includes(e.from) ? 1 : -1;
        edges += `<path class="ed" marker-end="url(#m-fg)" d="M${x - 9},${f(y + sg * (R - 2))} C${x - 32},${y + sg * (R + 40)} ${x + 32},${y + sg * (R + 40)} ${x + 9},${f(y + sg * (R - 2))}"/>`;
        labels += `<text class="el" x="${x}" y="${y + sg * (R + 38)}">${lab}</text>`;
        continue;
      }
      const a = P[e.from], b = P[e.to], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = -uy, ny = ux;
      const rev = m.edges.some(g => g.from === e.to && g.to === e.from);
      const block = m.states.some(s => s !== e.from && s !== e.to && segDist(P[s], a, b) < R + 8);
      let c = rev ? (block ? 62 : 24) : block ? 54 : 0;
      if (!rev && block && ny > 0) c = -c; // lone detours go over the top
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, cx = mx + nx * 2 * c, cy = my + ny * 2 * c;
      const da = Math.hypot(cx - a.x, cy - a.y), db = Math.hypot(cx - b.x, cy - b.y);
      const sx = a.x + (cx - a.x) / da * R, sy = a.y + (cy - a.y) / da * R, ex = b.x + (cx - b.x) / db * (R + 1), ey = b.y + (cy - b.y) / db * (R + 1);
      edges += `<path class="ed" marker-end="url(#m-fg)" d="M${f(sx)},${f(sy)} Q${f(cx)},${f(cy)} ${f(ex)},${f(ey)}"/>`;
      const px = (sx + 2 * cx + ex) / 4, py = (sy + 2 * cy + ey) / 4;
      const s = c !== 0 ? Math.sign(c) : (Math.abs(ny) > .3 ? (ny > 0 ? -1 : 1) : (nx > 0 ? 1 : -1));
      labels += `<text class="el" x="${f(px + nx * s * 12)}" y="${f(py + ny * s * 12)}">${lab}</text>`;
    }
    for (const s of m.states) {
      const { x, y } = P[s], on = hl.includes(s) ? ' on' : '', fs = s.length > 3 ? ' style="font-size:' + (s.length > 5 ? 9 : 11) + 'px"' : '';
      nodes += `<circle class="nd${on}" cx="${x}" cy="${y}" r="${R}"/>` +
        (m.accept.includes(s) ? `<circle class="nd2${on}" cx="${x}" cy="${y}" r="${R - 5}"/>` : '') +
        `<text class="nl" x="${x}" y="${y}"${fs}>${s}</text>`;
    }
    const st = P[m.start], start = `<path class="ed" marker-end="url(#m-fg)" d="M${st.x - R - 40},${st.y} L${st.x - R - 1},${st.y}"/>`;
    return `<svg class="fa" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Automaton with states ${m.states.join(', ')}; start ${m.start}; accepting ${m.accept.join(', ') || 'none'}">${start}${edges}${nodes}${labels}</svg>`;
  }
  return { EPS, mk, alphabet, closure, move, raw, run, isAcc, fmt, subset, toDFA, svg };
})();

// ---------- widgets (browser only) ----------
if (typeof document !== 'undefined') {
  const host = sel => typeof sel === 'string' ? document.querySelector(sel) : sel;
  const norm = spec => FA.mk(spec);

  // 1. automaton(sel, spec, {hl}): draw a machine
  window.automaton = function automaton(sel, spec, o = {}) {
    const h = host(sel); h.innerHTML = FA.svg(norm(spec), o); return h;
  };

  // 2. trace(sel, spec, input): step through a run
  window.trace = function trace(sel, spec, input, o = {}) {
    const m = norm(spec), r = FA.run(m, input), n = [...input].length;
    const strip = k => `<div class="strip">${n ? [...input].map((c, i) => `<span class="c${i < k ? ' done' : ''}${i === k - 1 ? ' cur' : ''}">${c}</span>`).join('') : '<span class="c">ε (empty input)</span>'}</div>`;
    const F = s => FA.fmt(s, m);
    const steps = r.steps.map((s, k) => {
      let cap;
      if (k === 0) {
        const cl = FA.closure(m, [m.start]);
        cap = `Start in <b>${F(cl)}</b>.` + (cl.length > 1 ? ' That is the start state plus every state reachable by ε-arrows without reading anything.' : '');
      } else {
        const prev = r.steps[k - 1].set;
        cap = `Read <code>${s.sym}</code>: ${F(prev)} → <b>${F(s.set)}</b>.` + (s.set.length ? '' : ' No arrow to follow: every copy dies.');
      }
      if (k === n) cap += r.ok ? ' <b class="good">ACCEPT</b>: the input is used up and we are in an accepting state.'
        : s.set.length ? ' <b class="bad">REJECT</b>: the input is used up but we are not in an accepting state.' : ' <b class="bad">REJECT</b>.';
      return { html: strip(k) + FA.svg(m, { hl: s.set }), cap };
    });
    return stepper(sel, steps, { interval: o.interval || 1500 });
  };

  // 3. tryMachine(sel, spec, {examples}): type any string
  window.tryMachine = function tryMachine(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), alpha = FA.alphabet(m);
    h.classList.add('try');
    h.innerHTML = `<div class="try-in"><label>Type a string over {${alpha.join(', ')}}<br><input type="text" autocomplete="off" spellcheck="false"></label> <button type="button" class="go">Test</button>` +
      (o.examples || []).map(s => `<button type="button" class="chip" data-s="${s}">${s || 'ε'}</button>`).join('') +
      `</div><div class="try-fig">${FA.svg(m)}</div><div class="try-out" aria-live="polite">Type a string and press Test. Leave the box empty to test the empty string.</div>`;
    const inp = h.querySelector('input'), out = h.querySelector('.try-out'), fig = h.querySelector('.try-fig');
    const go = () => {
      const w = inp.value.replace(/\s+/g, ''), bad = [...w].filter(c => !alpha.includes(c));
      if (bad.length) { out.innerHTML = `<span class="bad">Not allowed:</span> <code>${[...new Set(bad)].join(' ')}</code>. This machine reads only ${alpha.join(', ')}.`; return; }
      const r = FA.run(m, w), last = r.steps[r.steps.length - 1].set;
      fig.innerHTML = FA.svg(m, { hl: last });
      const path = r.steps.map((s, i) => (i ? ` –${s.sym}→ ` : '') + FA.fmt(s.set, m)).join('');
      out.innerHTML = `<div class="path"><code>${path}</code></div>` + (r.ok ? '<b class="good">ACCEPT</b>' : '<b class="bad">REJECT</b>') +
        ` <span class="muted">${w ? '“' + w + '”' : 'the empty string'} ${r.ok ? 'ends in an accepting state' : last.length ? 'ends in a non-accepting state' : 'died on the way'}.</span>`;
    };
    h.querySelector('.go').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    h.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.s; go(); }));
    return h;
  };

  // 4. subset(sel, nfa): NFA to DFA, one table cell per step, then the DFA
  window.subset = function subset(sel, spec, o = {}) {
    const m = norm(spec), s = FA.subset(m), F = x => FA.fmt(x, { isNFA: true });
    const nm = i => s.rows[i].name + (s.rows[i].set.length ? '' : '');
    const table = k => {
      const rows = s.rows.filter(r => r.seenAt <= k);
      return `<div class="tbl"><table class="mat sub"><tr><th>DFA state</th><th>= NFA set</th>${s.alpha.map(a => `<th>${a}</th>`).join('')}<th>accept?</th></tr>` +
        rows.map(r => {
          const i = s.rows.indexOf(r);
          return `<tr><td><b>${i === 0 ? '→ ' : ''}${r.name}</b></td><td>${F(r.set)}</td>` + s.alpha.map(a => {
            const li = s.log.findIndex(l => l.from === i && l.a === a);
            return li >= 0 && li <= k ? `<td class="${li === k ? 'cur' : ''}">${nm(s.log[li].to)}</td>` : '<td></td>';
          }).join('') + `<td>${r.acc ? '<b class="good">yes</b>' : 'no'}</td></tr>`;
        }).join('') + '</table></div>';
    };
    const steps = [{ html: table(-1), cap: `Start state of the DFA = ε-closure of <b>${m.start}</b> = <b>${F(s.rows[0].set)}</b>. Call it <b>A</b>. Now fill its row, one symbol at a time.` }];
    s.log.forEach((l, k) => steps.push({
      html: table(k),
      cap: `From <b>${s.rows[l.from].name}</b> = ${F(s.rows[l.from].set)} on <code>${l.a}</code>: move → ${F(l.raw)}` +
        (m.edges.some(e => e.syms.includes(FA.EPS)) ? `, then ε-closure → <b>${F(l.clo)}</b>` : '') +
        `. ${l.isNew ? `A new set, so a new DFA state <b>${s.rows[l.to].name}</b>.` : `Already seen: <b>${s.rows[l.to].name}</b>.`}`
    }));
    const dfa = FA.toDFA(m);
    steps.push({
      html: table(s.log.length) + FA.svg(dfa),
      cap: `Nothing new is left, so we stop. A DFA state accepts when its set contains an accepting NFA state (${m.accept.join(', ')}). ${s.rows.length} DFA state${s.rows.length > 1 ? 's' : ''} (the most it could have is 2<sup>${m.states.length}</sup> = ${2 ** m.states.length}).`
    });
    return stepper(sel, steps, { interval: o.interval || 2200 });
  };

  // 5. practice(sel, {id, q, src, steps, answer, figs}): mandatory practice card with self-grade
  const KEY = 'cse211-practice';
  let mem = {};
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return mem; } };
  const save = s => { mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  const chap = id => (String(id).match(/^c(\d+)/) || [])[1];
  function refreshFin() {
    const s = load(), ids = s._ids || {};
    document.querySelectorAll('nav.toc a').forEach(a => {
      const c = (a.getAttribute('href') || '').match(/ch\/(\d+)-/);
      const l = c ? ids[c[1]] || [] : [];
      a.classList.toggle('fin', l.length > 0 && l.every(i => s[i] === '✓' || s[i] === '~'));
    });
  }
  window.practice = function practice(sel, c) {
    const h = host(sel), st = load(), ch = chap(c.id);
    if (ch) { st._ids = st._ids || {}; const l = st._ids[ch] = st._ids[ch] || []; if (!l.includes(c.id)) { l.push(c.id); save(st); } }
    const steps = c.steps || [];
    h.classList.add('practice');
    h.innerHTML = `<div class="pr-h"><span>Practice</span><span class="pr-src">${c.src || ''}</span><span class="pr-g"></span></div>
      <div class="pr-q">${c.q}</div>
      <ol class="pr-steps"></ol>
      <div class="pr-ans" hidden>${c.answer}${(c.figs || []).map((_, i) => `<div class="pr-fig" data-i="${i}"></div>`).join('')}</div>
      <div class="pr-ctl"><button type="button" class="more">${steps.length ? 'Show step 1 of ' + steps.length : 'Show the full answer'}</button>${steps.length ? '<button type="button" class="skip">Skip to the answer</button>' : ''}</div>
      <div class="pr-grade" hidden>How did it go? <button type="button" data-g="✓">✓ got it</button><button type="button" data-g="~">~ partly</button><button type="button" data-g="✗">✗ missed it</button></div>`;
    (c.figs || []).forEach((f, i) => window.automaton(h.querySelector(`.pr-fig[data-i="${i}"]`), f));
    const ol = h.querySelector('.pr-steps'), more = h.querySelector('.more'), ans = h.querySelector('.pr-ans'), gr = h.querySelector('.pr-grade'), tag = h.querySelector('.pr-g');
    let k = 0;
    const paintGrade = () => {
      const g = load()[c.id];
      tag.textContent = g || '';
      tag.className = 'pr-g' + (g === '✓' ? ' good' : g === '~' ? ' mid' : g === '✗' ? ' bad' : '');
      gr.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === g));
    };
    const reveal = () => { ans.hidden = false; gr.hidden = false; h.querySelector('.pr-ctl').hidden = true; };
    more.addEventListener('click', () => {
      if (k < steps.length) {
        ol.insertAdjacentHTML('beforeend', `<li>${steps[k]}</li>`); k++;
        more.textContent = k < steps.length ? `Show step ${k + 1} of ${steps.length}` : 'Show the full answer';
      } else reveal();
    });
    h.querySelector('.skip')?.addEventListener('click', reveal);
    gr.addEventListener('click', e => {
      const g = e.target.closest('button')?.dataset.g; if (!g) return;
      const s = load(); s[c.id] = g; save(s); paintGrade(); refreshFin();
    });
    if (load()[c.id]) reveal();
    paintGrade(); refreshFin();
    return h;
  };
  window.addEventListener('load', refreshFin);
}
