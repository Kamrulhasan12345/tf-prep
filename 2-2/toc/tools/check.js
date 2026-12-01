// Self-check for the CSE 211 engine: node 2-2/toc/tools/check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/toc.js'), 'utf8') + '\n;this.FA = FA; this.PL = PL;', ctx);
const FA = ctx.FA, PL = ctx.PL;
const acc = (spec, w) => FA.run(FA.mk(spec), w).ok;

// DFA: contains 11
const has11 = { start: 'A', accept: 'C', t: 'A -0-> A; A -1-> B; B -0-> A; B -1-> C; C -0,1-> C' };
for (const [w, ok] of [['', false], ['1', false], ['11', true], ['0110', true], ['10101', false], ['01011', true]]) assert.strictEqual(acc(has11, w), ok, 'has11 ' + w);

// DFA: neither aa nor bb (dead state)
const nn = { start: 'S', accept: 'S,A,B', t: 'S -a-> A; S -b-> B; A -a-> D; A -b-> B; B -a-> A; B -b-> D; D -a,b-> D' };
for (const [w, ok] of [['', true], ['abab', true], ['aa', false], ['abba', false], ['bab', true]]) assert.strictEqual(acc(nn, w), ok, 'nn ' + w);

// DFA: awa
const awa = { start: 'S', accept: 'Y', t: 'S -a-> P; S -b-> D; P -a-> Y; P -b-> X; X -a-> Y; X -b-> X; Y -a-> Y; Y -b-> X; D -a,b-> D' };
for (const [w, ok] of [['a', false], ['aa', true], ['aba', true], ['ab', false], ['baa', false], ['abbba', true]]) assert.strictEqual(acc(awa, w), ok, 'awa ' + w);

// eps-NFA from CT-1 Q2
const ct1 = { start: 'q0', accept: 'f', t: 'q0 -ε-> p; q0 -ε-> r; p -a-> p; p -b-> t; r -a-> t; r -b-> r; t -b-> f; t -ε-> u; u -a-> f' };
const m = FA.mk(ct1);
assert(m.isNFA);
assert.strictEqual(FA.closure(m, ['q0']).join(), 'q0,p,r');
for (const [w, ok] of [['ab', true], ['aba', true], ['bba', false], ['baa', true], ['', false]]) assert.strictEqual(FA.run(m, w).ok, ok, 'ct1 ' + w);

// NFA, second symbol from the right is 1: 3 NFA states -> 4 DFA states
const sec = { start: 'q0', accept: 'q2', t: 'q0 -0,1-> q0; q0 -1-> q1; q1 -0,1-> q2' };
assert(acc(sec, '0110') && acc(sec, '10') && !acc(sec, '01') && !acc(sec, '1'));
assert.strictEqual(FA.subset(FA.mk(sec)).rows.length, 4);

// 21-22 Q3(c): start q1, accept q2, answer has 4 DFA states A,B,C and the empty set
const q3c = { states: 'q1,q2,q3', start: 'q1', accept: 'q2', t: 'q1 -a-> q3; q1 -ε-> q2; q2 -a-> q1; q3 -a-> q2; q3 -b-> q2,q3'.replace('q3 -b-> q2,q3', 'q3 -b-> q2; q3 -b-> q3') };
const s = FA.subset(FA.mk(q3c)), names = s.rows.map(r => r.set.join(','));
assert.strictEqual(names.join('|'), 'q1,q2|q1,q2,q3||q2,q3');
assert.strictEqual(s.rows.map(r => r.acc).join(), 'true,true,false,true');

// k-th symbol from the right is 1 needs 2^k DFA states
for (const k of [2, 3, 4]) {
  const t = `q0 -0,1-> q0; q0 -1-> q1; ` + Array.from({ length: k - 1 }, (_, i) => `q${i + 1} -0,1-> q${i + 2}`).join('; ');
  assert.strictEqual(FA.subset(FA.mk({ start: 'q0', accept: 'q' + k, t })).rows.length, 2 ** k, 'k=' + k);
}

// the toDFA machine accepts exactly what the NFA accepts
const dfa = FA.toDFA(FA.mk(ct1)), n1 = FA.mk(ct1);
for (let len = 0; len <= 6; len++) for (let i = 0; i < 2 ** len; i++) {
  const w = i.toString(2).padStart(len, '0').replace(/0/g, 'a').replace(/1/g, 'b').slice(0, len);
  assert.strictEqual(FA.run(dfa, w).ok, FA.run(n1, w).ok, 'toDFA ' + w);
}

// drawing returns a string with the right number of circles
const sv = FA.svg(FA.mk(nn));
assert(/^<svg/.test(sv) && (sv.match(/<circle class="nd"/g) || []).length === 4 && (sv.match(/nd2/g) || []).length === 3);

// chapter 3 machines against brute-force predicates
const bits = n => Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, '0'));
const all = []; for (let n = 0; n <= 9; n++) all.push(...bits(n).map(w => n ? w : ''));
const par = FA.mk({ states: 'E,O,GE,GO,TE,TO', start: 'E', accept: 'TE', t: 'E -0,1-> O; O -0,1-> E; E -1-> GE; O -1-> GO; GE -0-> TE; GO -0-> TO; TE -0,1-> TO; TO -0,1-> TE' });
const two = FA.mk({ states: 's,a0,a1,a2,b0,b1,b2', start: 's', accept: 'a2,b2', t: 's -ε-> a0; s -ε-> b0; a0 -1-> a0; a0 -0-> a1; a1 -1-> a1; a1 -0-> a2; a2 -0,1-> a2; b0 -0-> b0; b0 -1-> b1; b1 -0-> b1; b1 -1-> b2; b2 -0-> b2' });
const diff = FA.mk({ states: 's,A,B,A2,B2,F', start: 's', accept: 'F', t: 's -0-> A; s -1-> A2; A -0,1-> B; B -0,1-> A; B -1-> F; A2 -0,1-> B2; B2 -0,1-> A2; B2 -0-> F' });
const mult4 = FA.mk({ states: 's,a,b1,b2,b3,b4,f', start: 's', accept: 'f', t: 's -0,1-> s; s -0-> a; a -0,1-> b1; b1 -0,1-> b2; b2 -0,1-> b3; b3 -0,1-> b4; b4 -0,1-> b1; b4 -0-> f; f -0,1-> f' });
const sf = FA.mk({ states: 'q0,q1,q2,q3', start: 'q0', accept: 'q3', t: 'q0 -0,1-> q0; q0 -1-> q1; q1 -0,1-> q2; q2 -0,1-> q3' });
const cnt = (w, c) => [...w].filter(x => x === c).length;
for (const w of all) {
  assert.strictEqual(FA.run(par, w).ok, w.length % 2 === 0 && w.includes('10'), 'par ' + w);
  assert.strictEqual(FA.run(two, w).ok, cnt(w, '0') >= 2 || cnt(w, '1') === 2, 'two ' + w);
  assert.strictEqual(FA.run(diff, w).ok, w.length % 2 === 1 && w[0] !== w[w.length - 1], 'diff ' + w);
  let m4 = false; for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) if (w[i] === '0' && w[j] === '0' && (j - i - 1) % 4 === 0 && j - i - 1 > 0) m4 = true;
  assert.strictEqual(FA.run(mult4, w).ok, m4, 'mult4 ' + w);
  assert.strictEqual(FA.run(sf, w).ok, w.length >= 3 && w[w.length - 3] === '1', 'sf ' + w);
}
// chapter 2 DFAs
const run2 = (spec, f) => { const m = FA.mk(spec); for (const w of all) assert.strictEqual(FA.run(m, w).ok, f(w), JSON.stringify(spec.start) + ' ' + w); };
run2({ start: 'S', accept: 'S,Z', t: 'S -0-> Z; S -1-> D; Z -0-> Z; Z -1-> P; P -0-> Z; P -1-> D; D -0,1-> D' }, w => [...w].every((c, i) => c !== '1' || (i > 0 && w[i - 1] === '0' && i < w.length - 1 && w[i + 1] === '0')));
{ const m = FA.mk({ start: 'S', accept: 'A1,A2,B', t: 'S -a-> A1; S -b-> D; A1 -a-> A2; A1 -b-> B; A2 -a-> A2; A2 -b-> D; B -a-> A1; B -b-> B; D -a,b-> D' }); for (const w0 of all) { const w = w0.replace(/0/g, 'a').replace(/1/g, 'b'); assert.strictEqual(FA.run(m, w).ok, w[0] === 'a' && !w.includes('aab'), 'aab ' + w); } }
run2({ start: 'S', accept: 'S,Z1', t: 'S -1-> S; S -0-> Z1; Z1 -0-> Z2; Z1 -1-> S; Z2 -0-> Z1; Z2 -1-> D; D -0,1-> D' }, w => !(w.match(/0+/g) || []).some(r => r.length % 2 === 0));
run2({ start: '111', accept: '000,001,010,011', t: ['000','001','010','011','100','101','110','111'].map(s => [0, 1].map(c => `${s} -${c}-> ${s.slice(1) + c}`).join('; ')).join('; ') }, w => w.length >= 3 && w[w.length - 3] === '0');


// ---------- chapters 4-6 ----------
const upTo = (alpha, n) => { let out = [''], lvl = ['']; for (let k = 0; k < n; k++) { lvl = lvl.flatMap(w => [...alpha].map(c => w + c)); out = out.concat(lvl); } return out; };
const A3 = upTo('abc', 7), B2 = upTo('01', 9), AB = upTo('ab', 9);

// regex parser / printer / Thompson construction against JS RegExp
for (const [src, show] of [['(ab ∪ a)*', '(ab∪a)*'], ['ab*c ∪ ac', 'ab*c∪ac'], ['(0∪1)*1(0∪1)', '(0∪1)*1(0∪1)'], ['a+b*', 'a∪b*'], ['((a*b*)*)', '(a*b*)*']]) assert.strictEqual(FA.showRx(FA.parseRx(src)), show, 'show ' + src);
for (const src of ['(ab ∪ a)*', '(ab*c ∪ ac)*', '((00)*(11) ∪ 01)*', '(ε∪1)(00*1)*0*', 'a*b*∪(ab)*', '∅*', 'a∅', 'ε', '(a∪b)*abb', 'a(b∪c)*']) {
  const T = FA.thompson(src), m = FA.mk(T.spec), re = new RegExp('^' + FA.rxToJS(T.ast) + '$'), words = /[01]/.test(src) ? B2 : A3;
  for (const w of words) assert.strictEqual(FA.run(m, w).ok, re.test(w), 'thompson ' + src + ' on ' + w);
  assert.strictEqual(T.steps.length >= 1, true);
}
assert.strictEqual(FA.thompson('(ab*c ∪ ac)*').spec.states.split(',').length, 13);

// GNFA ripping against the machines it came from (any order gives an equal language)
const toRe = r => new RegExp('^(?:' + (r === '∅' ? '(?!)' : r.replace(/ε/g, '(?:)').replace(/∪/g, '|')) + ')$');
const evenOnes = { start: 'E', accept: 'E', t: 'E -0-> E; E -1-> O; O -0-> O; O -1-> E' };
const no11 = { start: 'A', accept: 'A,B', t: 'A -0-> A; A -1-> B; B -0-> A; B -1-> D; D -0,1-> D' };
const endsOne = { start: 'P', accept: 'Q', t: 'P -0-> P; P -1-> Q; Q -0-> P; Q -1-> Q' };
for (const [spec, orders, words] of [[evenOnes, [['O', 'E'], ['E', 'O']], B2], [no11, [['D', 'B', 'A'], ['B', 'A', 'D'], ['A', 'B', 'D']], B2], [endsOne, [['P', 'Q'], ['Q', 'P']], B2], [sec, [['q1', 'q2', 'q0'], ['q0', 'q1', 'q2']], B2]]) {
  for (const order of orders) {
    const m = FA.mk(spec), r = FA.rip(m, order), re = toRe(r.regex);
    for (const w of words) assert.strictEqual(re.test(w), FA.run(m, w).ok, r.regex + ' rip ' + order + ' on ' + w);
  }
}
assert.strictEqual(FA.rip(FA.mk(evenOnes), ['O', 'E']).regex, '(0∪10*1)*');
assert.strictEqual(FA.rip(FA.mk(no11), ['D', 'B', 'A']).regex, '(0∪10)*(ε∪1)');
{ const r = FA.rip(FA.mk(ct1), ['u', 't', 'p', 'r', 'q0', 'f']), re = toRe(r.regex), m1 = FA.mk(ct1); for (const w of AB) assert.strictEqual(re.test(w), FA.run(m1, w).ok, 'rip eps-NFA ' + w); }
assert.strictEqual(FA.rip(FA.mk({ start: 'x', accept: '', t: 'x -a-> x' }), ['x']).regex, '∅');

// closure constructions against brute force
const mem = m => w => FA.run(m, w).ok;
const L1 = FA.mk({ start: 'p', accept: 'q', t: 'p -a-> q; q -b-> p' });             // (ab)*a
const L2 = FA.mk({ start: 'r', accept: 'r', t: 'r -a-> s; s -a-> r; s -b-> s; r -b-> r' }); // even number of a's
const ab = upTo('ab', 8);
{
  const f1 = mem(L1), f2 = mem(L2), u = mem(FA.union(L1, L2)), c = mem(FA.concat(L1, L2)), st = mem(FA.star(L1)), rv = mem(FA.reverse(L1));
  const splitAny = (w, f, g) => { for (let i = 0; i <= w.length; i++) if (f(w.slice(0, i)) && g(w.slice(i))) return true; return false; };
  const starOf = f => { const memo = {}; const g = w => w in memo ? memo[w] : (memo[w] = w === '' || (() => { for (let i = 1; i <= w.length; i++) if (f(w.slice(0, i)) && g(w.slice(i))) return true; return false; })()); return g; };
  const s1 = starOf(f1);
  for (const w of ab) {
    assert.strictEqual(u(w), f1(w) || f2(w), 'union ' + w);
    assert.strictEqual(c(w), splitAny(w, f1, f2), 'concat ' + w);
    assert.strictEqual(st(w), s1(w), 'star ' + w);
    assert.strictEqual(rv(w), f1([...w].reverse().join('')), 'reverse ' + w);
  }
  // 2023-24 Q3(b) bug: old start made accepting, no new start. It wrongly accepts "ab".
  const bad = FA.mk({ start: 'p', accept: 'p,q', t: 'p -a-> q; q -b-> p' });
  assert(mem(bad)('ab') && !s1('ab') && !mem(FA.star(L1))('ab'));
}
// complement: swap works on complete DFAs, fails on a DFA with a missing arrow and on an NFA
assert(FA.isDFA(L2) && !FA.isDFA(L1));
{ const c = mem(FA.complement(L2)); for (const w of ab) assert.strictEqual(c(w), !mem(L2)(w), 'complement ' + w); }
{ const part = FA.mk({ start: 's', accept: 'x', t: 's -a-> x; x -a,b-> x' });       // starts with a, arrow s-b missing
  assert(!FA.isDFA(part)); assert.strictEqual(mem(FA.complement(part))('b'), false); } // "b" is not in L but the swapped machine rejects it too
{ const nfa = FA.mk({ start: 'q0', accept: 'q1', t: 'q0 -a-> q1; q0 -a-> q2' }), sw = FA.complement(nfa);
  assert(mem(nfa)('a') && mem(sw)('a')); }                                           // swap on an NFA still accepts "a"
// product
const D1 = L2, D2 = FA.mk({ start: 'X', accept: 'Y', t: 'X -a-> X; X -b-> Y; Y -a-> X; Y -b-> Y' }); // even a's ; ends in b
for (const [mode, f] of [['or', (x, y) => x || y], ['and', (x, y) => x && y], ['diff', (x, y) => x && !y]]) {
  const P = FA.product(D1, D2, mode); assert.strictEqual(P.states.length, 4);
  for (const w of ab) assert.strictEqual(FA.run(P, w).ok, f(mem(D1)(w), mem(D2)(w)), 'product ' + mode + ' ' + w);
}

// pumping-lemma game: every non-regular language loses to every legal split; the regular one has a survivor
for (const [k, L] of Object.entries(PL.langs)) for (let p = 2; p <= 7; p++) {
  const w = L.w(p); assert(w.length >= p && L.inL(w), k + ' w in L p=' + p);
  const sp = PL.splits(w, p), lost = sp.filter(([x, y]) => PL.breaker(L, w, x, y) >= 0).length;
  assert.strictEqual(lost === sp.length, !L.regular, 'game ' + k + ' p=' + p);
  assert(sp.every(([x, y]) => PL.legal(w, p, x, y)) && !PL.legal(w, p, 0, 0) && !PL.legal(w, p, p, 1));
}
assert.strictEqual(PL.pump('aabb', 1, 1, 3), 'aaaabb');
// the PL does not hold without |xy| <= p for "equal 0s and 1s": the split y = "01" in the middle always pumps
for (let p = 2; p <= 7; p++) { const w = PL.langs.eq.w(p); for (let i = 0; i <= 4; i++) assert(PL.langs.eq.inL(PL.pump(w, p - 1, 2, i))); }
// a^(n!): the next factorial is far from p!+k
{ const fact = n => n <= 1 ? 1 : n * fact(n - 1), isF = n => { for (let k = 1; fact(k) <= n; k++) if (fact(k) === n) return true; return false; };
  for (let p = 2; p <= 9; p++) for (let k = 1; k <= p; k++) assert(!isF(fact(p) + k), 'n! gap p=' + p + ' k=' + k); }
// 22-23 Q2(b): minimum pumping length is 12 for a^(2+3k) or b^(10+12k)
{ const inL = s => /^a*$/.test(s) ? s.length >= 2 && (s.length - 2) % 3 === 0 : /^b*$/.test(s) && s.length >= 10 && (s.length - 10) % 12 === 0;
  const isPL = p => { for (const c of 'ab') for (let n = p; n <= p + 40; n++) { const w = c.repeat(n); if (!inL(w)) continue;
    if (!PL.splits(w, p).some(([x, y]) => [0, 1, 2, 3, 4, 5].every(i => inL(PL.pump(w, x, y, i))))) return false; } return true; };
  assert.deepStrictEqual([3, 5, 9, 11, 12, 24].map(isPL), [false, false, false, false, true, true]); }

// ---------- regexes quoted in chapter 4 ----------
{
  const t = (src, f, words = AB) => { const re = new RegExp('^' + FA.rxToJS(FA.parseRx(src)) + '$'); for (const w of words) assert.strictEqual(re.test(w), f(w), src + ' on ' + w); };
  const aa = w => { let c = 0; for (let i = 0; i + 1 < w.length; i++) if (w[i] === 'a' && w[i + 1] === 'a') c++; return c; };
  // TF 2023-24 Q4(b): only B is right
  for (const [src, ok] of [['(b∪ab)*(ε∪a∪aa)(b∪ab)*', false], ['(b∪ab)*(ε∪a∪aa)(b∪ba)*', true], ['(b∪ab)*(ε∪a)(b∪ba)*', false], ['(b∪ba)*(ε∪a∪aa)(b∪ba)*', false]]) {
    const re = new RegExp('^' + FA.rxToJS(FA.parseRx(src)) + '$');
    const same = AB.every(w => re.test(w) === (aa(w) <= 1));
    assert.strictEqual(same, ok, 'Q4(b) ' + src);
  }
  t('b*(ab*ab*ab*)*', w => cnt(w, 'a') % 3 === 0);
  t('b*(a∪ε)b*(a∪ε)b*(a∪ε)b*', w => cnt(w, 'a') <= 3);
  t('(ε∪1)(01)*(ε∪0)', w => !/00|11/.test(w), B2);
  t('(ε∪1)(00*1)*0*', w => !w.includes('11'), B2);
  t('0*(10*10*)*', w => cnt(w, '1') % 2 === 0, B2);
  t('(0∪1)*00(0∪1)*11(0∪1)*∪(0∪1)*11(0∪1)*00(0∪1)*', w => { const a = w.indexOf('00'), b = w.indexOf('11'); if (a < 0 || b < 0) return false; return (a + 2 <= w.lastIndexOf('11')) || (b + 2 <= w.lastIndexOf('00')); }, B2);
  t('(a∪b)*', () => true); t('∅*∪a*∪b*∪(a∪b)*', () => true);
  // identities
  t('∅*', w => w === '');
  t('(a∪b)*', w => true); // (R*)* = R*
  assert(new RegExp('^' + FA.rxToJS(FA.parseRx('a*∪b*')) + '$').test('ab') === false && new RegExp('^' + FA.rxToJS(FA.parseRx('(a∪b)*')) + '$').test('ab'));
  t('1*(01*)*', () => true, B2);
}
console.log('toc check: all good');
