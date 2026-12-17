// Online sync for the shared expenses, layered on the offline app.
// Every change is saved on this device first (Firestore's offline cache) and synced with the
// shared list whenever there is internet. Offline, nothing changes for the person using it:
// changes queue up and go out when the connection is back.
// The main page script exposes window.RSApp; this module exposes window.RSSync.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, initializeAuth, inMemoryPersistence, browserPopupRedirectResolver } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, onSnapshot, arrayUnion, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const A = window.RSApp;
// messages are written in English and shown in the app's language
const T = (s, v) => (A.tr ? A.tr(s, v) : s);
// every status update also carries the account's photo and name, for the avatar
const send = o => A.sync({ ...o, ...(user && o.state !== 'signedout' ? { photo: user.photoURL || '', display: user.displayName || '' } : {}) });
const INVITE = 'receipt-splitter-invite', HOUSE = 'receipt-splitter-household:';
const store = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }, del: k => { try { localStorage.removeItem(k) } catch (e) {} } };

// An invite link ends in #join-<code>, then the two names and who sent it (?a=…&b=…&i=a), so the
// person invited is greeted by name before signing in. Keep the code until they have signed in.
const inv = location.hash.match(/^#join-([A-Za-z0-9]{10,40})(?:\?(.*))?$/);
if (inv) {
  store.set(INVITE, inv[1]);
  try { const q = new URLSearchParams(inv[2] || ''), a = (q.get('a') || '').slice(0, 20), b = (q.get('b') || '').slice(0, 20);
    if (a && b) A.invited({ a, b, i: q.get('i') === 'b' ? 'b' : 'a' }); } catch (e) {}
  history.replaceState(null, '', location.pathname + '#home'); dispatchEvent(new HashChangeEvent('hashchange'));
}

let auth, db, user = null, hid = null, members = 0, me = null, meta = null, reconciled = false, unsub = [], namesTimer = 0;

const who = () => (user && (user.email || user.displayName)) || '';
const online = () => navigator.onLine;
const clean = e => { const o = JSON.parse(JSON.stringify(e)); delete o.id; return o; };
const entries = () => collection(db, 'households', hid, 'entries');
// Receipt pictures sit apart from the entries and nothing listens to them: one is read only when
// someone opens it, so they never slow down syncing the list.
const pics = () => collection(db, 'households', hid, 'pics');
// Shared notes and lists: their own collection, merged item by item on the app's side (js/engines/notes.js).
const notes = () => collection(db, 'households', hid, 'notes');
// The home hub's things (calendar, chores, meals, documents): one collection, merged field by field by the app.
const hub = () => collection(db, 'households', hid, 'hub');
const toB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const fromB64 = (s, type) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };

function errText(e) {
  const c = (e && e.code) || '';
  const m = ({
    'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'No account with that email. Use "Create account".',
    'auth/invalid-email': 'That email address doesn\'t look right.', 'auth/email-already-in-use': 'That email already has an account: use "Sign in".',
    'auth/weak-password': 'Use a password of at least 6 characters.', 'auth/missing-password': 'Enter a password.',
    'auth/popup-blocked': 'The browser blocked the Google sign-in window. Tap "Continue with Google" again; if it\'s still blocked, allow pop-ups for this site, or use email instead.',
    'auth/operation-not-supported-in-this-environment': 'Google sign-in doesn\'t work in this app window. Use email instead.',
    'auth/network-request-failed': 'No internet connection. Sign in once you\'re online.',
    'auth/unauthorized-domain': 'This web address isn\'t allowed yet: add it under Firebase → Authentication → Settings → Authorized domains.',
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'The Firebase settings in firebase-config.js aren\'t right.',
    'auth/invalid-api-key': 'The Firebase settings in firebase-config.js aren\'t right.',
    'auth/configuration-not-found': 'This way of signing in isn\'t turned on yet (Firebase → Authentication → Sign-in method).',
    'auth/operation-not-allowed': 'This way of signing in isn\'t turned on yet (Firebase → Authentication → Sign-in method).',
    'permission-denied':'The shared list refused access. Check that the Firestore rules are published.',
    'unavailable': 'Can\'t reach the server right now. Changes are kept on this phone and will sync later.'
  })[c];
  return m ? T(m) : e && e.message ? String(e.message).replace(/^Firebase: /, '') : T('Something went wrong.');
}

function status(extra) {
  if (!user) return;
  if (!hid) return;
  send({ state: 'on', who: who(), members, me, online: online(), pending: !!(meta && meta.hasPendingWrites),
    fromCache: !meta || meta.fromCache, ...extra });
}

function stop() { unsub.forEach(f => f()); unsub = []; hid = null; members = 0; me = null; meta = null; reconciled = false; }

async function findHousehold() {
  send({ state: 'loading', who: who() });
  let h = store.get(HOUSE + user.uid);
  if (!h) {
    try { const s = await getDoc(doc(db, 'users', user.uid)); if (s.exists()) h = s.data().household; }
    catch (e) { if (!online()) return send({ state: 'needonline', who: who() }); return send({ state: 'nohousehold', who: who(), error: errText(e) }); }
  }
  const code = store.get(INVITE);
  if (code && !h) return join(code);
  if (code) { store.del(INVITE); if (code !== h) A.toast(T('You already share a list, so the invite link was ignored.')); }
  if (!h) return send({ state: 'nohousehold', who: who() });
  use(h);
}

function use(h) {
  stop(); hid = h; store.set(HOUSE + user.uid, h);
  A.attach(h);
  status();
  unsub.push(onSnapshot(doc(db, 'households', h), s => {
    if (!s.exists()) return;
    const d = s.data(), m = d.members || []; members = m.length;
    const i = m.indexOf(user.uid); me = i === 0 ? 'a' : i === 1 ? 'b' : null;
    if (d.names) A.setNames(d.names);
    status();
  }, e => status({ error: errText(e) })));
  unsub.push(onSnapshot(entries(), { includeMetadataChanges: true }, snap => {
    meta = snap.metadata;
    const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    // Until the server has answered once, show this phone's own entries together with the shared ones,
    // then send up anything that only this phone has (or has newer), e.g. expenses added before signing in.
    A.applyRemote(list);
    if (!reconciled && !snap.metadata.fromCache) { reconciled = true; pushLocal(list); }
    status();
  }, e => status({ error: errText(e) })));
  // notes: the app merges them with its own and says which the shared list should get
  if (A.applyNotes) unsub.push(onSnapshot(notes(), snap => {
    A.applyNotes(snap.docs.map(d => ({ ...d.data(), id: d.id })), !snap.metadata.fromCache);
  }, e => { if (e && e.code === 'permission-denied' && A.notesBlocked) A.notesBlocked(); else status({ error: errText(e) }); }));
  if (A.applyHub) unsub.push(onSnapshot(hub(), { includeMetadataChanges: true }, snap => {
    A.applyHub(snap.docs.map(d => ({ ...d.data(), id: d.id })), !snap.metadata.fromCache);
  }, e => { if (e && e.code === 'permission-denied' && A.hubBlocked) A.hubBlocked(); else status({ error: errText(e) }); }));
}

function pushLocal(remote) {
  const byId = new Map(remote.map(e => [e.id, e]));
  const todo = A.entries().filter(e => { const r = byId.get(e.id); return !r || (e.updated || 0) > (r.updated || 0); });
  for (let i = 0; i < todo.length; i += 400) {
    const b = writeBatch(db);
    for (const e of todo.slice(i, i + 400)) b.set(doc(entries(), e.id), clean(e));
    b.commit().catch(e => status({ error: errText(e) }));
  }
}

async function create(names) {
  if (!online()) return send({ state: 'nohousehold', who: who(), error: T('You need internet to start a shared list.') });
  send({ state: 'loading', who: who() });
  try {
    const ref = doc(collection(db, 'households'));
    await setDoc(ref, { members: [user.uid], names: names || A.names(), created: Date.now() });
    await setDoc(doc(db, 'users', user.uid), { household: ref.id });
    use(ref.id);
  } catch (e) { send({ state: 'nohousehold', who: who(), error: errText(e) }); }
}

async function join(code) {
  code = String(code || '').trim().replace(/^.*#join-/, '').replace(/\?.*$/, '');
  if (!/^[A-Za-z0-9]{10,40}$/.test(code)) return send({ state: 'nohousehold', who: who(), error: T('That isn\'t an invite code.') });
  if (!online()) return send({ state: 'nohousehold', who: who(), error: T('You need internet to join a shared list.') });
  send({ state: 'loading', who: who() });
  try {
    await updateDoc(doc(db, 'households', code), { members: arrayUnion(user.uid) });
    await setDoc(doc(db, 'users', user.uid), { household: code });
    store.del(INVITE);
    const h = await getDoc(doc(db, 'households', code));
    A.attach(code);
    A.joining(h.exists() ? h.data().names : null);
    use(code);
    A.toast(T('Joined the shared list'));
  } catch (e) {
    store.del(INVITE);
    send({ state: 'nohousehold', who: who(), error: e && (e.code === 'permission-denied' || e.code === 'not-found')
      ? T('That invite doesn\'t work: the code is wrong, or that list already has two people.') : errText(e) });
  }
}

async function signInWith(fn) {
  try { await fn(); }
  catch (e) { if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
    send({ state: 'signedout', invite: !!store.get(INVITE), error: errText(e) }); }
}

// Google Calendar (js/ui/gcal.js): a pop-up asks Google for leave to keep the app's own calendar in the
// person's Google account, and gives an access key that lasts about an hour. It signs in on a second,
// separate copy of Firebase kept only in memory, so the shared list's sign-in is never touched.
// Leave asked: the events in the person's calendars (to keep the chosen one the same), the list of their
// calendars (to choose one), and calendars the app makes (a new Casa).
const CAL_SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/calendar.app.created'];
let calAuth = null;
async function calendarToken() {
  if (!firebaseConfig || !firebaseConfig.apiKey) throw new Error('off');
  if (!calAuth) calAuth = initializeAuth(initializeApp(firebaseConfig, 'gcal'), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  const p = new GoogleAuthProvider();
  for (const sc of CAL_SCOPES) p.addScope(sc);
  if (user && user.email) p.setCustomParameters({ login_hint: user.email });
  const r = await signInWithPopup(calAuth, p), c = GoogleAuthProvider.credentialFromResult(r);
  if (!c || !c.accessToken) throw new Error('no-token');
  return { token: c.accessToken, email: r.user.email || '', expires: Date.now() + 55 * 60e3 };
}

window.RSSync = {
  google: () => signInWith(() => signInWithPopup(auth, new GoogleAuthProvider())),
  emailIn: (em, pw) => signInWith(() => signInWithEmailAndPassword(auth, em, pw)),
  emailUp: (em, pw) => signInWith(() => createUserWithEmailAndPassword(auth, em, pw)),
  reset: async em => { try { await sendPasswordResetEmail(auth, em); send({ state: 'signedout', note: T('A reset link was sent to {em}.', { em }) }); }
    catch (e) { send({ state: 'signedout', error: errText(e) }); } },
  signOut: async () => { stop(); await signOut(auth); },
  create, join,
  inviteLink: () => { if (!hid) return ''; const n = A.names(), q = new URLSearchParams({ a: n.a, b: n.b, i: me || 'a' });
    return `${location.origin}${location.pathname}#join-${hid}?${q}`; },
  put: e => { if (hid) setDoc(doc(entries(), e.id), clean(e)).catch(err => status({ error: errText(err) })); },
  putPic: async (id, blob) => { if (!hid) throw new Error('not shared'); await setDoc(doc(pics(), id), { data: await toB64(blob), type: blob.type, created: Date.now() }); },
  getPic: async id => { if (!hid) return null; const s = await getDoc(doc(pics(), id)); if (!s.exists()) return null; const d = s.data(); return fromB64(d.data, d.type); },
  delPic: async id => { if (hid) await deleteDoc(doc(pics(), id)); },
  putNote: n => { if (hid) setDoc(doc(notes(), n.id), clean(n)).catch(e => { if (e && e.code === 'permission-denied' && A.notesBlocked) A.notesBlocked(); else status({ error: errText(e) }); }); },
  calendarToken,
  putHub: r => { if (hid) setDoc(doc(hub(), r.id), clean(r)).catch(e => { if (e && e.code === 'permission-denied' && A.hubBlocked) A.hubBlocked(); else status({ error: errText(e) }); }); },
  setNames: names => { if (!hid) return; clearTimeout(namesTimer);
    namesTimer = setTimeout(() => updateDoc(doc(db, 'households', hid), { names }).catch(e => status({ error: errText(e) })), 800); }
};

if (!firebaseConfig || !firebaseConfig.apiKey) {
  send({ state: 'off' });
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  onAuthStateChanged(auth, u => { stop(); user = u; if (!u) return send({ state: 'signedout', invite: !!store.get(INVITE) }); findHousehold(); });
  addEventListener('online', () => status());
  addEventListener('offline', () => status());
}
