/*
  The key info at the top of the calculator: 2026 progression sheets, dates, forms and links.
  Every address was opened on the day in `checked`. Update that date when you check them again.

  sheets   one per program, using the same names as routeCatalog in catalog.js
  dates    { date, until, text, fullYear }  until = last day of a range; fullYear = only shown with a full-year course
           Past dates disappear by themselves.
  pinned   always visible, after the progression sheet. The rest opens with "More links".
*/
const gradeLinks = (() => {
  const ENG = 'https://www.eng.uwo.ca/', SHEET = ENG + 'files/undergraduate/2023-Progression-Sheets/', FORM = 'https://uwo.kualibuildca.com/app/';
  const overload = FORM + 'builder/#/app/5e7cdaeeac6234001a2232e6/run', absence = 'https://studentservices.uwo.ca/secure/oneexperience/login.cfm';
  const advisor = 'https://outlook.office365.com/book/UndergraduateServicesOffice@uwoca.onmicrosoft.com/', outlines = ENG + 'Electrical/undergraduate/course_outlines.html';
  return {
    checked: '2026-12-30',
    sheets: {
      base: { text: 'Electrical, Option A', url: SHEET + 'ECE_OPA_Year_1_in_2025-or-later-FW2026.pdf' },
      ivey: { text: 'Electrical and Business, Option B', url: SHEET + 'ECE_OPB_and-Business_Year_1_Sept-2025-or-later-FW2026.pdf' },
      bme: { text: 'Electrical and Biomedical', url: SHEET + 'ECE_OPH-and-BME_Year_1_January2026.pdf' },
      aise: { text: 'Electrical and AI Systems, Option M', url: SHEET + 'ECE-and-AISE_OPM_yr_1_2025_or_later_26.pdf' }
    },
    allSheets: ENG + 'Electrical/undergraduate/Current-Students/Program-Progression-Sheets.html',
    datesUrl: 'https://registrar.uwo.ca/resources/important_dates_and_deadlines.html',
    dates: [
      { date: '2027-01-04', text: 'Classes start again' },
      { date: '2027-01-12', text: 'Last day to add or drop a winter course' },
      { date: '2027-02-01', text: 'Last day to drop a full-year course without penalty', fullYear: true },
      { date: '2027-02-13', until: '2027-02-21', text: 'Reading week' },
      { date: '2027-03-29', text: 'Last day to drop a winter course without penalty' }, // Western's pages give March 29 and 30, so the earlier one is used
      { date: '2027-04-09', text: 'Classes end' },
      { date: '2027-04-12', until: '2027-04-30', text: 'Final exams' }
    ],
    pinned: [
      { text: 'Overload or full lab', url: overload },
      { text: 'Missed a test', url: absence },
      { text: 'Book an advisor', url: advisor }
    ],
    groups: [
      { title: 'Adding and dropping courses', links: [
        { text: 'Special permission form', url: overload, note: 'For an overload, a full course or lab, or a missing prerequisite. It goes to your instructor, the department, then your counsellor. Once approved, add the course yourself in Student Center.' },
        { text: 'Timetable conflict form', url: FORM + 'builder/#/app/5e7bc843fe41eb001afcedb4/run', note: 'Both instructors have to agree.' },
        { text: 'Add or drop form', url: FORM + 'builder/#/app/5f4d0f2b0f4f1d83716cc2e8/run' },
        { text: 'Course at another university (PDF)', url: ENG + 'files/undergraduate/forms/letter-of-permission-fillable.pdf', note: 'Letter of permission.' },
        { text: 'Co-op course permission', url: FORM + '68ded353eff6d3028febd137/run' },
        { text: 'How registration works', url: ENG + 'undergraduate/upper-year/course-registration.html' }
      ] },
      { title: 'When something goes wrong', links: [
        { text: 'Student absence form', url: absence, note: 'If you were sick, send documents within 48 hours of what you missed.' },
        { text: 'Absence rules', url: ENG + 'undergraduate/academic-consideration-for-absences.html' },
        { text: 'Medical certificate (PDF)', url: ENG + 'undergraduate/academic-support-and-accommodations/SMC-Feb-2025.pdf' },
        { text: 'Request relief from a decision', url: FORM + 'builder/app/63d0256b46a42a4f1ea28772/run', note: 'For academic decisions, such as a grade or your progression.' },
        { text: 'Engineering student wellness', url: ENG + 'undergraduate/Engineering-Student-Wellness/index.html' }
      ] },
      { title: 'Planning your degree', sheets: true, links: [
        { text: 'All progression sheets', url: ENG + 'Electrical/undergraduate/Current-Students/Program-Progression-Sheets.html', note: 'Use an older one if you started before September 2025.' },
        { text: 'Progression rules', url: ENG + 'undergraduate/academic-support-and-accommodations/progression-requirements.html' },
        { text: 'Non-technical electives', url: ENG + 'undergraduate/upper-year/electives.html' },
        { text: 'Academic Calendar', url: 'https://www.westerncalendar.uwo.ca/' }
      ] },
      { title: 'Everyday', links: [
        { text: 'ECE course outlines', url: outlines },
        { text: 'OWL Brightspace', url: 'https://westernu.brightspace.com/d2l/home' },
        { text: 'Student Center', url: 'https://student.uwo.ca/' },
        { text: 'Draft My Schedule', url: 'https://draftmyschedule.uwo.ca/login.cfm' },
        { text: 'Course timetable', url: 'https://studentservices.uwo.ca/secure/timetables/mastertt/ttindex.cfm' },
        { text: 'Exam schedule', url: 'https://registrar.uwo.ca/academics/examinations/exam_schedule.html', note: 'April’s is posted in mid-February.' },
        { text: 'Tutors', url: ENG + 'undergraduate/academic-support-and-accommodations/tutor-information.html' },
        { text: 'All engineering forms', url: ENG + 'undergraduate/online-forms/index.html' }
      ] }
    ],
    contact: 'Engineering Undergraduate Services: Spencer Engineering Building, room 2097, 519-661-2130.'
  };
})();
if (typeof module !== 'undefined') module.exports = { gradeLinks };
