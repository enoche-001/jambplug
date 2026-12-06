# JambPlug — Step 4 (app feel, classes, teachers, usernames, chat, streaks)

## v6: teachers removed
- Only two roles now: student and admin. Deleted teacher.html and teacher-login.html. Admin no longer has a Teachers tab. Classes are created by the admin only. Paste the new firestore.rules and Publish.

## v5 changes
- One alert style everywhere: toast(msg, kind), confirmBox(), alertBox() in app.js. No browser alert/confirm/prompt left. They close with the phone Back button.
- Login: removed the bottom sign-up line (use the Sign in / Create account toggle). Inline field errors, loading spinner, ?mode=signup.
- sw.js cache jp-v6.

## v4 fixes
- REQUIRED: Firestore > Rules: paste the new firestore.rules and Publish. (Lets classmates see each other's profile pictures in chat.)
- Each student's picture is copied to their class on their next app open, then shows on all their messages, old ones too.
- Class list / setup screens scroll. Chat is full screen on phones with a back arrow; the message box stays above the keyboard.
- sw.js cache bumped to jp-v5.

## v3 changes
- Back button / swipe-back now steps through pages (tabs, exam manager, open sheets) instead of closing the app. On the first page it exits as normal.
- Loading animation (morphing circles) shows only in the installed app; a normal browser tab shows none.
- Settings > Profile: change picture (auto-cropped and shrunk before upload) and full name.
- Class chat is WhatsApp style: profile pictures, grouped bubbles, day labels. Swipe a message right, or tap it then Reply, to answer a specific message. Tap a quote to jump to the original.
- No Firestore rules change needed. Old chat messages show initials until the sender posts again.
- sw.js cache bumped to jp-v3.

## UI upgrade (v2)
- New white and faint-blue theme with a Light / Dark / System setting (Settings page, plus the moon/sun button on every page). Choice is saved on the phone.
- Every emoji replaced with SVG icons. Streak and achievement badges are now flat SVG medals.
- New modern login pages (student, teacher, admin) with Remember me, show/hide password and Google sign-in.
- New file: theme.js. Upload it with the rest. sw.js cache bumped to jp-v2 so phones pick up the new look.
- App icons redrawn in the new blue.

## What is new (step 4)
- Opens like an app: if a phone was logged in before, / opens straight into the dashboard (no login flash). Never-logged-in phones always see the login form. Installable (Add to Home Screen), instant loads, bottom tab bar on phones.
- Students are fully separate from admin/teacher: admin and teacher pages use their OWN login session, so signing in as admin never signs a student in (and the reverse). They only share the database.
- Usernames: every student picks a unique one (first login). Shown in chat and on the leaderboard.
- Classes: teachers create classes (teacher-login.html, you approve them in Admin > Teachers). Admin can create classes, mark them Full, delete empty ones, move students. Students pick from OPEN classes only.
- Standard subjects per category (Admin > Subjects). Exam creation suggests them; students see theirs.
- Class chat per class, messages disappear after 7 days.
- Streak badges: 3, 7, 14, 30, 60, 100, 180, 365, 500 and 730 days (2 years). A streak counts only if you practised today or yesterday.

## Update steps (in order)
1. Firestore > Rules: paste the new firestore.rules > Publish.
2. Firestore > TTL (left menu "Time-to-live") > Create policy: Collection group = messages, Timestamp field = expireAt. (This permanently deletes old chat. Chat already hides anything older than 7 days.)
3. GitHub: upload everything from this zip (replace old files). New files: chat.js, sw.js, manifest.webmanifest, theme.js, icons.
4. Vercel redeploys by itself. No new variables.
5. Existing students: on next login they pick a username, then a class. Create at least one class first (Admin > Classes) or they will see "No class is open".
6. Phones keep an old copy for one visit: open the site twice to get the update. To force it, change V in sw.js (jp-v1 > jp-v2).

## Pages
- Students: /  (index.html)   Admin: /admin-login.html

## Honest limits
- Scores, streaks and leaderboard points are written by the student's phone, so a determined cheater could fake them. Fine for practice.
- Streak days use the phone's date. Chat and class rules are enforced by Firestore rules, not by a server.
- I could not run this against your Firebase here; the first real test may need small fixes. Send me the exact error.
