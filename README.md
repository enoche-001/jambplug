# JambPlug v19.1

## What changed in v19.1: rich text, languages and import
- **UTF-8 import.** CSV files are now read as UTF-8 (BOM, UTF-16 and a Windows-1252 fallback are handled) and Excel files are read with `codepage: 65001`. Arabic, Yoruba, Igbo, Hausa and symbols such as ₂ ⁻¹ ⇒ no longer turn into garbage.
- **Formatting in questions, options and explanations:** `<u>`, `<b>`, `<i>`, `<sub>`, `<sup>`, `<br>`. Everything else is escaped, and tags are always balanced, so nothing can break the page. Shown in the exam, the answer review and the admin question list and import preview.
- **Arabic:** RTL questions and options flip to right-to-left (letter badge on the right); Arabic words inside English text are isolated so punctuation stays put.
- **Fonts:** Noto Sans, Noto Naskh Arabic, Noto Sans Math and Noto Sans Symbols 2 are added as fallbacks (Yoruba tone marks, Hausa ɓ ɗ ƙ ƴ, subscripts, superscripts, math signs).
- **Maths, Physics and Chemistry layout:** plain-text fractions such as `(27/64)^(-2/3)` and `6 / (√5 - √2)` show as stacked fractions; `^` exponents, `⁻¹`-style characters and `₂`-style subscripts become proper superscripts/subscripts at one consistent size; `√` and `∛` get a bar over what they cover; minus signs are real minus signs. `m/s` and `km/h` are left alone. This is display-only, so existing questions need no editing, and other subjects are untouched.
- **Duplicate check fixed:** it used to erase every non a-z0-9 character, so different Arabic, Yoruba or base-n maths questions (11011₂ vs 11011₃) could look identical and be skipped. It is now Unicode-aware.
- **Subjects:** the import matches the Subject column through aliases (Use of English = English Language, Islamic Studies = IRK, Agric = Agricultural Science...). If a file's subject does not belong to the exam it is added to, the preview says so.
- New default subjects (Arts): Yoruba, Hausa, Igbo, Arabic, French, Fine Art, Music. **Saved subject lists are not changed**: add them in Admin > Subjects.
- New file `richtext.js` (shared helpers). `node tests/import-check.mjs <folder with csv files>` checks files before you import them.
- Cache is now `jp-v16`.

# JambPlug v19

## Deploy
Upload everything and let Vercel redeploy. No new variables and no Firestore rules change. Phones update on the second open (cache is now `jp-v13`).

## What changed in v19: student app polish
- **Exams tab:** the row of subject chips is now one "All subjects" dropdown next to the search box.
- **Loading screen:** every time you open or return to a tab (including the Exams tab), a short loading screen shows while fresh exams, results or announcements load.
- **Review after an exam** (and "Review answers" in My results): clean cards for each question with your answer, the correct answer, and a "See explanation" dropdown. All / Wrong / Skipped tabs filter the list.
- **Text and layout:** titles wrap and balance on small screens, long words never push the page sideways, the JAMB mock card and announcement banner no longer break on narrow phones. Checked at 320, 360, 768 and 1280 px.
- Cache is now `jp-v15`.

## v18: search and filters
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
