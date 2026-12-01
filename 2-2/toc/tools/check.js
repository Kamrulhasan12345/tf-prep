// Self-check for the CSE 211 engine: node 2-2/toc/tools/check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/toc.js'), 'utf8') + '\n;this.FA = FA;', ctx);
const FA = ctx.FA;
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
console.log('toc check: all good');
