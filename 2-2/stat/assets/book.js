// Web book shell (table of contents + prev/next) for MATH 243.
// BOOK.parts is the table of contents: [file, title, tag]. Add every chapter here.
const BOOK = {
  // [file, title, tag]. Planned chapters that are not written yet go in a part with soon: true;
  // they show in the contents as plain text, not links. Move a chapter out of a soon part once its file exists.
  parts: [
    { group: 'Start here' },
    { title: 'Course', chapters: [['index.html', 'Course map and past questions', 'start'], ['start/01-redo.html', 'Redo list', 'plan'], ['last-night.html', 'Last-night sheet', 'plan']] },
    { group: 'The book' },
    { title: "Part I \u00b7 Describing data", chapters: [
      ["ch/01-data-sampling-tables-and-graphs.html", "Data, sampling, tables and graphs", "descriptive"],
      ["ch/02-mean-median-mode-s-d.html", "Mean, median, mode, s.d., variance, CV", "descriptive"],
      ["ch/03-moments-skewness-kurtosis.html", "Moments, skewness, kurtosis", "descriptive"] ] },
    { title: "Part II \u00b7 Probability", chapters: [
      ["ch/04-events-counting-odds-laws-of.html", "Events, counting, odds, laws of probability", "probability"],
      ["ch/05-conditional-probability-total-probability-bayes.html", "Conditional probability, total probability, Bayes", "probability"] ] },
    { title: "Part III \u00b7 Random variables", chapters: [
      ["ch/06-pmf-pdf-cdf.html", "PMF, PDF, CDF: find k, find probabilities", "random vars"],
      ["ch/07-joint-marginal-conditional-independence.html", "Joint, marginal, conditional, independence", "random vars"],
      ["ch/08-expectation-variance-covariance-chebyshev.html", "Expectation, variance, covariance, Chebyshev", "random vars"] ] },
    { title: "Part IV \u00b7 Named distributions", chapters: [
      ["ch/09-binomial-poisson-hypergeometric-multinomial.html", "Binomial, Poisson, hypergeometric, multinomial", "discrete"],
      ["ch/10-normal-and-exponential.html", "Normal and exponential", "continuous"] ] },
    { title: "Part V \u00b7 Inference", chapters: [
      ["ch/11-sampling-distributions-clt-t-chi.html", "Sampling distributions, CLT, t, chi-square, F", "inference"],
      ["ch/12-hypothesis-testing.html", "Hypothesis testing: z-test, t-test, confidence intervals", "inference"] ] },
    { title: "Part V \u00b7 Inference (coming)", soon: true, chapters: [
      ["ch/13-proportion-tests-and-chi-square.html", "Proportion tests and chi-square tests", "inference"],
      ["ch/14-one-way-and-two-way.html", "One-way and two-way ANOVA", "inference"] ] },
    { title: "Part VI \u00b7 Relationships", soon: true, chapters: [
      ["ch/15-correlation-rank-correlation-regression-r.html", "Correlation, rank correlation, regression, R squared", "regression"] ] },
    { title: "Extra \u00b7 Information theory (not on the TF)", chapters: [
      ["ch/x1-logs-convexity-jensen.html", "Logs, convexity, Jensen", "extra"],
      ["ch/x2-information-entropy-cross-entropy.html", "Information, entropy, cross-entropy", "extra"],
      ["ch/x3-kl-divergence.html", "KL divergence", "extra"] ] },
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
    let h = `<a class="home" href="${root}index.html">MATH 243 Notes</a>`;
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
  const nav = shell.querySelector('nav.toc'), KEY = 'math243-sidebar';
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


