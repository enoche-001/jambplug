# v22.18: Hall of Fame control, 30-day announcements, clean links
**Upload:** `adminhall.js` (NEW), `admin.js`, `admin.html`, `adminwinners.js`, `comp.js`, `home.html`, `portal.css`, `sw.js` (cache is now `jp-v65`), `manifest.webmanifest`, `robots.txt`, `sitemap.xml`, `vercel.json`, `DATABASE.md`, and every page that had a `.html` link (listed in the zip). **Then publish `firestore.rules`** (Firebase console > Firestore Database > Rules > replace all > Publish). **One console step for announcements, see below.**
- **The Hall of Fame is now controlled in one place: Admin > Hall of Fame.** A competition goes through four steps: **Set up** (Exams > Competition: closing time, *number of winners*, *prizes one per line*) > **Live** > **Review** (opens by itself after it closes and the last attempts finish; the menu shows a red number when one is waiting) > **Published**.
- **Review & verify:** shows the full scoreboard, lets you **Remove** an entry that should not count (cheating) and **Restore** it, shows a warning for ties, lets you change the number of winners and prizes, and asks you to tick two boxes. **Verify & publish** writes `hallOfFame/{examId}`, marks the competition verified and gives each winner the winner badge. **Nobody enters the Hall of Fame any other way.**
- **After publishing there are exactly two follow-ups on the same card:** **Announce** (a ready, editable winner announcement) and **Message** (a PrepHub chat to each winner, with a "Messaged as PrepHub" mark). **Review again** takes the competition back to review (winners leave the Hall until you verify again).
- **Announcements no longer control the Hall of Fame.** The "Winner announcement" type, the winner picker and the "delete announcement removes winners" rule are gone from Announcements. Posting or deleting an announcement cannot move anyone.
- **Older competitions that finished before this update** show as *Needs review* in Admin > Hall of Fame. Verify them once and they appear in the students' Hall of Fame (students no longer see unverified results there).
- **Special award** (bottom of the Hall of Fame tab) is for a winner who is not from a competition in the app, for example an offline quiz. Winners of older winner announcements are kept and shown under *Special awards*.
- **Announcements are kept 30 days.** Each one gets `expireAt` (30 days). Students and the admin only read the last 30 days (so the database stays light), the admin panel deletes anything older when it opens, and a Firestore TTL policy deletes it for good. **Console step (once):** Firebase console > Firestore Database > **Time-to-live** > Create policy > collection group `announcements`, timestamp field `expireAt`. Announcements posted before this update have no `expireAt`; the admin panel removes them after 30 days anyway.
- **Students:** the Hall of Fame reads one small record per competition instead of every entry (much lighter), shows *Most wins*, every verified competition with all its winners and prizes, and *Special awards*. A winner sees a "You won!" note once when it is published.
- **Disqualified entries** (`dq`) are left out of every ranking, including the student's own rank after an exam.
- **Clean links (no `.html`):** the site is on GitHub Pages, which already serves `/home` for `home.html`. Every link, redirect and share link now uses the short form (`/home`, `/exam?id=...`, `/login`), `.html` addresses opened from old links are tidied in the address bar, the service worker saves pages without `.html`, and `sitemap.xml`, `robots.txt`, canonical tags and the manifest use the short form. Old `.html` links keep working. `vercel.json` has `cleanUrls` so a Vercel copy of the site behaves the same.
- **Firestore rules:** new `hallOfFame` (everyone signed in reads, only the admin writes); `compEntries` can now be updated by the admin, but only the `dq` field.

# v22.17: winner announcements
**Upload:** `adminwinners.js` (NEW), `admin.js`, `adminofficial.js`, `home.html`, `portal.css`, `sw.js` (cache is now `jp-v64`), `DATABASE.md`. **Then publish `firestore.rules`** (Firebase console > Firestore Database > Rules > replace all > Publish). It adds one rule: `hallWinners` (everyone signed in reads, only the admin writes). Nothing else changed, no new index.
- **Admin > Announcements > New announcement:** the first box is now *Normal announcement / Winner announcement*. For a winner announcement type the competition name and the prize (e.g. "₦2,000 cash"), search and tag one or more students, optionally add a title and an extra note, and choose the audience. Post.
- **What posting does:** saves the announcement, writes the text for you ("Congratulations to … winner of … Prize: … The winner will receive a chat from the official PrepHub account about the prize. The winner has been added to the Hall of Fame."), and adds every tagged winner to the Hall of Fame.
- **Message the winner:** each winner in the posted list has a **Message** button. It opens the official PrepHub chat sheet with a ready template you can edit (it asks for an account number if the prize is cash, or a phone number for airtime). After sending, the row shows "Messaged as PrepHub" (button becomes "Again").
- **Student Notices tab:** winner announcements are cards with a trophy, the winner's photo and name (search also finds winner names and the competition). The detail view shows the competition, the prize and every winner with photo and name. The student who won sees a **You won!** highlight (card and detail) and is told to check their Chats. A tagged winner always sees their announcement, even if its audience is another class group.
- **Hall of Fame:** a new **Competition winners** list at the top shows everyone tagged by an admin (name, photo, competition, prize, date). Deleting a winner announcement also removes its winners from the Hall of Fame (the app asks you first). The automatic winners of finished timed competitions are unchanged.
- The text never mentions email: the only follow-up is the chat from the official PrepHub account.

# v22.16: official PrepHub account (blue tick)
**Upload:** `official.js` (NEW), `adminofficial.js` (NEW), `chat.js`, `social.js`, `admin.js`, `admin.html`, `home.html`, `portal.css`, `sw.js` (cache is now `jp-v63`), `DATABASE.md`. **Then publish `firestore.rules` in the Firebase console (required, see below).**
- **What it is:** a verified account called **PrepHub** with a blue tick. It has no login. It is a fixed id, `prephub`, used as the other side of the existing one-to-one chat (`dms/{studentUid}_prephub`), so the student app reuses the same Chats list, unread badge and reply box. Nothing new to learn for students.
- **Admin:** new **PrepHub official** tab in the admin menu (red badge when a student replies). **New message** lets you search any student and send as PrepHub, with three quick templates (the competition-prize message is the first). You can also open any student and tap **Message as PrepHub**. Replies come back to the same tab and you answer from there. The first send creates `officialAccounts/prephub` for you.
- **Student:** the message shows in **Chats** (pinned on top) as PrepHub with the logo and blue tick, the Chats icon and tile show the unread badge, and tapping opens the conversation where they can reply. Tapping the name shows "Official account" with a safety note (PrepHub never asks for a password or login code).
- **Messages from PrepHub are kept 30 days** (student chats clear after 7), so a prize message is not gone before the student answers.
- **Security (firestore.rules):** only an admin can create or change `officialAccounts/prephub` (the only place "verified" lives); only an admin can write a message whose sender is `prephub`; students cannot store a `verified` or `official` field on `users` or `profiles`; the usernames `prephub`, `prephub_official`, `official`, `admin`, `support` cannot be claimed; a student can only message the official account if it exists, and a new conversation must start empty. An admin can read ONLY conversations that include the official account, never student-to-student chats.
- **Publish the rules:** Firebase console > Firestore Database > Rules > replace everything with the new `firestore.rules` > Publish. No new index and no new TTL policy are needed (the existing `expireAt` TTL on `messages` covers the 30 days).
- **First use:** log in as admin > PrepHub official > New message. If the console says "Not allowed", the rules are not published yet.

# v22.15: announcement banner + Notices redesign
**Upload:** `home.html`, `portal.css`, `sw.js` (cache is now `jp-v62`, so every phone drops its old copy).
- **New-announcement banner:** when a student opens the app and has announcements they haven't seen, a slim banner slides in above the page content (it pushes the page down instead of covering the buttons) showing ONLY the title, with a close X. With several new ones it says "3 new announcements". It hides itself after 8 seconds. Tapping it opens Notices (and the announcement itself when there is just one).
- **What counts as seen** is remembered per student on that phone (localStorage): `jp_annp_<uid>` = already shown in the banner (it never repeats), `jp_annr_<uid>` = opened in full (drives the New dot and the bell count). The old `jp_ann_<uid>` time stamp is still read, so announcements students had already seen stay "read". The banner only considers announcements from the last 30 days, so a brand-new student is not greeted with a huge pile.
- **Notices tab:** the long stacked text is now clean cards: title (2 lines max), date and a blue "New" dot. Tapping a card opens the full text in a bottom sheet with a Back button (the phone's back button works too). The search bar is unchanged.
- **Audience filtering is unchanged** (Everyone / the student's track); the banner and cards only ever see the already-filtered list.
- The bell/Notices badge now counts announcements not yet opened (before, opening the tab cleared it).
- No new files, no Firestore or rules changes.

# v22.14: modern landing page + SEO (JAMB, WAEC, NECO)
**Upload:** `index.html`, the new `assets/` folder, `sitemap.html`, `sitemap.xml`, `robots.txt`, `login.html`, `privacy.html`, `terms.html`, `home.html`, `exam.html`, `verify.html`, `sw.js`. Cache `jp-v61`. No `firestore.rules` change.
- **Landing page redesigned** in the app's blue (no colour change): hero with student picture and floating cards, exam band (JAMB / UTME, WAEC, NECO, Post-UTME), subject search, picture collage, exam cards, tutorials, how it works, FAQ, closing call to action.
- **Pictures:** real photos of Nigerian students, laptops and a classroom from Unsplash (free under the Unsplash License), linked from `index.html`. To use your own photos, save them in `assets/` and change the `src`. The three exam cards use the drawn screens in `assets/`.
- **SEO:** new title, description, keywords, canonical, Open Graph and Twitter tags; JSON-LD (Organization, WebSite, WebApplication, FAQPage). Every heading and FAQ names JAMB, WAEC and NECO.
- **Sitemap:** `sitemap.html` (for people), `sitemap.xml` and `robots.txt` (for Google). Submit `https://prephub.com.ng/sitemap.xml` in Google Search Console.
- `home.html`, `exam.html`, `verify.html` are marked `noindex` (private app pages). `login.html`, `privacy.html`, `terms.html` got titles and canonical links.

# v22.13: landing page
**Upload everything new or changed:** `index.html` (now the landing page), `login.html` (the old `index.html`, unchanged), `landing-bg.webp`, `privacy.html`, `terms.html`, `sw.js`, `learn.js`, `exam.html`, `verify.html`, `home.html`. Cache `jp-v60`. No `firestore.rules` change.
- **Landing page:** `index.html` is now the public front page (what PrepHub does, Tutorials, how it works, contact, hamburger menu on phones). Sign up opens `login.html?mode=signup`; Login opens `login.html`. Signed-in visitors still go straight to Home (add `?stay` to the address to view the landing page while signed in).
- **Login page moved to `login.html`.** Every place that sent signed-out people to `index.html` (`learn.js`, `exam.html`, `verify.html`, `home.html`) now sends them to `login.html`.
- **Privacy and Terms:** now mention Tutorials (lesson notes, flashcards) and the AI progress overview; effective date 15 December 2026.
- **Footers:** "© PrepHub · © Hilltop Visuals" with the year updating by itself, and "Built by Hilltop Visuals" linking to hilltopvisuals.name.ng.

# v22.12: no blank screens anywhere
**Upload everything.** Cache `jp-v58`. No `firestore.rules` change.
- **Home opens instantly, even from a cold start:** the last copy of each screen is kept on the phone and painted the moment the page opens (the splash is skipped when it is there), then the live app takes over. Cleared on sign-out.
- **Exams and tutorials open instantly:** when the exam or tutorial is already saved on the phone, it is shown at once without waiting for the sign-in check; the check finishes in the background (a different account triggers a reload). Where nothing is saved yet, a skeleton shows instead of "Loading…".
- **The installed app opens straight on Home** (`start_url`), with no hop through the sign-in page.

# v22.11: back to Home with no reload flash
**Upload everything.** Cache `jp-v57`. No `firestore.rules` change.
- **Instant return:** when you leave Home, the screen you were on is saved (picture and exact scroll spot). Coming back from an exam or tutorial paints that copy at once, then the live app takes over underneath it and the copy disappears. No blank screen, no jump to the top. Skipped for chats (live) and when a pop-up was open.
- **Fixed a broken line in `app.js`** (`thumb`): a comment had swallowed the end of the line, so the file did not parse.

# v22.10: speed pass
**Upload everything.** Cache `jp-v56`. No `firestore.rules` change.
- **Splash:** no longer held for 1.2s in the installed app; it leaves the moment the app is ready (and fades in 0.15s).
- **Screen changes:** the page cross-fade (`@view-transition`) is removed, so Home, Exam and Learn swap instantly. Tab and button press feedback is 0.08s.
- **Service worker:** scripts, styles and pictures open straight from the phone with no network call. Only pages re-check the server, at most once a minute. Updates still arrive silently (`update.js`).
- **Updates are lighter:** the 870 KB of emoji pictures and the icons are saved once and no longer re-downloaded on every update; on first install they are saved after the app, so they never slow the first open.
- **Caching headers:** `vercel.json` lets browsers keep pictures for a week.

# v22.9: faster everywhere
**Upload everything.** Cache `jp-v55`. No `firestore.rules` change.
- **Tabs come back instantly:** going back to Learn, Exams, Results, Announcements, Profile or Settings (tab bar or Back) shows what is already drawn, in the same scroll spot, and draws it again only if its data changed (`DV` / `RV` in `home.html`).
- **Back from an exam or tutorial:** closing goes one step back (`toHome` in `exam.html`, `goBack` in `learn.js`), and Home lets the browser keep it alive (back-forward cache: network paused on `pagehide`, resumed and refreshed on `pageshow`), so it can return instantly. Where the browser will not keep it alive, Home reloads from the saved copy as before.
- **Start-up:** the Google Fonts `@import` that blocked drawing the first screen is gone (fonts load in the background and swap in). Every page now fetches all its scripts in parallel (`modulepreload`) instead of one after another.
- **Feel:** no 300ms tap delay (`touch-action`), and a soft hand-over between screens in browsers that support it (`@view-transition`).

# v22.8: pictures always show, student folders, plain-language errors, error pages
**Upload everything, including the `api` folder** (error wording changed there too). Cache `jp-v54`. No `firestore.rules` change.
- **Pictures:** other students' pictures now show in Low-data mode too (Low-data only makes them smaller). A profile with no picture never blanks one already known.
- **Cloudinary:** new pictures go to `prephub/students/<uid>/profile-...`, tagged `prephub, student, profile`, with the username in the context. If the preset `jamb_plug` forces its own folder, that one wins; the upload still works either way. Old pictures stay where they are.
- **Errors:** one helper (`friendly()` in `app.js`, also `window.friendly`) turns technical errors into plain sentences in every toast, and the server (`api/*`) no longer sends words like OpenRouter, Gemini, Vercel or Gmail setup hints to the screen; the real reason is printed in the Vercel logs (`[ai]`, `[mail]`, ...).
- **Pages:** `404.html` (not found), `offline.html` (no internet; shown when a page is not saved yet and the phone is offline) and `error.html` (`?c=401|403|500|503|net`, optional `&r=/home.html` for the Try again target). All saved for offline use by the service worker. The app also shows a small "You are offline / back online" notice.

# v22.7: pictures everywhere, instant tabs, scroll kept
**Upload everything.** Cache `jp-v53`. No database or `firestore.rules` change.
- **Profile pictures:** every picture of another student (Ranks, competition boards, Hall of fame, class chat, private chats, profile sheet) is now checked against that student's public profile, which always holds the newest picture, and fixed on screen as soon as it arrives (one batched read per 30 students, saved on the phone for 6 hours). Before, Ranks used a copy saved when the exam was written, which could be old or empty. Other students' pictures are hidden only if the student turned Low-data on in Settings, no longer when it switched on by itself on a slow network. Pictures load smaller and faster (Cloudinary resize, with the original as backup).
- **Faster tabs:** no fade between tabs. Ranks and the Home rank show the last list at once and update behind it. Hall of fame no longer flashes a skeleton when it was already open.
- **Scroll kept:** every tab remembers where you were. Back, switching tabs, and closing an exam or tutorial return to the same spot (and the same Exams / Learn search and filters). Tapping the tab you are already on scrolls it to the top.

# v22.6: loading screen once, instant saved copies, one Chats entry
**Upload everything.** Cache `jp-v52`. No database or `firestore.rules` change.
- **Loading screen** shows only when the app is first opened (`sessionStorage` flag `jp_sp`, class `nosp` in `portal.css`). Closing an exam, result or tutorial goes straight back to the list.
- **Saved copies:** the student's profile is saved on the phone, so Home opens at once and is checked quietly afterwards. After Home loads, every exam's questions and every tutorial's notes and flashcards are saved in the background (`store.js`, Cache Storage `jpdata`). `exam.html` and `learn.js` open from that copy and refresh it quietly. Competitions and exams with limited attempts still ask the server. Low-data mode skips the background saving. A saved item is fetched again only when its question count changes or it is over 2 days old.
- **Chats:** the chat icon at the top of Home and of every page is gone. "Class chat" is no longer a separate entry: Home has one **Chats** tile (and the desktop menu one **Chats** item) that opens the class chat and the private chats together, with one red count.

# v22.5: AI topic ideas fix
`https://backend.prephub.com.ng/api/ai-generate` now shows `version` and `features` (it must list `topics` and `syllabus`). If a Suggest tap says the server is the old version, the new `api/` folder has not reached Vercel yet. Cache `jp-v51`.

# v22.4: AI topic ideas + syllabus (Admin > Tutorials)
**Publish `firestore.rules` again** (new `syllabi` rule, admin only), then upload everything. Cache `jp-v50`.
- **AI topic ideas:** tick subjects (or *Select all subjects*), tap *Suggest topics*. The AI lists topics you have NOT made yet (it is sent your existing tutorial titles). Untick any, tap *Create*, and they become drafts already ticked in Lesson notes and Flashcards. Then build the one prompt, paste it into Gemini or ChatGPT, import the CSV. Tap Suggest again for the next batch.
- **Syllabus:** Tutorials > Syllabus. Upload pictures, a PDF (up to 3 MB) or a text file, or paste text; choose the subject or let the AI detect it; check the topic list, save. One syllabus per subject (saving again replaces it). A subject with a syllabus gets topics only from it; a subject without one gets the AI's own knowledge of the JAMB syllabus.
- Server: `api/ai-generate.js` has two new modes, `topics` and `syllabus`.

# v22.3: Tutorials tab simplified
- **One prompt:** Lesson notes and Flashcards now build ONE prompt for everything you tick (plus the continue prompt). One ticked topic gives a single-topic prompt. The "per topic / few per prompt" choice is gone.
- **Cleaner screen:** topics are grouped by subject in collapsed panels (tick all or clear per subject), class level and extra instructions are under "More options", the prompt is shown as a Copy button with a collapsed preview, and "All tutorials" is grouped by subject too. Cache `jp-v49`.

# AI provider: now OpenRouter (replaces Gemini)
`api/ai-generate.js` now calls OpenRouter. Picture/PDF import (which the admin page already sent but the old server ignored) is now handled too.
**Vercel env vars:** add `OPENROUTER_API_KEY` (required). Optional `OPENROUTER_MODEL` (default `openrouter/free`, comma-separate several to use as fallbacks) and `OPENROUTER_MAX_TOKENS`. Delete `GEMINI_API_KEY` and `GEMINI_MODEL`. Redeploy after changing env vars.
**Check:** open `https://backend.prephub.com.ng/api/ai-generate` and look for `openrouterKeySet: true` and `openrouterKeyValid: true`.

**v45 (cache `jp-v48`): Tutorials. Lesson notes + flashcards, made with the AI prompt builders. Publish `firestore.rules` again first.**
- **What a tutorial is:** one topic of one subject (for example Physics > Newton's laws). It holds lesson notes (sections) and flashcards. It reaches students exactly like an exam: it is published by the admin and shows only to classes that offer that subject (the Subjects tab decides). Nobody else sees it.
- **Admin > Tutorials:** 1) *Add topics*: pick the subject, type the topic (use `;` for several), or paste `Subject | Topic; Topic` lines, review, create as drafts. 2) *Lesson notes*: tick topics, copy the prompt (one per topic, or a few topics per prompt, plus a "continue" prompt), give it to ChatGPT or Gemini, import the CSV (`Code,Subject,Topic,Heading,Body`). 3) *Flashcards*: tick topics, set cards per topic, copy the prompt, import the CSV (`Code,Subject,Topic,Front,Back,Hint`). Rows find their tutorial by code, then by subject + topic; anything unmatched asks where it goes (or creates a new tutorial). Importing notes replaces that topic's notes; importing cards adds and skips repeated fronts. Open a tutorial to fix a section or card, add one, reorder or delete. Publish needs notes or cards.
- **Students:** new **Learn** tab (bottom bar, side menu, Home tile and a Home strip), with a "new" badge like Exams. `learn.html?id=...` has two tabs: Lesson notes (paragraphs, bullets, steps and call-outs, "I have read this") and Flashcards (tap to flip, Got it / Again, swipe, shuffle, hints, progress). A "Quiz me" button starts a Quick 10 on the subject.
- **Progress** is only the student's own (`users/{uid}/tutProgress/{id}`, also kept on the phone). The admin has no view of who did what.
- **Rules:** new `tutorials` (+ `sections`, `cards`) like `exams`, and `users/{uid}/tutProgress`.
- New files: `tutools.js` (shared logic), `admintut.js` (admin tab), `learn.html` + `learn.js` (student page); `tests/tutools-check.mjs` tests the logic (`node tests/tutools-check.mjs`).

**v44 (cache `jp-v47`): questions per attempt, shuffled options, bulk exams, prompt builder and one-CSV import. No new Firestore rules needed.**
- **Questions per attempt:** Admin > Exams > create or edit > *Questions per attempt* (empty = every question, as before). Grouped exams have the box per subject. Each student gets that many, picked at random from the pool, and marks are shared across them. Past questions and competitions always give every question. Publishing is blocked while the pool is smaller than the number per attempt. Cards show "100 in pool · 40 per attempt". New exam fields: `take` (number) and `takes` (`{subject: number}`).
- **Options shuffle** for every student on every attempt (exams, mocks, saved, challenges). The answer key moves with the options, and "Option B" in an explanation is renamed. Questions whose options point at each other ("All of the above", "Both A and B") keep their order. The result review shows only the questions the student was given.
- **Create many exams** (Admin > Exams): tick subjects or paste `Title | Subject | minutes | marks` lines, set a title prefix (order, separator, numbered copies), review the table, create all as drafts. Single-subject only; competitions are still made one at a time.
- **Bulk import: prompt and one CSV** (Admin > Questions): tick exams, set how many questions, difficulty and an optional focus topic per subject, copy the prompt (one per subject or combined, plus a "continue" prompt), then import the CSV the AI gives you. Rows go to the exam that has that subject (an `Exam` code column is added when two exams share a subject). The review shows asked vs received, lets you fix bad rows, skips duplicates, and has Undo for the last import.
- New file `examtools.js` holds the shared logic; `tests/examtools-check.mjs` tests it (`node tests/examtools-check.mjs`).

**Same-class messages, foul-language filter, admin Reports tab (cache `jp-v43`). Publish `firestore.rules` again first.**
- Direct messages now work only between students of the same class (the rules check it, and the profile sheet hides Message for other classes).
- Foul language: `guard.js` blocks the message before it is sent (catches f*ck, fuuuck, sh1t, spaced-out letters), the rules also refuse the plain strong words even from a hacked client, and every attempt creates an automatic report for the admin and adds one to the student's offence count. Edit the word lists at the top of `guard.js` (and the short list in `noFoul` inside `firestore.rules`).
- Reporting a student now always needs a reason from a list (Foul language, Harassment or bullying, Spam, Inappropriate content, Pretending to be someone, Other); Other also needs a note.
- Admin has a new **Reports** tab (with an open-count badge): Students (manual and automatic foul-language reports) and Questions (the existing "report this question" reports). On a student the button is **Send warning** first (a one-time notice they see on next open); once warned it becomes **Block student** (class chat and DMs off), and **Unblock student** undoes it. New collections: `modStats`, `modWarnings`, `modBans`. New files: `guard.js`, `modtab.js`.

**Student profiles + direct messages (cache `jp-v42`). Publish `firestore.rules` again first.** Tap any student's name or picture on Ranks, Class chat or a competition board to open their profile (level, exams, average, best streak, badges, class) with Message, Block and Report. New **Messages** tab (sidebar, and a chat icon beside the bell) lists conversations with an unread dot; each chat is the same WhatsApp-style screen as Class chat (replies, reactions, emoji) and messages disappear after 7 days. Settings has "Let students message me" and a blocked list. New collections: `profiles` (public copy of a student's own profile), `dms` (+ `messages`), `users/{uid}/blocked`, `dmReports` (reports, read them in the Firebase console). The existing 7-day TTL policy on `expireAt` for the `messages` collection group also covers direct messages. New file: `social.js`. Changed: `chat.js`, `app.js`, `comp.js`, `home.html`, `portal.css`, `sw.js`, `update.js`, `firestore.rules`.

**Share score redesign (cache `jp-v41`).** The shared picture is now a clean PrepHub-themed result card: username and name, score ring with a verdict, exam title and subject, and tiles for marks, correct answers, time taken, date, plus rank / streak / level when there is one. The shared message is two short lines with a hook and the link. Files changed: `share.js`, `exam.html`, `sw.js`. No rules change.

**Silent updates + WhatsApp channel (cache `jp-v40`).** The "Update available" toast is gone. New versions are fetched quietly in the background as one complete set and used the next time the app is opened or a page changes; nothing is reloaded under the student and nothing is touched during an exam. New: a "Join our WhatsApp channel" banner on Home (same look as the Install banner) that disappears after one tap, even if WhatsApp does not open; the Settings card stays forever. Files changed: `update.js`, `sw.js`, `app.js`, `home.html`, `portal.css`. No rules change.

# PrepHub v30: the login is created only after the email code is confirmed
Email sign-up now goes: name + email + password > a 6-digit code is emailed (no account exists yet) > the student enters it > only then Firebase creates the login > username and class > the profile is saved to the database. Quit at any step before the code is confirmed and nothing is added to Authentication or Firestore. Google sign-up is unchanged. `api/send-code.js` and `api/verify-code.js` no longer need a login (the code is tied to the email address). `verify.html` is removed; the code step is inside `index.html`. Cache `jp-v35`. No rules change.
If the phone cannot reach the server, email sign-up shows an error and the student can use *Continue with Google* instead.

# PrepHub v28: profile saved only after sign-up is finished
**Publish `firestore.rules` again** (users can now only be created complete). Cache `jp-v34`.
- **Nothing is saved until the student finishes.** Sign-up (email or Google) now writes nothing to Firestore. The username and class steps run in memory, and when the student taps *Join*, the profile, the username claim and the class membership are saved together in one batch (all or nothing). Stop halfway and the database stays clean. The rules enforce this too.
- **Email verification** is remembered on that phone (`jp_vok_<uid>`) so a student who verified but stopped before choosing a class is not asked for a new code on the same phone.
- **Welcome email** is sent when the profile exists (`welcomePending`), and marked done only when the server confirms.
- `exam.html` sends anyone without a finished profile back to `home.html`.
- Removed the teacher portal (`teacher.html`, `teacher-login.html`, the `teachers` collection). Admin is the only staff role.
- New file `DATABASE.md`: the map of every collection, and what to delete / keep when clearing the database.

# PrepHub v27: welcome email fixed, email verification code
**Why the welcome email never arrived:** the app asked for it *while the page was already moving to home.html*, so the request was cancelled (and for Google sign-in, home.html created the profile first, so the welcome was skipped entirely). Now every new profile is marked `welcomePending`, and home.html sends the welcome and only marks it done when the server confirms it sent. It retries on the next open until it works.
**Email sign-ups now verify a 6-digit code:** after *Create account* the student lands on `verify.html`, gets a code by Gmail (valid 10 min, resend after 30 s), and cannot reach the app until it matches. Google sign-ups skip this. Existing students are untouched (only new profiles carry `needsVerify`). The welcome email is sent after verification.
New files: `verify.html`, `api/_mail.js`, `api/send-code.js`, `api/verify-code.js`. Changed: `api/welcome.js`, `app.js`, `index.html`, `home.html`, `sw.js` (cache `jp-v33`). No Firestore rules change, no new env vars (optional `CODE_SECRET`, any long random text, signs the codes).
**Test after deploy:** open `https://backend.prephub.com.ng/api/welcome?check=1`. You want `gmailLogin: "ok"` and the three `...Set` values `true`. If `gmailLogin` shows an error it tells you what is wrong with the Gmail login.

# PrepHub v26: Google on top, tidy profile, results with a review dropdown
No rules change. Cache `jp-v31`. Files changed: `index.html`, `home.html`, `exam.html`, `app.js`, `portal.css`, `sw.js`.
- **Login:** *Continue with Google* is now a full-width button right under the Sign in / Create account tabs, above the email form.
- **Practise sheet (middle button):** *Create JAMB mock* is the blue main button; *Surprise me* is the quiet outlined one.
- **After an exam:** the result page now shows score, Correct / Wrong / Skipped counts, then the buttons (More exams, Leaderboard, Share score, Challenge a friend) at the top. All questions are hidden inside a *Review answers* dropdown; open it to filter All / Correct / Wrong / Skipped, and each question still has its own *See explanation* dropdown.
- **Profile tab:** blue header with your picture (tap the camera to change it), class and target chips, Level / Exams / Best streak and the XP bar. Below: grouped lists (Activity, Account) and the badges tucked into two dropdowns.

# PrepHub v25: app-style student portal, profile picture fix
No rules change. Cache `jp-v30`. Files changed: `home.html`, `portal.css`, `app.js`, `sw.js`.
- **No more sticky title bar.** The bar that showed "My Profile", "Exam Hall" and so on is gone. Each page now starts with a short title that scrolls away with the page, with your picture on the left and a bell on the right (red dot when there is a notice you have not opened).
- **New Home:** greeting with your picture and streak, a goal card with a progress ring (today's 3 challenges), rank / average / exams, a **Practise** button, an 8-icon menu (Exams, Quick 10, JAMB mock, Past papers, Challenges, Class chat, Saved, Results), swipeable **Subjects** cards (tap one to start a Quick 10), and your last 3 results. The Overview / Practice / Notices tabs are removed; Notices are behind the bell.
- **New bottom bar:** Home, Exams, a round **Practise** button in the middle (opens a sheet to pick a subject, Surprise me, or JAMB mock), Ranks, and Me (shows your picture).
- **Shorter names:** Home, Exams, Saved, Challenges, Class chat, Ranks, Results, Notices, Profile, Settings. Exam cards are single rows with a Start button. The profile card is blue.
- **Profile picture fixes:** it now shows on every page (header, Home, bottom bar, side menu). Google photos load again (they need `no-referrer`), a failed load is retried once before falling back to initials, and your own picture is shown even in Low-data mode (only other people's pictures are hidden there).
- Admin and teacher pages are not touched.

# PrepHub v24: tidy Home, calm colours, new menu names
No rules change. Cache `jp-v29`. Files changed: `home.html`, `portal.css`, `sw.js`.
- **Home is now three small tabs:** *Overview* (hero card with your initials, streak, level, rank/average/exams, competition strip, newest notice, recent results), *Practice* (today's challenges, Quick 10, saved questions) and *Notices*.
- **Competition is collapsed:** Home shows one slim row, "Competition ongoing" with the subject and time left and a **Details** button. Tap it to open the full card (count of people, closing time, Write now, Live scoreboard). After it ends the row says "Competition ended".
- **New menu and page names:** Home Base, Exam Hall, Saved Vault, Challenge Arena, Class Lounge, Top Ranks, Hall of Fame, Score History, Notice Board, My Profile, Preferences. Each page title has a short line under it.
- **Calmer colours:** one blue family. The purple hero, orange gold buttons and the red live dot are gone (Live is a soft green). Even spacing between cards, and text that wraps instead of overflowing at large font sizes.

# PrepHub v23: saved questions, report, friend challenges, hall of fame, low-data mode
**Publish `firestore.rules` again** (new rules for `users/{uid}/saved`, `reports`, `challenges`), then upload everything (new file: `study.js`). Cache `jp-v28`. Without the new rules, Save, Report and Challenge show an error and nothing else breaks.
- **My saved:** every question in the answer review (after an exam, and *Review answers* in My results) has **Save** and **Report** buttons. Saved questions are in the menu under **My saved** (also on Profile, and a card on Home once you have some). Filter by subject, then **Practise** (up to 20 at a time, counts like Quick 10). Up to 200 per student. The same question saved twice is kept once.
- **Report this question:** pick a reason (wrong answer, unclear, typo, missing picture, other) and an optional note. One report per student per question. **There is no admin screen yet**: read them in the Firebase console under `reports` (fields: reason, note, text, examId, examTitle, qid, status). For a mock or Quick 10, `qid` is `<examId>_<questionId>`.
- **Friend challenges:** after a Quick 10, **Challenge a friend** copies the 10 questions into `challenges/{id}` and opens the share sheet with a link. The friend opens it (signing in first if needed), answers the same questions, and both see a scoreboard. Challenges tab > *Friend challenges* lists yours. To remove one, delete its document in the Firebase console.
- **Hall of fame:** menu > Hall of fame. Winners (top 3) of every finished competition, plus a *Most wins* list. A competition counts as finished once nobody can enter any more.
- **Competition winner badge:** a student who came first gets the badge (and a win count on Profile) the next time they open the app after the competition closes. Nothing for you to do.
- **Low-data mode:** Settings > Low-data mode. No blur effects, no emoji pictures (the phone's own emoji show), no profile photos (initials instead), no confetti, update checks every 15 minutes instead of 3. It turns on by itself when the phone has Data Saver on or is on a 2G connection; the student can switch it off. The three emoji picture files are no longer downloaded when the app is installed, only when used.
- Result records now also keep each question's id, subject and a picture flag (needed for Save and Report).

# PrepHub v22.1: server fix (welcome email, result email, Gemini)
**Why it was not working:** the website is on GitHub Pages but `API_URL` was empty, so the app called `/api/...` on GitHub, which has no server. It now points to Vercel (`firebase-config.js`: `https://jambplug.vercel.app`, change it if your Vercel address is different). Also, `result-email` had no CORS, and `welcome`/`ai-generate` only allowed your site if `ALLOWED_ORIGIN` was set. The GitHub Pages and Vercel addresses are now allowed by default (`api/_cors.js`).
**Gemini:** if the model names in the list are gone, the server now asks Google which flash models your key can use and tries the newest ones, so a retired model no longer breaks the AI.
**After uploading:** Vercel must redeploy (it does this by itself when you push). Then open these in a browser and check for `true`:
- `https://jambplug.vercel.app/api/welcome` shows gmailUserSet, gmailAppPasswordSet, firebaseApiKeySet
- `https://jambplug.vercel.app/api/ai-generate` shows geminiKeySet
Vercel env vars: `GMAIL_USER`, `GMAIL_APP_PASSWORD` (a 16-letter Google *App password*, not your normal password), `FIREBASE_API_KEY` (the same apiKey as firebase-config.js), `GEMINI_API_KEY`, optional `PORTAL_URL` (your GitHub Pages address, for the button in emails). Changing env vars needs a redeploy. Removed the stray empty file `api/aa`.

# PrepHub v22: past questions + share score
No rules change. New file: `share.js`. Cache `jp-v26`.
- **Past questions:** Admin > Exams > create or edit > Type > *Past question*, then set the year and exam body (JAMB, WAEC, NECO, Post-UTME, Other). Students see it under **Exams > Past questions**, grouped by subject, newest year first, with a year filter and a "JAMB · 2019" tag. Past questions no longer appear in the normal Exams list.
- **Share score:** the result screen has a *Share score* button. It makes a picture card (score, marks, exam, streak, level, competition rank) and opens the phone's share sheet (WhatsApp status, chats). If the phone cannot share pictures it saves the image and copies the text.

# PrepHub v21.1: update toast
When you push new files to GitHub, every open or installed copy shows an **Update available** toast within about 3 minutes (or the next time the app is opened or comes back to the screen). It has no close button, only **Update now**, which clears the saved files and reloads. During an exam the toast says to finish first and installs after submit. Nothing to bump by hand: it compares the ETag/Last-Modified of the app files. New file: `update.js`. Cache `jp-v25`.
Note: GitHub Pages can take a minute or two to publish after a push, so the toast appears after that.

# PrepHub v21: competitions
**Publish `firestore.rules` again** (new `compEntries` rules), then upload everything (new file: `comp.js`).
- **Admin:** Exams > create or edit an exam > Type > *Competition*, set the closing date and time. Attempts are forced to 1. It goes to the classes that already get that exam (science, art, commercial or all).
- **Students:** the competition is pinned on Home (under the purple card) and at the top of Exams, with a live count ("10 people have written"), the closing time with time left, and their own rank once they have written. *Live scoreboard* shows everyone's score, ranked by score then speed.
- **Once only:** blocked if you already wrote it, and blocked after the closing time (an exam started before closing may finish). The rules also stop a second entry or a late one.
- After it closes the card stays for 3 days as "Ended", then the exam shows as "Competition ended" in its subject folder.
- To remove a cheater's entry, delete the document `compEntries/{examId}_{uid}` in the Firebase console.

# PrepHub v20.3
- Home card: streak is a flame pill with the number in the top right; rank, average and exams are three separate tiles; Practise is a full-width button.
- **Service worker is now network-first.** The old one served saved files first, so a phone could show new pages with old styles (the squashed text). If you still see it once after updating, open the app twice or clear the site data. Cache `jp-v23`.

# PrepHub v20.2
- Compact JAMB mock card. Home is lighter: rank, streak, average and exams sit in the purple card; weekly goal, streak badges and activity moved to Board > My progress.
- Glass look on the top bar, bottom bar, dialogs and the hero stats.
- Profile: about me, target course and target JAMB score (Settings), account shortcuts, member since. The target course pre-fills the mock builder.
- Cache `jp-v22`. No rules change.

# PrepHub v20.1
- **Exams page:** exams are grouped in one dropdown per subject (closed by default; opens when you search or filter). Cards no longer squeeze long titles. The JAMB mock card is bolder.
- **In the exam:** progress is one dropdown (answered count, bar, question numbers, Submit now). The last question shows Submit instead of Next. Mock and grouped exams show Next subject at the end of each subject.
- Cache is now `jp-v21`. No rules change since v20.

# PrepHub v20

## Deploy (2 steps)
1. Upload everything and let Vercel redeploy. New files: `emoji.js`, `emoji-a.svg`, `emoji-b.svg`, `emoji-c.svg`, `engage.js`, `challenges.js`, `EMOJI-LICENSE.txt`. Phones update on the second open (cache `jp-v20`).
2. **Publish `firestore.rules`** (Firebase console > Firestore > Rules). Reactions need the new `allow update` rule on messages. Nothing else changes.

## What changed in v20
- **Buttons and overflow.** Cause: panels used `overflow-wrap:anywhere`, and buttons/tags inherited it, so labels broke mid-word. Controls now keep words whole, rows wrap instead of squeezing, dialog buttons stack when narrow. Checked at 320, 390 and 1280 px.
- **Your name, not @username,** on your dashboard, sidebar, profile and settings. Chat and leaderboard still show the username.
- **Own emoji** (Twemoji artwork) everywhere: chat, announcements, questions, admin. Emoji keyboard in chat with categories, recents and skin tones.
- **Reactions** (WhatsApp style): tap a message, pick an emoji (or +), tap the chips to see who reacted.
- **Engagement:** XP and levels, 3 daily challenges, weekly goal (5 of 7 days), streak shields (earn one every 7 days, saves a missed day), streak-at-risk warning, Quick 10 practice, Challenges tab, 5-week activity calendar, new badges (Daily hero, Weekly warrior, Level 5, Level 10), XP summary and confetti after each exam.

# PrepHub v19.1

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

# PrepHub v19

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
- Picture/PDF import needs `OPENROUTER_API_KEY` on Vercel. Uploads are limited by Vercel to about 4.5 MB per request: pictures are shrunk and sent in batches, a PDF can be up to 3 MB.
- Old exams without total marks use 1 mark per question. Old results still display.
- XLSX uses SheetJS from cdnjs (loaded only when you export or import a spreadsheet).
