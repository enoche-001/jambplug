# JambPlug v16

## Deploy
Upload everything and let Vercel redeploy. No new variables and no Firestore rules change. Phones update on the second open (cache is now `jp-v13`).

## What changed: JAMB classes
- **A class is a course + 4 subjects.** Admin (and teacher) create a class by typing the course, choosing a group, picking 3 subjects (English is added automatically) and a name from Alpha, Beta, Standard, Gamma, Delta, Sigma, Omega, Prime. The class is saved as "Course Name", e.g. "Medicine Alpha". The same name can't be used twice for a course.
- **Student picker** shows the course, class name and subjects. Tapping a class opens a review screen (course, class, 4 subjects) before the student joins. Still locked after joining.
- **Exam delivery by subject.** Single-subject exam: every class that offers the subject gets it. Grouped exam: only the class whose subjects are exactly the exam's subjects. The exam form shows which classes will receive it and warns if none will.
- **Old classes** (no subjects) keep the old rule: they follow their Science / Arts / Commercial group.
- Add any missing subjects (IRK, Agricultural Science, Geography...) in Admin > Subjects before creating classes. Subject spelling must match between the class and the exam (the exam form suggests the exact names).

## v15 notes

### Deploy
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
