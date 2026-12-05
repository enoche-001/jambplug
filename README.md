# JambPlug — Step 3 (portal UI, leaderboard, grading settings)

One repo = website + server (Vercel).

## What changed
- New look (navy + gold, sidebar, stat cards) for the student portal and admin dashboard, copied from the school site's style. One shared file: portal.css (style.css is gone).
- Student portal (home.html): Dashboard, Exams, Leaderboard (today / this week, everyone / my class), My results (with answer review), Announcements, Profile (photo, name, badges).
- Streak and badges, attempt limits per exam, rank shown after each exam.
- Admin (admin.html): Overview stats, Announcements, Exams + questions (AI), Students (search, class change), Results (filter + CSV export), Leaderboard, Grading (edit grade bands).
- Both login pages restyled. Admin login stays at /admin-login.html.

## Update steps (in this order)
1. Firebase > Firestore > Rules: paste the NEW firestore.rules and Publish (adds leaderboard + settings).
2. GitHub: delete style.css and grading.js from the repo, upload everything else from this zip (replace old files).
3. Vercel redeploys by itself. No new environment variables are needed.
4. Test as admin: Grading tab > Save once. Then as a student: take an exam > Leaderboard.

## Honest limits
- Marking and leaderboard points are written by the student's browser (rules stop writing for other people, but not a determined cheater). Fine for practice. Server-side marking needs a Firebase service account.
- Leaderboard day = the student's phone date. Best score per exam per day counts, so retakes cannot be farmed.
- Not built yet: email to all students for announcements, PWA/install, dark mode.
