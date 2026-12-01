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
    const R = 22, GY = 106, X0 = 74, Y0 = 76, hl = o.hl || [];
    const n = m.states.length, cols = n <= 5 ? n : Math.ceil(n / 2), P = {}, G = {};
    m.states.forEach((s, i) => { G[s] = m.pos[s] || [i % cols, Math.floor(i / cols)]; });
    const GX = o.gx || (Math.max(...Object.values(G).map(p => p[0])) > 6 ? 76 : 118); // wide machines get tighter columns
    m.states.forEach(s => { P[s] = { x: X0 + G[s][0] * GX, y: Y0 + G[s][1] * GY }; });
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

  // ---------- regular expressions: parse, Thompson construction, GNFA state ripping ----------
  // regex syntax: ∪ or + or | = union, juxtaposition = concatenation, * = star, ε, ∅, anything else = a symbol
  function parseRx(src) {
    const s = [...String(src)].filter(c => !/\s/.test(c));
    let i = 0;
    const alt = () => { let a = cat(); while (s[i] === '∪' || s[i] === '+' || s[i] === '|') { i++; a = { t: 'alt', a, b: cat() }; } return a; };
    const cat = () => {
      let a = null;
      while (i < s.length && !'∪+|)'.includes(s[i])) { const b = star(); a = a ? { t: 'cat', a, b } : b; }
      return a || { t: 'eps' };
    };
    const star = () => { let a = atom(); while (s[i] === '*') { i++; a = { t: 'star', a }; } return a; };
    const atom = () => {
      const c = s[i++];
      if (c === '(') { const a = alt(); if (s[i++] !== ')') throw new Error('missing )'); return a; }
      if (c === 'ε') return { t: 'eps' };
      if (c === '∅') return { t: 'emp' };
      if (c === '*' || c === undefined) throw new Error('bad regex');
      return { t: 'sym', c };
    };
    const r = alt();
    if (i < s.length) throw new Error('unexpected ' + s[i]);
    return r;
  }
  const showRx = (a, p = 0) => {
    const w = (q, t) => q < p ? '(' + t + ')' : t;
    switch (a.t) {
      case 'sym': return a.c; case 'eps': return 'ε'; case 'emp': return '∅';
      case 'alt': return w(0, showRx(a.a, 0) + '∪' + showRx(a.b, 0));
      case 'cat': return w(1, showRx(a.a, 1) + showRx(a.b, 1));
      case 'star': return showRx(a.a, 2) + '*';
    }
  };
  const rxToJS = a => {
    switch (a.t) {
      case 'sym': return a.c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); case 'eps': return '(?:)'; case 'emp': return '(?!)';
      case 'alt': return '(?:' + rxToJS(a.a) + '|' + rxToJS(a.b) + ')';
      case 'cat': return rxToJS(a.a) + rxToJS(a.b);
      case 'star': return '(?:' + rxToJS(a.a) + ')*';
    }
  };

  // Thompson construction (the lecture's version: ε-glue for concatenation, new start for union and star).
  // Returns {spec, steps:[{label, kind, spec, hl}]}; every step is the machine for one sub-expression, laid out left to right.
  function thompson(src) {
    const ast = typeof src === 'string' ? parseRx(src) : src;
    let n = 0; const nm = () => 'q' + n++, steps = [];
    const shift = (f, dc, dr) => { const pos = {}; for (const k in f.pos) pos[k] = [f.pos[k][0] + dc, f.pos[k][1] + dr]; return { ...f, pos, ry: f.ry + dr, rmin: f.rmin + dr, rmax: f.rmax + dr, cmax: f.cmax + dc }; };
    const spec = (f, hl) => {
      const m = Math.min(...Object.values(f.pos).map(p => p[1])), pos = {};
      for (const k in f.pos) pos[k] = [f.pos[k][0], f.pos[k][1] - m];
      return { states: Object.keys(f.pos).join(','), start: f.start, accept: f.acc.join(','), t: f.edges.map(e => `${e[0]} -${e[1]}-> ${e[2]}`).join('; '), pos };
    };
    const go = a => {
      let f;
      if (a.t === 'sym') { const s = nm(), q = nm(); f = { start: s, acc: [q], edges: [[s, a.c, q]], pos: { [s]: [0, 0], [q]: [1, 0] }, ry: 0, rmin: 0, rmax: 0, cmax: 1, fresh: [s, q] }; }
      else if (a.t === 'eps' || a.t === 'emp') { const s = nm(); f = { start: s, acc: a.t === 'eps' ? [s] : [], edges: [], pos: { [s]: [0, 0] }, ry: 0, rmin: 0, rmax: 0, cmax: 0, fresh: [s] }; }
      else if (a.t === 'cat') {
        const A = go(a.a), B0 = go(a.b), B = shift(B0, A.cmax + 1, A.ry - B0.ry);
        f = { start: A.start, acc: B.acc, edges: [...A.edges, ...B.edges, ...A.acc.map(x => [x, 'ε', B.start])], pos: { ...A.pos, ...B.pos }, ry: A.ry, rmin: Math.min(A.rmin, B.rmin), rmax: Math.max(A.rmax, B.rmax), cmax: B.cmax, fresh: [] };
      } else if (a.t === 'alt') {
        const A0 = go(a.a), B0 = go(a.b), A = shift(A0, 1, 0), B = shift(B0, 1, A.rmax + 1 - B0.rmin), s = nm();
        f = { start: s, acc: [...A.acc, ...B.acc], edges: [...A.edges, ...B.edges, [s, 'ε', A.start], [s, 'ε', B.start]], pos: { ...A.pos, ...B.pos, [s]: [0, (A.ry + B.ry) / 2] }, ry: (A.ry + B.ry) / 2, rmin: A.rmin, rmax: B.rmax, cmax: Math.max(A.cmax, B.cmax), fresh: [s] };
      } else {
        const A0 = go(a.a), A = shift(A0, 1, 0), s = nm();
        f = { start: s, acc: [s, ...A.acc], edges: [...A.edges, [s, 'ε', A.start], ...A.acc.map(x => [x, 'ε', A.start])], pos: { ...A.pos, [s]: [0, A.ry] }, ry: A.ry, rmin: A.rmin, rmax: A.rmax, cmax: A.cmax, fresh: [s] };
      }
      steps.push({ label: showRx(a), kind: a.t, spec: spec(f), hl: f.fresh });
      return f;
    };
    go(ast);
    return { ast, steps, spec: steps[steps.length - 1].spec };
  }

  // GNFA state ripping. Labels are regexes {s, p} (p = precedence: 0 union, 1 concat, 2 atom/star); null = ∅.
  const R = {
    par: (x, p) => x.p < p ? '(' + x.s + ')' : x.s,
    atom: s => ({ s, p: 2 }),
    U: (a, b) => !a ? b : !b ? a : a.s === b.s ? a : { s: a.s + '∪' + b.s, p: 0 },
    C: (a, b) => !a || !b ? null : a.s === 'ε' ? b : b.s === 'ε' ? a : { s: R.par(a, 1) + R.par(b, 1), p: 1 },
    S: a => !a || a.s === 'ε' ? R.atom('ε') : a.star ? a : { s: R.par(a, 2) + '*', p: 2, star: true },
  };
  function rip(m, order) {
    let names = ['S', ...m.states, 'T'];
    const E = new Map(), put = (i, j, r) => E.set(i + '|' + j, R.U(E.get(i + '|' + j) || null, r));
    put('S', m.start, R.atom('ε'));
    m.accept.forEach(a => put(a, 'T', R.atom('ε')));
    m.edges.forEach(e => e.syms.forEach(s => put(e.from, e.to, R.atom(s))));
    const frames = [{ names: names.slice(), E: new Map(E) }];
    for (const q of order) {
      const rest = names.filter(x => x !== q), changes = [], loop = E.get(q + '|' + q) || null;
      for (const i of rest) for (const j of rest) {
        if (i === 'T' || j === 'S') continue;
        const a = E.get(i + '|' + q), b = E.get(q + '|' + j);
        if (!a || !b) continue;
        const old = E.get(i + '|' + j) || null, nw = R.U(old, R.C(R.C(a, R.S(loop)), b));
        E.set(i + '|' + j, nw); changes.push({ i, j, a, loop, b, old, nw });
      }
      for (const k of [...E.keys()]) if (k.split('|').includes(q)) E.delete(k);
      names = rest;
      frames.push({ names: names.slice(), E: new Map(E), ripped: q, changes });
    }
    const r = E.get('S|T') || null;
    return { frames, regex: r ? r.s : '∅' };
  }
  const gnfaModel = (fr, o = {}) => mk({
    states: fr.names, start: 'S', accept: ['T'], pos: o.pos, down: o.down,
    edges: [...fr.E].map(([k, r]) => { const [from, to] = k.split('|'); return { from, to, syms: [r.s] }; }),
  });

  // ---------- closure constructions (each returns a new model) ----------
  const build = (states, start, accept, t, extra = {}) => mk({ states, start, accept, t, ...extra });
  const rn = (m, p) => ({ ...m, states: m.states.map(s => p + s), start: p + m.start, accept: m.accept.map(s => p + s), edges: m.edges.map(e => ({ ...e, from: p + e.from, to: p + e.to })) });
  const tstr = es => es.map(e => `${e.from} -${e.syms.join(',')}-> ${e.to}`).join('; ');
  const union = (a, b) => { const x = rn(a, '1'), y = rn(b, '2'); return build([ 'n', ...x.states, ...y.states ], 'n', [...x.accept, ...y.accept], tstr([...x.edges, ...y.edges]) + '; n -ε-> ' + x.start + '; n -ε-> ' + y.start); };
  const concat = (a, b) => { const x = rn(a, '1'), y = rn(b, '2'); return build([...x.states, ...y.states], x.start, y.accept, tstr([...x.edges, ...y.edges]) + x.accept.map(f => `; ${f} -ε-> ${y.start}`).join('')); };
  const star = a => { const x = rn(a, '1'); return build(['n', ...x.states], 'n', ['n', ...x.accept], tstr(x.edges) + '; n -ε-> ' + x.start + x.accept.map(f => `; ${f} -ε-> ${x.start}`).join('')); };
  const reverse = a => build(['n', ...a.states], 'n', [a.start], a.edges.map(e => `${e.to} -${e.syms.join(',')}-> ${e.from}`).join('; ') + a.accept.map(f => `; n -ε-> ${f}`).join(''));
  const isDFA = m => !m.isNFA && m.states.every(q => alphabet(m).every(a => m.edges.some(e => e.from === q && e.syms.includes(a))));
  const complement = m => ({ ...m, accept: m.states.filter(q => !m.accept.includes(q)) });
  // product of two complete DFAs; mode 'or' | 'and' | 'diff'. States sit on a grid (column = first machine, row = second).
  function product(a, b, mode) {
    const al = [...new Set([...alphabet(a), ...alphabet(b)])].sort(), nm = (p, q) => p.length === 1 && q.length === 1 ? p + q : p + '·' + q;
    const next = (m, q, c) => m.edges.find(e => e.from === q && e.syms.includes(c)).to;
    const st = [], t = [], pos = {}, down = [], acc = [];
    a.states.forEach((p, i) => b.states.forEach((q, j) => {
      const k = nm(p, q); st.push(k); pos[k] = [i + j * .5, j * 1.1]; if (j) down.push(k);
      for (const c of al) t.push(`${k} -${c}-> ${nm(next(a, p, c), next(b, q, c))}`);
      const x = a.accept.includes(p), y = b.accept.includes(q);
      if (mode === 'or' ? x || y : mode === 'and' ? x && y : x && !y) acc.push(k);
    }));
    return mk({ states: st, start: nm(a.start, b.start), accept: acc, t: t.join('; '), pos, down });
  }
  return { EPS, mk, alphabet, closure, move, raw, run, isAcc, fmt, subset, toDFA, svg, parseRx, showRx, rxToJS, thompson, rip, gnfaModel, union, concat, star, reverse, isDFA, complement, product };
})();

// Pumping-lemma game logic (pure). A split is (xl, yl): x = w[0..xl), y = next yl symbols, z = rest.
const PL = (() => {
  const cnt = (s, c) => [...s].filter(x => x === c).length, sq = n => Math.round(Math.sqrt(n)) ** 2 === n;
  const langs = {
    anbn: { name: 'aⁿbⁿ  (n ≥ 0)', wtxt: 'aᵖbᵖ', w: p => 'a'.repeat(p) + 'b'.repeat(p), inL: s => { const m = s.match(/^(a*)(b*)$/); return !!m && m[1].length === m[2].length; } },
    eq: { name: 'equal number of 0s and 1s', wtxt: '0ᵖ1ᵖ', w: p => '0'.repeat(p) + '1'.repeat(p), inL: s => cnt(s, '0') === cnt(s, '1') },
    pal: { name: 'binary palindromes', wtxt: '0ᵖ10ᵖ', w: p => '0'.repeat(p) + '1' + '0'.repeat(p), inL: s => s === [...s].reverse().join('') },
    ww: { name: 'ww  (w a binary string)', wtxt: '0ᵖ10ᵖ1', w: p => '0'.repeat(p) + '1' + '0'.repeat(p) + '1', inL: s => s.length % 2 === 0 && s.slice(0, s.length / 2) === s.slice(s.length / 2) },
    sq: { name: 'a^(n²)  (n ≥ 0)', wtxt: 'a^(p²)', w: p => 'a'.repeat(p * p), inL: s => /^a*$/.test(s) && sq(s.length) },
    even: { name: 'even number of a’s  (REGULAR!)', wtxt: 'a²ᵖ', regular: true, w: p => 'a'.repeat(2 * p), inL: s => /^a*$/.test(s) && s.length % 2 === 0 },
  };
  const legal = (w, p, xl, yl) => Number.isInteger(xl) && Number.isInteger(yl) && xl >= 0 && yl >= 1 && xl + yl <= p && xl + yl <= w.length;
  const parts = (w, xl, yl) => [w.slice(0, xl), w.slice(xl, xl + yl), w.slice(xl + yl)];
  const pump = (w, xl, yl, i) => { const [x, y, z] = parts(w, xl, yl); return x + y.repeat(i) + z; };
  const splits = (w, p) => { const out = []; for (let xl = 0; xl <= p; xl++) for (let yl = 1; xl + yl <= p && xl + yl <= w.length; yl++) out.push([xl, yl]); return out; };
  // smallest i in 0..4 that throws the pumped string out of L (or -1)
  const breaker = (L, w, xl, yl) => { for (let i = 0; i <= 4; i++) if (!L.inL(pump(w, xl, yl, i))) return i; return -1; };
  return { langs, legal, parts, pump, splits, breaker };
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


  // 6. thompson(sel, regex): build the NFA piece by piece, one sub-expression per step
  window.thompson = function thompson(sel, src, o = {}) {
    const T = FA.thompson(src), say = {
      sym: 'Base case: one arrow for the symbol.', eps: 'Base case: ε. One state that already accepts.', emp: 'Base case: ∅. One state, no arrows, nothing accepted.',
      alt: 'Union: a <b>new start state</b> with an ε-arrow into each machine. Accepting states are the accepting states of both.',
      cat: 'Concatenation: an ε-arrow from <b>every accepting state of the left machine</b> to the start of the right machine. The left machine’s states stop accepting.',
      star: 'Star: a <b>new start state that accepts</b> (so ε is in the language), an ε-arrow to the old start, and an ε-arrow from every old accepting state back to the old start.',
    };
    const steps = T.steps.map((s, k) => ({ html: FA.svg(FA.mk(s.spec), { hl: s.hl }), cap: `<b>Step ${k + 1}</b>: machine for <code>${s.label}</code>. ${say[s.kind]}` + (k === T.steps.length - 1 ? ' <b>This is the answer.</b>' : '') }));
    return stepper(sel, steps, { interval: o.interval || 2400 });
  };

  // 7. gnfa(sel, spec, order): DFA to regex by state ripping. spec.pos must place S and T too.
  window.gnfa = function gnfa(sel, spec, order, o = {}) {
    const m = norm(spec), r = FA.rip(m, order), drawOpts = { pos: spec.pos, down: spec.down || [] };
    const draw = (fr, hl) => FA.svg(FA.gnfaModel(fr, drawOpts), { hl: hl || [] });
    const steps = [
      { html: FA.svg(m), cap: 'The DFA we want to turn into a regular expression.' },
      { html: draw(r.frames[0]), cap: 'Step 1: add a <b>new start S</b> with an ε-arrow to the old start, and a <b>new accept T</b> with an ε-arrow from every old accepting state. Old accepting states stop accepting. Parallel arrows merge into one labelled <code>a∪b</code>.' },
    ];
    r.frames.slice(1).forEach((fr, k) => {
      const prev = r.frames[k], q = fr.ripped;
      steps.push({ html: draw(prev, [q]), cap: `Step ${2 * k + 2}: rip <b>${q}</b>. For every pair (i → j) that has a detour through ${q}: new label = <code>R(i,j) ∪ R(i,${q}) R(${q},${q})* R(${q},j)</code>.` });
      const lines = fr.changes.map(c => `<li><code>${c.i} → ${c.j}</code>: was <code>${c.old ? c.old.s : '∅'}</code>; detour <code>${c.a.s}${c.loop ? '(' + c.loop.s + ')*' : ''}${c.b.s}</code>; now <b><code>${c.nw.s}</code></b></li>`).join('');
      steps.push({ html: draw(fr), cap: `Step ${2 * k + 3}: ${q} is gone. ` + (lines ? 'Patched arrows:<ul>' + lines + '</ul>' : 'No detour went through it, so nothing to patch.') });
    });
    steps[steps.length - 1].cap += ` Only S and T are left, so the answer is the label on S → T: <b><code>${r.regex}</code></b>.`;
    return stepper(sel, steps, { interval: o.interval || 2600 });
  };

  // 8. pumpGame(sel, {lang}): you are the adversary: pick a legal split, watch it get pumped out of L
  window.pumpGame = function pumpGame(sel, o = {}) {
    const h = host(sel), keys = Object.keys(PL.langs);
    h.classList.add('game');
    h.innerHTML = `<div class="g-row"><label>Language <select>${keys.map(k => `<option value="${k}">${PL.langs[k].name}</option>`).join('')}</select></label></div>
      <div class="g-row"><b>1.</b> The adversary says the machine has <b>p</b> states: <input type="range" class="gp" min="2" max="7" value="4" aria-label="pumping length p"> p = <b class="pv">4</b></div>
      <div class="g-row"><b>2.</b> We pick <code class="wt"></code>:</div>
      <div class="g-str wv"></div>
      <div class="g-row"><b>3.</b> You (the adversary) split it <code>w = xyz</code>. Length of x: <input type="number" class="gx" min="0" value="0"> length of y: <input type="number" class="gy" min="1" value="1"> <button type="button" class="rand">Random legal split</button></div>
      <div class="g-str sv"></div>
      <div class="g-out" aria-live="polite"></div>
      <div class="g-row"><button type="button" class="all">Try every legal split</button></div>
      <div class="g-all" aria-live="polite"></div>`;
    const q = c => h.querySelector(c), sel1 = q('select'), gp = q('.gp'), gx = q('.gx'), gy = q('.gy');
    sel1.value = o.lang && PL.langs[o.lang] ? o.lang : keys[0];
    const cur = () => { const L = PL.langs[sel1.value], p = +gp.value; return { L, p, w: L.w(p) }; };
    const span = (t, c) => t ? `<span class="${c}">${t}</span>` : '';
    const redraw = () => {
      const { L, p, w } = cur(), xl = +gx.value, yl = +gy.value;
      q('.pv').textContent = p; q('.wt').textContent = L.wtxt + ' = ' + (w.length > 28 ? w.slice(0, 12) + '…' + w.slice(-8) : w) + '  (length ' + w.length + ')';
      q('.wv').innerHTML = [...w.length > 40 ? w.slice(0, 40) + '…' : w].map(c => `<i>${c}</i>`).join('');
      q('.all').closest('.g-row').nextElementSibling.innerHTML = '';
      const ok = PL.legal(w, p, xl, yl), out = q('.g-out');
      if (!ok) {
        q('.sv').innerHTML = '';
        out.innerHTML = `<span class="bad">Illegal split.</span> ${yl < 1 ? 'y must not be empty.' : xl < 0 ? 'x cannot be negative.' : `|xy| = ${xl + yl} but it must be at most p = ${p}` + (xl + yl > w.length ? ' (and w only has ' + w.length + ' symbols)' : '') + '.'}`;
        return;
      }
      const [x, y, z] = PL.parts(w, xl, yl), vis = t => t.length > 24 ? t.slice(0, 10) + '…' + t.slice(-8) : t;
      q('.sv').innerHTML = span(vis(x) || 'ε', 'sx') + span(vis(y), 'sy') + span(vis(z) || 'ε', 'sz') + ` <span class="muted">x · y · z</span>`;
      const rows = [0, 1, 2, 3].map(i => { const t = PL.pump(w, xl, yl, i), inl = PL.langs[sel1.value].inL(t); return `<tr><td>i = ${i}</td><td><code>${t.length > 34 ? t.slice(0, 14) + '…' + t.slice(-12) : t || 'ε'}</code> (length ${t.length})</td><td>${inl ? '<b class="good">in L</b>' : '<b class="bad">NOT in L</b>'}</td></tr>`; }).join('');
      const b = PL.breaker(L, w, xl, yl);
      out.innerHTML = `<div class="tbl"><table class="mat">${rows}</table></div>` + (b >= 0 ? `<b class="bad">We win.</b> Pumping with i = ${b} gives a string outside L. Your split fails, as every legal split will.` : `<b class="good">You survive this split</b>: every pumped string stays in L. For a regular language that is exactly what the lemma promises, so the game can never prove it non-regular.`);
    };
    const reset = () => { const { p } = cur(); gx.max = p; gy.max = p; gx.value = 0; gy.value = 1; redraw(); };
    q('.rand').addEventListener('click', () => { const { w, p } = cur(), a = PL.splits(w, p), s = a[Math.floor(Math.random() * a.length)]; gx.value = s[0]; gy.value = s[1]; redraw(); });
    q('.all').addEventListener('click', () => {
      const { L, w, p } = cur(), a = PL.splits(w, p), lost = a.filter(([xl, yl]) => PL.breaker(L, w, xl, yl) >= 0).length;
      q('.g-all').innerHTML = lost === a.length ? `<b class="bad">All ${a.length} legal splits lose.</b> No matter how the adversary splits, we have an i that leaves L. That is the contradiction: L is not regular.`
        : `<b class="good">${a.length - lost} of ${a.length} legal splits survive.</b> We cannot win this game, which is consistent with L being regular.`;
    });
    [gx, gy].forEach(e => e.addEventListener('input', redraw)); gp.addEventListener('input', reset); sel1.addEventListener('change', reset);
    reset();
    return h;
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
