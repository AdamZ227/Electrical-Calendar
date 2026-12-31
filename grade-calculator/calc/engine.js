/* Grade maths. No page code in here, so tests/grades.cjs can run it directly. */
const GradeEngine = (() => {
  const EPS = 1e-7;
  // Reads what people type: 85, 85%, 85,5. Blank or anything else is null.
  function clean(v) {
    const t = String(v ?? '').trim().replace(/\s*%$/, '').replace(',', '.');
    return t === '' || !Number.isFinite(Number(t)) ? null : Number(t);
  }
  // One mark row {s: score, o: out of} as a percentage, or null when it is not filled in.
  function pct(item) {
    const s = clean(item && item.s), o = clean(item && item.o) ?? 100;
    return s === null || s < 0 || o <= 0 ? null : (s / o) * 100;
  }
  function counted(comp, rows) { return Math.max(1, rows.length - (comp.drop || 0)); }
  // Average of a component. fill = null uses only entered marks; a number stands in for missing ones.
  function average(comp, rows, fill = null) {
    const list = rows.length ? rows : [{}];
    const n = counted(comp, list);
    const vals = list.map(pct).map(v => (v === null ? fill : v)).filter(v => v !== null).sort((a, b) => b - a).slice(0, n);
    return { avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, share: vals.length / n };
  }
  const rowsOf = (marks, id) => (marks && Array.isArray(marks[id]) ? marks[id] : []);
  const entered = (comp, marks) => rowsOf(marks, comp.id).some(r => pct(r) !== null);
  const filled = (comp, marks) => average(comp, rowsOf(marks, comp.id)).share >= 1 - EPS;

  // Weight sets that can apply. Normally one; two when the midterm can move to the final.
  function weightSets(scheme, marks) {
    const base = Object.fromEntries(scheme.components.map(c => [c.id, c.weight]));
    const { from, to } = scheme.shift || {};
    const a = scheme.components.find(c => c.id === from), b = scheme.components.find(c => c.id === to);
    if (!a || !b) return [base];
    const moved = { ...base, [from]: 0, [to]: base[to] + base[from] };
    if (filled(b, marks) && !entered(a, marks)) return [moved]; // midterm was not written
    return [base, moved];
  }
  function rawTotal(scheme, marks, weights, fill, bonusFill) {
    let total = 0;
    for (const c of scheme.components) total += (average(c, rowsOf(marks, c.id), c.bonus ? bonusFill : fill).avg ?? 0) / 100 * weights[c.id];
    return total;
  }
  function rulePasses(rule, scheme, marks, fill) {
    const comps = scheme.components.filter(c => rule.of.includes(c.id));
    if (!comps.length) return true;
    if (rule.each) return comps.every(c => (rowsOf(marks, c.id).length ? rowsOf(marks, c.id) : [{}]).every(r => (pct(r) ?? fill) >= rule.min - EPS));
    if (rule.any) return comps.some(c => average(c, rowsOf(marks, c.id), fill).avg >= rule.min - EPS);
    const w = comps.reduce((a, c) => a + c.weight, 0);
    const avg = comps.reduce((a, c) => a + average(c, rowsOf(marks, c.id), fill).avg * (w ? c.weight / w : 1 / comps.length), 0);
    return avg >= rule.min - EPS;
  }
  // met = already safe, failed = cannot be reached any more, risk = below the line so far, open = still to come
  function ruleStatus(rule, scheme, marks) {
    if (rulePasses(rule, scheme, marks, 0)) return 'met';
    if (!rulePasses(rule, scheme, marks, 100)) return 'failed';
    const comps = scheme.components.filter(c => rule.of.includes(c.id) && entered(c, marks));
    if (rule.each || rule.any || !comps.length) return 'open';
    const w = comps.reduce((a, c) => a + c.weight, 0);
    const now = comps.reduce((a, c) => a + average(c, rowsOf(marks, c.id)).avg * (w ? c.weight / w : 1 / comps.length), 0);
    return now < rule.min - EPS ? 'risk' : 'open';
  }
  function capFor(scheme, marks, fill) {
    const caps = (scheme.rules || []).filter(r => Number.isFinite(r.cap) && !rulePasses(r, scheme, marks, fill)).map(r => r.cap);
    return caps.length ? Math.min(...caps) : null;
  }
  const limit = (total, cap) => Math.min(100, cap === null ? total : Math.min(total, cap));
  // Final course mark if every missing mark comes in at `fill`, with the must-pass caps applied.
  function finalWith(scheme, marks, fill, bonusFill = 0) {
    const best = Math.max(...weightSets(scheme, marks).map(w => rawTotal(scheme, marks, w, fill, bonusFill)));
    return limit(best, capFor(scheme, marks, fill));
  }
  function course(scheme, marks) {
    if (!scheme || !scheme.components.length) return null;
    const finalComp = scheme.shift && scheme.components.find(c => c.id === scheme.shift.to);
    const sets = weightSets(scheme, marks);
    // Before the final is written, show the grade with the midterm counted normally.
    const usable = sets.length > 1 && !filled(finalComp, marks) ? [sets[0]] : sets;
    let pick = null;
    for (const w of usable) {
      let banked = 0, done = 0, bonus = 0;
      for (const c of scheme.components) {
        const a = average(c, rowsOf(marks, c.id));
        if (a.avg === null) continue;
        const got = a.avg / 100 * w[c.id] * a.share;
        if (c.bonus) bonus += got; else { banked += got; done += w[c.id] * a.share; }
      }
      const current = done > EPS ? (banked / done) * 100 + bonus : null;
      if (!pick || (current ?? -1) > (pick.current ?? -1)) pick = { banked: banked + bonus, done, current, weights: w };
    }
    const rules = (scheme.rules || []).map(r => ({ ...r, status: ruleStatus(r, scheme, marks) }));
    const locked = rules.filter(r => r.status === 'failed');
    const caps = locked.map(r => r.cap).filter(Number.isFinite);
    const cap = caps.length ? Math.min(...caps) : null;
    const complete = pick.done >= 100 - 1e-4;
    const raw = pick.current;
    const current = raw === null ? null : limit(raw, cap);
    const max = finalWith(scheme, marks, 100, 100);
    // A failed "required to pass" clause without a number still means no pass. A cap of 50+ still allows one.
    const blocked = locked.some(r => !Number.isFinite(r.cap) || r.cap < 50);
    return { ...pick, raw, current, cap, max, min: finalWith(scheme, marks, 0), rules, complete, blocked, passing: current === null ? null : current >= 50 - EPS && !blocked,
      left: scheme.components.filter(c => !c.bonus && pick.weights[c.id] > 0 && !filled(c, marks)).map(c => c.id) };
  }
  // Lowest average on everything still missing that reaches the target, must-pass caps included.
  function need(scheme, marks, target) {
    // A clause that says "required to pass" without a number does not cap the mark, but a passing target still needs it.
    const required = target >= 50 ? (scheme.rules || []).filter(r => !Number.isFinite(r.cap)) : [];
    const ok = (fill, bonus = 0) => finalWith(scheme, marks, fill, bonus) >= target - EPS && required.every(r => rulePasses(r, scheme, marks, fill));
    if (ok(0)) return { state: 'done' };
    if (!ok(100)) return { state: ok(100, 100) ? 'bonus' : 'no' };
    let lo = 0, hi = 100;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    return { state: 'need', value: Math.ceil(hi * 10 - 1e-4) / 10 };
  }
  // Makes saved or imported data safe to use: right shapes, short strings, no surprise keys.
  function tidy(d) {
    const out = { marks: {}, targets: {}, manual: {}, schemes: {}, confirmed: {}, summer: {}, extras: [], countSummer: d?.countSummer === true };
    const each = (o, fn) => { if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (k.length <= 40 && !['__proto__', 'constructor', 'prototype'].includes(k)) fn(k, v); };
    const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
    const okId = id => typeof id === 'string' && /^[\w-]{1,30}$/.test(id);
    each(d?.marks, (cid, parts) => each(parts, (id, rows) => {
      if (okId(id) && Array.isArray(rows) && rows.length) (out.marks[cid] ||= {})[id] = rows.slice(0, 60).map(r => ({ n: str(r?.n, 80), s: str(r?.s, 12), o: str(r?.o, 12) || '100' }));
    }));
    each(d?.targets, (cid, v) => { if (clean(v) !== null) out.targets[cid] = str(v, 6); });
    each(d?.manual, (cid, v) => { if (v && typeof v === 'object') out.manual[cid] = { on: v.on === true, value: str(v.value, 6) }; });
    each(d?.confirmed, (cid, v) => { if (typeof v === 'string') out.confirmed[cid] = str(v, 60); });
    each(d?.summer, (cid, v) => { if (v === true) out.summer[cid] = true; });
    for (const x of (Array.isArray(d?.extras) ? d.extras : []).slice(0, 20)) {
      const id = str(x?.id, 30).trim();
      if (id && !out.extras.some(e => e.id === id)) out.extras.push({ id, name: str(x.name, 120).trim() || id, credits: x.credits === 1 ? 1 : 0.5 });
    }
    each(d?.schemes, (cid, s) => {
      const components = (Array.isArray(s?.components) ? s.components : []).filter(c => okId(c?.id) && Number(c.weight) > 0).slice(0, 20)
        .map(c => ({ id: c.id, name: str(c.name, 60) || 'Part', weight: Number(c.weight), items: Math.min(60, Math.max(1, Math.round(Number(c.items)) || 1)), drop: Math.max(0, Math.round(Number(c.drop)) || 0), bonus: c.bonus === true }));
      if (!components.length) return;
      const has = id => components.some(c => c.id === id);
      const rules = (Array.isArray(s.rules) ? s.rules : []).filter(r => Array.isArray(r?.of) && r.of.length && r.of.every(has) && Number.isFinite(Number(r.min)))
        .map(r => ({ of: [...r.of], min: Number(r.min), ...(Number.isFinite(r.cap) ? { cap: r.cap } : {}), ...(r.each === true ? { each: true } : {}), ...(r.any === true ? { any: true } : {}) }));
      out.schemes[cid] = { components, rules, notes: (Array.isArray(s.notes) ? s.notes : []).map(n => str(n, 300)).filter(Boolean), ...(s.shift && has(s.shift.from) && has(s.shift.to) ? { shift: { from: s.shift.from, to: s.shift.to } } : {}) };
    });
    return out;
  }
  // WRIT 2130F and WRIT 2130G are the same course taken at different times.
  const baseCode = id => String(id).trim().toUpperCase().replace(/\s+/g, ' ').replace(/(\d)\s*[A-Z](\/[A-Z])?$/, '$1');
  // list: [{credits, value}] ignoring courses with no value yet. Western counts a grade under 40 as 40 in this average.
  function weightedAverage(list) {
    const have = list.filter(c => c.value !== null && c.value !== undefined);
    const cr = have.reduce((a, c) => a + c.credits, 0);
    return cr ? have.reduce((a, c) => a + Math.max(40, c.value) * c.credits, 0) / cr : null;
  }
  return { pct, average, course, need, finalWith, ruleStatus, weightedAverage, clean, tidy, baseCode };
})();
if (typeof module !== 'undefined') module.exports = GradeEngine;
