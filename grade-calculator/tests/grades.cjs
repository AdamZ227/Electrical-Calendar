const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const E = require('../calc/engine.js');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync('catalog.js', 'utf8') + '\n' + fs.readFileSync('calc/grading.js', 'utf8') + '\nthis.catalog=courseCatalog;this.grading=gradingCatalog;', ctx);
const { catalog, grading } = ctx;
const near = (a, b, m) => assert(Math.abs(a - b) < 0.051, `${m || ''} expected ${b}, got ${a}`);
const m = (...v) => v.map(s => ({ s: s === null ? '' : String(s), o: '100' }));

// Data: every catalogue course has a scheme that adds to 100, and rules point at real components.
for (const c of catalog) {
  const g = grading[c.id];
  assert(g, `Missing grading for ${c.id}`);
  assert.equal(g.components.filter(x => !x.bonus).reduce((a, x) => a + x.weight, 0), 100, `${c.id} weights`);
  const ids = g.components.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, `${c.id} ids`);
  g.rules.forEach(r => r.of.forEach(id => assert(ids.includes(id), `${c.id} rule ${id}`)));
  if (g.shift) assert(ids.includes(g.shift.from) && ids.includes(g.shift.to));
  assert(/^https:\/\//.test(g.outline.url) && ['current', 'older'].includes(g.outline.status));
}
for (const id of Object.keys(grading)) assert(catalog.some(c => c.id === id), `${id} is not in the catalogue`);

// Key info: every program has its 2026 sheet, links are https, and dates are in order.
const { gradeLinks: L } = require('../calc/links.js');
const routes = vm.runInContext('Object.keys(routeCatalog)', ctx);
for (const k of routes) assert(/^https:.*\.pdf$/.test(L.sheets[k]?.url), `Missing progression sheet for ${k}`);
for (const l of [...L.pinned, ...L.groups.flatMap(g => g.links)]) assert(l.text && /^https:\/\//.test(l.url), `Bad link ${l.text}`);
L.dates.forEach((d, i) => assert(/^\d{4}-\d\d-\d\d$/.test(d.date) && (!d.until || d.until > d.date) && (!i || d.date >= L.dates[i - 1].date), `Bad date ${d.text}`));

// Plain weighting and the target prediction, worked by hand: 5 quizzes 20%, assignment 10, two midterms 15 each, final 40.
const plain = { components: [{ id: 'q', weight: 20 }, { id: 'a', weight: 10 }, { id: 'm1', weight: 15 }, { id: 'm2', weight: 15 }, { id: 'f', weight: 40 }], rules: [] };
const pm = { q: m(80, null, null, null, null), a: m(null), m1: m(60), m2: m(null), f: m(null) };
let r = E.course(plain, pm);
near(r.current, 64.2); near(r.banked, 12.2); near(r.done, 19); near(r.max, 93.2);
near(E.need(plain, pm, 85).value, 89.9);
assert.equal(E.need(plain, pm, 95).state, 'no');
assert.equal(E.need(plain, pm, 10).state, 'done');
assert.equal(E.course(plain, {}).current, null);

// ECE 2205A: 49 on the final caps the course at 48 even with 100 everywhere else; 50 does not.
const c2205 = grading['ECE 2205A'];
const full = f => ({ homework: m(100, 100, 100, 100, 100), quizzes: m(...Array(11).fill(100)), midterms: m(100, 100), final: m(f) });
r = E.course(c2205, full(49)); near(r.raw, 74.5); near(r.current, 48); assert.equal(r.passing, false); assert.equal(r.complete, true);
r = E.course(c2205, full(50)); near(r.current, 75); assert.equal(r.passing, true);
// Target 50 with everything else perfect still needs 50 on the final because of the clause.
near(E.need(c2205, full(null), 50).value, 50);

// ECE 2277A: midterm counts only when it helps, or moves over when it was not written.
const c2277 = grading['ECE 2277A'];
const dl = (mid, f) => ({ labs: m(80, 80, 80), project: m(90), midterm: m(mid), final: m(f) });
near(E.course(c2277, dl(40, 80)).current, 16 + 9 + 56);
near(E.course(c2277, dl(90, 70)).current, 16 + 9 + 22.5 + 31.5);
r = E.course(c2277, dl(null, 80)); near(r.current, 81); assert.equal(r.complete, true);
r = E.course(c2277, dl(40, null)); near(r.current, (16 + 9 + 10) / 55 * 100); near(r.max, 95);
near(E.course(c2277, { labs: m(40, 40, 40), project: m(90), midterm: m(90), final: m(90) }).current, 48);

// ECE 2240A: a lab average under 60 blocks the pass; no number is given so the mark is not capped.
r = E.course(grading['ECE 2240A'], { labs: m(...Array(10).fill(55)), project: m(80), final: m(80) });
near(r.current, 67.5); assert.equal(r.passing, false); assert.equal(r.cap, null);

// That clause still counts when aiming for a pass: five labs at 55 need 65 on the other five to average 60.
near(E.need(grading['ECE 2240A'], { labs: m(55, 55, 55, 55, 55, null, null, null, null, null), project: m(100), final: m(100) }, 50).value, 65);

// Drop rules, and a low mark that can still be dropped.
near(E.average({ drop: 2 }, m(100, 100, 100, 100, 100, 100, 100, 100, 0, 0)).avg, 100);
near(E.course(grading['NMM 2276B'], { assignments: m(0, null, null, null, null, null) }).max, 100);

// CS 1027A: exam average 48 clears 45 but not 50, so the course stops at 60.
r = E.course(grading['CS 1027A'], { assignments: m(100, 100, 100, 100), labs: m(...Array(10).fill(100)), midterm: m(48), final: m(48) });
near(r.raw, 68.8); near(r.current, 60); assert.equal(r.passing, true);

// Bonus marks add on top and stop at 100.
const ai = { labs: m(...Array(6).fill(90)), demos: m(90, 90), midterm: m(80), final: m(80), bonus: m(...Array(5).fill(100)) };
near(E.course(grading['AISE 2205A'], ai).current, 87);
near(E.course(grading['AISE 2205A'], { ...ai, labs: m(...Array(6).fill(100)), demos: m(100, 100), midterm: m(100), final: m(100) }).current, 100);

// One lab under 50 fails ECE 2242B. BUS 2257 needs one exam at 50.
assert.equal(E.course(grading['ECE 2242B'], { labs: m(49, 100, 100, 100), project: m(90) }).passing, false);
const bus = (a, b, c) => ({ midterm: m(a), midyear: m(b), final: m(c), report: m(90), presentation: m(90), contribution: m(90) });
assert.equal(E.course(grading['BUS 2257'], bus(49, 49, 49)).passing, false);
assert.equal(E.course(grading['BUS 2257'], bus(49, 50, 49)).passing, true);

// Out-of marks, blanks and junk input.
near(E.pct({ s: '18', o: '24' }), 75);
assert.equal(E.pct({ s: '', o: '100' }), null); assert.equal(E.pct({ s: '-5', o: '100' }), null); assert.equal(E.pct({ s: '5', o: '0' }), null);
// Typing styles, and cleaning up saved or imported data.
near(E.pct({ s: '85%', o: '100' }), 85); near(E.pct({ s: '8,5', o: '10' }), 85); assert.equal(E.pct({ s: 'abc', o: '100' }), null);
const t = E.tidy({ marks: { 'ECE 2205A': { final: [{ s: 90, o: 100, n: 'x'.repeat(200) }], 'bad id!': [{ s: '1' }], homework: 'no' }, __proto__: { x: 1 } }, targets: { a: 'zz', b: '80' }, schemes: { X: { components: [{ id: 'f', name: 'Final', weight: 100, items: 1 }], rules: [{ of: ['gone'], min: 50 }, { of: ['f'], min: 50, cap: 48 }] }, Y: { components: 'junk' } }, manual: 7 });
assert.deepEqual(Object.keys(t.marks), ['ECE 2205A']); assert.deepEqual(Object.keys(t.marks['ECE 2205A']), ['final']); assert.equal(t.marks['ECE 2205A'].final[0].n.length, 80);
assert.deepEqual(t.targets, { b: '80' }); assert.equal(t.schemes.X.rules.length, 1); assert.equal(t.schemes.Y, undefined); assert.deepEqual(t.manual, {});
for (const junk of [null, 5, 'x', [], { marks: [] }]) assert.deepEqual(E.tidy(junk), { marks: {}, targets: {}, manual: {}, schemes: {}, confirmed: {}, summer: {}, extras: [], countSummer: false });
const su = E.tidy({ summer: { 'WRIT 2130F': true, X: 'yes' }, extras: [{ id: 'PSYCH 1000', credits: 1 }, { id: 'PSYCH 1000' }, { id: '' }, null], countSummer: 'yes' });
assert.deepEqual(su.summer, { 'WRIT 2130F': true }); assert.deepEqual(su.extras, [{ id: 'PSYCH 1000', name: 'PSYCH 1000', credits: 1 }]); assert.equal(su.countSummer, false);
assert.equal(E.baseCode('writ  2130G'), 'WRIT 2130'); assert.equal(E.baseCode('WRIT 2130F/G'), 'WRIT 2130'); assert.equal(E.baseCode('BUS 2257'), 'BUS 2257');
near(E.weightedAverage([{ credits: 0.5, value: 20 }, { credits: 0.5, value: 80 }]), 60, 'a grade under 40 counts as 40');
near(E.weightedAverage([{ credits: 1, value: 90 }, { credits: 0.5, value: 60 }, { credits: 0.5, value: null }]), 80);
console.log('Grading data, links, must-pass clauses, best-of weighting, drops, bonus and target checks passed.');
