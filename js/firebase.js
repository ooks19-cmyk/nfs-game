import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  signOut as fbSignOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBJhouIiQP_qelzBJxjCiBC40GATuTcuvk',
  authDomain: 'my-data-f2c6b.firebaseapp.com',
  projectId: 'my-data-f2c6b',
  storageBucket: 'my-data-f2c6b.firebasestorage.app',
  messagingSenderId: '958572345217',
  appId: '1:958572345217:web:5d7193b59c84424f095a80'
};

const NICKNAME_KEY = 'nfs_player_nickname';

const ALLOWED_SORT_FIELDS = new Set([
  'bestCompletedCount',
  'bestAvgCasesPerHour',
  'bestPeakCasesPerHour',
  'bestSurvivedSec'
]);

window.NFS = window.NFS || {};

let app = null;
let auth = null;
let db = null;
let initError = null;
let currentUser = null;
let explicitSignOut = false;
let authEpoch = 0;
let pendingAnonPromise = null;
const authListeners = new Set();

function dispatchAnalystNameEvent() {
  window.dispatchEvent(
    new CustomEvent('nfs-analyst-name-changed', {
      detail: { name: resolveDisplayName(currentUser) }
    })
  );
}

function getSavedNickname() {
  try {
    const raw = localStorage.getItem(NICKNAME_KEY);
    const trimmed = raw ? raw.trim() : '';
    return trimmed ? trimmed.slice(0, 40) : '';
  } catch (e) {
    return '';
  }
}

function resolveDisplayName(user) {
  const custom = getSavedNickname();
  if (custom) return custom;
  if (user && user.displayName) return String(user.displayName).trim().slice(0, 40) || '감정관';
  if (user && user.email) return String(user.email.split('@')[0]).trim().slice(0, 40) || '감정관';
  if (user && user.uid) return `감정관-${String(user.uid).slice(0, 4).toUpperCase()}`;
  return '감정관';
}

function toUserSummary(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    isAnonymous: Boolean(user.isAnonymous),
    displayName: resolveDisplayName(user),
    email: user.email || '',
    photoURL: user.photoURL || ''
  };
}

function notifyAuthListeners() {
  const summary = toUserSummary(currentUser);
  for (const cb of authListeners) {
    try {
      cb(summary);
    } catch (err) {
      console.error('[NFS Cloud] auth listener error:', err);
    }
  }
}

function isReady() {
  return Boolean(app && auth && db && !initError);
}

async function ensureSignedIn() {
  if (!isReady()) {
    return { ok: false, message: 'Firebase 초기화가 완료되지 않았습니다.' };
  }
  explicitSignOut = false;
  if (currentUser) {
    return { ok: true, user: toUserSummary(currentUser) };
  }
  if (auth.currentUser) {
    currentUser = auth.currentUser;
    return { ok: true, user: toUserSummary(currentUser) };
  }
  if (!pendingAnonPromise) {
    const startEpoch = authEpoch;
    pendingAnonPromise = signInAnonymously(auth)
      .then((cred) => {
        if (explicitSignOut || startEpoch !== authEpoch) {
          const active = auth.currentUser;
          if (active && !explicitSignOut) {
            currentUser = active;
            return { ok: true, user: toUserSummary(active) };
          }
          return { ok: false, code: 'auth_cancelled', message: '인증 상태가 변경되었습니다.' };
        }
        currentUser = cred.user;
        notifyAuthListeners();
        dispatchAnalystNameEvent();
        return { ok: true, user: toUserSummary(currentUser) };
      })
      .catch((err) => {
        console.error('[NFS Cloud] Anonymous sign-in failed:', err);
        return {
          ok: false,
          code: (err && err.code) || 'anon_error',
          message:
            (err && err.code) === 'auth/operation-not-allowed'
              ? 'Firebase Console에서 익명(Anonymous) 인증을 활성화해 주세요.'
              : (err && err.message) || '익명 세션 연결에 실패했습니다.'
        };
      })
      .finally(() => {
        pendingAnonPromise = null;
      });
  }
  return pendingAnonPromise;
}

try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, (user) => {
    const prevUid = currentUser ? currentUser.uid : null;
    const nextUid = user ? user.uid : null;
    currentUser = user || null;
    notifyAuthListeners();
    if (prevUid !== nextUid) {
      dispatchAnalystNameEvent();
    }
    if (!currentUser && !explicitSignOut) {
      ensureSignedIn();
    }
  });
} catch (err) {
  initError = err;
  console.error('[NFS Cloud] Firebase initialization failed:', err);
}

function formatAuthError(err) {
  const code = (err && err.code) || '';
  if (code === 'auth/unauthorized-domain') {
    return `현재 도메인(${window.location.hostname || 'localhost'})이 Firebase 승인 도메인에 등록되지 않았습니다. Firebase Console → Authentication → Settings → 승인된 도메인에 추가하세요.`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google 로그인 창이 닫혀 로그인이 취소되었습니다.';
  }
  if (code === 'auth/popup-blocked') {
    return '브라우저에서 로그인 팝업이 차단되었습니다. 팝업 허용 후 다시 시도하세요.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console(Authentication → Sign-in method)에서 Google 로그인 공급자를 먼저 활성화하세요.';
  }
  return (err && err.message) || 'Google 로그인 중 오류가 발생했습니다.';
}

function getUser() {
  return toUserSummary(currentUser);
}

function onAuthChange(cb) {
  if (typeof cb !== 'function') return () => {};
  authListeners.add(cb);
  cb(toUserSummary(currentUser));
  return () => {
    authListeners.delete(cb);
  };
}

async function signInWithGoogle() {
  if (!isReady()) {
    return { ok: false, message: 'Firebase 초기화가 완료되지 않았습니다.' };
  }
  explicitSignOut = false;
  authEpoch += 1;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    authEpoch += 1;
    currentUser = result.user;
    notifyAuthListeners();
    dispatchAnalystNameEvent();
    return { ok: true, user: toUserSummary(result.user) };
  } catch (err) {
    return {
      ok: false,
      code: (err && err.code) || 'unknown',
      message: formatAuthError(err)
    };
  }
}

async function signOut() {
  if (!isReady()) {
    return { ok: false, message: 'Firebase 초기화가 완료되지 않았습니다.' };
  }
  explicitSignOut = true;
  authEpoch += 1;
  try {
    await fbSignOut(auth);
    currentUser = null;
    notifyAuthListeners();
    dispatchAnalystNameEvent();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: (err && err.message) || '로그아웃 실패' };
  }
}

async function setNickname(rawName) {
  const cleaned = String(rawName || '').trim().slice(0, 40);
  if (!cleaned) {
    return { ok: false, message: '닉네임은 1자 이상 입력해야 합니다.' };
  }
  try {
    localStorage.setItem(NICKNAME_KEY, cleaned);
  } catch (e) {}

  window.dispatchEvent(new CustomEvent('nfs-analyst-name-changed', { detail: { name: cleaned } }));
  notifyAuthListeners();

  if (isReady()) {
    const ensured = await ensureSignedIn();
    const activeUser = auth.currentUser || currentUser;
    if (ensured.ok && activeUser) {
      const targetUid = activeUser.uid;
      const targetPhoto = String(activeUser.photoURL || '').slice(0, 500);
      try {
        const lbRef = doc(db, 'leaderboard', targetUid);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(lbRef);
          if (!snap.exists()) return;
          const prev = snap.data() || {};
          tx.update(lbRef, {
            uid: targetUid,
            displayName: cleaned,
            photoURL: targetPhoto || String(prev.photoURL || '').slice(0, 500),
            bestCompletedCount: Math.max(0, Math.floor(prev.bestCompletedCount || 0)),
            bestAvgCasesPerHour: Math.max(0, Number(prev.bestAvgCasesPerHour || 0)),
            bestPeakCasesPerHour: Math.max(0, Number(prev.bestPeakCasesPerHour || 0)),
            bestSurvivedSec: Math.max(0, Math.floor(prev.bestSurvivedSec || 0)),
            totalRuns: Math.max(1, Math.floor(prev.totalRuns || 1)),
            lastGameOverReason: String(prev.lastGameOverReason || '').slice(0, 200),
            updatedAt: serverTimestamp()
          });
        });
      } catch (err) {
        console.warn('[NFS Cloud] leaderboard nickname sync skipped/failed:', err);
      }
    }
  }

  return { ok: true, displayName: cleaned };
}

async function recordGameOverRun(state) {
  if (!isReady()) {
    return { ok: false, reason: 'not_ready', message: 'Firebase가 초기화되지 않았습니다.' };
  }
  const ensured = await ensureSignedIn();
  const targetUser = auth.currentUser || currentUser;
  if (!ensured.ok || !targetUser) {
    return {
      ok: false,
      reason: ensured.code || 'auth_failed',
      message: ensured.message || '온라인 기록 세션 생성에 실패했습니다.'
    };
  }

  const uid = targetUser.uid;
  const tycoon = window.NFS.tycoon;
  const avgRaw = tycoon && tycoon.getAverageCasesPerHour ? tycoon.getAverageCasesPerHour(state) : 0;
  const completedCount = Math.max(0, Math.min(100000, Math.floor((state && state.completedCount) || 0)));
  const avgCasesPerHour = Math.max(0, Math.min(10000, Number(Number(avgRaw || 0).toFixed(1))));
  const peakCasesPerHour = Math.max(0, Math.min(10000, Number(Number((state && state.peakCasesPerHour) || 0).toFixed(1))));
  const survivedSec = Math.max(0, Math.min(864000, Math.floor((state && state.rushElapsedSec) || 0)));
  const finalReliability = Math.max(0, Math.min(100, Number(Number((state && state.reliability) || 0).toFixed(1))));
  const finalBudget = Math.max(0, Math.min(1000000000000, Math.floor((state && state.budget) || 0)));
  const gameOverReason = String((state && state.gameOverReason) || '신뢰도 임계치 미달').slice(0, 200);

  const displayName = resolveDisplayName(targetUser);
  const photoURL = String(targetUser.photoURL || '').slice(0, 500);

  try {
    const runRef = doc(collection(db, 'users', uid, 'runs'));
    const lbRef = doc(db, 'leaderboard', uid);
    const txRes = await runTransaction(db, async (tx) => {
      const snap = await tx.get(lbRef);

      tx.set(runRef, {
        uid,
        completedCount,
        avgCasesPerHour,
        peakCasesPerHour,
        survivedSec,
        finalReliability,
        finalBudget,
        gameOverReason,
        createdAt: serverTimestamp()
      });

      if (!snap.exists()) {
        const nextDoc = {
          uid,
          displayName,
          photoURL,
          bestCompletedCount: completedCount,
          bestAvgCasesPerHour: avgCasesPerHour,
          bestPeakCasesPerHour: peakCasesPerHour,
          bestSurvivedSec: survivedSec,
          totalRuns: 1,
          lastGameOverReason: gameOverReason,
          updatedAt: serverTimestamp()
        };
        tx.set(lbRef, nextDoc);
        return {
          isNewBest: true,
          best: {
            bestCompletedCount: completedCount,
            bestAvgCasesPerHour: avgCasesPerHour,
            bestPeakCasesPerHour: peakCasesPerHour,
            bestSurvivedSec: survivedSec,
            totalRuns: 1
          }
        };
      }

      const prev = snap.data() || {};
      const nextBestCompleted = Math.max(prev.bestCompletedCount || 0, completedCount);
      const nextBestAvg = Math.max(prev.bestAvgCasesPerHour || 0, avgCasesPerHour);
      const nextBestPeak = Math.max(prev.bestPeakCasesPerHour || 0, peakCasesPerHour);
      const nextBestSurvived = Math.max(prev.bestSurvivedSec || 0, survivedSec);
      const nextRuns = Math.max(1, (prev.totalRuns || 0) + 1);
      const isNewBest =
        nextBestCompleted > (prev.bestCompletedCount || 0) ||
        nextBestAvg > (prev.bestAvgCasesPerHour || 0) ||
        nextBestPeak > (prev.bestPeakCasesPerHour || 0) ||
        nextBestSurvived > (prev.bestSurvivedSec || 0);

      tx.update(lbRef, {
        uid,
        displayName,
        photoURL,
        bestCompletedCount: nextBestCompleted,
        bestAvgCasesPerHour: nextBestAvg,
        bestPeakCasesPerHour: nextBestPeak,
        bestSurvivedSec: nextBestSurvived,
        totalRuns: nextRuns,
        lastGameOverReason: gameOverReason,
        updatedAt: serverTimestamp()
      });

      return {
        isNewBest,
        best: {
          bestCompletedCount: nextBestCompleted,
          bestAvgCasesPerHour: nextBestAvg,
          bestPeakCasesPerHour: nextBestPeak,
          bestSurvivedSec: nextBestSurvived,
          totalRuns: nextRuns
        }
      };
    });

    return {
      ok: true,
      isNewBest: txRes.isNewBest,
      displayName,
      best: txRes.best
    };
  } catch (err) {
    console.error('[NFS Cloud] recordGameOverRun failed:', err);
    return {
      ok: false,
      reason: (err && err.code) || 'firestore_error',
      message: (err && err.message) || 'Firestore 기록 저장에 실패했습니다.'
    };
  }
}

async function fetchLeaderboard(sortField = 'bestCompletedCount', maxRows = 20) {
  if (!isReady()) {
    return { ok: false, rows: [], message: 'Firebase가 초기화되지 않았습니다.' };
  }
  const field = ALLOWED_SORT_FIELDS.has(sortField) ? sortField : 'bestCompletedCount';
  const count = Math.max(1, Math.min(50, Math.floor(maxRows || 20)));
  try {
    const q = query(collection(db, 'leaderboard'), orderBy(field, 'desc'), limit(count));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return { ok: true, rows };
  } catch (err) {
    console.error('[NFS Cloud] fetchLeaderboard failed:', err);
    return { ok: false, rows: [], message: (err && err.message) || '랭킹 조회 실패' };
  }
}

async function fetchMyStats() {
  if (!isReady()) {
    return { ok: false, message: 'Firebase가 초기화되지 않았습니다.' };
  }
  const ensured = await ensureSignedIn();
  if (!ensured.ok || !currentUser) {
    return { ok: false, reason: 'auth_failed', message: ensured.message || '세션 연결 실패' };
  }
  try {
    const [bestSnap, runsSnap] = await Promise.all([
      getDoc(doc(db, 'leaderboard', currentUser.uid)),
      getDocs(query(collection(db, 'users', currentUser.uid, 'runs'), orderBy('createdAt', 'desc'), limit(10)))
    ]);
    return {
      ok: true,
      best: bestSnap.exists() ? bestSnap.data() : null,
      runs: runsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    };
  } catch (err) {
    console.error('[NFS Cloud] fetchMyStats failed:', err);
    return { ok: false, message: (err && err.message) || '내 기록 조회 실패' };
  }
}

window.NFS.cloud = {
  isReady,
  getUser,
  onAuthChange,
  ensureSignedIn,
  setNickname,
  signInWithGoogle,
  signOut,
  recordGameOverRun,
  fetchLeaderboard,
  fetchMyStats
};

window.dispatchEvent(new CustomEvent('nfs-cloud-ready'));
