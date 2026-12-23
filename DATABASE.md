# PrepHub database map (Firestore)

Rule of the app: **a student's profile is saved only when they finish sign-up** (username + class). Until then nothing about them is in Firestore.
(Their login itself lives in *Authentication > Users*, which is separate from Firestore.)

| Collection / path | One document per | Written by | Key fields |
|---|---|---|---|
| `users/{uid}` | student who finished sign-up | student (once, complete); admin | name, email, photoURL, username, track, classId, className, totalExams, sumPct, streak, bestStreak, lastDay, badges, xp, bio, target, welcomePending, createdAt |
| `users/{uid}/saved/{key}` | saved question | that student | t (text), subject, examId… |
| `usernames/{username}` | claimed username (lets the app check "taken" fast) | student, at the same moment as `users/{uid}` | uid, createdAt |
| `classes/{classId}` | class | admin | name, track, full |
| `classes/{classId}/members/{uid}` | student in that class | student (at sign-up); admin | username, name, photoURL, joinedAt |
| `classes/{classId}/messages/{id}` | class chat message | members | uid, text, reactions, createdAt |
| `exams/{examId}` | exam | admin | title, subject, published, duration, type, comp, track… A competition has `comp: { on, endsAt, winners (how many), prizes[] (1st first), verified, verifiedAt }`; `verified` turns true only when the admin publishes it to the Hall of Fame |
| `exams/{examId}/questions/{qid}` | question | admin | question text, options, answer, explanation |
| `tutorials/{tutId}` | tutorial (one topic of one subject) | admin | title, subject, track ("auto"), published, sectionCount, cardCount, createdAt |
| `tutorials/{tutId}/sections/{id}` | lesson-notes section | admin | heading, body, ord |
| `tutorials/{tutId}/cards/{id}` | flashcard | admin | front, back, hint, ord |
| `syllabi/{subjectKey}` | saved syllabus (topic list) for one subject, used by the AI topic ideas | admin | subject, label, topics[], updatedAt |
| `users/{uid}/tutProgress/{tutId}` | student's progress in one tutorial | that student | known (card ids), read, total, at |
| `results/{id}` | finished attempt | student | uid, examId, title, score, total, pct, createdAt, per-question answers |
| `leaderboard/{day}_{uid}` | student's best for a day | student | uid, day, name, pct |
| `compEntries/{examId}_{uid}` | competition entry (once) | student; admin may only set `dq` | uid, examId, pct, seconds; `dq: true` = disqualified in review (never counted in any ranking) |
| `challenges/{id}` and `challenges/{id}/scores/{uid}` | friend challenge and each player's score | student | qs (10 questions), uid / pct |
| `reports/{key}_{uid}` | "report this question" | student; admin reads | reason, note, text, status |
| `officialAccounts/prephub` | the official PrepHub account (makes the blue tick real) | **admin only** | name, handle, verified (true), createdAt |
| `dms/{studentUid}_prephub` and its `messages` | one official conversation per student | admin sends as `prephub`; the student replies | users, names, lastText, lastAt, lastFrom, seen; messages: uid (`prephub` or the student), text, createdAt, expireAt (30 days) |
| `announcements/{id}` | notice (or a winner announcement) | admin | title, body, audience, createdAt, **expireAt (createdAt + 30 days)**; winner type adds type="winner", comp, prize, hallId, winners[]. Kept 30 days only. A winner announcement is posted from Admin > Hall of Fame and never changes the Hall of Fame |
| `hallOfFame/{examId}` | one verified competition = one Hall of Fame record | **admin only**, written only by "Verify & publish" | examId, title, subject, endsAt, entries, winners[] (rank, uid, name, username, photoURL, className, pct, score, total, seconds, prize), removed[] (disqualified), messaged{uid:true}, annId, announcedAt, verifiedAt |
| `hallWinners/{id}` | a Special award added by hand (and winners of older winner announcements) | **admin only** | uid, name, username, photoURL, className, comp, prize, annId ("special"), createdAt |
| `settings/subjects` | one document | admin | subject lists per track |
| `admins/{uid}` | admin account | you, in the console | (any field, the id is what counts) |

## Clearing the database to start fresh
**Delete:** `users` (and every `saved` inside), `usernames`, `results`, `leaderboard`, `compEntries`, `challenges`, `reports`, and the `members` and `messages` inside each class.
**Keep:** `admins` (or you lose admin access), `settings`, `classes`, `exams` (with their `questions`), `announcements`.
Also go to **Authentication > Users** and delete the old accounts, otherwise people can still log in with them and will be asked to pick a username and class again (that is harmless, but they will not have their old data).
After clearing, **publish `firestore.rules` again** (Firebase console > Firestore > Rules).
