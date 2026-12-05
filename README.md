# JambPlug — Step 1 (lowest working version)

One repo = website + server. Deploy it once on Vercel and both work together (no CORS, no second link).

Works: email/Google signup, choose Science/Arts/Commercial (admin-only changes after), Cloudinary profile picture,
class announcements, admin page, welcome email. Next steps: CBT exams, grading, AI exams, results email.

## 1. Firebase
- Authentication > Sign-in method: enable Email/Password and Google.
- Firestore Database > Create database > Rules tab > paste firestore.rules > Publish.

## 2. GitHub + Vercel
- Upload ALL these files to a new GitHub repo (index.html at the top level, api/ folder included).
- vercel.com > Add New Project > import the repo > Deploy (no build settings needed).
- Project > Settings > Environment Variables (add, then Redeploy):
  GMAIL_USER, GMAIL_APP_PASSWORD (Google App Password), FIREBASE_API_KEY (the apiKey in firebase-config.js),
  PORTAL_URL (your https://xxxx.vercel.app address, no slash), APP_NAME = JambPlug
- Check https://xxxx.vercel.app/api/welcome : every value should say true (allowedOriginSet may be false: fine).

## 3. Allow your domain in Firebase
Authentication > Settings > Authorized domains > add xxxx.vercel.app (without https://).

## 4. Become admin
Sign up on the site, open /admin.html, copy the long code, then Firestore > collection `admins` >
Document ID = that code, field role = admin. Refresh /admin.html.

## 5. Test
Second account (try Google) > pick a class > welcome email arrives > post an announcement > it shows for that class.
