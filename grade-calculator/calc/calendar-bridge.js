'use strict';
/*
  Joins the grade calculator to the EE Calendar without editing any of the calendar's own files except the tags in index.html.
  Load it last. It wraps the calendar's render() and showDetails(), and reads: activeCourses, courses, prefs, courseSemester, selectedRoute, events, read, persist.
  If one of those is renamed in app.js, this file is the only place to update.

  A calendar event can name the graded part it belongs to, e.g. part: 'midterms' (ids are in grading.js).
  Without one, the event type is used to guess: Assignment, Quiz, Lab, Test, Exam.
*/
(() => {
  const main = document.querySelector('main'), calendarPage = main.querySelector('.content');
  const el = (html, before) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const n = t.content.firstChild; before.before(n); return n; };
  const pageHtml = (id, title, text, inner) => `<div class="content" id="${id}" hidden><section class="page-heading"><div><div class="eyebrow">YEAR 2 / 2026–27</div><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div></section>${inner}</div>`;
  const slot = document.createComment(''); calendarPage.after(slot);
  const pages = {
    grades: el(pageHtml('gradesPage', 'Grades', '', '<div id="calculator"></div>'), slot),
    feedback: el(pageHtml('feedbackPage', 'Feedback', 'Found a wrong date or weight, or want something added? Say so here.', '<div id="feedbackForm"></div>'), slot)
  };
  const coursesNav = document.getElementById('coursesNav');
  const nav = {
    grades: el('<button class="nav" id="gradesNav">∑ <span>Grades</span></button>', coursesNav),
    feedback: el('<button class="nav" id="feedbackNav">✎ <span>Feedback</span></button>', coursesNav.nextSibling)
  };
  const inbox = document.createElement('section'); inbox.className = 'gf-inbox'; calendarPage.querySelector('footer').before(inbox);

  let page = '';
  const calendarRender = render, calendarDetails = showDetails;
  const visible = c => prefs[c.id]?.enabled !== false;
  const calculator = GradeCalc.mount(document.getElementById('calculator'), {
    courses: () => activeCourses().filter(visible), allCourses: () => courses, semesterOf: courseSemester,
    program: () => selectedRoute, summerHint: 'To hide its deadlines as well, untick it in the sidebar.', read, save: persist,
    events: c => events.filter(e => e.course === c.id && (e.section === 'all' || e.section === prefs[c.id].section)).map(e => ({ ...e, sample: String(e.id).startsWith('route-sample-') })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    openEvent: id => showDetails(id), editCourses: () => coursesNav.click(), report: () => { feedback.setAbout('grades'); go('feedback'); }
  });
  const feedback = Feedback.mount(document.getElementById('feedbackForm'), { labels: ['calendar', 'grades'], read, save: persist, toast: GradeCalc.toast });
  feedback.renderInbox(inbox);

  // "10% of your grade" beside each deadline.
  function addWeights() {
    calendarPage.querySelectorAll('.event-row[data-event]').forEach(row => {
      const e = events.find(x => x.id === row.dataset.event), p = e && calculator.part(e.course, e.type, e.part), meta = row.querySelector('.event-meta');
      if (p && meta) { const s = document.createElement('span'); s.className = 'event-worth'; s.textContent = `· ${p.about ? 'about ' : ''}${Math.round(p.worth * 10) / 10}% of your grade`; meta.append(s); }
    });
  }
  function sync() {
    calendarPage.hidden = page !== '';
    for (const k of Object.keys(pages)) { pages[k].hidden = page !== k; nav[k].classList.toggle('active', page === k); }
    inbox.hidden = !admin;
    if (page) { document.getElementById('scheduleNav').classList.remove('active'); document.getElementById('adminNav').classList.remove('active'); document.getElementById('pageLabel').textContent = page === 'grades' ? 'Grades' : 'Feedback'; }
    const hash = page ? '#' + page : ''; if (location.hash !== hash) try { history.replaceState(null, '', location.pathname + location.search + hash); } catch { /* some previews block this */ }
  }
  function go(next) { page = next; if (page) admin = false; render(); window.scrollTo(0, 0); }
  function openGrades(course, part) { go('grades'); calculator.open(course, part); }

  render = () => { calendarRender(); addWeights(); sync(); if (page === 'grades') calculator.refresh(); };
  showDetails = id => {
    calendarDetails(id);
    const e = events.find(x => x.id === id), p = calculator.part(e.course, e.type, e.part), info = document.querySelector('#detailContent .detail-info');
    if (!info || !activeCourses().some(c => c.id === e.course && visible(c))) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'gc-btn main'; b.textContent = p ? `Enter this mark (${p.name}, ${p.about ? 'about ' : ''}${Math.round(p.worth * 10) / 10}%)` : `Open ${e.course} in Grades`;
    b.onclick = () => { document.getElementById('detailDialog').close(); openGrades(e.course, p?.id); };
    info.append(b);
  };
  nav.grades.onclick = () => go('grades');
  nav.feedback.onclick = () => { feedback.setAbout(page === 'grades' ? 'grades' : 'calendar'); go('feedback'); };
  // Runs before the calendar's own click handlers, so they draw the calendar page again.
  for (const id of ['scheduleNav', 'adminNav']) document.getElementById(id).addEventListener('click', () => { page = ''; }, true);
  const fromHash = () => (pages[location.hash.slice(1)] ? location.hash.slice(1) : '');
  window.addEventListener('hashchange', () => { if (fromHash() !== page) go(fromHash()); });
  go(fromHash());
})();
