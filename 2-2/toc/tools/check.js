// Self-check for the CSE 211 engine: node 2-2/toc/tools/check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/toc.js'), 'utf8') + '\n;this.FA = FA; this.PL = PL; this.CF = CF; this.PDA = PDA; this.CP = CP; this.TM = TM; this.CX = CX;', ctx);
const FA = ctx.FA, PL = ctx.PL, CF = ctx.CF, PDA = ctx.PDA, CP = ctx.CP, TM = ctx.TM;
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

// ---------- Part II: context-free grammars, CNF, CYK ----------
const strs = (alpha, n) => { let cur = [''], out = ['']; for (let i = 0; i < n; i++) { cur = cur.flatMap(w => [...alpha].map(c => w + c)); out = out.concat(cur); } return out; };
// a grammar generates exactly the strings satisfying f (all strings over alpha up to length n); also via CYK on the CNF form
const gen = (src, alpha, n, f, name) => { const g = CF.parse(src), cg = CF.cnf(g); assert(CF.isCNF(cg.g), name + ' is CNF');
  for (const w of strs(alpha, n)) { assert.strictEqual(CF.cyk(cg.g, w).ok, f(w), name + ' on "' + w + '"'); assert.strictEqual(CF.trees(g, w) > 0, f(w), name + ' trees on "' + w + '"'); } };
const nest = (w, a, b) => { let d = 0; for (const c of w) { d += c === a ? 1 : c === b ? -1 : 0; if (d < 0) return false; } return d === 0; };
const abc = w => { const m = w.match(/^(a*)(b*)(c*)$/); return m ? [m[1].length, m[2].length, m[3].length] : null; };
// ch 7 designs (TF 2022-23 Q5, 2017-18 Q5, Jan 2020 Q5, 2024-25 Q10c/Q12c, 2021-22 Q2d, 2023-24 Q5, 2022-23 Q6)
gen('S -> (S)S | ε', '()', 10, w => nest(w, '(', ')'), 'balanced');
gen('S -> 0S1S | 1S0S | ε', '01', 10, w => cnt(w, '0') === cnt(w, '1'), 'equal 0/1');
gen('S -> SS | 0S1 | 1S0 | ε', '01', 10, w => cnt(w, '0') === cnt(w, '1'), 'equal 0/1 (SS)');
gen('S -> X1X1X1X; X -> 0X | 1X | ε', '01', 9, w => cnt(w, '1') >= 3, 'three 1s');
gen('S -> X0X1X | X1X0X; X -> 0X | 1X | ε', '01', 9, w => cnt(w, '0') >= 1 && cnt(w, '1') >= 1, 'a 0 and a 1');
gen('S -> aSc | bSc | cSa | cSb | SS | ε', 'abc', 7, w => cnt(w, 'a') + cnt(w, 'b') === cnt(w, 'c'), 'na+nb=nc (SS)');
gen('S -> aScS | bScS | cSaS | cSbS | ε', 'abc', 7, w => cnt(w, 'a') + cnt(w, 'b') === cnt(w, 'c'), 'na+nb=nc (unambiguous)');
gen('S -> aSc | aBc; B -> bB | b', 'abc', 7, w => { const t = abc(w); return !!t && t[0] === t[2] && t[0] >= 1 && t[1] >= 1; }, 'a^n b^m c^n');
gen('S -> P | Q; P -> XC; X -> aXb | ab; C -> cC | c; Q -> aQc | aBc; B -> bB | b', 'abc', 7, w => { const t = abc(w); return !!t && t.every(x => x >= 1) && (t[0] === t[1] || t[0] === t[2]); }, 'i=j or i=k');
gen('S -> P | Q | R; X -> aXb | ε; P -> aPc | T; T -> aTb | A; A -> aA | a; Q -> XBC; B -> bB | b; C -> cC | ε; R -> aRc | XD; D -> cD | c', 'abc', 8, w => { const t = abc(w); return !!t && t[0] !== t[1] + t[2]; }, 'i != j+k');
gen('S -> aS | aU; U -> aUb | ab', 'ab', 10, w => { const t = abc(w.replace(/b/g, 'c').replace(/^(a*)(c*)$/, 'a$1c$2')); const m = w.match(/^(a*)(b*)$/); return !!m && m[2].length >= 1 && m[1].length > m[2].length; }, 'a^m b^n m>n>=1');
gen('S -> P | Q; P -> XY; X -> aXb | ab; Y -> cYd | cd; Q -> aQd | aZd; Z -> bZc | bc', 'abcd', 6, w => { const m = w.match(/^(a*)(b*)(c*)(d*)$/); if (!m) return false; const [n1, n2, n3, n4] = m.slice(1).map(x => x.length); return (n1 === n2 && n3 === n4 && n1 >= 1 && n3 >= 1) || (n1 === n4 && n2 === n3 && n1 >= 1 && n2 >= 1); }, 'anbncmdm U anbmcmdn');
gen('S -> 0S0 | 1S1 | 0 | 1 | ε', '01', 10, w => w === [...w].reverse().join(''), 'palindromes');
gen('E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+*()', 5, w => { // layered expression grammar = a recursive-descent check
  let i = 0; const E = () => { if (!T()) return false; while (w[i] === '+') { i++; if (!T()) return false; } return true; };
  const T = () => { if (!F()) return false; while (w[i] === '*') { i++; if (!F()) return false; } return true; };
  const F = () => { if (w[i] === 'a') { i++; return true; } if (w[i] === '(') { i++; if (!E()) return false; if (w[i] !== ')') return false; i++; return true; } return false; };
  return E() && i === w.length; }, 'expressions');
// ambiguity: counts of parse trees
assert.strictEqual(CF.trees('E -> E+E | E*E | (E) | a', 'a+a*a'), 2);
assert.strictEqual(CF.trees('E -> E+E | E*E | (E) | a', 'a+a'), 1);
assert.strictEqual(CF.trees('E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+a*a'), 1);
assert.strictEqual(CF.trees('E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+a+a'), 1);
assert.strictEqual(CF.trees('S -> AB | C; A -> aAb | ab; B -> cB | c; C -> aCc | aDc; D -> bD | b', 'abc'), 2);
assert.strictEqual(CF.trees('S -> AB | C; A -> aAb | ab; B -> cB | c; C -> aCc | aDc; D -> bD | b', 'aabbcc'), 2);
assert.strictEqual(CF.trees('S -> AB | C; A -> aAb | ab; B -> cB | c; C -> aCc | aDc; D -> bD | b', 'aabbc'), 1);
assert(CF.trees('S -> aS | aSbS | ε', 'aab') >= 2);
assert.strictEqual(CF.trees('S -> P | Q; P -> XC; X -> aXb | ab; C -> cC | c; Q -> aQc | aBc; B -> bB | b', 'aabbcc'), 2);
assert.strictEqual(CF.trees('S -> P | Q; P -> XC; X -> aXb | ab; C -> cC | c; Q -> aQc | aBc; B -> bB | b', 'aabcc'), 1);
assert.strictEqual(CF.trees('S -> P | Q; P -> XY; X -> aXb | ab; Y -> cYd | cd; Q -> aQd | aZd; Z -> bZc | bc', 'abcd'), 2);
// derivations and parse trees
{ const d = CF.derive('S -> aSb | ε', ['S->aSb', 'S->aSb', 'S->aSb', 'S->ε']); assert(d.done); assert.strictEqual(d.yield, 'aaabbb'); assert.strictEqual(d.steps.map(s => s.form).join(' '), 'S aSb aaSbb aaaSbbb aaabbb');
  const e = CF.derive('S -> aSbS | bSaS | ε', ['S->aSbS', 'S->aSbS', 'S->ε', 'S->ε', 'S->aSbS', 'S->ε', 'S->ε']); assert.strictEqual(e.yield, 'aabbab'); assert.strictEqual(e.steps[3].form, 'aabSbS');
  const r = CF.derive('S -> aSbS | bSaS | ε', ['S->aSbS', 'S->ε', 'S->aSbS', 'S->ε', 'S->ε'], 'right'); assert.strictEqual(r.yield, 'aabb'); assert.strictEqual(r.steps[2].form, 'aSb'); assert.strictEqual(r.steps[3].form, 'aaSbSb');
  assert.throws(() => CF.derive('S -> aSb | ε', ['S->bSa']));
  const t = CF.derive('S -> aSc | aBc; B -> bB | b', ['S->aSc', 'S->aBc', 'B->bB', 'B->bB', 'B->b']); assert.strictEqual(t.yield, 'aabbbcc'); }
// CNF conversion: TF 2021-22 Q5, 2017-18 Q7, 2016-17 Q6(b), 2008-09 Q2
{ const has1 = w => w.includes('1');
  gen('S -> A1A | B; A -> 0A | 1A | ε; B -> 1', '01', 7, has1, '21-22 Q5');
  gen('S -> A1A | B; A -> 0A | 1A | ε; D -> 00', '01', 7, has1, '17-18 Q7');
  const c = CF.cnf('S -> A1A | B; A -> 0A | 1A | ε; D -> 00'); assert(CF.cyk(c.g, '01101').ok);
  assert.strictEqual(c.steps.map(s => s.id).join(), 'orig,start,eps,unit,useless,term,long');
  assert.strictEqual(CF.show(c.steps[4].g).join(' / '), 'S0 → A1A | A1 | 1A | 1 / A → 0A | 0 | 1A | 1');
  const k = CF.cnf('A -> BAB | B | ε; B -> 00 | ε'); assert(k.g.rules.some(r => r[0] === k.g.start && r[1].length === 0));
  gen('A -> BAB | B | ε; B -> 00 | ε', '0', 9, w => w.length % 2 === 0, '16-17 Q6(b)');
  const h = CF.cnf('S -> ASB | ε; A -> aAS | a; B -> SbS | A | bb'); assert(CF.isCNF(h.g));
  for (const w of strs('ab', 7)) assert.strictEqual(CF.cyk(h.g, w).ok, CF.trees('S -> ASB | ε; A -> aAS | a; B -> SbS | A | bb', w) > 0, '08-09 Q2 ' + w); }
// CYK tables quoted in the solved book (CT-3 grammar, TF 2023-24 Q6, 2019-20 Q7, Jan 2020 Q7, 2022-23 Q7)
{ const G = 'S -> BZ | CY | ZZ | YY; B -> ZA; C -> YA; A -> ZA | YA | 0 | 1; Z -> 0; Y -> 1', g = CF.parse(G); assert(CF.isCNF(g));
  const tab = w => { const c = CF.cyk(g, w); return c.T.slice(1).map(row => row.map(x => x.slice().sort().join('')).join(' ')); };
  assert.strictEqual(tab('0010').join('/'), ['AZ AZ AY AZ', 'ABS AB AC', 'AB ABS', 'ABS'].join('/'));
  assert.strictEqual(tab('01100').join('/'), ['AZ AY AY AZ AZ', 'AB ACS AC ABS', 'AB AC AC', 'ABS AC', 'ABS'].join('/'));
  assert.strictEqual(tab('10011').join('/'), ['AY AZ AZ AY AY', 'AC ABS AB ACS', 'AC AB AB', 'ACS AB', 'ACS'].join('/'));
  for (const [w, ok] of [['1011', true], ['0010', true], ['01100', true], ['10011', true], ['01', false], ['0', false], ['1010', false]]) assert.strictEqual(CF.cyk(g, w).ok, ok, 'CT3 ' + w);
  gen(G, '01', 8, w => w.length >= 2 && w[0] === w[w.length - 1], 'CT3 language');
  const H = 'S -> AB | AY | YA | 1; A -> ZA | YA | 0 | 1; B -> YA; Z -> 0; Y -> 1'; assert(CF.isCNF(CF.parse(H)));
  assert(CF.cyk(CF.parse(H), '0100').ok); assert.strictEqual(CF.cyk(CF.parse(H), '0100').T[4][0].join(), 'S,A');
  gen(H, '01', 8, w => w.includes('1'), '22-23 Q7 language'); }

// ---------- Part II: pushdown automata ----------
{ const P = s => PDA.mk(s), A = (m, w) => PDA.accepts(m, w);
  const anbn = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→a-> q1; q1 -ε,ε→ε-> q2; q2 -b,a→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('ab', 8)) assert.strictEqual(A(anbn, w), /^(a*)(b*)$/.test(w) && cnt(w, 'a') === cnt(w, 'b'), 'a^n b^n ' + w);
  const pal = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -0,ε→0 | 1,ε→1-> q1; q1 -ε,ε→ε | 0,ε→ε | 1,ε→ε-> q2; q2 -0,0→ε | 1,1→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('01', 9)) assert.strictEqual(A(pal, w), w === [...w].reverse().join(''), 'pal ' + w);
  const wcw = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→a | b,ε→b-> q1; q1 -c,ε→ε-> q2; q2 -a,a→ε | b,b→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('abc', 7)) assert.strictEqual(A(wcw, w), /^[ab]*c[ab]*$/.test(w) && w.split('c')[0] === [...w.split('c')[1]].reverse().join(''), 'wcw ' + w);
  assert(A(wcw, 'bbcbb')); assert.strictEqual(PDA.run(wcw, 'bbcbb').path.length, 1 + 1 + 2 + 1 + 2 + 1);
  // TF 2024-25 Q1: a^i b^j c^k with j = i + k
  const jik = P({ start: 'q0', accept: 'q5', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→a-> q1; q1 -ε,ε→ε-> q2; q2 -b,a→ε-> q2; q2 -ε,$→$-> q3; q3 -b,ε→b-> q3; q3 -c,b→ε-> q4; q4 -c,b→ε-> q4; q3 -ε,$→ε-> q5; q4 -ε,$→ε-> q5' });
  for (const w of strs('abc', 8)) { const t = abc(w); assert.strictEqual(A(jik, w), !!t && t[1] === t[0] + t[2], 'j=i+k ' + w); }
  // TF 2022-23 Q8: i = j or i = k (i, j, k >= 0)
  const ijik = P({ start: 'q0', accept: 'q6', t: 'q0 -ε,ε→$-> q1; q1 -ε,ε→ε-> q2; q1 -ε,ε→ε-> q4; q2 -a,ε→a-> q2; q2 -ε,ε→ε-> q3; q3 -b,a→ε-> q3; q3 -ε,$→$-> q5; q5 -c,ε→ε-> q5; q5 -ε,$→ε-> q6; q4 -a,ε→a-> q4; q4 -ε,ε→ε-> q8; q8 -b,ε→ε-> q8; q8 -ε,ε→ε-> q7; q7 -c,a→ε-> q7; q7 -ε,$→ε-> q6' });
  for (const w of strs('abc', 8)) { const t = abc(w); assert.strictEqual(A(ijik, w), !!t && (t[0] === t[1] || t[0] === t[2]), 'i=j or i=k ' + w); }
  // TF 2023-24 Q8: a^n b^m c^m d^n, n, m >= 1
  const abcd = P({ start: 'q0', accept: 'q7', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→A-> q2; q2 -a,ε→A-> q2; q2 -b,ε→B-> q3; q3 -b,ε→B-> q3; q3 -c,B→ε-> q4; q4 -c,B→ε-> q4; q4 -d,A→ε-> q5; q5 -d,A→ε-> q5; q5 -ε,$→ε-> q7' });
  for (const w of strs('abcd', 6)) { const m = w.match(/^(a*)(b*)(c*)(d*)$/); const t = m && m.slice(1).map(x => x.length); assert.strictEqual(A(abcd, w), !!t && t[0] === t[3] && t[1] === t[2] && t[0] >= 1 && t[1] >= 1, 'anbmcmdn ' + w); }
  // TF 2021-22 Q7: legal arithmetic expressions over a + * ( )
  const ex = P({ start: 'q0', accept: 'F', t: 'q0 -ε,ε→$-> E; E -(,ε→(-> E; E -a,ε→ε-> O; O -+,ε→ε | *,ε→ε-> E; O -),(→ε-> O; O -ε,$→ε-> F' });
  for (const w of strs('a+*()', 5)) assert.strictEqual(A(ex, w), CF.trees('E -> E+T | T; T -> T*F | F; F -> (E) | a', w) > 0, 'expr ' + w);
  for (const [w, ok] of [['a+a*a', true], ['((a+a)*a)', true], ['a++a', false], ['(a', false], ['()', false]]) assert.strictEqual(A(ex, w), ok, 'expr ' + w);
  // equal numbers of 0s and 1s
  const eq = P({ start: 'q0', accept: 'q2', t: 'q0 -ε,ε→$-> q1; q1 -0,ε→0 | 1,ε→1 | 0,1→ε | 1,0→ε-> q1; q1 -ε,$→ε-> q2' });
  for (const w of strs('01', 9)) assert.strictEqual(A(eq, w), cnt(w, '0') === cnt(w, '1'), 'eq ' + w);
  // a^n b^2n, 0^n 1^m with n <= m <= 2n, odd length with middle a
  const a2 = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→XX-> q1; q1 -ε,ε→ε-> q2; q2 -b,X→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('ab', 9)) assert.strictEqual(A(a2, w), /^a*b*$/.test(w) && cnt(w, 'b') === 2 * cnt(w, 'a'), 'a^n b^2n ' + w);
  const nm = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -0,ε→X | 0,ε→XX-> q1; q1 -ε,ε→ε-> q2; q2 -1,X→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('01', 9)) assert.strictEqual(A(nm, w), /^0*1*$/.test(w) && cnt(w, '0') <= cnt(w, '1') && cnt(w, '1') <= 2 * cnt(w, '0'), 'n<=m<=2n ' + w);
  assert(A(nm, '00111')); assert(!A(nm, '0011111'));
  const mid = P({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→x | b,ε→x-> q1; q1 -a,ε→ε-> q2; q2 -a,x→ε | b,x→ε-> q2; q2 -ε,$→ε-> q3' });
  for (const w of strs('ab', 9)) assert.strictEqual(A(mid, w), w.length % 2 === 1 && w[(w.length - 1) / 2] === 'a', 'middle a ' + w);
  // acceptance by empty stack (initial stack Z): a^n b^n
  const emp = P({ start: 'p', accept: '', mode: 'empty', init: 'Z', t: 'p -a,Z→AZ-> q; q -a,A→AA-> q; q -b,A→ε-> r; r -b,A→ε-> r; r -ε,Z→ε-> r' });
  for (const w of strs('ab', 8)) assert.strictEqual(A(emp, w), /^a+b+$/.test(w) && cnt(w, 'a') === cnt(w, 'b'), 'empty-stack ' + w);
  // the picture model
  assert.strictEqual(anbn.edges.map(e => e.syms.join('/')).join(' '), 'ε,ε→$ a,ε→a ε,ε→ε b,a→ε ε,$→ε');
}

// more ch 7 / ch 9 pieces
gen('S -> XC | AY; X -> aXb | ε; C -> cC | ε; A -> aA | ε; Y -> bYc | ε', 'abc', 7, w => { const t = abc(w); return !!t && (t[0] === t[1] || t[1] === t[2]); }, 'i=j or j=k (correct)');
gen('S -> 0S0 | 0S1 | 1S0 | 1S1 | 0', '01', 9, w => w.length % 2 === 1 && w[(w.length - 1) / 2] === '0', 'odd, middle 0');
gen('S -> 0X0 | 1X1 | 0 | 1; X -> 0X | 1X | ε', '01', 8, w => w.length >= 1 && w[0] === w[w.length - 1], 'same first and last');
// the flawed answers of 2021-22 Q4(c): (i) over-generates in order and in counts; (ii) puts c between b
assert(CF.trees('S -> aSb | bSc | aS | Sc | ε', 'babc') > 0 && !abc('babc'));
assert(CF.trees('S -> aSb | bSc | aS | Sc | ε', 'ac') > 0 && abc('ac')[0] !== abc('ac')[1] && abc('ac')[1] !== abc('ac')[2]);
assert(CF.trees('S -> P | Q; P -> aPbRc | ε; R -> Rc | ε; Q -> aTbQc | ε; T -> aT | ε', 'aabcbc') > 0 && !abc('aabcbc'));
// ambiguity examples drawn in chapter 7
for (const [g, w, rules] of [
  ['E -> E+E | E*E | (E) | a', 'a+a*a', ['E->E+E', 'E->a', 'E->E*E', 'E->a', 'E->a']],
  ['E -> E+E | E*E | (E) | a', 'a+a*a', ['E->E*E', 'E->E+E', 'E->a', 'E->a', 'E->a']],
  ['E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+a*a', ['E->E+T', 'E->T', 'T->F', 'F->a', 'T->T*F', 'T->F', 'F->a', 'F->a']],
  ['S -> (S)S | ε', '(()())', ['S->(S)S', 'S->(S)S', 'S->ε', 'S->(S)S', 'S->ε', 'S->ε', 'S->ε']],
  ['S -> P | Q; P -> XC; X -> aXb | ab; C -> cC | c; Q -> aQc | aBc; B -> bB | b', 'aabbcc', ['S->P', 'P->XC', 'X->aXb', 'X->ab', 'C->cC', 'C->c']],
  ['S -> P | Q; P -> XC; X -> aXb | ab; C -> cC | c; Q -> aQc | aBc; B -> bB | b', 'aabbcc', ['S->Q', 'Q->aQc', 'Q->aBc', 'B->bB', 'B->b']],
  ['S -> P | Q; P -> XY; X -> aXb | ab; Y -> cYd | cd; Q -> aQd | aZd; Z -> bZc | bc', 'abcd', ['S->P', 'P->XY', 'X->ab', 'Y->cd']],
  ['S -> P | Q; P -> XY; X -> aXb | ab; Y -> cYd | cd; Q -> aQd | aZd; Z -> bZc | bc', 'abcd', ['S->Q', 'Q->aZd', 'Z->bc']],
  ['S -> aS | aSbS | ε', 'aab', ['S->aS', 'S->aSbS', 'S->ε', 'S->ε']],
  ['S -> aS | aSbS | ε', 'aab', ['S->aSbS', 'S->aS', 'S->ε', 'S->ε']],
  ['S -> aSc | aBc; B -> bB | b', 'aabbbcc', ['S->aSc', 'S->aBc', 'B->bB', 'B->bB', 'B->b']],
]) { const d = CF.derive(g, rules); assert(d.done && d.yield === w, g + ' ' + rules.join()); }
// the compact i = j or i = k PDA drawn in chapter 9
{ const m = PDA.mk({ start: 's', accept: 'F1,F2', t: 's -ε,ε→$-> p; p -a,ε→a-> p; p -ε,ε→ε-> A; A -b,a→ε-> A; A -ε,$→$-> F1; F1 -c,ε→ε-> F1; p -ε,ε→ε-> B; B -b,ε→ε-> B; B -ε,ε→ε-> C; C -c,a→ε-> C; C -ε,$→$-> F2' });
  for (const w of strs('abc', 8)) { const t = abc(w); assert.strictEqual(PDA.accepts(m, w), !!t && (t[0] === t[1] || t[0] === t[2]), 'compact i=j|i=k ' + w); } }

for (const w of strs('(a+*)', 5)) assert(CF.trees('E -> E+T | T; T -> T*F | F; F -> (E) | a', w) <= 1, 'layered expressions ' + w);

// ---------- the machines drawn in chapter 9 (the page's own SPEC table is loaded and tested) ----------
{ const html = fs.readFileSync(path.join(__dirname, '../ch/09-pda-design-patterns.html'), 'utf8'), js = html.split('<script>').pop().split('</script>')[0];
  const noop = () => ({}), pc = vm.createContext({ automaton: noop, pdaTrace: noop, tryPDA: noop, practice: noop, window: {} });
  vm.runInContext(js + '\n;this.SPEC = SPEC;', pc);
  const M = {}; for (const k of Object.keys(pc.SPEC)) { M[k] = PDA.mk(pc.SPEC[k]); assert(FA.svg(M[k]).includes('<svg'), 'draws ' + k); }
  const T = (k, alpha, n, f) => { for (const w of strs(alpha, n)) assert.strictEqual(PDA.accepts(M[k], w), !!f(w), k + ' on "' + w + '"'); };
  const blocks = (w, re) => { const m = w.match(re); return m && m.slice(1).map(x => x.length); };
  T('anbn', 'ab', 9, w => /^a*b*$/.test(w) && cnt(w, 'a') === cnt(w, 'b'));
  T('pal', '01', 9, w => w === [...w].reverse().join(''));
  T('jik', 'abc', 8, w => { const t = abc(w); return t && t[1] === t[0] + t[2]; });
  T('ijik', 'abc', 8, w => { const t = abc(w); return t && (t[0] === t[1] || t[0] === t[2]); });
  T('abcd', 'abcd', 6, w => { const t = blocks(w, /^(a*)(b*)(c*)(d*)$/); return t && t[0] === t[3] && t[1] === t[2] && t[0] >= 1 && t[1] >= 1; });
  T('expr', 'a+*()', 5, w => CF.trees('E -> E+T | T; T -> T*F | F; F -> (E) | a', w) > 0);
  T('eq', '01', 9, w => cnt(w, '0') === cnt(w, '1'));
  T('a2b', 'ab', 9, w => /^a+b+$/.test(w) && cnt(w, 'b') === 2 * cnt(w, 'a'));
  T('nm', '01', 9, w => /^0*1*$/.test(w) && cnt(w, '0') <= cnt(w, '1') && cnt(w, '1') <= 2 * cnt(w, '0'));
  T('wcw', 'abc', 7, w => /^[ab]*c[ab]*$/.test(w) && w.split('c')[0] === [...w.split('c')[1]].reverse().join(''));
  T('mid', 'ab', 9, w => w.length % 2 === 1 && w[(w.length - 1) / 2] === 'a');
  T('ijk', 'abc', 8, w => { const t = abc(w); return t && t[0] + t[1] === t[2]; });
  assert.strictEqual(PDA.run(M.wcw, 'bbcbb').path.map(c => PDA.cfg(M.wcw, c, [...'bbcbb'])).join(' | '), '(q0, bbcbb, ε) | (q1, bbcbb, $) | (q1, bcbb, b$) | (q1, cbb, bb$) | (q2, bb, bb$) | (q2, b, b$) | (q2, ε, $) | (q3, ε, ε)');
  assert.strictEqual(PDA.run(M.anbn, 'aabb').path.map(c => PDA.cfg(M.anbn, c, [...'aabb'])).join(' | '), '(q0, aabb, ε) | (q1, aabb, $) | (q1, abb, a$) | (q1, bb, aa$) | (q2, bb, aa$) | (q2, b, a$) | (q2, ε, $) | (q3, ε, ε)');
  assert(PDA.accepts(M.nm, '00111') && !PDA.accepts(M.nm, '0011111') && PDA.accepts(M.a2b, 'abb'));
  assert(PDA.accepts(M.jik, 'abbc') && !PDA.accepts(M.jik, 'abbbc')); assert(PDA.accepts(M.abcd, 'aabcdd'));
}

// ---------- chapter 10: CFG -> PDA, PDA -> CFG, determinism ----------
{
  for (const [src, alpha, n] of [
    ['S -> aSb | ε', 'ab', 8], ['S -> 0S0 | 1S1 | 0 | 1 | ε', '01', 8], ['S -> (S)S | ε', '()', 8],
    ['S -> aTXb; T -> XTS | ε; X -> a | b', 'ab', 6], ['S -> BS | A; A -> 0A | ε; B -> BB1 | 2', '012', 5],
    ['E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+*()', 5],
  ]) { const m = PDA.mk(PDA.fromCFG(src));
    for (const w of strs(alpha, n)) assert.strictEqual(PDA.accepts(m, w), CF.trees(src, w) > 0, src + ' on "' + w + '"'); }
  for (const src of ['E -> E+T | T; T -> T*F | F; F -> (E) | I; I -> a | b', 'S -> AS | A; A -> 0A | 1B | 1; B -> 0B | 0', 'S -> aTXb; T -> XTS | ε; X -> a | b']) {
    const m = PDA.mk(PDA.fromCFG(src, { empty: true })), alpha = [...new Set(CF.parse(src).terms)].join('');
    assert.strictEqual(m.mode, 'empty');
    for (const w of strs(alpha, alpha.length > 4 ? 4 : 6)) assert.strictEqual(PDA.accepts(m, w), CF.trees(src, w) > 0, 'empty-stack ' + src + ' on "' + w + '"'); }
  // the stack really is a leftmost derivation: S -> aSb | ε on aabb
  assert.strictEqual(PDA.run(PDA.mk(PDA.fromCFG('S -> aSb | ε')), 'aabb').path.map(c => c.st).join('|'), '|S$|aSb$|Sb$|aSbb$|Sbb$|bb$|b$|$|');
  // PDA -> CFG: machines in normal form, grammar and machine agree
  const nf = [
    ['s -ε,ε→$-> p; p -a,ε→x-> p; p -b,x→ε-> r; r -b,x→ε-> r; r -ε,$→ε-> f; p -ε,$→ε-> f', 's', 'f', 'ab', 8],
    ['s -ε,ε→$-> p; p -0,ε→x-> p; p -1,x→ε-> p; p -ε,$→ε-> f', 's', 'f', '01', 8],
    ['s -ε,ε→$-> p; p -a,ε→x-> p; p -ε,x→ε-> q; q -a,ε→x-> q; q -b,x→ε-> q; q -ε,$→ε-> f', 's', 'f', 'ab', 8],
  ];
  for (const [t, st, ac, alpha, n] of nf) { const m = PDA.mk({ start: st, accept: ac, t }), r = PDA.toCFG(m);
    assert(r.kept < r.total);
    for (const w of strs(alpha, n)) assert.strictEqual(CF.trees(r.g, w) > 0, PDA.accepts(m, w), 'toCFG ' + t + ' on "' + w + '"'); }
  assert.strictEqual(CF.show(PDA.toCFG(PDA.mk({ start: 's', accept: 'f', t: nf[0][0] })).g).join('|'), 'A_sf → A_pr | ε|A_pr → ab | a A_pr b');
  assert.throws(() => PDA.toCFG(PDA.mk({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→ε-> q3' })));
  // DPDA check: palindromes without a marker are not deterministic, with a marker they are, and so is a^n b^n
  const pal = PDA.mk({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -0,ε→0 | 1,ε→1-> q1; q1 -ε,ε→ε | 0,ε→ε | 1,ε→ε-> q2; q2 -0,0→ε | 1,1→ε-> q2; q2 -ε,$→ε-> q3' });
  assert(PDA.conflicts(pal).length >= 3);
  assert.strictEqual(PDA.conflicts(PDA.mk({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→a | b,ε→b-> q1; q1 -c,ε→ε-> q2; q2 -a,a→ε | b,b→ε-> q2; q2 -ε,$→ε-> q3' })).length, 0);
  // the chapter 9 a^n b^n machine "a,ε→a" competes with the "ε,$→ε" move, so strictly it is NOT deterministic; the version that always pops is
  assert(PDA.conflicts(PDA.mk({ start: 'q0', accept: 'q3', t: 'q0 -ε,ε→$-> q1; q1 -a,ε→a-> q1; q1 -ε,ε→ε-> q2; q2 -b,a→ε-> q2; q2 -ε,$→ε-> q3' })).length > 0);
  const det = PDA.mk({ start: 's', accept: 'e,f', t: 's -ε,ε→$-> e; e -a,$→a$-> p; p -a,a→aa-> p; p -b,a→ε-> r; r -b,a→ε-> r; r -ε,$→$-> f' });
  assert.strictEqual(PDA.conflicts(det).length, 0);
  for (const w of strs('ab', 9)) assert.strictEqual(PDA.accepts(det, w), /^a*b*$/.test(w) && cnt(w, 'a') === cnt(w, 'b'), 'det a^n b^n ' + w);
}

// ---------- chapter 11: pumping lemma for CFLs ----------
{
  const L = CP.langs;
  assert.strictEqual(CP.pump('aabbcc', 1, 1, 0, 1, 2), 'aaabbbcc');   // u=a v=a x=ε y=b z=bcc
  assert.strictEqual(CP.pump('aabbcc', 1, 1, 0, 1, 0), 'abcc');
  assert.strictEqual(CP.parts('aabbcc', 1, 1, 0, 1).join('|'), 'a|a||b|bcc');
  assert(CP.legal('aabbcc', 2, 1, 1, 0, 0) && CP.legal('aabbcc', 3, 1, 1, 1, 0));
  assert(!CP.legal('aabbcc', 2, 0, 0, 0, 0) && !CP.legal('aabbcc', 2, 0, 2, 1, 0) && !CP.legal('aabbcc', 2, 5, 2, 0, 0));
  for (const p of [2, 3, 4, 5]) for (const k of ['abc', 'abcd', 'ww', 'sq', 'anbn']) {
    const w = L[k].w(p), sp = CP.splits(w, p), live = sp.filter(s => CP.breaker(L[k], w, s) < 0);
    assert(L[k].inL(w), k + ' witness is in L'); assert(sp.every(s => CP.legal(w, p, ...s)) && sp.length > 0);
    if (L[k].cf) assert(live.length > 0, k + ' is context-free: some split survives'); else assert.strictEqual(live.length, 0, k + ' p=' + p + ' all splits lose');
  }
  // the textbook argument: |vxy| <= p so vxy never touches all three letters of a^p b^p c^p
  for (const p of [3, 4, 5]) { const w = L.abc.w(p); for (const s of CP.splits(w, p)) { const [, v, x, y] = CP.parts(w, ...s), t = new Set(v + x + y); assert(t.size <= 2, 'vxy misses a letter'); } }
}

// ---------- the machines drawn in chapter 10 ----------
{ const html = fs.readFileSync(path.join(__dirname, '../ch/10-cfg-to-pda-pda-to.html'), 'utf8'), js = html.split('<script>').pop().split('</script>')[0];
  const noop = () => ({}), pc = vm.createContext({ automaton: noop, pdaTrace: noop, tryPDA: noop, practice: noop, cfgPda: noop, pdaToCfg: noop, dpdaCheck: noop, PDA, window: {} });
  vm.runInContext(js + '\n;this.SPEC = SPEC;', pc);
  const M = {}; for (const k of Object.keys(pc.SPEC)) { M[k] = PDA.mk(pc.SPEC[k]); assert(FA.svg(M[k]).includes('<svg'), 'draws ' + k); }
  const T = (k, alpha, n, f) => { for (const w of strs(alpha, n)) assert.strictEqual(PDA.accepts(M[k], w), !!f(w), k + ' on "' + w + '"'); };
  const G = (k, g, alpha, n) => T(k, alpha, n, w => CF.trees(g, w) > 0);
  const E2 = 'E -> E+T | T; T -> T*F | F; F -> (E) | I; I -> a | b';
  G('ab', 'S -> aSb | ε', 'ab', 8); G('easy', 'S -> aSb | ε', 'ab', 8); G('pal', 'S -> 0S0 | 1S1 | 0 | 1 | ε', '01', 8);
  G('expr', 'E -> E+T | T; T -> T*F | F; F -> (E) | a', 'a+*()', 5); G('exprE', E2, 'ab+*()', 4); G('exprF', E2, 'ab+*()', 4);
  G('tx', 'S -> aTXb; T -> XTS | ε; X -> a | b', 'ab', 6); G('nine', 'S -> AS | A; A -> 0A | 1B | 1; B -> 0B | 0', '01', 7);
  assert.strictEqual(M.exprE.mode, 'empty'); assert.strictEqual(M.exprE.init, 'E');
  T('nf', 'ab', 8, w => /^a*b*$/.test(w) && cnt(w, 'a') === cnt(w, 'b'));
  T('hand', '01', 8, w => w === [...w].reverse().join(''));
  T('wcw', 'abc', 7, w => /^[ab]*c[ab]*$/.test(w) && w.split('c')[0] === [...w.split('c')[1]].reverse().join(''));
  T('det', 'ab', 8, w => /^a*b*$/.test(w) && cnt(w, 'a') === cnt(w, 'b'));
  T('loose', 'ab', 8, w => /^a*b*$/.test(w) && cnt(w, 'a') === cnt(w, 'b'));
  assert(PDA.conflicts(M.hand).length > 0 && PDA.conflicts(M.loose).length > 0 && PDA.conflicts(M.wcw).length === 0 && PDA.conflicts(M.det).length === 0);
  const r = PDA.toCFG(M.nf); assert.strictEqual([r.vars, r.total, r.kept].join(), '16,72,16');
}

// the practice languages of chapter 11: every legal split of the chosen witness loses
{
  const mk = (inL, w) => ({ inL, w });
  const star = (a, b, c) => mk(s => { const m = s.match(/^(a*)(b*)(c*)$/); return !!m && m[1].length * b === m[2].length * a && m[1].length * c === m[3].length * a; }, p => 'a'.repeat(p * a) + 'b'.repeat(p * b) + 'c'.repeat(p * c));
  const hash = mk(s => { const m = s.match(/^(0*)#(0*)#(0*)$/); return !!m && m[2].length === 2 * m[1].length && m[3].length === 3 * m[1].length; }, p => '0'.repeat(p) + '#' + '0'.repeat(2 * p) + '#' + '0'.repeat(3 * p));
  const four = mk(s => { const m = s.match(/^(0*)(1*)(0*)(1*)$/); return !!m && m[1].length === m[2].length && m[2].length === m[3].length && m[3].length === m[4].length; }, p => '0'.repeat(p) + '1'.repeat(p) + '0'.repeat(p) + '1'.repeat(p));
  const prod = mk(s => { const m = s.match(/^(a*)(b*)(c*)$/); return !!m && m[3].length === m[1].length * m[2].length; }, p => 'a'.repeat(p) + 'b'.repeat(p) + 'c'.repeat(p * p));
  for (const [name, L, ps] of [['a^n b^2n c^3n', star(1, 2, 3), [2, 3, 4]], ['0^n#0^2n#0^3n', hash, [2, 3, 4]], ['0^n1^n0^n1^n', four, [2, 3, 4, 5]], ['k=jn', prod, [2, 3, 4]]])
    for (const p of ps) { const w = L.w(p); assert(L.inL(w), name + ' witness'); for (const sp of CP.splits(w, p)) assert(CP.breaker(L, w, sp) >= 0, name + ' p=' + p + ' split ' + sp); }
}

// ---------- Turing machines (engine) ----------
{ const m = TM.mk({ tm: true, start: 's', accept: 'h', t: 's -0→1,R | 1→0,R-> s; s -_→_,R-> h' });
  assert.strictEqual(TM.compute(m, '0110'), '1001'); assert(m.det);
  // shorthand label "0,1→R" writes the symbol back; no arrow rejects; a self-loop never halts
  const sk = TM.mk({ tm: true, start: 'a', accept: 'h', t: 'a -0,1→R-> a; a -c→c,R-> h' });
  assert.strictEqual(TM.compute(sk, '01c'), '01c'); assert.strictEqual(TM.run(sk, '01x').status, 'reject');
  assert.strictEqual(TM.run(TM.mk({ tm: true, start: 'a', accept: 'h', t: 'a -_→_,R-> a' }), '', { cap: 50 }).status, 'loop');
  // nondeterminism: accept strings that contain 101 (guess where it starts)
  const nd = TM.mk({ tm: true, start: 's', accept: 'h', t: 's -0,1→R-> s; s -1→1,R-> a; a -0→0,R-> b; b -1→1,R-> h' });
  assert(!nd.det); for (const w of strs('01', 7)) assert.strictEqual(TM.accepts(nd, w), w.includes('101'), 'NTM ' + w);
  // HMU code of the 2006-07 Q4(c) machine, and the enumeration of binary strings
  const hm = TM.mk({ tm: true, start: 'q1', accept: 'q2', blank: 'B', t: 'q1 -1→0,R-> q3; q3 -0→1,R-> q1; q3 -1→0,R-> q2; q3 -B→1,L-> q1' });
  assert.strictEqual(TM.encode(hm).code, ['0100100010100', '0001010100100', '00010010010100', '00010001010010'].join('11'));
  assert.strictEqual(TM.nth(13), '101'); assert.strictEqual(TM.nth(1), ''); assert.strictEqual(TM.indexOf('101'), 13);
}
// ---------- the machines drawn in chapter 12: every function on all binary inputs up to length 5 ----------
{ const html = fs.readFileSync(path.join(__dirname, '../ch/12-turing-machine-design-binary-operations.html'), 'utf8'), js = html.split('<script>').pop().split('</script>')[0];
  const noop = () => ({}), pc = vm.createContext({ automaton: noop, tmTrace: noop, tmTable: noop, tryTM: noop, practice: noop, window: {} });
  vm.runInContext(js + '\n;this.SPEC = SPEC;', pc);
  const M = {}; for (const k of Object.keys(pc.SPEC)) { M[k] = TM.mk(pc.SPEC[k]); assert(FA.svg(M[k]).includes('<svg'), 'draws ' + k); }
  const T = (k, w, exp) => assert.strictEqual(TM.compute(M[k], w), exp, k + ' on ' + w);
  const bitsN = n => n ? Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, '0')) : [''];
  const nb = s => [...s].map(c => 1 - c).join(''), rev = s => [...s].reverse().join('');
  const tw = s => { let o = '', seen = false; for (const c of s) { o += seen ? 1 - c : c; if (c === '1') seen = true; } return o; };
  for (let L = 0; L <= 5; L++) for (const w of bitsN(L)) {
    T('flip', w, nb(w)); T('not', w + 'c', w + 'c' + nb(w));
    for (const v of bitsN(L)) {
      const op = f => [...w].map((c, i) => f(+c, +v[i])).join(''), pre = w + 'c' + v + 'c';
      T('xor', pre, pre + op((a, b) => a ^ b)); T('and', pre, pre + op((a, b) => a & b)); T('or', pre, pre + op((a, b) => a | b)); T('eq', pre, pre + (w === v ? '0' : '1'));
    }
    if (!L) continue;
    T('twos', w + 'c', w + 'c' + tw(w)); T('twosIn', w + 'c', tw(w) + 'c'); T('twosIn', w, tw(w));
    const val = parseInt(rev(w), 2); // LSB on the left
    if (val > 0) T('dec', w, rev((val - 1).toString(2).padStart(L, '0')));
    T('inc2', w, rev((val + 1).toString(2).padStart(L + (val + 1 >= 2 ** L ? 1 : 0), '0')));
    const N = parseInt(w, 2) + 1; T('inc', '#' + w, N >= 2 ** L ? '1' + '0'.repeat(L) : '#' + N.toString(2).padStart(L, '0'));
    T('tw2', w, w[0] === '0' ? w : '1' + tw(rev(w.slice(1))).split('').reverse().join('')); // MSB 1: keep it, copy up to the first 1 from the LSB end, flip the rest
  }
  for (const w of strs('01', 9)) { assert.strictEqual(TM.accepts(M.anbn, w), /^0+1+$/.test(w) && cnt(w, '0') === cnt(w, '1'), 'anbn ' + w); assert.strictEqual(TM.accepts(M.eq01, w), cnt(w, '0') === cnt(w, '1'), 'eq01 ' + w); }
  for (const w of strs('abc', 8)) { const t = w.match(/^(a+)(b+)(c+)$/); assert.strictEqual(TM.accepts(M.abc, w), !!t && t[1].length === t[2].length && t[2].length === t[3].length, 'abc ' + w); }
  assert.strictEqual(TM.run(M.anbn, '0011').path.length - 1, 13); assert.strictEqual(TM.compute(M.not, '10c'), '10c01');
}
// ---------- chapter 13: the NTM and the two machines encoded on the page ----------
{ const html = fs.readFileSync(path.join(__dirname, '../ch/13-tm-variants-simulation-encoding.html'), 'utf8'), js = html.split('<script>').pop().split('</script>')[0];
  const noop = () => ({}), pc = vm.createContext({ automaton: noop, tmTrace: noop, tmEncode: noop, enumBox: noop, tryTM: noop, practice: noop, window: {} });
  vm.runInContext(js + '\n;this.SPEC = SPEC;', pc);
  const ntm = TM.mk(pc.SPEC.ntm); assert(!ntm.det);
  for (const w of strs('01', 8)) assert.strictEqual(TM.accepts(ntm, w), w.includes('101'), 'ntm ' + w);
  assert.strictEqual(TM.encode(TM.mk(pc.SPEC.enc2)).code, ['010100100100', '001010010100', '00100100100100', '0010001000100010'].join('11'));
  assert.strictEqual(TM.encode(TM.mk(pc.SPEC.enc1)).code.length, 13 + 13 + 14 + 14 + 6);
}
// ---------- chapters 15-16: reductions, certificates, QBF, Savitch ----------
{ const CX = ctx.CX;
  // 3SAT -> CLIQUE: satisfiable iff a clique of size k = #clauses, on every formula over 3 variables with 3 or 4 random clauses
  let seed = 7; const rnd = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
  let nSat = 0, nUnsat = 0;
  for (let t = 0; t < 300; t++) {
    const cl = Array.from({ length: 3 + rnd(4) }, () => Array.from({ length: 1 + rnd(2) }, () => (rnd(2) ? 1 : -1) * (1 + rnd(2))));
    const R = CX.clique(cl), s = CX.sat(cl), q = CX.findClique(R.V.length, R.E, R.k);
    assert.strictEqual(!!s, !!q, 'sat vs clique ' + JSON.stringify(cl));
    if (s) { nSat++; assert(CX.holds(cl, s)); } else nUnsat++;
    if (q) assert(CX.isClique(R.E, q) && new Set(q.map(v => R.V[v].i)).size === R.k, 'one vertex per clause');
  }
  assert(nSat > 20 && nUnsat > 20, 'both outcomes tested: ' + nSat + '/' + nUnsat);
  const ex = [[1, 2, 3], [-1, -2, 3], [1, -2, -3]], RX = CX.clique(ex);
  assert.strictEqual(RX.V.length, 9); assert.strictEqual(RX.k, 3); assert.deepStrictEqual(CX.sat([[1], [-1]]), null);
  // clique / independent set / vertex cover: S independent iff V - S is a vertex cover; clique in G = independent set in the complement
  const E = [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [3, 5], [1, 4]], N = 6, comp = [];
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (!CX.adj(E, a, b)) comp.push([a, b]);
  for (let m = 0; m < 1 << N; m++) { const S = [...Array(N).keys()].filter(v => m >> v & 1), rest = [...Array(N).keys()].filter(v => !(m >> v & 1));
    assert.strictEqual(CX.isIndep(E, S), CX.isCover(E, rest)); assert.strictEqual(CX.isClique(E, S), CX.isIndep(comp, S)); }
  assert.deepStrictEqual(CX.findClique(N, E, 3).length, 3); assert.strictEqual(CX.findClique(N, E, 4), null);
  // QBF
  const T = (pre, cl) => CX.qbf(pre, cl).val;
  assert.strictEqual(T([['E', 1], ['A', 2]], [[1, 2], [1, -2]]), true);   // exists x forall y (x or y)(x or not y): x = 1
  assert.strictEqual(T([['A', 1], ['E', 2]], [[1, 2], [-1, -2]]), true);   // forall x exists y: y = not x
  assert.strictEqual(T([['E', 2], ['A', 1]], [[1, 2], [-1, -2]]), false);  // swap the quantifiers and it fails
  assert.strictEqual(T([['A', 1]], [[1]]), false); assert.strictEqual(T([['E', 1]], [[1]]), true);
  // Savitch: agrees with breadth-first distance; stack depth is log2 m + 1 while the call count grows
  const SE = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 2]], dist = (a, b) => { const d = { [a]: 0 }, q = [a]; while (q.length) { const x = q.shift(); SE.forEach(([p, r]) => { if (p === x && !(r in d)) { d[r] = d[x] + 1; q.push(r); } }); } return d[b] ?? Infinity; };
  for (const m of [1, 2, 4, 8, 16]) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
    const r = CX.reach(6, SE, a, b, m); assert.strictEqual(r.ok, dist(a, b) <= m, `reach ${a} ${b} ${m}`); assert(r.depth <= Math.log2(m) + 1);
  }
  assert(CX.reach(6, SE, 0, 5, 16).calls > CX.reach(6, SE, 0, 5, 4).calls); assert.strictEqual(CX.reach(6, SE, 0, 5, 16).depth, 5);
}
console.log('toc check: all good');
