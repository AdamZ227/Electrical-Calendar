/*
  Weights and must-pass clauses, one entry per course code in catalog.js.

  TO ADD A NEW SYLLABUS: replace that course's entry and set status to 'current'.
  Keep component ids the same where you can: saved marks are stored under them.

  outline.status  'current' = this year's outline. 'older' = a past year's, shown as unconfirmed.
  components      weight = % of the course (all non-bonus weights add to 100)
                  items  = how many there are
                  guess  = true when the outline does not say how many, so items is a placeholder
                  drop   = how many lowest marks are dropped
                  bonus  = true for extra credit on top of 100
  shift           { from:'midterm', to:'final' } moves that weight to the final when it helps the
                  student, or when the midterm was not written
  rules           the must-pass clauses:
    { of:['final'], min:50, cap:48 }          average of these must reach min, or the course is capped
    { of:['labs'], min:50, each:true }        every single item must reach min
    { of:['mid','final'], min:50, any:true }  at least one of these must reach min
    cap is left out when the outline says "required to pass" without giving a number.
  notes           anything the calculator cannot work out by itself
*/
const outlinesRead = '2026-12-30'; // when the outlines below were last opened and copied in


const gradingCatalog = {
  'ECE 2205A': {
    outline: { label: 'Fall 2026 outline', status: 'current', url: 'https://www.eng.uwo.ca/Electrical/pdf/course_outlines/Outlines-26-27/Fall-26/ECE2205_Course_Outline_2026.pdf' },
    components: [
      { id: 'homework', name: 'Homework', weight: 25, items: 5 },
      { id: 'quizzes', name: 'Participation quizzes', weight: 5, items: 11 },
      { id: 'midterms', name: 'Midterms', weight: 20, items: 2 },
      { id: 'final', name: 'Final exam', weight: 50, items: 1 }
    ],
    rules: [{ of: ['final'], min: 50, cap: 48 }],
    notes: ['Midterm weight is never moved to the final or the other midterm.']
  },
  'ECE 2240A': {
    outline: { label: 'Fall 2026 outline', status: 'current', url: 'https://www.eng.uwo.ca/Electrical/pdf/course_outlines/Outlines-26-27/Fall-26/ECE2240A.pdf' },
    components: [
      { id: 'labs', name: 'Labs', weight: 50, items: 10 },
      { id: 'project', name: 'PCB project', weight: 20, items: 1 },
      { id: 'final', name: 'Final exam', weight: 30, items: 1 }
    ],
    rules: [{ of: ['labs'], min: 60 }, { of: ['final'], min: 50, cap: 48 }],
    notes: ['The outline lists 10 labs but also says two of them count as the project. Remove two rows if your section marks 8.']
  },
  'ECE 2277A': {
    outline: { label: 'Fall 2026 outline', status: 'current', url: 'https://www.eng.uwo.ca/Electrical/pdf/course_outlines/Outlines-26-27/Fall-26/ECE2277A.pdf' },
    components: [
      { id: 'labs', name: 'Labs', weight: 20, items: 3 },
      { id: 'project', name: 'Project', weight: 10, items: 1 },
      { id: 'midterm', name: 'Midterm (optional)', weight: 25, items: 1 },
      { id: 'final', name: 'Final exam', weight: 45, items: 1 }
    ],
    shift: { from: 'midterm', to: 'final' },
    rules: [{ of: ['final'], min: 50, cap: 48 }, { of: ['labs'], min: 50, cap: 48 }, { of: ['project'], min: 50, cap: 48 }]
  },
  'NMM 2270A': {
    outline: { label: 'Fall 2025 outline', status: 'older', url: 'https://www.physics.uwo.ca/pdfs/undergraduate/outlines_25_26/NMM%202270A.pdf' },
    components: [
      { id: 'quizzes', name: 'Quizzes', weight: 30, items: 4 },
      { id: 'midterm', name: 'Midterm', weight: 30, items: 1 },
      { id: 'final', name: 'Final exam', weight: 40, items: 1 }
    ],
    rules: []
  },
  'CS 1027A': {
    outline: { label: 'Fall 2025 outline', status: 'older', url: 'https://www.csd.uwo.ca/misc/outlines/2025-Fall/CS_1027A_FW25.pdf' },
    components: [
      { id: 'assignments', name: 'Assignments', weight: 32, items: 4 },
      { id: 'labs', name: 'Labs', weight: 8, items: 10, drop: 2 },
      { id: 'midterm', name: 'Midterm', weight: 20, items: 1 },
      { id: 'final', name: 'Final exam', weight: 40, items: 1 }
    ],
    rules: [
      { of: ['midterm', 'final'], min: 45, cap: 45 },
      { of: ['assignments'], min: 45, cap: 45 },
      { of: ['midterm', 'final'], min: 50, cap: 60 },
      { of: ['assignments'], min: 50, cap: 60 }
    ]
  },
  'WRIT 2130F': {
    outline: { label: 'Fall 2026 outline (section 650)', status: 'current', url: 'https://www.uwo.ca/writing/undergraduate/courses/pdfs/2026_fall/ws2130f-650_f26-johnston_public.pdf' },
    components: [
      { id: 'quizzes', name: 'Quizzes', weight: 15, items: 3, drop: 1 },
      { id: 'assignment1', name: 'Assignment 1', weight: 15, items: 1 },
      { id: 'presentation', name: 'Research presentation', weight: 10, items: 1 },
      { id: 'poster', name: 'Research poster', weight: 15, items: 1 },
      { id: 'essay', name: 'Research essay', weight: 15, items: 1 },
      { id: 'discussion', name: 'Tutorial discussion', weight: 10, items: 1 },
      { id: 'final', name: 'Final exam', weight: 20, items: 1 }
    ],
    rules: [],
    notes: ['This is the online section. Check that your section uses the same weights.']
  },
  'WRIT 2130G': {
    outline: { label: 'Fall 2026 outline for 2130F', status: 'older', url: 'https://www.uwo.ca/writing/undergraduate/courses/pdfs/2026_fall/ws2130f-650_f26-johnston_public.pdf' },
    components: [
      { id: 'quizzes', name: 'Quizzes', weight: 15, items: 3, drop: 1 },
      { id: 'assignment1', name: 'Assignment 1', weight: 15, items: 1 },
      { id: 'presentation', name: 'Research presentation', weight: 10, items: 1 },
      { id: 'poster', name: 'Research poster', weight: 15, items: 1 },
      { id: 'essay', name: 'Research essay', weight: 15, items: 1 },
      { id: 'discussion', name: 'Tutorial discussion', weight: 10, items: 1 },
      { id: 'final', name: 'Final exam', weight: 20, items: 1 }
    ],
    rules: []
  },
  'AISE 2205A': {
    outline: { label: 'Fall 2026 outline', status: 'current', url: 'https://www.eng.uwo.ca/Electrical/pdf/course_outlines/Outlines-26-27/Fall-26/AISE2205a-Course-Outline-Fall-2026.pdf' },
    components: [
      { id: 'labs', name: 'Lab exercises', weight: 10, items: 6 },
      { id: 'demos', name: 'Lab demonstrations', weight: 10, items: 2 },
      { id: 'midterm', name: 'Midterm', weight: 30, items: 1 },
      { id: 'final', name: 'Final exam', weight: 50, items: 1 },
      { id: 'bonus', name: 'Bonus quizzes', weight: 5, items: 5, bonus: true }
    ],
    rules: [{ of: ['labs'], min: 50, cap: 50 }],
    notes: ['The outline says failing the lab exercises limits you to 50 but does not give the lab pass mark. 50% is assumed here.']
  },
  'BME 3201A': {
    outline: { label: 'Fall 2025 outline', status: 'older', url: 'https://www.eng.uwo.ca/biomed/forms/course-outlines/2025-2026-BME-3201-Course-Outline-for-site.pdf' },
    components: [
      { id: 'reflections', name: 'Lecture reflections', weight: 10, items: 12 },
      { id: 'assignments', name: 'Assignments', weight: 30, items: 6 },
      { id: 'project', name: 'Design project', weight: 60, items: 6 }
    ],
    rules: [],
    notes: ['Assignments and project steps are treated as equal weight within each group.']
  },
  'BUS 2257': {
    credits: 1,
    outline: { label: '2026-27 outline', status: 'current', url: 'https://www.ivey.uwo.ca/media/0v5j45hj/main-campus-business-2257-course-outline-fw-2026-27.pdf' },
    components: [
      { id: 'midterm', name: 'Midterm', weight: 20, items: 1 },
      { id: 'midyear', name: 'Midyear exam', weight: 25, items: 1 },
      { id: 'report', name: 'Feasibility report', weight: 15, items: 1 },
      { id: 'presentation', name: 'Feasibility presentation', weight: 5, items: 1 },
      { id: 'contribution', name: 'Class contribution', weight: 10, items: 1 },
      { id: 'final', name: 'Final exam', weight: 25, items: 1 }
    ],
    rules: [{ of: ['midterm', 'midyear', 'final'], min: 50, any: true }],
    notes: ['You also need two research credit hours and every component completed. Missing over 25% of classes can cost you the contribution mark.']
  },
  'NMM 2276B': {
    outline: { label: 'Winter 2024 outline', status: 'older', url: 'https://physics.uwo.ca/pdfs/undergraduate/outlines_23_24/NMM2276b_2024_Outline.pdf' },
    components: [
      { id: 'assignments', name: 'Assignments', weight: 10, items: 6, drop: 1 },
      { id: 'midterm', name: 'Midterm', weight: 35, items: 1 },
      { id: 'final', name: 'Final exam', weight: 55, items: 1 }
    ],
    rules: []
  },
  'ECE 2231B': {
    outline: { label: 'Winter 2024 outline', status: 'older', url: 'https://www.eng.uwo.ca/Electrical/undergraduate/ECE-2231B-2023-24_approved.pdf' },
    components: [
      { id: 'homework', name: 'Homework', weight: 20, items: 4, guess: true },
      { id: 'labs', name: 'Labs', weight: 20, items: 4 },
      { id: 'report', name: 'Written report', weight: 10, items: 1 },
      { id: 'midterm', name: 'Midterm (optional)', weight: 10, items: 1 },
      { id: 'final', name: 'Final exam', weight: 40, items: 1 }
    ],
    shift: { from: 'midterm', to: 'final' },
    rules: [{ of: ['final'], min: 50, cap: 48 }, { of: ['labs'], min: 50, cap: 48 }]
  },
  'ECE 2233B': {
    outline: { label: 'Winter 2024 outline', status: 'older', url: 'https://www.eng.uwo.ca/Electrical/undergraduate/ECE-2233B-2023-24_approved.pdf' },
    components: [
      { id: 'labs', name: 'Labs', weight: 20, items: 4 },
      { id: 'midterm', name: 'Midterm', weight: 30, items: 1 },
      { id: 'final', name: 'Final exam', weight: 50, items: 1 }
    ],
    rules: [{ of: ['final'], min: 50, cap: 48 }]
  },
  'ECE 2236B': {
    outline: { label: 'Winter 2024 outline', status: 'older', url: 'https://www.eng.uwo.ca/Electrical/undergraduate/ECE-2236B-2023-24_approved.pdf' },
    components: [
      { id: 'homework', name: 'Homework', weight: 20, items: 4, guess: true },
      { id: 'quizzes', name: 'Quizzes', weight: 10, items: 4, guess: true },
      { id: 'labs', name: 'Labs', weight: 10, items: 3 },
      { id: 'midterm', name: 'Midterm', weight: 25, items: 1 },
      { id: 'final', name: 'Final exam', weight: 35, items: 1 }
    ],
    rules: []
  },
  'ECE 2242B': {
    outline: { label: 'Winter 2024 outline', status: 'older', url: 'https://www.eng.uwo.ca/Electrical/undergraduate/ECE-2242B-2023-24_approved.pdf' },
    components: [
      { id: 'labs', name: 'Labs', weight: 20, items: 4 },
      { id: 'project', name: 'Design project', weight: 80, items: 1 }
    ],
    rules: [{ of: ['labs'], min: 50, each: true }, { of: ['labs'], min: 60 }, { of: ['project'], min: 50 }],
    notes: ['No final exam in this outline.']
  },
  'SS 2143B': {
    outline: { label: 'Winter 2025 outline', status: 'older', url: 'https://www.uwo.ca/stats/undergraduate/course-outlines/20242025/SS2143b-Outline-Winter-2025.pdf' },
    components: [
      { id: 'test1', name: 'Test 1', weight: 20, items: 1 },
      { id: 'test2', name: 'Test 2', weight: 30, items: 1 },
      { id: 'final', name: 'Final exam', weight: 50, items: 1 }
    ],
    rules: [],
    notes: ['A test missed with approval moves its weight to the final. Use Edit weights if that happens to you.']
  },
  'AISE 2251B': {
    outline: { label: 'Undated outline', status: 'older', url: 'https://www.eng.uwo.ca/electrical/undergraduate/Programs/AISE_2251_1259.pdf' },
    components: [
      { id: 'project', name: 'Project', weight: 50, items: 1 },
      { id: 'labs', name: 'Labs', weight: 20, items: 4, guess: true },
      { id: 'midterm', name: 'Midterm', weight: 20, items: 1 },
      { id: 'review', name: 'Review questions', weight: 5, items: 1 },
      { id: 'activities', name: 'In-class activities', weight: 5, items: 1 }
    ],
    rules: [{ of: ['project'], min: 50, cap: 48 }, { of: ['labs'], min: 50, cap: 48 }, { of: ['midterm'], min: 50, cap: 48 }],
    notes: ['Too little project contribution on GitHub also limits you to 48.']
  }
};
if (typeof module !== 'undefined') module.exports = { gradingCatalog };
