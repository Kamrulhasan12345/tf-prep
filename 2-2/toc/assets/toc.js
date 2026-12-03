// CSE 211 widgets: automaton drawing, string traces, "try it", subset construction, pumping games, CFG and PDA tools, Turing machines (tape trace, table, binary code), diagonal table, practice cards.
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
    const R = 22, GY = 106, X0 = 74, hl = o.hl || [];
    // PDA edges carry several lines ("a,X→Y"); leave room above and below for stacked loop labels
    const lines = es => Math.max(0, ...es.map(e => e.syms.length - 1)), Y0 = 76 + (m.pda ? 15 * lines(m.edges.filter(e => e.from === e.to && !m.down.includes(e.from))) : 0);
    const lab = (x, y, e, sg, off) => {
      if (!m.pda || e.syms.length < 2) return `<text class="el" x="${x}" y="${y}">${e.syms.join(',')}</text>`;
      const n = e.syms.length, y0 = sg < 0 ? y - (n - 1) * 15 : sg > 0 ? y : y - (n - 1) * 7.5;
      return `<text class="el" x="${x}" y="${f(y0)}">` + e.syms.map((t, i) => `<tspan x="${x}" dy="${i ? 15 : 0}">${t}</tspan>`).join('') + '</text>';
    };
    const n = m.states.length, cols = n <= 5 ? n : Math.ceil(n / 2), P = {}, G = {};
    m.states.forEach((s, i) => { G[s] = m.pos[s] || [i % cols, Math.floor(i / cols)]; });
    const GX = o.gx || (Math.max(...Object.values(G).map(p => p[0])) > 6 ? 76 : 118); // wide machines get tighter columns
    m.states.forEach(s => { P[s] = { x: X0 + G[s][0] * GX, y: Y0 + G[s][1] * GY }; });
    const W = Math.max(...Object.values(P).map(p => p.x)) + 58, H = Math.max(...Object.values(P).map(p => p.y)) + 72 + (m.pda ? 15 * lines(m.edges.filter(e => e.from === e.to && m.down.includes(e.from))) : 0);
    const f = v => Math.round(v * 10) / 10;
    let edges = '', labels = '', nodes = '';
    for (const e of m.edges) {
      if (e.from === e.to) {
        const { x, y } = P[e.from], sg = m.down.includes(e.from) ? 1 : -1;
        edges += `<path class="ed" marker-end="url(#m-fg)" d="M${x - 9},${f(y + sg * (R - 2))} C${x - 32},${y + sg * (R + 40)} ${x + 32},${y + sg * (R + 40)} ${x + 9},${f(y + sg * (R - 2))}"/>`;
        labels += lab(x, y + sg * (R + 38), e, sg);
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
      const lt = (m.lt || {})[e.from + '>' + e.to] ?? .5, px = (1 - lt) * (1 - lt) * sx + 2 * lt * (1 - lt) * cx + lt * lt * ex, py = (1 - lt) * (1 - lt) * sy + 2 * lt * (1 - lt) * cy + lt * lt * ey; // lt: where along the arrow the label sits (default the middle)
      const s = c !== 0 ? Math.sign(c) : (Math.abs(ny) > .3 ? (ny > 0 ? -1 : 1) : (nx > 0 ? 1 : -1));
      const d = m.pda ? 12 + (e.syms.length - 1) * 8 : 12;
      labels += lab(f(px + nx * s * d), f(py + ny * s * d), e, 0);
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

// ---------- context-free grammars (pure): parse, derivations + parse trees, CNF conversion, CYK, tree counting ----------
// Grammar text: "S -> aSb | ε; A -> a". Variables start with a capital. A body without spaces is read one symbol per character;
// a body with spaces is split on spaces (so multi-character names work: "E -> E + T | T", "S0 -> S").
const CF = (() => {
  const isVar = t => /^[A-Z]/.test(t);
  const toks = s => { s = s.trim(); return s === '' || s === 'ε' ? [] : /\s/.test(s) ? s.split(/\s+/) : [...s]; };
  const mkg = (rules, start) => {
    const vars = [], add = v => { if (!vars.includes(v)) vars.push(v); };
    add(start || rules[0][0]); rules.forEach(r => add(r[0])); rules.forEach(r => r[1].forEach(x => isVar(x) && add(x)));
    return { start: start || rules[0][0], rules, vars, terms: [...new Set(rules.flatMap(r => r[1]).filter(x => !isVar(x)))] };
  };
  function parse(src) {
    if (typeof src !== 'string') return src;
    const rules = [];
    for (const line of src.split(/[;\n]/)) {
      if (!line.trim()) continue;
      const m = line.match(/^\s*(\S+?)\s*(?:->|→)(.*)$/);
      if (!m) throw new Error('bad rule: ' + line);
      for (const alt of m[2].split('|')) rules.push([m[1], toks(alt)]);
    }
    return mkg(rules);
  }
  const body = b => b.length === 0 ? 'ε' : b.every(x => x.length === 1) ? b.join('') : b.join(' ');
  const show = g => g.vars.filter(v => g.rules.some(r => r[0] === v)).map(v => v + ' → ' + g.rules.filter(r => r[0] === v).map(r => body(r[1])).join(' | '));
  const key = r => r[0] + '>' + r[1].join('\u0001');
  const uniq = rs => { const s = new Set(); return rs.filter(r => !s.has(key(r)) && s.add(key(r))); };
  const unit = b => b.length === 1 && isVar(b[0]);

  // ----- simplification steps -----
  const nullable = g => { const n = new Set(); let ch = true; while (ch) { ch = false; for (const [a, b] of g.rules) if (!n.has(a) && b.every(x => n.has(x))) { n.add(a); ch = true; } } return n; };
  function elimEps(g) {
    const N = nullable(g), out = [];
    for (const [a, b] of g.rules) {
      if (!b.length) continue;
      let vs = [[]];
      for (const x of b) vs = vs.flatMap(v => N.has(x) ? [[...v, x], v] : [[...v, x]]);
      for (const v of vs) if (v.length && !(v.length === 1 && v[0] === a)) out.push([a, v]);
    }
    if (N.has(g.start)) out.push([g.start, []]);
    return { g: mkg(uniq(out), g.start), N };
  }
  function elimUnit(g) {
    const out = [];
    for (const A of g.vars) {
      const s = new Set([A]); let ch = true;
      while (ch) { ch = false; for (const [x, b] of g.rules) if (s.has(x) && unit(b) && !s.has(b[0])) { s.add(b[0]); ch = true; } }
      for (const B of s) for (const [x, b] of g.rules) if (x === B && !unit(b)) out.push([A, b]);
    }
    return mkg(uniq(out), g.start);
  }
  function elimUseless(g) {
    const gen = new Set(); let ch = true;
    while (ch) { ch = false; for (const [a, b] of g.rules) if (!gen.has(a) && b.every(x => !isVar(x) || gen.has(x))) { gen.add(a); ch = true; } }
    let rs = g.rules.filter(([a, b]) => gen.has(a) && b.every(x => !isVar(x) || gen.has(x)));
    const reach = new Set([g.start]); ch = true;
    while (ch) { ch = false; for (const [a, b] of rs) if (reach.has(a)) for (const x of b) if (isVar(x) && !reach.has(x)) { reach.add(x); ch = true; } }
    return { g: mkg(rs.filter(([a]) => reach.has(a)), g.start), dropped: g.vars.filter(v => !(gen.has(v) && reach.has(v))) };
  }
  const POOL = 'ZYXWVUTRQPONMLKJIHGFEDCBA'.split('');
  const freshFor = used => () => { const v = POOL.find(x => !used.has(x)) || 'V' + used.size; used.add(v); return v; };
  function terminals(g) {
    const used = new Set(g.vars), fresh = freshFor(used), tv = {}, made = [];
    for (const v of g.vars) { // reuse a variable whose only rule is X -> t
      const rs = g.rules.filter(r => r[0] === v);
      if (v !== g.start && rs.length === 1 && rs[0][1].length === 1 && !isVar(rs[0][1][0]) && !(rs[0][1][0] in tv)) tv[rs[0][1][0]] = v;
    }
    const out = g.rules.map(([a, b]) => b.length < 2 ? [a, b] : [a, b.map(x => {
      if (isVar(x)) return x;
      if (!(x in tv)) { tv[x] = fresh(); made.push([tv[x], [x]]); }
      return tv[x];
    })]);
    return { g: mkg([...out, ...made], g.start), made };
  }
  function longBodies(g) {
    const used = new Set(g.vars), fresh = freshFor(used), memo = new Map(), made = [];
    const pairs = seq => { // seq of >= 2 variables -> a single variable (or the pair itself)
      if (seq.length === 2) return seq;
      const k = seq.slice(1).join('\u0001');
      if (!memo.has(k)) { const v = fresh(); memo.set(k, v); made.push([v, pairs(seq.slice(1))]); }
      return [seq[0], memo.get(k)];
    };
    const out = g.rules.map(([a, b]) => b.length > 2 ? [a, pairs(b)] : [a, b]);
    return { g: mkg([...out, ...made], g.start), made };
  }
  // the textbook order: new start, ε-rules, unit rules, useless symbols, terminals in long bodies, long bodies.
  function cnf(g0) {
    g0 = parse(g0);
    const steps = [{ id: 'orig', g: g0, note: 'The grammar we start with.' }];
    let S0 = g0.start + '0'; while (g0.vars.includes(S0)) S0 += '0';
    let g = mkg([[S0, [g0.start]], ...g0.rules], S0);
    steps.push({ id: 'start', g, note: `New start variable <b>${S0}</b> with <code>${S0} → ${g0.start}</code>, so the start variable never appears on a right-hand side.` });
    const e = elimEps(g); g = e.g;
    steps.push({ id: 'eps', g, N: [...e.N], note: e.N.size ? `Nullable variables (can derive ε): <b>${[...e.N].join(', ')}</b>. For every rule, add a copy with each nullable symbol left out, then delete the ε-rules` + (e.N.has(S0) ? ` (the start variable may keep <code>${S0} → ε</code>).` : '.') : 'Nothing derives ε, so there are no ε-rules to remove.' });
    g = elimUnit(g);
    steps.push({ id: 'unit', g, note: 'Replace every unit rule <code>A → B</code> by copies of B’s non-unit rules, for A and everything reachable from A through unit rules.' });
    const u = elimUseless(g); g = u.g;
    steps.push({ id: 'useless', g, dropped: u.dropped, note: u.dropped.length ? `Remove useless variables: <b>${u.dropped.join(', ')}</b> (they derive no terminal string, or cannot be reached from the start).` : 'Every variable is generating and reachable, so nothing to remove.' });
    const t = terminals(g); g = t.g;
    steps.push({ id: 'term', g, made: t.made, note: t.made.length ? `In bodies of length 2 or more, replace each terminal by a variable: ${t.made.map(r => `<code>${r[0]} → ${r[1][0]}</code>`).join(', ')}.` : 'No terminal sits in a long body.' });
    const l = longBodies(g); g = l.g;
    steps.push({ id: 'long', g, made: l.made, note: l.made.length ? `Break bodies longer than 2: ${l.made.map(r => `<code>${r[0]} → ${body(r[1])}</code>`).join(', ')}.` : 'No body is longer than 2.' });
    return { steps, g };
  }
  const isCNF = g => g.rules.every(([a, b]) => (b.length === 2 && b.every(x => isVar(x) && x !== g.start)) || (b.length === 1 && !isVar(b[0])) || (a === g.start && b.length === 0));

  // ----- CYK: T[len][i] = variables deriving w[i .. i+len); via = which rule/split put each variable there -----
  function cyk(g, w) {
    const s = [...w], n = s.length, T = [], via = [];
    for (let l = 0; l <= n; l++) { T.push([]); via.push([]); for (let i = 0; i + l <= n; i++) { T[l].push([]); via[l].push([]); } }
    const put = (l, i, A, how) => { if (!T[l][i].includes(A)) T[l][i].push(A); via[l][i].push({ A, ...how }); };
    for (let i = 0; i < n; i++) for (const [a, b] of g.rules) if (b.length === 1 && b[0] === s[i]) put(1, i, a, { t: s[i] });
    for (let l = 2; l <= n; l++) for (let i = 0; i + l <= n; i++) for (let k = 1; k < l; k++)
      for (const [a, b] of g.rules) if (b.length === 2 && T[k][i].includes(b[0]) && T[l - k][i + k].includes(b[1])) put(l, i, a, { k, B: b[0], C: b[1] });
    for (let l = 1; l <= n; l++) for (let i = 0; i + l <= n; i++) T[l][i].sort((x, y) => g.vars.indexOf(x) - g.vars.indexOf(y));
    const ok = n === 0 ? g.rules.some(r => r[0] === g.start && r[1].length === 0) : T[n][0].includes(g.start);
    return { n, T, via, ok };
  }
  const member = (g, w) => cyk(cnf(g).g, w).ok;

  // number of parse trees of w (capped); a rough guard against unit/ε cycles keeps it finite
  function trees(g0, w) {
    const g = parse(g0), s = [...w], memo = new Map(), busy = new Set(), CAP = 99;
    const cnt = (sym, i, j) => {
      if (!isVar(sym)) return j === i + 1 && s[i] === sym ? 1 : 0;
      const k = sym + '|' + i + '|' + j;
      if (memo.has(k)) return memo.get(k);
      if (busy.has(k)) return 0;
      busy.add(k);
      let t = 0;
      for (const [a, b] of g.rules) if (a === sym) t += seq(b, 0, i, j);
      busy.delete(k); memo.set(k, Math.min(t, CAP)); return Math.min(t, CAP);
    };
    const seq = (b, p, i, j) => {
      if (p === b.length) return i === j ? 1 : 0;
      let t = 0;
      for (let m = i; m <= j; m++) { const c = cnt(b[p], i, m); if (c) t += c * seq(b, p + 1, m, j); }
      return Math.min(t, CAP);
    };
    return cnt(g.start, 0, s.length);
  }

  // ----- derivations: apply the given rules ("S->aSb") one by one to the leftmost (or rightmost) variable -----
  function derive(g0, ruleStrs, mode = 'left') {
    const g = parse(g0); let id = 0;
    const node = sym => ({ s: sym, kids: null, id: id++ });
    const clone = n => ({ s: n.s, id: n.id, kids: n.kids && n.kids.map(clone) });
    const leaves = (n, out = []) => { if (n.kids === null || n.kids.length === 0) out.push(n); else n.kids.forEach(k => leaves(k, out)); return out; };
    const front = r => { const t = leaves(r).filter(l => l.s !== 'ε').map(l => l.s); return t.length ? body(t) : 'ε'; };
    const root = node(g.start), steps = [{ tree: clone(root), form: front(root), rule: null, at: -1 }];
    for (const rs of ruleStrs) {
      const [r] = parse(rs).rules, vs = leaves(root).filter(l => l.kids === null && isVar(l.s));
      if (!vs.length) throw new Error('no variable left for ' + rs);
      const tgt = mode === 'left' ? vs[0] : vs[vs.length - 1];
      if (tgt.s !== r[0]) throw new Error(`rule ${rs} does not fit the ${mode}most variable ${tgt.s}`);
      if (!g.rules.some(q => key(q) === key(r))) throw new Error('not a rule of the grammar: ' + rs);
      tgt.kids = r[1].length ? r[1].map(node) : [{ s: 'ε', kids: [], id: id++ }];
      steps.push({ tree: clone(root), form: front(root), rule: r, at: tgt.id });
    }
    const last = steps[steps.length - 1];
    return { steps, yield: last.form === 'ε' ? '' : last.form.replace(/ /g, ''), done: !leaves(root).some(l => l.kids === null && isVar(l.s)) };
  }
  return { isVar, parse, show, body, cnf, isCNF, cyk, member, trees, derive, nullable, mkg };
})();

// ---------- pushdown automata (pure) ----------
// Transition label "a,X→Y": read a, pop X, push Y. ε in any slot means "nothing". The LEFT end of Y becomes the top of the stack.
// Spec: { start, accept, t: 'q0 -ε,ε→$-> q1; q1 -0,ε→0 | 1,ε→1-> q1', mode: 'final' | 'empty', init: initial stack (top first) }
const PDA = (() => {
  const dash = s => s === 'ε' || s === undefined ? '' : s;
  function mk(o) {
    const states = [], add = s => { if (!states.includes(s)) states.push(s); };
    String(o.states || '').split(',').map(s => s.trim()).filter(Boolean).forEach(add); add(o.start);
    const tr = [], edges = [], by = {};
    for (const part of String(o.t || '').split(';')) {
      if (!part.trim()) continue;
      const g = part.trim().match(/^(\S+)\s+-(.*?)->\s*(\S+)$/);
      if (!g) throw new Error('bad edge: ' + part);
      add(g[1]); add(g[3]);
      let e = by[g[1] + '\u0000' + g[3]];
      if (!e) { e = by[g[1] + '\u0000' + g[3]] = { from: g[1], to: g[3], syms: [] }; edges.push(e); }
      for (const lab of g[2].split('|')) {
        const m = lab.trim().match(/^(\S?)\s*,\s*(\S?)\s*→\s*(\S*)$/);
        if (!m) throw new Error('bad label: ' + lab);
        tr.push({ from: g[1], to: g[3], a: dash(m[1]), pop: dash(m[2]), push: dash(m[3]) });
        e.syms.push(`${m[1] || 'ε'},${m[2] || 'ε'}→${m[3] || 'ε'}`);
      }
    }
    String(o.accept || '').split(',').map(s => s.trim()).filter(Boolean).forEach(add);
    return { states, start: o.start, accept: String(o.accept || '').split(',').map(s => s.trim()).filter(Boolean), edges, pos: o.pos || {}, down: o.down || [], pda: true, tr, mode: o.mode || 'final', init: o.init || '' };
  }
  const alphabet = m => [...new Set(m.tr.map(t => t.a).filter(Boolean))].sort();
  // breadth-first over every configuration (q, input position, stack); the first accepting one found is the shortest.
  function run(m, w, o = {}) {
    const s = [...w], n = s.length, cap = o.cap || 30000, maxS = n * 2 + 8;
    const kf = c => c.q + '|' + c.i + '|' + c.st, nodes = [{ q: m.start, i: 0, st: m.init, par: -1, via: null }], seen = new Set([kf(nodes[0])]);
    const isAcc = c => c.i === n && (m.mode === 'empty' ? c.st === '' : m.accept.includes(c.q));
    let acc = -1;
    for (let h = 0; h < nodes.length && nodes.length < cap; h++) {
      const c = nodes[h];
      if (isAcc(c)) { acc = h; break; }
      for (const t of m.tr) {
        if (t.from !== c.q || (t.a && s[c.i] !== t.a) || (t.pop && c.st[0] !== t.pop)) continue;
        const st = t.push + c.st.slice(t.pop ? 1 : 0);
        if (st.length > maxS) continue;
        const d = { q: t.to, i: c.i + (t.a ? 1 : 0), st, par: h, via: t };
        if (!seen.has(kf(d))) { seen.add(kf(d)); nodes.push(d); }
      }
    }
    let end = acc;
    if (end < 0) { end = 0; nodes.forEach((c, h) => { if (c.i > nodes[end].i) end = h; }); } // reject: show the branch that read the most
    const path = []; for (let h = end; h >= 0; h = nodes[h].par) path.unshift(nodes[h]);
    return { ok: acc >= 0, path, explored: nodes.length, input: s };
  }
  const accepts = (m, w) => run(m, w).ok;
  const cfg = (m, c, s) => `(${c.q}, ${s.slice(c.i).join('') || 'ε'}, ${c.st || 'ε'})`;
  // CFG -> PDA (Sipser 2.2; o.empty gives the one-state HMU version that accepts by empty stack): push $ then S, then loop: pop a variable and push a rule body, or match a terminal against the top.
  // Needs one-character symbols (a variable is one capital letter), because a push label is read one character per stack symbol.
  function fromCFG(src, o = {}) {
    const g = CF.parse(src);
    for (const r of g.rules) for (const x of [r[0], ...r[1]]) if (x.length !== 1) throw new Error('fromCFG needs one-character symbols: ' + x);
    const loop = [...g.rules.map(r => `ε,${r[0]}→${r[1].join('') || 'ε'}`), ...g.terms.map(a => `${a},${a}→ε`)];
    if (o.empty) return { pda: true, mode: 'empty', init: g.start, start: 'q', accept: '', t: `q -${loop.join(' | ')}-> q` }; // one state, the stack starts holding S, accept by empty stack
    return { pda: true, start: 'q0', accept: 'qf', t: `q0 -ε,ε→${g.start}$-> q1; q1 -${loop.join(' | ')}-> q1; q1 -ε,$→ε-> qf`, pos: { q0: [0, 0], q1: [1.3, 0], qf: [2.6, 0] } };
  }
  // PDA -> CFG (Sipser 2.2, lemma 2.27). The machine must have one accepting state, empty its stack before accepting, and every move
  // must either push one symbol or pop one symbol (not both, not neither). A_pq generates the strings that take p (empty stack) to q (empty stack).
  function toCFG(m) {
    if (m.accept.length !== 1) throw new Error('toCFG needs exactly one accepting state');
    for (const t of m.tr) if (!!t.push === !!t.pop || t.push.length > 1) throw new Error('every move must push one symbol or pop one symbol');
    const S = m.states, nm = (p, q) => `A_${p}${q}`, rules = [];
    for (const p of S) rules.push([nm(p, p), []]);
    for (const p of S) for (const q of S) for (const r of S) rules.push([nm(p, q), [nm(p, r), nm(r, q)]]);
    for (const u of m.tr.filter(t => t.push)) for (const d of m.tr.filter(t => t.pop === u.push)) rules.push([nm(u.from, d.to), [u.a, nm(u.to, d.from), d.a].filter(Boolean)]);
    const start = nm(m.start, m.accept[0]), gen = new Set(), isV = x => /^A_/.test(x);
    for (let ch = true; ch;) { ch = false; for (const [h, b] of rules) if (!gen.has(h) && b.every(x => !isV(x) || gen.has(x))) { gen.add(h); ch = true; } }
    const ok = rules.filter(([h, b]) => gen.has(h) && b.every(x => !isV(x) || gen.has(x))), reach = new Set([start]);
    for (let ch = true; ch;) { ch = false; for (const [h, b] of ok) if (reach.has(h)) for (const x of b) if (isV(x) && !reach.has(x)) { reach.add(x); ch = true; } }
    const kept = ok.filter(([h]) => reach.has(h));
    // tidy: a variable whose only rule is ε is deleted from every body, and a rule A → A (only ε-variables around it) says nothing
    let cur = kept.map(([h, b]) => [h, b.slice()]);
    const eps = new Set();
    for (let ch = true; ch;) { ch = false; for (const v of new Set(cur.map(r => r[0]))) if (v !== start && !eps.has(v) && cur.filter(r => r[0] === v).every(r => r[1].every(x => x === v || eps.has(x)))) { eps.add(v); ch = true; } }
    cur = cur.filter(([h, b]) => !eps.has(h)).map(([h, b]) => [h, b.filter(x => !eps.has(x))]).filter(([h, b]) => !(b.length === 1 && b[0] === h));
    const seen = new Set(), uniq = cur.filter(([h, b]) => { const k = h + '>' + b.join(' '); return seen.has(k) ? false : (seen.add(k), true); });
    return { g: CF.mkg(uniq, start), total: rules.length, kept: kept.length, vars: S.length * S.length };
  }
  // two moves that could both fire in one configuration (a DPDA must have none): same state, symbols equal or one is ε, pops equal or one is ε
  function conflicts(m) {
    const ok = (x, y) => x === '' || y === '' || x === y, out = [];
    for (let i = 0; i < m.tr.length; i++) for (let j = i + 1; j < m.tr.length; j++) {
      const s = m.tr[i], t = m.tr[j];
      if (s.from === t.from && ok(s.a, t.a) && ok(s.pop, t.pop)) out.push([s, t]);
    }
    return out;
  }
  return { mk, alphabet, run, accepts, cfg, fromCFG, toCFG, conflicts };
})();

// ---------- pumping lemma for context-free languages (pure) ----------
// A split is (ul, vl, xl, yl): w = u v x y z. Legal: |vy| >= 1 and |vxy| <= p.
const CP = (() => {
  const sq = n => Math.round(Math.sqrt(n)) ** 2 === n;
  const blocks = (s, re) => { const m = s.match(re); return m && m.slice(1).map(x => x.length); };
  const langs = {
    abc: { name: 'aⁿbⁿcⁿ  (n ≥ 0)', wtxt: 'aᵖbᵖcᵖ', w: p => 'a'.repeat(p) + 'b'.repeat(p) + 'c'.repeat(p), inL: s => { const t = blocks(s, /^(a*)(b*)(c*)$/); return !!t && t[0] === t[1] && t[1] === t[2]; } },
    abcd: { name: 'aⁿbᵐcⁿdᵐ  (n, m ≥ 0)', wtxt: 'aᵖbᵖcᵖdᵖ', w: p => 'a'.repeat(p) + 'b'.repeat(p) + 'c'.repeat(p) + 'd'.repeat(p), inL: s => { const t = blocks(s, /^(a*)(b*)(c*)(d*)$/); return !!t && t[0] === t[2] && t[1] === t[3]; } },
    ww: { name: 'ww  (w a binary string)', wtxt: '0ᵖ1ᵖ0ᵖ1ᵖ', w: p => '0'.repeat(p) + '1'.repeat(p) + '0'.repeat(p) + '1'.repeat(p), inL: s => s.length % 2 === 0 && s.slice(0, s.length / 2) === s.slice(s.length / 2) },
    sq: { name: 'a^(n²)  (n ≥ 0)', wtxt: 'a^(p²)', w: p => 'a'.repeat(p * p), inL: s => /^a*$/.test(s) && sq(s.length) },
    anbn: { name: 'aⁿbⁿ  (n ≥ 0)  (CONTEXT-FREE!)', wtxt: 'aᵖbᵖ', cf: true, w: p => 'a'.repeat(p) + 'b'.repeat(p), inL: s => { const t = blocks(s, /^(a*)(b*)$/); return !!t && t[0] === t[1]; } },
  };
  const legal = (w, p, ul, vl, xl, yl) => [ul, vl, xl, yl].every(n => Number.isInteger(n) && n >= 0) && vl + yl >= 1 && vl + xl + yl <= p && ul + vl + xl + yl <= w.length;
  const parts = (w, ul, vl, xl, yl) => { let k = 0; return [ul, vl, xl, yl].map(n => w.slice(k, k += n)).concat(w.slice(k)); };
  const pump = (w, ul, vl, xl, yl, i) => { const [u, v, x, y, z] = parts(w, ul, vl, xl, yl); return u + v.repeat(i) + x + y.repeat(i) + z; };
  const splits = (w, p) => { const o = []; for (let ul = 0; ul <= w.length; ul++) for (let vl = 0; vl <= p; vl++) for (let xl = 0; vl + xl <= p; xl++) for (let yl = 0; vl + xl + yl <= p; yl++) if (legal(w, p, ul, vl, xl, yl)) o.push([ul, vl, xl, yl]); return o; };
  const breaker = (L, w, [ul, vl, xl, yl]) => { for (let i = 0; i <= 4; i++) if (!L.inL(pump(w, ul, vl, xl, yl, i))) return i; return -1; };
  return { langs, legal, parts, pump, splits, breaker };
})();

// ---------- Turing machines (pure) ----------
// Label "a→b,D": read a, write b, move D (L, R or S). Shorthand "a,b,c→D": read any of them, write the same symbol, move D.
// Spec: { tm:true, start, accept:'h', reject:'', blank:'_', t:'q0 -0→x,R | 1→y,R-> r0' }.
// The tape is infinite in both directions (HMU and the simulator; Sipser's stops at the left end). No arrow for (state, symbol) = halt and reject.
const TM = (() => {
  const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
  function mk(o) {
    const states = [], add = s => { if (s && !states.includes(s)) states.push(s); };
    list(o.states).forEach(add); add(o.start);
    const edges = [], by = {}, rules = {}, blank = o.blank || '_';
    for (const part of String(o.t || '').split(';')) {
      if (!part.trim()) continue;
      const g = part.trim().match(/^(\S+)\s+-(.*?)->\s*(\S+)$/);
      if (!g) throw new Error('bad edge: ' + part);
      add(g[1]); add(g[3]);
      const key = g[1] + '\u0000' + g[3];
      let e = by[key]; if (!e) { e = by[key] = { from: g[1], to: g[3], syms: [] }; edges.push(e); }
      for (const lab of g[2].split('|')) {
        const L = lab.trim();
        let m1, reads, w, d;
        if ((m1 = L.match(/^(\S)\s*→\s*(\S)\s*,\s*([LRS])$/))) { reads = [m1[1]]; w = m1[2]; d = m1[3]; e.syms.push(`${reads[0]}→${w},${d}`); }
        else if ((m1 = L.match(/^(\S(?:\s*,\s*\S)*)\s*→\s*([LRS])$/))) { reads = m1[1].split(',').map(s => s.trim()); w = null; d = m1[2]; e.syms.push(`${reads.join(',')}→${d}`); }
        else throw new Error('bad label: ' + L);
        for (const a of reads) (rules[g[1] + '\u0000' + a] = rules[g[1] + '\u0000' + a] || []).push({ from: g[1], read: a, to: g[3], w: w === null ? a : w, d });
      }
    }
    list(o.accept).forEach(add); list(o.reject).forEach(add);
    // pda:true only tells the drawing code to stack several labels on one arrow
    return { states, start: o.start, accept: list(o.accept), reject: list(o.reject), edges, pos: o.pos || {}, down: o.down || [], pda: true, tm: true, rules, blank, lt: o.lt || {}, det: Object.values(rules).every(r => r.length === 1) };
  }
  const symAt = (c, B) => { const k = c.p - c.lo; return k >= 0 && k < c.cells.length ? c.cells[k] : B; };
  function stepCfg(c, r, B) {
    const cells = c.cells.slice(); let lo = c.lo, k = c.p - lo;
    if (k < 0) { cells.unshift(...Array(-k).fill(B)); lo += k; k = 0; }
    while (k >= cells.length) cells.push(B);
    cells[k] = r.w;
    return { q: r.to, cells, lo, p: c.p + (r.d === 'R' ? 1 : r.d === 'L' ? -1 : 0), rule: r };
  }
  // trimmed tape contents (blanks at both ends cut off, blanks inside kept as the blank symbol)
  const tape = (c, B) => { let a = 0, b = c.cells.length; while (a < b && c.cells[a] === B) a++; while (b > a && c.cells[b - 1] === B) b--; return c.cells.slice(a, b).join(''); };
  // breadth-first over configurations (a deterministic machine has just one). status: accept | reject | loop (hit the step or size cap).
  function run(m, input, o = {}) {
    const cap = o.cap || 6000, B = m.blank;
    const nodes = [{ q: m.start, cells: [...input], lo: 0, p: 0, rule: null, par: -1, d: 0 }];
    const chain = i => { const a = []; for (; i >= 0; i = nodes[i].par) a.unshift(nodes[i]); return a; };
    let deepest = 0;
    for (let i = 0; i < nodes.length; i++) {
      const c = nodes[i];
      if (c.d > nodes[deepest].d) deepest = i;
      if (m.accept.includes(c.q)) return { status: 'accept', ok: true, path: chain(i), nodes: nodes.length, tape: tape(c, B) };
      if (m.reject.includes(c.q)) continue;
      for (const r of m.rules[c.q + '\u0000' + symAt(c, B)] || []) {
        if (nodes.length >= cap) return { status: 'loop', ok: false, path: chain(deepest), nodes: nodes.length, tape: tape(nodes[deepest], B) };
        const n = stepCfg(c, r, B); n.par = i; n.d = c.d + 1; nodes.push(n);
      }
    }
    return { status: 'reject', ok: false, path: chain(deepest), nodes: nodes.length, tape: tape(nodes[deepest], B) };
  }
  const accepts = (m, w, o) => run(m, w, o).ok;
  const compute = (m, w, o) => { const r = run(m, w, o); return r.ok ? r.tape : null; };
  const alphabet = m => [...new Set(Object.values(m.rules).flat().map(r => r.read).filter(a => a !== m.blank))].sort();

  // HMU binary code of a machine. States q1, q2, ...; tape symbols X1 = 0, X2 = 1, X3 = blank, then others; directions L = 1, R = 2.
  // delta(q_i, X_j) = (q_k, X_l, D_m) is written 0^i 1 0^j 1 0^k 1 0^l 1 0^m; the codes are joined with 11.
  function encode(m) {
    const seen = ['0', '1', m.blank], sym = s => { let i = seen.indexOf(s); if (i < 0) { seen.push(s); i = seen.length - 1; } return i + 1; };
    const st = s => { const t = String(s).match(/^q(\d+)$/); return t ? +t[1] : m.states.indexOf(s) + 1; };
    const rows = Object.values(m.rules).flat().map(r => ({ r, n: [st(r.from), sym(r.read), st(r.to), sym(r.w), r.d === 'L' ? 1 : 2] }));
    rows.sort((a, b) => a.n[0] - b.n[0] || a.n[1] - b.n[1]);
    rows.forEach(x => { x.code = x.n.map(k => '0'.repeat(k)).join('1'); });
    return { rows, code: rows.map(x => x.code).join('11') };
  }
  // enumeration of binary strings: w_i is the string for which 1 w_i is i written in binary (w_1 = ε, w_2 = 0, w_3 = 1, w_4 = 00, ...)
  const nth = i => i.toString(2).slice(1);
  const indexOf = w => parseInt('1' + w, 2);
  return { mk, run, accepts, compute, alphabet, encode, nth, indexOf, symAt };
})();

// ---------- complexity (chapters 15-16): clause lists use +i / -i for x_i / not x_i ----------
const CX = (() => {
  const holds = (cl, a) => cl.every(c => c.some(l => l > 0 ? a[l] : !a[-l]));
  const vars = cl => [...new Set(cl.flat().map(Math.abs))].sort((a, b) => a - b);
  // brute force: the point of SAT is that this takes 2^n tries while holds() takes one pass
  const sat = cl => { const v = vars(cl); for (let m = 0; m < 1 << v.length; m++) { const a = {}; v.forEach((x, i) => a[x] = !!(m >> i & 1)); if (holds(cl, a)) return a; } return null; };
  const lit = l => (l < 0 ? '¬' : '') + 'x' + Math.abs(l);
  // 3SAT -> CLIQUE: vertex = (clause i, literal j); edge between different clauses unless the literals contradict; k = number of clauses
  const clique = cl => {
    const V = []; cl.forEach((c, i) => c.forEach((l, j) => V.push({ i, j, l, id: V.length })));
    const E = []; for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) if (V[a].i !== V[b].i && V[a].l !== -V[b].l) E.push([a, b]);
    return { V, E, k: cl.length };
  };
  const adj = (E, a, b) => E.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  const isClique = (E, S) => S.every((a, i) => S.slice(i + 1).every(b => adj(E, a, b)));
  const isIndep = (E, S) => S.every((a, i) => S.slice(i + 1).every(b => !adj(E, a, b)));
  const isCover = (E, C) => E.every(([a, b]) => C.includes(a) || C.includes(b));
  const findClique = (n, E, k) => { const go = (S, from) => { if (S.length === k) return S; for (let v = from; v < n; v++) if (S.every(u => adj(E, u, v))) { const r = go([...S, v], v + 1); if (r) return r; } return null; }; return go([], 0); };
  // TQBF: prefix [['E'|'A', var], ...] then a CNF; the recursion depth is the number of variables (polynomial space)
  const qbf = (prefix, cl) => {
    const lines = [];
    const go = (i, a, d) => {
      if (i === prefix.length) { const v = holds(cl, a); lines.push({ d, t: `formula = ${v}` }); return v; }
      const [q, x] = prefix[i], at = lines.length; lines.push({ d, t: '' });
      const vals = [false, true].map(b => { lines.push({ d: d + 1, t: `x${x} = ${+b}` }); return go(i + 1, { ...a, [x]: b }, d + 2); });
      const v = q === 'E' ? vals[0] || vals[1] : vals[0] && vals[1];
      lines[at].t = `${q === 'E' ? '∃' : '∀'}x${x} → ${v}`; return v;
    };
    const val = go(0, {}, 0); return { val, lines };
  };
  const fmtQ = (prefix, cl) => prefix.map(([q, x]) => (q === 'E' ? '∃' : '∀') + 'x' + x).join(' ') + ' ' + cl.map(c => '(' + c.map(lit).join(' ∨ ') + ')').join(' ∧ ');
  // Savitch: reach(x, y, m) = "can x get to y in at most m moves", by trying every middle node
  const reach = (n, E, a, b, m) => {
    let calls = 0, depth = 0; const log = [];
    const go = (x, y, m, d) => {
      calls++; depth = Math.max(depth, d);
      if (m <= 1) { const r = x === y || E.some(([p, q]) => p === x && q === y); log.push({ d, t: `reach(${x},${y},1) = ${r}` }); return r; }
      const at = log.length; log.push({ d, t: '' }); let r = false;
      for (let k = 0; k < n && !r; k++) if (go(x, k, Math.ceil(m / 2), d + 1) && go(k, y, Math.ceil(m / 2), d + 1)) r = true;
      log[at].t = `reach(${x},${y},${m}) = ${r}`; return r;
    };
    const ok = go(a, b, m, 1); return { ok, calls, depth, log };
  };
  return { holds, vars, sat, lit, clique, adj, isClique, isIndep, isCover, findClique, qbf, fmtQ, reach };
})();

// ---------- widgets (browser only) ----------
if (typeof document !== 'undefined') {
  const host = sel => typeof sel === 'string' ? document.querySelector(sel) : sel;
  const norm = spec => spec.edges ? spec : spec.tm ? TM.mk(spec) : spec.pda ? PDA.mk(spec) : FA.mk(spec);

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


  // ---------- context-free widgets: derivation + parse tree, CNF steps, CYK table, grammar tester ----------
  const gram = g => '<div class="gram">' + CF.show(g).map(l => `<div>${l}</div>`).join('') + '</div>';
  function treeSvg(root, hl) {
    const DX = 30, DY = 46, pos = new Map(); let leaf = 0, depth = 0;
    const lay = (n, d) => {
      depth = Math.max(depth, d);
      if (!n.kids || !n.kids.length) { pos.set(n, { x: leaf++ * DX, d }); return; }
      n.kids.forEach(k => lay(k, d + 1));
      pos.set(n, { x: (pos.get(n.kids[0]).x + pos.get(n.kids[n.kids.length - 1]).x) / 2, d });
    };
    lay(root, 0);
    const W = Math.max(leaf, 2) * DX + 16, H = (depth + 1) * DY + 6, X = n => 20 + pos.get(n).x, Y = n => 18 + pos.get(n).d * DY;
    let ln = '', tx = '';
    const draw = n => {
      const cls = n.kids === null ? (CF.isVar(n.s) ? 'pend' : 'tt') : n.kids.length === 0 ? 'te' : n.id === hl ? 'on' : CF.isVar(n.s) ? 'tv' : 'tt';
      tx += `<text class="tn ${cls}" x="${X(n)}" y="${Y(n)}">${n.s}</text>`;
      (n.kids || []).forEach(k => { ln += `<line x1="${X(n)}" y1="${Y(n) + 9}" x2="${X(k)}" y2="${Y(k) - 11}"/>`; draw(k); });
    };
    draw(root);
    return `<svg class="fa pt" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="parse tree">${ln}${tx}</svg>`;
  }
  window.derive = function derive(sel, g, rules, o = {}) {
    const g1 = CF.parse(g), d = CF.derive(g1, rules, o.mode || 'left'), mode = o.mode || 'left';
    const steps = d.steps.map((s, k) => {
      const chain = d.steps.slice(0, k + 1).map((x, j) => j === k ? `<b>${x.form}</b>` : x.form).join(' ⇒ ');
      let cap = k === 0 ? 'Start with the start variable as a one-node tree.' : `Rule <code>${s.rule[0]} → ${CF.body(s.rule[1])}</code> applied to the ${mode}most variable <b>${s.rule[0]}</b>: that node gets children.`;
      if (k === d.steps.length - 1 && d.done) cap += ` No variable is left, so the <b>yield</b> (leaves, left to right) is <b>${d.yield || 'ε'}</b>.`;
      return { html: `<div class="deriv">${chain}</div>` + treeSvg(s.tree, s.at), cap };
    });
    return stepper(sel, steps, { interval: o.interval || 1700 });
  };
  window.parseTree = function parseTree(sel, g, rules, o = {}) {
    const d = CF.derive(CF.parse(g), rules, o.mode || 'left'), last = d.steps[d.steps.length - 1], h = host(sel);
    h.classList.add('ptfig');
    h.innerHTML = (o.title ? `<div class="pt-t">${o.title}</div>` : '') + treeSvg(last.tree, -1) + `<div class="pt-y">${d.steps.map(x => x.form).join(' ⇒ ')}</div>`;
    return h;
  };
  window.cnfSteps = function cnfSteps(sel, src, o = {}) {
    const r = CF.cnf(src), names = { orig: 'Given', start: 'Step 1 · new start', eps: 'Step 2 · remove ε-rules', unit: 'Step 3 · remove unit rules', useless: 'Step 4 · remove useless symbols', term: 'Step 5 · terminals out of long bodies', long: 'Step 6 · break long bodies' };
    const steps = r.steps.map((s, k) => ({ html: `<div class="cnf-t">${names[s.id]}</div>` + gram(s.g), cap: s.note + (k === r.steps.length - 1 ? ' <b class="good">This grammar is in Chomsky normal form.</b>' : '') }));
    return stepper(sel, steps, { interval: o.interval || 2600 });
  };
  const cykHtml = (g, c, w, k, cells) => {
    const s = [...w], n = s.length, done = new Set(cells.slice(0, k + 1).map(x => x.l + ',' + x.i)), cur = cells[k] ? cells[k].l + ',' + cells[k].i : '';
    let h = '<div class="tbl"><table class="mat cyk">';
    for (let l = n; l >= 1; l--) {
      h += `<tr><th>len ${l}</th>`;
      for (let i = 0; i < n; i++) h += i + l <= n ? `<td class="${cur === l + ',' + i ? 'cur' : ''}${l === n && c.ok && done.has(l + ',' + i) ? ' top' : ''}" colspan="1">${done.has(l + ',' + i) ? '{' + c.T[l][i].join(', ') + '}' : ''}</td>` : '<td class="void"></td>';
      h += '</tr>';
    }
    return h + '<tr><th></th>' + s.map(ch => `<th class="inp">${ch}</th>`).join('') + '</tr></table></div>';
  };
  window.cykTable = function cykTable(sel, src, w, o = {}) {
    const g = CF.parse(src); if (!CF.isCNF(g)) throw new Error('cykTable needs a grammar in Chomsky normal form');
    const c = CF.cyk(g, w), s = [...w], n = s.length, cells = [];
    for (let l = 1; l <= n; l++) for (let i = 0; i + l <= n; i++) cells.push({ l, i });
    const set = x => '{' + x.join(', ') + '}';
    const steps = cells.map(({ l, i }, k) => {
      const sub = s.slice(i, i + l).join('');
      let cap;
      if (l === 1) cap = `<b>Length 1</b>, the symbol <code>${sub}</code>: variables with a rule <code>→ ${sub}</code> give <b>${set(c.T[1][i])}</b>.`;
      else {
        const lines = [];
        for (let q = 1; q < l; q++) {
          const L = c.T[q][i], R = c.T[l - q][i + q], hit = [...new Set(g.rules.filter(r => r[1].length === 2 && L.includes(r[1][0]) && R.includes(r[1][1])).map(r => r[0] + ' → ' + r[1].join('')))];
          lines.push(`<li><code>${s.slice(i, i + q).join('')} | ${s.slice(i + q, i + l).join('')}</code>: ${set(L)} × ${set(R)} ${hit.length ? '→ <b>' + hit.join(', ') + '</b>' : '→ no rule'}</li>`);
        }
        cap = `<b>Length ${l}</b>, the substring <code>${sub}</code>. Try every split:<ul>${lines.join('')}</ul>Cell = <b>${set(c.T[l][i])}</b>.`;
      }
      if (k === cells.length - 1) cap += c.ok ? ` The top cell contains <b>${g.start}</b>: <b class="good">${w} ∈ L(G)</b>.` : ` The top cell does not contain ${g.start}: <b class="bad">${w} ∉ L(G)</b>.`;
      return { html: cykHtml(g, c, w, k, cells), cap };
    });
    return stepper(sel, steps, { interval: o.interval || 2600 });
  };
  window.tryCFG = function tryCFG(sel, src, o = {}) {
    const h = host(sel), g = CF.parse(src), cg = CF.cnf(g).g;
    h.classList.add('try');
    h.innerHTML = `<div class="try-in"><label>Type a string over {${g.terms.join(', ')}}<br><input type="text" autocomplete="off" spellcheck="false"></label> <button type="button" class="go">Test</button>` +
      (o.examples || []).map(s => `<button type="button" class="chip" data-s="${s}">${s || 'ε'}</button>`).join('') + `</div>${gram(g)}<div class="try-out" aria-live="polite">Type a string and press Test.</div>`;
    const inp = h.querySelector('input'), out = h.querySelector('.try-out');
    const go = () => {
      const w = inp.value.replace(/\s+/g, ''), bad = [...w].filter(c => !g.terms.includes(c));
      if (bad.length) { out.innerHTML = `<span class="bad">Not allowed:</span> <code>${[...new Set(bad)].join(' ')}</code>.`; return; }
      const ok = CF.cyk(cg, w).ok, t = CF.trees(g, w);
      out.innerHTML = (ok ? '<b class="good">IN L(G)</b>' : '<b class="bad">NOT in L(G)</b>') + ` <span class="muted">${w ? '“' + w + '”' : 'the empty string'}` +
        (ok ? `: ${t >= 99 ? '99 or more' : t} parse tree${t === 1 ? '' : 's'}${t > 1 ? ' → this grammar is <b>ambiguous</b> (this string has more than one tree)' : ' (a single tree for this string)'}.` : '.') + '</span>';
    };
    h.querySelector('.go').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    h.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.s; go(); }));
    return h;
  };

  // ---------- PDA widgets: run with a stack column, and a "type any string" box ----------
  const stkHtml = st => `<div class="stk"><b>stack</b><div class="box">${[...st].map((c, i) => `<div class="cell${i === 0 ? ' top' : ''}">${c}</div>`).join('') || '<div class="cell empty">empty</div>'}</div></div>`;
  const stripHtml = (s, k) => `<div class="strip">${s.length ? s.map((c, i) => `<span class="c${i < k ? ' done' : ''}${i === k - 1 ? ' cur' : ''}">${c}</span>`).join('') : '<span class="c">ε (empty input)</span>'}</div>`;
  window.pdaTrace = function pdaTrace(sel, spec, input, o = {}) {
    const m = norm(spec), r = PDA.run(m, input), s = r.input, last = r.path.length - 1;
    const steps = r.path.map((c, k) => {
      let cap = k === 0 ? `Start in <b>${c.q}</b> with ${m.init ? 'stack <code>' + m.init + '</code>' : 'an empty stack'}.` : (t => `Read <b>${t.a || 'nothing'}</b>, pop <b>${t.pop || 'nothing'}</b>, push <b>${t.push || 'nothing'}</b> (<code>${t.a || 'ε'},${t.pop || 'ε'}→${t.push || 'ε'}</code>): ${t.from} → <b>${t.to}</b>.`)(c.via);
      cap += `<br><span class="muted">configuration</span> <code>${PDA.cfg(m, c, s)}</code>`;
      if (k === last) cap += r.ok ? ` <b class="good">ACCEPT</b>: the input is used up and ${m.mode === 'empty' ? 'the stack is empty' : 'we are in an accepting state'}.` : ` <b class="bad">REJECT</b>: every branch fails (this is the branch that got furthest, after exploring ${r.explored} configurations).`;
      return { html: stripHtml(s, c.i) + `<div class="pdarow">${FA.svg(m, { hl: [c.q] })}${stkHtml(c.st)}</div>`, cap };
    });
    return stepper(sel, steps, { interval: o.interval || 1700 });
  };
  window.tryPDA = function tryPDA(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), alpha = PDA.alphabet(m);
    h.classList.add('try');
    h.innerHTML = `<div class="try-in"><label>Type a string over {${alpha.join(', ')}}<br><input type="text" autocomplete="off" spellcheck="false"></label> <button type="button" class="go">Test</button>` +
      (o.examples || []).map(s => `<button type="button" class="chip" data-s="${s}">${s || 'ε'}</button>`).join('') +
      `</div><div class="try-fig">${FA.svg(m)}</div><div class="try-out" aria-live="polite">Type a string and press Test. The PDA is nondeterministic: all branches are explored and the best one is shown.</div>`;
    const inp = h.querySelector('input'), out = h.querySelector('.try-out'), fig = h.querySelector('.try-fig');
    const go = () => {
      const w = inp.value.replace(/\s+/g, ''), bad = [...w].filter(c => !alpha.includes(c));
      if (bad.length) { out.innerHTML = `<span class="bad">Not allowed:</span> <code>${[...new Set(bad)].join(' ')}</code>. This machine reads only ${alpha.join(', ')}.`; return; }
      const r = PDA.run(m, w), s = r.input, e = r.path[r.path.length - 1];
      fig.innerHTML = FA.svg(m, { hl: [e.q] });
      out.innerHTML = `<div class="path"><code>${r.path.map(c => PDA.cfg(m, c, s)).join(' ⊢ ')}</code></div>` + (r.ok ? '<b class="good">ACCEPT</b>' : '<b class="bad">REJECT</b>') +
        ` <span class="muted">${w ? '“' + w + '”' : 'the empty string'} ${r.ok ? 'reaches ' + (m.mode === 'empty' ? 'an empty stack' : 'an accepting state') + ' with the input used up' : 'is rejected: no branch finishes the input in an accepting configuration (shown: the branch that read the most)'}.</span>`;
    };
    h.querySelector('.go').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    h.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.s; go(); }));
    return h;
  };

  // 9. cfgPda(sel, grammar, input): CFG → PDA builder. Shows the grammar, the machine it turns into, which rule made which arrow, and a stack trace of one string.
  window.cfgPda = function cfgPda(sel, src, input, o = {}) {
    const h = host(sel), g = CF.parse(src), spec = PDA.fromCFG(g), m = PDA.mk(spec);
    const rows = [`<tr><td>start</td><td><code>ε, ε → ${g.start}$</code></td><td>q0 → q1</td><td>put the marker <code>$</code>, then the start variable on top</td></tr>`]
      .concat(g.rules.map(r => `<tr><td><code>${r[0]} → ${CF.body(r[1])}</code></td><td><code>ε, ${r[0]} → ${r[1].join('') || 'ε'}</code></td><td>q1 loop</td><td>pop the variable, push its body</td></tr>`))
      .concat(g.terms.map(a => `<tr><td>terminal <code>${a}</code></td><td><code>${a}, ${a} → ε</code></td><td>q1 loop</td><td>top is ${a} and the input is ${a}: cancel both</td></tr>`))
      .concat([`<tr><td>end</td><td><code>ε, $ → ε</code></td><td>q1 → qf</td><td>only the marker is left: finish</td></tr>`]);
    h.innerHTML = `<div class="figlabel">The grammar</div>${gram(g)}<div class="figlabel">The three-state PDA it becomes</div><div class="cp-fig"></div>` +
      `<div class="tbl"><table class="mat"><tr><th>From</th><th>Arrow</th><th>Where</th><th>Job</th></tr>${rows.join('')}</table></div>` +
      (input !== undefined ? `<div class="figlabel">Run on <code>${input || 'ε'}</code>: the stack always holds what is still to be derived</div><div class="cp-run"></div>` : '');
    window.automaton(h.querySelector('.cp-fig'), spec);
    if (input !== undefined) window.pdaTrace(h.querySelector('.cp-run'), spec, input, o);
    return h;
  };
  // 10. pdaToCfg(sel, spec): PDA → CFG by the triple construction, with the unused variables thrown away
  window.pdaToCfg = function pdaToCfg(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), r = PDA.toCFG(m);
    h.innerHTML = `${o.fig ? '<div class="cp-fig"></div>' : ''}<p>With ${m.states.length} states there are ${r.vars} variables <code>A_pq</code> and ${r.total} possible rules. Only ${r.kept} are useful (they can finish and can be reached from <b>${r.g.start}</b>). After deleting variables that can only produce ε, what is left is:</p>${gram(r.g)}`;
    if (o.fig) window.automaton(h.querySelector('.cp-fig'), spec);
    return h;
  };
  // 11. dpdaCheck(sel, spec): list every pair of moves that could fire together
  window.dpdaCheck = function dpdaCheck(sel, spec) {
    const h = host(sel), m = norm(spec), cs = PDA.conflicts(m), lab = t => `${t.from} <code>${t.a || 'ε'}, ${t.pop || 'ε'} → ${t.push || 'ε'}</code> → ${t.to}`;
    h.innerHTML = `<div class="cp-fig"></div>` + (cs.length
      ? `<p><b class="bad">Not deterministic.</b> ${cs.length} pair${cs.length > 1 ? 's' : ''} of moves can both fire in the same configuration:</p><ul>${cs.map(([s, t]) => `<li>${lab(s)} &nbsp;and&nbsp; ${lab(t)}</li>`).join('')}</ul>`
      : `<p><b class="good">Deterministic.</b> From every state, for every (input symbol, stack top), at most one move applies (an ε-move never competes with a symbol move on the same top).</p>`);
    window.automaton(h.querySelector('.cp-fig'), spec);
    return h;
  };

  // 12. cfpumpGame(sel, {lang}): the CFL pumping game with the five-piece split w = u v x y z
  window.cfpumpGame = function cfpumpGame(sel, o = {}) {
    const h = host(sel), keys = Object.keys(CP.langs);
    h.classList.add('game');
    h.innerHTML = `<div class="g-row"><label>Language <select>${keys.map(k => `<option value="${k}">${CP.langs[k].name}</option>`).join('')}</select></label></div>
      <div class="g-row"><b>1.</b> The adversary says the pumping length is <b>p</b>: <input type="range" class="gp" min="2" max="6" value="4" aria-label="pumping length p"> p = <b class="pv">4</b></div>
      <div class="g-row"><b>2.</b> We pick <code class="wt"></code>:</div>
      <div class="g-str wv"></div>
      <div class="g-row"><b>3.</b> You (the adversary) cut <code>w = u v x y z</code>. Lengths: u <input type="number" class="gu" min="0" value="0"> v <input type="number" class="gv" min="0" value="1"> x <input type="number" class="gx" min="0" value="0"> y <input type="number" class="gy" min="0" value="0"> <button type="button" class="rand">Random legal split</button></div>
      <div class="g-str sv"></div>
      <div class="g-out" aria-live="polite"></div>
      <div class="g-row"><button type="button" class="all">Try every legal split</button></div>
      <div class="g-all" aria-live="polite"></div>`;
    const q = c => h.querySelector(c), sel1 = q('select'), gp = q('.gp'), ins = ['.gu', '.gv', '.gx', '.gy'].map(q);
    sel1.value = o.lang && CP.langs[o.lang] ? o.lang : keys[0];
    const cur = () => { const L = CP.langs[sel1.value], p = +gp.value; return { L, p, w: L.w(p) }; };
    const span = (t, c) => t ? `<span class="${c}">${t}</span>` : '';
    const vis = t => t.length > 22 ? t.slice(0, 9) + '…' + t.slice(-7) : t;
    const redraw = () => {
      const { L, p, w } = cur(), n = ins.map(e => +e.value), out = q('.g-out');
      q('.pv').textContent = p; q('.wt').textContent = L.wtxt + ' = ' + (w.length > 28 ? w.slice(0, 12) + '…' + w.slice(-8) : w) + '  (length ' + w.length + ')';
      q('.wv').innerHTML = [...w.length > 40 ? w.slice(0, 40) + '…' : w].map(c => `<i>${c}</i>`).join('');
      q('.all').closest('.g-row').nextElementSibling.innerHTML = '';
      if (!CP.legal(w, p, ...n)) {
        q('.sv').innerHTML = '';
        const [ul, vl, xl, yl] = n;
        out.innerHTML = `<span class="bad">Illegal split.</span> ` + (vl + yl < 1 ? 'v and y cannot both be empty.' : vl + xl + yl > p ? `|vxy| = ${vl + xl + yl} but it must be at most p = ${p}.` : ul + vl + xl + yl > w.length ? `the pieces are longer than w (${w.length} symbols).` : 'lengths must be whole numbers, 0 or more.');
        return;
      }
      const [u, v, x, y, z] = CP.parts(w, ...n);
      q('.sv').innerHTML = [[u, 'sz'], [v, 'sy'], [x, 'sx'], [y, 'sy'], [z, 'sz']].map(([t, c], i) => span(vis(t) || 'ε', c)).join('') + ` <span class="muted">u · v · x · y · z</span>`;
      const rows = [0, 1, 2, 3].map(i => { const t = CP.pump(w, ...n, i), inl = L.inL(t); return `<tr><td>i = ${i}</td><td><code>${t.length > 34 ? t.slice(0, 14) + '…' + t.slice(-12) : t || 'ε'}</code> (length ${t.length})</td><td>${inl ? '<b class="good">in L</b>' : '<b class="bad">NOT in L</b>'}</td></tr>`; }).join('');
      const b = CP.breaker(L, w, n);
      out.innerHTML = `<div class="tbl"><table class="mat">${rows}</table></div>` + (b >= 0 ? `<b class="bad">We win.</b> Pumping with i = ${b} gives a string outside L, so this split fails.` : `<b class="good">You survive this split</b>: every pumped string we tried stays in L.`);
    };
    const reset = () => { const { p } = cur(); ins.forEach(e => { e.max = p; }); [0, 1, 0, 0].forEach((v, i) => { ins[i].value = v; }); redraw(); };
    q('.rand').addEventListener('click', () => { const { w, p } = cur(), a = CP.splits(w, p), s = a[Math.floor(Math.random() * a.length)]; s.forEach((v, i) => { ins[i].value = v; }); redraw(); });
    q('.all').addEventListener('click', () => {
      const { L, w, p } = cur(), a = CP.splits(w, p), live = a.filter(s => CP.breaker(L, w, s) < 0);
      q('.g-all').innerHTML = !live.length ? `<b class="bad">All ${a.length} legal splits lose.</b> Whatever the adversary does, some i throws the string out of L. That is the contradiction: L is not context-free.`
        : `<b class="good">${live.length} of ${a.length} legal splits survive</b> (for example u, v, x, y lengths ${live[0].join(', ')}). We cannot win this game, which is consistent with L being context-free.`;
    });
    ins.forEach(e => e.addEventListener('input', redraw)); gp.addEventListener('input', reset); sel1.addEventListener('change', reset);
    reset();
    return h;
  };

  // ---------- Turing-machine widgets: tape + head + state, a table, a "type any input" box, binary codes, enumeration, diagonal table, quiz ----------
  const dispSym = s => s;
  // window of tape cells shared by every step of a run, so the frames do not jump around
  const tapeWindow = path => {
    let a = Infinity, b = -Infinity;
    for (const c of path) { a = Math.min(a, c.p, c.lo); b = Math.max(b, c.p, c.lo + c.cells.length - 1); }
    return [a - 1, b + 1];
  };
  const tapeHtml = (m, c, win, prev) => {
    let h = '';
    for (let p = win[0]; p <= win[1]; p++) {
      const here = p === c.p, v = TM.symAt({ ...c, p }, m.blank);
      const wrote = prev && c.rule && p === prev.p; // the cell the head just left is the one that was written
      h += `<div class="tcell"><div class="hm">${here ? `${c.q}<i>▼</i>` : ''}</div><div class="tc${here ? ' hd' : ''}${wrote ? ' wr' : ''}${v === m.blank ? ' blank' : ''}">${dispSym(v)}</div></div>`;
    }
    return `<div class="tape" role="img" aria-label="tape">${h}</div>`;
  };
  const ruleText = r => `read <code>${r.read}</code>, write <code>${r.w}</code>, move <b>${r.d}</b>`;
  // 1. tmTrace(sel, tm, input, {fig}): run the machine one move per step
  window.tmTrace = function tmTrace(sel, spec, input, o = {}) {
    const m = norm(spec), r = TM.run(m, input, o), win = tapeWindow(r.path), last = r.path.length - 1;
    const steps = r.path.map((c, k) => {
      let cap = k === 0 ? `Start in <b>${m.start}</b>, head on the first symbol of <code>${input || 'ε'}</code>.`
        : `<span class="muted">move ${k}</span> in <b>${r.path[k - 1].q}</b>: ${ruleText(c.rule)}, go to <b>${c.q}</b>.`;
      if (k === last) {
        if (r.status === 'accept') cap += ` <b class="good">HALT</b> in the accepting state <b>${c.q}</b>. Tape: <code>${r.tape || 'empty'}</code>`;
        else if (r.status === 'reject') cap += ` <b class="bad">REJECT</b>: in <b>${c.q}</b> reading <code>${TM.symAt(c, m.blank)}</code> there is no arrow, so the machine halts and rejects.`;
        else cap += ` <b class="bad">Still running</b> after ${last} moves (cut off here): this machine may be looping.`;
        if (!m.det && r.status === 'accept') cap += ` <span class="muted">(accepting branch, found after exploring ${r.nodes} configurations)</span>`;
      }
      return { html: tapeHtml(m, c, win, r.path[k - 1]) + (o.fig ? FA.svg(m, { hl: [c.q] }) : ''), cap };
    });
    return stepper(sel, steps, { interval: o.interval || 900 });
  };
  // 2. tryTM(sel, tm, {alpha, examples, kind}): type any input, see the final tape
  window.tryTM = function tryTM(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), alpha = [...(o.alpha || TM.alphabet(m).filter(a => !/[A-Z]/.test(a)).join(''))];
    h.classList.add('try');
    h.innerHTML = `<div class="try-in"><label>Type the tape (symbols ${alpha.join(' ')})<br><input type="text" autocomplete="off" spellcheck="false"></label> <button type="button" class="go">Run</button>` +
      (o.examples || []).map(s => `<button type="button" class="chip" data-s="${s}">${s || 'ε'}</button>`).join('') +
      `</div><div class="try-fig">${FA.svg(m)}</div><div class="try-out" aria-live="polite">Type the tape and press Run. The head starts on the first symbol.</div><div class="try-steps"></div>`;
    const inp = h.querySelector('input'), out = h.querySelector('.try-out'), fig = h.querySelector('.try-fig'), st = h.querySelector('.try-steps');
    const go = () => {
      const w = inp.value.replace(/\s+/g, ''), bad = [...w].filter(c => !alpha.includes(c));
      st.innerHTML = '';
      if (bad.length) { out.innerHTML = `<span class="bad">Not allowed:</span> <code>${[...new Set(bad)].join(' ')}</code>. This machine expects only ${alpha.join(' ')}.`; return; }
      const r = TM.run(m, w), e = r.path[r.path.length - 1];
      fig.innerHTML = FA.svg(m, { hl: [e.q] });
      const verdict = r.status === 'accept' ? `<b class="good">${o.kind === 'compute' ? 'HALT' : 'ACCEPT'}</b>` : r.status === 'reject' ? '<b class="bad">REJECT</b>' : '<b class="bad">LOOP?</b> (cut off)';
      out.innerHTML = `<div class="path"><code>${w || 'ε'}</code> → <code>${r.tape || 'blank tape'}</code></div>${verdict} <span class="muted">in ${r.path.length - 1} moves, last state <b>${e.q}</b>.</span> <button type="button" class="chip stp">Step through it</button>`;
      out.querySelector('.stp').addEventListener('click', () => { st.innerHTML = '<div class="tm-st"></div>'; window.tmTrace(st.firstChild, m, w, { interval: 500 }); });
    };
    h.querySelector('.go').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    h.querySelectorAll('.chip[data-s]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.s; go(); }));
    return h;
  };
  // 3. tmTable(sel, tm): the transition table (rows: states, columns: symbols read). A cell is "next state, write, move".
  window.tmTable = function tmTable(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), syms = [];
    Object.values(m.rules).flat().forEach(r => { if (!syms.includes(r.read)) syms.push(r.read); });
    const order = o.syms ? [...o.syms] : syms;
    const rows = m.states.filter(q => !m.accept.includes(q) && !m.reject.includes(q));
    h.innerHTML = `<div class="tbl"><table class="mat tm"><tr><th>state</th>${order.map(a => `<th>${a}</th>`).join('')}</tr>` + rows.map(q =>
      `<tr><th>${q === m.start ? '→ ' : ''}${q}</th>${order.map(a => { const r = (m.rules[q + '\u0000' + a] || [])[0]; return `<td>${r ? `${r.to}, ${r.w}, ${r.d}` : ''}</td>`; }).join('')}</tr>`).join('') +
      `</table></div><p class="muted tm-note">Cell = (next state, symbol written, move). Empty cell = no arrow, the machine halts and rejects. Accepting: ${m.accept.join(', ')}.</p>`;
    return h;
  };
  // 4. tmEncode(sel, tm): the binary code of the machine, one transition at a time
  window.tmEncode = function tmEncode(sel, spec, o = {}) {
    const h = host(sel), m = norm(spec), E = TM.encode(m), nm = k => ['', 'X₁=0', 'X₂=1', 'X₃=B'][k] || 'X' + k;
    h.innerHTML = `<div class="tbl"><table class="mat enc"><tr><th>transition</th><th>(i, j, k, l, m)</th><th>code 0<sup>i</sup>1 0<sup>j</sup>1 0<sup>k</sup>1 0<sup>l</sup>1 0<sup>m</sup></th></tr>` +
      E.rows.map(x => `<tr><td>δ(${x.r.from}, ${x.r.read === m.blank ? 'B' : x.r.read}) = (${x.r.to}, ${x.r.w === m.blank ? 'B' : x.r.w}, ${x.r.d})</td><td>${x.n.join(', ')}</td><td class="code">${x.code}</td></tr>`).join('') +
      `</table></div><p>Joined with <code>11</code>: <code class="code wrap">${E.code}</code> <span class="muted">(${E.code.length} bits)</span></p>`;
    return h;
  };
  // 5. enumBox(sel): w_i <-> i for the enumeration of binary strings
  window.enumBox = function enumBox(sel) {
    const h = host(sel);
    h.classList.add('try');
    h.innerHTML = `<div class="try-in"><label>i = <input type="number" min="1" value="13" class="ei" style="width:6em"></label> <label>or a binary string w <input type="text" class="ew" autocomplete="off" spellcheck="false" style="width:9em"></label></div>
      <div class="try-out"></div><div class="tbl"><table class="mat">${[0, 1].map(r => '<tr><th>i</th>' + Array.from({ length: 16 }, (_, k) => `<td>${r * 16 + k + 1}</td>`).join('') + '</tr><tr><th>w<sub>i</sub></th>' + Array.from({ length: 16 }, (_, k) => `<td>${TM.nth(r * 16 + k + 1) || 'ε'}</td>`).join('') + '</tr>').join('')}</table></div>`;
    const ei = h.querySelector('.ei'), ew = h.querySelector('.ew'), out = h.querySelector('.try-out');
    const fromI = () => { const i = Math.max(1, Math.floor(+ei.value || 1)); out.innerHTML = `1 followed by w<sub>${i}</sub> is ${i} in binary: <code>${i.toString(2)}</code>, so w<sub>${i}</sub> = <b><code>${TM.nth(i) || 'ε'}</code></b>.`; };
    const fromW = () => { const w = ew.value.replace(/[^01]/g, ''); ew.value = w; if (w.length > 40) return; const i = TM.indexOf(w); out.innerHTML = `Put a 1 in front: <code>1${w}</code> = ${i} in binary, so <b>${w || 'ε'} = w<sub>${i}</sub></b>.`; ei.value = i; };
    ei.addEventListener('input', () => { ew.value = ''; fromI(); }); ew.addEventListener('input', fromW); fromI();
    return h;
  };
  // 6. diagTable(sel, {n}): the diagonal argument. Click cells to change the table; the last row is the diagonal flipped.
  window.diagTable = function diagTable(sel, o = {}) {
    const h = host(sel), n = o.n || 6, g = o.grid || [[0, 1, 1, 0, 1, 0], [1, 1, 0, 0, 1, 1], [0, 0, 1, 1, 0, 1], [0, 1, 0, 1, 1, 0], [1, 0, 0, 1, 0, 1], [1, 1, 1, 0, 0, 0]];
    h.classList.add('diag');
    const draw = () => {
      const flip = g.map((r, i) => 1 - r[i]);
      h.innerHTML = `<div class="tbl"><table class="mat dg"><tr><th></th>${g[0].map((_, j) => `<th>w<sub>${j + 1}</sub></th>`).join('')}<th>…</th></tr>` +
        g.map((r, i) => `<tr><th>L(M<sub>${i + 1}</sub>) ∋ w<sub>j</sub>?</th>${r.map((v, j) => `<td class="${i === j ? 'dgn' : ''}" data-i="${i}" data-j="${j}">${v}</td>`).join('')}<td>…</td></tr>`).join('') +
        `<tr class="dgr"><th>L<sub>d</sub> (flip the diagonal)</th>${flip.map(v => `<td>${v}</td>`).join('')}<td>…</td></tr></table></div>
        <p class="muted">Row <i>i</i> says which strings M<sub>i</sub> accepts. Click a cell to change it. The bottom row is the language L<sub>d</sub> = { w<sub>i</sub> : M<sub>i</sub> does not accept w<sub>i</sub> }: it takes each diagonal entry and flips it. Compare it with any row: it always differs from row <i>i</i> in column <i>i</i> (circled), so it equals no row.</p>`;
      h.querySelectorAll('td[data-i]').forEach(td => td.addEventListener('click', () => { const i = +td.dataset.i, j = +td.dataset.j; g[i][j] = 1 - g[i][j]; draw(); }));
    };
    draw(); return h;
  };
  // 7. classify(sel, items): decidable / RE but not decidable / not RE, with reasons after each answer
  window.classify = function classify(sel, items, nm) {
    const h = host(sel), names = nm || { d: 'Decidable', r: 'RE, not decidable', n: 'Not RE' };
    h.classList.add('try');
    let ok = 0, done = 0;
    h.innerHTML = items.map((it, i) => `<div class="cl-item" data-i="${i}"><div class="cl-q">${it.q}</div><div class="cl-b">${Object.keys(names).map(k => `<button type="button" data-k="${k}">${names[k]}</button>`).join('')}</div><div class="cl-a" hidden></div></div>`).join('') + '<div class="cl-score muted"></div>';
    h.addEventListener('click', e => {
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const box = b.closest('.cl-item'), it = items[+box.dataset.i], a = box.querySelector('.cl-a');
      if (!a.hidden) return;
      const right = b.dataset.k === it.a; done++; if (right) ok++;
      b.classList.add(right ? 'cl-ok' : 'cl-no');
      a.hidden = false; a.innerHTML = `${right ? '<b class="good">Right.</b>' : `<b class="bad">Not quite.</b> It is <b>${names[it.a]}</b>.`} ${it.why}`;
      h.querySelector('.cl-score').textContent = `${ok} of ${done} right so far (${items.length} questions).`;
    });
    return h;
  };

  // 8. cliqueRed(sel, clauses): 3SAT -> CLIQUE, drawn step by step
  window.cliqueRed = function cliqueRed(sel, clauses, o = {}) {
    const R = CX.clique(clauses), m = clauses.length, W = 560, H = m <= 2 ? 230 : 330;
    const ang = i => m === 2 ? Math.PI / 2 + i * Math.PI : 2 * Math.PI * i / m;
    const ctr = i => m === 1 ? [W / 2, H / 2] : [W / 2 - 195 * Math.sin(ang(i)) * (m === 2 ? 1 : 1.05), H / 2 - 100 * Math.cos(ang(i))];
    const pos = v => { const s = clauses[v.i].length, [gx, gy] = ctr(v.i); return [gx + (v.j - (s - 1) / 2) * 50, gy]; };
    const a = CX.sat(clauses), S = a ? clauses.map(c => { const l = c.find(l => l > 0 ? a[l] : !a[-l]); return R.V.find(v => v.i === clauses.indexOf(c) && v.l === l).id; }) : null;
    const draw = (edges, hl) => {
      let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px" role="img" aria-label="clique graph">`;
      clauses.forEach((c, i) => { const [x, y] = ctr(i); s += `<rect x="${x - c.length * 25 - 4}" y="${y - 30}" width="${c.length * 50 + 8}" height="60" rx="10" fill="none" stroke="var(--muted)" stroke-dasharray="4 3"/><text x="${x}" y="${y - 36}" text-anchor="middle" font-size="12" fill="var(--muted)">clause ${i + 1}</text>`; });
      if (edges) R.E.forEach(([p, q]) => { const [x1, y1] = pos(R.V[p]), [x2, y2] = pos(R.V[q]), on = hl && hl.includes(p) && hl.includes(q); if (!on) s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--muted)" stroke-opacity="${hl ? .15 : .5}"/>`; });
      if (hl) R.E.forEach(([p, q]) => { if (hl.includes(p) && hl.includes(q)) { const [x1, y1] = pos(R.V[p]), [x2, y2] = pos(R.V[q]); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--accent)" stroke-width="3.5"/>`; } });
      R.V.forEach(v => { const [x, y] = pos(v), on = hl && hl.includes(v.id); s += `<circle cx="${x}" cy="${y}" r="19" fill="${on ? 'var(--cell-hl)' : 'var(--bg)'}" stroke="${on ? 'var(--accent)' : 'var(--fg)'}" stroke-width="2"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="13" fill="var(--fg)">${CX.lit(v.l)}</text>`; });
      return s + '</svg>';
    };
    const f = CX.fmtQ([], clauses), bad = R.V.length * (R.V.length - 1) / 2;
    const steps = [
      { html: draw(false), cap: `<b>Step 1 · one vertex per literal occurrence.</b> φ = ${f}. Each clause gets a box, one vertex per literal in it: ${R.V.length} vertices. The clique we want has k = <b>${m}</b> vertices (one per clause).` },
      { html: draw(true), cap: `<b>Step 2 · join two vertices unless they are in the same clause or contradict each other</b> (x and ¬x). No edge inside a box, so a clique can take at most one vertex per clause. No edge between x and ¬x, so a clique never says both. ${R.E.length} edges drawn.` },
      { html: draw(true, S || []), cap: S ? `<b>Step 3 · satisfying assignment ⇒ clique.</b> Assignment ${CX.vars(clauses).map(v => 'x' + v + '=' + +a[v]).join(', ')} makes φ true. Pick one true literal from each clause (highlighted): they are in different clauses and cannot contradict, so every pair is joined. That is a ${m}-clique.` : `<b>Step 3 · no satisfying assignment, so no ${m}-clique.</b> φ is unsatisfiable. Any ${m} vertices from different clauses contain a contradicting pair, which has no edge, so no ${m}-clique exists.` },
      { html: draw(true, S || []), cap: `<b>Step 4 · the other direction.</b> A ${m}-clique has one vertex per clause (no edges inside a box). Set each chosen literal true: no contradictions, so this is a consistent assignment, and every clause has a true literal. So <b>φ satisfiable ⇔ G has a ${m}-clique</b>, and G is built in polynomial time (at most (3m)² edge tests).` },
    ];
    return stepper(sel, steps, { interval: 5200 });
  };

  // 9. graphPick(sel, {pos, edges}): click vertices to build a certificate S; the checker verifies it
  window.graphPick = function graphPick(sel, g) {
    const h = host(sel), n = g.pos.length, S = new Set(), nm = v => 'abcdefgh'[v];
    h.classList.add('try');
    h.innerHTML = `<div class="try-fig"></div><div class="try-out" aria-live="polite"></div>`;
    const fig = h.querySelector('.try-fig'), out = h.querySelector('.try-out');
    const draw = () => {
      let s = `<svg viewBox="0 0 360 240" style="width:100%;max-width:360px" role="img" aria-label="graph">`;
      g.edges.forEach(([a, b]) => s += `<line x1="${g.pos[a][0]}" y1="${g.pos[a][1]}" x2="${g.pos[b][0]}" y2="${g.pos[b][1]}" stroke="var(--fg)" stroke-width="2"/>`);
      g.pos.forEach(([x, y], v) => s += `<g class="pv" data-v="${v}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="20" fill="${S.has(v) ? 'var(--cell-hl)' : 'var(--bg)'}" stroke="${S.has(v) ? 'var(--accent)' : 'var(--fg)'}" stroke-width="${S.has(v) ? 4 : 2}"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15" fill="var(--fg)">${nm(v)}</text></g>`);
      fig.innerHTML = s + '</svg>';
      const L = [...S].sort(), rest = [...Array(n).keys()].filter(v => !S.has(v)), yn = b => b ? '<b class="good">yes</b>' : '<b class="bad">no</b>';
      out.innerHTML = `Certificate S = {${L.map(nm).join(', ')}}, |S| = ${L.length}. <br>Is S a <b>clique</b> (every pair joined)? ${yn(CX.isClique(g.edges, L))} (checked ${L.length * (L.length - 1) / 2} pairs).<br>Is S an <b>independent set</b> (no pair joined)? ${yn(CX.isIndep(g.edges, L))}<br>Is V − S = {${rest.map(nm).join(', ')}} a <b>vertex cover</b> (every edge touches it)? ${yn(CX.isCover(g.edges, rest))}<br><span class="muted">Click vertices to change S. Notice the last two answers always agree: S is independent exactly when V − S is a vertex cover.</span>`;
      fig.querySelectorAll('.pv').forEach(el => el.addEventListener('click', () => { const v = +el.dataset.v; S.has(v) ? S.delete(v) : S.add(v); draw(); }));
    };
    draw(); return h;
  };

  // 10. tableau(sel, rows): Cook-Levin tableau; click a cell in row 2 or below to see the 2x3 window that fixes it
  window.tableau = function tableau(sel, rows) {
    const h = host(sel); h.classList.add('try');
    h.innerHTML = `<div class="tbl"><table class="mat tab">${rows.map((r, i) => `<tr><th>row ${i + 1}</th>${r.map((c, j) => `<td data-i="${i}" data-j="${j}">${c}</td>`).join('')}</tr>`).join('')}</table></div><div class="try-out">Click any cell below row 1. The three cells above it (the window) are all the machine needs to know what the cell below must hold.</div>`;
    const out = h.querySelector('.try-out');
    h.querySelectorAll('td').forEach(td => td.addEventListener('click', () => {
      const i = +td.dataset.i, j = +td.dataset.j; if (!i) return;
      h.querySelectorAll('td').forEach(t => t.classList.remove('w'));
      for (let jj = Math.max(0, j - 1); jj <= Math.min(rows[0].length - 1, j + 1); jj++) { h.querySelector(`td[data-i="${i - 1}"][data-j="${jj}"]`).classList.add('w'); }
      td.classList.add('w');
      out.innerHTML = `Window: top <code>${[j - 1, j, j + 1].filter(x => x >= 0 && x < rows[0].length).map(x => rows[i - 1][x]).join(' ')}</code> gives bottom-middle <code>${rows[i][j]}</code>. Cook writes one small formula per window: "if the top three cells look like this, the bottom cell is one of these". A cell far from the head has no state in its window, so it just copies.`;
    }));
    return h;
  };

  // 11. qbfBox(sel, list): evaluate a quantified Boolean formula by the recursion a polynomial-space machine uses
  window.qbfBox = function qbfBox(sel, list) {
    const h = host(sel); h.classList.add('try');
    h.innerHTML = `<div class="try-in">${list.map((q, i) => `<button type="button" class="chip" data-i="${i}">${CX.fmtQ(q.prefix, q.clauses)}</button>`).join(' ')}</div><div class="try-out"></div>`;
    const out = h.querySelector('.try-out');
    const show = i => {
      const q = list[i], r = CX.qbf(q.prefix, q.clauses);
      out.innerHTML = `<b>${CX.fmtQ(q.prefix, q.clauses)}</b> is <b class="${r.val ? 'good' : 'bad'}">${r.val ? 'TRUE' : 'FALSE'}</b>. Recursion depth = ${q.prefix.length} variables, so only one assignment is stored at a time: polynomial space (the running time is exponential).<div class="tr-log">${r.lines.map(l => '  '.repeat(l.d) + l.t).join('\n')}</div>`;
    };
    h.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => show(+b.dataset.i))); show(0);
    return h;
  };

  // 12. savitchBox(sel, {n, edges, a, b}): run Savitch's recursion for m = 1, 2, 4, 8, ...; calls grow, stack depth stays log m
  window.savitchBox = function savitchBox(sel, g) {
    const h = host(sel); h.classList.add('try');
    h.innerHTML = `<div class="try-in">Moves allowed m: ${[1, 2, 4, 8, 16].map(m => `<button type="button" class="chip" data-m="${m}">${m}</button>`).join(' ')}</div><div class="try-out"></div>`;
    const out = h.querySelector('.try-out');
    const show = m => {
      const r = CX.reach(g.n, g.edges, g.a, g.b, m);
      out.innerHTML = `Can ${g.a} reach ${g.b} in at most <b>${m}</b> moves? <b class="${r.ok ? 'good' : 'bad'}">${r.ok ? 'yes' : 'no'}</b>. Total calls: <b>${r.calls}</b>. Deepest stack: <b>${r.depth}</b> frames (= log₂ ${m} + 1). Each frame holds (x, y, m): one configuration pair, polynomial space.<div class="tr-log">${r.log.slice(0, 90).map(l => '  '.repeat(l.d - 1) + l.t).join('\n')}${r.log.length > 90 ? '\n… (' + (r.log.length - 90) + ' more lines)' : ''}</div>`;
    };
    h.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => show(+b.dataset.m))); show(4);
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
