# JambPlug v18

## Deploy
Upload everything and let Vercel redeploy. No new variables and no Firestore rules change. Phones update on the second open (cache is now `jp-v13`).

## What changed in v18: search and filters
- **Admin dashboard:** one search box for students, exams, classes and announcements. Tap a result to open it.
- **Exams:** search by title or subject; filter by Published/Draft and by group.
- **Questions:** search exams (also "No questions yet"); inside an exam, search the question text, options or explanation.
- **Students:** search name, username or email; filter by class; sort by A to Z, top average, most exams, best streak or newest.
- **Classes:** search; filter Open/Full and group. **Announcements:** search; filter by audience.
- **Results:** search student, username, email or exam; filter by exam, pass/fail and group. XLSX and CSV export follow the filters. (Results list holds the latest 500.)
- **Leaderboard:** search a student; ranks stay the real ranks.
- **Student app:** search exams, results (plus pass/fail filter) and announcements. **Teacher:** search classes and students.
- Searches and filters are remembered while you move between admin tabs.

## v17: JAMB mock builder
- Classes stay simple: Science, Arts, Commercial.
- **Exams go by subject.** When you create an exam you choose the subject from the lists in Admin > Subjects (no typing). Every group whose list has that subject gets the exam (Mathematics: Science and Commercial; Government: Arts and Commercial; English: everyone). A grouped exam goes to a group only if the group lists all its subjects. The exam form shows who will get it. The old Category box is gone; exams made before this update keep their category and also follow the subject rule.
- **Exams tab > JAMB mock > Build.** The student picks 3 subjects (or taps a course for a quick pick). English is always included. Sizes: Full (English 60, others 40, 2 hours), Half, Quick.
- The mock is built on the spot from the questions of published exams the student can already see. Duplicate questions are dropped. Each subject is marked out of 100, so a 4 subject mock is out of 400. If a subject has fewer questions than the size asks for, the mock uses what exists and the start screen shows the count.
- Results, review, leaderboard and badges work like normal exams (each subject combination counts as its own exam on the leaderboard).
- Admin tip: the more questions per subject, the better the mock. Subjects with no published exam don't appear in the builder.
- Added IRK, Agricultural Science and a few more to the default subject lists (your saved lists are not changed).

## v15 notes

## Deploy
1. Upload everything (new: `admin.js`; `admin.html` is now a slim shell). Vercel redeploys. No new variables, no Firestore rules change.
2. Phones pick up the update on the second open (cache is `jp-v12`).

## What changed
- **Admin**: Overview (chart + quick actions), Exams, **Questions** (new), Students, Classes, Subjects, Announcements, Results, Leaderboard. Unused panels are collapsible. Loading animation on every load and save.
- **Questions tab**: pick an exam, then add one question, generate with AI, **pictures / PDF** (AI reads them), or **bulk import** (paste, CSV or Excel, with a collapsible guide and a template). Everything is reviewed before saving; AI-picked answers are marked. Duplicates are skipped.
- **Marks per exam**: each exam has total marks (e.g. 50). A student's score = correct / questions x total marks, whatever the question count. Grade bands are removed.
- **Grouped exams** (JAMB style): choose "Grouped", add subjects, set marks per subject (total = sum, or type a total to split equally). Students get subject tabs and a per-subject breakdown.
- **Students**: tap a student for their profile (stats, badges, results, move class). Export all students or one student as XLSX. Results export as XLSX or CSV.
- Shorter text and fewer placeholders across the app.

## Notes
- Picture/PDF import needs `GEMINI_API_KEY` on Vercel. Uploads are limited by Vercel to about 4.5 MB per request: pictures are shrunk and sent in batches, a PDF can be up to 3 MB.
- Old exams without total marks use 1 mark per question. Old results still display.
- XLSX uses SheetJS from cdnjs (loaded only when you export or import a spreadsheet).
