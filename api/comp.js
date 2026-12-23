// Competitions are timed and graded here. Vercel env var: FIREBASE_SERVICE_ACCOUNT (the whole JSON key).
const cors = require('./_cors.js');
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const GRACE = 180000, L = ['a', 'b', 'c', 'd'], r2 = (n) => Math.round(n * 100) / 100;
const fail = (m, code = 400) => Object.assign(new Error(m), { code, show: true });
// Same test as canShuffle() in examtools.js: "All of the above" style options must keep their places.
const FIXED = /\b(all|none|both|neither)\b.*\b(above|below|options?|these|them)\b|\b(a|b|c|d)\s*(and|&|or)\s*(a|b|c|d)\b/i;
const order = (q) => { const o = L.slice(); if (L.some((k) => FIXED.test(String(q.options[k])))) return o; for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    const db = getFirestore();
    let uid; try { uid = (await getAuth().verifyIdToken(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''))).uid; } catch (e) { throw fail('Please sign in again.', 401); }
    const { action, examId, answers = {} } = req.body || {};
    if (!/^[\w-]{1,100}$/.test(String(examId))) throw fail('Bad exam.');
    const key = examId + '_' + uid, attRef = db.doc('compAttempts/' + key), entryRef = db.doc('compEntries/' + key), examRef = db.doc('exams/' + examId);
    const [es, us, as, done] = await db.getAll(examRef, db.doc('users/' + uid), attRef, entryRef);
    const exam = es.data(), me = us.data(), now = Date.now();
    if (!exam || !exam.published || !exam.comp || !exam.comp.on || !me) throw fail('This competition is not available.');
    const length = exam.duration * 60000;

    if (action === 'start') {
      if (done.exists) throw fail('You have already written this competition.');
      let att = as.data();
      if (!att && now >= exam.comp.endsAt) throw fail('This competition has ended.');
      if (att && now >= att.startedAt + length) throw fail('Your time for this competition is over.');
      const qs = (await examRef.collection('questions').get()).docs.map((d) => ({ ...d.data(), id: d.id }));
      if (!qs.length) throw fail('This exam has no questions yet.');
      if (!att) {
        att = { uid, examId, startedAt: now, order: Object.fromEntries(qs.map((q) => [q.id, order(q).join('')])) };
        try { await attRef.create(att); } catch (e) { att = (await attRef.get()).data(); if (!att) throw e; }
      }
      // Only these fields leave the server: never the answer or the explanation.
      const out = qs.filter((q) => att.order[q.id]).map((q) => ({ id: q.id, text: q.text, subject: q.subject || '', diagramSvg: q.diagramSvg || '',
        options: Object.fromEntries([...att.order[q.id]].map((old, i) => [L[i], q.options[old]])) }));
      return res.status(200).json({ questions: out, left: att.startedAt + length - now });
    }

    if (action === 'submit') {
      const att = as.data();
      if (!att) throw fail('You have not started this competition.');
      if (att.result) return res.status(200).json(att.result);   // a retry gets the same result back
      if (now > att.startedAt + length + GRACE) throw fail('Time is over, so this attempt cannot be counted.');
      const qs = (await examRef.collection('questions').get()).docs.map((d) => ({ ...d.data(), id: d.id })).filter((q) => att.order[q.id]);
      const right = (q) => { const i = L.indexOf(answers[q.id]); return i >= 0 && att.order[q.id][i] === q.correct; };
      let groups = exam.grouped ? (exam.subjects || []).map((s) => ({ name: s.name, marks: Number(s.marks) || 0, list: qs.filter((q) => q.subject === s.name) })).filter((g) => g.list.length) : [];
      if (!groups.length) groups = [{ name: exam.subject, marks: Number(exam.totalMarks) || qs.length, list: qs }];
      const breakdown = groups.map((g) => { const c = g.list.filter(right).length; return { subject: g.name, correct: c, count: g.list.length, got: r2((c / g.list.length) * g.marks), out: r2(g.marks) }; });
      const score = r2(breakdown.reduce((a, b) => a + b.got, 0)), total = r2(breakdown.reduce((a, b) => a + b.out, 0)), correct = breakdown.reduce((a, b) => a + b.correct, 0);
      const pct = total ? Math.min(100, Math.round((score / total) * 100)) : 0, seconds = Math.min(exam.duration * 60, Math.round((now - att.startedAt) / 1000));
      const result = { score, total, pct, correct, seconds, breakdown };
      const name = me.username || me.name || 'Student';
      const saved = await db.runTransaction(async (tx) => {
        const cur = (await tx.get(attRef)).data();
        if (cur.result) return cur.result;
        tx.update(attRef, { result, answers, submittedAt: FieldValue.serverTimestamp() });
        tx.set(entryRef, { examId, uid, name, className: me.className || '', photoURL: me.photoURL || '', track: me.track || '', score, total, pct, seconds, createdAt: FieldValue.serverTimestamp() });
        tx.set(db.collection('results').doc(key), { uid, name: me.name || name, email: me.email || '', track: me.track || '', classId: me.classId || '', username: me.username || '', examId, title: exam.title, subject: exam.subject || '',
          score, total, pct, correct, questions: qs.length, breakdown: exam.grouped ? breakdown : [], seconds, answers: [], createdAt: FieldValue.serverTimestamp() });
        return result;
      });
      return res.status(200).json(saved);
    }
    throw fail('Unknown action.');
  } catch (e) {
    console.error('[comp]', e);
    return res.status(e.show ? e.code : 500).json({ error: e.show ? e.message : 'Server error. Please try again.' });
  }
};
