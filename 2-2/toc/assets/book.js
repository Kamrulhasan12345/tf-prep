// Web book shell (table of contents + prev/next) for CSE 211.
// BOOK.parts is the table of contents: [file, title, tag]. Add every chapter here.
const BOOK = {
  // [file, title, tag]. Planned chapters that are not written yet go in a part with soon: true;
  // they show in the contents as plain text, not links. Move a chapter out of a soon part once its file exists.
  parts: [
    { group: 'Start here' },
    { title: 'Course', chapters: [['index.html', 'Course map and past questions', 'start']] },
    { group: 'Hakim sir · regular languages and CFGs (Section A 2022-24, B 2024-25)' },
    { title: 'Warm-up', soon: true, chapters: [
      ['hakim/01-languages-and-short-answers.html', 'Languages, three areas, short theory answers', 'L1-2'] ] },
    { title: 'Finite automata', soon: true, chapters: [
      ['hakim/02-dfa-design.html', 'DFA design: states as memory', 'L3'],
      ['hakim/03-nfa-design-conversion.html', 'NFA design and NFA to DFA', 'L4'] ] },
    { title: 'Regular expressions and closure', soon: true, chapters: [
      ['hakim/04-regular-expressions.html', 'Regular expressions both ways (Thompson, GNFA)', 'L5'],
      ['hakim/05-closure-proofs.html', 'Closure properties and their proofs', 'L5'] ] },
    { title: 'Non-regular', soon: true, chapters: [
      ['hakim/06-pumping-lemma-regular.html', 'Pumping lemma for regular languages', 'L6'] ] },
    { title: 'Context-free grammars', soon: true, chapters: [
      ['hakim/07-cfg-ambiguity.html', 'CFG design, parse trees, ambiguity', 'L7'],
      ['hakim/08-pumping-lemma-cfl.html', 'Pumping lemma for CFLs', 'L7'] ] },
    { group: 'Atif sir · PDA, TM, decidability, complexity (Section B 2022-24, A 2024-25)' },
    { title: 'Grammars and PDAs', soon: true, chapters: [
      ['atif/01-cnf-and-cyk.html', 'Simplify to CNF, run CYK', 'L2'],
      ['atif/02-pda-design.html', 'PDA design patterns', 'L3, Hakim L8'],
      ['atif/03-cfg-pda-dpda.html', 'CFG to PDA, PDA to CFG, DPDA', 'L3'] ] },
    { title: 'Turing machines', soon: true, chapters: [
      ['atif/04-tm-design.html', 'Turing machine design (binary operations)', 'L4'],
      ['atif/05-tm-models-and-encoding.html', 'TM variants, simulation, encoding', 'L5-6'] ] },
    { title: 'Decidability', soon: true, chapters: [
      ['atif/06-decidability-halting.html', 'RE, recursive, diagonalization, halting', 'L7'] ] },
    { title: 'Complexity', soon: true, chapters: [
      ['atif/07-np-and-cook.html', 'P, NP, NP-complete, Cook\'s theorem', 'L8'],
      ['atif/08-space-complexity.html', 'PSPACE, NPSPACE, Savitch', 'L9'] ] },
  ],
};
const $ = s => document.querySelector(s);

(function shell() {
  // the book root is wherever assets/book.js lives, so pages work from any sub-folder
  const rootURL = new URL('..', document.currentScript.src).href;
  const here = location.href.split(/[?#]/)[0].slice(rootURL.length);
  const root = rootURL;
  const flat = BOOK.parts.filter(p => !p.soon).flatMap(p => p.chapters || []);
  const idx = flat.findIndex(c => c[0] === here);

  const toc = () => {
    let h = `<a class="home" href="${root}index.html">CSE 211 Notes</a>`;
    for (const p of BOOK.parts) {
      if (p.group) { h += `<div class="group">${p.group}</div>`; continue; }
      const open = p.chapters.some(c => c[0] === here);
      h += `<details class="part-d"${open ? ' open' : ''}><summary class="part">${p.title}</summary>`;
      for (const [f, t, s] of p.chapters)
        if (p.soon) h += `<span class="soon">${t} <span class="slides">${s}</span></span>`; else
        h += `<a href="${root}${f}"${f === here ? ' class="here" aria-current="page"' : ''}>${t} <span class="slides">${s}</span></a>`;
      h += '</details>';
    }
    return h;
  };
  const main = document.querySelector('main');
  if (!main || document.body.dataset.noshell !== undefined) return;
  const shell = document.createElement('div');
  shell.className = 'shell';
  shell.innerHTML = `<nav class="toc" aria-label="Contents">${toc()}</nav><div class="content"></div>`;
  const content = shell.querySelector('.content');
  const m = document.createElement('details');
  m.className = 'mtoc';
  m.innerHTML = `<summary>Contents</summary><nav class="toc" aria-label="Contents">${toc()}</nav>`;
  document.body.prepend(m);
  main.replaceWith(shell);
  content.append(main);

  // sidebar: hide/show (button or the \\ key) and drag the right edge to resize; both remembered in this browser
  const nav = shell.querySelector('nav.toc'), KEY = 'cse211-sidebar';
  let st = { w: 280, off: false };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const tg = document.createElement('button'), grip = document.createElement('div');
  tg.type = 'button'; tg.className = 'toc-toggle';
  grip.className = 'toc-grip'; grip.title = 'Drag to resize the contents · double-click to reset';
  const apply = () => {
    shell.style.setProperty('--toc-w', st.w + 'px');
    shell.classList.toggle('toc-off', st.off);
    tg.textContent = st.off ? '☰' : '«';
    tg.title = (st.off ? 'Show contents' : 'Hide contents') + ' (shortcut: \\)';
    tg.setAttribute('aria-label', tg.title); tg.setAttribute('aria-expanded', String(!st.off));
  };
  const flip = () => { st.off = !st.off; save(); apply(); };
  tg.addEventListener('click', flip);
  grip.addEventListener('pointerdown', e => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add('drag');
    const move = ev => { st.w = Math.round(Math.max(180, Math.min(520, ev.clientX))); shell.style.setProperty('--toc-w', st.w + 'px'); };
    const up = () => { grip.classList.remove('drag'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); save(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up);
  });
  grip.addEventListener('dblclick', () => { st.w = 280; save(); apply(); });
  document.addEventListener('keydown', e => {
    if (e.key !== '\\' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    flip();
  });
  shell.prepend(tg); shell.append(grip); apply();
  const cur = nav.querySelector('a.here'); // keep the open chapter in view inside the sidebar
  if (cur) nav.scrollTop = cur.offsetTop - nav.clientHeight / 3;

  if (idx >= 0) {
    const prev = flat[idx - 1], next = flat[idx + 1];
    const pg = document.createElement('div');
    pg.className = 'pager';
    pg.innerHTML = (prev ? `<a href="${root}${prev[0]}"><small>← Previous</small>${prev[1]}</a>` : '<span></span>') +
                   (next ? `<a class="next" href="${root}${next[0]}"><small>Next →</small>${next[1]}</a>` : '');
    main.append(pg);
  }
})();

// ---------- shared arrow markers (one copy per page, referenced by every SVG) ----------
(function markers() {
  const mk = (id, c) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--${c})"/></marker>`;
  const d = document.createElement('div');
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<svg width="0" height="0"><defs>${mk('ah', 'accent')}${mk('ahr', 'red')}${mk('m-fg', 'fg')}${mk('m-red', 'red')}${mk('m-acc', 'accent')}${mk('m-grn', 'green')}</defs></svg>`;
  document.body.prepend(d);
})();

// ---------- step-through animation player ----------
// steps: [{html, cap}] (html may be a function). Frames are stacked in one grid cell so the
// figure keeps the height of its tallest frame and frames cross-fade.
function stepper(sel, steps, { interval = 1900 } = {}) {
  const host = typeof sel === 'string' ? $(sel) : sel;
  host.classList.add('stepper');
  host.innerHTML = `<div class="st-stage">${steps.map((s, i) =>
      `<div class="st-frame" data-i="${i}">${typeof s.html === 'function' ? s.html() : s.html}</div>`).join('')}</div>
    <div class="st-cap" aria-live="polite"></div>
    <div class="st-ctl">
      <button type="button" data-a="first" title="Back to the start">⏮</button>
      <button type="button" data-a="prev">◀ Prev</button>
      <span class="st-count"></span>
      <button type="button" data-a="next">Next ▶</button>
      <button type="button" data-a="play">▶ Play</button>
    </div>`;
  const frames = host.querySelectorAll('.st-frame'), cap = host.querySelector('.st-cap'),
        count = host.querySelector('.st-count'), btn = a => host.querySelector(`[data-a="${a}"]`);
  // ?step=N opens every animation on the page at step N (clamped)
  let i = Math.min(steps.length - 1, Math.max(0, (+new URLSearchParams(location.search).get('step') || 1) - 1)), timer = null;
  const show = () => {
    frames.forEach((f, k) => f.classList.toggle('on', k === i));
    cap.innerHTML = steps[i].cap || '';
    count.textContent = `Step ${i + 1} of ${steps.length}`;
    btn('prev').disabled = btn('first').disabled = i === 0;
    btn('next').disabled = i === steps.length - 1;
  };
  const stop = () => { clearInterval(timer); timer = null; btn('play').textContent = '▶ Play'; };
  host.querySelector('.st-ctl').addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'play') {
      if (timer) return stop();
      if (i === steps.length - 1) i = 0;
      btn('play').textContent = '⏸ Pause';
      timer = setInterval(() => { if (i < steps.length - 1) { i++; show(); } else stop(); }, interval);
    } else {
      stop();
      if (a === 'next' && i < steps.length - 1) i++;
      if (a === 'prev' && i > 0) i--;
      if (a === 'first') i = 0;
    }
    show();
  });
  host.tabIndex = 0;
  host.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') btn('next').click();
    if (e.key === 'ArrowLeft') btn('prev').click();
  });
  show();
  return host;
}


