'use strict';
/* The standalone page: program setup, course list, theme and pages. The calculator itself is in calc/. */
const $ = id => document.getElementById(id);
const PREFIX = 'ee-grades.v1.';
const memory = {};
const store = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? memory[key] ?? fallback; } catch { return memory[key] ?? fallback; } },
  save(key, value) { memory[key] = value; try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { GradeCalc.toast('This browser is blocking storage, so marks last for this visit only.'); } }
};
const html = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- which courses ---------- */
function tidySetup(s) {
  if (!s || !routeCatalog[s.program]) return null;
  const text = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const custom = (Array.isArray(s.custom) ? s.custom : []).map(c => ({ id: text(c?.id, 30), name: text(c?.name, 120), term: ['A', 'B', 'AB'].includes(c?.term) ? c.term : 'A', color: '#b75d24' })).filter(c => c.id && !courseCatalog.some(k => k.id === c.id)).slice(0, 20);
  const known = id => courseCatalog.some(c => c.id === id) || custom.some(c => c.id === id), ids = v => (Array.isArray(v) ? v : []).filter(id => typeof id === 'string' && known(id));
  return { program: s.program, writing: s.writing === 'G' ? 'G' : 'F', added: ids(s.added), removed: ids(s.removed), custom };
}
let setup = tidySetup(store.read('setup', null));
const saveSetup = () => store.save('setup', setup);
const allCourses = () => [...courseCatalog, ...(setup?.custom || [])];
const isWriting = id => id.startsWith('WRIT 2130');
const hasWriting = program => routeCatalog[program].courses.some(isWriting);
const routeCourses = () => routeCatalog[setup.program].courses.map(id => (isWriting(id) ? 'WRIT 2130' + setup.writing : id));
function myCourses() {
  const ids = new Set([...routeCourses(), ...setup.custom.map(c => c.id), ...setup.added]);
  setup.removed.forEach(id => ids.delete(id));
  return allCourses().filter(c => ids.has(c.id));
}
function toggleCourse(id, on) {
  setup.added = setup.added.filter(x => x !== id); setup.removed = setup.removed.filter(x => x !== id);
  if (on && !routeCourses().includes(id) && !setup.custom.some(c => c.id === id)) setup.added.push(id);
  if (!on) setup.removed.push(id);
  saveSetup();
}

/* ---------- setup ---------- */
const writingPicker = name => `<fieldset class="writing"><legend>When are you taking WRIT 2130?</legend><div>${[['F', 'Fall'], ['G', 'Winter'], ['S', 'I took it in summer']].map(([v, t]) => `<label class="pick"><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('')}</div></fieldset>`;
function renderSetup() {
  const about = { base: 'The regular route', aise: 'With Artificial Intelligence Systems', bme: 'With Biomedical Engineering', ivey: 'With Ivey / AEO, includes BUS 2257' };
  $('setupPage').innerHTML = `<h1>Pick your program</h1><p class="lead">This loads your second-year courses with their weights and must-pass clauses. You can change any of it later.</p>
    <form><fieldset class="programs">${Object.entries(routeCatalog).map(([k, r]) => `<label class="pick"><input type="radio" name="program" value="${k}" ${k === 'base' ? 'checked' : ''}><span><b>${html(r.label)}</b><small>${about[k]}</small></span></label>`).join('')}</fieldset>${writingPicker('writing')}<label class="summer"><input type="checkbox" name="summer"> I took other courses in summer</label><button class="start">Start</button></form>`;
  const form = $('setupPage').querySelector('form'), writing = form.querySelector('.writing');
  const sync = () => { const p = form.program.value; writing.hidden = !hasWriting(p); form.writing.value = p === 'aise' ? 'G' : 'F'; };
  form.querySelectorAll('[name=program]').forEach(r => r.onchange = sync); sync();
  form.onsubmit = e => { e.preventDefault(); setup = { program: form.program.value, writing: form.writing.value === 'G' ? 'G' : 'F', added: [], removed: [], custom: [] }; saveSetup(); if (hasWriting(setup.program) && form.writing.value === 'S') calculator.addSummer('WRIT 2130F'); show('grades'); if (form.summer.checked) calculator.openSummer(); };
}

/* ---------- course list ---------- */
function openCourses(note = '') {
  const mine = new Set(myCourses().map(c => c.id)), box = $('coursesDialog');
  const row = c => `<label class="course"><input type="checkbox" value="${html(c.id)}" ${mine.has(c.id) ? 'checked' : ''}><b>${html(c.id)}</b><small>${html(c.name)}</small>${setup.custom.includes(c) ? `<button type="button" data-delete="${html(c.id)}">Delete</button>` : ''}</label>`;
  const inRoute = new Set([...routeCourses(), ...setup.custom.map(c => c.id), ...setup.added]);
  box.innerHTML = `<div class="dhead"><h2 id="coursesTitle">Program and courses</h2><button type="button" class="gc-btn" data-close>Done</button></div>
    <h3>Program</h3><select aria-label="Program" data-program>${Object.entries(routeCatalog).map(([k, r]) => `<option value="${k}" ${k === setup.program ? 'selected' : ''}>${html(r.label)}</option>`).join('')}</select>
    <h3>In your list</h3>${allCourses().filter(c => inRoute.has(c.id)).map(row).join('')}
    <h3>Other second-year courses</h3>${allCourses().filter(c => !inRoute.has(c.id)).map(row).join('')}
    <h3>Add a course that is not here</h3><form class="add"><label>Course name<input name="name" required maxlength="120"></label><label>Code<input name="code" required maxlength="30" placeholder="GEOG 1100B"></label><label>When<select name="term"><option value="A">Fall</option><option value="B">Winter</option><option value="AB">Full year</option><option value="S">Summer</option></select></label><button class="gc-btn">Add course</button></form><p class="note" role="status">${html(note)}</p>`;
  const again = (text, y = box.scrollTop) => { openCourses(text); box.scrollTop = y; calculator.refresh(); paintHeader(); };
  box.querySelector('[data-close]').onclick = () => box.close();
  box.querySelector('[data-program]').onchange = e => { setup.program = e.target.value; setup.writing = setup.program === 'aise' ? 'G' : 'F'; setup.added = []; setup.removed = []; saveSetup(); again('Program changed. Your marks are kept.'); };
  box.querySelectorAll('[type=checkbox]').forEach(el => el.onchange = () => { toggleCourse(el.value, el.checked); again(`${el.value} ${el.checked ? 'added' : 'hidden. Its marks are kept'}.`); });
  box.querySelectorAll('[data-delete]').forEach(b => b.onclick = e => { e.preventDefault(); setup.custom = setup.custom.filter(c => c.id !== b.dataset.delete); setup = tidySetup(setup); saveSetup(); again(`${b.dataset.delete} deleted.`); });
  box.querySelector('form').onsubmit = e => {
    e.preventDefault(); const f = e.target, id = f.elements.code.value.trim().toUpperCase().replace(/\s+/g, ' ');
    if (!id || !f.elements.name.value.trim()) return;
    if (allCourses().some(c => c.id === id)) return again(`${id} is already in the list above.`);
    if (f.elements.term.value === 'S') { calculator.addSummer(id, f.elements.name.value.trim()); return again(`${id} added to Summer. Open it to type your final grade.`); }
    setup.custom.push({ id, name: f.elements.name.value.trim(), term: f.elements.term.value, color: '#b75d24' }); saveSetup(); again(`${id} added. Open it to enter its weights.`);
  };
  if (!box.open) box.showModal();
}

/* ---------- pages ---------- */
const calculator = GradeCalc.mount($('calculator'), {
  courses: () => (setup ? myCourses() : []), allCourses: () => (setup ? allCourses() : []), semesterOf: c => c.term, read: store.read, save: store.save,
  program: () => setup?.program, editCourses: () => openCourses(), report: () => show('feedback'),
  setup: () => setup, restoreSetup: s => { setup = tidySetup(s) || setup; saveSetup(); paintHeader(); }
});
const feedback = Feedback.mount($('feedbackForm'), { labels: ['grades'], read: store.read, save: store.save, toast: GradeCalc.toast });
feedback.renderInbox($('feedbackList'));

let page = '';
function paintHeader() {
  const light = document.documentElement.dataset.theme === 'light'; $('themeButton').textContent = light ? 'Dark mode' : 'Light mode';
}
function show(next) {
  page = !setup ? 'setup' : next === 'feedback' ? 'feedback' : 'grades';
  $('setupPage').hidden = page !== 'setup'; $('gradesPage').hidden = page !== 'grades'; $('feedbackPage').hidden = page !== 'feedback';
  if (page === 'feedback') $('feedbackButton').setAttribute('aria-current', 'page'); else $('feedbackButton').removeAttribute('aria-current');
  if (page === 'setup') renderSetup(); if (page === 'grades') calculator.refresh();
  paintHeader(); window.scrollTo(0, 0);
  const hash = page === 'feedback' ? '#feedback' : ''; if (location.hash !== hash) try { history.replaceState(null, '', location.pathname + location.search + hash); } catch { /* some previews block this */ }
}
$('feedbackButton').onclick = () => show('feedback');
$('themeButton').onclick = () => { const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = next; try { localStorage.setItem('ee-grades.theme', next); } catch { /* theme lasts for this visit */ } paintHeader(); };
document.querySelector('.logo').onclick = e => { e.preventDefault(); show('grades'); };
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
show(location.hash.slice(1));
