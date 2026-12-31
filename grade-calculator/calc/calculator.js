'use strict';
/*
  The grade calculator. It knows nothing about the page it sits in: GradeCalc.mount(element, host) draws it,
  and `host` tells it which courses to show and where to save.

  host.courses()          courses to show: [{ id, name, term, color }]
  host.allCourses()       optional: every course the page knows, so any of them can be marked as taken in summer
  host.summerHint         optional: extra line for the summer window
  host.semesterOf(course) 'A', 'B' or 'AB'
  host.program()          optional: 'base', 'aise', 'bme' or 'ivey', to pick the progression sheet in links.js
  host.read(key, fallback) / host.save(key, value)
  host.events(course)     optional: [{ id, title, date, type, sample }] sorted by date
  host.openEvent(id)      optional
  host.editCourses()      optional: opens the page's own course picker
  host.report()           optional: opens feedback
  host.setup() / host.restoreSetup(data)   optional: extra settings to include in a backup

  Returns { refresh, open(courseId, partId), part(courseId, type), openSummer, addSummer(id, name), toast }.
*/
const GradeCalc = (() => {
  const E = GradeEngine;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const one = v => (v === null || v === undefined ? '—' : (Math.round(v * 10 + 1e-6) / 10).toFixed(1));
  const pc = v => (v === null || v === undefined ? '—' : one(v) + '%');
  const trim = v => String(Math.round(v * 100) / 100);
  const copy = v => JSON.parse(JSON.stringify(v));
  const sel = (attr, v) => `[data-${attr}="${CSS.escape(v)}"]`;
  const RULE_WORDS = { met: 'Safe', failed: 'Missed', risk: 'Below the line', open: 'Still to come' };
  const ORDER = ['S', 'A', 'AB', 'B'];
  const SUMMER_URL = 'https://www.eng.uwo.ca/undergraduate/first-year/first_year_progression_requirements.html';
  const PROGRESSION_URL = 'https://www.eng.uwo.ca/undergraduate/academic-support-and-accommodations/progression-requirements.html';
  // Shown by "See an example", inside what-if mode so nothing is saved.
  const EXAMPLE = {
    'ECE 2205A': { homework: [88, 92, 79, 85, 90], midterms: [64, 71] },
    'ECE 2277A': { labs: [85, 78, 92], project: [88], midterm: [58] },
    'ECE 2240A': { labs: [55, 61, 52, 58, 60], project: [81] },
    'NMM 2270A': { quizzes: [72, 80, 66], midterm: [69] },
    'CS 1027A': { assignments: [94, 88, 90, 97], labs: [100, 100, 100, 100, 90, 100, 80, 100, 100, 100], midterm: [76], final: [81] },
    'AISE 2205A': { labs: [100, 95, 90, 100, 85, 90], demos: [88, 92], midterm: [74], bonus: [100, 100, 50] }
  };

  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const shortDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const outlineScheme = id => gradingCatalog[id] || null;
  const plain = name => name.replace(' (optional)', '');
  function itemName(comp, i, count) {
    const name = plain(comp.name);
    return count <= 1 ? name : `${name.replace(/quizzes$/i, m => (m[0] === 'Q' ? 'Quiz' : 'quiz')).replace(/([^s])s$/, '$1')} ${i + 1}`;
  }
  const blankRows = comp => Array.from({ length: Math.max(1, comp.items || 1) }, (_, i) => ({ n: itemName(comp, i, comp.items || 1), s: '', o: '100' }));

  /* ---------- toast with undo ---------- */
  let toastBox, toastTimer;
  function toast(text, undo) {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'gc-toast'; toastBox.setAttribute('role', 'status'); document.body.append(toastBox); }
    toastBox.textContent = text;
    if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = () => { toastBox.hidden = true; undo(); }; toastBox.append(b); }
    toastBox.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastBox.hidden = true; }, undo ? 8000 : 3500);
  }
  // Inside a claude.ai artifact plain downloads are blocked, so ask that page for a save instead.
  async function saveFile(name, text) {
    if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) return false; await d.save({ filename: name, data: text }); return true; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
  }

  function mount(root, host) {
    let saved = E.tidy(host.read('grades', {})), trial = null;
    let view = Number(today().slice(5, 7)) >= 9 ? 'A' : 'B'; // the semester tab
    let at = null, detail = false; // the open course, and whether a narrow page is showing it
    let linksOpen = false, moreOpen = false;
    const partAt = new Map(), drafts = new Map(); // the open part of each course, and unsaved weight edits
    const data = () => trial || saved;
    const commit = () => { if (!trial) host.save('grades', saved); };

    /* ---------- reading ---------- */
    const isSummer = (id, d = data()) => Boolean(d.summer[id]) || d.extras.some(x => x.id === id);
    const semesterOf = (c, d = data()) => (isSummer(c.id, d) ? 'S' : host.semesterOf(c));
    const known = () => (host.allCourses ? host.allCourses() : host.courses());
    // Summer courses, then the page's own list without anything already taken in summer.
    function courses(d = data()) {
      const summer = [...known().filter(c => d.summer[c.id]), ...d.extras.map(x => ({ ...x, term: 'S', color: '#b75d24' }))];
      const taken = new Set(summer.map(c => E.baseCode(c.id)));
      return [...summer, ...host.courses().filter(c => !taken.has(E.baseCode(c.id)))];
    }
    const schemeOf = (id, d = data()) => d.schemes[id] || outlineScheme(id);
    const creditsOf = c => c.credits ?? outlineScheme(c.id)?.credits ?? (c.term === 'AB' ? 1 : 0.5);
    const rowsFor = (id, comp, d = data()) => (d.marks[id]?.[comp.id]?.length ? d.marks[id][comp.id] : blankRows(comp));
    const marksFor = (id, scheme, d = data()) => Object.fromEntries(scheme.components.map(c => [c.id, rowsFor(id, c, d)]));
    function resultFor(c, d = data()) {
      const manual = d.manual[c.id];
      if (manual?.on) { const v = E.clean(manual.value); return { manual: true, current: v, max: v ?? 100, complete: v !== null, passing: v === null ? null : v >= 50, rules: [], blocked: false }; }
      const scheme = schemeOf(c.id, d);
      return scheme ? E.course(scheme, marksFor(c.id, scheme, d)) : null;
    }
    // v: 'S', 'A', 'B', or 'Y' for the whole year
    function inView(c, v, d = data()) { const s = semesterOf(c, d); return v === 'Y' ? s !== 'S' || d.countSummer : v === 'S' ? s === 'S' : s === v || s === 'AB'; }
    // A full-year course puts half its credit in each semester.
    const weightIn = (c, v, d) => (v !== 'Y' && semesterOf(c, d) === 'AB' ? creditsOf(c) / 2 : creditsOf(c));
    function averages(v, d = data()) {
      const list = courses(d).filter(c => inView(c, v, d)).map(c => ({ c, r: resultFor(c, d), credits: weightIn(c, v, d) }));
      return { list, now: E.weightedAverage(list.map(x => ({ credits: x.credits, value: x.r?.current ?? null }))), best: E.weightedAverage(list.map(x => ({ credits: x.credits, value: x.r ? x.r.max : 100 }))), started: list.filter(x => x.r && x.r.current !== null) };
    }
    const anyMarks = () => courses().some(c => { const r = resultFor(c); return r && r.current !== null; });

    /* ---------- changing ---------- */
    function editRows(id, comp, change) { const rows = copy(rowsFor(id, comp)); change(rows); (data().marks[id] ||= {})[comp.id] = rows; commit(); }
    // Runs a change that can be undone from the toast.
    function act(text, change) {
      const before = copy(data()), wasTrial = Boolean(trial);
      change(); commit(); render();
      toast(text, () => { if (wasTrial) trial = before; else { trial = null; saved = before; } drafts.clear(); commit(); render(); });
    }

    /* ---------- words ---------- */
    function ruleText(rule, scheme) {
      const names = rule.of.map(id => scheme.components.find(c => c.id === id)).filter(Boolean).map(c => plain(c.name));
      const what = rule.any ? `At least ${rule.min}% on one of: ${names.join(', ')}` : rule.each ? `At least ${rule.min}% on every item in ${names.join(', ')}` : names.length > 1 ? `${names.join(' and ')} averaging at least ${rule.min}%` : `${names[0]} at least ${rule.min}%`;
      return { what, otherwise: Number.isFinite(rule.cap) ? `Otherwise your course mark stops at ${rule.cap}.` : 'Required to pass the course.' };
    }
    const leftName = (scheme, r) => (r.left.length === 1 ? 'the ' + plain(scheme.components.find(c => c.id === r.left[0]).name).toLowerCase() : 'everything left');

    /* ---------- key info at the top ---------- */
    const away = 'target="_blank" rel="noopener noreferrer"';
    const range = d => (d.until ? `${shortDate(d.date)} to ${d.until.slice(5, 7) === d.date.slice(5, 7) ? Number(d.until.slice(8)) : shortDate(d.until)}` : shortDate(d.date));
    function infoHtml() {
      const L = gradeLinks, program = L.sheets[host.program?.()] ? host.program() : 'base';
      const fullYear = courses().some(c => semesterOf(c) === 'AB');
      const dates = L.dates.filter(d => (d.until || d.date) >= today() && (!d.fullYear || fullYear));
      const item = l => `<li><a href="${esc(l.url)}" ${away}>${esc(l.text)}</a>${l.note ? `<small>${esc(l.note)}</small>` : ''}</li>`;
      return `<div class="gc-bar">${[{ text: '2026 progression sheet', url: L.sheets[program].url }, ...L.pinned].map(l => `<a href="${esc(l.url)}" ${away}>${esc(l.text)}</a>`).join('')}<button type="button" class="gc-link" data-links aria-expanded="${linksOpen}">${linksOpen ? 'Close links' : 'More links'}</button></div>
        ${linksOpen ? `<div class="gc-links"><div><h3>Coming up</h3><ul>${dates.map(d => `<li><b>${range(d)}</b><small>${esc(d.text)}</small></li>`).join('')}<li><a href="${L.datesUrl}" ${away}>Confirm with the registrar</a></li></ul></div>${L.groups.map(g => `<div><h3>${esc(g.title)}</h3><ul>${(g.sheets ? Object.entries(L.sheets).map(([k, x]) => item({ text: x.text, url: x.url, note: k === program ? '2026 sheet (PDF), for your program' : '2026 sheet (PDF)' })).join('') : '') + g.links.map(item).join('')}</ul></div>`).join('')}
          <p class="gc-hint">Forms ask for your Western sign-in. ${esc(L.contact)} Links checked ${shortDate(L.checked)}, ${L.checked.slice(0, 4)}.</p></div>` : ''}`;
    }
    function paintInfo() {
      slot('info').innerHTML = infoHtml();
      const b = slot('info').querySelector('[data-links]');
      b.onclick = () => { linksOpen = !linksOpen; paintInfo(); slot('info').querySelector('[data-links]').focus(); };
    }

    /* ---------- the blocks: width = weight, height = mark ---------- */
    const shortName = name => { const w = plain(name).split(' '), last = w[w.length - 1]; const s = /^exam$/i.test(last) ? w[0] : /^\d+$/.test(last) ? w.slice(-2).join(' ') : last; return s[0].toUpperCase() + s.slice(1); };
    // Which typed marks are not counted because lower ones are dropped.
    function dropped(comp, rows) {
      const keep = Math.max(1, rows.length - (comp.drop || 0)), order = rows.map((x, i) => [E.pct(x), i]).filter(x => x[0] !== null).sort((a, b) => b[0] - a[0]);
      return new Set(order.slice(keep).map(x => x[1]));
    }
    const column = (p, off, label) => `<i${p === null ? ' class="gap"' : off ? ' class="off"' : ''} style="--h:${p === null ? 0 : Math.max(0, Math.min(100, p))}%" title="${esc(label)}"></i>`;
    function columnsOf(comp, rows) { const off = dropped(comp, rows); return rows.map((x, i) => { const p = E.pct(x); return column(p, off.has(i), `${x.n || plain(comp.name)}: ${p === null ? 'no mark yet' : one(p) + '%' + (off.has(i) ? ', dropped' : '')}`); }).join(''); }
    // The must-pass line drawn on a part: the highest one that applies to it.
    const lineFor = (r, id) => r.rules.filter(x => !x.any && x.of.includes(id)).sort((a, b) => b.min - a.min)[0];
    function blocksHtml(c, r, scheme, marks, active) {
      const target = E.clean(data().targets[c.id]), n = target === null || r.complete ? null : E.need(scheme, marks, target), aim = n?.state === 'need' ? n.value : null;
      const lines = scheme.components.some(x => lineFor(r, x.id)), drop = scheme.components.some(x => dropped(x, marks[x.id]).size);
      const key = [lines ? '<span><i class="k-rule"></i>Must-pass line</span>' : '', aim !== null ? `<span><i class="k-aim"></i>Needed for ${trim(target)}%</span>` : '', drop ? '<span><i class="k-off"></i>Dropped</span>' : ''].join('');
      return `<div class="gc-blocks" role="group" aria-label="Parts of ${esc(c.id)}">${scheme.components.map(x => {
        const w = r.weights[x.id], avg = E.average(x, marks[x.id]), line = lineFor(r, x.id), mark = avg.avg === null ? '–' : Math.round(avg.avg) + '%';
        const say = `${plain(x.name)}, ${x.bonus ? 'bonus, ' : ''}${w === 0 ? 'moved to the final' : `worth ${trim(w)}%`}, ${avg.avg === null ? 'no marks yet' : 'average ' + one(avg.avg) + '%'}${line ? `, must-pass line ${line.min}%` : ''}`;
        return `<button type="button" class="gc-block${x.bonus ? ' bonus' : ''}" data-block="${esc(x.id)}" aria-pressed="${x.id === active}" aria-label="${esc(say)}" title="${esc(say)}" style="flex-grow:${Math.max(1, w)}"><b class="gc-avg${avg.avg === null ? ' none' : ''}">${mark}</b><span class="gc-plot">${columnsOf(x, marks[x.id])}${line ? `<u class="${line.status}" style="bottom:${line.min}%"></u>` : ''}${aim !== null && !x.bonus && w > 0 && avg.share < 1 - 1e-7 ? `<s style="bottom:${Math.min(100, aim)}%"></s>` : ''}</span><span class="gc-cap"><b>${esc(shortName(x.name))}</b><small>${x.bonus ? '+' : ''}${trim(w)}%</small></span></button>`;
      }).join('')}</div>${key ? `<p class="gc-key">${key}</p>` : ''}${trial || anyMarks() ? '' : '<p class="gc-hint">Each block is one part of the course, as wide as its weight. Click one and type your marks. <button type="button" class="gc-link" data-example>See an example</button></p>'}`;
    }

    /* ---------- course list ---------- */
    const slot = name => root.querySelector(`[data-slot="${name}"]`);
    const itemOf = id => root.querySelector(sel('gc-course', id));
    const GROUPS = { S: 'Summer', A: 'Semester 1', AB: 'Full year', B: 'Semester 2' };
    const views = () => ['S', 'A', 'B'].filter(v => v !== 'S' || courses().some(c => isSummer(c.id)));
    const inTab = () => courses().filter(c => inView(c, view)).sort((x, y) => ORDER.indexOf(semesterOf(x)) - ORDER.indexOf(semesterOf(y)));
    const label = c => (isSummer(c.id) ? E.baseCode(c.id) : c.id);
    function paintOverall() {
      const a = averages('Y'), was = trial ? averages('Y', saved).now : null, missed = a.started.filter(x => x.r.blocked), low = a.started.filter(x => !x.r.blocked && x.r.current < 50 - 1e-7);
      const names = xs => (xs.length === 1 ? label(xs[0].c) : `${xs.length} courses`);
      let tone = 'met', word = a.list.length && a.list.every(x => x.r?.complete) ? 'Good standing' : 'On track so far';
      if (missed.length) { tone = 'failed'; word = `Must-pass clause missed in ${names(missed)}`; }
      else if (low.length) { tone = 'risk'; word = `${names(low)} below 50%`; }
      else if (a.now !== null && a.now < 60 - 1e-7) { tone = 'risk'; word = 'Below the 60% you need'; }
      slot('overall').innerHTML = `<h2>Overall average</h2><b class="gc-big${a.now === null ? ' none' : ''}">${a.now === null ? '–' : pc(a.now)}</b><div>${a.started.length ? `<p><span class="gc-pill ${tone}">${word}</span> ${trial && was !== null && one(was) !== one(a.now) ? `Saved marks: ${pc(was)}` : `Highest you can still reach: ${pc(a.best)}`}</p>` : '<p>It appears here once you type your first mark.</p>'}<p class="gc-hint">You need 60% for the year and a pass in every course.${a.started.some(x => x.r.current < 40) ? ' A course under 40 counts as 40 here.' : ''} <a href="${PROGRESSION_URL}" ${away}>Rules</a></p></div>`;
      root.querySelectorAll('[data-view]').forEach(b => { b.querySelector('b').textContent = pc(averages(b.dataset.view).now); });
    }
    function paintItem(c) {
      const el = itemOf(c.id); if (!el) return;
      const r = resultFor(c), scheme = schemeOf(c.id), bad = r?.rules.find(x => x.status === 'failed') || r?.rules.find(x => x.status === 'risk');
      const now = el.querySelector('[data-part="now"]'), flag = el.querySelector('[data-part="flag"]');
      now.textContent = pc(r?.current); now.className = r?.passing === false ? 'bad' : (r?.current ?? null) === null ? 'none' : '';
      flag.textContent = bad ? (bad.status === 'failed' ? 'Must-pass clause missed' : 'Below a must-pass line') : !scheme && !r ? 'Needs weights' : r?.manual && r.current === null ? 'Needs your final grade' : '';
      flag.className = 'gc-flag ' + (bad?.status || '');
    }

    /* ---------- the open course ---------- */
    const work = () => slot('work');
    function activePart(c, scheme) {
      const marks = marksFor(c.id, scheme), has = scheme.components.find(x => x.id === partAt.get(c.id));
      const pick = has || scheme.components.find(x => E.average(x, marks[x.id]).share < 1 - 1e-7) || scheme.components[0];
      partAt.set(c.id, pick.id); return pick;
    }
    const usesMarks = c => Boolean(schemeOf(c.id)) && !data().manual[c.id]?.on && !drafts.has(c.id);
    // Everything that changes while typing. The boxes themselves are left alone so the cursor stays put.
    function paintWork(c) {
      const box = work(), part = name => box.querySelector(`[data-part="${name}"]`), r = resultFor(c), was = trial ? resultFor(c, saved)?.current ?? null : null;
      part('grade').innerHTML = `<b class="gc-big${r?.passing === false ? ' bad' : (r?.current ?? null) === null ? ' none' : ''}">${(r?.current ?? null) === null ? '–' : pc(r.current)}</b>${trial && was !== null && one(was) !== one(r?.current) ? `<small>saved: ${pc(was)}</small>` : ''}`;
      if (!usesMarks(c)) return;
      const scheme = schemeOf(c.id), marks = marksFor(c.id, scheme), comp = activePart(c, scheme), rows = marks[comp.id], w = r.weights[comp.id];
      part('blocks').innerHTML = blocksHtml(c, r, scheme, marks, comp.id);
      part('alerts').innerHTML = r.rules.filter(x => ['failed', 'risk'].includes(x.status)).map(x => { const t = ruleText(x, scheme); return `<p class="gc-alert ${x.status}"><b>${RULE_WORDS[x.status]}:</b> ${esc(t.what)}. ${esc(x.status === 'failed' ? (Number.isFinite(x.cap) ? `Your course mark now stops at ${x.cap}.` : 'This is required to pass the course.') : t.otherwise)}</p>`; }).join('');
      part('aim').hidden = r.complete;
      part('aim-text').innerHTML = aimText(c, scheme, marks, r);
      // The part being typed in
      const n = Math.max(1, rows.length - (comp.drop || 0)), avg = E.average(comp, rows);
      part('worth').textContent = w === 0 ? 'not counted: moved to the final' : `${n > 1 ? trim(w / n) + '% each' : trim(w) + '% of your grade'}${w !== comp.weight ? ', with the midterm moved here' : ''}`;
      part('total').textContent = avg.avg === null || w === 0 ? '' : `${comp.bonus ? '+' : ''}${trim(avg.avg / 100 * w * avg.share)} of ${trim(w)} marks`;
      const over = rows.some(m => E.pct(m) > 100), junk = rows.some(m => String(m.s).trim() !== '' && E.pct(m) === null);
      part('warn').textContent = junk ? 'One mark is not a number, so it is not counted.' : over ? 'One mark is over 100%. Check the “out of” number.' : '';
      box.querySelectorAll('[data-share]').forEach((el, i) => { const p = E.pct(rows[i]); el.textContent = p === null ? '' : `${one(p)}%`; });
      if (part('rules')) part('rules').innerHTML = r.rules.map(x => `<li class="${x.status}"><div>${esc(ruleText(x, scheme).what)}<small>${Number.isFinite(x.cap) ? `or your mark stops at ${x.cap}` : 'or you do not pass'}</small></div><span>${RULE_WORDS[x.status]}</span></li>`).join('');
    }
    // One sentence: what the rest has to average for the target, or for a pass when there is no target yet.
    function aimText(c, scheme, marks, r) {
      if (r.blocked) return 'A must-pass clause was missed, so this course can’t be passed on these marks.';
      const target = E.clean(data().targets[c.id]), t = target ?? 50, n = E.need(scheme, marks, t), where = esc(leftName(scheme, r));
      const goal = target === null ? 'To pass, you' : 'You';
      return { need: `${goal} need <b>${one(n.value)}%</b> on ${where}.`, done: target === null ? 'You have already passed, even with zeros on the rest.' : 'You already have it, even with zeros on the rest.', bonus: 'Only possible with bonus marks.', no: `Out of reach. The highest you can still get is <b>${pc(r.max)}</b>.` }[n.state];
    }

    function marksHtml(c, scheme) {
      const comp = activePart(c, scheme), rows = rowsFor(c.id, comp), count = rows.length - (comp.drop || 0);
      const hint = [comp.bonus ? 'Bonus' : '', comp.drop && count > 0 ? `Best ${count} of ${rows.length} count` : '', comp.guess ? 'The outline does not say how many there are, so add or remove rows to match your course' : ''].filter(Boolean).join('. ');
      return `<div class="gc-between"><h3>${esc(comp.name)} <span data-part="worth"></span></h3>${scheme.components.length > 1 ? '<span class="gc-step"><button type="button" class="gc-x" data-step="-1" aria-label="Previous part">‹</button><button type="button" class="gc-x" data-step="1" aria-label="Next part">›</button></span>' : ''}</div>${hint ? `<p class="gc-hint">${hint}.</p>` : ''}
        ${rows.map((row, i) => `<div class="gc-mark"><input class="gc-name" maxlength="80" value="${esc(row.n)}" data-mark="${esc(comp.id)}:${i}:n" aria-label="Name of ${esc(row.n)}"><span class="gc-score"><input inputmode="decimal" autocomplete="off" value="${esc(row.s)}" data-mark="${esc(comp.id)}:${i}:s" aria-label="${esc(row.n)} score"><span>/</span><input inputmode="decimal" autocomplete="off" value="${esc(row.o)}" data-mark="${esc(comp.id)}:${i}:o" aria-label="${esc(row.n)} out of"></span><span class="gc-share" data-share="${esc(comp.id)}:${i}"></span>${rows.length > 1 ? `<button type="button" class="gc-x" data-row-remove="${esc(comp.id)}:${i}" aria-label="Remove ${esc(row.n)}">×</button>` : '<span></span>'}</div>`).join('')}
        <p class="gc-warn" data-part="warn"></p><div class="gc-under">${comp.items === 1 && rows.length === 1 ? '' : `<button type="button" class="gc-link" data-row-add="${esc(comp.id)}">Add a mark</button>`}${trial ? '' : '<button type="button" class="gc-link" data-trial-start>Try a what-if</button>'}<span data-part="total"></span></div>`;
    }
    function editorHtml(c) {
      const draft = drafts.get(c.id), scheme = schemeOf(c.id), kept = scheme ? keptRules(scheme) : [];
      const cols = [['name', 'Part'], ['weight', 'Weight %'], ['items', 'How many'], ['drop', 'Drop lowest'], ['min', 'Must get %'], ['cap', 'Or stops at']];
      return `<form class="gc-editor"><h4>Weights for ${esc(c.id)}</h4><p class="gc-hint">Copy these from your outline. “Must get” is for clauses like “at least 50% on the final”. “Or stops at” is the course mark you are held to if you miss it.</p>
        <div class="gc-scroll"><table><thead><tr>${cols.map(x => `<th>${x[1]}</th>`).join('')}<th>Bonus</th><th></th></tr></thead><tbody>${draft.map((d, i) => `<tr>${cols.map(([k, label]) => `<td><input ${k === 'name' ? 'maxlength="60"' : 'inputmode="decimal"'} value="${esc(d[k])}" data-draft="${i}:${k}" aria-label="${label}, part ${i + 1}"></td>`).join('')}<td><input type="checkbox" data-draft="${i}:bonus" ${d.bonus ? 'checked' : ''} aria-label="Part ${i + 1} is bonus"></td><td><button type="button" class="gc-x" data-draft-remove="${i}" aria-label="Remove part ${i + 1}">×</button></td></tr>`).join('')}</tbody></table></div>
        <div class="gc-between"><button type="button" class="gc-add" data-draft-add>+ Add a part</button><span data-draft-total></span></div>
        ${kept.length ? `<p class="gc-hint">Also kept from the outline: ${kept.map(r => { const t = ruleText(r, scheme); return esc(t.what + (Number.isFinite(r.cap) ? ` (or ${r.cap})` : '')); }).join('; ')}.</p>` : ''}
        <div class="gc-actions"><button class="gc-btn main" type="submit">Save weights</button><button class="gc-btn" type="button" data-draft-cancel>Cancel</button>${data().schemes[c.id] && outlineScheme(c.id) ? '<button class="gc-btn" type="button" data-draft-reset>Back to the outline</button>' : ''}</div></form>`;
    }
    // Everything that is not needed day to day, behind one line.
    function moreHtml(c) {
      const d = data(), scheme = schemeOf(c.id), manual = d.manual[c.id]?.on, own = d.schemes[c.id], outline = outlineScheme(c.id)?.outline, old = !own && outline?.status === 'older';
      const from = !scheme || manual ? '' : `<p>${own ? 'You edited these weights.' : `Weights are from the <a href="${esc(outline.url)}" ${away}>${esc(outline.label)}</a>, read ${shortDate(outlinesRead)}, ${outlinesRead.slice(0, 4)}.${old ? (d.confirmed[c.id] === outline.label ? ' You said they match your course.' : ' This year may be different.') : ''}`}</p>${(scheme.notes || []).map(n => `<p>${esc(n)}</p>`).join('')}`;
      return `<details class="gc-more"${moreOpen ? ' open' : ''}><summary>Weights and options</summary>${from}<div class="gc-actions">${old && scheme && !manual && d.confirmed[c.id] !== outline.label ? '<button type="button" class="gc-btn" data-confirm-outline>They match my outline</button>' : ''}${scheme ? '<button class="gc-btn" type="button" data-edit-weights>Edit weights</button>' : ''}<button class="gc-btn" type="button" data-manual>${manual ? (scheme ? 'Use my marks' : 'Use weights instead') : 'Type a final grade instead'}</button>${isSummer(c.id) ? '<button class="gc-btn" type="button" data-not-summer>Not a summer course</button>' : ''}${d.marks[c.id] ? '<button class="gc-btn danger" type="button" data-clear-marks>Clear marks</button>' : ''}</div></details>`;
    }
    function workHtml(c) {
      const d = data(), scheme = schemeOf(c.id), manual = d.manual[c.id], sem = semesterOf(c), outline = outlineScheme(c.id)?.outline;
      const tag = sem === 'S' || manual?.on ? '' : d.schemes[c.id] ? '<span class="gc-tag">Your weights</span>' : outline?.status === 'older' && d.confirmed[c.id] !== outline.label ? `<span class="gc-tag warn">${esc(outline.label)}</span>` : '';
      const head = `<button type="button" class="gc-link gc-back" data-back>‹ All courses</button><div class="gc-title"><div><h2 tabindex="-1">${esc(label(c))}</h2><p>${esc(c.name)}${tag}</p></div><div class="gc-now" data-part="grade"></div></div>`;
      if (drafts.has(c.id)) return head + editorHtml(c);
      if (manual?.on) return `${head}<label class="gc-final">Final course grade (%)<input inputmode="decimal" value="${esc(manual.value)}" data-manual-value></label><p class="gc-hint">${isSummer(c.id) ? 'Summer sections can use different weights, so your final grade is the safest thing to enter.' : 'Your marks are kept. Switch back any time.'}</p>${moreHtml(c)}`;
      if (!scheme) return `${head}<p>There is no outline for this course yet. Add the weights from your syllabus and it works like the others.</p><div class="gc-actions gc-first"><button class="gc-btn main" type="button" data-edit-weights>Add weights</button><button class="gc-btn" type="button" data-manual>Type a final grade instead</button>${isSummer(c.id) ? '<button class="gc-btn" type="button" data-not-summer>Not a summer course</button>' : ''}</div>`;
      const next = (host.events?.(c) || []).filter(e => e.date >= today()).slice(0, 3);
      return `${head}<div data-part="alerts"></div><div data-part="blocks"></div>
        <div class="gc-part" data-part="marks">${marksHtml(c, scheme)}</div>
        <div class="gc-aim" data-part="aim"><label>Aim for <input inputmode="decimal" autocomplete="off" placeholder="80" value="${esc(d.targets[c.id] ?? '')}" data-target aria-label="Target grade for ${esc(label(c))}"> %</label><p data-part="aim-text" role="status"></p></div>
        ${scheme.rules?.length ? '<div class="gc-part"><h3>Must-pass clauses</h3><ul class="gc-rules" data-part="rules"></ul></div>' : ''}
        ${next.length ? `<div class="gc-part"><h3>Next on the calendar</h3>${next.map(e => `<button type="button" class="gc-event" data-event-open="${esc(e.id)}"><b>${esc(e.title)}</b><small>${shortDate(e.date)}, ${esc(e.type.toLowerCase())}${e.sample ? ', sample' : ''}</small></button>`).join('')}</div>` : ''}
        ${moreHtml(c)}`;
    }

    /* ---------- weight editor ---------- */
    // The table shows one plain minimum per part. Anything else (group averages, second thresholds) is kept as it was.
    const simple = r => r.of.length === 1 && !r.each && !r.any;
    function keptRules(scheme) { const seen = new Set(); return (scheme.rules || []).filter(r => { if (simple(r) && !seen.has(r.of[0])) { seen.add(r.of[0]); return false; } return true; }); }
    function draftFrom(id) {
      const scheme = schemeOf(id);
      if (!scheme) return [['Assignments', 5], ['Midterm', 1], ['Final exam', 1]].map(([name, items]) => ({ id: '', name, weight: '', items, drop: '', min: '', cap: '', bonus: false }));
      return scheme.components.map(comp => { const rule = (scheme.rules || []).find(r => simple(r) && r.of[0] === comp.id); return { id: comp.id, name: comp.name, weight: comp.weight, items: data().marks[id]?.[comp.id]?.length || comp.items || 1, drop: comp.drop || '', min: rule?.min ?? '', cap: rule?.cap ?? '', bonus: Boolean(comp.bonus) }; });
    }
    const draftTotal = draft => draft.filter(d => !d.bonus).reduce((a, d) => a + (E.clean(d.weight) || 0), 0);
    function saveDraft(c) {
      const draft = drafts.get(c.id).filter(d => d.name.trim() || String(d.weight).trim()), old = schemeOf(c.id), num = v => E.clean(v);
      if (!draft.length || draft.some(d => !d.name.trim() || !(num(d.weight) > 0))) return toast('Each part needs a name and a weight above 0.');
      if (Math.abs(draftTotal(draft) - 100) > 0.01) return toast(`Weights add to ${trim(draftTotal(draft))}%. They need to add to 100%, not counting bonus.`);
      if (draft.some(d => num(d.cap) !== null && num(d.min) === null)) return toast('“Or stops at” needs a “Must get” mark beside it.');
      const used = new Set(draft.map(d => d.id).filter(Boolean));
      draft.forEach(d => { if (!d.id) { let n = 1; while (used.has('part' + n)) n++; d.id = 'part' + n; used.add(d.id); } });
      const components = draft.map(d => { const items = Math.min(60, Math.max(1, Math.round(num(d.items) || 1))); return { id: d.id, name: d.name.trim(), weight: num(d.weight), items, drop: Math.min(Math.max(0, Math.round(num(d.drop) || 0)), items - 1), bonus: d.bonus }; });
      const rules = draft.filter(d => num(d.min) !== null).map(d => ({ of: [d.id], min: num(d.min), ...(num(d.cap) !== null ? { cap: num(d.cap) } : {}) })).concat(old ? keptRules(old).filter(r => r.of.every(id => used.has(id))) : []);
      act(`${c.id} weights saved`, () => {
        data().schemes[c.id] = { components, rules, notes: old?.notes || [], ...(old?.shift && used.has(old.shift.from) && used.has(old.shift.to) ? { shift: old.shift } : {}) };
        // Match saved rows to the new count without dropping a mark already typed in.
        for (const comp of components) {
          const rows = data().marks[c.id]?.[comp.id]; if (!rows) continue;
          while (rows.length > comp.items && E.pct(rows[rows.length - 1]) === null) rows.pop();
          while (rows.length < comp.items) rows.push({ n: itemName(comp, rows.length, comp.items), s: '', o: '100' });
        }
        drafts.delete(c.id);
      });
    }

    /* ---------- events on the open course ---------- */
    function bindWork(c) {
      const box = work(), scheme = schemeOf(c.id);
      const on = (s, ev, fn) => box.querySelectorAll(s).forEach(el => el.addEventListener(ev, e => fn(el, e)));
      const repaint = () => { paintWork(c); bindBlocks(); paintItem(c); paintOverall(); };
      const redraw = focus => { renderWork(c); paintItem(c); paintOverall(); if (focus) work().querySelector(focus)?.focus(); };
      const comp = id => scheme.components.find(x => x.id === id);
      const firstEmpty = () => { const all = [...work().querySelectorAll('[data-mark$=":s"]')]; (all.find(x => !x.value) || all[0])?.focus(); };
      const goTo = (id, focus) => { partAt.set(c.id, id); redraw(focus); };
      function bindBlocks() { box.querySelectorAll('[data-block]').forEach(b => { b.onclick = () => { goTo(b.dataset.block); firstEmpty(); }; }); const eg = box.querySelector('[data-example]'); if (eg) eg.onclick = startExample; }
      const more = box.querySelector('.gc-more'); if (more) more.ontoggle = () => { moreOpen = more.open; };
      on('[data-back]', 'click', () => { detail = false; paintPane(); itemOf(c.id)?.focus(); });
      on('[data-step]', 'click', el => { const list = scheme.components, i = list.findIndex(x => x.id === partAt.get(c.id)); goTo(list[(i + Number(el.dataset.step) + list.length) % list.length].id, `[data-step="${el.dataset.step}"]`); });
      on('[data-target]', 'input', el => { if (E.clean(el.value) === null) delete data().targets[c.id]; else data().targets[c.id] = el.value; commit(); repaint(); });
      on('[data-mark]', 'input', el => { const [id, i, key] = el.dataset.mark.split(':'); editRows(c.id, comp(id), rows => { rows[i][key] = el.value; }); repaint(); });
      // "18/24" typed in the score box fills both boxes.
      on('[data-mark$=":s"]', 'change', el => {
        const m = el.value.match(/^\s*([\d.,]+)\s*\/\s*([\d.,]+)\s*$/); if (!m) return;
        const [id, i] = el.dataset.mark.split(':'); editRows(c.id, comp(id), rows => { rows[i].s = m[1]; rows[i].o = m[2]; });
        el.value = m[1]; box.querySelector(sel('mark', `${id}:${i}:o`)).value = m[2]; repaint();
      });
      // Enter goes to the next box, then on to the next part.
      on('[data-mark]', 'keydown', (el, e) => {
        if (e.key !== 'Enter') return; e.preventDefault(); el.dispatchEvent(new Event('change'));
        const all = [...box.querySelectorAll('[data-mark$=":s"]')], at2 = all.findIndex(x => x.dataset.mark === el.dataset.mark.replace(/:[^:]*$/, ':s'));
        if (all[at2 + 1]) return all[at2 + 1].focus();
        const next = scheme.components[scheme.components.findIndex(x => x.id === partAt.get(c.id)) + 1]; if (next) { goTo(next.id); firstEmpty(); }
      });
      on('[data-row-add]', 'click', el => { const x = comp(el.dataset.rowAdd); let n = 0; editRows(c.id, x, rows => { n = rows.length; rows.push({ n: itemName(x, n, 2), s: '', o: '100' }); }); redraw(sel('mark', `${x.id}:${n}:s`)); });
      on('[data-row-remove]', 'click', el => { const [id, i] = el.dataset.rowRemove.split(':'), row = rowsFor(c.id, comp(id))[i]; act(`${row.n} removed`, () => editRows(c.id, comp(id), rows => rows.splice(Number(i), 1))); });
      on('[data-event-open]', 'click', el => host.openEvent?.(el.dataset.eventOpen));
      on('[data-trial-start]', 'click', startTrial);
      on('[data-manual]', 'click', () => { const m = data().manual[c.id] || { on: false, value: '' }; data().manual[c.id] = { ...m, on: !m.on }; commit(); redraw('[data-manual-value]'); });
      on('[data-not-summer]', 'click', () => act(`${label(c)} is no longer a summer course`, () => { const d = data(); delete d.summer[c.id]; delete d.manual[c.id]; d.extras = d.extras.filter(x => x.id !== c.id); }));
      on('[data-manual-value]', 'input', el => { data().manual[c.id].value = el.value; commit(); repaint(); });
      on('[data-confirm-outline]', 'click', () => act(`Thanks. ${c.id} is marked as checked`, () => { data().confirmed[c.id] = outlineScheme(c.id).outline.label; }));
      on('[data-clear-marks]', 'click', () => act(`${c.id} marks cleared`, () => { delete data().marks[c.id]; partAt.delete(c.id); }));
      on('[data-edit-weights]', 'click', () => { drafts.set(c.id, draftFrom(c.id)); redraw('[data-draft]'); });
      bindBlocks();
      if (!drafts.has(c.id)) return;
      const draft = drafts.get(c.id), total = box.querySelector('[data-draft-total]');
      const showTotal = () => { const t = draftTotal(draft); total.textContent = `Total ${trim(t)}%`; total.className = Math.abs(t - 100) < 0.01 ? 'ok' : 'off'; };
      on('[data-draft]', 'input', el => { const [i, key] = el.dataset.draft.split(':'); draft[i][key] = key === 'bonus' ? el.checked : el.value; showTotal(); });
      on('[data-draft-add]', 'click', () => { draft.push({ id: '', name: '', weight: '', items: 1, drop: '', min: '', cap: '', bonus: false }); redraw(`[data-draft="${draft.length - 1}:name"]`); });
      on('[data-draft-remove]', 'click', el => { draft.splice(Number(el.dataset.draftRemove), 1); redraw('[data-draft-add]'); });
      on('[data-draft-cancel]', 'click', () => { drafts.delete(c.id); redraw('[data-edit-weights]'); });
      on('[data-draft-reset]', 'click', () => act(`${c.id} is back to the outline`, () => { delete data().schemes[c.id]; drafts.delete(c.id); }));
      on('.gc-editor', 'submit', (el, e) => { e.preventDefault(); saveDraft(c); });
      showTotal();
    }
    function renderWork(c) { const box = work(); box.dataset.open = c.id; box.innerHTML = workHtml(c); paintWork(c); bindWork(c); }
    // On a narrow page only the list or the course is shown.
    function paintPane() { root.querySelector('.gc').classList.toggle('detail', detail); }
    function select(id) {
      at = id; detail = true; paintPane();
      root.querySelectorAll('[data-gc-course]').forEach(el => el.setAttribute('aria-current', String(el.dataset.gcCourse === id)));
      renderWork(courses().find(c => c.id === id));
      if (getComputedStyle(slot('rail')).display === 'none') { root.querySelector('.gc').scrollIntoView({ block: 'start' }); work().querySelector('h2').focus({ preventScroll: true }); }
    }

    /* ---------- summer courses ---------- */
    function openSummer() {
      const box = root.querySelector('[data-summer-box]'), d = data();
      const valueOf = id => (d.manual[id]?.on ? d.manual[id].value : '');
      // One line per course, whichever term letter it carries. The version already in use comes first.
      const rows = [], seen = new Set();
      const mine = new Set(host.courses().map(c => E.baseCode(c.id)));
      for (const c of [...known().filter(c => d.summer[c.id]), ...host.courses(), ...known()]) { const base = E.baseCode(c.id); if (!seen.has(base)) { seen.add(base); rows.push({ id: c.id, base, name: c.name, on: Boolean(d.summer[c.id]), grade: valueOf(c.id), mine: mine.has(base) }); } }
      let extras = d.extras.map(x => ({ ...x, grade: valueOf(x.id) })), note = '';
      const gradeBox = (key, label, value) => `<input inputmode="decimal" autocomplete="off" placeholder="Grade" value="${esc(value)}" data-grade="${key}" aria-label="Final grade for ${esc(label)}">`;
      const line = (r, i) => `<div class="gc-pick"><label><input type="checkbox" data-pick="${i}" ${r.on ? 'checked' : ''}><span><b>${esc(r.base)}</b> ${esc(r.name)}</span></label>${r.on ? gradeBox('r' + i, r.base, r.grade) : ''}</div>`;
      function draw(focus) {
        const y = box.scrollTop, list = want => rows.map((r, i) => (r.mine === want ? line(r, i) : '')).join('');
        box.innerHTML = `<form><div class="gc-between"><h3>Courses you took in summer</h3><button type="button" class="gc-x" data-close-summer aria-label="Close">×</button></div>
          <p class="gc-hint">Tick a course and type your final grade. It leaves fall and winter and gets a Summer tab.${host.summerHint ? ' ' + esc(host.summerHint) : ''}</p>
          <h4>From your program</h4>${list(true)}${rows.some(r => !r.mine) ? `<h4>Other second-year courses</h4>${list(false)}` : ''}
          <h4>Any other course</h4>${extras.map((x, i) => `<div class="gc-pick"><span><b>${esc(x.id)}</b> ${esc(x.name === x.id ? '' : x.name)} <small>${x.credits} credit</small></span>${gradeBox('x' + i, x.id, x.grade)}<button type="button" class="gc-x" data-extra-remove="${i}" aria-label="Remove ${esc(x.id)}">×</button></div>`).join('')}
          <div class="gc-extra"><input data-new="id" maxlength="30" placeholder="Code, like PSYCH 1000" aria-label="Course code"><input data-new="name" maxlength="120" placeholder="Name (optional)" aria-label="Course name"><select data-new="credits" aria-label="Credits"><option value="0.5">0.5 credit</option><option value="1">1.0 credit</option></select><button type="button" class="gc-btn" data-extra-add>Add</button></div>
          <p class="gc-note" role="status">${esc(note)}</p><div class="gc-actions gc-sticky"><button class="gc-btn main" type="submit">Save</button><button type="button" class="gc-btn" data-close-summer>Cancel</button></div></form>`;
        box.scrollTop = y;
        box.querySelectorAll('[data-close-summer]').forEach(b => b.onclick = () => box.close());
        box.querySelectorAll('[data-pick]').forEach(el => el.onchange = () => { rows[el.dataset.pick].on = el.checked; note = ''; draw(el.checked ? `[data-grade="r${el.dataset.pick}"]` : `[data-pick="${el.dataset.pick}"]`); });
        box.querySelectorAll('[data-grade]').forEach(el => el.oninput = () => { const k = el.dataset.grade; (k[0] === 'r' ? rows : extras)[k.slice(1)].grade = el.value; });
        box.querySelectorAll('[data-extra-remove]').forEach(b => b.onclick = () => { extras.splice(b.dataset.extraRemove, 1); draw('[data-new="id"]'); });
        const add = () => {
          const get = k => box.querySelector(`[data-new="${k}"]`).value.trim(), id = get('id').toUpperCase().replace(/\s+/g, ' '); if (!id) return false;
          const match = rows.findIndex(r => r.base === E.baseCode(id));
          if (match >= 0) { rows[match].on = true; note = `${rows[match].base} is in the list above, so it is ticked there.`; draw(`[data-grade="r${match}"]`); return true; }
          if (extras.some(x => E.baseCode(x.id) === E.baseCode(id))) { note = `${id} is already added.`; draw('[data-new="id"]'); return true; }
          extras.push({ id, name: get('name') || id, credits: get('credits') === '1' ? 1 : 0.5, grade: '' }); note = ''; draw(`[data-grade="x${extras.length - 1}"]`); return true;
        };
        box.querySelector('[data-extra-add]').onclick = add;
        box.querySelectorAll('[data-new]').forEach(el => el.onkeydown = e => { if (e.key === 'Enter' && el.tagName === 'INPUT') { e.preventDefault(); add(); } });
        box.querySelector('form').onsubmit = e => {
          e.preventDefault();
          if (box.querySelector('[data-new="id"]').value.trim()) return void add(); // a course typed but not added yet
          const bad = [...rows.filter(r => r.on), ...extras].find(r => { const v = E.clean(r.grade); return String(r.grade).trim() && (v === null || v < 0 || v > 100); });
          if (bad) { note = `Check the grade for ${bad.base || bad.id}. It should be between 0 and 100.`; return draw(`[data-grade="${rows.includes(bad) ? 'r' + rows.indexOf(bad) : 'x' + extras.indexOf(bad)}"]`); }
          box.close();
          act('Summer courses saved', () => {
            const now = data();
            const setGrade = (id, grade, isNew) => { if (String(grade).trim() || isNew || now.manual[id]?.on) now.manual[id] = { on: true, value: String(grade).trim() }; };
            for (const r of rows) {
              if (r.on) { setGrade(r.id, r.grade, !now.summer[r.id]); now.summer[r.id] = true; }
              else if (now.summer[r.id]) { delete now.summer[r.id]; delete now.manual[r.id]; }
            }
            for (const x of now.extras) if (!extras.some(e2 => e2.id === x.id)) { delete now.manual[x.id]; delete now.marks[x.id]; }
            extras.forEach(x => setGrade(x.id, x.grade, !now.extras.some(o => o.id === x.id)));
            now.extras = extras.map(({ id, name, credits }) => ({ id, name, credits }));
            const first = rows.find(r => r.on)?.id || extras[0]?.id; if (first) { at = first; view = 'S'; }
          });
        };
        if (focus) box.querySelector(focus)?.focus();
      }
      draw(); if (!box.open) box.showModal();
    }
    // Adds one course straight to summer, for pages with their own "add a course" form.
    function addSummer(id, name) {
      const c = known().find(x => E.baseCode(x.id) === E.baseCode(id)), d = data();
      if (c) d.summer[c.id] = true; else if (!d.extras.some(x => E.baseCode(x.id) === E.baseCode(id))) d.extras.push({ id, name: name || id, credits: 0.5 });
      d.manual[c ? c.id : id] ||= { on: true, value: '' }; commit(); at = c ? c.id : id; view = 'S'; render();
    }

    /* ---------- backup ---------- */
    const backupText = () => JSON.stringify({ app: 'ee-grades', version: 1, saved: new Date().toISOString(), grades: saved, ...(host.setup ? { setup: host.setup() } : {}) }, null, 1);
    function bindBackup() {
      const box = root.querySelector('[data-backup-box]'), say = t => { box.querySelector('[data-backup-note]').textContent = t; }, text = box.querySelector('textarea');
      root.querySelector('[data-backup]').onclick = () => { say(''); text.value = ''; box.showModal(); };
      box.querySelector('[data-backup-close]').onclick = () => box.close();
      box.querySelector('[data-backup-file]').onclick = async () => { try { say(await saveFile(`grades-backup-${today()}.json`, backupText()) ? 'File saved. Keep it somewhere you can find it.' : 'Files can’t be saved from here. Use Copy as text.'); } catch { say('The file was not saved.'); } };
      box.querySelector('[data-backup-copy]').onclick = async () => { try { await navigator.clipboard.writeText(backupText()); say('Copied. Paste it into your notes or into this box on another device.'); } catch { text.value = backupText(); text.select(); say('Select the text below and copy it.'); } };
      const load = raw => {
        let d; try { d = JSON.parse(raw); } catch { return say('That is not a grades backup.'); }
        if (d?.app !== 'ee-grades' || !d.grades) return say('That is not a grades backup.');
        const oldSetup = host.setup?.(), before = copy(saved);
        trial = null; drafts.clear(); saved = E.tidy(d.grades); commit(); if (d.setup) host.restoreSetup?.(d.setup);
        box.close(); render();
        toast('Backup loaded', () => { saved = before; commit(); if (oldSetup) host.restoreSetup?.(oldSetup); render(); });
      };
      box.querySelector('[type=file]').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(await f.text()); };
      box.querySelector('[data-backup-load]').onclick = () => load(text.value);
    }

    /* ---------- whole page ---------- */
    function startTrial() { trial = copy(saved); render(); }
    function startExample() {
      trial = copy(saved); const mine = courses().filter(c => EXAMPLE[c.id] && !isSummer(c.id));
      for (const c of mine) for (const comp of schemeOf(c.id).components) { const vals = EXAMPLE[c.id][comp.id]; if (vals) (trial.marks[c.id] ||= {})[comp.id] = blankRows(comp).map((row, i) => ({ ...row, s: vals[i] === undefined ? '' : String(vals[i]) })); }
      const first = mine.find(c => c.id === 'ECE 2277A') || mine[0];
      if (first) { trial.targets[first.id] = '80'; at = first.id; view = 'A'; partAt.delete(first.id); }
      render(); toast('Example marks loaded. Discard them when you are done.');
    }
    function paintTrial() {
      slot('trial').innerHTML = trial ? `<div class="gc-trial"><p><b>What-if mode.</b> Change anything. None of it is saved unless you keep it.</p><div><button type="button" class="gc-btn main" data-trial-keep>Keep these marks</button><button type="button" class="gc-btn" data-trial-drop>Discard</button></div></div>` : '';
      if (!trial) return;
      root.querySelector('[data-trial-keep]').onclick = () => { const next = trial; trial = null; act('What-if marks kept', () => { saved = next; }); };
      root.querySelector('[data-trial-drop]').onclick = () => { trial = null; drafts.clear(); render(); toast('What-if marks discarded'); };
    }
    const itemHtml = c => `<button type="button" class="gc-item" data-gc-course="${esc(c.id)}" aria-current="${c.id === at}"><span class="gc-code"><b>${esc(label(c))}</b><small>${semesterOf(c) === 'AB' ? 'Full year. ' : ''}${esc(c.name)}</small></span><b data-part="now"></b><small class="gc-flag" data-part="flag"></small></button>`;
    function render() {
      if (!views().includes(view)) view = 'A';
      const list = inTab(), tabs = views();
      if (!list.some(c => c.id === at)) { at = list[0]?.id ?? null; detail = false; }
      const active = root.contains(document.activeElement) ? document.activeElement.dataset : null, focus = active?.gcCourse ? sel('gc-course', active.gcCourse) : active?.view ? sel('view', active.view) : '', scroll = window.scrollY;
      root.innerHTML = `<div class="gc"><section class="gc-info" data-slot="info" aria-label="Key links and dates"></section>
        <section class="gc-overall" data-slot="overall" aria-label="Overall average"></section><div data-slot="trial"></div>
        <div class="gc-tabs" role="group" aria-label="Choose a semester">${tabs.map(v => `<button type="button" data-view="${v}" aria-pressed="${v === view}"><span>${GROUPS[v]}</span> <b></b></button>`).join('')}</div>
        <div class="gc-panes"><div class="gc-rail" data-slot="rail">${list.map(itemHtml).join('') || `<p class="gc-empty">No courses in ${GROUPS[view].toLowerCase()}.</p>`}
          ${view === 'S' ? `<label class="gc-check"><input type="checkbox" data-count-summer ${data().countSummer ? 'checked' : ''}><span>Count in overall average</span></label><p class="gc-hint">Western’s year average runs September to April. <a href="${SUMMER_URL}" ${away}>Its rule</a></p>` : ''}
          <div class="gc-under">${host.editCourses ? '<button type="button" class="gc-link" data-edit-courses>Edit courses</button>' : ''}<button type="button" class="gc-link" data-summer>Summer courses</button></div></div>
          <div class="gc-work" data-slot="work"${at ? '' : ' hidden'}></div></div>
        <div class="gc-foot"><p>Marks are saved in this browser only. These are estimates; your official mark comes from the course.</p><div class="gc-under"><button type="button" class="gc-link" data-backup>Backup</button>${host.report ? '<button type="button" class="gc-link" data-report>Report a mistake</button>' : ''}<button type="button" class="gc-link danger" data-reset>Clear everything</button></div></div>
        <dialog class="gc-dialog" data-summer-box aria-label="Courses you took in summer"></dialog>
        <dialog class="gc-dialog" data-backup-box aria-label="Backup"><div class="gc-between"><h3>Backup</h3><button type="button" class="gc-x" data-backup-close aria-label="Close">×</button></div>
          <h4>Save a copy</h4><div class="gc-actions"><button type="button" class="gc-btn main" data-backup-file>Save as a file</button><button type="button" class="gc-btn" data-backup-copy>Copy as text</button></div>
          <h4>Load a copy</h4><p class="gc-hint">This replaces what is here now. You can undo it.</p><label class="gc-file">Choose a backup file<input type="file" accept=".json,application/json"></label><label>Or paste the text<textarea rows="4" spellcheck="false"></textarea></label><button type="button" class="gc-btn" data-backup-load>Load pasted text</button><p class="gc-note" data-backup-note role="status"></p></dialog></div>`;
      paintInfo(); paintTrial(); paintOverall(); paintPane();
      list.forEach(paintItem);
      if (at) renderWork(list.find(c => c.id === at));
      root.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { view = b.dataset.view; detail = false; render(); }; });
      const count = root.querySelector('[data-count-summer]'); if (count) count.onchange = () => { data().countSummer = count.checked; commit(); paintOverall(); };
      root.querySelectorAll('[data-gc-course]').forEach(b => { b.onclick = () => select(b.dataset.gcCourse); });
      const wire = (s, fn) => { const el = root.querySelector(s); if (el) el.onclick = fn; };
      wire('[data-summer]', openSummer); wire('[data-edit-courses]', () => host.editCourses()); wire('[data-report]', () => host.report());
      wire('[data-reset]', () => act('Everything cleared', () => { drafts.clear(); partAt.clear(); if (trial) trial = E.tidy({}); else saved = E.tidy({}); }));
      bindBackup();
      if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
      window.scrollTo(0, scroll);
    }

    // Which graded part a calendar entry belongs to: an explicit part id, or a guess from its type.
    function part(courseId, type, partId) {
      const scheme = schemeOf(courseId, saved); if (!scheme || !courses(saved).some(c => c.id === courseId && !isSummer(c.id, saved))) return null;
      const pattern = { Assignment: /assignment|homework|problem/i, Quiz: /quiz/i, Lab: /^labs?( ex|$)/i, Test: /midterm|test/i, Exam: /final exam/i }[type];
      const comp = scheme.components.find(c => c.id === partId) || (pattern && scheme.components.find(c => pattern.test(c.name)));
      if (!comp) return null;
      const rows = rowsFor(courseId, comp, saved);
      return { id: comp.id, name: plain(comp.name), worth: comp.weight / Math.max(1, rows.length - (comp.drop || 0)), about: Boolean(comp.guess) };
    }
    function open(courseId, partId) {
      const c = courses().find(x => x.id === courseId); if (!c) return;
      if (!inView(c, view)) view = { S: 'S', B: 'B' }[semesterOf(c)] || 'A';
      at = courseId; detail = true; if (partId && schemeOf(courseId)?.components.some(x => x.id === partId)) partAt.set(courseId, partId);
      render(); root.querySelector('.gc-panes').scrollIntoView({ block: 'start' });
      if (partId) { const boxes = [...work().querySelectorAll('[data-mark$=":s"]')]; (boxes.find(b => !b.value) || boxes[0])?.focus(); }
    }
    render();
    return { refresh: render, open, part, openSummer, addSummer, toast };
  }
  return { mount, toast };
})();
