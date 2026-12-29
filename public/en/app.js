try{localStorage.setItem('langChoice','en')}catch(e){}
// Hoc Tieng Anh - ung dung hoc tu so 0 den thanh thao (A1-C2, TOEIC, IELTS)
'use strict';
const D = window.DATA;
function exVi(ex){ return (D.exVi && D.exVi[ex]) || ''; }
function exViHtml(ex){ const t=exVi(ex); return t ? `<div class="ex-vi">${esc(t)}</div>` : ''; }
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().replace(/[.,!?;:'"“”‘’]/g, '').replace(/\s+/g, ' ').trim();

/* Tim kiem xep hang (29/12/2026): khop nguyen tu/dau tu len truoc, khop khong dau,
   khong de khop mot phan trong tu khac (ngu trong nguoi) chen len ket qua tot.
   Chi muc khong dau tien tinh mot lan cho moi muc; go phim debounce de trang muot. */
const foldVi = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const searchClean = s => String(s || '').toLowerCase().replace(/[.,!?;:'"“”‘’()\/]/g, ' ').replace(/\s+/g, ' ').trim();
function makeSearchIndex(enForms, vi) {
  const en = [];
  (enForms || []).forEach(f => String(f || '').split('/').forEach(x => { const t = searchClean(x); if (t) en.push(t); }));
  const viExact = searchClean(vi);
  return {
    en,
    enTokens: en.flatMap(f => f.split(' ')),
    viExact,
    viFold: foldVi(viExact),
    viExactTokens: viExact ? viExact.split(' ') : [],
    viFoldTokens: viExact ? foldVi(viExact).split(' ') : []
  };
}
function seqIndex(tokens, seq) {
  if (!seq.length || seq.length > tokens.length) return -1;
  for (let i = 0; i + seq.length <= tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < seq.length; j++) if (tokens[i + j] !== seq[j]) { ok = false; break; }
    if (ok) return i;
  }
  return -1;
}
function searchScore(idx, rawQ) {
  const qExact = searchClean(rawQ);
  if (!qExact) return 0;
  const qFold = foldVi(qExact);
  const qExactTokens = qExact.split(' ');
  const qFoldTokens = qFold.split(' ');
  const hasDiacritic = qExact !== qFold;
  let best = 0;
  // Dang tieng Anh: nguyen dang > dau dang > nguyen tu trong cum > chua mot phan (yeu).
  // Go co dau tieng Viet thi khong khop dang tieng Anh theo ban khong dau (an-voi-dau-sac != an).
  for (const f of (hasDiacritic ? [] : idx.en)) {
    if (f === qFold) best = Math.max(best, 100);
    else if (f.startsWith(qFold + ' ')) best = Math.max(best, 88);
    else if (f.startsWith(qFold)) best = Math.max(best, 76 - Math.min(8, f.length - qFold.length));
    else if (f.includes(qFold)) best = Math.max(best, 35);
  }
  if (!hasDiacritic && qFoldTokens.length === 1 && idx.enTokens.includes(qFold)) best = Math.max(best, 84);
  // Nghia tieng Viet: nguyen nghia > cum nguyen tu o dau > cum nguyen tu o giua.
  // Go CO DAU thi chi khop am tiet dung dau do (ngu-voi-dau-hoi khong khop ngu/ngu-voi-dau-huyen):
  // bo qua moi khop khong dau o phan nghia Viet; go khong dau moi khop rong.
  if (idx.viExact === qExact) best = Math.max(best, 98);
  else if (!hasDiacritic && idx.viFold === qFold) best = Math.max(best, 94);
  const atExact = seqIndex(idx.viExactTokens, qExactTokens);
  const atFold = hasDiacritic ? -1 : seqIndex(idx.viFoldTokens, qFoldTokens);
  if (atExact === 0) best = Math.max(best, 90 - Math.min(6, idx.viExactTokens.length - qExactTokens.length));
  else if (atExact > 0) best = Math.max(best, 84 - Math.min(6, atExact));
  else if (atFold === 0) best = Math.max(best, 86 - Math.min(6, idx.viFoldTokens.length - qFoldTokens.length));
  else if (atFold > 0) best = Math.max(best, 80 - Math.min(6, atFold));
  // Du cac tu nhung khong lien nhau (co dau: phai du dung dau; khong dau: khop rong)
  if (qExactTokens.length > 1) {
    if (qExactTokens.every(t => idx.viExactTokens.includes(t))) best = Math.max(best, 68);
    else if (!hasDiacritic && qFoldTokens.every(t => idx.viFoldTokens.includes(t))) best = Math.max(best, 64);
  }
  // Khop dau mot tu trong nghia: co dau thi phai khop dau co dau (ngu != nguoi);
  // khong dau thi khop dau khong dau, diem thap hon khop nguyen tu.
  if (qExactTokens.length === 1) {
    if (idx.viExactTokens.some(t => t.length > qExact.length && t.startsWith(qExact))) best = Math.max(best, 62);
    else if (!hasDiacritic && idx.viFoldTokens.some(t => t.length > qFold.length && t.startsWith(qFold))) best = Math.max(best, 54);
    else if (!hasDiacritic && idx.viFold.includes(qFold)) best = Math.max(best, 28);
  }
  return best;
}
function rankSearch(items, rawQ, getIndex, tieLen) {
  const q = searchClean(rawQ);
  if (!q) return items.slice();
  const scored = [];
  for (let i = 0; i < items.length; i++) {
    const score = searchScore(getIndex(items[i]), q);
    if (score > 0) scored.push({ item: items[i], score, i, len: tieLen ? tieLen(items[i]) : 0 });
  }
  if (!scored.length) return [];
  const top = Math.max(...scored.map(x => x.score));
  // Co ket qua tot thi bo han khop yeu (mot phan trong tu khac); chi giu khi khong co gi tot hon.
  const floor = top >= 95 ? 80 : top >= 80 ? 68 : top >= 54 ? 40 : 0;
  const ranked = scored.filter(x => x.score >= floor)
    .sort((a, b) => b.score - a.score || a.len - b.len || a.i - b.i)
    .map(x => x.item);
  return dedupeWordResults(ranked);
}
/* Khu trung ket qua tim kiem cung mat chu + nghia (vd dormitory C1 + IELTS):
   giu mot the, nhan cap/chung chi gop lai (C1 · IELTS). */
const LV_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];
function dedupeWordResults(list) {
  if (!list.length || !list[0] || typeof list[0].word !== 'string') return list;
  const seen = new Map(); const out = [];
  for (const w of list) {
    const k = w.word.toLowerCase() + '|' + searchClean(w.vi);
    const prev = seen.get(k);
    if (!prev) {
      const clone = Object.assign({}, w, { _lvs: [w.lv] });
      seen.set(k, clone); out.push(clone);
    } else if (!prev._lvs.includes(w.lv)) {
      prev._lvs.push(w.lv);
    }
  }
  for (const w of out) {
    w._lvLabel = w._lvs.slice().sort((a, b) => LV_ORDER.indexOf(a) - LV_ORDER.indexOf(b)).join(' · ');
    delete w._lvs;
  }
  return out;
}
function wordSearchIndex(w) {
  if (!w._si) w._si = makeSearchIndex([w.word], w.vi);
  return w._si;
}
function debounce(fn, ms) {
  let t = null;
  return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms || 130); };
}
function shuffle(a, seed) { const r = a.slice(); let s = seed || 42; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
const todayKey = () => new Date().toISOString().slice(0, 10);

/* ---------- Trang thai ---------- */
const DEFAULT_STATE = {
  updatedAt: 0,
  settings: { goals: ['giaotiep', 'toeic', 'ielts', 'congviec'], minutes: 25, voice: 'us' },
  lessons: {},        // "A1-0": {best, attempts, done}
  levelTests: {},     // "A1": {best, attempts, passed}
  srs: {},            // wordKey: {due, step, known}
  topicKnown: {},     // wordKey: true
  skills: {},         // skill: {correct, total}
  activity: {},       // date: minutes-ish count
  examBest: {},
  examHistory: []     // [{kind, pct, at}]
};
let S = JSON.parse(JSON.stringify(DEFAULT_STATE));
function mergeState(incoming) {
  if (!incoming || typeof incoming !== 'object') return;
  S = Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), incoming);
  S.settings = Object.assign({}, DEFAULT_STATE.settings, incoming.settings || {});
}

/* ---------- Logo Jun Jun chinh thuc mau 2: JJ long nhau nen xanh duong (Tri chon 29/12/2026) ---------- */
let logoSeq = 0;
function logoSvg(size) {
  const s = size || 48;
  const uid = ++logoSeq;
  return `<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true" role="img">
  <defs>
    <linearGradient id="jjBg${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#003da5"/><stop offset=".6" stop-color="#0066ff"/><stop offset="1" stop-color="#00a3ff"/></linearGradient>
    <linearGradient id="jjOr${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a00"/><stop offset="1" stop-color="#ff6b00"/></linearGradient>
    <clipPath id="jjClip${uid}"><rect x="2" y="2" width="96" height="96" rx="29"/></clipPath>
  </defs>
  <rect x="2" y="2" width="96" height="96" rx="29" fill="url(#jjBg${uid})"/>
  <g clip-path="url(#jjClip${uid})" opacity=".16" fill="#ffffff"><path d="M60 100 94 0h10L70 100z"/><path d="M80 100 114 0h10L90 100z"/></g>
  <g transform="skewX(-6)" fill="none" stroke-linecap="round">
    <path d="M52 20v31c0 10-6.4 16.6-15.6 16.6-8.3 0-13.8-4.6-15.6-12" stroke="rgba(255,255,255,.88)" stroke-width="10"/>
    <path d="M72 20v31c0 10-6.4 16.6-15.6 16.6-8.3 0-13.8-4.6-15.6-12" stroke="url(#jjOr${uid})" stroke-width="10"/>
  </g>
  </svg>`;
}

/* ---------- Tai khoan dang nhap ---------- */
let currentUser = null; // {username, displayName} hoac null = khach
let googleAuthEnabled = null; // null = chua biet, true/false theo cau hinh server
function stateKey() { return currentUser ? 'hta-state-' + currentUser.username.toLowerCase() : 'hta-guest-session'; }
function guestStore() { return currentUser ? localStorage : sessionStorage; }
function displayName() { return currentUser ? currentUser.displayName : 'bạn'; }
function hasProgress(st) {
  if (!st || typeof st !== 'object') return false;
  const c = o => (o && typeof o === 'object') ? Object.keys(o).length : 0;
  return c(st.lessons) + c(st.levelTests) + c(st.srs) + c(st.topicKnown) + c(st.activity) + c(st.examBest) > 0;
}
function readLocal(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
let saveTimer = null;
function save() {
  S.updatedAt = Date.now();
  try { guestStore().setItem(stateKey(), JSON.stringify(S)); } catch (e) {}
  if (!currentUser) return; // khach hoc thu: chi tam trong phien nay, khong luu ben
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch('/api/en/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) }).catch(() => {});
  }, 400);
}
async function loadState() {
  try {
    const r = await fetch('/api/en/me');
    if (r.ok) { const me = await r.json(); currentUser = me.user || null; googleAuthEnabled = !!me.googleAuth; }
  } catch (e) {}
  let local = null;
  try { local = JSON.parse(guestStore().getItem(stateKey()) || 'null'); } catch (e) {}
  let remote = null;
  if (currentUser) {
    try { const r = await fetch('/api/en/state'); if (r.ok) remote = await r.json(); } catch (e) {}
  }
  const pick = (remote && (remote.updatedAt || 0) >= ((local && local.updatedAt) || 0)) ? remote : local;
  if (pick) mergeState(pick);
}
function avatarHtml(size) {
  const cls = 'avatar' + (size === 'sm' ? ' sm' : '');
  if (currentUser && currentUser.avatar) {
    return `<img class="${cls}" src="${esc(currentUser.avatar)}" alt="Ảnh đại diện" referrerpolicy="no-referrer">`;
  }
  if (currentUser) {
    const letter = esc((currentUser.displayName || '?').trim().charAt(0).toUpperCase() || '?');
    return `<span class="${cls} letter">${letter}</span>`;
  }
  return `<span class="${cls} guest"><svg width="58%" height="58%" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="#0066ff"/><path d="M3.5 20.5c1.2-3.8 4.4-5.7 8.5-5.7s7.3 1.9 8.5 5.7z" fill="#0066ff"/></svg></span>`;
}
function renderAuth() {
  const box = $('#welcomeBox');
  if (box) {
    box.innerHTML = (currentUser
      ? `<div class="account-row">
           <button class="avatar-btn" onclick="go('stats')" title="Xem thống kê / dữ liệu đã học">${avatarHtml()}</button>
           <div class="account-name"><button class="account-name-btn" onclick="go('stats')" title="Xem thống kê tài khoản">${esc(currentUser.displayName)}</button></div>
           <button class="auth-btn ghost" onclick="doLogout()">Đăng xuất</button>
         </div>`
      : `<div class="account-row">
           <button class="auth-btn gold" onclick="openAuth()">Đăng nhập</button>
         </div>`) + langSwitchHtml('en');
  }
  const bar = $('#mobileBar');
  if (bar) {
    bar.innerHTML = `<a class="mb-brand" href="/?choose=1" title="Trang chủ — về màn hình chọn ngôn ngữ" aria-label="Trang chủ — về màn hình chọn ngôn ngữ"><span class="mb-brand-tx"><span class="jj-wordmark jj-wordmark--en" role="img" aria-label="Jun Jun"><span class="jj-j jj-j1" style="color:#ffffff">J</span>un <span class="jj-j jj-j2" style="color:#ff7a00">J</span>un</span></span></a>` +
      (currentUser
        ? `<div class="mb-user"><button class="avatar-btn" onclick="go('stats')" title="Xem thống kê / dữ liệu đã học">${avatarHtml('sm')}</button>
           <span class="mb-name"><button class="account-name-btn" onclick="go('stats')" title="Xem thống kê tài khoản"><b>${esc(currentUser.displayName)}</b></button></span>
           <button class="auth-btn ghost small" onclick="doLogout()">Đăng xuất</button>${langSwitchHtml('en', true)}</div>`
        : `<div class="mb-user mb-auth">
           <button class="auth-btn gold small" onclick="openAuth()">Đăng nhập</button>${langSwitchHtml('en', true)}</div>`);
  }
}
window.pickAvatar = function () {
  if (!currentUser) return;
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = async () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 160;
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
      const avatar = canvas.toDataURL('image/jpeg', 0.85);
      try {
        const r = await fetch('/api/en/avatar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ avatar }) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.ok) throw new Error(data.error || 'Không đổi được ảnh đại diện.');
        currentUser = data.user; render();
      } catch (e) { toast(e.message); }
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => toast('Không đọc được ảnh này, hãy chọn ảnh khác.');
    img.src = URL.createObjectURL(file);
  };
  input.click();
};
window.openAuth = function () {
  $('#authModal').innerHTML = `
  <div class="modal-back" onclick="if(event.target===this)closeAuth()">
    <div class="modal-card" role="dialog" aria-modal="true">
      <button class="modal-x" onclick="closeAuth()" aria-label="Đóng">✕</button>
      <div class="modal-head"><div class="modal-logo">${logoSvg(56)}</div><h2>Đăng nhập <span class="jj-wordmark jj-wordmark--en jj-wordmark--light"><span class="jj-j jj-j1" style="color:#0066ff">J</span>un <span class="jj-j jj-j2" style="color:#ff6b00">J</span>un</span></h2></div>
      <button class="google-btn" type="button" onclick="googleLogin()"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z"/></svg><span>Đăng nhập bằng Google</span></button>
      <div class="auth-error" id="authError" style="display:none;margin-top:14px"></div>
    </div>
  </div>`;
};
window.closeAuth = function () { $('#authModal').innerHTML = ''; };
function showAuthError(msg) {
  const errBox = $('#authError');
  if (errBox) { errBox.textContent = msg; errBox.style.display = 'block'; }
}
window.googleLogin = function () {
  if (googleAuthEnabled === false) {
    showAuthError('Đăng nhập bằng Google chưa được bật trên trang này. Cần cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên Render.');
    return;
  }
  window.location.href = '/auth/google?return=/en/';
};
window.doLogout = async function () {
  try { await fetch('/api/en/logout', { method: 'POST' }); } catch (e) {}
  currentUser = null;
  S = JSON.parse(JSON.stringify(DEFAULT_STATE));
  try { sessionStorage.removeItem('hta-guest-session'); } catch (e) {}
  view = 'home'; render();
};
function touch() { S.activity[todayKey()] = (S.activity[todayKey()] || 0) + 1; }
function streak() {
  let n = 0; const d = new Date();
  if (!S.activity[todayKey()]) d.setDate(d.getDate() - 1);
  while (S.activity[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 3200); }

/* ---------- Phat am: giong theo vai nam/nu ---------- */
const FEMALE_VOICE_HINTS = ['female', 'zira', 'samantha', 'karen', 'moira', 'fiona', 'serena', 'kate', 'amy', 'emma', 'joanna', 'salli', 'ivy', 'aria', 'jenny', 'michelle', 'libby', 'sonia', 'veena', 'heera', 'catherine', 'susan', 'allison', 'ava', 'joelle', 'tessa', 'alice', 'lucy', 'hazel'];
const MALE_VOICE_HINTS = ['male', 'david', 'daniel', 'alex', 'fred', 'george', 'ryan', 'christopher', 'eric', 'guy', 'brian', 'matthew', 'justin', 'joey', 'russell', 'arthur', 'james', 'thomas', 'oliver', 'harry', 'william', 'liam', 'noah', 'aaron', 'gordon'];
const ROLE_GENDER = { woman: 'female', female: 'female', girl: 'female', mother: 'female', sister: 'female', w: 'female', man: 'male', male: 'male', boy: 'male', father: 'male', brother: 'male', m: 'male' };
function parseTurns(text) {
  const src = String(text || '').trim();
  const re = /(?:^|\s)(Woman|Man|Female|Male|Girl|Boy|Mother|Father|Sister|Brother|Student [AB]|Student|Professor|Tutor|Lecturer|Lecture|Receptionist|Speaker [12]|Narrator|W|M)\s*:\s*/g;
  const hits = [];
  let m;
  while ((m = re.exec(src)) !== null) hits.push({ role: m[1], start: m.index, textStart: m.index + m[0].length });
  if (!hits.length) return [{ role: null, gender: null, text: src }];
  const turns = [];
  const unknownSeen = {};
  let unknownCount = 0;
  hits.forEach((hit, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].start : src.length;
    const body = src.slice(hit.textStart, end).trim();
    if (!body) return;
    const key = hit.role.toLowerCase();
    let gender = ROLE_GENDER[key] || null;
    if (!gender) {
      if (!(key in unknownSeen)) { unknownSeen[key] = unknownCount % 2 === 0 ? 'female' : 'male'; unknownCount++; }
      gender = unknownSeen[key];
    }
    turns.push({ role: hit.role, gender, text: body });
  });
  return turns.length ? turns : [{ role: null, gender: null, text: src }];
}
function pickVoice(gender) {
  const lang = S.settings.voice === 'uk' ? 'en-GB' : 'en-US';
  let vs = [];
  try { vs = speechSynthesis.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith('en')); } catch (e) {}
  if (!vs.length) return { voice: null, lang, pitch: gender === 'female' ? 1.15 : gender === 'male' ? 0.85 : 1 };
  const exact = vs.filter(v => v.lang === lang);
  const pool = exact.length ? exact : vs;
  const has = (v, hints) => hints.some(hint => v.name.toLowerCase().includes(hint));
  const isFemaleName = v => v.name.toLowerCase().includes('female') || has(v, FEMALE_VOICE_HINTS.filter(hint => hint !== 'female'));
  const isMaleName = v => !v.name.toLowerCase().includes('female') && has(v, MALE_VOICE_HINTS);
  const female = pool.find(isFemaleName) || pool.find(v => !isMaleName(v)) || pool[0];
  const male = pool.find(isMaleName) || pool.find(v => v !== female) || pool[0];
  if (gender === 'female') return { voice: female, lang, pitch: female === male ? 1.18 : 1.05 };
  if (gender === 'male') return { voice: male, lang, pitch: female === male ? 0.82 : 0.95 };
  return { voice: female, lang, pitch: 1 };
}
function speak(text, slow) {
  try {
    speechSynthesis.cancel();
    const turns = parseTurns(String(text).replace(/\bsth\b/g, 'something').replace(/\bsb\b/g, 'somebody'));
    const log = [];
    turns.forEach(turn => {
      const picked = pickVoice(turn.gender);
      const u = new SpeechSynthesisUtterance(turn.text);
      u.lang = picked.lang;
      u.rate = slow ? 0.62 : 0.92;
      u.pitch = picked.pitch;
      if (picked.voice) u.voice = picked.voice;
      log.push({ role: turn.role, gender: turn.gender, voice: picked.voice ? picked.voice.name : null, lang: u.lang, pitch: u.pitch, rate: u.rate, text: turn.text });
      speechSynthesis.speak(u);
    });
    window.__lastSpeak = log;
  } catch (e) { toast('Trình duyệt không hỗ trợ phát âm.'); }
}
window.speak = speak;
window.parseTurns = parseTurns;
window.pickVoice = pickVoice;
if ('speechSynthesis' in window) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

/* ---------- Du lieu dan xuat ---------- */
const lessonId = (lv, i) => lv + '-' + i;
function lessonsOf(lv) { return D.lessons.map((l, i) => ({ l, i })).filter(x => x.l.lv === lv); }
function levelIndex(lv) { return D.levels.findIndex(x => x.id === lv); }
function levelAllDone(lv) { return lessonsOf(lv).every(({ i }) => (S.lessons[lessonId(lv, i)] || {}).done); }
function levelPassed(lv) { return !!(S.levelTests[lv] || {}).passed; }
// Trang thai cap: open (hoc duoc), ready (cap truoc hoc xong, bam vao phai lam test cap truoc), locked
function levelState(lv) {
  const idx = levelIndex(lv);
  if (idx === 0) return 'open';
  const prev = D.levels[idx - 1].id;
  if (levelPassed(prev)) return 'open';
  if (levelAllDone(prev)) return 'ready';
  return 'locked';
}
function lessonState(lv, posInLevel) {
  const items = lessonsOf(lv);
  const rec = S.lessons[lessonId(lv, items[posInLevel].i)] || {};
  if (rec.done) return 'done';
  if (posInLevel === 0) return 'open';
  const prevRec = S.lessons[lessonId(lv, items[posInLevel - 1].i)] || {};
  return prevRec.done ? 'open' : 'locked';
}
function currentLesson() {
  for (const lv of D.levels) {
    if (levelState(lv.id) !== 'open') continue;
    const items = lessonsOf(lv.id);
    for (let p = 0; p < items.length; p++) {
      if (lessonState(lv.id, p) === 'open') return { lv: lv.id, pos: p, idx: items[p].i, lesson: items[p].l };
    }
  }
  return null;
}
let _allWordsCache = null;
function allWords() {
  if (_allWordsCache) return _allWordsCache;
  const out = []; const seen = new Set();
  const push = w => { if (!seen.has(w.key)) { seen.add(w.key); out.push(w); } };
  D.lessons.forEach((l, li) => l.w.forEach(w => push({ key: 'L:' + w[0].toLowerCase(), word: w[0], ipa: w[1], pos: w[2], vi: w[3], ex: w[4], lv: l.lv, src: 'Bài ' + l.t })));
  D.topics.forEach(t => t.words.forEach(w => push({ key: 'T:' + t.id + ':' + w[0].toLowerCase(), word: w[0], ipa: w[1], pos: w[2], vi: w[3], ex: w[4], lv: w[5], topic: t.id, src: 'Chủ đề ' + t.name })));
  (D.wordbank || []).forEach(w => push({ key: 'W:' + w[5] + ':' + w[0].toLowerCase(), word: w[0], ipa: w[1], pos: w[2], vi: w[3], ex: w[4], lv: w[5], topic: w[6], src: 'Kho từ ' + w[5] }));
  _allWordsCache = out;
  return out;
}
/* Phan bo TOAN BO kho tu cua cap vao cac bai cua cap do:
   moi muc tu trong kho xuat hien dung 1 lan trong dung 1 bai, chia deu nhat co the.
   Tu goc cua bai vao dung bai do truoc; phan con lai chia deu, tranh trung mat chu
   trong cung mot bai neu co the. */
const _lessonWordsCache = {};
function levelLessonWords(lv) {
  if (_lessonWordsCache[lv]) return _lessonWordsCache[lv];
  const items = lessonsOf(lv);
  const pool = allWords().filter(w => w.lv === lv);
  const n = items.length;
  const base = Math.floor(pool.length / n), rem = pool.length % n;
  const caps = items.map((_, i) => base + (i < rem ? 1 : 0));
  const lists = items.map(() => []);
  const assigned = new Set();
  const byKey = new Map(pool.map(w => [w.key, w]));
  const poolIdx = new Map(pool.map((w, i) => [w.key, i]));
  items.forEach(({ l }, pos) => {
    l.w.forEach(w => {
      const e = byKey.get('L:' + w[0].toLowerCase());
      if (e && !assigned.has(e.key) && lists[pos].length < caps[pos]) { lists[pos].push(e); assigned.add(e.key); }
    });
  });
  pool.forEach(e => {
    if (assigned.has(e.key)) return;
    let best = -1, bestScore = -Infinity;
    for (let pos = 0; pos < n; pos++) {
      const left = caps[pos] - lists[pos].length;
      if (left <= 0) continue;
      const dup = lists[pos].some(x => x.word.toLowerCase() === e.word.toLowerCase());
      const score = left * 2 - (dup ? 100000 : 0);
      if (score > bestScore) { bestScore = score; best = pos; }
    }
    if (best >= 0) { lists[best].push(e); assigned.add(e.key); }
  });
  items.forEach(({ l }, pos) => {
    const origOrder = new Map(l.w.map((w, i) => ['L:' + w[0].toLowerCase(), i]));
    lists[pos].sort((a, b) => {
      const oa = origOrder.has(a.key) ? origOrder.get(a.key) : 1000 + poolIdx.get(a.key);
      const ob = origOrder.has(b.key) ? origOrder.get(b.key) : 1000 + poolIdx.get(b.key);
      return oa - ob;
    });
  });
  _lessonWordsCache[lv] = lists;
  return lists;
}
function lessonWordList(lv, pos) { return levelLessonWords(lv)[pos] || []; }
function lessonWordRange(lv) {
  const sizes = levelLessonWords(lv).map(a => a.length);
  const mn = Math.min(...sizes), mx = Math.max(...sizes);
  return mn === mx ? String(mn) : mn + '–' + mx;
}
/* Bai hoc hieu dung de sinh cau hoi: tu goc cua bai + mau tu vung cua bai do */
function effectiveLesson(lv, pos, sample, seed) {
  const { l } = lessonsOf(lv)[pos];
  const all = lessonWordList(lv, pos);
  const origKeys = new Set(l.w.map(w => 'L:' + w[0].toLowerCase()));
  const orig = all.filter(w => origKeys.has(w.key));
  const rest = shuffle(all.filter(w => !origKeys.has(w.key)), seed || 1);
  const picked = orig.concat(rest).slice(0, Math.max(sample || 40, orig.length));
  return Object.assign({}, l, { w: picked.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]) });
}
function wordStats() {
  const words = allWords(); const now = Date.now();
  let nw = 0, learning = 0, review = 0, mastered = 0;
  words.forEach(w => {
    const r = S.srs[w.key];
    if (S.topicKnown[w.key] || (r && r.step >= 4)) mastered++;
    else if (!r) nw++;
    else if (r.due <= now) review++;
    else learning++;
  });
  return { total: words.length, nw, learning, review, mastered };
}
function dueWords() {
  const now = Date.now();
  return allWords().filter(w => S.srs[w.key] && S.srs[w.key].due <= now && !S.topicKnown[w.key]);
}
function addToSrs(words) {
  words.forEach(w => { if (!S.srs[w.key]) S.srs[w.key] = { due: Date.now(), step: 0 }; });
}
const SKILLS = ['Nghe', 'Nói', 'Đọc', 'Viết', 'Từ vựng', 'Ngữ pháp'];
function recordSkill(skill, correct) {
  if (!SKILLS.includes(skill)) skill = 'Từ vựng';
  const r = S.skills[skill] || { correct: 0, total: 0 };
  r.total++; if (correct) r.correct++;
  S.skills[skill] = r;
}
function skillPct(skill) { const r = S.skills[skill]; return r && r.total ? Math.round(r.correct / r.total * 100) : 0; }
const SKILL_META = {
  'Nghe': ['listen', '#0066ff'], 'Nói': ['speak', '#ff6b00'], 'Đọc': ['read', '#0b7a6e'],
  'Viết': ['write', '#e07b00'], 'Từ vựng': ['vocab', '#1557b0'], 'Ngữ pháp': ['grammar', '#6d28c9']
};
function skillLevel(pct, total) {
  if (!total) return 'Chưa luyện';
  if (pct >= 85) return 'Xuất sắc';
  if (pct >= 70) return 'Khá tốt';
  if (pct >= 50) return 'Đang tiến bộ';
  if (pct >= 30) return 'Khởi động';
  return 'Cần luyện thêm';
}
function skillTiles() {
  return '<div class="skill-grid">' + SKILLS.map(sk => {
    const r = S.skills[sk] || { correct: 0, total: 0 };
    const pct = skillPct(sk);
    const meta = SKILL_META[sk] || ['stats', '#0066ff'];
    return `<div class="skill-tile" style="--sk:${meta[1]}">
      <div class="skill-ring" style="--pct:${pct}"><div class="skill-ring-in">${icon(meta[0], 26)}</div></div>
      <div class="skill-name">${sk}</div>
      <div class="skill-pct">${pct}%</div>
      <div class="skill-lvl">${skillLevel(pct, r.total)}</div>
      <div class="skill-count">${r.total ? `${r.correct}/${r.total} câu đúng` : 'Chưa có câu nào'}</div>
    </div>`;
  }).join('') + '</div>';
}


/* ---------- Icon 3D SVG dong bo ---------- */
const ICON_DEFS = `<defs>
<linearGradient id="igGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".55" stop-color="#ffb703"/><stop offset="1" stop-color="#e07b00"/></linearGradient>
<linearGradient id="igBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd8ff"/><stop offset=".55" stop-color="#2f8cff"/><stop offset="1" stop-color="#1557b0"/></linearGradient>
<linearGradient id="igTeal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7f3e0"/><stop offset=".55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0b7a6e"/></linearGradient>
<linearGradient id="igViolet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3c8ff"/><stop offset=".55" stop-color="#9b5de5"/><stop offset="1" stop-color="#6d28c9"/></linearGradient>
<linearGradient id="igRose" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd3e2"/><stop offset=".55" stop-color="#f15a8a"/><stop offset="1" stop-color="#c2185b"/></linearGradient>
<linearGradient id="igGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9f7c0"/><stop offset=".55" stop-color="#34c759"/><stop offset="1" stop-color="#178a3c"/></linearGradient>
<linearGradient id="igSlate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8eef7"/><stop offset=".55" stop-color="#9db2cc"/><stop offset="1" stop-color="#5b718f"/></linearGradient>
<linearGradient id="igFlame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe29a"/><stop offset=".5" stop-color="#ff8a00"/><stop offset="1" stop-color="#e02424"/></linearGradient>
</defs>`;
const ICON_PATHS = {
  home: '<path d="M12 3 3 11h3v9a1 1 0 0 0 1 1h4v-6h2v6h4a1 1 0 0 0 1-1v-9h3z" fill="url(#igGold)"/><path d="M12 3 3 11h3l6-5.4L18 11h3z" fill="#fff" opacity=".35"/>',
  roadmap: '<path d="M4 20c5-1 4-6 8-7s4-5 8-6" fill="none" stroke="url(#igTeal)" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 5"/><circle cx="4.5" cy="19.5" r="2.6" fill="url(#igGold)"/><path d="M19 2.5a4.5 4.5 0 0 1 4.5 4.5c0 3.2-4.5 7.5-4.5 7.5S14.5 10.2 14.5 7A4.5 4.5 0 0 1 19 2.5z" fill="url(#igRose)"/><circle cx="19" cy="7" r="1.8" fill="#fff"/>',
  vocab: '<path d="M5 4a2 2 0 0 1 2-2h13v18H7a2 2 0 0 0-2 2z" fill="url(#igBlue)"/><path d="M5 20a2 2 0 0 1 2-2h13v4H7a2 2 0 0 1-2-2z" fill="url(#igGold)"/><path d="M9 6h7M9 10h5" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  grammar: '<path d="M10 3a2.5 2.5 0 1 1 4 0h4a1 1 0 0 1 1 1v4a2.5 2.5 0 1 0 0 4v4a1 1 0 0 1-1 1h-4a2.5 2.5 0 1 1-4 0H6a1 1 0 0 1-1-1v-4a2.5 2.5 0 1 0 0-4V4a1 1 0 0 1 1-1z" fill="url(#igViolet)"/><path d="M8 6h3M8 10h2" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>',
  exam: '<circle cx="12" cy="12" r="9" fill="url(#igRose)"/><circle cx="12" cy="12" r="6" fill="#fff"/><circle cx="12" cy="12" r="3.2" fill="url(#igGold)"/><path d="M12 12 19 5" stroke="#33465f" stroke-width="2.4" stroke-linecap="round"/><path d="M19 2.5 21.5 5 19 7.5 16.5 5z" fill="url(#igTeal)"/>',
  review: '<path d="M20 12a8 8 0 1 1-2.3-5.6" fill="none" stroke="url(#igGreen)" stroke-width="3.4" stroke-linecap="round"/><path d="M21 3v5h-5z" fill="url(#igGold)"/><path d="M12 8v4l3 2" fill="none" stroke="#33465f" stroke-width="2.2" stroke-linecap="round"/>',
  speak: '<rect x="9" y="2.5" width="6" height="12" rx="3" fill="url(#igBlue)"/><path d="M11 5v6M13.5 5v6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0" fill="none" stroke="url(#igGold)" stroke-width="2.6" stroke-linecap="round"/><path d="M12 17.5V21M8.5 21h7" stroke="#33465f" stroke-width="2.4" stroke-linecap="round"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2" fill="none" stroke="url(#igGold)" stroke-width="3.2" stroke-linecap="round"/>',
  settings: '<path d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5z" fill="#fff"/><path d="M12 2.8l1.2 2.6 2.7-1 1 2.7 2.9.3-.6 2.8 2.2 1.9-2 2 .6 2.8-2.9.3-1 2.7-2.7-1L12 21.2l-1.2-2.6-2.7 1-1-2.7-2.9-.3.6-2.8-2.2-1.9 2-2L4.2 6.1l2.9-.3 1-2.7 2.7 1z" fill="url(#igSlate)" fill-rule="evenodd" opacity=".95"/>',
  flame: '<path d="M12 2.5c1 4-4.5 6-4.5 10.5a4.8 4.8 0 0 0 9.6 0c0-2-1-3.4-2-4.8-.3 1.2-1 2-2 2.6.6-3-.2-6.3-1.1-8.3z" fill="url(#igFlame)"/><path d="M12 21.5a3 3 0 0 1-3-3c0-2 2-3 3-5 1 2 3 3 3 5a3 3 0 0 1-3 3z" fill="#ffe29a"/>',
  check: '<circle cx="12" cy="12" r="9.5" fill="url(#igGreen)"/><path d="m8 12.5 2.6 2.6L16.4 9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  clock: '<circle cx="12" cy="12" r="9.5" fill="url(#igGold)"/><circle cx="12" cy="12" r="7.6" fill="#fff8e6"/><path d="M12 7.5V12l3.2 2" fill="none" stroke="#92600a" stroke-width="2.4" stroke-linecap="round"/>',
  bell: '<path d="M12 3a6 6 0 0 1 6 6c0 4 1.2 5.4 2 6.5H4C4.8 14.4 6 13 6 9a6 6 0 0 1 6-6z" fill="url(#igGold)"/><circle cx="12" cy="18.6" r="2.2" fill="url(#igRose)"/>',
  listen: '<path d="M4 15v-3a8 8 0 0 1 16 0v3" fill="none" stroke="url(#igBlue)" stroke-width="3" stroke-linecap="round"/><rect x="2.5" y="13" width="5" height="8" rx="2.4" fill="url(#igGold)"/><rect x="16.5" y="13" width="5" height="8" rx="2.4" fill="url(#igGold)"/><path d="M19 21a3 3 0 0 1-3 2h-2" fill="none" stroke="#33465f" stroke-width="2.2" stroke-linecap="round"/>',
  read: '<path d="M12 6c-2-1.6-4.6-2.4-8-2.4v15c3.4 0 6 .8 8 2.4 2-1.6 4.6-2.4 8-2.4v-15c-3.4 0-6 .8-8 2.4z" fill="url(#igTeal)"/><path d="M12 6v15" stroke="#fff" stroke-width="2"/><path d="M6.5 8.5c1.4.1 2.6.5 3.7 1.1M6.5 12c1.4.1 2.6.5 3.7 1.1M17.5 8.5c-1.4.1-2.6.5-3.7 1.1M17.5 12c-1.4.1-2.6.5-3.7 1.1" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".85"/>',
  write: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" fill="url(#igGold)"/><path d="m14.5 6.5 3 3M4 20l4-1-3-3z" fill="#33465f" opacity=".75"/><path d="M3 22.5h18" stroke="url(#igBlue)" stroke-width="2.4" stroke-linecap="round"/>',
  cap: '<path d="M12 5 23 10l-11 5L1 10z" fill="url(#igBlue)"/><path d="M6 12.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5l-6 2.7z" fill="url(#igGold)"/><path d="M21 11v6" stroke="#e07b00" stroke-width="2.2" stroke-linecap="round"/>'
};
function icon(name, size) {
  return jjIcon(name, size || 22);
}

/* Icon rieng kho cap do + chu de tu vung (SVG gold dong bo Mau 6) */
const LEVEL_ICONS = {
  A1: '<path d="M12 21v-8" stroke="url(#igGreen)" stroke-width="2.6" stroke-linecap="round"/><path d="M12 13c0-4-3-6.5-7.5-6.5C4.5 11 7 13.5 12 13z" fill="url(#igGreen)"/><path d="M12 10c0-4 3-6.5 7.5-6.5C19.5 8 17 10.5 12 10z" fill="url(#igGold)"/>',
  A2: '<path d="M3 20h6v-5h6v-5h6" fill="none" stroke="url(#igGold)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="20" r="2" fill="url(#igTeal)"/><path d="M18 3v7M18 3l4 2-4 2" fill="url(#igRose)" stroke="url(#igGold)" stroke-width="1.6" stroke-linejoin="round"/>',
  B1: '<path d="M4 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-5 4z" fill="url(#igTeal)"/><path d="M18 9h1a2 2 0 0 1 2 2v6l-3.5-2.5H13" fill="none" stroke="url(#igGold)" stroke-width="2.4" stroke-linejoin="round"/><path d="M7.5 7h6M7.5 10h4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  B2: '<path d="M5 21 10 9l4 5 5-9" fill="none" stroke="url(#igGold)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 5V2M19 2l4 1.8L19 5.6" fill="url(#igRose)" stroke="url(#igGold)" stroke-width="1.4" stroke-linejoin="round"/><circle cx="5" cy="21" r="2" fill="url(#igTeal)"/>',
  C1: '<path d="M7 3h10l4 6-9 12L3 9z" fill="url(#igViolet)"/><path d="M3 9h18M12 21 8.5 9 12 3l3.5 6z" fill="none" stroke="#fff" stroke-width="1.5" opacity=".65"/>',
  C2: '<path d="m3 18 1.5-9L10 13l2-8 2 8 5.5-4L21 18z" fill="url(#igGold)"/><rect x="3" y="18" width="18" height="3" rx="1.5" fill="url(#igRose)"/><circle cx="12" cy="13.5" r="1.7" fill="#fff"/>',
  TOEIC: '<rect x="3" y="8" width="18" height="12" rx="2.5" fill="url(#igGold)"/><path d="M9 8V6a3 3 0 0 1 3-3 3 3 0 0 1 3 3v2" fill="none" stroke="url(#igTeal)" stroke-width="2.4"/><path d="M3 13h18" stroke="#7a5510" stroke-width="2"/><rect x="10" y="11.5" width="4" height="3.4" rx="1" fill="#fff3d6"/>',
  IELTS: '<path d="M12 4 23 9l-11 5L1 9z" fill="url(#igViolet)"/><path d="M6 11.5V16c0 1.8 2.7 3.2 6 3.2s6-1.4 6-3.2v-4.5l-6 2.7z" fill="url(#igGold)"/><path d="M21 10v6.5" stroke="url(#igGold)" stroke-width="2.2" stroke-linecap="round"/><circle cx="21" cy="18" r="1.6" fill="url(#igRose)"/>'
};
const TOPIC_ICONS = {
  family: '<circle cx="8" cy="8" r="3.4" fill="url(#igGold)"/><circle cx="16.5" cy="9" r="2.8" fill="url(#igRose)"/><path d="M2.5 20c.6-3.6 2.8-5.4 5.5-5.4S12.9 16.4 13.5 20z" fill="url(#igTeal)"/><path d="M13.8 20c.4-2.9 2-4.4 4.2-4.4 2 0 3.4 1.5 3.8 4.4z" fill="url(#igViolet)"/>',
  home: '<path d="M12 3 3 11h3v9a1 1 0 0 0 1 1h4v-6h2v6h4a1 1 0 0 0 1-1v-9h3z" fill="url(#igGold)"/><path d="M12 3 3 11h3l6-5.4L18 11h3z" fill="#fff" opacity=".35"/>',
  food: '<path d="M3 12h18a9 9 0 0 1-18 0z" fill="url(#igRose)"/><path d="M6 9c2-3 4 1 6-2M12 9c2-3 4 1 6-2" fill="none" stroke="url(#igGold)" stroke-width="2.2" stroke-linecap="round"/><path d="M8 21h8" stroke="url(#igGold)" stroke-width="2.6" stroke-linecap="round"/>',
  health: '<path d="M12 21S3.5 15.5 3.5 9.3A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.5 3.3C20.5 15.5 12 21 12 21z" fill="url(#igRose)"/><path d="M6 12h3l1.6-3 2.4 5L14.6 12H18" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  work: '<rect x="3" y="8" width="18" height="12" rx="2.5" fill="url(#igGold)"/><path d="M9 8V6a3 3 0 0 1 3-3 3 3 0 0 1 3 3v2" fill="none" stroke="url(#igTeal)" stroke-width="2.4"/><path d="M3 13h18" stroke="#7a5510" stroke-width="2"/><rect x="10" y="11.5" width="4" height="3.4" rx="1" fill="#fff3d6"/>',
  office: '<rect x="3" y="4" width="18" height="13" rx="2.5" fill="url(#igBlue)"/><path d="M6 8l3.5 2.5L6 13M12 13.5h5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 21h6M12 17v4" stroke="url(#igGold)" stroke-width="2.6" stroke-linecap="round"/>',
  travel: '<path d="M22 12 3 20l4.5-6.5L3 7z" fill="url(#igTeal)"/><path d="M7.5 13.5 22 12" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M7.5 13.5 9 20l2.5-5.5" fill="url(#igGold)"/>',
  transport: '<rect x="5" y="3" width="14" height="14" rx="3.5" fill="url(#igBlue)"/><path d="M5 11h14" stroke="#fff" stroke-width="2"/><circle cx="9" cy="14.5" r="1.4" fill="#0066ff"/><circle cx="15" cy="14.5" r="1.4" fill="#0066ff"/><path d="m8 21 2-4M16 21l-2-4" stroke="url(#igGold)" stroke-width="2.4" stroke-linecap="round"/>',
  shopping: '<path d="M5 8h14l-1.2 12a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" fill="url(#igViolet)"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" fill="none" stroke="url(#igGold)" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="15" r="2" fill="#0066ff"/>',
  money: '<circle cx="12" cy="12" r="9" fill="url(#igGold)"/><circle cx="12" cy="12" r="6.8" fill="none" stroke="#fff3d6" stroke-width="1.6"/><path d="M12 6.5v11M15 8.8c-.7-.8-1.8-1.2-3-1.2-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4 0 1.3-1.3 2.2-3 2.2-1.3 0-2.5-.5-3.2-1.4" fill="none" stroke="#7a5510" stroke-width="1.9" stroke-linecap="round"/>',
  tech: '<rect x="7" y="2.5" width="10" height="19" rx="2.8" fill="url(#igBlue)"/><rect x="9" y="5.5" width="6" height="10" rx="1.2" fill="#eaf6ff"/><circle cx="12" cy="18.8" r="1.3" fill="#0066ff"/>',
  education: '<path d="M12 4 23 9l-11 5L1 9z" fill="url(#igBlue)"/><path d="M6 11.5V16c0 1.8 2.7 3.2 6 3.2s6-1.4 6-3.2v-4.5l-6 2.7z" fill="url(#igGold)"/><path d="M21 10v6.5" stroke="url(#igGold)" stroke-width="2.2" stroke-linecap="round"/>',
  environment: '<path d="M20 4C11 4 4.5 9.5 4.5 17c0 1.2.2 2.3.6 3.2C6 15 10 10.5 16 7.5c-5 4-8.5 8.5-9.8 13.1.9.3 1.9.4 2.9.4C16.5 21 20 13.5 20 4z" fill="url(#igGreen)"/>',
  sport: '<circle cx="12" cy="12" r="9" fill="#f7f3e8"/><path d="M12 8l3.4 2.5-1.3 4h-4.2l-1.3-4z" fill="url(#igSlate)"/><path d="M12 3v5M20.5 9.5l-5.1 1M17 19.5l-3-5M7 19.5l2.9-5M3.5 9.5l5.1 1" stroke="url(#igGold)" stroke-width="1.7"/>',
  entertainment: '<rect x="3" y="9" width="18" height="11" rx="2.5" fill="url(#igViolet)"/><path d="m4 9 1.8-4.5L21 7l-1 2.5" fill="url(#igGold)"/><path d="m10.5 12.2 5 2.6-5 2.6z" fill="#fff"/>',
  emotion: '<circle cx="12" cy="12" r="9.2" fill="url(#igGold)"/><circle cx="8.8" cy="10" r="1.3" fill="#5b4300"/><circle cx="15.2" cy="10" r="1.3" fill="#5b4300"/><path d="M7.8 14.2c1.2 1.8 2.6 2.7 4.2 2.7s3-.9 4.2-2.7" fill="none" stroke="#5b4300" stroke-width="2" stroke-linecap="round"/><circle cx="6.8" cy="13.4" r="1.5" fill="url(#igRose)" opacity=".65"/><circle cx="17.2" cy="13.4" r="1.5" fill="url(#igRose)" opacity=".65"/>',
  weather: '<circle cx="8" cy="8" r="4" fill="url(#igGold)"/><path d="M8 1.8v2M1.8 8h2M3.6 3.6l1.4 1.4M12.4 3.6 11 5" stroke="url(#igGold)" stroke-width="2" stroke-linecap="round"/><path d="M9 20h9a4 4 0 0 0 .6-7.9A6 6 0 0 0 7.2 14 3.6 3.6 0 0 0 9 20z" fill="url(#igBlue)"/>',
  city: '<path d="M4 21V8h7v13z" fill="url(#igBlue)"/><path d="M11 21V3h8v18z" fill="url(#igViolet)"/><path d="M7 11h1.6M7 15h1.6M14.5 7h1.6M14.5 11h1.6M14.5 15h1.6" stroke="#ffe9a8" stroke-width="1.9" stroke-linecap="round"/><path d="M2.5 21h19" stroke="url(#igGold)" stroke-width="2.4" stroke-linecap="round"/>',
  animal: '<ellipse cx="12" cy="15.5" rx="5" ry="4.2" fill="url(#igGold)"/><circle cx="5.8" cy="10.5" r="2.1" fill="url(#igRose)"/><circle cx="9.3" cy="7.3" r="2.2" fill="url(#igGold)"/><circle cx="14.7" cy="7.3" r="2.2" fill="url(#igGold)"/><circle cx="18.2" cy="10.5" r="2.1" fill="url(#igRose)"/>',
  clothes: '<path d="m8.5 4-5 3.2 2.3 3.6L8 9.5V20a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9.5l2.2 1.3 2.3-3.6-5-3.2a3.8 3.8 0 0 1-7 0z" fill="url(#igTeal)"/><path d="M8.5 4a3.8 3.8 0 0 0 7 0" fill="none" stroke="#fff" stroke-width="1.8"/>',
  body: '<circle cx="12" cy="5" r="3" fill="url(#igGold)"/><path d="M12 9v5M6.5 11.5h11M12 14l-3.5 7M12 14l3.5 7" fill="none" stroke="url(#igTeal)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  time: '<circle cx="12" cy="12" r="9.2" fill="url(#igGold)"/><circle cx="12" cy="12" r="7.4" fill="#fff8e6"/><path d="M12 7.6V12l3.1 2" fill="none" stroke="#92600a" stroke-width="2.4" stroke-linecap="round"/>',
  number: '<path d="M9.5 3 7.8 21M16.8 3 15.1 21M4 8.5h17M3 15.5h17" fill="none" stroke="url(#igGold)" stroke-width="2.7" stroke-linecap="round"/>',
  color: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.4-2.2-.5-1.1.2-2.3 1.6-2.3H18a4.5 4.5 0 0 0 4-4.7C21.4 7.2 17.2 3 12 3z" fill="url(#igViolet)"/><circle cx="7.5" cy="10" r="1.7" fill="#ff8fab"/><circle cx="12" cy="7.2" r="1.7" fill="#0066ff"/><circle cx="16.5" cy="10" r="1.7" fill="#7ee2c0"/><circle cx="8.5" cy="15" r="1.7" fill="#9fd8ff"/>',
  science: '<path d="M10 3h4M11 3v5.5L5.8 18a2.4 2.4 0 0 0 2.1 3.5h8.2a2.4 2.4 0 0 0 2.1-3.5L13 8.5V3" fill="none" stroke="url(#igTeal)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 15h8l1.8 3.2a1.4 1.4 0 0 1-1.2 2.1H7.4a1.4 1.4 0 0 1-1.2-2.1z" fill="url(#igViolet)"/><circle cx="11" cy="17.5" r="1.1" fill="#fff"/><circle cx="14" cy="16.3" r=".8" fill="#0066ff"/>',
  law: '<path d="M12 3v15M7 21h10M12 6H5M12 6h7" fill="none" stroke="url(#igGold)" stroke-width="2.5" stroke-linecap="round"/><path d="m5 6-2.8 6a4.6 4.6 0 0 0 5.6 0z" fill="url(#igTeal)"/><path d="m19 6-2.8 6a4.6 4.6 0 0 0 5.6 0z" fill="url(#igRose)"/><circle cx="12" cy="5" r="1.8" fill="url(#igGold)"/>',
  art: '<path d="M18.5 3.5a2.8 2.8 0 0 1 2 4.8L11 17.8l-4.6 1.4 1.4-4.6z" fill="url(#igRose)"/><path d="m14.5 7.5 2 2" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M5 21c3.5.5 7-.5 9.5-2.5" fill="none" stroke="url(#igGold)" stroke-width="2.6" stroke-linecap="round"/>',
  society: '<circle cx="7" cy="8" r="3.2" fill="url(#igTeal)"/><circle cx="17" cy="8" r="3.2" fill="url(#igGold)"/><path d="M1.8 20c.5-3.4 2.6-5.1 5.2-5.1 1.5 0 2.8.6 3.7 1.7M22.2 20c-.5-3.4-2.6-5.1-5.2-5.1-1.5 0-2.8.6-3.7 1.7" fill="none" stroke="url(#igViolet)" stroke-width="2.6" stroke-linecap="round"/><path d="m9.5 17.5 2.5 2 2.5-2" fill="none" stroke="url(#igRose)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  daily: '<circle cx="12" cy="13" r="5" fill="url(#igGold)"/><path d="M12 3v3M4.5 8l2 2M19.5 8l-2 2M3 21h18" stroke="url(#igRose)" stroke-width="2.4" stroke-linecap="round"/><path d="M6 21a6 6 0 0 1 12 0z" fill="url(#igTeal)"/>',
  business: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2" stroke="url(#igGold)" stroke-width="2.8" stroke-linecap="round"/><path d="m4 12 6-5 5 3 6-6" fill="none" stroke="url(#igTeal)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  geography: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="url(#igGreen)"/><path d="M9 4v14M15 6v14" stroke="#fff" stroke-width="1.8" opacity=".7"/><circle cx="12" cy="11" r="2.2" fill="url(#igRose)"/>',
  communication: '<path d="M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9l-5 4z" fill="url(#igBlue)"/><circle cx="8.5" cy="10.5" r="1.4" fill="#fff"/><circle cx="12.5" cy="10.5" r="1.4" fill="#ffe9a8"/><circle cx="16.5" cy="10.5" r="1.4" fill="#fff"/>',
  culture: '<path d="M12 3v3M8 6h8l1.5 3h-11z" fill="url(#igGold)"/><path d="M7 9h10c1.8 2.2 1.8 7.8 0 10H7C5.2 16.8 5.2 11.2 7 9z" fill="url(#igRose)"/><path d="M12 19v3M9 22h6" stroke="url(#igGold)" stroke-width="2.2" stroke-linecap="round"/>',
  personality: '<circle cx="12" cy="8" r="4" fill="url(#igGold)"/><path d="M4.5 21c1-4 4-6 7.5-6s6.5 2 7.5 6z" fill="url(#igViolet)"/><path d="m18.5 3 .7 1.8L21 5.5l-1.8.7-.7 1.8-.7-1.8L16 5.5l1.8-.7z" fill="url(#igRose)"/>',
  general: '<circle cx="12" cy="12" r="9.2" fill="url(#igBlue)"/><path d="M3 12h18M12 2.8c2.8 2.7 4.2 5.8 4.2 9.2s-1.4 6.5-4.2 9.2c-2.8-2.7-4.2-5.8-4.2-9.2S9.2 5.5 12 2.8z" fill="none" stroke="#ffe9a8" stroke-width="1.8"/>'
};
function levelIcon(lv, size) {
  return `<svg class="ic3d" width="${size || 30}" height="${size || 30}" viewBox="0 0 24 24" aria-hidden="true">${LEVEL_ICONS[lv] || ICON_PATHS.vocab}</svg>`;
}
function topicIcon(t, size) {
  if (t.id && t.id.startsWith('pv-')) {
    const verb = t.id.slice(3);
    const fs = verb.length > 5 ? 6.2 : verb.length > 4 ? 7.4 : 8.6;
    return `<svg class="ic3d" width="${size || 30}" height="${size || 30}" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="url(#igBlue)"/><rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="none" stroke="url(#igGold)" stroke-width="1.4"/><text x="12" y="15.4" text-anchor="middle" font-family="Sora,Arial,sans-serif" font-weight="800" font-size="${fs}" fill="#fff">${verb}</text></svg>`;
  }
  return `<svg class="ic3d" width="${size || 30}" height="${size || 30}" viewBox="0 0 24 24" aria-hidden="true">${TOPIC_ICONS[t.id] || ICON_PATHS.vocab}</svg>`;
}

/* ---------- Dieu huong ---------- */
const VIEWS = [
  ['home', 'home', 'Trang chủ'], ['roadmap', 'roadmap', 'Lộ trình'], ['vocab', 'vocab', 'Từ vựng chủ đề'],
  ['verbs', 'grammar', 'Động từ bất quy tắc'],
  ['exam', 'exam', 'Luyện thi'], ['review', 'review', 'Ôn từ SRS'],
  ['speak', 'speak', 'Luyện nói'], ['settings', 'settings', 'Cài đặt']
];
let view = 'home';
function renderNav() {
  renderAuth();
  const due = dueWords().length;
  // Nut Trang chu (Tri chot 29/12/2026): bam vao ra trang dau tien luc moi vao
  // (man hinh chon ngon ngu), khong phai dashboard trong phan hoc.
  $('#sideNav').innerHTML = VIEWS.map(([id, ic, name]) =>
    id === 'home'
      ? `<button class="${view === id ? 'on' : ''}" onclick="goHomeStart()" title="Trang chủ — về màn hình chọn ngôn ngữ"><span class="ic">${icon(ic)}</span>${name}</button>`
      : `<button class="${view === id ? 'on' : ''}" onclick="go('${id}')"><span class="ic">${icon(ic)}</span>${name}${id === 'review' && due ? ` <span class="pill gold">${due}</span>` : ''}</button>`).join('');
  $('#bottomNav').innerHTML = VIEWS.filter(v => ['home', 'roadmap', 'vocab', 'exam', 'review'].includes(v[0])).map(([id, ic, name]) =>
    id === 'home'
      ? `<button class="${view === id ? 'on' : ''}" onclick="goHomeStart()" title="Trang chủ — về màn hình chọn ngôn ngữ" aria-label="Trang chủ — về màn hình chọn ngôn ngữ"><span class="ic">${icon(ic, 30)}</span>${name}</button>`
      : `<button class="${view === id ? 'on' : ''}" onclick="go('${id}')"><span class="ic">${icon(ic, 30)}</span>${name.replace(' chủ đề', '').replace(' SRS', '')}</button>`).join('');
  const done = Object.values(S.lessons).filter(r => r.done).length;
  const sideStats = $('#sideStats');
  if (sideStats) sideStats.innerHTML = `<span>${icon('flame', 18)} ${streak()} ngày</span><span>${icon('check', 18)} ${done}/${D.lessons.length} bài</span><span>${icon('clock', 18)} ${S.settings.minutes} phút/ngày</span>`;
}

/* ---------- Nut Back/Forward trinh duyet (History API + hash routing) ---------- */
let applyingRoute = false;
let currentRoute = '';
let lastQuizCfg = null;
function navPush(route) {
  if (applyingRoute) return;
  const hash = '#/' + route;
  if (location.hash === hash) { currentRoute = route; return; }
  currentRoute = route;
  try { history.pushState({ route }, '', hash); } catch (e) { location.hash = hash; }
}
function applyRoute(route) {
  route = String(route || 'home').replace(/^#?\/?/, '');
  if (!route) route = 'home';
  currentRoute = route;
  applyingRoute = true;
  try {
    const parts = route.split('/');
    const head = parts[0];
    if (head !== 'level') closeLevelPopupDom();
    if (['home', 'roadmap', 'vocab', 'verbs', 'exam', 'review', 'stats', 'speak', 'settings'].includes(head)) {
      view = head; render(); window.scrollTo(0, 0);
    } else if (head === 'level' && parts[1] && levelIndex(decodeURIComponent(parts[1])) >= 0) {
      view = 'roadmap'; render(); openLevel(decodeURIComponent(parts[1])); window.scrollTo(0, 0);
    } else if (head === 'lesson' && parts[1] != null && parts[2] != null
        && levelIndex(decodeURIComponent(parts[1])) >= 0
        && Number.isInteger(Number(parts[2])) && Number(parts[2]) >= 0
        && Number(parts[2]) < lessonsOf(decodeURIComponent(parts[1])).length) {
      view = 'roadmap'; openLesson(decodeURIComponent(parts[1]), Number(parts[2]));
    } else if (head === 'bank' && parts[1]) {
      view = 'vocab'; openLevelWords(decodeURIComponent(parts[1]));
    } else if (head === 'topic' && parts[1]) {
      view = 'vocab'; openTopic(decodeURIComponent(parts[1]));
    } else if (head === 'quiz' && lastQuizCfg) {
      startQuiz(lastQuizCfg);
    } else if (head === 'flash' && flash) {
      flash.idx = 0; renderFlash(); window.scrollTo(0, 0);
    } else {
      view = 'home'; render(); window.scrollTo(0, 0);
    }
  } finally { applyingRoute = false; }
}
window.addEventListener('popstate', () => {
  const route = location.hash.replace(/^#\/?/, '') || 'home';
  if (route === currentRoute) return;
  applyRoute(route);
});
window.addEventListener('hashchange', () => {
  const route = location.hash.replace(/^#\/?/, '') || 'home';
  if (route === currentRoute) return;
  applyRoute(route);
});

window.go = function (v) { closeLevelPopupDom(); levelPopupPushed = false; navPush(v); view = v; render(); window.scrollTo(0, 0); };
window.goHomeStart = function () {
  closeLevelPopupDom(); levelPopupPushed = false;
  if (typeof closeWordPopupDom === 'function') closeWordPopupDom();
  if (typeof closeVerbPopupDom === 'function') closeVerbPopupDom();
  window.location.href = '/?choose=1';
};
function render() {
  renderNav();
  const m = $('#main');
  if (view === 'home') m.innerHTML = viewHome();
  else if (view === 'roadmap') m.innerHTML = viewRoadmap();
  else if (view === 'vocab') m.innerHTML = viewVocab();
  else if (view === 'verbs') m.innerHTML = viewVerbs();
  else if (view === 'exam') m.innerHTML = viewExam();
  else if (view === 'review') return startReview();
  else if (view === 'stats') m.innerHTML = viewStats();
  else if (view === 'speak') m.innerHTML = viewSpeak();
  else if (view === 'settings') m.innerHTML = viewSettings();
  bindSearch();
  bindVerbSearch();
}
function topbar() {
  return `<div class="topbar"><div class="search"><span>${jjIcon('search', 20)}</span><input id="searchBox" name="jj-search" placeholder="Tìm từ vựng tiếng Anh hoặc nghĩa tiếng Việt..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" data-form-type="other"></div></div>
  <div id="searchResult"></div>`;
}
/* Phan trang luoi the tu: moi trang 24 the cho de hoc, khong nut tai them (29/12/2026) */
const WORDS_PER_PAGE = 24;
function pageSlice(words, page) {
  const pages = Math.max(1, Math.ceil(words.length / WORDS_PER_PAGE));
  const p = Math.min(Math.max(1, page || 1), pages);
  const start = (p - 1) * WORDS_PER_PAGE;
  return { shown: words.slice(start, start + WORDS_PER_PAGE), page: p, pages, start };
}
function pagerHtml(total, page, goFn) {
  const pages = Math.ceil(total / WORDS_PER_PAGE);
  if (pages <= 1) return '';
  const nums = [...new Set([1, 2, page - 1, page, page + 1, pages - 1, pages])]
    .filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  let mid = '', prev = 0;
  for (const n of nums) {
    if (prev && n - prev > 1) mid += '<span class="pager-ellipsis" aria-hidden="true">…</span>';
    mid += `<button type="button" class="pager-btn${n === page ? ' on' : ''}" ${n === page ? 'aria-current="page"' : ''} onclick="${goFn}(${n})">${n}</button>`;
    prev = n;
  }
  return `<nav class="pager" aria-label="Chuyển trang từ vựng">
    <button type="button" class="pager-btn pager-nav" ${page <= 1 ? 'disabled' : ''} onclick="${goFn}(${page - 1})">← Trước</button>${mid}
    <button type="button" class="pager-btn pager-nav" ${page >= pages ? 'disabled' : ''} onclick="${goFn}(${page + 1})">Sau →</button></nav>`;
}
function scrollToGridTop(el) {
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - 84;
  window.scrollTo(0, Math.max(0, y));
}
let searchState = { hits: [], page: 1 };
function renderSearchResults() {
  const box2 = $('#searchResult'); if (!box2) return;
  const { shown, page, pages, start } = pageSlice(searchState.hits, searchState.page);
  searchState.page = page;
  box2.innerHTML = `<div class="card" id="searchCard" style="margin-bottom:18px"><h3>Kết quả tìm kiếm (${searchState.hits.length.toLocaleString('vi')})</h3>
    <div class="mut" style="margin:8px 0 12px">Trang ${page}/${pages} · từ ${start + 1}–${start + shown.length} trong ${searchState.hits.length.toLocaleString('vi')} kết quả</div>
    <div class="words">${shown.map(wordCard).join('')}</div>${pagerHtml(searchState.hits.length, page, 'searchGoPage')}</div>`;
}
window.searchGoPage = function (p) { searchState.page = p; renderSearchResults(); scrollToGridTop($('#searchCard')); };
function bindSearch() {
  const box = $('#searchBox'); if (!box) return;
  const run = debounce(() => {
    const q = box.value.trim(); const box2 = $('#searchResult'); if (!box2) return;
    if (q.length < 2) { box2.innerHTML = ''; searchState = { hits: [], page: 1 }; return; }
    searchState.hits = rankSearch(allWords(), q, wordSearchIndex, w => String(w.vi || '').length);
    searchState.page = 1;
    if (searchState.hits.length) renderSearchResults();
    else box2.innerHTML = `<div class="card" style="margin-bottom:18px">Không tìm thấy từ nào khớp “${esc(box.value)}”.</div>`;
  }, 130);
  box.addEventListener('input', run);
}

function wordExtraHtml(w) {
  const ex = (D.extra || {})[String(w.word).toLowerCase()];
  if (!ex) return '';
  const [senses, family, collocs, syn] = [ex[0] || [], ex[1] || [], ex[2] || [], ex[3] || []];
  let h = '';
  if (senses.length) {
    h += `<div class="wx"><span class="wx-label">Nghĩa khác</span>` +
      senses.map(s => `<div class="wx-line"><i>${esc(s[0])}</i> ${esc(s[1])}</div>`).join('') + `</div>`;
  }
  if (family.length) {
    h += `<div class="wx"><span class="wx-label">Họ từ</span><div class="wx-chips">` +
      family.map(f => `<button class="wx-chip" onclick="speak('${esc(f).replace(/'/g, "\\'")}')" title="Nghe phát âm">${esc(f)}</button>`).join('') + `</div></div>`;
  }
  if (syn.length) {
    h += `<div class="wx"><span class="wx-label">Đồng nghĩa</span><div class="wx-chips">` +
      syn.map(f => `<button class="wx-chip syn" onclick="speak('${esc(f).replace(/'/g, "\\'")}')" title="Nghe phát âm">${esc(f)}</button>`).join('') + `</div></div>`;
  }
  if (collocs.length) {
    // Nhom cum theo loai: cum danh tu/dong tu/tinh tu/trang tu/gioi tu/phrasal verb/collocation
    const TYPE_ORDER = ['phrasal verb', 'cụm động từ', 'cụm danh từ', 'cụm tính từ', 'cụm trạng từ', 'cụm giới từ', 'collocation'];
    const groups = new Map();
    for (const c of collocs) {
      const t = c[2] && TYPE_ORDER.includes(c[2]) ? c[2] : '';
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(c);
    }
    const line = c => `<div class="wx-line"><button class="wx-phrase" onclick="speak('${esc(c[0]).replace(/'/g, "\\'")}')" title="Nghe phát âm">${esc(c[0])}</button>${c[1] ? ' — ' + esc(c[1]) : ''}</div>`;
    h += `<div class="wx"><span class="wx-label">Cụm từ thường gặp</span>`;
    for (const t of TYPE_ORDER) {
      if (!groups.has(t)) continue;
      h += `<div class="wx-sub">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</div>` + groups.get(t).map(line).join('');
    }
    if (groups.has('')) h += groups.get('').map(line).join('');
    h += `</div>`;
  }
  return h;
}
function wordCard(w) {
  const known = S.topicKnown[w.key] || ((S.srs[w.key] || {}).step >= 4);
  return `<div class="word word-compact"><div class="word-top"><span class="word-head"><span class="w${w.word.length>13?' w-xlong':w.word.length>9?' w-long':''}">${esc(w.word)}</span><button class="word-speak" onclick="speak('${esc(w.word).replace(/'/g, "\\'")}')" title="Nghe phát âm" aria-label="Nghe phát âm ${esc(w.word)}">${jjIcon('volume', 20)}</button></span><span class="pill ${known ? 'ok' : 'blue'}">${known ? 'Đã thuộc' : esc(w._lvLabel || w.lv)}</span></div>
  <div class="ipa">${esc(w.ipa)} · ${esc(w.pos)}</div><div class="word-vi"><b>${esc(w.vi)}</b></div>
  <div class="ex">“${esc(w.ex)}”</div>${exViHtml(w.ex)}
  <button type="button" class="word-detail-btn" onclick="openWordDetail('${esc(w.key).replace(/'/g, "\\'")}')">${jjIcon('book', 17)} Chi tiết</button></div>`;
}
/* ---------- Popup chi tiet tu (28/12/2026) ---------- */
let wordPopupKey = null;
let wordPopupPushed = false;
function wordDetailHtml(w) {
  const known = S.topicKnown[w.key] || ((S.srs[w.key] || {}).step >= 4);
  return `<div class="wd-head"><span class="word-head"><span class="wd-word">${esc(w.word)}</span><button class="word-speak" onclick="speak('${esc(w.word).replace(/'/g, "\\'")}')" title="Nghe phát âm" aria-label="Nghe phát âm ${esc(w.word)}">${jjIcon('volume', 20)}</button></span><span class="pill ${known ? 'ok' : 'blue'}">${known ? 'Đã thuộc' : esc(w._lvLabel || w.lv)}</span></div>
  <div class="ipa">${esc(w.ipa)} · ${esc(w.pos)}</div><div class="word-vi wd-vi"><b>${esc(w.vi)}</b></div>
  <div class="ex">“${esc(w.ex)}”</div>${exViHtml(w.ex)}${wordExtraHtml(w)}${wordVerbHtml(w)}
  <div class="wd-actions">
    <button class="speak-btn" onclick="speak('${esc(w.ex).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Câu ví dụ</button>
    <button class="speak-btn" onclick="toggleKnown('${esc(w.key)}')">${S.topicKnown[w.key] ? '↩ Chưa thuộc' : '✓ Đã thuộc'}</button>
    <button class="speak-btn" onclick="addOneSrs('${esc(w.key)}')">➕ Ôn SRS</button>
  </div><div class="mut" style="margin-top:10px">${esc(w.src)}</div>`;
}
function closeWordPopupDom() {
  const el = document.getElementById('wordPopup');
  if (el) el.remove();
  wordPopupKey = null;
  if (!document.getElementById('levelPopup')) document.body.style.overflow = '';
}
window.closeWordDetail = function () {
  if (!wordPopupKey) return;
  if (wordPopupPushed) { wordPopupPushed = false; history.back(); return; }
  closeWordPopupDom();
};
window.openWordDetail = function (key) {
  const w = allWords().find(x => x.key === key); if (!w) return;
  closeWordPopupDom();
  wordPopupKey = key;
  try { history.pushState({ wordPopup: key }, '', location.href); wordPopupPushed = true; } catch (e) { wordPopupPushed = false; }
  const wrap = document.createElement('div');
  wrap.id = 'wordPopup';
  wrap.innerHTML = `<div class="modal-back wd-back" onclick="if(event.target===this)closeWordDetail()">
    <div class="wd-card" role="dialog" aria-modal="true" aria-label="Chi tiết từ ${esc(w.word)}">
      <button class="lp-x wd-x" onclick="closeWordDetail()" aria-label="Đóng chi tiết từ">✕</button>
      <div class="wd-body" id="wordDetailBody">${wordDetailHtml(w)}</div>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const x = wrap.querySelector('.wd-x'); if (x) x.focus();
};
function refreshWordPopup() {
  if (!wordPopupKey) return;
  const w = allWords().find(x => x.key === wordPopupKey);
  const body = document.getElementById('wordDetailBody');
  if (w && body) body.innerHTML = wordDetailHtml(w);
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && wordPopupKey) closeWordDetail();
});
window.addEventListener('popstate', () => {
  if (wordPopupKey) { wordPopupPushed = false; closeWordPopupDom(); }
});
window.toggleKnown = function (key) { if (S.topicKnown[key]) delete S.topicKnown[key]; else S.topicKnown[key] = true; save(); const y = window.scrollY; applyRoute(currentRoute); window.scrollTo(0, y); refreshWordPopup(); };
window.addOneSrs = function (key) { if (!S.srs[key]) S.srs[key] = { due: Date.now(), step: 0 }; save(); renderNav(); refreshWordPopup(); };
window.showWord = function (key) {
  const w = allWords().find(x => x.key === key); if (!w) return;
  $('#searchResult').innerHTML = `<div class="card" style="margin-bottom:18px"><div class="words">${wordCard(w)}</div></div>`;
  $('#searchResult').scrollIntoView({ behavior: 'smooth' });
};

/* ---------- Trang chu ---------- */
function viewHome() {
  const st = wordStats(); const cur = currentLesson(); const due = dueWords().length;
  const readyLv = D.levels.find(lv => levelState(lv.id) === 'ready');
  const readyPrev = readyLv ? D.levels[levelIndex(readyLv.id) - 1].id : null;
  const doneLessons = Object.values(S.lessons).filter(r => r.done).length;
  const cefr = D.levels.map(lv => {
    const s = levelState(lv.id);
    const cls = levelPassed(lv.id) ? 'done' : (s === 'open' ? 'now' : '');
    return `<span class="${cls}">${lv.id}${levelPassed(lv.id) ? ' ✓' : ''}</span>`;
  }).join('');
  const bars = skillTiles();
  const topicCards = D.topics.slice(0, 6).map(t => topicCard(t)).join('');
  return `
  <div class="hero"><h2>Chào ${esc(displayName())}, hôm nay học ${S.settings.minutes} phút nhé 💪</h2>
  <p>${cur ? `Bài tiếp theo: <b style="color:#fff">${esc(cur.lv)} · ${esc(cur.lesson.t)}</b> — ${esc(cur.lesson.d)}` : readyLv ? `Bạn đã học hết cấp ${readyPrev}. Làm <b style="color:#fff">bài test tổng hợp 30 câu</b> để mở khóa cấp ${readyLv.id}.` : 'Bạn đã hoàn thành toàn bộ lộ trình. Tuyệt vời!'}</p>
  <div class="hero-stats"><span>${icon('flame', 18)} ${streak()} ngày liên tục</span><span>${icon('check', 18)} ${doneLessons}/${D.lessons.length} bài đã học</span><span>${icon('clock', 18)} Mục tiêu ${S.settings.minutes} phút/ngày</span></div>
  <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;position:relative;z-index:1">
    ${cur ? `<button class="btn" onclick="openLesson('${cur.lv}',${cur.pos})">▶ Học bài tiếp theo</button>` : readyLv ? `<button class="btn" onclick="startLevelTest('${readyPrev}')">📝 Làm test mở khóa ${readyLv.id}</button>` : ''}
    <button class="btn ghost" onclick="go('vocab')">${icon('vocab', 22)} Từ vựng theo chủ đề</button>
    ${due ? `<button class="btn ghost" onclick="go('review')">${icon('review', 22)} Ôn ${due} từ đến hạn</button>` : ''}
  </div></div>
  <div class="grid g-main" style="margin-top:18px">
    <div style="display:flex;flex-direction:column;gap:18px;min-width:0">
      <div class="card"><h2>${st.total.toLocaleString('vi')} từ trong ngân hàng từ</h2>
        <div class="stat4">
          <div class="stat s-new"><div class="n">${st.nw}</div><div><b>Mới</b><small>Chưa học</small></div></div>
          <div class="stat s-learn"><div class="n">${st.learning}</div><div><b>Đang học</b><small>Trong lịch ôn</small></div></div>
          <div class="stat s-review"><div class="n">${st.review}</div><div><b>Cần ôn</b><small>Đến hạn hôm nay</small></div></div>
          <div class="stat s-master"><div class="n">${st.mastered}</div><div><b>Đã thuộc</b><small>Đánh dấu / SRS bậc cao</small></div></div>
        </div>
        <h3 style="margin-top:20px">Thang CEFR của bạn</h3><div class="cefr">${cefr}</div>
      </div>
      <div class="card"><h2>${icon('stats', 24)} 6 kỹ năng</h2>${bars}</div>
      <div class="card"><h2>Bộ từ theo chủ đề</h2><div class="topics" style="margin-top:14px">${topicCards}</div>
        <button class="btn blue small" style="margin-top:16px" onclick="go('vocab')">Xem tất cả chủ đề →</button></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:18px">
      <div class="card"><h3>${due} từ cần ôn hôm nay</h3><div class="mut">Đừng quên ôn nhé!</div>
        <button class="btn block" style="margin-top:14px" onclick="go('review')" ${due ? '' : 'disabled'}>${icon('cap', 22)} Ôn ngay</button>
        <div class="mut" style="text-align:center;margin-top:10px"><a href="#" onclick="go('vocab');return false">Học từ mới theo chủ đề</a></div></div>
      <div class="card"><h3>${icon('bell', 22)} Nhắc học hằng ngày</h3></div>
            <div class="card"><h3>Mục tiêu của bạn</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${goalPills()}</div>
      <button class="btn ghost small" style="margin-top:14px" onclick="go('settings')">Đổi cài đặt</button></div>
    </div>
  </div>`;
}
function goalPills() {
  const map = { giaotiep: '🗣️ Giao tiếp thành thạo', toeic: '🎯 TOEIC', ielts: '🎓 IELTS', congviec: '💼 Công việc' };
  return S.settings.goals.map(g => `<span class="pill gold">${map[g] || g}</span>`).join('') || '<span class="mut">Chưa chọn</span>';
}
function topicCard(t) {
  const words = topicWords(t);
  const known = words.filter(w => wordStatus(w) === 'mastered').length;
  const pct = words.length ? Math.round(known / words.length * 100) : 0;
  return `<button class="topic vocab-card" onclick="openTopic('${t.id}')">
    <span class="vocab-card-top"><span class="vocab-ic">${topicIcon(t, 32)}</span><b class="vocab-name">${esc(t.name)}</b><span class="vocab-arrow" aria-hidden="true">→</span></span>
    <span class="vocab-meta"><span><strong>${words.length.toLocaleString('vi')}</strong> từ</span><span class="vocab-dot">·</span><span>đã thuộc <strong>${known.toLocaleString('vi')}</strong></span></span>
    <span class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></span>
  </button>`;
}

/* ---------- Lo trinh ---------- */
function viewRoadmap() {
  const cards = D.levels.map((lv, idx) => {
    const s = levelState(lv.id); const items = lessonsOf(lv.id);
    const done = items.filter(({ i }) => (S.lessons[lessonId(lv.id, i)] || {}).done).length;
    const words = levelWords(lv.id).length;
    const test = S.levelTests[lv.id] || {};
    const badge = levelPassed(lv.id) ? '<span class="pill ok">✓ Đã đậu test cấp</span>'
      : s === 'open' ? '<span class="pill blue">Đang mở</span>'
      : s === 'ready' ? '<span class="pill warn">🔓 Sẵn sàng mở khóa — bấm để làm test</span>'
      : '<span class="pill grey">' + jjIcon('lock', 14) + ' Đang khóa</span>';
    return `<div class="level ${s === 'locked' ? 'locked' : ''} ${s === 'ready' ? 'ready' : ''} ${s === 'open' && !levelPassed(lv.id) ? 'current' : ''}">
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3>${esc(lv.name)}</h3>${badge}</div>
      <div class="mut">${esc(lv.desc)}</div>
      <p style="margin:10px 0;font-size:14px">${esc(lv.goal)}</p>
      <div class="mut">${items.length} bài · ${words.toLocaleString('vi')} từ trong cả cấp (${lessonWordRange(lv.id)} từ/bài) · TOEIC ${esc(lv.toeic)} · IELTS ${esc(lv.ielts)}</div>
      <div class="progress" style="margin:12px 0"><i style="width:${items.length ? Math.round(done / items.length * 100) : 0}%"></i></div>
      <div class="mut" style="margin-bottom:14px">Đã học ${done}/${items.length} bài${test.best != null ? ` · test cấp cao nhất ${test.best}%` : ''}</div>
      <button class="btn ${s === 'ready' ? '' : 'blue'} small level-btn" onclick="openLevel('${lv.id}')">
        ${s === 'locked' ? jjIcon('lock', 16) + ' Xem mục lục' : s === 'ready' ? jjIcon('write', 16) + ' Làm test mở khóa' : 'Vào học →'}</button>
    </div>`;
  }).join('');
  return topbar() + `<div class="card"><h2>${jjIcon('roadmap', 26)} Lộ trình đầy đủ A1 → C2</h2></div>
  <div class="levels" style="margin-top:18px">${cards}</div>`;
}
/* ---------- Popup muc luc bai hoc theo cap (28/12/2026) ---------- */
let levelPopupLv = null;      // cap dang mo popup, null = khong mo
let levelPopupPushed = false; // popup mo bang nut bam (da push history) hay tu hash san co
function closeLevelPopupDom() {
  const el = document.getElementById('levelPopup');
  if (el) el.remove();
  levelPopupLv = null;
  document.body.style.overflow = '';
}
window.closeLevelPopup = function () {
  if (!levelPopupLv) return;
  if (levelPopupPushed) { levelPopupPushed = false; history.back(); return; }
  closeLevelPopupDom();
  try { history.replaceState({ route: 'roadmap' }, '', '#/roadmap'); } catch (e) { location.hash = '#/roadmap'; }
  currentRoute = 'roadmap';
};
window.openLessonFromPopup = function (lv, pos) {
  const s = levelState(lv);
  if (s === 'locked') { toast('Cấp ' + lv + ' đang khóa. Học xong cấp trước và đậu bài test mở khóa nhé.'); return; }
  if (lessonState(lv, pos) === 'locked') { toast('Bài này đang khóa — đậu bài làm tổng hợp bài trước (≥80%) để mở.'); return; }
  closeLevelPopupDom();
  openLesson(lv, pos);
};
window.startLevelTestFromPopup = function (lv) {
  closeLevelPopupDom();
  startLevelTest(lv);
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && levelPopupLv) closeLevelPopup();
});
window.openLevel = function (lv) {
  const li = levelIndex(lv);
  if (li < 0) { view = 'roadmap'; render(); return; }
  const s = levelState(lv);
  if (s === 'ready') {
    const prev = D.levels[li - 1].id;
    return startLevelTest(prev);
  }
  if (!applyingRoute) { navPush('level/' + encodeURIComponent(lv)); levelPopupPushed = true; }
  else levelPopupPushed = false;
  const meta = D.levels[li];
  const items = lessonsOf(lv);
  const done = items.filter(({ i }) => (S.lessons[lessonId(lv, i)] || {}).done).length;
  const test = S.levelTests[lv] || {};
  const badge = levelPassed(lv) ? '<span class="pill ok">✓ Đã đậu test cấp</span>'
    : s === 'open' ? '<span class="pill blue">Đang mở</span>'
    : '<span class="pill grey">' + jjIcon('lock', 14) + ' Đang khóa</span>';
  const tiles = items.map(({ l, i }, pos) => {
    const st = lessonState(lv, pos); const rec = S.lessons[lessonId(lv, i)] || {};
    const locked = st === 'locked' || s === 'locked';
    const num = st === 'done' ? '✓' : locked ? jjIcon('lock', 18) : (pos + 1);
    const sub = st === 'done' ? `Đã học · cao nhất ${rec.best}%`
      : locked ? (s === 'locked' ? 'Khóa — đậu test mở khóa cấp trước' : 'Khóa — đậu bài trước (≥80%)')
      : 'Sẵn sàng học';
    return `<button class="lp-tile ${st === 'done' ? 'done' : ''} ${locked ? 'locked' : 'open'}" onclick="openLessonFromPopup('${lv}',${pos})">
      <span class="lp-top"><span class="lp-num">${num}</span><span class="lp-words">${lessonWordList(lv, pos).length} từ</span></span>
      <span class="lp-title">Bài ${pos + 1}: ${esc(l.t)}</span>
      <span class="lp-desc">${esc(l.d)}</span>
      <span class="lp-sub">${st === 'done' ? '<span class="pill ok">ĐÃ HỌC</span>' : ''}${sub}</span>
    </button>`;
  }).join('');
  const allDone = levelAllDone(lv);
  closeLevelPopupDom();
  levelPopupLv = lv;
  const wrap = document.createElement('div');
  wrap.id = 'levelPopup';
  wrap.innerHTML = `<div class="modal-back lp-back" onclick="if(event.target===this)closeLevelPopup()">
    <div class="lp-card" role="dialog" aria-modal="true" aria-label="Mục lục bài học cấp ${esc(lv)}">
      <div class="lp-head">
        <div class="lp-head-main">
          <div class="lp-head-row"><h2>${esc(meta.name)}</h2>${badge}</div>
          <div class="lp-head-meta">Đã học ${done}/${items.length} bài · ${levelWords(lv).length.toLocaleString('vi')} từ trong cả cấp${test.best != null ? ` · test cấp cao nhất ${test.best}%` : ''}</div>
          <div class="progress lp-progress"><i style="width:${items.length ? Math.round(done / items.length * 100) : 0}%"></i></div>
          ${s === 'locked' ? '<div class="lp-lock-note">' + jjIcon('lock', 18) + ' Cấp này đang khóa — bạn xem được mục lục; học xong cấp trước và đậu bài test mở khóa để vào học.</div>' : ''}
        </div>
        <button class="lp-x" onclick="closeLevelPopup()" aria-label="Đóng mục lục">✕</button>
      </div>
      <div class="lp-body"><div class="lp-grid">${tiles}</div>
      ${allDone && s === 'open' ? `<div class="feedback ${test.passed ? 'ok' : 'bad'}" style="margin-top:16px"><b class="t">${test.passed ? '✓ Bạn đã đậu bài test cấp ' + lv : '🎉 Học hết cấp ' + lv + '!'}</b>
        <div class="why">${test.passed ? 'Cấp tiếp theo đã mở khóa.' : 'Làm bài test tổng hợp toàn bộ kiến thức cấp ' + lv + ', đạt ≥80% để mở khóa cấp tiếp theo.'}</div>
        <button class="btn small" style="margin-top:12px" onclick="startLevelTestFromPopup('${lv}')">${test.passed ? 'Làm lại bài test' : '📝 Làm bài test mở khóa'}</button></div>` : ''}
      </div>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const x = wrap.querySelector('.lp-x'); if (x) x.focus();
};

/* ---------- Sinh cau hoi 14 dang ---------- */
function distractors(pool, correct, n, seed) {
  const key = x => String(x).trim().toLowerCase();
  const seen = new Set([key(correct)]);
  const uniq = pool.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
  return shuffle(uniq, seed).slice(0, n);
}
function mkOpts(correct, wrongs, seed) {
  const key = x => String(x).trim().toLowerCase();
  const seen = new Set([key(correct)]);
  const uniqWrongs = wrongs.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
  const opts = shuffle([correct].concat(uniqWrongs), seed);
  return { opts, ans: opts.indexOf(correct) };
}
// Moi cau: {type, skill, q, audio, passage, opts?, ans?, accept?, why, fix}

/* Dang bai bo sung 29/12/2026: viet lai cau paraphrase, dien tu doan van, nghe chep doan dai */
const PARAPHRASE_BANK = [
  ['The book is too expensive for me to buy.', 'The book is so expensive that I cannot buy it.', ['The book is cheap enough for me to buy.', 'I bought the book because it was expensive.', 'The book is more expensive than mine.']],
  ['She started learning English three years ago.', 'She has learned English for three years.', ['She stopped learning English three years ago.', 'She will learn English in three years.', 'She learned English three years later.']],
  ['Unless it rains, we will go hiking.', 'If it does not rain, we will go hiking.', ['We will go hiking because it rains.', 'It rained, so we went hiking.', 'We never go hiking in the rain.']],
  ['The manager asked him to finish the report by Friday.', 'He was asked to finish the report by Friday.', ['He asked the manager to finish the report.', 'The report was finished on Friday.', 'The manager finished the report for him.']],
  ['No other student in class is as tall as Nam.', 'Nam is the tallest student in class.', ['Nam is taller than some students.', 'Every student is taller than Nam.', 'Nam is not tall enough for the class.']],
  ['I have never eaten such delicious food before.', 'This is the most delicious food I have ever eaten.', ['I often eat delicious food like this.', 'I do not like this food at all.', 'This food is less delicious than before.']],
  ['Because the traffic was heavy, we arrived late.', 'Due to the heavy traffic, we arrived late.', ['We arrived late although traffic was light.', 'Heavy traffic made us arrive early.', 'We avoided the heavy traffic and arrived late.']],
  ['He is interested in learning Japanese.', 'Learning Japanese interests him.', ['He finds Japanese boring.', 'Japanese is too hard for him to learn.', 'He teaches Japanese to others.']],
  ['The company will launch the product next month.', 'The product will be launched next month.', ['The product was launched last month.', 'The company launched the product yesterday.', 'The product will never be launched.']],
  ['It took her two hours to finish the homework.', 'She spent two hours finishing the homework.', ['She finished the homework in two minutes.', 'The homework took her two days.', 'She did not finish the homework.']],
  ['Although he was tired, he kept working.', 'Despite being tired, he kept working.', ['He stopped working because he was tired.', 'He was tired, so he went home.', 'He worked because he was not tired.']],
  ['You should book the tickets in advance.', 'It is advisable to book the tickets in advance.', ['You must not book the tickets early.', 'The tickets were booked in advance.', 'Booking tickets in advance is impossible.']],
  ['The film was so boring that we left early.', 'It was such a boring film that we left early.', ['The film was exciting, so we stayed.', 'We left early because the film ended.', 'The boring film kept us until the end.']],
  ['He drives more carefully than his brother.', 'His brother drives less carefully than he does.', ['His brother is the most careful driver.', 'He drives as carefully as his brother.', 'His brother never drives carefully.']],
  ['If you study hard, you will pass the exam.', 'Study hard and you will pass the exam.', ['You passed the exam without studying.', 'Studying hard made you fail.', 'You will fail if you study hard.']],
  ['The house was built in 1990.', 'They built the house in 1990.', ['The house will be built in 1990.', 'Nobody built the house in 1990.', 'The house was sold in 1990.']],
  ['I last saw her two weeks ago.', 'I have not seen her for two weeks.', ['I saw her again two weeks later.', 'I see her every two weeks.', 'She saw me two weeks ago.']],
  ['It is necessary for students to wear uniforms.', 'Students have to wear uniforms.', ['Students may choose any clothes.', 'Uniforms are not allowed at school.', 'Students wore uniforms yesterday only.']],
  ['The weather was too cold to go swimming.', 'The weather was not warm enough to go swimming.', ['It was warm enough to go swimming.', 'We went swimming despite the cold.', 'The cold weather made swimming popular.']],
  ['She speaks English fluently.', 'She is fluent in English.', ['She is learning English slowly.', 'English is her first language only.', 'She cannot speak English at all.']],
  ['We had better leave now.', 'It would be a good idea to leave now.', ['We left a long time ago.', 'Leaving now is a bad idea.', 'We will leave tomorrow instead.']],
  ['The report must be submitted by Monday.', 'You must submit the report by Monday.', ['The report was submitted on Monday.', 'Monday is the day to write the report.', 'Nobody needs the report by Monday.']],
  ['He was delighted to hear the good news.', 'The good news delighted him.', ['He was sad about the news.', 'He had not heard the news yet.', 'The news was not good at all.']],
  ['Few people attended the meeting.', 'Not many people attended the meeting.', ['A lot of people attended the meeting.', 'Everyone attended the meeting.', 'The meeting was cancelled.']],
];
const CLOZE_BANK = [
  ['Every morning, Lan wakes up at six and goes for a short walk around the lake. After breakfast, she takes the bus to work and spends the day helping customers. In the evening, she usually cooks dinner and reads a book before bed.', 'bus', ['train', 'plane', 'boat']],
  ['The library is a quiet place where students can borrow books and study. Visitors must keep their phones silent so that everyone can concentrate. On weekends, the library also holds free English classes for children.', 'silent', ['loud', 'bright', 'empty']],
  ['Before the trip, we checked the weather forecast and packed warm clothes. The train journey took four hours, but the views of the mountains were beautiful. When we arrived, the hotel staff welcomed us with hot tea.', 'weather', ['traffic', 'ticket', 'luggage']],
  ['Regular exercise is good for both the body and the mind. Doctors recommend walking for at least thirty minutes a day. People who exercise often sleep better and feel less stressed at work.', 'exercise', ['medicine', 'coffee', 'television']],
  ['The new café near the station opens at seven in the morning. It serves fresh bread, cakes and several kinds of coffee. Many office workers stop there on their way to work because the service is quick.', 'coffee', ['rice', 'soup', 'salad']],
  ['Learning a language takes time and patience. Students should practise a little every day rather than studying for many hours once a week. Making mistakes is normal, and each mistake is a chance to improve.', 'mistakes', ['exams', 'books', 'lessons']],
  ['The city plans to build a new park next year. The park will have a lake, walking paths and a playground for children. Local people hope it will make the neighbourhood greener and healthier.', 'park', ['airport', 'factory', 'hospital']],
  ['When shopping online, customers should check the price and delivery time carefully. If the product is damaged, most stores allow buyers to return it within thirty days and get their money back.', 'return', ['keep', 'sell', 'hide']],
  ['The team worked hard to finish the project before the deadline. They met every morning to share progress and solve problems together. In the end, the manager praised them for their excellent work.', 'deadline', ['holiday', 'weekend', 'meeting']],
  ['Plants need sunlight, water and air to grow. If a plant does not get enough light, its leaves turn yellow. Gardeners often move pots near a window during winter.', 'sunlight', ['music', 'paper', 'plastic']],
  ['The museum tells the story of the town from ancient times to today. Visitors can see old photographs, tools and clothes. A guide explains the history in both Vietnamese and English.', 'history', ['future', 'weather', 'price']],
  ['Good sleep helps students remember what they learn. Experts say teenagers need about eight hours of sleep each night. Using phones late at night can make it harder to fall asleep.', 'sleep', ['food', 'exercise', 'music']],
];
const DICTATION_BANK = [
  'The train to the airport leaves every twenty minutes. Please buy your ticket before you go to the platform.',
  'Our office will move to a new building next month. The new address is near the central station.',
  'She has studied English for two years. Now she can talk with foreign customers with confidence.',
  'The weather will be sunny tomorrow morning. We plan to have a picnic by the river.',
  'Please remember to bring your passport and boarding pass. The check-in counter closes forty minutes before departure.',
  'The library opens at nine and closes at eight in the evening. Students can borrow up to five books at a time.',
  'He usually walks to work because his house is near the office. On rainy days, he takes the bus instead.',
  'The hotel offers a free breakfast for all guests. You can also use the swimming pool on the top floor.',
  'Learning new words every day is important. Try to use each word in a sentence to remember it better.',
  'The meeting has been moved to Friday afternoon. Please prepare your report before the meeting starts.',
  'This park is popular with families at weekends. Children play near the lake while parents drink coffee.',
  'If you feel sick, you should rest and drink plenty of water. See a doctor if the fever continues.',
];

function lessonQuestions(lesson, count, seedBase) {
  const qs = []; const W = lesson.w, P = lesson.p;
  const viPool = W.map(w => w[3]), enPool = W.map(w => w[0]);
  W.forEach((w, i) => {
    const seed = seedBase + i * 13;
    // 1 Trac nghiem nghia Anh->Viet
    let o = mkOpts(w[3], distractors(viPool, w[3], 3, seed), seed + 1);
    qs.push({ type: 'Trắc nghiệm nghĩa', skill: 'Từ vựng', q: `“${w[0]}” ${w[1]} nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `“${w[0]}” (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: ${w[4]}`, fix: `Ghi nhớ theo cụm: đọc to “${w[0]} — ${w[3]}” rồi đặt một câu với nó.` });
    // 2 Nghe chon tu
    o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 2), seed + 3);
    qs.push({ type: 'Nghe chọn từ', skill: 'Nghe', audio: w[0], q: 'Nghe và chọn từ bạn nghe được:', opts: o.opts, ans: o.ans,
      why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.`, fix: 'Nghe lại chậm, chú ý âm đầu và trọng âm của từ.' });
    // 3 Go tu theo nghia
    qs.push({ type: 'Gõ từ tiếng Anh', skill: 'Viết', q: `Viết từ tiếng Anh nghĩa là “${w[3]}” (${w[2]}):`, accept: [w[0]],
      why: `Đáp án đúng: “${w[0]}” ${w[1]}. Ví dụ: ${w[4]}`, fix: 'Viết lại từ 3 lần và đọc to để nhớ mặt chữ.' });
    // 4 Dien cho trong trong cau vi du
    const blanked = w[4].replace(new RegExp(w[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '_____');
    if (blanked !== w[4]) {
      o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 4), seed + 5);
      qs.push({ type: 'Điền chỗ trống', skill: 'Ngữ pháp', q: `Điền từ thích hợp: “${blanked}”`, opts: o.opts, ans: o.ans,
        why: `Câu đầy đủ: “${w[4]}” — “${w[0]}” nghĩa là ${w[3]}, hợp nghĩa và ngữ pháp của câu.`, fix: 'Đọc cả câu, dịch nghĩa rồi mới chọn từ.' });
    }
  });
  P.forEach((p, i) => {
    const seed = seedBase + 500 + i * 17;
    // 5 Trac nghiem nghia mau cau (doc hieu)
    let o = mkOpts(p[1], distractors(P.map(x => x[1]), p[1], 3, seed), seed + 1);
    qs.push({ type: 'Đọc hiểu mẫu câu', skill: 'Đọc', q: `Câu “${p[0]}” nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `“${p[0]}” dịch là “${p[1]}”.`, fix: 'Dịch từng cụm trong câu, đừng dịch từng từ rời.' });
    // 6 Nghe cau chon nghia (khong hien chu)
    qs.push({ type: 'Nghe câu chọn nghĩa', skill: 'Nghe', audio: p[0], q: 'Nghe câu và chọn nghĩa đúng:', opts: o.opts, ans: o.ans,
      why: `Câu bạn nghe là “${p[0]}” — ${p[1]}`, fix: 'Nghe lại và bắt từ khóa chính trong câu.' });
    // 7 Nghe chep chinh ta
    qs.push({ type: 'Nghe chép chính tả', skill: 'Nghe', audio: p[0], q: 'Nghe và gõ lại nguyên câu tiếng Anh:', accept: [p[0]],
      why: `Câu đúng: “${p[0]}” (${p[1]})`, fix: 'Nghe chậm từng cụm, chú ý từ nối và âm cuối.' });
    // 8 Dich Viet -> Anh
    qs.push({ type: 'Dịch Việt → Anh', skill: 'Viết', q: `Dịch sang tiếng Anh: “${p[1]}”`, accept: [p[0]],
      why: `Câu mẫu: “${p[0]}”. Cách diễn đạt khác đúng ngữ pháp cũng có thể chấp nhận khi tự chấm.`, fix: 'Học thuộc mẫu câu theo cụm, không dịch từng chữ.' });
    // 9 Sap xep tu thanh cau
    const words = p[0].replace(/[.!?]/g, '').split(/\s+/);
    if (words.length >= 3 && words.length <= 9) {
      qs.push({ type: 'Sắp xếp câu', skill: 'Ngữ pháp', q: 'Sắp xếp các từ thành câu đúng:', arrange: shuffle(words, seed + 2), accept: [words.join(' ')],
        why: `Câu đúng: “${p[0]}” — chủ ngữ đứng trước động từ.`, fix: 'Tìm chủ ngữ trước, rồi động từ, rồi phần còn lại.' });
    }
    // 10 Hoi dap hoi thoai: chon cau tra loi hop ly (dung mau cau khac lam nhieu)
    o = mkOpts(p[0], distractors(P.map(x => x[0]), p[0], 3, seed + 3), seed + 4);
    qs.push({ type: 'Hội thoại hỏi–đáp', skill: 'Nói', q: `Người đối thoại nói: “${p[1]}” (tiếng Việt). Câu tiếng Anh tương ứng là:`, opts: o.opts, ans: o.ans,
      why: `“${p[1]}” nói bằng tiếng Anh là “${p[0]}”.`, fix: 'Luyện nói to câu mẫu 3 lần với tốc độ tự nhiên.' });
  });
  // 11-14 tu diem ngu phap cua bai
  const g = lesson.g;
  g.ex.forEach((ex, i) => {
    const seed = seedBase + 900 + i * 19;
    let o = mkOpts(ex[1], distractors(g.ex.map(x => x[1]).concat(P.map(x => x[1])), ex[1], 3, seed), seed + 1);
    qs.push({ type: 'Ngữ pháp: hiểu câu', skill: 'Ngữ pháp', q: `Theo cấu trúc “${g.t}”, câu “${ex[0]}” nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `${g.note} Câu mẫu: “${ex[0]}” = “${ex[1]}”.`, fix: 'Đọc lại phần giảng cấu trúc rồi làm lại câu tương tự.' });
    // Sua loi sai: dao hai tu ke nhau
    const words = ex[0].replace(/[.!?]/g, '').split(/\s+/);
    if (words.length >= 4) {
      const variants = [];
      for (let j = 1; j < words.length - 1 && variants.length < 2; j++) {
        const wrong = words.slice(); [wrong[j], wrong[j + 1]] = [wrong[j + 1], wrong[j]];
        const v = wrong.join(' ') + '.';
        if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      for (let t = 0; t < 8 && variants.length < 2; t++) {
        const v = shuffle(words, seed + 2 + t * 7).join(' ') + '.';
        if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      o = mkOpts(ex[0], variants, seed + 3);
      qs.push({ type: 'Sửa lỗi sai', skill: 'Ngữ pháp', q: `Câu nào đúng ngữ pháp theo cấu trúc “${g.t}”?`, opts: o.opts, ans: o.ans,
        why: `Câu đúng: “${ex[0]}”. ${g.note}`, fix: 'So sánh trật tự từ của câu đúng với câu sai để thấy lỗi nằm ở đâu.' });
    }
    // Chon dang dung: bo mot tu trong cau
    if (words.length >= 3) {
      const k = Math.min(1, words.length - 1);
      const missing = words[k];
      const blanked = words.map((x, xi) => xi === k ? '_____' : x).join(' ') + '.';
      o = mkOpts(missing, distractors(enPool.concat(['is', 'are', 'the', 'to']), missing, 3, seed + 4), seed + 5);
      qs.push({ type: 'Chọn dạng đúng', skill: 'Ngữ pháp', q: `Điền từ đúng: “${blanked}”`, opts: o.opts, ans: o.ans,
        why: `Câu đầy đủ: “${ex[0]}” (${ex[1]}). ${g.note}`, fix: 'Xác định cấu trúc câu trước khi chọn từ.' });
    }
    // Viet cau co huong dan
    qs.push({ type: 'Viết câu', skill: 'Viết', q: `Viết lại câu tiếng Anh nghĩa là “${ex[1]}” (dùng cấu trúc ${g.t}):`, accept: [ex[0]],
      why: `Câu mẫu: “${ex[0]}”. ${g.note}`, fix: 'Viết theo mẫu cấu trúc, thay nội dung của bạn vào.' });
  });
  // Doc hieu doan ngan tu mau cau + vi du
  const passage = P.map(p => p[0]).join(' ');
  const pq = P[0];
  const o = mkOpts(pq[1], distractors(P.map(x => x[1]), pq[1], 3, seedBase + 7), seedBase + 8);
  qs.push({ type: 'Đọc hiểu đoạn ngắn', skill: 'Đọc', passage, q: `Trong đoạn trên, câu đầu tiên nghĩa là gì?`, opts: o.opts, ans: o.ans,
    why: `Câu đầu: “${pq[0]}” = “${pq[1]}”.`, fix: 'Đọc lướt cả đoạn lấy ý chính, rồi quay lại câu được hỏi.' });
  // Dang bo sung: paraphrase / dien tu doan van / nghe chep doan dai (xoay vong theo bai)
  const rot = Math.abs(seedBase) % PARAPHRASE_BANK.length;
  for (let k = 0; k < 2; k++) {
    const pr = PARAPHRASE_BANK[(rot + k * 7) % PARAPHRASE_BANK.length];
    const o = mkOpts(pr[1], pr[2], seedBase + 1300 + k);
    qs.push({ type: 'Viết lại câu (paraphrase)', skill: 'Ngữ pháp', q: `Câu nào diễn đạt lại đúng nghĩa câu: “${pr[0]}”`, opts: o.opts, ans: o.ans,
      why: `“${pr[0]}” = “${pr[1]}” — cùng nghĩa, khác cấu trúc.`, fix: 'Tìm từ khóa nghĩa chính, loại câu đổi nghĩa hoặc đổi thì.' });
  }
  const cz = CLOZE_BANK[rot % CLOZE_BANK.length];
  const czBlank = cz[0].replace(new RegExp('\\b' + cz[1] + '\\b', 'i'), '_____');
  if (czBlank !== cz[0]) {
    const o = mkOpts(cz[1], cz[2], seedBase + 1400);
    qs.push({ type: 'Điền từ đoạn văn', skill: 'Đọc', passage: czBlank, q: 'Điền từ thích hợp vào chỗ trống trong đoạn văn:', opts: o.opts, ans: o.ans,
      why: `Đoạn đầy đủ: “${cz[0]}”`, fix: 'Đọc câu trước và sau chỗ trống để đoán loại từ và nghĩa cần điền.' });
  }
  const dict = DICTATION_BANK[rot % DICTATION_BANK.length];
  qs.push({ type: 'Nghe chép đoạn dài', skill: 'Nghe', audio: dict, q: 'Nghe và gõ lại cả đoạn tiếng Anh (2 câu):', accept: [dict],
    why: `Đoạn đúng: “${dict}”`, fix: 'Nghe từng câu, ghi từ khóa trước rồi ghép lại; chú ý âm cuối và mạo từ.' });
  const mixed = shuffle(qs, seedBase + 99);
  // Dam bao du dang: lay vong tron theo type truoc
  const byType = {}; mixed.forEach(q => { (byType[q.type] = byType[q.type] || []).push(q); });
  const types = Object.keys(byType); const picked = [];
  let round = 0;
  while (picked.length < Math.min(count, mixed.length)) {
    let added = false;
    for (const t of types) {
      if (byType[t][round] && picked.length < count) { picked.push(byType[t][round]); added = true; }
    }
    if (!added) break;
    round++;
  }
  return shuffle(picked, seedBase + 123);
}

/* ---------- Engine lam bai: cham ngay + giai thich + sua loi ---------- */
let quiz = null;
let quizTimer = null;
function fmtClock(sec) { sec = Math.max(0, Math.ceil(sec)); return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); }
function stopQuizTimer() { if (quizTimer) { clearInterval(quizTimer); quizTimer = null; } }
function quizLeft() { return quiz && quiz.deadline ? Math.max(0, (quiz.deadline - Date.now()) / 1000) : null; }
function paintCountdown() {
  const el = document.getElementById('quizCountdown');
  if (!el || !quiz || !quiz.deadline) return;
  const left = quizLeft();
  el.querySelector('.cd-time').textContent = fmtClock(left);
  el.classList.toggle('warn', left <= 60 && left > 10);
  el.classList.toggle('danger', left <= 10);
}
function startQuiz(cfg) {
  lastQuizCfg = cfg;
  navPush('quiz');
  stopQuizTimer();
  quiz = Object.assign({ idx: 0, correct: 0, answers: [], picks: {}, startedAt: Date.now(), answered: false, arrangeSel: [], timedOut: false }, cfg);
  if (quiz.timeLimit) {
    quiz.deadline = Date.now() + quiz.timeLimit * 1000;
    quizTimer = setInterval(() => {
      if (!quiz) { stopQuizTimer(); return; }
      paintCountdown();
      if (quizLeft() <= 0) {
        stopQuizTimer();
        quiz.timedOut = true;
        try { speechSynthesis.cancel(); } catch (e) {}
        toast('⏰ Hết giờ — bài đã được tự động nộp.');
        finishQuiz();
      }
    }, 250);
  }
  renderQuiz();
}
window.submitQuiz = function () {
  if (!quiz) return;
  const left = quiz.questions.length - (quiz.deferGrade ? Object.keys(quiz.picks).length : quiz.answers.length);
  if (left > 0 && !confirm('Còn ' + left + ' câu chưa làm. Nộp bài ngay?')) return;
  finishQuiz();
};
const ICON_SPEAKER = '<svg class="ic3d" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="spkG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#ff8a00"/></linearGradient></defs><path d="M4 9v6h4l6 5V4L8 9H4z" fill="url(#spkG)"/><path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#ffd166" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_TURTLE = '<svg class="ic3d" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="turG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7f3c9"/><stop offset="1" stop-color="#0e9f6e"/></linearGradient></defs><ellipse cx="11" cy="14" rx="7" ry="5" fill="url(#turG)"/><path d="M6 14a5 4 0 0 1 10 0z" fill="#067a54" opacity=".55"/><circle cx="19" cy="12" r="2.4" fill="url(#turG)"/><circle cx="19.7" cy="11.4" r=".55" fill="#06351f"/></svg>';
function quizDoneCount() { return quiz.deferGrade ? Object.keys(quiz.picks).length : quiz.answers.length; }
function paintQuizMeta() {
  const done = quizDoneCount();
  const qc = document.getElementById('quizCorrect');
  if (qc && quiz.deferGrade) qc.textContent = 'Đã làm ' + done + '/' + quiz.questions.length + ' câu';
  const bar = document.querySelector('.quiz-progress i');
  if (bar && quiz.deferGrade) bar.style.width = Math.round(done / quiz.questions.length * 100) + '%';
  document.querySelectorAll('.qnav-btn').forEach((b, i) => {
    b.classList.toggle('done', !!quiz.picks[i]);
    b.classList.toggle('cur', i === quiz.idx);
  });
}
function quizHeader() {
  const pct = Math.round((quiz.deferGrade ? quizDoneCount() : quiz.idx) / quiz.questions.length * 100);
  const left = quizLeft();
  return `<div class="card quiz-head">
    <div class="quiz-head-top"><div class="quiz-title-wrap"><h2>${esc(quiz.title)}</h2>
    <div class="mut">${esc(quiz.subtitle || '')}</div></div>
    <div class="quiz-head-side">
      ${left != null ? `<div class="countdown" id="quizCountdown" role="timer" aria-label="Thời gian còn lại"><span class="cd-label">⏱ Còn lại</span><span class="cd-time">${fmtClock(left)}</span></div>` : ''}
      <span class="pill blue quiz-count">Câu ${Math.min(quiz.idx + 1, quiz.questions.length)}/${quiz.questions.length}</span>
      <span class="pill gold quiz-count" id="quizCorrect">${quiz.deferGrade ? 'Đã làm ' + quizDoneCount() + '/' + quiz.questions.length + ' câu' : 'Đúng ' + quiz.correct + ' câu'}</span>
    </div></div>
    <div class="progress quiz-progress"><i style="width:${pct}%"></i></div></div>`;
}
function renderQuiz() {
  renderNav();
  const m = $('#main');
  if (quiz.idx >= quiz.questions.length) return finishQuiz();
  const q = quiz.questions[quiz.idx];
  quiz.answered = false;
  const pick = quiz.deferGrade ? quiz.picks[quiz.idx] : null;
  quiz.arrangeSel = pick && pick.arrangeSel ? pick.arrangeSel.slice() : [];
  let body = '';
  if (q.kind) body += `<div style="margin-bottom:8px"><span class="pill blue">${esc(q.kind)}</span></div>`;
  if (q.visual) body += q.visual;
  if (q.passage) body += `<div class="passage">${esc(q.passage)}</div>`;
  if (q.audio) body += `<div class="audio-row">
    <button class="btn blue small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio)">${ICON_SPEAKER} Nghe</button>
    <button class="btn ghost small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio,true)">${ICON_TURTLE} Nghe chậm</button>
    ${/\b(Woman|Man|W|M)\s*:/.test(q.audio) ? '<span class="pill gold">🎭 Hội thoại: giọng nữ / giọng nam theo vai</span>' : ''}</div>`;
  body += `<div class="quiz-q">${esc(q.q)}</div>`;
  if (q.opts) {
    body += `<div class="opts">${q.opts.map((o, i) => `<button class="opt${pick && pick.opt === i ? ' selected' : ''}" id="opt${i}" onclick="answerOpt(${i})" aria-pressed="${pick && pick.opt === i ? 'true' : 'false'}"><span class="opt-letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`).join('')}</div>`;
  } else if (q.arrange) {
    const usedChips = new Set();
    if (pick && pick.arrangeSel) pick.arrangeSel.forEach(w => { const ci = q.arrange.findIndex((x, xi) => x === w && !usedChips.has(xi)); if (ci >= 0) usedChips.add(ci); });
    body += `<div class="answer-line" id="arrLine">${quiz.arrangeSel.length ? quiz.arrangeSel.map(w => `<span class="wchip">${esc(w)}</span>`).join('') : '<span class="mut">Bấm các từ bên dưới theo thứ tự đúng…</span>'}</div>
      <div class="wordbank">${q.arrange.map((w, i) => `<button class="wchip${usedChips.has(i) ? ' used' : ''}" id="chip${i}" onclick="pickWord(${i})">${esc(w)}</button>`).join('')}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">${quiz.deferGrade ? '' : '<button class="btn blue small" onclick="answerArrange()">Chấm điểm</button>'}
      <button class="btn ghost small" onclick="resetArrange()">↩ Làm lại</button></div>`;
  } else {
    body += `<div class="typebox"><input id="typeAns" name="jj-answer" placeholder="Gõ câu trả lời của bạn..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" data-form-type="other" data-lpignore="true" value="${pick ? esc(pick.userText || '') : ''}"
      oninput="typePick(this.value)" onkeydown="if(event.key==='Enter')answerType()"><button class="btn blue" onclick="answerType()">${quiz.deferGrade ? 'Lưu đáp án' : 'Chấm điểm'}</button></div>
      <div class="mut">${quiz.deferGrade ? 'Đáp án được lưu tự động, đổi lại thoải mái. Nộp bài xong mới chấm.' : 'Chấm tự động theo đáp án mẫu (không phân biệt hoa/thường, dấu câu).'}</div>`;
  }
  body += `<div id="feedback"></div>`;
  const deferNav = quiz.deferGrade ? `<div class="quiz-navrow">
      <button class="btn ghost small" onclick="gotoQuestion(${quiz.idx - 1})" ${quiz.idx === 0 ? 'disabled' : ''}>← Câu trước</button>
      ${quiz.idx + 1 < quiz.questions.length ? `<button class="btn blue small" onclick="gotoQuestion(${quiz.idx + 1})">Câu tiếp theo →</button>` : '<button class="btn blue small" onclick="submitQuiz()">📨 Nộp bài</button>'}
    </div>
    <div class="qnav" aria-label="Danh sách câu hỏi">${quiz.questions.map((_, i) => `<button class="qnav-btn${quiz.picks[i] ? ' done' : ''}${i === quiz.idx ? ' cur' : ''}" onclick="gotoQuestion(${i})" aria-label="Câu ${i + 1}${quiz.picks[i] ? ' đã làm' : ''}">${i + 1}</button>`).join('')}</div>` : '';
  m.innerHTML = quizHeader() + `<div class="card quiz-card">${body}${deferNav}</div>
    <div class="quiz-actions"><button class="btn ghost small" onclick="quitQuiz()">✕ Thoát bài làm</button>
    ${quiz.timeLimit ? '<button class="btn small" onclick="submitQuiz()">📨 Nộp bài</button>' : ''}</div>`;
  paintCountdown();
  const inp = $('#typeAns'); if (inp && window.matchMedia('(pointer:fine)').matches) inp.focus();
}
window.quitQuiz = function () { stopQuizTimer(); try { speechSynthesis.cancel(); } catch (e) {} quiz = null; render(); };
function errorKind(q) {
  const map = {
    'Trắc nghiệm nghĩa': 'Nhầm nghĩa từ', 'Nghe chọn từ': 'Nghe hiểu', 'Gõ từ tiếng Anh': 'Chính tả / nhớ từ',
    'Điền chỗ trống': 'Ngữ pháp / chọn từ', 'Đọc hiểu mẫu câu': 'Đọc hiểu', 'Nghe câu chọn nghĩa': 'Nghe hiểu',
    'Nghe chép chính tả': 'Nghe hiểu / chính tả', 'Dịch Việt → Anh': 'Diễn đạt / cấu trúc câu',
    'Sắp xếp câu': 'Trật tự từ', 'Hội thoại hỏi–đáp': 'Phản xạ hội thoại', 'Ngữ pháp: hiểu câu': 'Ngữ pháp',
    'Sửa lỗi sai': 'Ngữ pháp', 'Chọn dạng đúng': 'Dạng từ / ngữ pháp', 'Viết câu': 'Viết / cấu trúc câu',
    'Đọc hiểu đoạn ngắn': 'Đọc hiểu'
  };
  return map[q.type] || q.skill;
}
function showFeedback(correct, userText) {
  const q = quiz.questions[quiz.idx];
  const correctText = q.opts ? q.opts[q.ans] : q.accept[0];
  $('#feedback').innerHTML = `<div class="feedback ${correct ? 'ok' : 'bad'}">
    <b class="t">${correct ? '✅ Đúng rồi! +1 điểm' : '❌ Chưa đúng · Loại lỗi: ' + esc(errorKind(q))}</b>
    ${correct ? '' : `<div style="margin-top:6px">Bạn trả lời: <b>${esc(userText || '(bỏ trống)')}</b><br>Đáp án đúng: <b>${esc(correctText)}</b></div>`}
    <div class="why"><b>Giải thích:</b> ${esc(q.why)}</div>
    ${correct ? '' : `<div class="fix">🛠 <b>Cách sửa lỗi:</b> ${esc(q.fix || 'Xem lại phần giảng rồi làm lại dạng này.')}</div>`}
    <button class="btn ${correct ? 'blue' : ''} small" style="margin-top:14px" onclick="nextQuestion()">${quiz.idx + 1 >= quiz.questions.length ? 'Xem kết quả →' : 'Câu tiếp theo →'}</button>
  </div>`;
  const qc = $('#quizCorrect'); if (qc) qc.textContent = 'Đúng ' + quiz.correct + ' câu';
  $('#feedback').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function grade(correct, userText) {
  if (quiz.answered) return;
  quiz.answered = true;
  const q = quiz.questions[quiz.idx];
  if (correct) quiz.correct++;
  recordSkill(q.skill, correct); touch();
  quiz.answers.push({ q, correct, userText });
  save();
  showFeedback(correct, userText);
}
window.answerOpt = function (i) {
  const q = quiz.questions[quiz.idx];
  if (quiz.deferGrade) {
    quiz.picks[quiz.idx] = { q, correct: i === q.ans, userText: q.opts[i], opt: i };
    q.opts.forEach((_, j) => { const el = $('#opt' + j); el.classList.toggle('selected', j === i); el.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
    paintQuizMeta();
    return;
  }
  if (quiz.answered) return;
  q.opts.forEach((_, j) => { const el = $('#opt' + j); el.disabled = true; if (j === q.ans) el.classList.add('correct'); else if (j === i) el.classList.add('wrong'); });
  grade(i === q.ans, q.opts[i]);
};
window.gotoQuestion = function (i) {
  if (!quiz || i < 0 || i >= quiz.questions.length) return;
  quiz.idx = i; renderQuiz(); window.scrollTo(0, 0);
};
window.typePick = function (val) {
  if (!quiz || !quiz.deferGrade) return;
  const q = quiz.questions[quiz.idx];
  if (val.trim()) quiz.picks[quiz.idx] = { q, correct: q.accept.some(a => norm(a) === norm(val)), userText: val };
  else delete quiz.picks[quiz.idx];
  paintQuizMeta();
};
window.answerType = function () {
  const q = quiz.questions[quiz.idx];
  const val = $('#typeAns').value;
  if (quiz.deferGrade) {
    typePick(val);
    if (quiz.idx + 1 < quiz.questions.length) gotoQuestion(quiz.idx + 1);
    return;
  }
  if (quiz.answered) return;
  const ok = q.accept.some(a => norm(a) === norm(val));
  grade(ok, val);
};
window.pickWord = function (i) {
  if (quiz.answered) return;
  const chip = $('#chip' + i);
  if (chip.classList.contains('used')) return;
  chip.classList.add('used');
  quiz.arrangeSel.push(quiz.questions[quiz.idx].arrange[i]);
  $('#arrLine').innerHTML = quiz.arrangeSel.map(w => `<span class="wchip">${esc(w)}</span>`).join('');
  if (quiz.deferGrade) {
    const q = quiz.questions[quiz.idx]; const val = quiz.arrangeSel.join(' ');
    quiz.picks[quiz.idx] = { q, correct: norm(val) === norm(q.accept[0]), userText: val, arrangeSel: quiz.arrangeSel.slice() };
    paintQuizMeta();
  }
};
window.resetArrange = function () {
  if (quiz.answered) return;
  quiz.arrangeSel = [];
  if (quiz.deferGrade) { delete quiz.picks[quiz.idx]; paintQuizMeta(); }
  quiz.questions[quiz.idx].arrange.forEach((_, i) => $('#chip' + i).classList.remove('used'));
  $('#arrLine').innerHTML = '<span class="mut">Bấm các từ bên dưới theo thứ tự đúng…</span>';
};
window.answerArrange = function () {
  if (quiz.answered) return;
  const q = quiz.questions[quiz.idx];
  const val = quiz.arrangeSel.join(' ');
  grade(norm(val) === norm(q.accept[0]), val);
};
window.nextQuestion = function () { quiz.idx++; renderQuiz(); window.scrollTo(0, 0); };
function finishQuiz() {
  stopQuizTimer();
  if (quiz.deferGrade) {
    quiz.answers = quiz.questions.map((q, i) => quiz.picks[i]
      ? { q, correct: !!quiz.picks[i].correct, userText: quiz.picks[i].userText }
      : { q, correct: false, userText: '' });
    quiz.correct = quiz.answers.filter(a => a.correct).length;
    quiz.answers.forEach((a, i) => { if (quiz.picks[i]) recordSkill(a.q.skill, a.correct); });
    touch();
  }
  const total = quiz.questions.length;
  const pct = total ? Math.round(quiz.correct / total * 100) : 0;
  const wrongs = quiz.answers.filter(a => !a.correct);
  const weak = {};
  wrongs.forEach(a => { if (a.userText) weak[a.q.skill] = (weak[a.q.skill] || 0) + 1; });
  const weakList = Object.entries(weak).sort((a, b) => b[1] - a[1]);
  const secs = Math.round((Date.now() - quiz.startedAt) / 1000);
  const cfg = quiz; quiz = null;
  let verdict = '';
  if (cfg.onFinish) verdict = cfg.onFinish(pct) || '';
  const unanswered = cfg.deferGrade ? total - Object.keys(cfg.picks).length : total - cfg.answers.length;
  if (cfg.timedOut) verdict = '<b class="t">⏰ Hết giờ — bài đã được tự động nộp.</b>' + (unanswered > 0 ? `<div class="why">Còn ${unanswered} câu chưa làm, tính là chưa đúng.</div>` : '') + verdict;
  else if (unanswered > 0) verdict = `<div class="why">Còn ${unanswered} câu chưa làm, tính là chưa đúng.</div>` + verdict;
  save(); renderNav();
  $('#main').innerHTML = `<div class="card quiz-result" style="text-align:center">
    <div class="mut">${esc(cfg.title)}</div>
    <div class="score-big" style="margin:14px 0">${pct}%</div>
    <div>Đúng <b>${cfg.correct}/${total}</b> câu · thời gian ${Math.floor(secs / 60)} phút ${secs % 60} giây</div>
    ${verdict ? `<div class="feedback ${pct >= 80 ? 'ok' : 'bad'}" style="text-align:left">${verdict}</div>` : ''}
    ${weakList.length ? `<div style="text-align:left;margin-top:16px"><h3>📊 Phân tích phần yếu</h3>
      ${weakList.map(([sk, n]) => `<div class="skillbar" style="margin-top:8px"><span>${esc(sk)}</span><div class="progress"><i style="width:${Math.round(n / Math.max(1, wrongs.length) * 100)}%;background:linear-gradient(90deg,#ff8a00,#ffb703)"></i></div><span>${n} sai</span></div>`).join('')}
      <div class="mut" style="margin-top:8px">Ưu tiên ôn lại: <b>${esc(weakList[0][0])}</b>. Xem từng câu sai bên dưới để sửa lỗi.</div></div>` : (unanswered > 0 ? '<p style="margin-top:14px">Bạn chưa làm câu nào trong bài này.</p>' : '<p style="margin-top:14px">🎉 Không sai câu nào. Xuất sắc!</p>')}
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:20px">
      ${cfg.retry ? `<button class="btn" onclick="${cfg.retry}">↻ Làm lại</button>` : ''}
      <button class="btn blue" onclick="go('${cfg.backTo || 'home'}')">Tiếp tục học →</button>
    </div></div>
  ${cfg.deferGrade ? `<div class="card" style="margin-top:18px"><h2>📝 Bài đã sửa — xem lại toàn bộ (${total} câu)</h2>
    <div class="mut" style="margin-bottom:10px">Đúng ${cfg.correct} · Sai ${wrongs.length - unanswered > 0 ? wrongs.length - unanswered : 0} · Chưa làm ${unanswered}. Mỗi câu hiện đáp án của bạn, đáp án đúng và giải thích.</div>
    ${cfg.answers.map((a, i) => `<div class="wrong-item review-item ${a.correct ? 'review-ok' : 'review-bad'}">
      <div><span class="pill ${a.correct ? 'green' : 'red'} review-badge">${a.correct ? '✅ Đúng' : (a.userText ? '❌ Sai' : '⬜ Chưa làm')}</span> <b>Câu ${i + 1}. ${esc(a.q.q)}</b></div>
      ${a.q.visual || ''}
      ${a.q.passage ? `<div class="mut" style="margin-top:6px;white-space:pre-line">${esc(a.q.passage)}</div>` : ''}
      ${a.q.audio ? `<div class="mut">Câu nghe: “${esc(a.q.audio)}” <button class="speak-btn" onclick="speak('${esc(a.q.audio).replace(/'/g, "\\'")}')">🔊 Nghe lại</button></div>` : ''}
      <div style="margin-top:6px">Đáp án của bạn: <b>${esc(a.userText || '(chưa làm)')}</b></div>
      <div>Đáp án đúng: <b>${esc(a.q.opts ? a.q.opts[a.q.ans] : a.q.accept[0])}</b></div>
      <div class="mut" style="margin-top:6px"><b>Giải thích:</b> ${esc(a.q.why)}</div>
      ${a.correct ? '' : `<div class="mut"><b>Cách sửa:</b> ${esc(a.q.fix || '')}</div>`}</div>`).join('')}</div>`
  : wrongs.length ? `<div class="card" style="margin-top:18px"><h2>❌ Các câu sai để xem lại (${wrongs.length})</h2>
    ${wrongs.map(a => `<div class="wrong-item">
      <div><b>${esc(a.q.q)}</b></div>
      ${a.q.audio ? `<div class="mut">Câu nghe: “${esc(a.q.audio)}” <button class="speak-btn" onclick="speak('${esc(a.q.audio).replace(/'/g, "\\'")}')">🔊 Nghe lại</button></div>` : ''}
      <div>Bạn trả lời: <b>${esc(a.userText || '(bỏ trống)')}</b></div>
      <div>Đáp án đúng: <b>${esc(a.q.opts ? a.q.opts[a.q.ans] : a.q.accept[0])}</b></div>
      <div class="mut" style="margin-top:6px"><b>Giải thích:</b> ${esc(a.q.why)}</div>
      <div class="mut"><b>Cách sửa:</b> ${esc(a.q.fix || '')}</div></div>`).join('')}</div>` : ''}`;
  window.scrollTo(0, 0);
}

/* ---------- Bai hoc ---------- */
/* Trang bai hoc dang tab tung phan gon (28/12/2026) */
let lessonTab = 'overview';
let lessonGroup = 0;
let lessonKey = '';
let lessonCur = null;
const LESSON_TABS = [
  ['overview', 'Tổng quan'], ['vocab', 'Từ vựng'], ['patterns', 'Mẫu câu & Nghe'],
  ['grammar', 'Ngữ pháp'], ['practice', 'Luyện & Tổng hợp']
];
window.lessonGo = function (tab) {
  lessonTab = tab;
  if (lessonCur) openLesson(lessonCur[0], lessonCur[1], true);
};
window.lessonGroupGo = function (gi) {
  lessonGroup = gi;
  if (lessonCur) openLesson(lessonCur[0], lessonCur[1], true);
};
window.openLesson = function (lv, pos, keepPlace) {
  const s = levelState(lv);
  if (s === 'ready') return startLevelTest(D.levels[levelIndex(lv) - 1].id);
  if (s === 'locked') { toast('Cấp này đang khóa. Học xong cấp trước và đậu bài test mở khóa nhé.'); view = 'roadmap'; render(); openLevel(lv); return; }
  if (lessonState(lv, pos) === 'locked') { toast('Bài này đang khóa — đậu bài làm tổng hợp bài trước (≥80%) để mở.'); return; }
  navPush('lesson/' + encodeURIComponent(lv) + '/' + pos);
  const key = lv + '/' + pos;
  if (lessonKey !== key) { lessonKey = key; lessonTab = 'overview'; lessonGroup = 0; }
  lessonCur = [lv, pos];
  const { l, i } = lessonsOf(lv)[pos];
  const rec = S.lessons[lessonId(lv, i)] || {};
  const lessonWords = lessonWordList(lv, pos);
  const GROUP = 25;
  const groupCount = Math.max(1, Math.ceil(lessonWords.length / GROUP));
  if (lessonGroup >= groupCount) lessonGroup = 0;
  const gi = lessonGroup;
  const slice = lessonWords.slice(gi * GROUP, (gi + 1) * GROUP);
  const tabIdx = LESSON_TABS.findIndex(t => t[0] === lessonTab);
  const nextTab = LESSON_TABS[tabIdx + 1];
  const prevTab = LESSON_TABS[tabIdx - 1];
  const navBtns = `<div class="lesson-navbtns">
    ${prevTab ? `<button class="btn ghost" onclick="lessonGo('${prevTab[0]}')">← ${prevTab[1]}</button>` : '<span></span>'}
    ${nextTab ? `<button class="btn blue" onclick="lessonGo('${nextTab[0]}')">Tiếp: ${nextTab[1]} →</button>` : ''}</div>`;

  const overviewHtml = `<div class="card lesson-panel">
    <div class="lesson-tiles">
      <button class="lesson-tile" onclick="lessonGo('vocab')"><span class="lt-ic">${jjIcon('vocab', 28)}</span><b>Từ vựng</b><small>${lessonWords.length} từ · ${groupCount} nhóm</small></button>
      <button class="lesson-tile" onclick="lessonGo('patterns')"><span class="lt-ic">${jjIcon('chat', 28)}</span><b>Mẫu câu & Nghe</b><small>${l.p.length} mẫu câu hội thoại</small></button>
      <button class="lesson-tile" onclick="lessonGo('grammar')"><span class="lt-ic">${jjIcon('grammar', 28)}</span><b>Ngữ pháp</b><small>${esc(l.g.t)}</small></button>
      <button class="lesson-tile" onclick="lessonGo('practice')"><span class="lt-ic">${jjIcon('write', 28)}</span><b>Luyện & Tổng hợp</b><small>${rec.done ? 'Đã học ✓ · điểm cao nhất ' + (rec.best || 0) + '%' : 'Đậu ≥80% để mở bài sau'}</small></button>
    </div>
    <div class="lesson-flow">
      <span class="${rec.done ? 'done' : 'now'}">1 · Học từ vựng theo nhóm</span><i>→</i>
      <span>2 · Nghe mẫu câu</span><i>→</i><span>3 · Nắm ngữ pháp</span><i>→</i>
      <span class="${rec.done ? 'done' : ''}">4 · Bài tổng hợp ≥80%</span>
    </div>${navBtns}</div>`;

  const groupTabs = Array.from({ length: groupCount }, (_, g) => {
    const n = Math.min(GROUP, lessonWords.length - g * GROUP);
    return `<button class="lesson-grouptab ${g === gi ? 'on' : ''}" onclick="lessonGroupGo(${g})">Nhóm ${g + 1}<small>từ ${g * GROUP + 1}–${g * GROUP + n}</small></button>`;
  }).join('');
  const vocabHtml = `<div class="card lesson-panel">
    <div class="lesson-panel-head"><h2>${jjIcon('vocab', 26)} Từ vựng của bài (${lessonWords.length} từ)</h2>
      <button class="btn blue small" onclick="startLessonGroupQuiz('${lv}',${pos},${gi})">${jjIcon('write', 18)} Bài tập nhóm ${gi + 1}</button></div>
    <div class="lesson-grouptabs">${groupTabs}</div>
    <div class="words lesson-words">${slice.map(wordCard).join('')}</div>
    <div class="lesson-groupfoot">
      ${gi > 0 ? `<button class="btn ghost" onclick="lessonGroupGo(${gi - 1})">← Nhóm ${gi}</button>` : '<span></span>'}
      <span class="mut">Nhóm ${gi + 1}/${groupCount}</span>
      ${gi < groupCount - 1 ? `<button class="btn blue" onclick="lessonGroupGo(${gi + 1})">Nhóm ${gi + 2} →</button>` : `<button class="btn blue" onclick="lessonGo('patterns')">Tiếp: Mẫu câu & Nghe →</button>`}
    </div>${navBtns}</div>`;

  const patternsHtml = `<div class="card lesson-panel"><h2>${jjIcon('chat', 26)} Mẫu câu hội thoại</h2>
    <div class="lesson-patterns">${l.p.map(p => `<div class="lesson-pattern">
      <div class="lp-text"><b>${esc(p[0])}</b><span class="mut">${esc(p[1])}</span></div>
      <div class="lp-btns"><button class="speak-btn" onclick="speak('${esc(p[0]).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe</button>
      <button class="speak-btn" onclick="speak('${esc(p[0]).replace(/'/g, "\\'")}',true)">🐢 Chậm</button></div></div>`).join('')}</div>${navBtns}</div>`;

  const grammarHtml = `<div class="card lesson-panel"><h2>${jjIcon('grammar', 26)} Ngữ pháp: ${esc(l.g.t)}</h2><p>${esc(l.g.note)}</p>
    <div class="lesson-patterns">${l.g.ex.map(ex => `<div class="lesson-pattern">
      <div class="lp-text"><b>${esc(ex[0])}</b><span class="mut">${esc(ex[1])}</span></div>
      <div class="lp-btns"><button class="speak-btn" onclick="speak('${esc(ex[0]).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe</button></div></div>`).join('')}</div>${navBtns}</div>`;

  const practiceHtml = `<div class="lesson-practice-grid">
    <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">⚡</span><h2>Luyện tập nhanh</h2>
      <p class="mut">10 câu trộn các dạng bài của bài này, chấm ngay kèm giải thích. Không tính mở khóa.</p>
      <button class="btn blue" onclick="startLessonPractice('${lv}',${pos})">▶ Luyện nhanh (10 câu)</button>
      <div class="lesson-groupquiz">${Array.from({ length: groupCount }, (_, g) =>
        `<button class="speak-btn" onclick="startLessonGroupQuiz('${lv}',${pos},${g})">${jjIcon('write', 18)} Bài tập nhóm ${g + 1}</button>`).join('')}</div></div>
    <div class="card lesson-panel lesson-practice-card final"><span class="lt-ic big">${jjIcon('write', 36)}</span><h2>Bài làm tổng hợp cuối bài</h2>
      <p class="mut">Trộn đủ dạng bài tập: trắc nghiệm, nghe, điền chỗ trống, sắp xếp câu, sửa lỗi, chép chính tả, dịch, hội thoại, đọc hiểu, viết câu… Mỗi câu chấm ngay kèm giải thích và cách sửa lỗi.</p>
      <p><b>Đạt ≥80%</b> mới đánh dấu ĐÃ HỌC và mở bài tiếp theo.${rec.best != null ? `<br><span class="mut">Điểm cao nhất: <b>${rec.best}%</b> · ${rec.attempts || 0} lần làm</span>` : ''}</p>
      <button class="btn" onclick="startLessonQuiz('${lv}',${pos})">▶ Làm bài tổng hợp</button></div>
  </div><div class="card lesson-panel" style="margin-top:14px">${navBtns}</div>`;

  const panels = { overview: overviewHtml, vocab: vocabHtml, patterns: patternsHtml, grammar: grammarHtml, practice: practiceHtml };
  $('#main').innerHTML = `
  <div class="hero lesson-hero"><h2 style="margin:0">${esc(l.t)}</h2></div>
  <div class="lesson-tabs" id="lessonTabs" role="tablist">${LESSON_TABS.map(([id, name]) =>
    `<button role="tab" aria-selected="${lessonTab === id}" class="${lessonTab === id ? 'on' : ''}" onclick="lessonGo('${id}')">${name}</button>`).join('')}</div>
  ${panels[lessonTab] || overviewHtml}`;
  if (keepPlace) {
    const t = document.getElementById('lessonTabs');
    if (t) window.scrollTo(0, Math.max(0, t.getBoundingClientRect().top + window.scrollY - 76));
  } else window.scrollTo(0, 0);
};
function lessonWordObjs(lv, pos) { return lessonWordList(lv, pos); }
window.startLessonQuiz = function (lv, pos) {
  const { l, i } = lessonsOf(lv)[pos];
  const count = { 15: 12, 25: 16, 40: 20, 60: 24 }[S.settings.minutes] || 16;
  startQuiz({
    title: `Bài tổng hợp: ${l.t}`, subtitle: `${lv} · đậu ≥80% để mở bài tiếp theo`,
    questions: lessonQuestions(effectiveLesson(lv, pos, 40, Date.now() % 100000), count, Date.now() % 100000),
    backTo: 'roadmap', retry: `startLessonQuiz('${lv}',${pos})`,
    onFinish: pct => {
      const id = lessonId(lv, i); const rec = S.lessons[id] || { attempts: 0 };
      rec.attempts = (rec.attempts || 0) + 1;
      rec.best = Math.max(rec.best || 0, pct);
      if (pct >= 80) { rec.done = true; addToSrs(lessonWordObjs(lv, pos)); }
      S.lessons[id] = rec;
      return pct >= 80
        ? `<b class="t">🎉 Đậu rồi! Bài đã được đánh dấu ĐÃ HỌC.</b><div class="why">Bài tiếp theo đã mở khóa. Từ vựng của bài đã đưa vào lịch ôn SRS.</div>`
        : `<b class="t">Chưa đạt 80% — bài tiếp theo vẫn khóa.</b><div class="why">Xem các câu sai bên dưới, ôn lại từ vựng/mẫu câu/ngữ pháp của bài rồi làm lại. Bạn làm được!</div>`;
    }
  });
};
window.startLessonPractice = function (lv, pos) {
  const { l } = lessonsOf(lv)[pos];
  startQuiz({
    title: `Luyện tập: ${l.t}`, subtitle: 'Luyện nhanh, không tính mở khóa',
    questions: lessonQuestions(effectiveLesson(lv, pos, 30, Date.now() % 100000), 10, Date.now() % 100000), backTo: 'roadmap',
    retry: `startLessonPractice('${lv}',${pos})`
  });
};
window.startLessonGroupQuiz = function (lv, pos, gi) {
  const { l } = lessonsOf(lv)[pos];
  const GROUP = 25;
  const slice = lessonWordList(lv, pos).slice(gi * GROUP, (gi + 1) * GROUP);
  startQuiz({
    title: `Bài tập nhóm ${gi + 1}: ${l.t}`,
    subtitle: `${lv} · Bài ${pos + 1} · ${slice.length} từ của nhóm ${gi + 1} · chấm ngay + giải thích`,
    questions: wordsToQuestions(slice, 'Nhóm ' + (gi + 1) + ' · ' + l.t, 14),
    backTo: 'roadmap', retry: `startLessonGroupQuiz('${lv}',${pos},${gi})`
  });
};

/* ---------- Bai test mo khoa cap do ---------- */
window.startLevelTest = function (lv) {
  const items = lessonsOf(lv);
  if (!levelAllDone(lv)) { toast('Hãy học hết các bài của cấp ' + lv + ' trước khi làm bài test mở khóa.'); return; }
  let qs = [];
  const per = Math.max(4, Math.ceil(40 / items.length));
  const seedBase = Date.now() % 100000;
  items.forEach(({ l }, k) => { qs = qs.concat(lessonQuestions(effectiveLesson(lv, k, 30, seedBase + k * 31), per, seedBase + k * 31)); });
  qs = shuffle(qs, Date.now() % 100000).slice(0, 30);
  const next = D.levels[levelIndex(lv) + 1];
  startQuiz({
    title: `Bài test tổng hợp cấp ${lv}`, subtitle: `30 câu kiểm tra toàn bộ kiến thức ${lv} · đạt ≥80% để mở khóa ${next ? next.id : 'cấp tiếp theo'}`,
    questions: qs, timeLimit: 30 * 60, deferGrade: true, backTo: 'roadmap', retry: `startLevelTest('${lv}')`,
    onFinish: pct => {
      const rec = S.levelTests[lv] || { attempts: 0 };
      rec.attempts = (rec.attempts || 0) + 1;
      rec.best = Math.max(rec.best || 0, pct);
      if (pct >= 80) rec.passed = true;
      S.levelTests[lv] = rec;
      return pct >= 80
        ? `<b class="t">🔓 Đậu bài test cấp ${lv}! ${next ? 'Cấp ' + next.id + ' đã mở khóa.' : ''}</b><div class="why">Bạn đã sẵn sàng học tiếp. Chúc mừng!</div>`
        : `<b class="t">Chưa đạt 80% — cấp tiếp theo vẫn chưa mở.</b><div class="why">Phân tích phần yếu và các câu sai ở dưới cho biết cần ôn lại phần nào. Ôn xong làm lại bài test nhé.</div>`;
    }
  });
};


/* ---------- Kho tu vung theo cap + chu de ---------- */
const BANK_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];
function levelWords(lv) { return allWords().filter(w => w.lv === lv); }
function topicWords(t) {
  const base = t.words.map(w => ({ key: 'T:' + t.id + ':' + w[0].toLowerCase(), word: w[0], ipa: w[1], pos: w[2], vi: w[3], ex: w[4], lv: w[5], topic: t.id, src: 'Chủ đề ' + t.name }));
  const extra = allWords().filter(w => w.topic === t.id && w.key.startsWith('W:'));
  const seenW = new Set(base.map(w => w.word.toLowerCase()));
  return base.concat(extra.filter(w => !seenW.has(w.word.toLowerCase())));
}
function wordStatus(w) {
  const r = S.srs[w.key];
  if (S.topicKnown[w.key] || (r && r.step >= 4)) return 'mastered';
  if (!r) return 'new';
  return r.due <= Date.now() ? 'review' : 'learning';
}
let bankFilter = { q: '', topic: 'ALL', status: 'ALL', page: 1 };
window.openLevelWords = function (lv) {
  navPush('bank/' + encodeURIComponent(lv));
  const all = levelWords(lv);
  const topicsIn = [...new Set(all.map(w => w.topic).filter(Boolean))];
  const renderList = () => {
    const pool = all.filter(w =>
      (bankFilter.topic === 'ALL' || w.topic === bankFilter.topic) &&
      (bankFilter.status === 'ALL' || wordStatus(w) === bankFilter.status));
    const words = bankFilter.q.trim()
      ? rankSearch(pool, bankFilter.q, wordSearchIndex, w => String(w.vi || '').length)
      : pool;
    const pg = pageSlice(words, bankFilter.page);
    bankFilter.page = pg.page;
    $('#bankWords').innerHTML = pg.shown.length ? `<div class="words">${pg.shown.map(wordCard).join('')}</div>` : '<div class="mut">Không có từ nào khớp bộ lọc.</div>';
    $('#bankCount').textContent = words.length
      ? `Trang ${pg.page}/${pg.pages} · từ ${pg.start + 1}–${pg.start + pg.shown.length} trong ${words.length.toLocaleString('vi')} từ khớp lọc (kho ${lv}: ${all.length.toLocaleString('vi')} từ)`
      : `Kho ${lv}: ${all.length.toLocaleString('vi')} từ`;
    $('#bankPager').innerHTML = pagerHtml(words.length, pg.page, 'bankGoPage');
  };
  $('#main').innerHTML = `
  <div class="hero"><h2>${icon('vocab', 30)} Kho từ ${lv}</h2><p>${all.length.toLocaleString('vi')} từ thật cấp ${lv} · học tự do, thẻ lật, bài tập có chấm điểm và giải thích</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;position:relative;z-index:1">
      <button class="btn" onclick="startBankFlash('${lv}')">Thẻ lật học từ</button>
      <button class="btn blue" onclick="startBankQuiz('${lv}')">Bài tập kho từ ${lv}</button>
    </div></div>
  <div class="card" id="bankCard" style="margin-top:18px">
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="search" style="flex:1;min-width:200px"><span>${jjIcon('search', 20)}</span><input id="bankSearch" name="jj-bank-search" placeholder="Tìm từ trong kho ${lv}..." value="${esc(bankFilter.q)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" data-form-type="other"></div>
      <select id="bankTopic" class="selbox"><option value="ALL">Mọi chủ đề</option>${topicsIn.map(id => { const t = D.topics.find(x => x.id === id); return `<option value="${id}" ${bankFilter.topic === id ? 'selected' : ''}>${t ? esc(t.name) : id}</option>`; }).join('')}</select>
      <select id="bankStatus" class="selbox">${[['ALL','Mọi trạng thái'],['new','Mới'],['learning','Đang học'],['review','Cần ôn'],['mastered','Đã thuộc']].map(([v, n]) => `<option value="${v}" ${bankFilter.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </div>
    <div class="mut" id="bankCount" style="margin:12px 0"></div>
    <div id="bankWords"></div>
    <div id="bankPager"></div>
  </div>`;
  window.bankGoPage = p => { bankFilter.page = p; renderList(); scrollToGridTop($('#bankCard')); };
  renderList();
  $('#bankSearch').addEventListener('input', debounce(e => { bankFilter.q = e.target.value; bankFilter.page = 1; renderList(); }, 130));
  $('#bankTopic').addEventListener('change', e => { bankFilter.topic = e.target.value; bankFilter.page = 1; renderList(); });
  $('#bankStatus').addEventListener('change', e => { bankFilter.status = e.target.value; bankFilter.page = 1; renderList(); });
  window.scrollTo(0, 0);
};
function wordsToQuestions(words, title, count) {
  const pool = shuffle(words, Date.now() % 100000).slice(0, 60);
  const fakeLesson = {
    w: pool.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]),
    p: pool.slice(0, 4).map(w => [w.ex, 'Câu ví dụ với từ “' + w.word + '” (' + w.vi + ')']),
    g: { t: title, note: 'Chú ý loại từ và cách dùng trong câu ví dụ.', ex: pool.slice(0, 3).map(w => [w.ex, 'Ví dụ: ' + w.word + ' = ' + w.vi]) }
  };
  return lessonQuestions(fakeLesson, count, Date.now() % 100000);
}
window.startBankQuiz = function (lv) {
  startQuiz({ title: `Bài tập kho từ ${lv}`, subtitle: 'Chấm ngay từng câu, có giải thích và sửa lỗi',
    questions: wordsToQuestions(levelWords(lv), 'Kho từ ' + lv, 14), backTo: 'vocab', retry: `startBankQuiz('${lv}')` });
};
window.startBankFlash = function (lv) {
  flash = { words: shuffle(levelWords(lv), Date.now() % 100000).slice(0, 40), idx: 0, title: 'Thẻ lật kho từ ' + lv, back: () => openLevelWords(lv) };
  navPush('flash');
  renderFlash();
};

/* ---------- Tu vung theo chu de ---------- */
let topicFilter = { q: '', lv: 'ALL' };
/* ---------- Bang dong tu bat quy tac ---------- */
const IRREGULAR_VERBS = [
  ['abide', 'abode/abided', 'abode/abided', 'tuân theo, chịu đựng'],
  ['alight', 'alighted/alit', 'alighted/alit', 'xuống xe, đậu xuống', 1],
  ['arise', 'arose', 'arisen', 'phát sinh, nảy sinh'],
  ['awake', 'awoke', 'awoken', 'thức dậy, đánh thức'],
  ['babysit', 'babysat', 'babysat', 'trông trẻ', 1],
  ['backslide', 'backslid', 'backslid/backslidden', 'thoái lui, sa sút', 1],
  ['be', 'was/were', 'been', 'là, ở, thì'],
  ['bear', 'bore', 'borne', 'chịu đựng, mang, sinh'],
  ['beat', 'beat', 'beaten', 'đánh, đập, thắng'],
  ['become', 'became', 'become', 'trở thành'],
  ['befall', 'befell', 'befallen', 'xảy đến, giáng xuống', 1],
  ['beget', 'begot', 'begotten', 'sinh ra, gây ra'],
  ['begin', 'began', 'begun', 'bắt đầu'],
  ['behold', 'beheld', 'beheld', 'ngắm nhìn'],
  ['bend', 'bent', 'bent', 'uốn cong, cúi'],
  ['bereave', 'bereft/bereaved', 'bereft/bereaved', 'tước đoạt, làm mất người thân', 1],
  ['beseech', 'besought/beseeched', 'besought/beseeched', 'khẩn cầu, van xin', 1],
  ['beset', 'beset', 'beset', 'vây hãm, đeo bám'],
  ['bet', 'bet', 'bet', 'cá cược'],
  ['bid', 'bid', 'bid', 'trả giá, đấu thầu'],
  ['bind', 'bound', 'bound', 'buộc, ràng buộc'],
  ['bite', 'bit', 'bitten', 'cắn'],
  ['bleed', 'bled', 'bled', 'chảy máu'],
  ['bless', 'blessed/blest', 'blessed/blest', 'ban phước, chúc phúc', 1],
  ['blow', 'blew', 'blown', 'thổi'],
  ['break', 'broke', 'broken', 'làm vỡ, phá vỡ'],
  ['breed', 'bred', 'bred', 'nuôi, chăn nuôi, sinh sản'],
  ['bring', 'brought', 'brought', 'mang đến'],
  ['broadcast', 'broadcast', 'broadcast', 'phát sóng'],
  ['browbeat', 'browbeat', 'browbeaten', 'nạt nộ, dọa nạt', 1],
  ['build', 'built', 'built', 'xây dựng'],
  ['burn', 'burnt/burned', 'burnt/burned', 'đốt cháy, cháy'],
  ['burst', 'burst', 'burst', 'nổ, vỡ tung'],
  ['bust', 'bust/busted', 'bust/busted', 'vỡ, phá, bắt giữ', 1],
  ['buy', 'bought', 'bought', 'mua'],
  ['cast', 'cast', 'cast', 'ném, đúc, phân vai'],
  ['catch', 'caught', 'caught', 'bắt, chụp lấy'],
  ['chide', 'chid/chided', 'chidden/chided', 'quở trách, mắng', 1],
  ['choose', 'chose', 'chosen', 'chọn, lựa chọn'],
  ['cleave', 'clove/cleft', 'cloven/cleft', 'chẻ ra, bám chặt', 1],
  ['cling', 'clung', 'clung', 'bám chặt'],
  ['clothe', 'clothed/clad', 'clothed/clad', 'mặc quần áo cho', 1],
  ['come', 'came', 'come', 'đến, tới'],
  ['cost', 'cost', 'cost', 'tốn kém, có giá'],
  ['creep', 'crept', 'crept', 'bò, lén đi'],
  ['crossbreed', 'crossbred', 'crossbred', 'lai tạo giống', 1],
  ['cut', 'cut', 'cut', 'cắt'],
  ['daydream', 'daydreamed/daydreamt', 'daydreamed/daydreamt', 'mơ mộng ban ngày', 1],
  ['deal', 'dealt', 'dealt', 'xử lý, giao dịch'],
  ['dig', 'dug', 'dug', 'đào'],
  ['disprove', 'disproved', 'disproven/disproved', 'bác bỏ, chứng minh sai', 1],
  ['dive', 'dove/dived', 'dived', 'lặn, lao xuống'],
  ['do', 'did', 'done', 'làm'],
  ['draw', 'drew', 'drawn', 'vẽ, kéo'],
  ['dream', 'dreamt/dreamed', 'dreamt/dreamed', 'mơ'],
  ['drink', 'drank', 'drunk', 'uống'],
  ['drive', 'drove', 'driven', 'lái xe, điều khiển'],
  ['dwell', 'dwelt/dwelled', 'dwelt/dwelled', 'cư trú, sống'],
  ['eat', 'ate', 'eaten', 'ăn'],
  ['fall', 'fell', 'fallen', 'ngã, rơi'],
  ['feed', 'fed', 'fed', 'cho ăn, nuôi'],
  ['feel', 'felt', 'felt', 'cảm thấy'],
  ['fight', 'fought', 'fought', 'chiến đấu, đánh nhau'],
  ['find', 'found', 'found', 'tìm thấy'],
  ['fit', 'fit', 'fit', 'vừa vặn, phù hợp'],
  ['flee', 'fled', 'fled', 'chạy trốn'],
  ['fling', 'flung', 'flung', 'ném mạnh, quăng'],
  ['fly', 'flew', 'flown', 'bay'],
  ['forbear', 'forbore', 'forborne', 'kiềm chế, nhịn, kiêng', 1],
  ['forbid', 'forbade', 'forbidden', 'cấm'],
  ['forecast', 'forecast', 'forecast', 'dự báo'],
  ['forego', 'forwent', 'forgone', 'từ bỏ, bỏ qua', 1],
  ['foresee', 'foresaw', 'foreseen', 'dự thấy trước'],
  ['foreswear', 'forswore', 'forsworn', 'thề từ bỏ, chối bỏ', 1],
  ['foretell', 'foretold', 'foretold', 'tiên đoán'],
  ['forget', 'forgot', 'forgotten', 'quên'],
  ['forgive', 'forgave', 'forgiven', 'tha thứ'],
  ['forsake', 'forsook', 'forsaken', 'từ bỏ, bỏ rơi'],
  ['freeze', 'froze', 'frozen', 'đóng băng, đông cứng'],
  ['frostbite', 'frostbit', 'frostbitten', 'tê cóng, bỏng lạnh', 1],
  ['get', 'got', 'gotten/got', 'nhận được, lấy, trở nên'],
  ['give', 'gave', 'given', 'cho, tặng'],
  ['go', 'went', 'gone', 'đi'],
  ['grind', 'ground', 'ground', 'xay, mài, nghiền'],
  ['grow', 'grew', 'grown', 'lớn lên, trồng, phát triển'],
  ['hamstring', 'hamstrung', 'hamstrung', 'cắt gân khoeo, làm tê liệt', 1],
  ['handwrite', 'handwrote', 'handwritten', 'viết tay', 1],
  ['hang', 'hung', 'hung', 'treo, mắc'],
  ['have', 'had', 'had', 'có'],
  ['hear', 'heard', 'heard', 'nghe'],
  ['heave', 'hove/heaved', 'hove/heaved', 'kéo, nâng, phập phồng', 1],
  ['hew', 'hewed', 'hewn', 'đẽo, chặt'],
  ['hide', 'hid', 'hidden', 'giấu, ẩn nấp'],
  ['hit', 'hit', 'hit', 'đánh, trúng'],
  ['hold', 'held', 'held', 'giữ, cầm, tổ chức'],
  ['hurt', 'hurt', 'hurt', 'làm đau, bị đau'],
  ['input', 'input', 'input', 'nhập dữ liệu'],
  ['interweave', 'interwove', 'interwoven', 'dệt xen, đan xen'],
  ['keep', 'kept', 'kept', 'giữ, giữ lại'],
  ['kneel', 'knelt', 'knelt', 'quỳ'],
  ['knit', 'knit', 'knit', 'đan'],
  ['know', 'knew', 'known', 'biết'],
  ['lay', 'laid', 'laid', 'đặt, để, đẻ trứng'],
  ['lead', 'led', 'led', 'dẫn dắt, lãnh đạo'],
  ['lean', 'leant/leaned', 'leant/leaned', 'dựa, nghiêng'],
  ['leap', 'leapt/leaped', 'leapt/leaped', 'nhảy, vọt'],
  ['learn', 'learnt/learned', 'learnt/learned', 'học'],
  ['leave', 'left', 'left', 'rời đi, để lại'],
  ['lend', 'lent', 'lent', 'cho mượn'],
  ['let', 'let', 'let', 'để, cho phép'],
  ['lie', 'lay', 'lain', 'nằm'],
  ['light', 'lit', 'lit', 'thắp sáng, đốt'],
  ['lose', 'lost', 'lost', 'mất, thua'],
  ['make', 'made', 'made', 'làm, tạo ra'],
  ['mean', 'meant', 'meant', 'có nghĩa là, định'],
  ['meet', 'met', 'met', 'gặp'],
  ['mishear', 'misheard', 'misheard', 'nghe nhầm', 1],
  ['mislay', 'mislaid', 'mislaid', 'để thất lạc', 1],
  ['mislead', 'misled', 'misled', 'đánh lừa, dẫn sai đường', 1],
  ['misread', 'misread', 'misread', 'đọc sai, hiểu sai', 1],
  ['misspell', 'misspelt/misspelled', 'misspelt/misspelled', 'viết sai chính tả', 1],
  ['mistake', 'mistook', 'mistaken', 'nhầm lẫn, lầm tưởng', 1],
  ['misunderstand', 'misunderstood', 'misunderstood', 'hiểu lầm'],
  ['mow', 'mowed', 'mown', 'cắt cỏ'],
  ['offset', 'offset', 'offset', 'bù đắp, cân bằng', 1],
  ['outbid', 'outbid', 'outbid', 'trả giá cao hơn', 1],
  ['outdo', 'outdid', 'outdone', 'vượt trội hơn'],
  ['outgrow', 'outgrew', 'outgrown', 'lớn nhanh hơn, bỏ thói quen cũ', 1],
  ['outrun', 'outran', 'outrun', 'chạy nhanh hơn, vượt qua', 1],
  ['outsell', 'outsold', 'outsold', 'bán chạy hơn', 1],
  ['outshine', 'outshone', 'outshone', 'làm lu mờ, nổi bật hơn', 1],
  ['overbid', 'overbid', 'overbid', 'trả giá quá cao', 1],
  ['overcast', 'overcast', 'overcast', 'che phủ mây, u ám', 1],
  ['overcome', 'overcame', 'overcome', 'vượt qua, khắc phục'],
  ['overdo', 'overdid', 'overdone', 'làm quá mức', 1],
  ['overdraw', 'overdrew', 'overdrawn', 'rút quá số dư', 1],
  ['overeat', 'overate', 'overeaten', 'ăn quá nhiều', 1],
  ['overgrow', 'overgrew', 'overgrown', 'mọc um tùm, lớn quá nhanh', 1],
  ['overhang', 'overhung', 'overhung', 'treo lơ lửng, nhô ra', 1],
  ['overhear', 'overheard', 'overheard', 'nghe lỏm'],
  ['overlay', 'overlaid', 'overlaid', 'phủ lên trên', 1],
  ['overpay', 'overpaid', 'overpaid', 'trả quá nhiều tiền', 1],
  ['override', 'overrode', 'overridden', 'ghi đè, bác bỏ, lấn át', 1],
  ['overrun', 'overran', 'overrun', 'tràn ngập, vượt quá giới hạn', 1],
  ['oversee', 'oversaw', 'overseen', 'giám sát, trông coi', 1],
  ['oversell', 'oversold', 'oversold', 'bán quá số lượng', 1],
  ['overshoot', 'overshot', 'overshot', 'bắn vượt đích, vượt quá', 1],
  ['oversleep', 'overslept', 'overslept', 'ngủ quên', 1],
  ['overtake', 'overtook', 'overtaken', 'vượt qua, bắt kịp'],
  ['overthrow', 'overthrew', 'overthrown', 'lật đổ', 1],
  ['overwrite', 'overwrote', 'overwritten', 'ghi đè', 1],
  ['partake', 'partook', 'partaken', 'tham dự, cùng chia'],
  ['pay', 'paid', 'paid', 'trả tiền, thanh toán'],
  ['plead', 'pled/pleaded', 'pled/pleaded', 'biện hộ, khẩn cầu', 1],
  ['prepay', 'prepaid', 'prepaid', 'trả trước', 1],
  ['prove', 'proved', 'proven/proved', 'chứng minh'],
  ['put', 'put', 'put', 'đặt, để'],
  ['quit', 'quit', 'quit', 'bỏ, thôi, từ bỏ'],
  ['read', 'read', 'read', 'đọc'],
  ['rebuild', 'rebuilt', 'rebuilt', 'xây lại'],
  ['redo', 'redid', 'redone', 'làm lại'],
  ['redraw', 'redrew', 'redrawn', 'vẽ lại', 1],
  ['relearn', 'relearnt/relearned', 'relearnt/relearned', 'học lại', 1],
  ['remake', 'remade', 'remade', 'làm lại, tái bản'],
  ['rend', 'rent', 'rent', 'xé toạc'],
  ['repay', 'repaid', 'repaid', 'trả lại, đền đáp', 1],
  ['reread', 'reread', 'reread', 'đọc lại', 1],
  ['rerun', 'reran', 'rerun', 'chạy lại, phát lại', 1],
  ['resell', 'resold', 'resold', 'bán lại', 1],
  ['resend', 'resent', 'resent', 'gửi lại', 1],
  ['reset', 'reset', 'reset', 'đặt lại, khởi động lại', 1],
  ['reshoot', 'reshot', 'reshot', 'quay lại, chụp lại', 1],
  ['retake', 'retook', 'retaken', 'thi lại, lấy lại', 1],
  ['retell', 'retold', 'retold', 'kể lại', 1],
  ['rethink', 'rethought', 'rethought', 'suy nghĩ lại', 1],
  ['rewrite', 'rewrote', 'rewritten', 'viết lại'],
  ['rid', 'rid', 'rid', 'loại bỏ, tống khứ'],
  ['ride', 'rode', 'ridden', 'cưỡi, đi xe đạp/ngựa'],
  ['ring', 'rang', 'rung', 'reo, rung chuông, gọi điện'],
  ['rise', 'rose', 'risen', 'mọc, tăng, đứng dậy'],
  ['run', 'ran', 'run', 'chạy, vận hành'],
  ['saw', 'sawed', 'sawn', 'cưa'],
  ['say', 'said', 'said', 'nói'],
  ['see', 'saw', 'seen', 'thấy, nhìn thấy'],
  ['seek', 'sought', 'sought', 'tìm kiếm'],
  ['sell', 'sold', 'sold', 'bán'],
  ['send', 'sent', 'sent', 'gửi'],
  ['set', 'set', 'set', 'đặt, thiết lập'],
  ['sew', 'sewed', 'sewn', 'may vá'],
  ['shake', 'shook', 'shaken', 'lắc, rung, bắt tay'],
  ['shave', 'shaved', 'shaven/shaved', 'cạo râu, bào', 1],
  ['shear', 'sheared', 'shorn', 'xén, cắt lông'],
  ['shed', 'shed', 'shed', 'rụng, lột, làm đổ'],
  ['shine', 'shone', 'shone', 'chiếu sáng, tỏa sáng'],
  ['shoe', 'shod', 'shod', 'đóng móng ngựa'],
  ['shoot', 'shot', 'shot', 'bắn'],
  ['show', 'showed', 'shown', 'cho thấy, trình bày'],
  ['shrink', 'shrank', 'shrunk', 'co lại, thu nhỏ'],
  ['shut', 'shut', 'shut', 'đóng, khép'],
  ['sing', 'sang', 'sung', 'hát'],
  ['sink', 'sank', 'sunk', 'chìm, đắm'],
  ['sit', 'sat', 'sat', 'ngồi'],
  ['slay', 'slew', 'slain', 'giết'],
  ['sleep', 'slept', 'slept', 'ngủ'],
  ['slide', 'slid', 'slid', 'trượt'],
  ['sling', 'slung', 'slung', 'ném, treo, đeo'],
  ['slink', 'slunk', 'slunk', 'lén đi, chuồn'],
  ['slit', 'slit', 'slit', 'rạch, cắt dọc'],
  ['smell', 'smelt/smelled', 'smelt/smelled', 'ngửi, có mùi'],
  ['smite', 'smote', 'smitten', 'đánh mạnh'],
  ['sneak', 'snuck/sneaked', 'snuck/sneaked', 'lén lút'],
  ['sow', 'sowed', 'sown', 'gieo hạt'],
  ['speak', 'spoke', 'spoken', 'nói'],
  ['speed', 'sped', 'sped', 'tăng tốc, chạy nhanh'],
  ['spell', 'spelt/spelled', 'spelt/spelled', 'đánh vần'],
  ['spend', 'spent', 'spent', 'tiêu, dành thời gian'],
  ['spill', 'spilt/spilled', 'spilt/spilled', 'làm đổ, tràn'],
  ['spin', 'spun', 'spun', 'quay, xe sợi'],
  ['spit', 'spat', 'spat', 'nhổ'],
  ['split', 'split', 'split', 'tách, chia'],
  ['spoil', 'spoilt/spoiled', 'spoilt/spoiled', 'làm hỏng, nuông chiều'],
  ['spread', 'spread', 'spread', 'lan truyền, trải ra'],
  ['spring', 'sprang', 'sprung', 'nhảy vọt, nảy sinh'],
  ['stand', 'stood', 'stood', 'đứng'],
  ['steal', 'stole', 'stolen', 'ăn cắp'],
  ['stick', 'stuck', 'stuck', 'dính, cắm, mắc kẹt'],
  ['sting', 'stung', 'stung', 'chích, đốt'],
  ['stink', 'stank', 'stunk', 'bốc mùi hôi'],
  ['strew', 'strewed', 'strewn', 'rải rác, rắc'],
  ['stride', 'strode', 'stridden', 'sải bước'],
  ['strike', 'struck', 'struck', 'đánh, đình công, tấn công'],
  ['string', 'strung', 'strung', 'xâu, buộc dây'],
  ['strive', 'strove', 'striven', 'phấn đấu, cố gắng'],
  ['sunburn', 'sunburnt/sunburned', 'sunburnt/sunburned', 'cháy nắng', 1],
  ['swear', 'swore', 'sworn', 'thề, chửi thề'],
  ['sweep', 'swept', 'swept', 'quét'],
  ['swell', 'swelled', 'swollen', 'sưng, phồng lên'],
  ['swim', 'swam', 'swum', 'bơi'],
  ['swing', 'swung', 'swung', 'đu đưa, vung'],
  ['take', 'took', 'taken', 'lấy, cầm, mang đi'],
  ['teach', 'taught', 'taught', 'dạy'],
  ['tear', 'tore', 'torn', 'xé, rách'],
  ['tell', 'told', 'told', 'kể, bảo, nói'],
  ['think', 'thought', 'thought', 'nghĩ, cho rằng'],
  ['thrive', 'throve/thrived', 'thriven/thrived', 'phát triển thịnh vượng'],
  ['throw', 'threw', 'thrown', 'ném, quăng'],
  ['thrust', 'thrust', 'thrust', 'đẩy mạnh, đâm'],
  ['tread', 'trod', 'trodden', 'giẫm lên, bước'],
  ['typecast', 'typecast', 'typecast', 'đóng khung vai diễn', 1],
  ['typeset', 'typeset', 'typeset', 'sắp chữ, dàn trang', 1],
  ['underbid', 'underbid', 'underbid', 'trả giá thấp hơn', 1],
  ['undercut', 'undercut', 'undercut', 'bán rẻ hơn, làm suy yếu', 1],
  ['undergo', 'underwent', 'undergone', 'trải qua'],
  ['underlie', 'underlay', 'underlain', 'nằm dưới, là nền tảng của', 1],
  ['underpay', 'underpaid', 'underpaid', 'trả lương thấp', 1],
  ['undersell', 'undersold', 'undersold', 'bán rẻ hơn đối thủ', 1],
  ['understand', 'understood', 'understood', 'hiểu'],
  ['undertake', 'undertook', 'undertaken', 'đảm nhận, cam kết làm'],
  ['underwrite', 'underwrote', 'underwritten', 'bảo lãnh, bảo hiểm', 1],
  ['undo', 'undid', 'undone', 'hoàn tác, tháo ra'],
  ['unfreeze', 'unfroze', 'unfrozen', 'rã đông, giải tỏa đóng băng', 1],
  ['unhang', 'unhung', 'unhung', 'tháo xuống', 1],
  ['unlearn', 'unlearnt/unlearned', 'unlearnt/unlearned', 'quên điều đã học', 1],
  ['unwind', 'unwound', 'unwound', 'tháo cuộn, thư giãn', 1],
  ['uphold', 'upheld', 'upheld', 'duy trì, ủng hộ, giữ vững', 1],
  ['upset', 'upset', 'upset', 'làm đảo lộn, làm buồn'],
  ['wake', 'woke', 'woken', 'thức dậy, đánh thức'],
  ['waylay', 'waylaid', 'waylaid', 'mai phục, chặn đường', 1],
  ['wear', 'wore', 'worn', 'mặc, đeo'],
  ['weave', 'wove', 'woven', 'dệt, đan'],
  ['wed', 'wed', 'wed', 'cưới, kết hôn'],
  ['weep', 'wept', 'wept', 'khóc'],
  ['wet', 'wet/wetted', 'wet/wetted', 'làm ướt'],
  ['win', 'won', 'won', 'thắng, giành được'],
  ['wind', 'wound', 'wound', 'quấn, lên dây cót'],
  ['withdraw', 'withdrew', 'withdrawn', 'rút tiền, rút lui'],
  ['withhold', 'withheld', 'withheld', 'giữ lại, từ chối cho', 1],
  ['withstand', 'withstood', 'withstood', 'chịu đựng, chống lại'],
  ['wring', 'wrung', 'wrung', 'vắt, xoắn'],
  ['write', 'wrote', 'written', 'viết']
];
let verbFilter = { q: '', group: 'ALL' };
/* Ghi chu giai thich cho dong tu dac biet: hai dang V2/V3, dang co/hien dai,
   khac nghia theo dang, de nham voi tu khac (29/12/2026) */
const VERB_NOTES = {
  abide: 'Hai dạng đều đúng: abode là dạng cổ/văn chương, abided là dạng hiện đại thông dụng — nhất là cụm abide by (tuân thủ) luôn dùng abided by. Lưu ý abode còn là danh từ nghĩa "nơi ở" (my humble abode = nơi ở khiêm tốn của tôi), khác nghĩa với động từ abide (tuân theo, chịu đựng).',
  alight: 'Hai dạng đều đúng: alighted thông dụng hiện nay, alit là dạng cũ/văn chương.',
  arise: 'Chỉ dùng cho sự việc/vấn đề phát sinh (a problem arose), không dùng cho người đứng dậy — người đứng dậy dùng rise/stand up. Dễ nhầm với rise (rose/risen).',
  awake: 'Awake và wake nghĩa gần như nhau (thức dậy/đánh thức). Awake trang trọng/văn chương hơn; wake thông dụng hằng ngày, hay đi với up (wake up). Tính từ awake = đang thức (I am awake).',
  backslide: 'V3 hai dạng backslid/backslidden đều đúng; backslidden ít gặp hơn.',
  be: 'Động từ duy nhất có hai dạng quá khứ: was dùng với I/he/she/it, were dùng với you/we/they. Trong câu điều kiện giả định trang trọng dùng were cho mọi ngôi (If I were you). Hiện tại: am/is/are; V-ing: being.',
  bear: 'V3 borne dùng nghĩa chịu đựng/mang/gánh (borne the cost). Nghĩa sinh con dùng born: was born (được sinh ra) — không nói "was borne" cho việc chào đời. Dễ nhầm với bare (trần, để lộ).',
  beat: 'V2 giữ nguyên beat, V3 beaten. Tính từ beat = mệt lử (I am beat). Dễ nhầm beat (đánh/thắng đối thủ) với win (thắng trận đấu/giải).',
  bereave: 'Bereft thường dùng nghĩa bị tước mất/bị lấy đi (bereft of hope = mất hết hy vọng); bereaved dùng cho người mất người thân (the bereaved family).',
  beseech: 'Besought là dạng cổ/văn chương; beseeched là dạng hiện đại. Hằng ngày hay dùng beg/ask thay thế.',
  bid: 'Bid nghĩa trả giá/đấu thầu: bid–bid–bid. Bid nghĩa chào/tạm biệt (bid farewell) thì chia bade/bidden — dạng văn chương, ít gặp.',
  bind: 'Bound còn là tính từ nghĩa "chắc chắn sẽ" (bound to happen) và "hướng tới" (bound for Hanoi). Đừng nhầm với bounce (nảy).',
  bless: 'Blessed thông dụng; blest là dạng thơ/cổ. Tính từ blessed đọc hai âm tiết "bles-sid" khi đứng trước danh từ (a blessed day).',
  broadcast: 'Ba dạng giống nhau broadcast–broadcast–broadcast; dạng broadcasted ít chuẩn, tránh dùng trong văn viết.',
  burn: 'Hai dạng đều đúng: burnt thiên về Anh-Anh, burned thiên về Anh-Mỹ. Tính từ thường burnt (burnt toast).',
  bust: 'Bust là dạng thông tục của burst/break; busted hay dùng nghĩa bị bắt/bị hỏng (busted!). Văn trang trọng nên dùng break/burst.',
  chide: 'Chided là dạng hiện đại; chid/chidden là dạng cổ, ít gặp.',
  cleave: 'Từ đặc biệt: cleave có hai nghĩa trái ngược — chẻ/tách ra (clove/cleft) và bám chặt vào (cleave to). Dạng cleft còn là danh từ "khe nứt"; cloven dùng trong cloven hoof (móng guốc chẻ).',
  clothe: 'Clothed là dạng thông dụng; clad là dạng văn chương, hay gặp trong tính từ ghép (snow-clad = phủ tuyết).',
  cost: 'Ba dạng giống nhau cost–cost–cost. Đừng nhầm với costed — chỉ dùng trong kế toán nghĩa "tính giá thành".',
  daydream: 'Hai dạng daydreamed/daydreamt đều đúng; daydreamed thông dụng hơn.',
  disprove: 'V3 hai dạng disproven/disproved đều đúng; disproven hay dùng như tính từ.',
  dive: 'Dove là quá khứ kiểu Anh-Mỹ (thông tục), dived là dạng chuẩn Anh-Anh và là V3 duy nhất: have dived, không nói have dove trong văn chuẩn.',
  dream: 'Hai dạng đều đúng: dreamt thiên về Anh-Anh, dreamed thiên về Anh-Mỹ.',
  drink: 'V3 drunk; tính từ drunken = say rượu (a drunken man), còn drunk là trạng thái say (he is drunk).',
  dwell: 'Hai dạng dwelt/dwelled đều đúng; dwelt trang trọng/văn chương hơn. Danh từ dwelling = nơi ở.',
  fall: 'Dễ nhầm với fell: fall–fell–fallen (ngã/rơi), còn fell là động từ riêng nghĩa đốn/cưa ngã cây (fell–felled–felled) và tính từ cổ nghĩa hung ác.',
  find: 'Found là V2/V3 của find (tìm thấy). Đừng nhầm với động từ found nghĩa thành lập (found–founded–founded: founded in 1990).',
  fit: 'Fit–fit–fit nghĩa vừa vặn/phù hợp. Nghĩa lắp đặt/trang bị (fit a kitchen) chia có quy tắc fitted–fitted.',
  flee: 'Flee (chạy trốn) dễ nhầm phát âm với flea (bọ chét) — cùng đọc /fliː/.',
  fly: 'Fly–flew–flown (bay). Đừng nhầm với flow–flowed–flowed (chảy) và flee–fled–fled (chạy trốn).',
  forbear: 'Forbear (kiềm chế/nhịn) dễ nhầm với forebear (tổ tiên — danh từ).',
  forego: 'Forego (từ bỏ/bỏ qua) còn viết forgo; đừng nhầm với foregone conclusion = kết quả đã đoán trước chắc chắn.',
  forget: 'V3 forgotten; dạng forgot dùng làm V3 là lỗi thường gặp (have forgotten, không nói have forgot trong văn chuẩn).',
  get: 'V3 gotten là Anh-Mỹ, got là Anh-Anh. Khác nghĩa: have got = có/sở hữu (I have got a car), have gotten = đã nhận được/trở nên (I have gotten better).',
  go: 'Quá khứ went lấy từ động từ khác (wend cổ). Gone = đã đi (chưa về), been = đã đi rồi về: He has gone to Hanoi (đang ở Hà Nội) khác He has been to Hanoi (đã từng đến, nay đã về).',
  grind: 'Ground còn là danh từ "mặt đất" và tính từ "xay nhuyễn" (ground coffee).',
  hang: 'Treo đồ vật/người tự treo: hung–hung (hung the picture). Nghĩa tử hình bằng cách treo cổ dùng hanged–hanged (he was hanged). Đây là điểm hay bị hỏi trong bài thi.',
  heave: 'Hove là dạng hàng hải/cổ (hove into view = hiện ra trong tầm mắt); heaved là dạng thông dụng.',
  hew: 'V2 hewed, V3 hewn. Hewn hay dùng như tính từ (hewn stone = đá đẽo).',
  input: 'Ba dạng giống nhau input–input–input; dạng inputted ít chuẩn. Danh từ input = dữ liệu đầu vào.',
  knit: 'Knit–knit–knit thông dụng; knitted dùng như tính từ (a knitted sweater).',
  lay: 'Lay (đặt/để, đẻ trứng) cần tân ngữ: lay–laid–laid. Rất dễ nhầm với lie (nằm): lie–lay–lain, không có tân ngữ. Mẹo: lay something down, lie down.',
  lead: 'Lead–led–led (dẫn dắt). Danh từ lead đọc /led/ nghĩa chì; tính từ leading = hàng đầu.',
  lean: 'Hai dạng đều đúng: leant thiên về Anh-Anh, leaned thiên về Anh-Mỹ.',
  leap: 'Hai dạng đều đúng: leapt thiên về Anh-Anh, leaped thiên về Anh-Mỹ.',
  learn: 'Hai dạng đều đúng: learnt thiên về Anh-Anh, learned thiên về Anh-Mỹ. Tính từ learned đọc "lơ-nid" nghĩa uyên bác (a learned professor).',
  lie: 'Lie (nằm): lie–lay–lain, không có tân ngữ. Lie (nói dối) chia có quy tắc: lied–lied. Rất dễ nhầm với lay (đặt/để): lay–laid–laid, cần tân ngữ.',
  light: 'Lit thông dụng; lighted dùng như tính từ trước danh từ (a lighted candle). Danh từ light = ánh sáng/đèn; tính từ light = nhẹ/sáng màu.',
  misread: 'Ba dạng viết giống nhau misread nhưng V2/V3 đọc /ˌmɪsˈred/ khác V1 /ˌmɪsˈriːd/. Tương tự read–read–read.',
  misspell: 'Hai dạng đều đúng: misspelt thiên về Anh-Anh, misspelled thiên về Anh-Mỹ.',
  mow: 'V2 mowed, V3 mown; mowed cũng dùng được làm V3. Mown hay dùng như tính từ (freshly mown grass).',
  plead: 'Hai dạng pled/pleaded đều đúng; pled thiên về Anh-Mỹ/pháp lý, pleaded chuẩn Anh-Anh.',
  prove: 'V3 proven hay dùng như tính từ (a proven method = phương pháp đã được chứng minh); proved dùng trong thì hoàn thành (has proved). Anh-Mỹ dùng proven cả hai chỗ.',
  quit: 'Quit–quit–quit thông dụng; quitted ít gặp, thiên về Anh-Anh.',
  read: 'Ba dạng viết giống nhau read nhưng V1 đọc /riːd/, V2/V3 đọc /red/ như màu đỏ.',
  relearn: 'Hai dạng đều đúng: relearnt thiên về Anh-Anh, relearned thiên về Anh-Mỹ.',
  rend: 'Rent là V2/V3 của rend (xé toạc), dễ nhầm với danh từ/động từ rent nghĩa thuê nhà (rent–rented–rented).',
  rid: 'Rid–rid–rid; cụm get rid of = loại bỏ/tống khứ.',
  ring: 'Ring–rang–rung (reo/rung chuông). Dễ nhầm với wring–wrung–wrung (vắt/xoắn) — hai từ phát âm gần giống nhau.',
  rise: 'Rise–rose–risen (mọc/tăng/đứng dậy), không có tân ngữ. Dễ nhầm với raise–raised–raised (nâng/giơ lên, cần tân ngữ) và arise (phát sinh).',
  saw: 'Saw–sawed–sawn (cưa). Saw còn là V2 của see (thấy): I saw him. Danh từ saw = cái cưa.',
  sew: 'Sew–sewed–sewn (may vá), phát âm /səʊ/ giống sow (gieo hạt). V3 sewn hay dùng như tính từ.',
  shake: 'Shaken còn nghĩa bàng hoàng/sốc (badly shaken). Cụm shake hands = bắt tay.',
  shave: 'V3 shaven dùng như tính từ (clean-shaven = cạo râu sạch); shaved dùng trong thì hoàn thành.',
  shear: 'V3 shorn; cụm shorn of = bị tước mất (shorn of power). Dễ nhầm với sheer (hoàn toàn/dốc đứng).',
  shine: 'Chiếu sáng/tỏa sáng (không tân ngữ): shone–shone. Đánh bóng/chiếu đèn vào vật (có tân ngữ) dùng shined: shined his shoes, shined a light.',
  shoe: 'Shod là dạng cổ, nay chủ yếu dùng nghĩa đóng móng ngựa; nghĩa đi giày dùng shoed hoặc wear shoes.',
  show: 'V3 shown thông dụng; showed cũng dùng được làm V3 trong Anh-Mỹ thông tục.',
  shrink: 'Shrank là V2, shrunk là V3. Tính từ shrunken = teo/co lại (shrunken clothes). Dạng shrunk dùng làm V2 là thông tục.',
  sing: 'Sing–sang–sung. Dạng sung còn trong cụm unsung hero = người hùng thầm lặng.',
  sink: 'Sank là V2, sunk là V3. Tính từ sunken = chìm dưới nước (a sunken ship).',
  slay: 'Slay–slew–slain là văn chương/báo chí (giết). Hằng ngày dùng kill. Tiếng lóng slay còn nghĩa làm xuất sắc.',
  smell: 'Hai dạng đều đúng: smelt thiên về Anh-Anh, smelled thiên về Anh-Mỹ. Lưu ý smelt còn là động từ riêng nghĩa nấu chảy quặng.',
  sneak: 'Snuck là dạng thông tục Anh-Mỹ, rất phổ biến khi nói; sneaked là dạng chuẩn trong văn viết/thi cử.',
  sow: 'Sow–sowed–sown (gieo hạt), phát âm /səʊ/ giống sew (may vá). Nghĩa bóng: sow doubt = gieo mầm nghi ngờ.',
  spell: 'Hai dạng đều đúng: spelt thiên về Anh-Anh, spelled thiên về Anh-Mỹ. Spell còn nghĩa khoảng thời gian ngắn (a spell of rain).',
  spill: 'Hai dạng đều đúng: spilt thiên về Anh-Anh, spilled thiên về Anh-Mỹ. Cụm spill the beans = tiết lộ bí mật.',
  spin: 'Spin–spun–spun (quay/xe sợi). Danh từ spin còn nghĩa vòng quay/lượt lái thử.',
  spit: 'Spit–spat–spat (nhổ). Nghĩa xiên nướng thịt chia spitted.',
  spoil: 'Hai dạng đều đúng: spoilt thiên về Anh-Anh, spoiled thiên về Anh-Mỹ. Spoilt child = đứa trẻ hư do nuông chiều.',
  spring: 'Spring–sprang–sprung (nhảy vọt). Danh từ spring = mùa xuân/lò xo/suối nước.',
  stink: 'Stank là V2, stunk là V3 (bốc mùi hôi). Dạng stunk dùng làm V2 là thông tục.',
  strew: 'V2 strewed, V3 strewn (rải rác). Strewn hay dùng như tính từ.',
  strike: 'Struck là V2/V3 thông dụng; stricken dùng như tính từ nghĩa bị giáng họa/bị xóa (stricken with grief, strike-stricken). Strike còn nghĩa đình công/ấn tượng.',
  strive: 'Strove/striven là dạng trang trọng; strived cũng dùng được và phổ biến hơn hiện nay.',
  sunburn: 'Hai dạng đều đúng: sunburnt thiên về Anh-Anh, sunburned thiên về Anh-Mỹ; tính từ thường sunburnt.',
  swear: 'Swear có hai nghĩa: thề (swear to tell the truth) và chửi thề (swear at someone). V3 sworn còn trong cụm sworn enemy = kẻ thù không đội trời chung.',
  swell: 'V2 swelled, V3 swollen; swelled cũng dùng được làm V3. Swollen hay dùng như tính từ (swollen ankle = mắt cá sưng).',
  tear: 'Tear–tore–torn (xé/rách) đọc /teə/. Danh từ tear nghĩa nước mắt đọc /tɪə/ — cùng cách viết, khác phát âm và nghĩa.',
  thrive: 'Hai dạng đều đúng: thrived thông dụng hiện nay, throve/thriven là dạng cũ/văn chương.',
  tread: 'Trod là V2, trodden là V3; trod cũng dùng được làm V3. Cụm tread carefully = hành xử thận trọng.',
  unlearn: 'Hai dạng đều đúng: unlearnt thiên về Anh-Anh, unlearned thiên về Anh-Mỹ.',
  wake: 'Wake và awake nghĩa gần như nhau; wake thông dụng hằng ngày, hay đi với up (wake up). Woke/woken; dạng waked ít gặp.',
  weave: 'Weave–wove–woven (dệt/đan). Nghĩa lạng lách qua dòng xe cũng wove (wove through traffic).',
  wed: 'Wed–wed–wed thông dụng; wedded dùng như tính từ (wedded bliss) và nghĩa gắn bó với (wedded to an idea).',
  wet: 'Wet–wet–wet thông dụng; wetted dùng trong văn kỹ thuật (wetted surface). Tính từ wet = ướt.',
  wind: 'Wind–wound–wound (quấn/lên dây cót) đọc /waɪnd/. Danh từ wind nghĩa gió đọc /wɪnd/ — cùng cách viết, khác phát âm.',
  wring: 'Wring–wrung–wrung (vắt/xoắn), dễ nhầm với ring–rang–rung (reo chuông).',
};
function verbNoteHtml(base) {
  const note = VERB_NOTES[String(base || '').toLowerCase()];
  if (!note) return '';
  return `<div class="verb-note"><b>Lưu ý:</b> ${esc(note)}</div>`;
}
function verbNoteBadge(base) {
  return VERB_NOTES[String(base || '').toLowerCase()]
    ? ' <span class="verb-note-badge" title="Có ghi chú giải thích — bấm Chi tiết">Lưu ý</span>' : '';
}
function verbGroup(v) {
  const f = s => s.split('/')[0];
  const a = f(v[0]), b = f(v[1]), c = f(v[2]);
  if (a === b && b === c) return 'same';
  if (b === c) return 'pastpp';
  if (a === c) return 'basepp';
  return 'diff';
}
const VERB_GROUPS = [
  ['ALL', 'Tất cả'], ['same', 'Ba dạng giống nhau'], ['pastpp', 'Quá khứ = phân từ'],
  ['basepp', 'Nguyên thể = phân từ'], ['diff', 'Ba dạng khác nhau'], ['rare', 'Hiếm · nâng cao']
];
function verbNorm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}
function verbFormBtn(form, label) {
  const say = form.replace(/\//g, ', ');
  return `<button type="button" class="verb-form" title="Nghe phát âm ${esc(form)}" aria-label="Nghe phát âm ${esc(form)}" onclick="speak('${say}')"><span>${esc(form)}</span><span class="verb-spk">${jjIcon('volume', 16)}</span></button>`;
}
/* Chia dang theo thi: quy tac chinh ta -s/es, -ing (gap doi phu am, bo e, y->i) */
const VERB_DOUBLE_ING = new Set(['begin','forget','forbid','swim','run','sit','cut','put','set','hit','shut','split','quit','rid','spin','dig','win','wed','wet','beset','input','upset','knit','slit','spit','babysit','offset','outbid','overbid','underbid','outrun','overrun','rerun','underrun','refit','reset','typeset','undercut','unknit','unspin']);
function verbThird(base) {
  if (/(s|x|z|ch|sh)$/.test(base)) return base + 'es';
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ies';
  if (/(do|go|undo|redo|outdo|undergo)$/.test(base)) return base + 'es';
  if (base === 'have') return 'has';
  return base + 's';
}
function verbIngOld(base) {
  if (/ie$/.test(base)) return base.slice(0, -2) + 'ying';
  if (VERB_DOUBLE_ING.has(base)) return base + base.slice(-1) + 'ing';
  if (/[^aeiou]e$/.test(base) && base !== 'be') return base.slice(0, -1) + 'ing';
  return base + 'ing';
}
const VERB_DOUBLE_PAST = new Set(['admit','permit','regret','prefer','refer','occur','control','equip','compel','expel','submit','commit','omit','transmit','begin','forget','forbid','upset','input']);
function verbSyllables(w) { const m = w.toLowerCase().match(/[aeiouy]+/g); return m ? m.length : 1; }
function verbShouldDouble(base) {
  if (VERB_DOUBLE_ING.has(base) || VERB_DOUBLE_PAST.has(base)) return true;
  return verbSyllables(base) === 1 && /[^aeiou][aeiou][^aeiouwxy]$/.test(base);
}
function verbRegularPast(base) {
  if (/c$/.test(base)) return base + 'ked';
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ied';
  if (/e$/.test(base)) return base + 'd';
  if (verbShouldDouble(base)) return base + base.slice(-1) + 'ed';
  return base + 'ed';
}
function verbIngForm(base) {
  if (/ie$/.test(base)) return base.slice(0, -2) + 'ying';
  if (verbShouldDouble(base)) return base + base.slice(-1) + 'ing';
  if (/[^aeiou]e$/.test(base) && base !== 'be') return base.slice(0, -1) + 'ing';
  return base + 'ing';
}
/* Du 12 thi: 3 nhom Hien tai / Qua khu / Tuong lai x don, tiep dien, hoan thanh, hoan thanh tiep dien */
function verbTenseGroups(base, past, pp) {
  const head = base.split(' ')[0];
  const rest = base.slice(head.length);
  const third = (head === 'be' ? 'is' : verbThird(head)) + rest;
  const ing = verbIngForm(head) + rest;
  const pastF = past.split('/')[0];
  const ppF = pp.split('/')[0];
  return [
    ['Hiện tại', [
      ['Hiện tại đơn', 'V(s/es)', 'he/she/it ' + third, 'thói quen, sự thật hiển nhiên'],
      ['Hiện tại tiếp diễn', 'am/is/are + V-ing', 'is ' + ing, 'đang xảy ra lúc này'],
      ['Hiện tại hoàn thành', 'have/has + V3', 'has ' + ppF, 'đã xảy ra, còn liên quan đến hiện tại'],
      ['Hiện tại hoàn thành tiếp diễn', 'have/has been + V-ing', 'has been ' + ing, 'đã bắt đầu và vẫn tiếp diễn đến nay']
    ]],
    ['Quá khứ', [
      ['Quá khứ đơn', 'V2', pastF, 'đã kết thúc trong quá khứ'],
      ['Quá khứ tiếp diễn', 'was/were + V-ing', 'was ' + ing, 'đang xảy ra tại một thời điểm trong quá khứ'],
      ['Quá khứ hoàn thành', 'had + V3', 'had ' + ppF, 'xảy ra trước một mốc quá khứ khác'],
      ['Quá khứ hoàn thành tiếp diễn', 'had been + V-ing', 'had been ' + ing, 'đã tiếp diễn trước một mốc quá khứ']
    ]],
    ['Tương lai', [
      ['Tương lai đơn', 'will + V', 'will ' + base, 'sẽ xảy ra'],
      ['Tương lai tiếp diễn', 'will be + V-ing', 'will be ' + ing, 'sẽ đang xảy ra tại một thời điểm tương lai'],
      ['Tương lai hoàn thành', 'will have + V3', 'will have ' + ppF, 'sẽ hoàn thành trước một mốc tương lai'],
      ['Tương lai hoàn thành tiếp diễn', 'will have been + V-ing', 'will have been ' + ing, 'sẽ đã tiếp diễn đến một mốc tương lai']
    ]]
  ];
}
function verbTensesHtml(base, past, pp) {
  const groups = verbTenseGroups(base, past, pp);
  const kinds = ['Đơn', 'Tiếp diễn', 'Hoàn thành', 'Hoàn thành tiếp diễn'];
  const cell = ([name, formula, form, mean]) =>
    `<td class="vt-cell"><button type="button" class="verb-form vt-form" onclick="speak('${form.replace(/'/g, "\\'")}')" title="Nghe phát âm: ${esc(form)}" aria-label="${esc(name)}: ${esc(form)}. Nghe phát âm"><span>${esc(form)}</span><span class="verb-spk">${jjIcon('volume', 15)}</span></button><small>${formula} · ${mean}</small></td>`;
  return `<h3 class="vt-title">Chia dạng theo thì — đủ 12 thì</h3>` +
    `<div class="vt-wrap"><table class="vt-matrix"><thead><tr><th class="vt-corner">Thì</th>` +
    groups.map(([group]) => `<th>${group}</th>`).join('') + `</tr></thead><tbody>` +
    kinds.map((kind, ri) =>
      `<tr><th class="vt-kind" scope="row">${kind}</th>` +
      groups.map(([, rows]) => cell(rows[ri])).join('') + `</tr>`).join('') +
    `</tbody></table></div>`;
}
/* Tu vung: nhan dien dong tu + lay dang bat quy tac neu co, thuong thi chia theo quy tac.
   Ra soat 29/12/2026: tu dien mo gan nhan "v." cho nhieu tu khong phai dong tu that
   (about = gioi tu/trang tu, difference/personal, dang chia san said/won, tinh tu
   phan tu lost/known...). Cac tu do KHONG hien chia thi + huy hieu quy tac.
   Dong tu chuyen loai that (stop, place, open, own, book, phone...) van hien. */
const NON_VERB_WORDS = new Set(['about', 'farther', 'lot', 'till', 'mine', 'except', 'can', 'could', 'may', 'will', 'must', 'blue', 'bloody', 'bound', 'contrary', 'dizzy', 'drawn', 'duff', 'dumb', 'fatal', 'forbidden', 'frank', 'frozen', 'gallant', 'gentle', 'hidden', 'hot', 'invalid', 'keen', 'known', 'lame', 'lost', 'low', 'lush', 'mad', 'middle', 'miniature', 'peril', 'personal', 'pink', 'plain', 'proven', 'queer', 'raw', 'serene', 'shaken', 'shallow', 'sham', 'sick', 'sole', 'spoken', 'sprung', 'stale', 'stuck', 'sworn', 'understood', 'vice', 'wireless', 'withdrawn', 'worst', 'charcoal', 'copper', 'crimson', 'fun', 'lavender', 'peach', 'action', 'allowance', 'ammunition', 'article', 'barrier', 'bilge', 'bonnet', 'brass', 'brigade', 'bam', 'candle', 'cat', 'certificate', 'chamber', 'cheek', 'church', 'closure', 'colt', 'companion', 'compartment', 'concert', 'crime', 'cub', 'cuckoo', 'deacon', 'dew', 'diamond', 'dirt', 'dungeon', 'dusk', 'ear', 'engine', 'english', 'example', 'fang', 'farce', 'fee', 'flight', 'fortress', 'gallery', 'gem', 'gin', 'glamour', 'globe', 'god', 'godfather', 'guitar', 'gulf', 'habit', 'handicraft', 'hat', 'hill', 'hut', 'inn', 'island', 'japan', 'kangaroo', 'king', 'lair', 'lens', 'lesson', 'limb', 'liquor', 'loft', 'lord', 'lorry', 'meal', 'mister', 'motive', 'motorcycle', 'mule', 'niche', 'noise', 'omen', 'onion', 'opium', 'orb', 'outbreak', 'overcoat', 'overpass', 'overtime', 'oyster', 'pancake', 'paragraph', 'passage', 'passion', 'penance', 'photo', 'pie', 'pigeon', 'pike', 'pilgrimage', 'pill', 'pillar', 'pipeline', 'poker', 'pond', 'pong', 'pope', 'prank', 'prawn', 'priest', 'prison', 'procession', 'proof', 'purpose', 'rafter', 'rift', 'road', 'rook', 'rose', 'rubber', 'ruby', 'sauce', 'scaffold', 'sermon', 'sewer', 'shark', 'shrine', 'sir', 'skill', 'snail', 'sod', 'solution', 'sonnet', 'sorrow', 'sphere', 'spite', 'spree', 'squadron', 'squid', 'stag', 'starboard', 'straw', 'stool', 'subway', 'suicide', 'suspicion', 'sweetheart', 'syllable', 'symbol', 'tea', 'tent', 'throne', 'tooth', 'trout', 'trunk', 'tub', 'tube', 'tucker', 'turtle', 'tyre', 'van', 'vehicle', 'vein', 'verse', 'vinegar', 'wafer', 'wench', 'wharf', 'wig', 'wit', 'wood', 'yard', 'battalion', 'difference', 'grave', 'joy', 'salary']);
const VERB_OK_FUNCTION = new Set(['please', 'welcome']);
const VERB_OK_UNKNOWN_POS = new Set(['analyze', 'analyse', 'license', 'licence', 'sleigh']);
function wordVerbForms(w) {
  const word = String(w.word || '').toLowerCase().trim();
  const pos = String(w.pos || '').toLowerCase();
  if (NON_VERB_WORDS.has(word)) return null;
  if (pos === 'modal' || pos === 'aux.' || pos === 'auxiliary') return null;
  const irr = IRREGULAR_VERBS.find(v => v[0] === word);
  // "cụm động từ" (make a decision, take a break...) va pos "v" tran cung la dong tu:
  // chia theo dong tu dau cum o duoi (irrHead / verbRegularPast).
  const mainVerb = /(^|\/)v\.?($|\/)|(^|\/)verb|phr\.? ?v|phrasal verb|cụm động từ/.test(pos);
  // Loai tu chuc nang (gioi tu/trang tu/dai tu/lien tu/than tu/tien to): nghia phu
  // "v." trong tu dien mo la nghia co/hiem -> khong chia thi, tru please/welcome.
  if (!irr && !mainVerb && /^(prep\.|adv\.|pron\.|det\.|conj\.|int\.|pref\.)/.test(pos)
      && !VERB_OK_FUNCTION.has(word)) return null;
  // Khong ro loai tu: phan lon la dang chia san (said, won, men, feet) -> khong chia thi.
  if (!irr && !mainVerb && (pos === '—' || pos === '-' || pos === '')
      && !VERB_OK_UNKNOWN_POS.has(word)) return null;
  const extraSenses = ((D.extra || {})[word] || [])[0] || [];
  const isVerb = !!irr || mainVerb
    || extraSenses.some(s => /(^|\/)v\.|verb/.test(String(s[0] || '').toLowerCase()));
  if (!isVerb) return null;
  if (irr) return { base: irr[0], past: irr[1], pp: irr[2], irregular: true };
  const head = word.split(' ')[0];
  const rest = word.slice(head.length);
  const irrHead = IRREGULAR_VERBS.find(v => v[0] === head);
  if (irrHead && rest) return { base: word, past: irrHead[1].split('/')[0] + rest, pp: irrHead[2].split('/')[0] + rest, irregular: true };
  const past = verbRegularPast(head) + rest;
  return { base: word, past, pp: past, irregular: false };
}
function wordVerbHtml(w) {
  const f = wordVerbForms(w);
  if (!f) return '';
  return `<div class="wd-verbs"><div class="vt-forms">${verbFormBtn(f.base)}<span class="vt-arrow">→</span>${verbFormBtn(f.past)}<span class="vt-arrow">→</span>${verbFormBtn(f.pp)}<span class="pill ${f.irregular ? 'gold' : 'blue'}">${f.irregular ? 'Bất quy tắc' : 'Có quy tắc'}</span></div>` +
    verbNoteHtml(f.base) + verbTensesHtml(f.base, f.past, f.pp) + `</div>`;
}
let verbPopupBase = null;
let verbPopupPushed = false;
function closeVerbPopupDom() {
  const el = document.getElementById('verbPopup');
  if (el) el.remove();
  verbPopupBase = null;
  if (!document.getElementById('levelPopup') && !document.getElementById('wordPopup')) document.body.style.overflow = '';
}
window.closeVerbDetail = function () {
  if (!verbPopupBase) return;
  if (verbPopupPushed) { verbPopupPushed = false; history.back(); return; }
  closeVerbPopupDom();
};
window.openVerbDetail = function (base) {
  const v = IRREGULAR_VERBS.find(x => x[0] === base); if (!v) return;
  closeVerbPopupDom();
  verbPopupBase = base;
  try { history.pushState({ verbPopup: base }, '', location.href); verbPopupPushed = true; } catch (e) { verbPopupPushed = false; }
  const rows = verbTensesHtml(v[0], v[1], v[2]);
  const wrap = document.createElement('div');
  wrap.id = 'verbPopup';
  wrap.innerHTML = `<div class="modal-back wd-back" onclick="if(event.target===this)closeVerbDetail()">
    <div class="wd-card" role="dialog" aria-modal="true" aria-label="Chia thì động từ ${esc(v[0])}">
      <button class="lp-x wd-x" onclick="closeVerbDetail()" aria-label="Đóng chi tiết động từ">✕</button>
      <div class="wd-body">
        <div class="wd-head"><span class="word-head"><span class="wd-word">${esc(v[0])}</span><button class="word-speak" onclick="speak('${esc(v[0])}')" title="Nghe phát âm" aria-label="Nghe phát âm ${esc(v[0])}">${jjIcon('volume', 20)}</button></span></div>
        <div class="word-vi wd-vi"><b>${esc(v[3])}</b>${v[4] ? ' <span class="verb-rare">Hiếm · nâng cao</span>' : ''}</div>
        <div class="vt-forms">${verbFormBtn(v[0])}<span class="vt-arrow">→</span>${verbFormBtn(v[1])}<span class="vt-arrow">→</span>${verbFormBtn(v[2])}</div>
        ${verbNoteHtml(v[0])}
        ${rows}
      </div>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const x = wrap.querySelector('.wd-x'); if (x) x.focus();
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && verbPopupBase) closeVerbDetail();
});
window.addEventListener('popstate', () => {
  if (verbPopupBase) { verbPopupPushed = false; closeVerbPopupDom(); }
});
let _verbIndexCache = null;
let _verbRowCache = null;
function verbSearchIndex(v) {
  if (!_verbIndexCache) _verbIndexCache = new Map(IRREGULAR_VERBS.map(x => [x, makeSearchIndex([x[0], x[1], x[2]], x[3])]));
  return _verbIndexCache.get(v);
}
function verbRowHtml(v) {
  if (!_verbRowCache) _verbRowCache = new Map();
  let h = _verbRowCache.get(v);
  if (!h) {
    h = `<div class="verb-row" role="row">
      <span class="verb-cell v1">${verbFormBtn(v[0])}</span>
      <span class="verb-cell">${verbFormBtn(v[1])}</span>
      <span class="verb-cell">${verbFormBtn(v[2])}</span>
      <span class="verb-mean">${esc(v[3])}${v[4] ? ' <span class="verb-rare">Hiếm · nâng cao</span>' : ''}${verbNoteBadge(v[0])}</span>
      <span class="verb-cell verb-act"><button type="button" class="verb-detail-btn" onclick="openVerbDetail('${esc(v[0])}')">${jjIcon('book', 16)} Chi tiết</button></span>
    </div>`;
    _verbRowCache.set(v, h);
  }
  return h;
}
function verbRowsHtml() {
  const pool = IRREGULAR_VERBS.filter(v =>
    verbFilter.group === 'ALL' || (verbFilter.group === 'rare' ? !!v[4] : verbGroup(v) === verbFilter.group));
  const list = verbFilter.q.trim()
    ? rankSearch(pool, verbFilter.q, verbSearchIndex, v => String(v[3] || '').length + (v[4] ? 100 : 0))
    : pool;
  if (!list.length) return `<div class="verb-empty">Không tìm thấy động từ nào khớp “${esc(verbFilter.q)}”.</div>`;
  return `<div class="verb-table" role="table" aria-label="Bảng động từ bất quy tắc">
    <div class="verb-head" role="row"><span>Nguyên thể (V1)</span><span>Quá khứ (V2)</span><span>Quá khứ phân từ (V3)</span><span>Nghĩa</span><span>Chia thì</span></div>
    ${list.map(verbRowHtml).join('')}
  </div>`;
}
function viewVerbs() {
  const counts = { ALL: IRREGULAR_VERBS.length, rare: 0 };
  IRREGULAR_VERBS.forEach(v => { const g = verbGroup(v); counts[g] = (counts[g] || 0) + 1; if (v[4]) counts.rare++; });
  return topbar() + `<div class="hero"><h2>${jjIcon('grammar', 30)} Động từ bất quy tắc</h2>
    <p>${IRREGULAR_VERBS.length} động từ (${IRREGULAR_VERBS.length - counts.rare} thông dụng + ${counts.rare} hiếm/nâng cao) · nguyên thể – quá khứ – quá khứ phân từ · bấm từng dạng để nghe phát âm</p></div>
  <div class="card" style="margin-top:18px">
    <div class="verb-tools">
      <div class="search verb-search"><span>${jjIcon('search', 20)}</span><input id="verbSearch" name="jj-verb-search" placeholder="Tìm động từ hoặc nghĩa tiếng Việt..." value="${esc(verbFilter.q)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" data-form-type="other"></div>
      <div class="verb-chips">${VERB_GROUPS.map(([id, name]) =>
        `<button type="button" class="verb-chip${verbFilter.group === id ? ' on' : ''}" onclick="setVerbGroup('${id}')">${name} <b>${counts[id] || 0}</b></button>`).join('')}</div>
    </div>
    <div id="verbList">${verbRowsHtml()}</div>
  </div>`;
}
window.setVerbGroup = function (g) { verbFilter.group = g; render(); const b = $('#verbSearch'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } };
function bindVerbSearch() {
  const box = $('#verbSearch'); if (!box) return;
  const run = debounce(() => {
    verbFilter.q = box.value;
    const list = $('#verbList'); if (list) list.innerHTML = verbRowsHtml();
  }, 110);
  box.addEventListener('input', run);
}
function viewVocab() {
  const total = D.topics.reduce((s, t) => s + topicWords(t).length, 0);
  const bankCards = BANK_LEVELS.map(lv => {
    const words = levelWords(lv);
    const known = words.filter(w => wordStatus(w) === 'mastered').length;
    const pct = words.length ? Math.round(known / words.length * 100) : 0;
    return `<button class="topic bank-card vocab-card vocab-bank" onclick="bankFilter={q:'',topic:'ALL',status:'ALL',page:1};openLevelWords('${lv}')">
      <span class="vocab-card-top"><span class="vocab-ic bank">${levelIcon(lv, 34)}</span><b class="vocab-name">Kho từ ${lv}</b><span class="vocab-arrow" aria-hidden="true">→</span></span>
      <span class="vocab-meta"><span><strong>${words.length.toLocaleString('vi')}</strong> từ</span><span class="vocab-dot">·</span><span>đã thuộc <strong>${known.toLocaleString('vi')}</strong></span></span>
      <span class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></span>
    </button>`;
  }).join('');
  return topbar() + `<div class="card"><h2>${icon('vocab', 26)} Kho từ vựng đầy đủ</h2>
    <button type="button" class="verb-entry" onclick="go('verbs')"><span class="verb-entry-ic">${jjIcon('grammar', 26)}</span><span class="verb-entry-tx"><b>Động từ bất quy tắc</b><small>${IRREGULAR_VERBS.length} động từ · nguyên thể – quá khứ – quá khứ phân từ · bấm nghe phát âm</small></span><span class="verb-entry-arrow" aria-hidden="true">→</span></button>
    <h3 style="margin-top:18px">Kho từ theo cấp độ</h3>
    <div class="topics" style="margin-top:12px">${bankCards}</div>
    <h3 style="margin-top:22px">Từ vựng theo chủ đề</h3></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => !t.id.startsWith('pv-') && !t.id.startsWith('event-') && !t.id.startsWith('phrase-') && !t.id.startsWith('pro-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Chủ đề theo sự kiện</h3>
    <div class="mut" style="margin-top:6px">${D.topics.filter(t => t.id.startsWith('event-')).length} bộ sự kiện · ${D.topics.filter(t => t.id.startsWith('event-')).reduce((n, t) => n + topicWords(t).length, 0).toLocaleString('vi')} từ và cụm, đủ nghĩa, ví dụ và phát âm</div></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('event-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Từ vựng theo chuyên ngành</h3>
    <div class="mut" style="margin-top:6px">${D.topics.filter(t => t.id.startsWith('pro-')).length} bộ chuyên ngành · ${D.topics.filter(t => t.id.startsWith('pro-')).reduce((n, t) => n + topicWords(t).length, 0).toLocaleString('vi')} từ và cụm, đủ nghĩa, ví dụ và phát âm</div></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('pro-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Cụm từ theo loại</h3>
    <div class="mut" style="margin-top:6px">${D.topics.filter(t => t.id.startsWith('phrase-')).length} bộ cụm danh từ, động từ, tính từ, trạng từ và giới từ · ${D.topics.filter(t => t.id.startsWith('phrase-')).reduce((n, t) => n + topicWords(t).length, 0).toLocaleString('vi')} cụm, đủ nghĩa, ví dụ và phát âm</div></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('phrase-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Cụm động từ với…</h3>
    <div class="mut" style="margin-top:6px">${D.topics.filter(t => t.id.startsWith('pv-')).length} nhóm phrasal verb theo động từ gốc · ${D.topics.filter(t => t.id.startsWith('pv-')).reduce((n, t) => n + topicWords(t).length, 0).toLocaleString('vi')} cụm, đủ nghĩa, ví dụ và phát âm</div></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('pv-')).map(topicCard).join('')}</div>`;
}
let lastTopicId = null;
window.openTopic = function (id) {
  const t = D.topics.find(x => x.id === id); if (!t) return;
  if (lastTopicId !== id) { topicFilter = { q: '', lv: 'ALL' }; lastTopicId = id; }
  navPush('topic/' + encodeURIComponent(id));
  const allTopic = topicWords(t);
  let topicPage = 1;
  const renderList = () => {
    const pool = allTopic.filter(w => topicFilter.lv === 'ALL' || w.lv === topicFilter.lv);
    const words = topicFilter.q.trim()
      ? rankSearch(pool, topicFilter.q, wordSearchIndex, w => String(w.vi || '').length)
      : pool;
    const pg = pageSlice(words, topicPage);
    topicPage = pg.page;
    $('#topicWords').innerHTML = pg.shown.length ? `<div class="words">${pg.shown.map(wordCard).join('')}</div>` : '<div class="mut">Không có từ nào khớp bộ lọc.</div>';
    $('#topicCount').textContent = words.length
      ? `Trang ${pg.page}/${pg.pages} · từ ${pg.start + 1}–${pg.start + pg.shown.length} trong ${words.length.toLocaleString('vi')} từ khớp lọc (chủ đề có ${allTopic.length.toLocaleString('vi')} từ)`
      : `Chủ đề có ${allTopic.length.toLocaleString('vi')} từ`;
    $('#topicPager').innerHTML = pagerHtml(words.length, pg.page, 'topicGoPage');
  };
  $('#main').innerHTML = `
  <div class="hero"><h2>${topicIcon(t, 32)} ${esc(t.name)}</h2><p>${topicWords(t).length.toLocaleString('vi')} từ · học tự do, không khóa theo cấp</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;position:relative;z-index:1">
      <button class="btn" onclick="startFlashcards('${t.id}')">🃏 Thẻ lật học từ</button>
      <button class="btn blue" onclick="startTopicQuiz('${t.id}')">${jjIcon('write', 18)} Bài tập chủ đề</button>
      <button class="btn ghost" onclick="topicToSrs('${t.id}')">➕ Đưa tất cả vào ôn SRS</button>
    </div></div>
  <div class="card" id="topicCard" style="margin-top:18px">
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="search" style="flex:1;min-width:200px"><span>${jjIcon('search', 20)}</span><input id="topicSearch" name="jj-topic-search" placeholder="Lọc từ trong chủ đề..." value="${esc(topicFilter.q)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" data-form-type="other"></div>
      <div class="seg" id="topicLvSeg">${['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'].map(lv => `<button class="${topicFilter.lv === lv ? 'on' : ''}" data-lv="${lv}">${lv === 'ALL' ? 'Mọi cấp' : lv}</button>`).join('')}</div>
    </div>
    <div class="mut" id="topicCount" style="margin:12px 0"></div>
    <div id="topicWords"></div>
    <div id="topicPager"></div>
  </div>`;
  window.topicGoPage = p => { topicPage = p; renderList(); scrollToGridTop($('#topicCard')); };
  renderList();
  $('#topicSearch').addEventListener('input', debounce(e => { topicFilter.q = e.target.value; topicPage = 1; renderList(); }, 130));
  document.querySelectorAll('#topicLvSeg button').forEach(b => b.onclick = () => { topicFilter.lv = b.dataset.lv; openTopic(id); });
  window.scrollTo(0, 0);
};
window.topicToSrs = function (id) {
  const t = D.topics.find(x => x.id === id);
  const words = topicWords(t);
  addToSrs(words);
  save(); renderNav();
};
function topicQuestions(t, count) {
  return wordsToQuestions(topicWords(t), 'Từ vựng chủ đề ' + t.name, count);
}
window.startTopicQuiz = function (id) {
  const t = D.topics.find(x => x.id === id);
  startQuiz({
    title: `Bài tập chủ đề: ${t.name}`, subtitle: 'Chấm ngay từng câu, có giải thích và sửa lỗi',
    questions: topicQuestions(t, 14), backTo: 'vocab', retry: `startTopicQuiz('${id}')`
  });
};

/* ---------- The lat + on SRS ---------- */
let flash = null;
window.startFlashcards = function (topicId) {
  const t = D.topics.find(x => x.id === topicId);
  flash = { words: shuffle(topicWords(t), Date.now() % 100000).slice(0, 40), idx: 0, title: 'Thẻ lật: ' + t.name, back: () => openTopic(topicId) };
  navPush('flash');
  renderFlash();
};
function startReview() {
  const due = dueWords();
  if (!due.length) {
    $('#main').innerHTML = `<div class="card" style="text-align:center"><h2>🔁 Ôn từ SRS</h2>
      <p class="mut" style="margin:12px 0">Hiện không có từ nào đến hạn ôn. Học bài mới hoặc đưa từ theo chủ đề vào SRS nhé.</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn" onclick="go('roadmap')">Học bài mới</button>
      <button class="btn blue" onclick="go('vocab')">Từ vựng chủ đề</button></div></div>`;
    renderNav(); return;
  }
  flash = { words: due.slice(0, 40), idx: 0, title: 'Ôn từ đến hạn (' + due.length + ')', srs: true, back: () => go('home') };
  renderFlash();
}
function renderFlash() {
  renderNav();
  if (flash.idx >= flash.words.length) {
    $('#main').innerHTML = `<div class="card" style="text-align:center"><h2>🎉 Xong!</h2>
      <p class="mut" style="margin:12px 0">Bạn đã ôn ${flash.words.length} từ.</p>
      <button class="btn" onclick="flashBack()">Tiếp tục →</button></div>`;
    save(); return;
  }
  const w = flash.words[flash.idx];
  $('#main').innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
    <h2>${esc(flash.title)}</h2><span class="pill blue">${flash.idx + 1}/${flash.words.length}</span></div>
    <div class="progress" style="margin:12px 0"><i style="width:${Math.round(flash.idx / flash.words.length * 100)}%"></i></div>
    <div class="flash" id="flashCard" onclick="this.classList.toggle('flipped')">
      <div class="flash-in">
        <div class="face front"><div class="flash-word"><span class="big">${esc(w.word)}</span><button class="word-speak flash-speak" onclick="event.stopPropagation();speak('${esc(w.word).replace(/'/g, "\\'")}')" title="Nghe phát âm" aria-label="Nghe phát âm ${esc(w.word)}">🔊</button></div><div>${esc(w.ipa)} · ${esc(w.pos)} · ${esc(w.lv || '')}</div>
          <div style="opacity:.8">Bấm vào thẻ để lật xem nghĩa</div></div>
        <div class="face back"><div class="big" style="color:var(--navy)">${esc(w.vi)}</div>
          <div style="font-style:italic">“${esc(w.ex)}”</div>
          ${exViHtml(w.ex)}
          <button class="speak-btn" onclick="event.stopPropagation();speak('${esc(w.ex).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe câu ví dụ</button></div>
      </div></div>
    <div class="rate">
      <button style="background:#e02424" onclick="rateWord(0)">Quên</button>
      <button style="background:#ff8a00" onclick="rateWord(1)">Khó</button>
      <button style="background:#1d6fe0" onclick="rateWord(2)">Nhớ</button>
      <button style="background:#0e9f6e" onclick="rateWord(3)">Dễ · Đã thuộc</button>
    </div>
    <div class="mut" style="margin-top:12px">Chấm mức nhớ để hẹn lịch ôn tiếp theo: Quên = ôn lại sớm, Dễ = giãn cách dài và đánh dấu đã thuộc.</div>
  </div>`;
}
window.flashBack = function () { const b = flash.back; flash = null; b(); };
window.rateWord = function (level) {
  const w = flash.words[flash.idx];
  const rec = S.srs[w.key] || { step: 0 };
  const gaps = [10 * 60e3, 24 * 3600e3, 3 * 24 * 3600e3, 7 * 24 * 3600e3, 21 * 24 * 3600e3];
  rec.step = level === 0 ? 0 : Math.min(4, (rec.step || 0) + (level === 3 ? 2 : 1));
  rec.due = Date.now() + gaps[rec.step];
  S.srs[w.key] = rec;
  if (level === 3) S.topicKnown[w.key] = true;
  recordSkill('Từ vựng', level >= 2); touch(); save();
  flash.idx++; renderFlash();
};

/* ---------- Luyen thi ---------- */
let examTab = 'toeic';
let examSkill = 'listen';
window.setExamTab = function (tab) { examTab = tab === 'ielts' ? 'ielts' : 'toeic'; examSkill = 'listen'; render(); };
window.setExamSkill = function (skill) { examSkill = ['listen','read','write','speak'].includes(skill) ? skill : 'listen'; render(); };
function viewExam() {
  const t = D.exam.toeic, i = D.exam.ielts;
  const cnt = (arr, p) => arr.filter(q => q.part === p).length;
  const chip = (kind, p, n, label) => `<button class="exam-chip" onclick="startExamSet('${kind}','${esc(p)}')"><span>${esc(label || p)}</span><small>${n} câu</small></button>`;
  const SET_SIZE = 10;
  const setGroups = (kind, arr, parts) => parts.filter(p => cnt(arr, p)).map(p => {
    const total = cnt(arr, p); const sets = Math.ceil(total / SET_SIZE);
    const chips = Array.from({ length: sets }, (_, si) => {
      const n = Math.min(SET_SIZE, total - si * SET_SIZE);
      return `<button class="exam-chip" onclick="startExamSet('${kind}','${esc(p)}',${si})"><span>Đề ${si + 1}</span><small>${n} câu</small></button>`;
    }).join('');
    return group(esc(p) + ' · ' + total + ' câu · ' + sets + ' bộ đề', chips);
  }).join('');
  const group = (label, chips) => `<div class="exam-group"><div class="exam-group-label">${label}</div><div class="exam-chips">${chips}</div></div>`;
  const best = v => `<span class="exam-best">${v != null ? 'Điểm tốt nhất <b>' + v + '%</b>' : 'Chưa thi thử'}</span>`;
  const kindGroups = (kind, arr, kinds) => kinds.filter(k => arr.some(q => q.kind === k)).map(k => {
    const total = arr.filter(q => q.kind === k).length; const sets = Math.ceil(total / SET_SIZE);
    const chips = Array.from({ length: sets }, (_, si) => {
      const n = Math.min(SET_SIZE, total - si * SET_SIZE);
      return `<button class="exam-chip" onclick="startExamKind('${kind}','${esc(k)}',${si})"><span>Đề ${si + 1}</span><small>${n} câu</small></button>`;
    }).join('');
    return group(esc(k) + ' · ' + total + ' câu · ' + sets + ' bộ đề', chips);
  }).join('');
  const toeicListen = setGroups('toeic', t, ['Part 1','Part 2','Part 3','Part 4'])
    + kindGroups('toeic', t, ['Part 1 · Tranh mô tả','Part 3 · Biểu đồ/bảng','Part 4 · Biểu đồ/bảng']);
  const toeicRead = setGroups('toeic', t, ['Part 5','Part 6','Part 7'])
    + kindGroups('toeic', t, ['Part 7 · Đoạn kép/ba']);
  const iListen = setGroups('ielts', i, [1,2,3,4].map(n => 'Listening Section ' + n))
    + kindGroups('ielts', i, ['Listening · Form/Table/Flow-chart completion','Listening · Map/Diagram labelling']);
  const iOther = setGroups('ielts', i, ['Reading'])
    + kindGroups('ielts', i, ['Reading · Matching headings','Reading · Matching information','Reading · Yes/No/Not Given','Reading · Summary completion','Reading · Sentence completion']);
  const skillTabs = `<div class="tabs exam-skill-tabs" role="tablist"><button role="tab" class="${examSkill === 'listen' ? 'on' : ''}" onclick="setExamSkill('listen')">${jjIcon('listen', 18)} Listening</button><button role="tab" class="${examSkill === 'read' ? 'on' : ''}" onclick="setExamSkill('read')">${jjIcon('read', 18)} Reading</button></div>`;
  const toeicCard = `<section class="card exam-card">
      <div class="exam-card-head"><h2>TOEIC</h2>${best(S.examBest.toeic)}</div>
      <div class="exam-stats"><span><b>${t.length}</b> câu soạn sẵn</span><span><b>7</b> Part</span><span><b>100</b> câu thi thử</span><span><b>60</b> phút</span></div>
      ${skillTabs}
      ${examSkill === 'read' ? toeicRead : toeicListen}
      <button class="btn exam-mock" onclick="startMockExam('toeic')">⏱ Thi thử TOEIC · 100 câu / 60 phút (rút gọn 1/2 đề thật 200 câu)</button>
    </section>`;
  const writing = D.exam.writing || [];
  const speaking = D.exam.speaking || [];
  const ieltsSkillTabs = `<div class="tabs exam-skill-tabs" role="tablist"><button role="tab" class="${examSkill === 'listen' ? 'on' : ''}" onclick="setExamSkill('listen')">${jjIcon('listen', 18)} Listening</button><button role="tab" class="${examSkill === 'read' ? 'on' : ''}" onclick="setExamSkill('read')">${jjIcon('read', 18)} Reading</button><button role="tab" class="${examSkill === 'write' ? 'on' : ''}" onclick="setExamSkill('write')">${jjIcon('write', 18)} Writing</button><button role="tab" class="${examSkill === 'speak' ? 'on' : ''}" onclick="setExamSkill('speak')">${jjIcon('speak', 18)} Speaking</button></div>`;
  const writingPanel = `<div class="exam-writing">
    <div class="mut" id="essayPrompt">Chọn một đề bên dưới rồi viết bài của bạn (Task 1 tối thiểu 150 từ, Task 2 tối thiểu 250 từ), sau đó chấm sơ bộ theo tiêu chí.</div>
    <div class="tabs">${writing.map((w, wi) => `<button onclick="pickWriting(${wi})">${esc(w.task)} · ${esc(w.type)}</button>`).join('')}</div>
    <div id="essayGuide"></div>
    <textarea id="essayBox" name="jj-essay" rows="7" placeholder="Viết bài tiếng Anh của bạn tại đây..." autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="enter" data-form-type="other"></textarea>
    <button class="btn blue small" style="margin-top:12px" onclick="checkEssay()">Chấm sơ bộ bài viết</button>
    <div id="essayResult"></div>
  </div>`;
  const speakingPanel = `<div class="exam-speaking"><div class="exam-speaking-grid">
    ${speaking.map((sp, si) => `<div class="exam-sp-item">
      <span class="pill blue">${esc(sp.part)}</span>
      <div class="exam-sp-q"><b>${esc(sp.q)}</b></div>
      <div class="exam-sp-btns">
        <button class="speak-btn" onclick="speak(D.exam.speaking[${si}].q)">${jjIcon('volume', 18)} Nghe câu hỏi</button>
        <button class="speak-btn" onclick="speak(D.exam.speaking[${si}].sample)">${jjIcon('volume', 18)} Nghe bài mẫu</button>
      </div>
      <details><summary>Xem câu trả lời mẫu</summary>
      <div class="passage">${esc(sp.sample)}</div></details>
    </div>`).join('')}
  </div></div>`;
  const ieltsPanel = examSkill === 'read' ? iOther
    : examSkill === 'write' ? group(jjIcon('write', 20) + ' Writing · Task 1–2 · ' + writing.length + ' đề', '') + writingPanel
    : examSkill === 'speak' ? group(jjIcon('speak', 20) + ' Speaking · Part 1–3 · ' + speaking.length + ' câu hỏi', '') + speakingPanel
    : iListen;
  const ieltsCard = `<section class="card exam-card">
      <div class="exam-card-head"><h2>IELTS</h2>${best(S.examBest.ielts)}</div>
      <div class="exam-stats"><span><b>${i.filter(q => q.part.startsWith('Listening')).length}</b> Listening</span><span><b>${cnt(i,'Reading')}</b> Reading</span><span><b>${writing.length}</b> đề Writing</span><span><b>${speaking.length}</b> Speaking</span></div>
      ${ieltsSkillTabs}
      ${ieltsPanel}
      <button class="btn exam-mock" onclick="startMockExam('ielts')">⏱ Thi thử IELTS · 80 câu / 120 phút (Listening 40 + Reading 40 như đề thật)</button>
    </section>`;
  return `<div class="card exam-hero"><h2>${jjIcon('exam', 26)} Luyện thi chứng chỉ</h2>
  <div class="tabs exam-tabs" role="tablist">
    <button role="tab" class="${examTab === 'toeic' ? 'on' : ''}" onclick="setExamTab('toeic')">TOEIC</button>
    <button role="tab" class="${examTab === 'ielts' ? 'on' : ''}" onclick="setExamTab('ielts')">IELTS</button>
  </div>
</div>
  ${examTab === 'ielts' ? ieltsCard : toeicCard}`;
}
window.pickWriting = function (wi) {
  const w = (D.exam.writing || [])[wi]; if (!w) return;
  $('#essayPrompt').innerHTML = `<b>${esc(w.task)} · ${esc(w.type)}</b><br>${esc(w.prompt)}`;
  $('#essayGuide').innerHTML = `<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700;color:var(--navy2)">Dàn ý gợi ý</summary>
    <div class="passage">${(w.outline || []).map(o => '• ' + esc(o)).join('<br>')}</div></details>
    <details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700;color:var(--navy2)">Bài mẫu</summary>
    <div class="passage">${esc(w.sample)}</div></details>`;
  const box = $('#essayBox'); if (box && window.matchMedia('(pointer:fine)').matches) box.focus();
};
function examToQuiz(qs) {
  // Xao tron vi tri lua chon moi lan vao de (ngan hang goc xep dap an xoay vong
  // 0-1-2-3 gan nhu deu, de doan theo thu tu) va anh xa lai chi so dap an dung.
  const base = Date.now() % 100000;
  return qs.map((q, i) => {
    const fixed = !q.opts || /Yes\/No|Matching information|Tranh mô tả|Map\/Diagram/.test(q.kind || '');
    const order = fixed ? (q.opts || []).map((_, oi) => oi) : shuffle(q.opts.map((_, oi) => oi), base + i * 17 + 3);
    return { type: q.part, skill: q.skill, kind: q.kind, q: q.q, audio: q.audio, passage: q.passage, visual: q.visual,
      opts: q.opts ? order.map(oi => q.opts[oi]) : undefined, ans: q.opts ? order.indexOf(q.ans) : undefined,
      accept: q.accept, why: q.why,
      fix: 'Đọc kỹ giải thích, ghi lại dạng bẫy của câu này để tránh lần sau.' };
  });
}
window.startExamSet = function (kind, part, setIdx) {
  const all = D.exam[kind].filter(q => q.part === part);
  const si = Number.isInteger(setIdx) ? setIdx : 0;
  const qs = all.slice(si * 10, si * 10 + 10);
  startQuiz({ title: (kind === 'toeic' ? 'TOEIC ' : 'IELTS ') + part + ' · Đề ' + (si + 1), subtitle: 'Luyện theo bộ đề · chấm ngay + giải thích', questions: examToQuiz(qs), backTo: 'exam', retry: `startExamSet('${kind}','${part}',${si})` });
};
window.startExamKind = function (kind, kindLabel, setIdx) {
  const all = D.exam[kind].filter(q => q.kind === kindLabel);
  const si = Number.isInteger(setIdx) ? setIdx : 0;
  const qs = all.slice(si * 10, si * 10 + 10);
  startQuiz({ title: (kind === 'toeic' ? 'TOEIC ' : 'IELTS ') + kindLabel + ' · Đề ' + (si + 1), subtitle: 'Luyện theo dạng bài chuẩn · chấm ngay + giải thích', questions: examToQuiz(qs), backTo: 'exam', retry: `startExamKind('${kind}','${kindLabel}',${si})` });
};
window.startMockExam = function (kind) {
  let qs = [];
  let minutes = 60;
  if (kind === 'toeic') {
    const plan = { 'Part 1': 6, 'Part 2': 13, 'Part 3': 20, 'Part 4': 11, 'Part 5': 15, 'Part 6': 8, 'Part 7': 27 };
    const kindQuota = { 'Part 1 · Tranh mô tả': 3, 'Part 3 · Biểu đồ/bảng': 4, 'Part 4 · Biểu đồ/bảng': 3, 'Part 7 · Đoạn kép/ba': 9 };
    const seed0 = Date.now() % 100000;
    Object.keys(plan).forEach(part => {
      const pool = D.exam.toeic.filter(q => q.part === part);
      let picked = [];
      Object.keys(kindQuota).filter(k => k.startsWith(part)).forEach(k => {
        picked = picked.concat(shuffle(pool.filter(q => q.kind === k), seed0 + k.length).slice(0, kindQuota[k]));
      });
      const rest = shuffle(pool.filter(q => !picked.includes(q)), seed0 + part.length);
      qs = qs.concat(picked.concat(rest).slice(0, plan[part]));
    });
    minutes = 60;
  } else {
    const listening = D.exam.ielts.filter(q => q.part.startsWith('Listening'));
    const reading = D.exam.ielts.filter(q => q.part === 'Reading');
    const seed1 = Date.now() % 100000;
    const pickQuota = (pool, quotas, total) => {
      let picked = [];
      Object.keys(quotas).forEach(k => { picked = picked.concat(shuffle(pool.filter(q => q.kind === k), seed1 + k.length).slice(0, quotas[k])); });
      return picked.concat(shuffle(pool.filter(q => !picked.includes(q)), seed1 + total)).slice(0, total);
    };
    qs = pickQuota(listening, { 'Listening · Form/Table/Flow-chart completion': 10, 'Listening · Map/Diagram labelling': 8 }, 40)
      .concat(pickQuota(reading, { 'Reading · Matching headings': 6, 'Reading · Matching information': 6, 'Reading · Yes/No/Not Given': 8, 'Reading · Summary completion': 6, 'Reading · Sentence completion': 6 }, 40));
    minutes = 120;
  }
  startQuiz({
    title: kind === 'toeic' ? 'Thi thử TOEIC' : 'Thi thử IELTS',
    subtitle: `${qs.length} câu · ${minutes} phút · bấm giờ như thi thật · nộp bài xong mới chấm và sửa toàn bộ`,
    questions: examToQuiz(qs), timeLimit: minutes * 60, deferGrade: true, backTo: 'exam', retry: `startMockExam('${kind}')`,
    onFinish: pct => {
      S.examBest[kind] = Math.max(S.examBest[kind] || 0, pct);
      S.examHistory = (S.examHistory || []).concat({ kind, pct, at: Date.now() }).slice(-50);
      const conv = kind === 'toeic'
        ? `Quy đổi tham khảo: ${pct}% ≈ <b>${Math.round(10 + pct / 100 * 980 / 5) * 5} điểm TOEIC</b> (thang 10–990, chỉ tham khảo vì đề rút gọn).`
        : `Quy đổi tham khảo: ${pct}% ≈ <b>Band ${(Math.round((3 + pct / 100 * 6) * 2) / 2).toFixed(1)} IELTS</b> (chỉ tham khảo vì đề rút gọn).`;
      return `<b class="t">Kết quả thi thử: ${pct}%</b><div class="why">${conv}</div>`;
    }
  });
};
window.checkEssay = function () {
  const text = ($('#essayBox') || {}).value || '';
  const words = text.trim().split(/\s+/).filter(Boolean);
  const linking = ['firstly', 'secondly', 'however', 'moreover', 'in conclusion', 'for example', 'on the other hand', 'therefore'];
  const used = linking.filter(x => text.toLowerCase().includes(x));
  const paras = text.split(/\n\s*\n/).filter(x => x.trim()).length;
  let score = 0; const notes = [];
  if (words.length >= 250) { score += 3; notes.push('Đủ độ dài 250+ từ ✓'); } else if (words.length >= 150) { score += 2; notes.push(`Mới ${words.length} từ — thi thật cần tối thiểu 250 từ.`); } else notes.push(`Mới ${words.length} từ — quá ngắn, cần 250+ từ.`);
  if (paras >= 4) { score += 2; notes.push('Bố cục 4+ đoạn rõ ràng ✓'); } else notes.push('Nên chia 4 đoạn: mở bài, 2 thân bài, kết bài.');
  if (used.length >= 3) { score += 2; notes.push('Dùng từ nối tốt: ' + used.join(', ') + ' ✓'); } else notes.push('Thêm từ nối: Firstly, However, For example, In conclusion.');
  if (/in conclusion/i.test(text)) { score += 1; notes.push('Có kết bài ✓'); } else notes.push('Thiếu đoạn kết (In conclusion...).');
  if (/for example/i.test(text)) { score += 1; notes.push('Có ví dụ minh họa ✓'); } else notes.push('Thêm ví dụ cụ thể (For example...).');
  if (words.length && new Set(words.map(w => w.toLowerCase())).size / words.length > 0.45) { score += 1; notes.push('Vốn từ đa dạng ✓'); }
  recordSkill('Viết', score >= 6); touch(); save();
  $('#essayResult').innerHTML = `<div class="feedback ${score >= 6 ? 'ok' : 'bad'}"><b class="t">Chấm sơ bộ: ${score}/10</b>
    <div class="why">${notes.map(n => '• ' + esc(n)).join('<br>')}</div>
    <div class="fix">🛠 Đây là chấm tự động theo tiêu chí hình thức. Muốn chấm sâu nội dung/ngữ pháp, gửi bài cho Muse trong chat để được sửa từng câu.</div></div>`;
};

/* ---------- Luyen noi ---------- */
let speakIdx = 0;
function viewSpeak() {
  const phrases = [];
  D.lessons.forEach(l => l.p.forEach(p => phrases.push({ en: p[0], vi: p[1], lv: l.lv })));
  const p = phrases[speakIdx % phrases.length];
  return topbar() + `<div class="card" style="text-align:center"><h2>${jjIcon('speak', 26)} Luyện nói theo mẫu</h2>
    <span class="pill blue">${esc(p.lv)}</span>
    <div style="font-size:26px;font-weight:800;color:var(--navy);margin:16px 0 6px">${esc(p.en)}</div>
    <div class="mut">${esc(p.vi)}</div>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
      <button class="btn blue small" onclick="speak('${esc(p.en).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe mẫu</button>
      <button class="btn ghost small" onclick="speak('${esc(p.en).replace(/'/g, "\\'")}',true)">🐢 Nghe chậm</button>
      <button class="btn small" onclick="recordSpeak('${esc(p.en).replace(/'/g, "\\'")}')">${jjIcon('speak', 18)} Đọc theo bằng micro</button>
      <button class="btn ghost small" onclick="speakIdx++;render()">Câu tiếp theo →</button>
    </div>
    <div id="speakResult" style="margin-top:16px"></div>
  </div>`;
}
window.recordSpeak = function (target) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const box = $('#speakResult');
  if (!SR) { box.innerHTML = '<div class="feedback bad"><b class="t">Trình duyệt chưa hỗ trợ nhận diện giọng nói.</b><div class="why">Hãy nghe mẫu, đọc to theo và tự chấm: giống trên 80% là đạt.</div></div>'; return; }
  const rec = new SR();
  rec.lang = S.settings.voice === 'uk' ? 'en-GB' : 'en-US';
  box.innerHTML = '<div class="feedback ok">🎙️ Đang nghe… hãy đọc câu mẫu.</div>';
  rec.onresult = e => {
    const said = e.results[0][0].transcript;
    const tw = norm(target).split(' '), sw = norm(said).split(' ');
    const hit = tw.filter(w => sw.includes(w)).length;
    const pct = Math.round(hit / tw.length * 100);
    recordSkill('Nói', pct >= 70); touch(); save();
    box.innerHTML = `<div class="feedback ${pct >= 70 ? 'ok' : 'bad'}"><b class="t">${pct >= 70 ? '✅ Tốt!' : '❌ Chưa khớp'} Mức khớp ${pct}%</b>
      <div class="why">Bạn đọc: “${esc(said)}”<br>Câu mẫu: “${esc(target)}”</div>
      ${pct < 70 ? '<div class="fix">🛠 Nghe chậm lại, đọc từng cụm ngắn rồi ghép cả câu.</div>' : ''}</div>`;
  };
  rec.onerror = () => { box.innerHTML = '<div class="feedback bad"><b class="t">Không nghe được.</b><div class="why">Kiểm tra quyền micro rồi thử lại.</div></div>'; };
  rec.start();
};


/* ---------- Thong ke tai khoan ---------- */
function viewStats() {
  if (!currentUser) {
    return topbar() + `<div class="card" style="text-align:center;padding:38px 22px">
      <div style="display:flex;justify-content:center;margin-bottom:14px">${logoSvg(72)}</div>
      <h2>Thống kê tài khoản</h2>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button class="btn" onclick="openAuth()">Đăng nhập</button>
      </div></div>`;
  }
  const words = allWords();
  const st = wordStats();
  const doneLessons = Object.values(S.lessons).filter(r => r.done).length;
  const cur = currentLesson();
  const totalPct = D.lessons.length ? Math.round(doneLessons / D.lessons.length * 100) : 0;
  const activeDays = Object.keys(S.activity || {}).length;
  const totalActs = Object.values(S.activity || {}).reduce((a, b) => a + b, 0);
  // Lo trinh tung cap
  const levelRows = D.levels.map(lv => {
    const items = lessonsOf(lv.id);
    const recs = items.map(({ i }) => S.lessons[lessonId(lv.id, i)] || {});
    const done = recs.filter(r => r.done).length;
    const bests = recs.map(r => r.best).filter(v => v != null);
    const avg = bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : null;
    const test = S.levelTests[lv.id] || {};
    const state = levelPassed(lv.id) ? ['✓ Đã đậu test cấp', 'ok'] : levelState(lv.id) === 'open' ? ['Đang học', 'blue']
      : levelState(lv.id) === 'ready' ? ['Sẵn sàng test mở khóa', 'gold'] : [jjIcon('lock', 14) + ' Đang khóa', 'grey'];
    const pct = items.length ? Math.round(done / items.length * 100) : 0;
    return `<div class="stat-card${state[1] === 'grey' ? ' locked' : ''}">
      <div class="stat-card-top"><span class="stat-lv">${esc(lv.id)}</span><span class="pill ${state[1]}">${state[0]}</span></div>
      <div class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></div>
      <div class="stat-meta"><span><strong>${done}/${items.length}</strong> bài đã học</span>${avg != null ? `<span>Điểm TB <strong>${avg}%</strong></span>` : ''}${test.best != null ? `<span>Test cấp <strong>${test.best}%</strong></span>` : ''}</div>
    </div>`;
  }).join('');
  // Tu theo cap
  const wordRows = BANK_LEVELS.map(lv => {
    const ws = words.filter(w => w.lv === lv);
    const c = { mastered: 0, learning: 0, review: 0, new: 0 };
    ws.forEach(w => c[wordStatus(w)]++);
    const pct = ws.length ? Math.round(c.mastered / ws.length * 100) : 0;
    return `<div class="stat-card">
      <div class="stat-card-top"><span class="stat-lv">Kho ${lv}</span><span class="pill blue">${ws.length.toLocaleString('vi')} từ</span></div>
      <div class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></div>
      <div class="stat-meta"><span>Đã thuộc <strong>${c.mastered.toLocaleString('vi')}</strong></span><span>Đang học <strong>${c.learning.toLocaleString('vi')}</strong></span><span>Cần ôn <strong>${c.review.toLocaleString('vi')}</strong></span></div>
    </div>`;
  }).join('');
  // Tu theo chu de (chi chu de da bat dau)
  const topicRows = D.topics.map(t => {
    const ws = topicWords(t);
    const mastered = ws.filter(w => wordStatus(w) === 'mastered').length;
    const started = ws.filter(w => wordStatus(w) !== 'new').length;
    return { t, total: ws.length, mastered, started };
  }).filter(x => x.started > 0).sort((a, b) => b.mastered - a.mastered).slice(0, 10)
    .map(x => {
      const pct = x.total ? Math.round(x.mastered / x.total * 100) : 0;
      return `<div class="stat-card">
        <div class="stat-card-top"><span class="stat-topic">${topicIcon(x.t, 26)}<b>${esc(x.t.name)}</b></span><span class="pill blue">${x.total.toLocaleString('vi')} từ</span></div>
        <div class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></div>
        <div class="stat-meta"><span>Đã thuộc <strong>${x.mastered.toLocaleString('vi')}/${x.total.toLocaleString('vi')}</strong></span></div>
      </div>`;
    }).join('');
  // Lich hoc 14 ngay
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ key, label: d.getDate() + '/' + (d.getMonth() + 1), n: (S.activity || {})[key] || 0, today: i === 0 });
  }
  const maxAct = Math.max(1, ...days.map(d => d.n));
  const chart = days.map(d => `<div class="act-col" title="${d.label}: ${d.n} lượt học">
      <div class="act-bar${d.today ? ' today' : ''}" style="height:${Math.max(3, Math.round(d.n / maxAct * 82))}%"></div>
      <div class="act-day">${d.label}</div></div>`).join('');
  // Thi thu
  const hist = (S.examHistory || []).slice().reverse();
  const histRows = hist.length ? hist.slice(0, 10).map(h => {
    const d = new Date(h.at);
    const when = d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return `<div class="stat-row"><span class="nm">${h.kind === 'toeic' ? 'TOEIC' : 'IELTS'}</span>
      <span class="bar"><span class="progress"><i style="width:${h.pct}%"></i></span></span>
      <span class="num">${h.pct}% · ${when}</span></div>`;
  }).join('') : '<div class="mut" style="padding:8px 0">Chưa có lần thi thử nào.</div>';
  const bars = skillTiles();
  return topbar() + `
  <div class="hero"><h2>Thống kê của ${esc(currentUser.displayName)}</h2>
    <p style="margin:8px 0 0"><button class="btn ghost small" onclick="pickAvatar()">Đổi ảnh đại diện</button></p>
    <p>${cur ? `Đang học cấp <b style="color:#fff">${esc(cur.lv)}</b> · bài tiếp theo: <b style="color:#fff">${esc(cur.lesson.t)}</b>` : 'Đã hoàn thành toàn bộ lộ trình.'}</p>
    <div class="hero-stats"><span>${icon('flame', 18)} Chuỗi ${streak()} ngày</span><span>${icon('check', 18)} ${doneLessons}/${D.lessons.length} bài (${totalPct}%)</span><span>${icon('clock', 18)} Mục tiêu ${S.settings.minutes} phút/ngày</span></div>
  </div>
  <div class="card stats-overview">
    <div class="ring-wrap"><div class="ring" style="--pct:${totalPct}"><div class="ring-in"><div class="ring-num">${totalPct}%</div><div class="ring-lbl">Hoàn thành<br>lộ trình</div></div></div>
    <div class="mut" style="text-align:center">${doneLessons}/${D.lessons.length} bài đã học</div></div>
    <div class="stats-grid stats-overview-grid">
      <div class="stat-box"><div class="big">${icon('flame', 24)} ${streak()}</div><div class="lbl">Chuỗi ngày học<br>${activeDays} ngày đã học</div></div>
      <div class="stat-box"><div class="big">${icon('check', 24)} ${doneLessons}</div><div class="lbl">Bài đã học<br>/ ${D.lessons.length} bài</div></div>
      <div class="stat-box"><div class="big">${st.mastered.toLocaleString('vi')}</div><div class="lbl">Từ đã thuộc<br>/ ${st.total.toLocaleString('vi')} từ</div></div>
      <div class="stat-box"><div class="big">${st.learning.toLocaleString('vi')}</div><div class="lbl">Từ đang học<br>trong lịch ôn SRS</div></div>
      <div class="stat-box"><div class="big">${st.review.toLocaleString('vi')}</div><div class="lbl">Từ cần ôn<br>đến hạn hôm nay</div></div>
      <div class="stat-box"><div class="big">${totalActs.toLocaleString('vi')}</div><div class="lbl">Lượt học<br>từ trước tới nay</div></div>
    </div>
  </div>
  <div class="card" style="margin-top:18px"><h2>${jjIcon('roadmap', 26)} Lộ trình đã học</h2><div class="topics stat-grid" style="margin-top:14px">${levelRows}</div></div>
  <div class="card" style="margin-top:18px"><h2>📚 Từ vựng theo cấp</h2><div class="topics stat-grid" style="margin-top:14px">${wordRows}</div></div>
  ${topicRows ? `<div class="card" style="margin-top:18px"><h2>🗂️ Từ vựng theo chủ đề</h2><div class="topics stat-grid" style="margin-top:14px">${topicRows}</div></div>` : ''}
  <div class="stats-two">
  <div class="card"><h2>📅 Lịch học 14 ngày gần đây</h2><div class="act-chart">${chart}</div></div>
  <div class="card"><h2>${icon('stats', 24)} 6 kỹ năng</h2>${bars}</div>
  </div>
  <div class="card" style="margin-top:18px"><h2>${jjIcon('exam', 26)} Thi thử TOEIC / IELTS</h2>
    <div class="stats-grid" style="margin:8px 0 4px">
      <div class="stat-box"><div class="big">${S.examBest.toeic != null ? S.examBest.toeic + '%' : '—'}</div><div class="lbl">Điểm tốt nhất TOEIC</div></div>
      <div class="stat-box"><div class="big">${S.examBest.ielts != null ? S.examBest.ielts + '%' : '—'}</div><div class="lbl">Điểm tốt nhất IELTS</div></div>
      <div class="stat-box"><div class="big">${hist.length}</div><div class="lbl">Lần thi thử</div></div>
    </div>${histRows}</div>`;
}

/* ---------- Cai dat ---------- */
function viewSettings() {
  const goals = [['giaotiep', '🗣️ Giao tiếp thành thạo'], ['toeic', '🎯 Thi TOEIC'], ['ielts', '🎓 Thi IELTS'], ['congviec', '💼 Phục vụ công việc']];
  return topbar() + `<div class="card"><h2>⚙️ Cài đặt học tập</h2>
    <div class="setrow"><div><b>Mục tiêu học</b><div class="mut">Chọn nhiều mục cùng lúc</div></div>
      <div class="seg">${goals.map(([id, name]) => `<button class="${S.settings.goals.includes(id) ? 'on' : ''}" onclick="toggleGoal('${id}')">${name}</button>`).join('')}</div></div>
    <div class="setrow"><div><b>Thời gian học mỗi ngày</b><div class="mut">Quyết định độ dài bài làm tổng hợp</div></div>
      <div class="seg">${[15, 25, 40, 60].map(m => `<button class="${S.settings.minutes === m ? 'on' : ''}" onclick="setMinutes(${m})">${m} phút</button>`).join('')}</div></div>
    <div class="setrow"><div><b>Giọng đọc mẫu</b><div class="mut">Áp dụng mọi nút nghe và luyện nói</div></div>
      <div class="seg">
        <button class="${S.settings.voice === 'us' ? 'on' : ''}" onclick="setVoice('us')">🇺🇸 Giọng Mỹ</button>
        <button class="${S.settings.voice === 'uk' ? 'on' : ''}" onclick="setVoice('uk')">🇬🇧 Giọng Anh</button>
        <button onclick="speak('Hello, let us learn English together.')">${jjIcon('volume', 18)} Nghe thử</button>
      </div></div>
    <div class="setrow"><div><b>Tiến độ</b><div class="mut">Đã học ${Object.values(S.lessons).filter(r => r.done).length}/${D.lessons.length} bài · chuỗi ${streak()} ngày</div></div></div>
  </div>`;
}
window.toggleGoal = function (id) {
  const g = S.settings.goals;
  S.settings.goals = g.includes(id) ? g.filter(x => x !== id) : g.concat(id);
  save(); render();
};
window.setMinutes = function (m) { S.settings.minutes = m; save(); render(); };
window.setVoice = function (v) { S.settings.voice = v; save(); render(); };


/* ---------- Ban phim dien thoai: an thanh dieu huong duoi khi dang nhap lieu ---------- */
(function initKeyboardWatch() {
  const isField = el => !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) &&
    !/^(checkbox|radio|file|button|submit|hidden)$/.test(el.type || '');
  let blurTimer = null;
  const setOpen = open => document.body.classList.toggle('kb-open', !!open);
  document.addEventListener('focusin', e => {
    if (!isField(e.target)) return;
    clearTimeout(blurTimer);
    setOpen(true);
    if (window.innerWidth <= 820) {
      const el = e.target;
      setTimeout(() => {
        const vv = window.visualViewport;
        const viewH = vv ? vv.height : window.innerHeight;
        const r = el.getBoundingClientRect();
        if (r.bottom > viewH - 12 || r.top < 64) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 320);
    }
  });
  document.addEventListener('focusout', e => {
    if (!isField(e.target)) return;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => { if (!isField(document.activeElement)) setOpen(false); }, 90);
  });
  let lastInnerH = window.innerHeight;
  window.addEventListener('resize', () => {
    const shrunk = lastInnerH - window.innerHeight;
    lastInnerH = window.innerHeight;
    const ae = document.activeElement;
    if (shrunk > 120 && isField(ae)) {
      setOpen(true);
      setTimeout(() => ae.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
    }
  });
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const onVv = () => {
      document.documentElement.style.setProperty('--vvh', vv.height + 'px');
      const kbH = window.innerHeight - vv.height - vv.offsetTop;
      if (kbH > 120) {
        setOpen(true);
        const ae = document.activeElement;
        if (isField(ae)) {
          const over = ae.getBoundingClientRect().bottom - (vv.offsetTop + vv.height - 16);
          if (over > 0) window.scrollBy(0, over);
        }
      }
      else if (!isField(document.activeElement)) setOpen(false);
    };
    vv.addEventListener('resize', onVv);
    vv.addEventListener('scroll', onVv);
    onVv();
  }
})();


/* ---------- Tu tai lai khi co ban moi sau deploy (28/12/2026) ---------- */
(function initVersionWatch() {
  let knownVersion = null;
  let pendingVersion = null;
  let checking = false;
  function isBusy() {
    if (typeof quiz !== 'undefined' && quiz) return true;
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && String(ae.value || '').trim()) return true;
    if (document.querySelector('.modal-back')) return true;
    return false;
  }
  /* Khong hien toast/nut nao (29/12/2026): co ban moi thi tu tai lai
     lang le khi ranh; dang thi/go/mo hop thoai thi hoan, thu lai moi
     5 giay va khi chuyen man hinh, xong viec la tu tai lai. */
  function tryReloadPending() {
    if (!pendingVersion || isBusy()) return;
    let already = '';
    try { already = sessionStorage.getItem('jj-reloaded-version') || ''; } catch (e) {}
    if (already === pendingVersion) { pendingVersion = null; return; }
    try { sessionStorage.setItem('jj-reloaded-version', pendingVersion); } catch (e) {}
    location.reload();
  }
  function onNewVersion(v) {
    pendingVersion = v;
    tryReloadPending();
  }
  function check() {
    if (checking || document.hidden) return;
    checking = true;
    fetch('/api/en/version', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!j || !j.version) return;
        if (knownVersion === null) { knownVersion = j.version; return; }
        if (j.version !== knownVersion && j.version !== pendingVersion) onNewVersion(j.version);
      })
      .catch(() => {})
      .finally(() => { checking = false; });
  }
  check();
  setInterval(check, 60000);
  setInterval(tryReloadPending, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); tryReloadPending(); } });
  window.addEventListener('focus', () => { check(); tryReloadPending(); });
  window.addEventListener('hashchange', () => setTimeout(tryReloadPending, 300));
})();

/* ---------- Khoi dong ---------- */
loadState().then(() => {
  const authmsg = new URLSearchParams(location.search).get('authmsg');
  if (authmsg) { try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} }
  const route = location.hash.replace(/^#\/?/, '');
  if (route) applyRoute(route);
  else { try { history.replaceState({ route: 'home' }, '', '#/home'); } catch (e) {} currentRoute = 'home'; render(); }
  if (authmsg === 'google-ok' && currentUser) {
    try { sessionStorage.removeItem('hta-guest-session'); } catch (e) {}
  } else if (authmsg === 'google-unconfigured') {
    openAuth();
    showAuthError('Đăng nhập bằng Google chưa được bật trên trang này. Cần cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên Render.');
  } else if (authmsg === 'google-error') {
    openAuth();
    showAuthError('Đăng nhập bằng Google chưa thành công, hãy thử lại.');
  }
});
