# EE grade calculator

Second-year Electrical Engineering marks, with each course's must-pass clauses built in. No build step: serve this folder with any static web server.

`python3 -m http.server 4173`, then open http://localhost:4173

## What is where
| File | What it does |
|---|---|
| `calc/grading.js` | Weights and must-pass clauses for all 17 courses, one entry each. **New syllabus goes here.** |
| `calc/links.js` | The key info at the top: progression sheets, dates, forms and links |
| `calc/engine.js` | The maths. No page code. |
| `calc/calculator.js`, `calc/calculator.css` | The calculator on the page |
| `calc/feedback.js` | Feedback form with labels |
| `calc/calendar-bridge.js` | Only used when it sits inside the EE Calendar |
| `catalog.js` | Course list and routes. Same file as the calendar's `dist/catalog.js` |
| `app.js`, `app.css`, `index.html` | The standalone page: program setup, course picker, theme |

## Adding a new syllabus
1. In `calc/grading.js`, replace the course's entry. The fields are explained at the top of the file.
2. Set `status: 'current'`, and update the label, link and `outlinesRead` date.
3. Run `node tests/grades.cjs`. It fails if weights do not add to 100 or a clause points at a part that does not exist.

Keep part ids the same where you can, because saved marks are stored under them.

## Key info at the top
Everything there comes from `calc/links.js`. When Western posts new progression sheets or dates, change the address or date and the `checked` day. Past dates disappear by themselves. The sheet shown follows the student's program.

Special permission is the form Western uses for overloads, full labs and full courses. Do not link a Kuali address with `my/drafts` in it: that is one person's own draft and will not open for anyone else.

## Layout
Top to bottom: a row of links, the overall average, semester tabs, then the course list beside the open course. In a course, each part is a block as wide as its weight, and each mark fills it to its height. Click a block to type its marks. Weights, outline and other options are under "Weights and options". On a phone the list and the course are separate screens.

## Putting it in the calendar
1. Copy the `calc` folder into the calendar's `dist` folder.
2. In `dist/index.html`, after the `theme.css` tag, add:
   `<link rel="stylesheet" href="calc/calculator.css">`
3. After the `app.js` tag, add these in this order:
   ```html
   <script src="calc/grading.js"></script>
   <script src="calc/links.js"></script>
   <script src="calc/engine.js"></script>
   <script src="calc/calculator.js"></script>
   <script src="calc/feedback.js"></script>
   <script src="calc/calendar-bridge.js"></script>
   ```

Nothing else in the calendar changes. The bridge adds Grades and Feedback to the sidebar, uses the calendar's own course list, and shows what each deadline is worth. It relies on these names in the calendar's `app.js`: `render`, `showDetails`, `activeCourses`, `courses`, `prefs`, `courseSemester`, `selectedRoute`, `events`, `admin`, `read`, `persist`. If one is renamed, update `calendar-bridge.js`.

Deadlines are matched to a graded part by type (Assignment, Quiz, Lab, Test, Exam). To set it exactly, give the event a `part`, such as `part: 'midterms'`.

## Summer courses
Any course can be marked as taken in summer, with a final grade. It moves to a Summer tab and leaves fall and winter, whichever term letter it has (WRIT 2130F and WRIT 2130G are treated as one course). Courses that are not in the catalogue can be added there too.

Summer marks are left out of the whole-year average by default, because Western Engineering's average covers September to April. That is stated on its first-year pages; the upper-year page does not mention it. A switch on the Summer tab counts them anyway. Grades under 40 count as 40 in averages, as in Western's Academic Handbook.

## Saving
Everything stays in the browser. Marks are saved as they are typed, except in what-if mode. A backup made here also loads in the calendar version. To receive feedback, set `FEEDBACK_ENDPOINT` in `calc/feedback.js` to a form URL.

## To confirm
- Ten courses use a past year's outline and WRIT 2130G borrows this fall's 2130F outline. They show a tag until the student confirms or edits the weights.
- ECE 2240A lists 10 labs but says two count as the project. AISE 2205A does not give the lab pass mark, so 50% is assumed.
- ECE 2231B, ECE 2236B and AISE 2251B do not say how many homework sets, quizzes or labs there are. Four is a placeholder.
- Half courses are 0.5 credit and full-year courses 1.0.
- Western's pages give March 29 and March 30, 2027 for the penalty-free winter drop. The earlier one is used.
