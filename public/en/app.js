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
  units: {},          // "1": {best, attempts, done, sections:{}}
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
  return c(st.lessons) + c(st.units) + c(st.levelTests) + c(st.srs) + c(st.topicKnown) + c(st.activity) + c(st.examBest) > 0;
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
      u.rate = typeof slow === 'number' ? slow : slow ? 0.62 : 0.92;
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
  ['home', 'home', 'Trang chủ'], ['roadmap', 'roadmap', 'Lộ trình'], ['units', 'grammar', 'Unit ngữ pháp'], ['vocab', 'vocab', 'Từ vựng chủ đề'],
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
    if (['home', 'roadmap', 'units', 'vocab', 'verbs', 'exam', 'review', 'stats', 'speak', 'settings'].includes(head)) {
      view = head; render(); window.scrollTo(0, 0);
    } else if (head === 'level' && parts[1] && levelIndex(decodeURIComponent(parts[1])) >= 0) {
      view = 'roadmap'; render(); openLevel(decodeURIComponent(parts[1])); window.scrollTo(0, 0);
    } else if (head === 'lesson' && parts[1] != null && parts[2] != null
        && levelIndex(decodeURIComponent(parts[1])) >= 0
        && Number.isInteger(Number(parts[2])) && Number(parts[2]) >= 0
        && Number(parts[2]) < lessonsOf(decodeURIComponent(parts[1])).length) {
      view = 'roadmap'; openLesson(decodeURIComponent(parts[1]), Number(parts[2]));
    } else if (head === 'unit' && parts[1] && unitByNo(Number(parts[1]))) {
      view = 'units'; openUnit(Number(parts[1]), parts[2] || 'grammar', true);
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
  else if (view === 'units') m.innerHTML = viewUnits();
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
  const w = allWords().find(x => x.key === key); if (!w || !$('#searchResult')) return;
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
  <p>${cur ? `Bài tiếp theo: <b style="color:#fff">${esc(cur.lesson.t)}</b>` : readyLv ? `Bạn đã học hết cấp ${readyPrev}. Làm <b style="color:#fff">bài test tổng hợp 30 câu</b> để mở khóa cấp ${readyLv.id}.` : 'Bạn đã hoàn thành toàn bộ lộ trình. Tuyệt vời!'}</p>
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
  return `<div class="card"><h2>${jjIcon('roadmap', 26)} Lộ trình đầy đủ A1 → C2</h2>
    <div class="unit-banner"><div><b>${jjIcon('grammar', 22)} Lộ trình Unit ngữ pháp 1–30</b><div class="mut">Mỗi Unit: Grammar · Listening and speaking · Reading · Writing</div></div><button class="btn blue small" onclick="go('units')">Vào học →</button></div></div>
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


/* ---------- Lo trinh Unit ngu phap 1-30 (29/12/2026) ---------- */
const UNITS_A=[
[1,"Cấu trúc câu trong tiếng Anh","S + V + (O) + (phụ ngữ)",
["Câu tiếng Anh cơ bản cần chủ ngữ (S) và động từ (V); tân ngữ (O) xuất hiện khi động từ cần đối tượng.","Trật tự thường là S-V-O, ví dụ I read books; không đảo tân ngữ lên trước động từ như tiếng Việt đôi khi vẫn hiểu được.","Phụ ngữ chỉ nơi chốn, thời gian thường đặt cuối câu: at school, every day, yesterday.","Câu hỏi đảo trợ động từ lên trước chủ ngữ: Do you like tea?; câu phủ định thêm not sau trợ động từ."],
[["Tri reads a book every evening.","Tri đọc một cuốn sách mỗi buổi tối."],["She is a kind teacher.","Cô ấy là một giáo viên tốt bụng."],["We live in a small city.","Chúng tôi sống trong một thành phố nhỏ."],["Do you speak English?","Bạn có nói tiếng Anh không?"]],
[["Alphabet and phonemic chart",[["A","How do you spell your name?","Bạn đánh vần tên mình thế nào?"],["B","T-R-I. It is Tri.","T-R-I. Đó là Tri."],["A","What sound is in the word cat?","Âm nào có trong từ cat?"],["B","It starts with the /k/ sound.","Nó bắt đầu bằng âm /k/."]],"How does B spell the name?",["T-R-I","T-I-R","R-T-I","T-R-E"],0,"B đánh vần T-R-I."],
["Numbers",[["A","What is your phone number?","Số điện thoại của bạn là gì?"],["B","It is zero nine zero, one two three.","Đó là 090, 123."],["A","How many students are here?","Có bao nhiêu học sinh ở đây?"],["B","There are twenty students.","Có hai mươi học sinh."]],"How many students are there?",["Twelve","Twenty","Two","Ten"],1,"B nói twenty, tức hai mươi."]],
["A Small Classroom","Tri studies in a small classroom near his home. Every morning, he opens his notebook and writes new English words. His teacher speaks slowly and uses clear examples. Tri listens carefully, repeats the sentences, and asks questions when he does not understand. After class, he reviews the lesson for fifteen minutes. He believes small steps every day can build strong language skills over time. He also writes one short paragraph about his day before going to bed.","Tri học trong một lớp học nhỏ gần nhà. Mỗi buổi sáng, anh mở vở và viết các từ tiếng Anh mới. Giáo viên nói chậm và dùng ví dụ rõ ràng. Tri lắng nghe cẩn thận, lặp lại các câu và đặt câu hỏi khi chưa hiểu. Sau giờ học, anh ôn bài mười lăm phút. Anh tin những bước nhỏ mỗi ngày có thể xây dựng kỹ năng ngôn ngữ vững chắc theo thời gian. Anh cũng viết một đoạn ngắn về ngày của mình trước khi đi ngủ.","What does Tri do after class?",["He sleeps immediately.","He reviews the lesson.","He buys a new phone.","He leaves the city."],1,"Bài đọc nói sau giờ học Tri ôn bài mười lăm phút."],
["Viết 2-3 câu giới thiệu bản thân, nơi ở và một thói quen học tập.","My name is Tri. I live in Kyoto and I study English every evening.","Tên tôi là Tri. Tôi sống ở Kyoto và học tiếng Anh mỗi buổi tối."],
[["She _____ a student.",["is","are","am","be"],0,"Chủ ngữ she đi với is. Câu đúng: She is a student. (Cô ấy là học sinh.)"],["I _____ English every day.",["studies","study","studying","studied yesterday"],1,"Chủ ngữ I dùng động từ nguyên mẫu study. Câu đúng: I study English every day. (Tôi học tiếng Anh mỗi ngày.)"],["_____ you like coffee?",["Does","Do","Is","Are"],1,"Câu hỏi với you dùng Do. Câu đúng: Do you like coffee? (Bạn có thích cà phê không?)"],["They _____ in Hanoi.",["lives","live","living","is live"],1,"Chủ ngữ số nhiều they đi với live. Câu đúng: They live in Hanoi. (Họ sống ở Hà Nội.)"],["He does not _____ football.",["plays","play","playing","played"],1,"Sau does not dùng động từ nguyên mẫu play. Câu đúng: He does not play football. (Anh ấy không chơi bóng đá.)"],["We _____ happy today.",["is","am","are","be"],2,"Chủ ngữ we đi với are. Câu đúng: We are happy today. (Hôm nay chúng tôi vui.)"]]],

[2,"Danh từ & đại từ","Danh từ đếm được / không đếm được; đại từ nhân xưng",
["Danh từ đếm được có số ít và số nhiều: a book, two books; đa số thêm -s hoặc -es.","Danh từ không đếm được như water, rice, information thường không thêm -s và dùng động từ số ít.","Đại từ chủ ngữ: I, you, he, she, it, we, they; đại từ tân ngữ: me, you, him, her, it, us, them.","Tính từ sở hữu đứng trước danh từ (my book), còn đại từ sở hữu đứng một mình (mine)."],
[["Tri has two notebooks.","Tri có hai cuốn vở."],["This water is cold.","Nước này lạnh."],["She gave him a pen.","Cô ấy đưa cho anh ấy một cây bút."],["Our house is near the river.","Nhà của chúng tôi gần sông."]],
[["Saying hello",[["A","Hello, I am Anna. Nice to meet you.","Xin chào, tôi là Anna. Rất vui được gặp bạn."],["B","Hi Anna, I am Tri. Nice to meet you too.","Chào Anna, tôi là Tri. Tôi cũng rất vui được gặp bạn."],["A","Where are you from?","Bạn đến từ đâu?"],["B","I am from Vietnam.","Tôi đến từ Việt Nam."]],"Where is Tri from?",["Japan","Vietnam","Korea","Thailand"],1,"Tri nói anh đến từ Việt Nam."],
["Goodbye",[["A","I have to go now. Goodbye!","Tôi phải đi bây giờ. Tạm biệt!"],["B","Goodbye. See you tomorrow.","Tạm biệt. Hẹn gặp bạn ngày mai."],["A","Have a nice evening.","Chúc bạn buổi tối vui vẻ."],["B","Thank you. You too.","Cảm ơn bạn. Bạn cũng vậy."]],"When will they meet again?",["Tonight","Tomorrow","Next year","Never"],1,"B nói hẹn gặp ngày mai."]],
["My Family Photo","In this photo, Tri stands beside his mother and his younger sister. His mother holds a small bag, and his sister smiles at the camera. Behind them, there is a green garden with many flowers. Tri likes this photo because everyone looks relaxed and happy. He keeps a copy on his desk and shows it to his friends when they ask about his family. The photo always reminds him of a warm and peaceful afternoon at home.","Trong bức ảnh này, Tri đứng cạnh mẹ và em gái. Mẹ anh cầm một chiếc túi nhỏ, còn em gái mỉm cười trước máy ảnh. Phía sau họ là khu vườn xanh với nhiều hoa. Tri thích bức ảnh này vì mọi người trông thoải mái và hạnh phúc. Anh giữ một bản trên bàn và cho bạn bè xem khi họ hỏi về gia đình anh. Bức ảnh luôn nhắc anh nhớ về một buổi chiều ấm áp và bình yên ở nhà.","Who is beside Tri in the photo?",["His father and brother","His mother and sister","His teacher and friend","His neighbours"],1,"Bài đọc nói Tri đứng cạnh mẹ và em gái."],
["Viết 2-3 câu về hai đồ vật của bạn và một thành viên trong gia đình.","I have a blue bag and two pens. My mother is kind and she cooks very well.","Tôi có một chiếc túi màu xanh và hai cây bút. Mẹ tôi tốt bụng và nấu ăn rất ngon."],
[["There are three _____ on the table.",["book","books","bookes","a book"],1,"Số ba cần danh từ số nhiều books. Câu đúng: There are three books on the table. (Có ba cuốn sách trên bàn.)"],["_____ is my sister.",["Her","She","Hers","Him"],1,"Đại từ chủ ngữ she đứng đầu câu. Câu đúng: She is my sister. (Cô ấy là chị/em gái của tôi.)"],["Please give _____ the key.",["I","me","my","mine"],1,"Sau động từ give dùng đại từ tân ngữ me. Câu đúng: Please give me the key. (Hãy đưa tôi chìa khóa.)"],["This bag is _____.",["my","me","mine","I"],2,"Đại từ sở hữu mine đứng một mình. Câu đúng: This bag is mine. (Chiếc túi này là của tôi.)"],["_____ information is useful.",["These","This","Those","Many"],1,"Information không đếm được, dùng this. Câu đúng: This information is useful. (Thông tin này hữu ích.)"],["The children are playing with _____ toys.",["their","them","theirs","they"],0,"Tính từ sở hữu their đứng trước toys. Câu đúng: The children are playing with their toys. (Bọn trẻ đang chơi với đồ chơi của chúng.)"]]],

[3,"Mạo từ","a/an + danh từ số ít; the + danh từ xác định; không mạo từ",
["Dùng a trước âm phụ âm và an trước âm nguyên âm: a book, an apple, an hour.","Dùng the khi người nghe biết rõ đối tượng nào, hoặc khi vật là duy nhất: the sun, the book on the table.","Không dùng mạo từ trước danh từ số nhiều/không đếm được nói chung: I like music; Dogs are friendly.","Không dùng a/an với danh từ không đếm được; dùng some hoặc lượng từ: some water, a glass of water."],
[["Tri bought an umbrella yesterday.","Tri đã mua một chiếc ô hôm qua."],["The sun rises in the east.","Mặt trời mọc ở phía đông."],["She is a doctor.","Cô ấy là bác sĩ."],["I drink water every morning.","Tôi uống nước mỗi buổi sáng."]],
[["Myself",[["A","Tell me about yourself.","Hãy kể về bản thân bạn."],["B","I am Tri. I am a worker in Japan.","Tôi là Tri. Tôi là công nhân ở Nhật Bản."],["A","What do you do in your free time?","Bạn làm gì lúc rảnh?"],["B","I study English and take photos.","Tôi học tiếng Anh và chụp ảnh."]],"What does Tri do in his free time?",["He only sleeps.","He studies English and takes photos.","He drives a bus.","He teaches music."],1,"Tri học tiếng Anh và chụp ảnh lúc rảnh."],
["Hobbies",[["A","What is your hobby?","Sở thích của bạn là gì?"],["B","I like playing the guitar.","Tôi thích chơi ghi-ta."],["A","How often do you practise?","Bạn luyện tập bao lâu một lần?"],["B","I practise three times a week.","Tôi luyện tập ba lần một tuần."]],"How often does B practise?",["Every day","Once a month","Three times a week","Never"],2,"B luyện tập ba lần một tuần."]],
["A New Umbrella","On a rainy afternoon, Tri went to a small shop near the station. He bought a blue umbrella because he did not want to get wet. The shopkeeper smiled and put the umbrella in a paper bag. When Tri walked outside, the rain became heavier, but he stayed dry. At home, he placed the umbrella by the door so he could find it easily the next morning. He was glad that he had made a wise choice at the shop.","Vào một buổi chiều mưa, Tri đến một cửa hàng nhỏ gần ga. Anh mua một chiếc ô màu xanh vì không muốn bị ướt. Chủ cửa hàng mỉm cười và đặt chiếc ô vào túi giấy. Khi Tri bước ra ngoài, mưa nặng hạt hơn nhưng anh vẫn khô ráo. Về nhà, anh đặt chiếc ô cạnh cửa để sáng hôm sau dễ tìm. Anh vui vì đã lựa chọn khôn ngoan ở cửa hàng.","Why did Tri buy an umbrella?",["He liked the colour only.","He did not want to get wet.","It was a gift for his friend.","The shop was closing."],1,"Tri mua ô vì không muốn bị ướt."],
["Viết 2-3 câu về một đồ vật bạn mua gần đây, dùng a/an và the.","I bought a notebook yesterday. The notebook has a green cover and many pages.","Tôi đã mua một cuốn vở hôm qua. Cuốn vở có bìa xanh và nhiều trang."],
[["She eats _____ apple every day.",["a","an","the apples","some apple"],1,"Apple bắt đầu bằng âm nguyên âm nên dùng an. Câu đúng: She eats an apple every day. (Cô ấy ăn một quả táo mỗi ngày.)"],["_____ moon is bright tonight.",["A","An","The","No article"],2,"Mặt trăng là duy nhất nên dùng the. Câu đúng: The moon is bright tonight. (Tối nay trăng sáng.)"],["He is _____ honest man.",["a","an","the man","some"],1,"Honest bắt đầu bằng âm nguyên âm /ɒ/ nên dùng an. Câu đúng: He is an honest man. (Anh ấy là người trung thực.)"],["I like _____ music.",["a","an","the a","no article"],3,"Music nói chung không dùng mạo từ. Câu đúng: I like music. (Tôi thích âm nhạc.)"],["Please close _____ door.",["a","an","the","some"],2,"Cửa được xác định trong ngữ cảnh nên dùng the. Câu đúng: Please close the door. (Hãy đóng cửa lại.)"],["She wants to be _____ engineer.",["a","an","the engineers","some"],1,"Engineer bắt đầu bằng âm nguyên âm nên dùng an. Câu đúng: She wants to be an engineer. (Cô ấy muốn trở thành kỹ sư.)"]]],

[4,"Lượng từ","some/any, much/many, a lot of, few/little, each/every",
["Many dùng với danh từ đếm được số nhiều; much dùng với danh từ không đếm được, thường trong câu hỏi/phủ định.","Some thường dùng trong câu khẳng định và lời mời; any dùng trong câu hỏi và phủ định.","A few = một ít (đếm được, nghĩa tích cực); few = rất ít; a little = một ít (không đếm được); little = rất ít.","Each nhấn mạnh từng cá thể, every nhấn mạnh toàn bộ nhóm; cả hai đi với danh từ số ít."],
[["Tri has a few close friends.","Tri có một vài người bạn thân."],["There is not much time left.","Không còn nhiều thời gian."],["Would you like some tea?","Bạn có muốn uống chút trà không?"],["Every student has a notebook.","Mỗi học sinh đều có một cuốn vở."]],
[["Price and money",[["A","How much is this shirt?","Chiếc áo này giá bao nhiêu?"],["B","It is two thousand yen.","Nó giá hai nghìn yên."],["A","That is a little expensive.","Hơi đắt một chút."],["B","But it is good quality.","Nhưng chất lượng của nó tốt."]],"How much is the shirt?",["Two hundred yen","Two thousand yen","Twenty thousand yen","Five thousand yen"],1,"Áo giá hai nghìn yên."],
["Shopping",[["A","Can I help you?","Tôi có thể giúp bạn không?"],["B","Yes, I am looking for a warm jacket.","Vâng, tôi đang tìm một chiếc áo khoác ấm."],["A","What size do you need?","Bạn cần cỡ nào?"],["B","Medium, please.","Cỡ trung bình, làm ơn."]],"What is B looking for?",["A pair of shoes","A warm jacket","A hat","A bag"],1,"B đang tìm áo khoác ấm."]],
["At the Market","Tri went to the market on Sunday morning to buy food for the week. He bought some rice, a few eggs, and many fresh vegetables. He did not buy much meat because it was expensive that day. The seller gave him a small discount, so Tri smiled and thanked her. At home, he put everything in the kitchen and planned simple, healthy meals for the next few days. Careful shopping helped him save money and avoid wasting good food.","Tri đi chợ sáng Chủ nhật để mua thực phẩm cho tuần. Anh mua một ít gạo, vài quả trứng và nhiều rau tươi. Anh không mua nhiều thịt vì hôm đó thịt đắt. Người bán giảm giá một chút nên Tri mỉm cười và cảm ơn bà. Về nhà, anh cất mọi thứ vào bếp và lên kế hoạch các bữa ăn đơn giản, lành mạnh cho vài ngày tới. Mua sắm cẩn thận giúp anh tiết kiệm tiền và tránh lãng phí thực phẩm ngon.","Why did Tri buy little meat?",["He forgot his money.","Meat was expensive.","He does not eat meat.","The market had no meat."],1,"Bài đọc nói thịt đắt hôm đó."],
["Viết 2-3 câu về đồ bạn mua ở chợ, dùng some, a few và many.","I bought some fruit and a few eggs. There were many people at the market.","Tôi đã mua một ít trái cây và vài quả trứng. Có nhiều người ở chợ."],
[["How _____ books do you have?",["much","many","little","a little"],1,"Books đếm được số nhiều nên dùng many. Câu đúng: How many books do you have? (Bạn có bao nhiêu cuốn sách?)"],["There is not _____ sugar in the jar.",["many","much","a few","each"],1,"Sugar không đếm được nên dùng much. Câu đúng: There is not much sugar in the jar. (Không có nhiều đường trong lọ.)"],["Would you like _____ coffee?",["any","some","many","few"],1,"Lời mời dùng some. Câu đúng: Would you like some coffee? (Bạn có muốn uống cà phê không?)"],["She has _____ friends, so she often feels lonely.",["a few","few","a little","much"],1,"Few nghĩa rất ít, hợp với cảm giác cô đơn. Câu đúng: She has few friends, so she often feels lonely. (Cô ấy có rất ít bạn nên thường cảm thấy cô đơn.)"],["_____ student must bring a pen.",["Many","Every","Much","Some students"],1,"Every đi với danh từ số ít student. Câu đúng: Every student must bring a pen. (Mỗi học sinh phải mang một cây bút.)"],["I do not have _____ money today.",["some","any","many","a few"],1,"Câu phủ định dùng any với money. Câu đúng: I do not have any money today. (Hôm nay tôi không có tiền.)"]]],

[5,"Thì hiện tại đơn","S + V(s/es); do/does + S + V?",
["Hiện tại đơn diễn tả thói quen, sự thật hiển nhiên và lịch trình cố định.","He/she/it đi với động từ thêm -s/-es: works, watches; I/you/we/they dùng động từ nguyên mẫu.","Câu hỏi và phủ định dùng do/does; sau does, động từ chính trở về nguyên mẫu.","Trạng từ tần suất (always, usually, often, sometimes, never) thường đứng trước động từ chính."],
[["Tri gets up at six every day.","Tri dậy lúc sáu giờ mỗi ngày."],["Water boils at 100 degrees Celsius.","Nước sôi ở 100 độ C."],["She does not work on Sundays.","Cô ấy không làm việc vào Chủ nhật."],["Does he speak Japanese well?","Anh ấy nói tiếng Nhật giỏi không?"]],
[["Greetings",[["A","Good morning, Mrs Lee.","Chào buổi sáng, bà Lee."],["B","Good morning, Tri. How are you?","Chào buổi sáng, Tri. Bạn khỏe không?"],["A","I am fine, thank you.","Tôi khỏe, cảm ơn bà."],["B","Have a good day.","Chúc bạn một ngày tốt lành."]],"How is Tri?",["Tired","Fine","Sick","Busy"],1,"Tri nói anh khỏe."],
["Family",[["A","How many people are in your family?","Gia đình bạn có bao nhiêu người?"],["B","There are four people in my family.","Gia đình tôi có bốn người."],["A","What does your father do?","Bố bạn làm nghề gì?"],["B","He is a farmer.","Ông là nông dân."]],"What does B's father do?",["He is a teacher.","He is a farmer.","He is a driver.","He is a doctor."],1,"Bố của B là nông dân."]],
["Tri's Daily Routine","Tri usually wakes up at six in the morning. He drinks a glass of water, exercises for ten minutes, and eats a simple breakfast. Then he takes the train to work. In the evening, he cooks dinner, studies English, and calls his family. He goes to bed before eleven because he wants enough sleep. His routine is simple, but it helps him stay healthy and focused. On weekends, he relaxes with friends but still keeps his sleeping time regular.","Tri thường thức dậy lúc sáu giờ sáng. Anh uống một cốc nước, tập thể dục mười phút và ăn bữa sáng đơn giản. Sau đó anh đi tàu đến nơi làm việc. Buổi tối, anh nấu bữa tối, học tiếng Anh và gọi cho gia đình. Anh đi ngủ trước mười một giờ vì muốn ngủ đủ. Thói quen của anh đơn giản nhưng giúp anh khỏe mạnh và tập trung. Vào cuối tuần, anh thư giãn với bạn bè nhưng vẫn giữ giờ ngủ đều đặn.","Why does Tri go to bed before eleven?",["He wants enough sleep.","He has no work.","He watches television.","He visits friends."],0,"Tri đi ngủ sớm vì muốn ngủ đủ."],
["Viết 2-3 câu về thói quen hằng ngày của bạn ở hiện tại đơn.","I wake up early and go to work by train. In the evening, I study English for thirty minutes.","Tôi dậy sớm và đi làm bằng tàu. Buổi tối, tôi học tiếng Anh ba mươi phút."],
[["He _____ to work by bus.",["go","goes","going","gone"],1,"He đi với goes. Câu đúng: He goes to work by bus. (Anh ấy đi làm bằng xe buýt.)"],["They _____ football on Sundays.",["plays","play","playing","is play"],1,"They dùng động từ nguyên mẫu play. Câu đúng: They play football on Sundays. (Họ chơi bóng đá vào Chủ nhật.)"],["_____ she like spicy food?",["Do","Does","Is","Are"],1,"She dùng trợ động từ does. Câu đúng: Does she like spicy food? (Cô ấy có thích đồ ăn cay không?)"],["My father does not _____ coffee.",["drinks","drink","drinking","drank"],1,"Sau does not dùng drink nguyên mẫu. Câu đúng: My father does not drink coffee. (Bố tôi không uống cà phê.)"],["The train _____ at seven every morning.",["leave","leaves","leaving","left"],1,"The train số ít nên dùng leaves. Câu đúng: The train leaves at seven every morning. (Tàu khởi hành lúc bảy giờ mỗi sáng.)"],["I always _____ my homework after dinner.",["does","do","doing","done"],1,"I dùng do. Câu đúng: I always do my homework after dinner. (Tôi luôn làm bài tập sau bữa tối.)"]]],

[6,"Thì hiện tại tiếp diễn","S + am/is/are + V-ing",
["Hiện tại tiếp diễn diễn tả hành động đang xảy ra lúc nói hoặc quanh thời điểm hiện tại.","Công thức: am/is/are + động từ thêm -ing; bỏ e cuối trước -ing: make → making.","Một số động từ trạng thái như know, like, want, believe thường không dùng dạng tiếp diễn.","Dấu hiệu thường gặp: now, right now, at the moment, Look!, Listen!"],
[["Tri is studying English now.","Tri đang học tiếng Anh bây giờ."],["Look! The baby is smiling.","Nhìn kìa! Em bé đang mỉm cười."],["They are not working today.","Hôm nay họ không làm việc."],["Is she cooking dinner at the moment?","Hiện tại cô ấy có đang nấu bữa tối không?"]],
[["Habits",[["A","What are you doing these days?","Dạo này bạn đang làm gì?"],["B","I am learning to cook healthy food.","Tôi đang học nấu món ăn lành mạnh."],["A","That sounds great. Is it difficult?","Nghe hay đấy. Có khó không?"],["B","A little, but I enjoy it.","Hơi khó, nhưng tôi thích."]],"What is B learning?",["To drive","To cook healthy food","To sing","To paint"],1,"B đang học nấu món ăn lành mạnh."],
["Outdoor activities",[["A","It is sunny today. Shall we go cycling?","Hôm nay trời nắng. Chúng ta đi đạp xe nhé?"],["B","Good idea. I am putting on my shoes now.","Ý hay. Tôi đang mang giày bây giờ."],["A","Do not forget your water bottle.","Đừng quên bình nước."],["B","Thanks, I have it in my bag.","Cảm ơn, tôi có nó trong túi rồi."]],"What are they going to do?",["Go swimming","Go cycling","Play tennis","Climb a mountain"],1,"Họ sẽ đi đạp xe."]],
["A Busy Kitchen","It is Sunday evening, and Tri is cooking dinner in his small kitchen. He is cutting vegetables while rice is cooking in the pot. His friend is setting the table and pouring tea into two cups. Outside, rain is falling softly against the window. The kitchen smells warm and pleasant. Tri is smiling because cooking with a friend makes an ordinary evening feel special and relaxing. Soon, they will sit down together and enjoy the hot, delicious meal.","Đó là tối Chủ nhật, và Tri đang nấu bữa tối trong căn bếp nhỏ. Anh đang cắt rau trong khi cơm đang nấu trong nồi. Bạn anh đang dọn bàn và rót trà vào hai chiếc cốc. Bên ngoài, mưa đang rơi nhẹ vào cửa sổ. Căn bếp có mùi ấm áp dễ chịu. Tri đang mỉm cười vì nấu ăn cùng bạn khiến buổi tối bình thường trở nên đặc biệt và thư giãn. Chẳng mấy chốc, họ sẽ ngồi cùng nhau và thưởng thức bữa ăn nóng hổi, ngon miệng.","What is Tri's friend doing?",["Cutting vegetables","Setting the table and pouring tea","Washing the car","Reading a book"],1,"Bạn của Tri đang dọn bàn và rót trà."],
["Viết 2-3 câu tả điều bạn và người thân đang làm lúc này.","I am writing English sentences now. My sister is listening to music in her room.","Tôi đang viết các câu tiếng Anh bây giờ. Em gái tôi đang nghe nhạc trong phòng."],
[["She _____ a letter now.",["write","writes","is writing","wrote"],2,"Now cần hiện tại tiếp diễn is writing. Câu đúng: She is writing a letter now. (Cô ấy đang viết thư bây giờ.)"],["Listen! Someone _____ at the door.",["knock","knocks","is knocking","knocked yesterday"],2,"Listen! báo hiệu hành động đang xảy ra. Câu đúng: Listen! Someone is knocking at the door. (Nghe kìa! Ai đó đang gõ cửa.)"],["They _____ football at the moment.",["is playing","are playing","plays","play yesterday"],1,"They đi với are playing. Câu đúng: They are playing football at the moment. (Họ đang chơi bóng đá lúc này.)"],["I _____ the answer.",["am knowing","know","is knowing","knowing"],1,"Know là động từ trạng thái, dùng hiện tại đơn. Câu đúng: I know the answer. (Tôi biết câu trả lời.)"],["_____ he sleeping now?",["Do","Does","Is","Are"],2,"Câu hỏi tiếp diễn với he dùng Is. Câu đúng: Is he sleeping now? (Anh ấy đang ngủ phải không?)"],["We are _____ for the bus.",["wait","waits","waiting","waited"],2,"Sau are dùng waiting. Câu đúng: We are waiting for the bus. (Chúng tôi đang chờ xe buýt.)"]]],

[7,"Thì hiện tại hoàn thành","S + have/has + V3 (past participle)",
["Hiện tại hoàn thành nối quá khứ với hiện tại: hành động vừa xảy ra, kinh nghiệm, hoặc kết quả còn liên quan.","He/she/it dùng has, các chủ ngữ còn lại dùng have; động từ chính ở dạng quá khứ phân từ (V3).","For + khoảng thời gian (for two years); since + mốc thời gian (since 2020).","Already, just, ever, never, yet là dấu hiệu thường gặp; yet dùng trong câu hỏi và phủ định."],
[["Tri has lived in Japan for three years.","Tri đã sống ở Nhật Bản được ba năm."],["I have just finished my homework.","Tôi vừa làm xong bài tập."],["Have you ever visited Kyoto?","Bạn đã từng đến Kyoto chưa?"],["She has not called me yet.","Cô ấy vẫn chưa gọi cho tôi."]],
[["Jobs",[["A","What job do you want in the future?","Tương lai bạn muốn làm nghề gì?"],["B","I want to be a teacher.","Tôi muốn trở thành giáo viên."],["A","Have you worked with children before?","Bạn đã từng làm việc với trẻ em chưa?"],["B","Yes, I have helped at a summer class.","Rồi, tôi đã hỗ trợ ở một lớp hè."]],"What job does B want?",["A doctor","A teacher","A cook","An engineer"],1,"B muốn trở thành giáo viên."],
["School",[["A","Have you finished the English homework?","Bạn đã làm xong bài tập tiếng Anh chưa?"],["B","Yes, I have just finished it.","Rồi, tôi vừa làm xong."],["A","Was it difficult?","Bài có khó không?"],["B","A little, but the examples helped me.","Hơi khó, nhưng các ví dụ đã giúp tôi."]],"Has B finished the homework?",["No, not yet.","Yes, just now.","Yes, last week.","No, never."],1,"B vừa làm xong bài tập."]],
["Learning a New Skill","Tri has studied English for two years. At first, he could only say a few simple sentences. Since then, he has learned many useful words and has practised speaking with friends. He has not become perfect, but he feels more confident now. Last week, he helped a visitor at the station in English. That small success showed him that steady practice really works. Now he plans to join a speaking club to improve even faster.","Tri đã học tiếng Anh được hai năm. Ban đầu, anh chỉ nói được vài câu đơn giản. Từ đó, anh đã học nhiều từ hữu ích và luyện nói với bạn bè. Anh chưa trở nên hoàn hảo nhưng giờ cảm thấy tự tin hơn. Tuần trước, anh đã giúp một du khách ở ga bằng tiếng Anh. Thành công nhỏ đó cho anh thấy luyện tập đều đặn thật sự hiệu quả. Giờ anh dự định tham gia câu lạc bộ nói để tiến bộ nhanh hơn nữa.","How long has Tri studied English?",["For two months","For two years","For ten years","Since yesterday"],1,"Tri đã học tiếng Anh được hai năm."],
["Viết 2-3 câu về một kỹ năng bạn đã học và thời gian học.","I have learned Japanese for three years. I have just passed a speaking test.","Tôi đã học tiếng Nhật được ba năm. Tôi vừa đậu một bài kiểm tra nói."],
[["She _____ finished her work.",["have","has","is","does"],1,"She dùng has trong hiện tại hoàn thành. Câu đúng: She has finished her work. (Cô ấy đã hoàn thành công việc.)"],["I have lived here _____ 2021.",["for","since","from yesterday","at"],1,"Since đi với mốc thời gian 2021. Câu đúng: I have lived here since 2021. (Tôi đã sống ở đây từ năm 2021.)"],["Have you _____ eaten sushi?",["ever","yet yesterday","for","since"],0,"Ever dùng trong câu hỏi kinh nghiệm. Câu đúng: Have you ever eaten sushi? (Bạn đã từng ăn sushi chưa?)"],["They have not arrived _____.",["already","yet","ever","just now yesterday"],1,"Yet dùng trong câu phủ định. Câu đúng: They have not arrived yet. (Họ vẫn chưa đến.)"],["He has _____ his keys, so he cannot open the door.",["lose","lost","loses","losing"],1,"Sau has dùng V3 lost. Câu đúng: He has lost his keys, so he cannot open the door. (Anh ấy đã mất chìa khóa nên không mở được cửa.)"],["We have known each other _____ five years.",["since","for","at","in yesterday"],1,"For đi với khoảng thời gian five years. Câu đúng: We have known each other for five years. (Chúng tôi đã quen nhau được năm năm.)"]]],

[8,"Thì quá khứ đơn","S + V2/ed; did + S + V?",
["Quá khứ đơn diễn tả hành động đã kết thúc tại thời điểm xác định trong quá khứ.","Động từ có quy tắc thêm -ed: worked, watched; nhiều động từ bất quy tắc: go → went, see → saw.","Câu hỏi và phủ định dùng did/did not, động từ chính trở về nguyên mẫu.","Dấu hiệu: yesterday, last night/week/year, ago, in 2020."],
[["Tri visited his hometown last year.","Tri đã về thăm quê năm ngoái."],["She cooked dinner yesterday evening.","Cô ấy đã nấu bữa tối tối qua."],["Did you watch the film last night?","Tối qua bạn có xem phim không?"],["We did not go out because it rained.","Chúng tôi đã không ra ngoài vì trời mưa."]],
[["Holiday",[["A","Where did you go on holiday?","Bạn đã đi đâu vào kỳ nghỉ?"],["B","I went to the beach with my family.","Tôi đã đi biển với gia đình."],["A","Did you swim in the sea?","Bạn có bơi ở biển không?"],["B","Yes, we swam every morning.","Có, chúng tôi bơi mỗi buổi sáng."]],"Where did B go on holiday?",["To the mountains","To the beach","To a museum","To school"],1,"B đã đi biển."],
["Past life",[["A","Where did you live when you were a child?","Khi còn nhỏ bạn sống ở đâu?"],["B","I lived in a village near a river.","Tôi sống ở một ngôi làng gần sông."],["A","Did you walk to school?","Bạn có đi bộ đến trường không?"],["B","Yes, I walked with my friends.","Có, tôi đi bộ với bạn bè."]],"How did B go to school?",["By bus","By bicycle","On foot","By train"],2,"B đi bộ đến trường."]],
["A Trip to the Sea","Last summer, Tri travelled to the sea with two friends. They left early in the morning and arrived before noon. The water was clear, and the sky was bright blue. They swam, ate fresh seafood, and took many photos near the shore. In the evening, they watched the sunset together. Tri felt tired but happy because the short trip gave him wonderful memories. He promised himself that he would return to that beach again one day.","Mùa hè năm ngoái, Tri đi biển với hai người bạn. Họ khởi hành sớm vào buổi sáng và đến trước buổi trưa. Nước trong và bầu trời xanh sáng. Họ bơi, ăn hải sản tươi và chụp nhiều ảnh gần bờ. Buổi tối, họ cùng ngắm hoàng hôn. Tri cảm thấy mệt nhưng hạnh phúc vì chuyến đi ngắn đã cho anh những kỷ niệm tuyệt vời. Anh tự hứa một ngày nào đó sẽ quay lại bãi biển ấy.","When did Tri travel to the sea?",["Last winter","Last summer","Yesterday morning","Next year"],1,"Tri đi biển vào mùa hè năm ngoái."],
["Viết 2-3 câu về một chuyến đi hoặc kỷ niệm trong quá khứ.","Last year, I visited my hometown. I met old friends and ate delicious food.","Năm ngoái, tôi đã về thăm quê. Tôi gặp bạn cũ và ăn món ngon."],
[["She _____ to school yesterday.",["go","goes","went","gone"],2,"Quá khứ của go là went. Câu đúng: She went to school yesterday. (Hôm qua cô ấy đã đi học.)"],["_____ you see him last night?",["Do","Does","Did","Are"],2,"Câu hỏi quá khứ dùng Did. Câu đúng: Did you see him last night? (Tối qua bạn có gặp anh ấy không?)"],["They did not _____ the match.",["won","win","wins","winning"],1,"Sau did not dùng win nguyên mẫu. Câu đúng: They did not win the match. (Họ đã không thắng trận đấu.)"],["He _____ a new bike two days ago.",["buy","buys","bought","buying"],2,"Quá khứ của buy là bought. Câu đúng: He bought a new bike two days ago. (Anh ấy đã mua xe đạp mới hai ngày trước.)"],["I _____ very happy at the party.",["was","were","am","be"],0,"I trong quá khứ đi với was. Câu đúng: I was very happy at the party. (Tôi đã rất vui ở bữa tiệc.)"],["We _____ television last evening.",["watch","watched","watches","watching now"],1,"Last evening cần quá khứ watched. Câu đúng: We watched television last evening. (Tối qua chúng tôi đã xem ti-vi.)"]]],

[9,"Thì quá khứ tiếp diễn","S + was/were + V-ing",
["Quá khứ tiếp diễn diễn tả hành động đang diễn ra tại một thời điểm trong quá khứ.","I/he/she/it dùng was, you/we/they dùng were, theo sau là động từ thêm -ing.","Hành động dài đang diễn ra thường bị một hành động ngắn xen vào: I was cooking when he called.","While thường đi với hành động dài; when thường đi với hành động ngắn hoặc thời điểm."],
[["Tri was reading when I called him.","Tri đang đọc sách khi tôi gọi cho anh ấy."],["At eight last night, we were eating dinner.","Lúc tám giờ tối qua, chúng tôi đang ăn tối."],["She was not sleeping at midnight.","Lúc nửa đêm cô ấy không ngủ."],["Were they playing football at that time?","Lúc đó họ có đang chơi bóng đá không?"]],
[["Weather",[["A","What was the weather like yesterday?","Thời tiết hôm qua thế nào?"],["B","It was raining all afternoon.","Trời mưa suốt buổi chiều."],["A","Were you at home then?","Lúc đó bạn ở nhà phải không?"],["B","Yes, I was reading a book.","Đúng, tôi đang đọc sách."]],"What was B doing yesterday afternoon?",["Playing outside","Reading a book at home","Driving to work","Shopping"],1,"B ở nhà đọc sách khi trời mưa."],
["Restaurant",[["A","Good evening. Are you ready to order?","Chào buổi tối. Quý khách sẵn sàng gọi món chưa?"],["B","Yes, I would like grilled fish, please.","Vâng, tôi muốn cá nướng."],["A","Would you like rice with it?","Quý khách có muốn cơm kèm theo không?"],["B","Yes, a small bowl of rice, please.","Vâng, cho tôi một bát cơm nhỏ."]],"What does B order?",["Grilled fish and rice","Chicken soup","A salad only","Noodles"],0,"B gọi cá nướng và một bát cơm nhỏ."]],
["Rainy Evening","At seven last night, rain was falling heavily outside Tri's window. He was making hot tea when his friend knocked on the door. His friend was carrying a wet umbrella and smiling. They sat together, drank tea, and talked about their plans for the weekend. While they were talking, the rain slowly stopped. Tri opened the window and enjoyed the fresh, cool air. The quiet street outside looked clean and bright under the street lights.","Lúc bảy giờ tối qua, mưa đang rơi nặng hạt ngoài cửa sổ của Tri. Anh đang pha trà nóng khi bạn anh gõ cửa. Bạn anh đang cầm một chiếc ô ướt và mỉm cười. Họ ngồi cùng nhau, uống trà và nói về kế hoạch cuối tuần. Trong lúc họ đang trò chuyện, mưa dần tạnh. Tri mở cửa sổ và tận hưởng không khí trong lành, mát mẻ. Con phố yên tĩnh bên ngoài trông sạch sẽ và sáng dưới ánh đèn đường.","What was Tri doing when his friend knocked?",["Sleeping","Making hot tea","Cooking rice","Watching television"],1,"Tri đang pha trà nóng khi bạn gõ cửa."],
["Viết 2-3 câu tả một việc đang diễn ra tối qua và một việc xen vào.","At nine last night, I was studying English. My phone rang while I was writing new words.","Lúc chín giờ tối qua, tôi đang học tiếng Anh. Điện thoại reo trong khi tôi đang viết từ mới."],
[["At 8 p.m. yesterday, I _____ dinner.",["cook","cooked now","was cooking","am cooking"],2,"Thời điểm quá khứ cụ thể dùng was cooking. Câu đúng: At 8 p.m. yesterday, I was cooking dinner. (Lúc 8 giờ tối qua, tôi đang nấu bữa tối.)"],["They _____ football when it started to rain.",["was playing","were playing","plays","play"],1,"They dùng were playing. Câu đúng: They were playing football when it started to rain. (Họ đang chơi bóng đá khi trời bắt đầu mưa.)"],["She was sleeping _____ I came home.",["while yesterday","when","for","since"],1,"When đi với hành động ngắn xen vào. Câu đúng: She was sleeping when I came home. (Cô ấy đang ngủ khi tôi về nhà.)"],["_____ you studying at midnight?",["Was","Were","Did be","Are"],1,"You dùng were. Câu đúng: Were you studying at midnight? (Lúc nửa đêm bạn có đang học không?)"],["While he _____ , the phone rang.",["drives","was driving","drive","driven"],1,"While đi với hành động dài was driving. Câu đúng: While he was driving, the phone rang. (Trong lúc anh ấy đang lái xe, điện thoại reo.)"],["We were not _____ TV at that time.",["watch","watched","watching","watches"],2,"Sau were not dùng watching. Câu đúng: We were not watching TV at that time. (Lúc đó chúng tôi không xem ti-vi.)"]]],

[10,"Thì quá khứ hoàn thành","S + had + V3 (past participle)",
["Quá khứ hoàn thành diễn tả hành động xảy ra trước một hành động hoặc thời điểm khác trong quá khứ.","Mọi chủ ngữ đều dùng had + quá khứ phân từ (V3): had finished, had gone.","Before, after, by the time thường giúp làm rõ thứ tự hai hành động quá khứ.","Không lạm dụng thì này khi thứ tự đã rõ bằng before/after và cả hai đều là quá khứ đơn trong kể chuyện đơn giản."],
[["Tri had finished work before he went home.","Tri đã hoàn thành công việc trước khi về nhà."],["The train had left when we arrived.","Tàu đã rời đi khi chúng tôi đến."],["She had never seen snow before that winter.","Cô ấy chưa từng thấy tuyết trước mùa đông đó."],["Had you eaten before the meeting started?","Bạn đã ăn trước khi cuộc họp bắt đầu chưa?"]],
[["Celebrity",[["A","Who is your favourite singer?","Ca sĩ yêu thích của bạn là ai?"],["B","I like a singer from my country.","Tôi thích một ca sĩ từ đất nước của tôi."],["A","Have you seen her concert?","Bạn đã xem buổi hòa nhạc của cô ấy chưa?"],["B","Yes, I saw her last year. It was amazing.","Rồi, tôi đã xem năm ngoái. Thật tuyệt vời."]],"When did B see the singer?",["Last year","Yesterday","Next month","Never"],0,"B đã xem ca sĩ vào năm ngoái."],
["City life",[["A","Do you like living in the city?","Bạn có thích sống ở thành phố không?"],["B","Yes, it is convenient, but sometimes noisy.","Có, tiện lợi nhưng đôi khi ồn ào."],["A","What do you like most?","Bạn thích điều gì nhất?"],["B","I like the trains and the many shops.","Tôi thích tàu điện và nhiều cửa hàng."]],"What does B like most about the city?",["The quiet streets","The trains and shops","The farms","The mountains"],1,"B thích tàu điện và nhiều cửa hàng."]],
["Too Late for the Train","Tri ran to the station early in the morning, but he was too late. The train had already left five minutes before he arrived. He had woken up late because his alarm clock had not rung. Feeling disappointed, he bought a cup of coffee and checked the next train time. Fortunately, another train came twenty minutes later, so he still reached work on time. That evening, he set two alarms to avoid the same problem.","Tri chạy đến ga vào sáng sớm nhưng đã quá muộn. Tàu đã rời đi năm phút trước khi anh đến. Anh đã dậy muộn vì đồng hồ báo thức không reo. Cảm thấy thất vọng, anh mua một cốc cà phê và kiểm tra giờ tàu tiếp theo. May mắn thay, một chuyến tàu khác đến hai mươi phút sau nên anh vẫn đến nơi làm việc đúng giờ. Tối hôm đó, anh đặt hai chuông báo để tránh lặp lại vấn đề.","Why had Tri woken up late?",["His alarm clock had not rung.","The station was closed.","He missed the bus.","It was raining."],0,"Đồng hồ báo thức của Tri đã không reo."],
["Viết 2-3 câu kể hai việc trong quá khứ, việc xảy ra trước dùng quá khứ hoàn thành.","I had finished my homework before dinner. Then I watched a short film with my family.","Tôi đã làm xong bài tập trước bữa tối. Sau đó tôi xem một bộ phim ngắn với gia đình."],
[["The film had started before we _____.",["arrive","arrived","arrives","arriving"],1,"Hành động sau dùng quá khứ đơn arrived. Câu đúng: The film had started before we arrived. (Phim đã bắt đầu trước khi chúng tôi đến.)"],["She had _____ her homework before dinner.",["finish","finished","finishes","finishing"],1,"Sau had dùng V3 finished. Câu đúng: She had finished her homework before dinner. (Cô ấy đã làm xong bài tập trước bữa tối.)"],["By the time he called, I _____ home.",["had left","leave","leaves","am leaving"],0,"Việc rời nhà xảy ra trước cuộc gọi. Câu đúng: By the time he called, I had left home. (Đến lúc anh ấy gọi, tôi đã rời nhà.)"],["They had never _____ abroad before 2020.",["travel","travelled","travels","travelling"],1,"Sau had never dùng V3 travelled. Câu đúng: They had never travelled abroad before 2020. (Họ chưa từng đi nước ngoài trước năm 2020.)"],["_____ you eaten before the class began?",["Have yesterday","Had","Did had","Was"],1,"Quá khứ hoàn thành dùng Had ở đầu câu hỏi. Câu đúng: Had you eaten before the class began? (Bạn đã ăn trước khi lớp bắt đầu chưa?)"],["He was tired because he _____ all day.",["had worked","works now","work","working"],0,"Làm việc cả ngày xảy ra trước cảm giác mệt. Câu đúng: He was tired because he had worked all day. (Anh ấy mệt vì đã làm việc cả ngày.)"]]]
];
const UNITS_B=[
[11,"Thì tương lai đơn","S + will + V (nguyên mẫu); S + will not/won't + V; Will + S + V?",
["Dùng will cho quyết định ngay lúc nói, lời hứa, lời đề nghị giúp đỡ và dự đoán không có căn cứ chắc chắn.",
"Sau will luôn dùng động từ nguyên mẫu không to: will go, will help, will be. Phủ định là will not, viết tắt won't.",
"Câu hỏi: Will you come tomorrow? Trả lời ngắn: Yes, I will. / No, I won't.",
"Dấu hiệu thường gặp: tomorrow, next week, soon, I think, I promise, probably. Phân biệt với kế hoạch đã định sẵn ở Unit 12."],
[["I will help you with your bag.","Tôi sẽ giúp bạn xách túi."],
["Tri will call his mother tonight.","Tri sẽ gọi cho mẹ tối nay."],
["It will probably rain tomorrow.","Ngày mai có lẽ trời sẽ mưa."],
["We won't be late, I promise.","Chúng ta sẽ không đến muộn, tôi hứa đấy."]],
[["Future life",
[["A","What will homes be like in the future?","Nhà ở trong tương lai sẽ như thế nào?"],
["B","I think robots will clean the rooms.","Tôi nghĩ robot sẽ dọn phòng."],
["A","Will people work from home more?","Mọi người sẽ làm việc ở nhà nhiều hơn chứ?"],
["B","Yes, and cars will drive themselves.","Đúng vậy, và ô tô sẽ tự lái."]],
"What does B think robots will do?",["Cook every meal","Clean the rooms","Build schools","Drive buses"],1,"B nói robot sẽ dọn phòng: I think robots will clean the rooms."],
["Travelling",
[["A","The train leaves in ten minutes!","Tàu sẽ khởi hành trong mười phút nữa!"],
["B","Don't worry. I will buy the tickets quickly.","Đừng lo. Tôi sẽ mua vé nhanh thôi."],
["A","Will you carry this suitcase for me?","Bạn xách giúp tôi chiếc va li này được không?"],
["B","Of course. We will catch the train.","Tất nhiên. Chúng ta sẽ kịp tàu."]],
"What will B buy quickly?",["A suitcase","The tickets","A map","Some food"],1,"B hứa mua vé nhanh: I will buy the tickets quickly."]],
["A Small Promise","Tri had a busy week at work, but he noticed that his neighbour, an old lady, carried heavy bags up the stairs every evening. One day he stopped and said, \"I will help you tomorrow and every day this week.\" She smiled with surprise. The next evening, Tri arrived on time with a small trolley. They talked about her garden and his hometown while he carried the bags. At the end of the week, she gave him warm soup and said, \"Kindness will always come back to you.\"",
"Tri có một tuần bận rộn ở chỗ làm, nhưng anh để ý bà hàng xóm lớn tuổi tối nào cũng xách túi nặng lên cầu thang. Một hôm anh dừng lại và nói: \"Ngày mai và mỗi ngày tuần này cháu sẽ giúp bà.\" Bà mỉm cười ngạc nhiên. Tối hôm sau, Tri đến đúng giờ với một chiếc xe đẩy nhỏ. Họ trò chuyện về khu vườn của bà và quê hương của anh trong lúc anh xách túi. Cuối tuần, bà cho anh súp nóng và nói: \"Lòng tốt sẽ luôn quay lại với cháu.\"",
"What did Tri promise to do?",["Cook soup for his neighbour","Help his neighbour with her bags","Plant a garden for her","Visit his hometown"],1,"Tri hứa giúp bà xách túi: I will help you tomorrow and every day this week."],
["Viết 2-3 câu về một lời hứa của bạn với gia đình, dùng will.","I will call my parents every Sunday evening. I will also save money and visit them next spring.","Tôi sẽ gọi cho bố mẹ vào mỗi tối Chủ nhật. Tôi cũng sẽ tiết kiệm tiền và về thăm họ vào mùa xuân tới."],
[["I think our team _____ the match tomorrow.",["will win","wins yesterday","won last week","winning now"],0,"Câu đúng: I think our team will win the match tomorrow. — Tôi nghĩ đội của chúng ta sẽ thắng trận đấu ngày mai."],
["A: This box is heavy. B: I _____ you.",["help yesterday","will help","helps last night","am help"],1,"Câu đúng: I will help you. — Tôi sẽ giúp bạn (quyết định ngay lúc nói)."],
["She _____ come to the party because she is ill. She told me so.",["will","won't","doesn't will","is will"],1,"Câu đúng: She won't come to the party because she is ill. — Cô ấy sẽ không đến bữa tiệc vì bị ốm."],
["_____ you open the window, please?",["Will","Does","Are","Did yesterday"],0,"Câu đúng: Will you open the window, please? — Bạn mở cửa sổ giúp tôi được không?"],
["Tri promises he _____ late again.",["won't be","isn't be","doesn't be","not will"],0,"Câu đúng: Tri promises he won't be late again. — Tri hứa anh ấy sẽ không đến muộn nữa."],
["Next year, they _____ a new house near the river.",["builds","will build","built yesterday","building now"],1,"Câu đúng: Next year, they will build a new house near the river. — Năm tới, họ sẽ xây một ngôi nhà mới gần sông."]]],

[12,"Tương lai gần","S + am/is/are + going to + V (nguyên mẫu)",
["Dùng be going to cho kế hoạch, ý định đã quyết định trước lúc nói: I'm going to study tonight.",
"Dùng be going to cho dự đoán có dấu hiệu rõ ràng trước mắt: Look at the clouds! It's going to rain.",
"Chia be theo chủ ngữ: I am, he/she/it is, we/you/they are. Sau going to là động từ nguyên mẫu.",
"Phủ định thêm not sau be; câu hỏi đưa be lên trước chủ ngữ: Are you going to travel?"],
[["We are going to visit Kyoto this weekend.","Cuối tuần này chúng tôi sẽ đi thăm Kyoto."],
["Tri is going to buy a new bicycle.","Tri sắp mua một chiếc xe đạp mới."],
["Watch out! The glass is going to fall.","Coi chừng! Chiếc ly sắp rơi đấy."],
["I'm not going to stay up late tonight.","Tối nay tôi sẽ không thức khuya."]],
[["Party",
[["A","Are you going to have a birthday party?","Bạn sắp tổ chức tiệc sinh nhật à?"],
["B","Yes. I'm going to invite twenty friends.","Đúng vậy. Tôi sẽ mời hai mươi người bạn."],
["A","Who is going to make the cake?","Ai sẽ làm bánh?"],
["B","My sister is going to bake it.","Chị tôi sẽ nướng bánh."]],
"How many friends is B going to invite?",["Ten","Twelve","Twenty","Two"],2,"B sẽ mời hai mươi người bạn: I'm going to invite twenty friends."],
["Tourism",
[["A","We are going to visit a waterfall tomorrow.","Ngày mai chúng tôi sẽ đi thăm một thác nước."],
["B","Are you going to take a bus there?","Các bạn sẽ đi xe buýt tới đó à?"],
["A","No, we are going to rent bicycles.","Không, chúng tôi sẽ thuê xe đạp."],
["B","Great. The weather is going to be sunny.","Tuyệt. Thời tiết sắp nắng đẹp."]],
"How are they going to travel to the waterfall?",["By bus","By bicycle","By train","On foot"],1,"Họ sẽ thuê xe đạp: we are going to rent bicycles."]],
["A Weekend Plan","On Friday evening, Tri and his friends made a clear plan for Saturday. They were going to leave the city early, take a bus to the lake, and rent small boats. Tri was going to bring sandwiches, while Lan was going to prepare fruit and cold tea. They checked the weather together and saw dark clouds on the screen. \"It is going to rain in the afternoon,\" Lan said. So they decided to start at seven and return before lunch. Their plan was simple, but everyone felt excited.",
"Vào tối thứ Sáu, Tri và bạn bè lập kế hoạch rõ ràng cho ngày thứ Bảy. Họ sẽ rời thành phố sớm, đi xe buýt tới hồ và thuê thuyền nhỏ. Tri sẽ mang bánh mì kẹp, còn Lan sẽ chuẩn bị trái cây và trà lạnh. Họ cùng xem thời tiết và thấy mây đen trên màn hình. Lan nói: \"Chiều nay trời sắp mưa.\" Vì vậy họ quyết định khởi hành lúc bảy giờ và trở về trước bữa trưa. Kế hoạch đơn giản nhưng ai cũng hào hứng.",
"Why did they decide to return before lunch?",["The bus was expensive","It was going to rain in the afternoon","The boats were closed","Lan was tired"],1,"Vì chiều trời sắp mưa: It is going to rain in the afternoon."],
["Viết 2-3 câu về kế hoạch cuối tuần của bạn, dùng be going to.","I am going to clean my room on Saturday morning. In the afternoon, I am going to meet my friends at the park.","Sáng thứ Bảy tôi sẽ dọn phòng. Buổi chiều, tôi sẽ gặp bạn bè ở công viên."],
[["Look at those black clouds! It _____ rain.",["is going to","go yesterday","goes last night","going"],0,"Câu đúng: It is going to rain. — Trời sắp mưa (có dấu hiệu mây đen)."],
["We _____ visit our grandparents next Sunday. We have already bought the tickets.",["are going to","is going to","am going to","be going"],0,"Câu đúng: We are going to visit our grandparents next Sunday. — Chủ nhật tới chúng tôi sẽ thăm ông bà."],
["Tri _____ study Japanese after dinner. That is his plan.",["are going to","is going to","am going to","is go to"],1,"Câu đúng: Tri is going to study Japanese after dinner. — Tri sẽ học tiếng Nhật sau bữa tối."],
["_____ you going to join the football team?",["Is","Am","Are","Does"],2,"Câu đúng: Are you going to join the football team? — Bạn sắp tham gia đội bóng đá à?"],
["She isn't going to _____ a dress. She prefers trousers.",["wears","wearing","wear","wore"],2,"Câu đúng: She isn't going to wear a dress. — Cô ấy sẽ không mặc váy."],
["Careful! You _____ drop your phone.",["are going to","is going to","am going","goes to"],0,"Câu đúng: You are going to drop your phone. — Bạn sắp làm rơi điện thoại đấy."]]],

[13,"Sự hòa hợp giữa chủ ngữ và động từ","Chủ ngữ số ít → động từ số ít (is/has/V-s); chủ ngữ số nhiều → động từ số nhiều (are/have/V)",
["Chủ ngữ số ít đi với is, was, has và động từ thêm -s/-es ở hiện tại đơn: She works hard.",
"Chủ ngữ số nhiều và I/you đi với are, were, have và động từ nguyên mẫu: They work hard.",
"Hai chủ ngữ nối bằng and thường là số nhiều; nhưng each, every, everyone, somebody là số ít: Everyone is here.",
"Với there is/are, động từ theo danh từ ngay sau nó: There is a book; There are two books. Cụm giới từ không đổi chủ ngữ chính."],
[["My brother lives near the station.","Anh trai tôi sống gần nhà ga."],
["The students are ready for the test.","Các học sinh đã sẵn sàng cho bài kiểm tra."],
["Everyone in the class likes Tri.","Mọi người trong lớp đều quý Tri."],
["There are three chairs in the kitchen.","Có ba chiếc ghế trong bếp."]],
[["Weekend plan",
[["A","What are your friends doing this weekend?","Cuối tuần này bạn bè của bạn làm gì?"],
["B","They are going camping near the river.","Họ sẽ đi cắm trại gần sông."],
["A","Is your sister going with them?","Chị gái bạn có đi cùng họ không?"],
["B","Yes, she loves camping very much.","Có, chị ấy rất thích cắm trại."]],
"Who loves camping very much?",["A","B's sister","B's friends only","Nobody"],1,"Chị của B rất thích cắm trại: she loves camping very much."],
["Friendship",
[["A","Tri and Nam are close friends, aren't they?","Tri và Nam là bạn thân, đúng không?"],
["B","Yes. They help each other every day.","Đúng vậy. Họ giúp đỡ nhau mỗi ngày."],
["A","Everyone in our group trusts them.","Mọi người trong nhóm đều tin tưởng họ."],
["B","That is because they are honest.","Đó là vì họ trung thực."]],
"Why does everyone trust Tri and Nam?",["They are rich","They are honest","They are famous","They are quiet"],1,"Vì họ trung thực: they are honest."]],
["The Library Club","The library club at our school has twelve members, and each member has a small job. Mai checks the new books, while two boys repair old covers. Everyone arrives early on Friday because the room is quiet and bright. There is a long table near the window, and there are colourful posters on the wall. The teacher says, \"A good team works together, but each person matters.\" When a new student joins, the members smile and show her around. Reading feels easier when friends share it.",
"Câu lạc bộ thư viện ở trường chúng tôi có mười hai thành viên, và mỗi thành viên có một nhiệm vụ nhỏ. Mai kiểm tra sách mới, còn hai bạn nam sửa bìa sách cũ. Mọi người đến sớm vào thứ Sáu vì căn phòng yên tĩnh và sáng sủa. Có một chiếc bàn dài gần cửa sổ và có những tấm áp phích nhiều màu trên tường. Giáo viên nói: \"Một đội tốt làm việc cùng nhau, nhưng mỗi người đều quan trọng.\" Khi một học sinh mới tham gia, các thành viên mỉm cười và dẫn bạn ấy đi xem. Đọc sách trở nên dễ dàng hơn khi bạn bè cùng chia sẻ.",
"How many members does the club have?",["Ten","Twelve","Two","Twenty"],1,"Câu lạc bộ có mười hai thành viên: has twelve members."],
["Viết 2-3 câu giới thiệu gia đình bạn, chú ý hòa hợp chủ ngữ và động từ.","My father works in a hospital, and my mother teaches children. My sisters are students, and everyone in my family loves music.","Bố tôi làm việc ở bệnh viện, còn mẹ tôi dạy trẻ em. Các chị tôi là học sinh, và mọi người trong gia đình tôi đều yêu âm nhạc."],
[["My sister _____ English very well.",["speak","speaks","speaking","are speak"],1,"Câu đúng: My sister speaks English very well. — Chị tôi nói tiếng Anh rất tốt."],
["The children _____ in the garden now.",["is","am","are","be"],2,"Câu đúng: The children are in the garden now. — Bọn trẻ đang ở trong vườn."],
["Everyone _____ a ticket for the concert.",["have","has","are having tickets","haves"],1,"Câu đúng: Everyone has a ticket for the concert. — Mọi người đều có vé xem hòa nhạc."],
["There _____ two bottles of water on the table.",["is","are","am","be"],1,"Câu đúng: There are two bottles of water on the table. — Có hai chai nước trên bàn."],
["Tri and his friend _____ to school by bus every day.",["goes","go","is go","going"],1,"Câu đúng: Tri and his friend go to school by bus every day. — Tri và bạn anh ấy đi học bằng xe buýt mỗi ngày."],
["Each student _____ a notebook.",["need","needs","are need","needing"],1,"Câu đúng: Each student needs a notebook. — Mỗi học sinh cần một cuốn vở."]]],

[14,"Trật tự của tính từ trước danh từ","Ý kiến → Kích thước → Tuổi → Hình dạng → Màu sắc → Nguồn gốc → Chất liệu → Mục đích + danh từ",
["Khi nhiều tính từ đứng trước danh từ, xếp theo thứ tự: ý kiến, kích thước, tuổi, hình dạng, màu sắc, nguồn gốc, chất liệu, mục đích.",
"Ví dụ: a beautiful small old round red Japanese wooden box — đẹp, nhỏ, cũ, tròn, đỏ, Nhật Bản, gỗ.",
"Trong thực tế chỉ nên dùng hai hoặc ba tính từ để câu tự nhiên: a lovely new blue dress.",
"Tính từ chỉ ý kiến (lovely, terrible) đứng trước tính từ mô tả sự thật (big, red, wooden)."],
[["She bought a beautiful long red dress.","Cô ấy mua một chiếc váy đỏ dài xinh đẹp."],
["Tri lives in a small old wooden house.","Tri sống trong một ngôi nhà gỗ cũ nhỏ."],
["We saw a big black Japanese car.","Chúng tôi thấy một chiếc ô tô Nhật Bản màu đen lớn."],
["He gave me a lovely round silver ring.","Anh ấy tặng tôi một chiếc nhẫn bạc tròn xinh xắn."]],
[["People around you",
[["A","Who is that tall young man over there?","Người đàn ông trẻ cao ráo đằng kia là ai?"],
["B","He is Tri, my kind new neighbour.","Đó là Tri, người hàng xóm mới tốt bụng của tôi."],
["A","He has a friendly warm smile.","Anh ấy có nụ cười thân thiện ấm áp."],
["B","Yes, everyone likes him.","Đúng vậy, mọi người đều quý anh ấy."]],
"Who is the tall young man?",["A's brother","Tri, B's neighbour","A teacher","A visitor"],1,"Đó là Tri, hàng xóm mới của B: He is Tri, my kind new neighbour."],
["Wedding",
[["A","What did the bride wear at the wedding?","Cô dâu mặc gì trong lễ cưới?"],
["B","She wore a beautiful long white dress.","Cô ấy mặc một chiếc váy trắng dài xinh đẹp."],
["A","And the groom wore a smart black suit.","Còn chú rể mặc bộ vest đen lịch lãm."],
["B","They looked so happy together.","Họ trông thật hạnh phúc bên nhau."]],
"What colour was the bride's dress?",["Red","Black","White","Blue"],2,"Váy cô dâu màu trắng: a beautiful long white dress."]],
["A Gift for Grandma","For Grandma's birthday, Tri wanted something special. In a quiet shop, he found a lovely small round blue ceramic vase. The shopkeeper told him it was handmade, so no two vases were exactly the same. Tri also bought fresh yellow flowers from the market near his house. When he arrived, Grandma opened the box slowly and smiled. \"What a beautiful gift!\" she said. She put the vase on the wooden table by the window. All afternoon, the bright flowers made the little room feel warm and alive.",
"Nhân sinh nhật bà, Tri muốn một món quà đặc biệt. Trong một cửa hàng yên tĩnh, anh tìm thấy một chiếc bình gốm xanh tròn nhỏ xinh xắn. Chủ cửa hàng nói bình được làm thủ công nên không có hai chiếc nào giống hệt nhau. Tri cũng mua hoa vàng tươi ở chợ gần nhà. Khi anh đến, bà mở hộp chậm rãi và mỉm cười. Bà nói: \"Món quà đẹp quá!\" Bà đặt bình lên bàn gỗ cạnh cửa sổ. Suốt buổi chiều, những bông hoa rực rỡ khiến căn phòng nhỏ trở nên ấm áp và tràn đầy sức sống.",
"What did Tri buy for Grandma?",["A wooden table","A ceramic vase","A blue dress","A round mirror"],1,"Tri mua một chiếc bình gốm: a lovely small round blue ceramic vase."],
["Viết 2-3 câu mô tả một món đồ bạn yêu thích, dùng ít nhất hai tính từ đúng trật tự.","I have a beautiful small brown leather bag. I carry it every day because it is light and strong.","Tôi có một chiếc túi da màu nâu nhỏ xinh đẹp. Tôi mang nó mỗi ngày vì nó nhẹ và bền."],
[["She wore a _____ dress to the party.",["red long beautiful","beautiful long red","long red beautiful","red beautiful long"],1,"Câu đúng: She wore a beautiful long red dress to the party. — Cô ấy mặc chiếc váy đỏ dài xinh đẹp đến bữa tiệc."],
["Tri bought a _____ table.",["wooden small round","small round wooden","round wooden small","wooden round small"],1,"Câu đúng: Tri bought a small round wooden table. — Tri mua một chiếc bàn gỗ tròn nhỏ."],
["They live in a _____ house.",["old big lovely","lovely big old","big lovely old","old lovely big"],1,"Câu đúng: They live in a lovely big old house. — Họ sống trong một ngôi nhà cũ lớn xinh đẹp."],
["He drives a _____ car.",["Japanese black new","new black Japanese","black new Japanese","Japanese new black"],1,"Câu đúng: He drives a new black Japanese car. — Anh ấy lái một chiếc ô tô Nhật Bản màu đen mới."],
["I found a _____ ring in the garden.",["silver small shiny","shiny small silver","small silver shiny","silver shiny small"],1,"Câu đúng: I found a shiny small silver ring in the garden. — Tôi tìm thấy một chiếc nhẫn bạc nhỏ sáng bóng trong vườn."],
["We stayed in a _____ hotel.",["modern tall nice","nice tall modern","tall nice modern","modern nice tall"],1,"Câu đúng: We stayed in a nice tall modern hotel. — Chúng tôi ở trong một khách sạn hiện đại cao đẹp."]]],

[15,"Giới từ","in/on/at (thời gian, nơi chốn); by, with, for, about, of...",
["Thời gian: at + giờ (at seven), on + ngày/thứ (on Monday), in + tháng/năm/mùa/buổi (in June, in the morning).",
"Nơi chốn: at + điểm cụ thể (at school, at the door), on + bề mặt/đường (on the table), in + không gian kín/thành phố (in the room, in Kyoto).",
"Phương tiện: by bus/train/car, nhưng on foot. Đi cùng ai dùng with; dành cho ai dùng for.",
"Nhiều cụm cố định cần học thuộc: interested in, good at, afraid of, look after, wait for, depend on."],
[["The meeting starts at nine on Monday.","Cuộc họp bắt đầu lúc chín giờ vào thứ Hai."],
["Tri was born in June and lives in Kyoto.","Tri sinh vào tháng Sáu và sống ở Kyoto."],
["We go to work by train every day.","Chúng tôi đi làm bằng tàu mỗi ngày."],
["She is interested in traditional music.","Cô ấy quan tâm đến âm nhạc truyền thống."]],
[["Festivals",
[["A","When is the lantern festival in your town?","Lễ hội đèn lồng ở thị trấn của bạn diễn ra khi nào?"],
["B","It is in August, on the fifteenth.","Vào tháng Tám, ngày mười lăm."],
["A","Where do people gather in the evening?","Buổi tối mọi người tập trung ở đâu?"],
["B","They meet at the river and float lanterns on the water.","Họ gặp nhau ở bờ sông và thả đèn lồng trên mặt nước."]],
"When is the lantern festival?",["In June","On the fifteenth of August","At nine in the morning","In winter"],1,"Lễ hội vào ngày mười lăm tháng Tám: in August, on the fifteenth."],
["Memorable event",
[["A","Tell me about a day you will never forget.","Kể cho tôi nghe về một ngày bạn không bao giờ quên."],
["B","On my graduation day, I stood on the stage with my friends.","Vào ngày tốt nghiệp, tôi đứng trên sân khấu cùng bạn bè."],
["A","Were your parents there at that moment?","Bố mẹ bạn có ở đó vào lúc đó không?"],
["B","Yes, they sat in the front row and smiled at me.","Có, họ ngồi ở hàng ghế đầu và mỉm cười với tôi."]],
"Where did B's parents sit?",["On the stage","In the front row","At home","Behind the door"],1,"Họ ngồi ở hàng ghế đầu: they sat in the front row."]],
["The Morning Market","Every Saturday, Tri wakes up at six and walks to the market near his house. The market is on a narrow street between the river and the old temple. Farmers put fresh vegetables on wooden tables, and the smell of herbs fills the air. Tri usually buys eggs, fruit, and flowers for his mother. He talks with the sellers about the weather and their gardens. In spring, the market is full of colour; in winter, people drink hot tea and wear warm coats. For Tri, Saturday morning at the market is a small, happy tradition.",
"Mỗi thứ Bảy, Tri thức dậy lúc sáu giờ và đi bộ tới chợ gần nhà. Chợ nằm trên một con phố hẹp giữa sông và ngôi đền cổ. Nông dân bày rau tươi trên bàn gỗ, và mùi thảo mộc lan tỏa trong không khí. Tri thường mua trứng, trái cây và hoa cho mẹ. Anh trò chuyện với người bán về thời tiết và khu vườn của họ. Vào mùa xuân, chợ tràn ngập màu sắc; vào mùa đông, mọi người uống trà nóng và mặc áo ấm. Với Tri, sáng thứ Bảy ở chợ là một truyền thống nhỏ hạnh phúc.",
"What time does Tri wake up on Saturday?",["At five","At six","At seven","At eight"],1,"Tri thức dậy lúc sáu giờ: wakes up at six."],
["Viết 2-3 câu về lịch trình một ngày của bạn, dùng at, on và in.","On weekdays, I get up at six in the morning. I leave home at seven and arrive at work by train.","Vào các ngày trong tuần, tôi dậy lúc sáu giờ sáng. Tôi rời nhà lúc bảy giờ và đến chỗ làm bằng tàu."],
[["The class begins _____ eight o'clock.",["in","on","at","by"],2,"Câu đúng: The class begins at eight o'clock. — Lớp học bắt đầu lúc tám giờ."],
["We have a holiday _____ July.",["at","in","on","of"],1,"Câu đúng: We have a holiday in July. — Chúng tôi có kỳ nghỉ vào tháng Bảy."],
["Tri's birthday is _____ Sunday this year.",["in","at","on","by"],2,"Câu đúng: Tri's birthday is on Sunday this year. — Sinh nhật Tri năm nay vào Chủ nhật."],
["The keys are _____ the table.",["on","at seven","in June","by"],0,"Câu đúng: The keys are on the table. — Chìa khóa ở trên bàn."],
["She goes to school _____ bus.",["with","by","for","about"],1,"Câu đúng: She goes to school by bus. — Cô ấy đi học bằng xe buýt."],
["He is good _____ playing the piano.",["in","of","at","for"],2,"Câu đúng: He is good at playing the piano. — Anh ấy chơi piano giỏi."]]],

[16,"Danh động từ và động từ nguyên mẫu","V-ing (danh động từ) / to + V (nguyên mẫu có to)",
["Sau các động từ enjoy, finish, avoid, mind, practise, suggest, keep thường dùng V-ing: I enjoy reading.",
"Sau want, hope, decide, plan, promise, learn, need thường dùng to + V: She decided to leave.",
"Một số động từ dùng được cả hai với nghĩa gần giống nhau: like, love, hate, start, begin + V-ing/to V.",
"Sau giới từ luôn dùng V-ing: Thank you for helping. Tính từ + to V: It is easy to learn."],
[["Tri enjoys cooking for his friends.","Tri thích nấu ăn cho bạn bè."],
["We decided to stay at home tonight.","Chúng tôi quyết định ở nhà tối nay."],
["Thank you for helping me today.","Cảm ơn bạn đã giúp tôi hôm nay."],
["She hopes to visit Vietnam next year.","Cô ấy hy vọng sẽ thăm Việt Nam năm tới."]],
[["Climate",
[["A","What can we do to protect the climate?","Chúng ta có thể làm gì để bảo vệ khí hậu?"],
["B","We should avoid wasting water and electricity.","Chúng ta nên tránh lãng phí nước và điện."],
["A","I plan to plant trees near my school.","Tôi dự định trồng cây gần trường."],
["B","Great. Trees help to clean the air.","Tuyệt. Cây giúp làm sạch không khí."]],
"What does A plan to do?",["Waste water","Plant trees","Cut trees","Use more electricity"],1,"A dự định trồng cây: I plan to plant trees near my school."],
["Competitions",
[["A","Are you going to join the singing competition?","Bạn sắp tham gia cuộc thi hát à?"],
["B","Yes. I practise singing every evening.","Đúng vậy. Tôi luyện hát mỗi tối."],
["A","Do you hope to win a prize?","Bạn hy vọng giành giải không?"],
["B","I just want to enjoy the stage.","Tôi chỉ muốn tận hưởng sân khấu."]],
"How often does B practise singing?",["Every morning","Every evening","Once a week","Never"],1,"B luyện hát mỗi tối: I practise singing every evening."]],
["Learning to Swim","Tri had always been afraid of deep water, so he decided to take swimming lessons at the local pool. At first, he avoided putting his face in the water and kept holding the side of the pool. His teacher was patient and told him to practise breathing slowly. After two weeks, Tri began to enjoy floating on his back. He promised himself to swim twice a week. By the end of summer, he could swim across the pool without stopping. He smiled and said, \"Learning something new is hard, but finishing it feels wonderful.\"",
"Tri luôn sợ nước sâu nên anh quyết định học bơi ở bể bơi địa phương. Ban đầu, anh tránh úp mặt xuống nước và cứ bám vào thành bể. Giáo viên kiên nhẫn và bảo anh luyện thở chậm rãi. Sau hai tuần, Tri bắt đầu thích nổi ngửa trên mặt nước. Anh tự hứa bơi hai lần một tuần. Đến cuối mùa hè, anh có thể bơi qua bể mà không dừng lại. Anh mỉm cười và nói: \"Học điều mới thì khó, nhưng hoàn thành nó thật tuyệt vời.\"",
"What was Tri afraid of at first?",["Cold weather","Deep water","His teacher","The local pool"],1,"Tri sợ nước sâu: afraid of deep water."],
["Viết 2-3 câu về một sở thích và một kế hoạch học tập của bạn.","I enjoy listening to music after work. This year, I want to learn photography and take better pictures.","Tôi thích nghe nhạc sau giờ làm. Năm nay, tôi muốn học nhiếp ảnh và chụp những bức ảnh đẹp hơn."],
[["She enjoys _____ in the morning.",["run","running","to runs","ran"],1,"Câu đúng: She enjoys running in the morning. — Cô ấy thích chạy bộ vào buổi sáng."],
["We decided _____ a taxi because it was raining.",["take","taking","to take","took"],2,"Câu đúng: We decided to take a taxi because it was raining. — Chúng tôi quyết định đi taxi vì trời mưa."],
["Tri finished _____ his homework at nine.",["do","doing","to does","done"],1,"Câu đúng: Tri finished doing his homework at nine. — Tri làm xong bài tập lúc chín giờ."],
["He hopes _____ his family soon.",["see","seeing","to see","saw"],2,"Câu đúng: He hopes to see his family soon. — Anh ấy hy vọng sớm gặp gia đình."],
["Thank you for _____ me with the bags.",["help","helping","to helps","helped yesterday"],1,"Câu đúng: Thank you for helping me with the bags. — Cảm ơn bạn đã giúp tôi xách túi."],
["It is important _____ enough sleep.",["get","getting","to get","gets"],2,"Câu đúng: It is important to get enough sleep. — Ngủ đủ giấc là điều quan trọng."]]],

[17,"Cấu tạo từ","Tiền tố (un-, re-, dis-) + gốc từ; gốc từ + hậu tố (-er, -ness, -ful, -less, -ly, -tion)",
["Tiền tố đổi nghĩa: un- (unhappy), re- (rewrite), dis- (disagree), im-/in- (impossible, incorrect).",
"Hậu tố đổi loại từ: teach → teacher (danh từ), happy → happiness, careful → carefully (trạng từ).",
"-ful nghĩa là đầy/có: careful, helpful, beautiful. -less nghĩa là không có: careless, homeless, useless.",
"Đoán nghĩa từ gốc quen thuộc và ngữ cảnh; chú ý đổi chính tả: happy → happiness, create → creation."],
[["This exercise is not difficult; it is easy and useful.","Bài tập này không khó; nó dễ và hữu ích."],
["Tri is a careful driver, so he drives carefully.","Tri là tài xế cẩn thận nên anh lái xe cẩn thận."],
["Please rewrite your name clearly.","Hãy viết lại tên của bạn cho rõ ràng."],
["Her kindness makes everyone feel welcome.","Lòng tốt của cô ấy khiến mọi người cảm thấy được chào đón."]],
[["Animals",
[["A","Look at that homeless dog near the park.","Nhìn chú chó vô gia cư gần công viên kìa."],
["B","It looks hungry and unhappy.","Nó trông đói và buồn."],
["A","Let's give it some food carefully.","Hãy cho nó ăn một cách cẩn thận."],
["B","Good idea. Kindness is important for animals too.","Ý hay. Lòng tốt cũng quan trọng với động vật."]],
"How does the dog look?",["Happy and full","Hungry and unhappy","Angry and loud","Clean and strong"],1,"Chú chó trông đói và buồn: It looks hungry and unhappy."],
["Sports",
[["A","Our football team played badly yesterday.","Đội bóng của chúng ta chơi tệ hôm qua."],
["B","The players were careless in the second half.","Các cầu thủ đã bất cẩn trong hiệp hai."],
["A","The coach will retrain them this week.","Huấn luyện viên sẽ huấn luyện lại họ tuần này."],
["B","I hope they become stronger and more careful.","Tôi hy vọng họ trở nên mạnh hơn và cẩn thận hơn."]],
"When were the players careless?",["In the first half","In the second half","Before the match","After the match"],1,"Họ bất cẩn trong hiệp hai: careless in the second half."]],
["The Helpful Neighbour","Mrs Hoa was famous in our street for her kindness. She was a retired teacher, and she happily helped children with their homework after school. If someone was unhappy, she listened patiently and made warm tea. One winter evening, the electricity suddenly went out. Mrs Hoa carefully carried candles to each house and told funny stories so the children would not feel afraid. When the lights returned, everyone thanked her. She only smiled and said, \"A helpful neighbour makes a street feel like a family.\"",
"Bà Hoa nổi tiếng trong phố chúng tôi vì lòng tốt. Bà là giáo viên đã nghỉ hưu và vui vẻ giúp trẻ em làm bài tập sau giờ học. Nếu ai đó buồn, bà kiên nhẫn lắng nghe và pha trà nóng. Một buổi tối mùa đông, điện đột ngột mất. Bà Hoa cẩn thận mang nến tới từng nhà và kể chuyện vui để trẻ em không sợ. Khi điện trở lại, mọi người cảm ơn bà. Bà chỉ mỉm cười và nói: \"Một người hàng xóm hay giúp đỡ khiến con phố cảm thấy như một gia đình.\"",
"What was Mrs Hoa's job before?",["A doctor","A retired teacher","A shopkeeper","A driver"],1,"Bà là giáo viên đã nghỉ hưu: a retired teacher."],
["Viết 2-3 câu mô tả một người tốt bụng, dùng kindness hoặc helpful.","My neighbour is very helpful and kind. Her kindness makes our street a happier place.","Hàng xóm của tôi rất hay giúp đỡ và tốt bụng. Lòng tốt của bà khiến con phố của chúng tôi hạnh phúc hơn."],
[["The opposite of happy is _____.",["happiness","unhappy","happily","happier"],1,"Câu đúng: The opposite of happy is unhappy. — Từ trái nghĩa của happy là unhappy (không vui)."],
["A person who teaches is a _____.",["teachness","teacher","teachingly","teachful"],1,"Câu đúng: A person who teaches is a teacher. — Người dạy học là giáo viên."],
["Be _____ when you cross the street.",["careful","care","careless of","carefully driver"],0,"Câu đúng: Be careful when you cross the street. — Hãy cẩn thận khi qua đường."],
["Tri speaks English _____ and clearly.",["slow","slowly","slowness","slower person"],1,"Câu đúng: Tri speaks English slowly and clearly. — Tri nói tiếng Anh chậm rãi và rõ ràng."],
["Please _____ this letter. There are many mistakes.",["rewrite","unwrite","diswrite","writer"],0,"Câu đúng: Please rewrite this letter. — Hãy viết lại bức thư này."],
["Her _____ made the children smile.",["kind","kindness","kindly person","unkind"],1,"Câu đúng: Her kindness made the children smile. — Lòng tốt của cô ấy khiến bọn trẻ mỉm cười."]]],

[18,"Liên từ","and, but, or, so, because, although, when, if, before, after",
["and nối ý thêm vào; but nối ý trái ngược; or đưa lựa chọn; so chỉ kết quả.",
"because chỉ lý do: I stayed home because I was tired. Although chỉ nhượng bộ: Although it rained, we went out.",
"when, before, after, while chỉ thời gian; if chỉ điều kiện. Sau although/because không thêm but/so trong cùng câu theo kiểu thừa.",
"Đặt dấu phẩy khi mệnh đề phụ đứng trước: If it rains, we will stay home."],
[["Tri likes tea, but he drinks coffee at work.","Tri thích trà nhưng anh uống cà phê ở chỗ làm."],
["We stayed home because it rained heavily.","Chúng tôi ở nhà vì trời mưa to."],
["Although she was tired, she finished the report.","Mặc dù mệt, cô ấy vẫn hoàn thành báo cáo."],
["If you study hard, you will pass the exam.","Nếu bạn học chăm chỉ, bạn sẽ đậu kỳ thi."]],
[["Technology",
[["A","Do you like using a smartphone or a computer?","Bạn thích dùng điện thoại thông minh hay máy tính?"],
["B","I use a phone for messages, but I write reports on a computer.","Tôi dùng điện thoại để nhắn tin nhưng viết báo cáo trên máy tính."],
["A","Technology helps us, although it can waste our time.","Công nghệ giúp chúng ta, mặc dù nó có thể làm lãng phí thời gian."],
["B","So we should use it wisely.","Vì vậy chúng ta nên dùng nó một cách khôn ngoan."]],
"What does B use a computer for?",["Messages","Writing reports","Playing games only","Taking photos"],1,"B viết báo cáo trên máy tính: I write reports on a computer."],
["Transport",
[["A","Shall we take a bus or walk to the station?","Chúng ta đi xe buýt hay đi bộ tới nhà ga?"],
["B","Let's walk because the weather is nice.","Hãy đi bộ vì thời tiết đẹp."],
["A","But my bag is heavy, so I need help.","Nhưng túi của tôi nặng nên tôi cần giúp đỡ."],
["B","I will carry it, and we can enjoy the fresh air.","Tôi sẽ xách nó, và chúng ta có thể tận hưởng không khí trong lành."]],
"Why does B want to walk?",["The bus is full","The weather is nice","The station is far","A's bag is light"],1,"Vì thời tiết đẹp: because the weather is nice."]],
["A Rainy Picnic","Last Sunday, Tri and his friends planned a picnic by the river. Although the sky was grey, they packed sandwiches, fruit, and a big umbrella. When they arrived, rain began to fall, so they moved under a large tree. They ate, laughed, and played cards while the rain sang on the leaves. After the rain stopped, a rainbow appeared over the water. Nobody was disappointed because the day had become a funny story. On the way home, Tri said, \"A good day does not need perfect weather; it only needs good friends.\"",
"Chủ nhật tuần trước, Tri và bạn bè lên kế hoạch dã ngoại bên sông. Mặc dù trời xám, họ gói bánh mì kẹp, trái cây và một chiếc ô lớn. Khi họ đến nơi, mưa bắt đầu rơi nên họ chuyển vào dưới một cây lớn. Họ ăn uống, cười đùa và chơi bài trong khi mưa hát trên lá. Sau khi mưa tạnh, cầu vồng xuất hiện trên mặt nước. Không ai thất vọng vì ngày hôm đó đã trở thành một câu chuyện vui. Trên đường về, Tri nói: \"Một ngày đẹp không cần thời tiết hoàn hảo; nó chỉ cần những người bạn tốt.\"",
"What appeared after the rain stopped?",["A boat","A rainbow","A big umbrella","A large tree"],1,"Cầu vồng xuất hiện: a rainbow appeared over the water."],
["Viết 2-3 câu về một ngày mưa, dùng although và because.","Although it rained all morning, I went to the market. I bought hot soup because I felt cold.","Mặc dù mưa suốt buổi sáng, tôi vẫn đi chợ. Tôi mua súp nóng vì tôi cảm thấy lạnh."],
[["I wanted to go out, _____ it was raining heavily.",["but","or","and so happy","because of"],0,"Câu đúng: I wanted to go out, but it was raining heavily. — Tôi muốn ra ngoài nhưng trời mưa to."],
["She studied hard, _____ she passed the exam.",["so","but","or","although"],0,"Câu đúng: She studied hard, so she passed the exam. — Cô ấy học chăm chỉ nên đã đậu kỳ thi."],
["Tri stayed home _____ he was ill.",["because","but","or","so"],0,"Câu đúng: Tri stayed home because he was ill. — Tri ở nhà vì anh ấy bị ốm."],
["_____ it was cold, they went swimming.",["Because","Although","So","Or"],1,"Câu đúng: Although it was cold, they went swimming. — Mặc dù trời lạnh, họ vẫn đi bơi."],
["Would you like tea _____ coffee?",["but","so","or","because"],2,"Câu đúng: Would you like tea or coffee? — Bạn muốn trà hay cà phê?"],
["_____ you finish your homework, you can watch TV.",["If","But","Or","So"],0,"Câu đúng: If you finish your homework, you can watch TV. — Nếu bạn làm xong bài tập, bạn có thể xem TV."]]],

[19,"Động từ khuyết thiếu","can, could, must, have to, should, may, might + V (nguyên mẫu)",
["can chỉ khả năng hoặc xin phép thân mật; could lịch sự hơn hoặc khả năng trong quá khứ.",
"must chỉ bắt buộc từ người nói/quy định mạnh; have to chỉ nghĩa vụ do hoàn cảnh bên ngoài. Mustn't là cấm, don't have to là không cần.",
"should dùng để khuyên: You should rest. May/might chỉ khả năng có thể xảy ra hoặc xin phép lịch sự.",
"Sau động từ khuyết thiếu dùng động từ nguyên mẫu không to và không chia theo chủ ngữ: She can swim."],
[["Tri can speak Vietnamese and some Japanese.","Tri có thể nói tiếng Việt và một chút tiếng Nhật."],
["You must wear a helmet when you ride a motorbike.","Bạn phải đội mũ bảo hiểm khi đi xe máy."],
["You should drink more water in summer.","Bạn nên uống nhiều nước hơn vào mùa hè."],
["It might rain this afternoon, so take an umbrella.","Chiều nay trời có thể mưa nên hãy mang ô."]],
[["Clothes",
[["A","Can I try on this blue jacket?","Tôi thử chiếc áo khoác xanh này được không?"],
["B","Of course. The changing room is over there.","Tất nhiên. Phòng thử đồ ở đằng kia."],
["A","It is a little small. Should I take a larger size?","Nó hơi nhỏ. Tôi nên lấy cỡ lớn hơn không?"],
["B","Yes, you should feel comfortable in it.","Đúng vậy, bạn nên cảm thấy thoải mái khi mặc."]],
"Why does A ask about a larger size?",["The jacket is expensive","The jacket is a little small","The colour is wrong","The shop is closing"],1,"Áo hơi nhỏ: It is a little small."],
["In the kitchen",
[["A","You must wash your hands before cooking.","Bạn phải rửa tay trước khi nấu ăn."],
["B","I know. Can you pass me the salt?","Tôi biết. Bạn đưa giúp tôi muối được không?"],
["A","Here you are. You shouldn't add too much.","Đây. Bạn không nên cho quá nhiều."],
["B","Don't worry. I can cook this soup well.","Đừng lo. Tôi có thể nấu món súp này ngon."]],
"What must B do before cooking?",["Add salt","Wash hands","Pass the salt","Taste the soup"],1,"Phải rửa tay trước khi nấu: You must wash your hands before cooking."]],
["Rules at the Pool","Tri took his younger cousin to the swimming pool on a hot Saturday. At the entrance, a sign listed the rules clearly. Children must stay with an adult, and nobody could run on the wet floor. Swimmers had to shower before entering the water, and they should not swim alone. Tri's cousin asked, \"Can I jump from the side?\" Tri shook his head and said, \"You mustn't. It might hurt you or someone else.\" They swam slowly, laughed a lot, and followed every rule. Safety made the afternoon more relaxing.",
"Tri đưa em họ tới bể bơi vào một ngày thứ Bảy nóng bức. Ở lối vào, một tấm biển ghi rõ các quy định. Trẻ em phải ở cùng người lớn và không ai được chạy trên sàn ướt. Người bơi phải tắm trước khi xuống nước và không nên bơi một mình. Em họ của Tri hỏi: \"Em nhảy từ thành bể được không?\" Tri lắc đầu và nói: \"Không được. Nó có thể làm em hoặc người khác bị thương.\" Họ bơi chậm rãi, cười rất nhiều và tuân theo mọi quy định. Sự an toàn khiến buổi chiều thư giãn hơn.",
"What must children do at the pool?",["Run on the floor","Stay with an adult","Jump from the side","Swim alone"],1,"Trẻ em phải ở cùng người lớn: Children must stay with an adult."],
["Viết 2-3 câu khuyên một người bạn bị mệt, dùng should và mustn't.","You should rest and drink warm water. You mustn't work too late tonight.","Bạn nên nghỉ ngơi và uống nước ấm. Tối nay bạn không được làm việc quá khuya."],
[["She _____ swim very well when she was ten.",["can","could","must","should to"],1,"Câu đúng: She could swim very well when she was ten. — Cô ấy có thể bơi rất giỏi khi mười tuổi."],
["You _____ stop when the light is red.",["must","might to","can to","shoulds"],0,"Câu đúng: You must stop when the light is red. — Bạn phải dừng khi đèn đỏ."],
["Tri has a headache. He _____ rest.",["should","mustn't to","cans","may to"],0,"Câu đúng: He should rest. — Anh ấy nên nghỉ ngơi."],
["You _____ smoke in the hospital. It is forbidden.",["don't have to","mustn't","should","might"],1,"Câu đúng: You mustn't smoke in the hospital. — Bạn không được hút thuốc trong bệnh viện."],
["It is cloudy. It _____ rain later.",["might","must to","cans","shoulds"],0,"Câu đúng: It might rain later. — Lát nữa trời có thể mưa."],
["_____ I borrow your pen, please?",["May","Must to","Shoulds","Have"],0,"Câu đúng: May I borrow your pen, please? — Tôi mượn bút của bạn được không?"]]],

[20,"Câu tường thuật (phần 1)","S + said (that) + mệnh đề lùi thì; told + O + (that) + mệnh đề",
["Câu tường thuật kể lại lời người khác: \"I am tired.\" → She said (that) she was tired.",
"Lùi thì khi động từ tường thuật ở quá khứ: hiện tại đơn → quá khứ đơn, hiện tại tiếp diễn → quá khứ tiếp diễn, will → would, can → could.",
"Đổi đại từ và trạng ngữ theo người kể: I → he/she, my → his/her, today → that day, tomorrow → the next day, here → there.",
"say không có tân ngữ người ngay sau; tell phải có tân ngữ: He told me that... Không lùi thì nếu sự thật luôn đúng."],
[["\"I am busy today.\" → Tri said that he was busy that day.","\"Hôm nay tôi bận.\" → Tri nói rằng hôm đó anh ấy bận."],
["\"We will come tomorrow.\" → They said they would come the next day.","\"Ngày mai chúng tôi sẽ đến.\" → Họ nói họ sẽ đến vào ngày hôm sau."],
["\"I can help you.\" → She told me that she could help me.","\"Tôi có thể giúp bạn.\" → Cô ấy nói với tôi rằng cô ấy có thể giúp tôi."],
["\"The earth goes around the sun.\" → The teacher said the earth goes around the sun.","\"Trái Đất quay quanh Mặt Trời.\" → Giáo viên nói Trái Đất quay quanh Mặt Trời."]],
[["Health problems",
[["A","What did the doctor say yesterday?","Hôm qua bác sĩ nói gì?"],
["B","He said that I needed more rest.","Ông ấy nói rằng tôi cần nghỉ ngơi nhiều hơn."],
["A","Did he tell you to drink more water?","Ông ấy có bảo bạn uống nhiều nước hơn không?"],
["B","Yes, and he said I would feel better soon.","Có, và ông ấy nói tôi sẽ sớm cảm thấy tốt hơn."]],
"What did the doctor say B needed?",["More work","More rest","Less water","A new job"],1,"Bác sĩ nói B cần nghỉ ngơi nhiều hơn: He said that I needed more rest."],
["Life stories",
[["A","Tell me about your grandfather's story.","Kể cho tôi nghe câu chuyện của ông bạn."],
["B","He told me that he had walked to school every day.","Ông kể với tôi rằng ông đã đi bộ tới trường mỗi ngày."],
["A","Did he say he was happy then?","Ông có nói lúc đó ông hạnh phúc không?"],
["B","Yes. He said life was simple but warm.","Có. Ông nói cuộc sống đơn giản nhưng ấm áp."]],
"How did B's grandfather go to school?",["By bus","On foot","By bicycle","By train"],1,"Ông đi bộ tới trường: he had walked to school every day."]],
["A Message from Lan","Yesterday, Tri received a message from his friend Lan. She said that she was working in a small town near the sea. She told him that the people there were friendly and that she would visit the city the next month. Lan also said she could bring some dried fish for Tri's family. Tri smiled when he read the message because he had not seen Lan for a long time. He replied at once and said that he would cook dinner for her. Old friends, he thought, always find their way back.",
"Hôm qua, Tri nhận được tin nhắn từ bạn Lan. Cô nói rằng cô đang làm việc ở một thị trấn nhỏ gần biển. Cô kể với anh rằng mọi người ở đó thân thiện và cô sẽ thăm thành phố vào tháng tới. Lan cũng nói cô có thể mang ít cá khô cho gia đình Tri. Tri mỉm cười khi đọc tin nhắn vì anh đã lâu không gặp Lan. Anh trả lời ngay và nói rằng anh sẽ nấu bữa tối cho cô. Anh nghĩ, bạn cũ luôn tìm được đường quay lại với nhau.",
"Where was Lan working?",["In a big city","In a small town near the sea","At Tri's house","In a school"],1,"Lan làm việc ở thị trấn nhỏ gần biển: she was working in a small town near the sea."],
["Viết 2-3 câu tường thuật lời một người bạn đã nói với bạn.","My friend said that she was learning English. She told me that she would practise speaking every day.","Bạn tôi nói rằng cô ấy đang học tiếng Anh. Cô ấy nói với tôi rằng cô ấy sẽ luyện nói mỗi ngày."],
[["\"I am tired.\" → She said that she _____ tired.",["is","was","am","be"],1,"Câu đúng: She said that she was tired. — Cô ấy nói rằng cô ấy mệt."],
["\"We will come tomorrow.\" → They said they _____ come the next day.",["will","would","can","are"],1,"Câu đúng: They said they would come the next day. — Họ nói họ sẽ đến vào ngày hôm sau."],
["\"I can swim.\" → Tri said that he _____ swim.",["can","could","will","is"],1,"Câu đúng: Tri said that he could swim. — Tri nói rằng anh ấy có thể bơi."],
["He _____ me that he was busy.",["said","told","spoke to say","talked that"],1,"Câu đúng: He told me that he was busy. — Anh ấy nói với tôi rằng anh ấy bận."],
["\"I live here.\" → She said that she lived _____.",["here","there","today","tomorrow"],1,"Câu đúng: She said that she lived there. — Cô ấy nói rằng cô ấy sống ở đó."],
["\"I am studying now.\" → He said he _____ studying then.",["is","was","am","will"],1,"Câu đúng: He said he was studying then. — Anh ấy nói lúc đó anh ấy đang học."]]]
];
const UNITS_C=[
[21,"Câu tường thuật (phần 2)","asked + if/whether/wh- + S + V (lùi thì); told/asked + O + (not) to V",
["Câu hỏi Yes/No khi tường thuật dùng asked + if/whether, bỏ trợ động từ đảo ngữ và lùi thì: Are you ready? → He asked if I was ready.",
"Câu hỏi có từ để hỏi giữ nguyên wh-word rồi theo sau là trật tự câu khẳng định: Where do you live? → She asked where I lived.",
"Mệnh lệnh, yêu cầu dùng told/asked + tân ngữ + to V; phủ định là not to V: Please wait. → She asked me to wait. Don't go. → He told me not to go.",
"Đổi đại từ, tính từ sở hữu và trạng từ thời gian/nơi chốn cho hợp người thuật lại: today → that day, tomorrow → the next day, here → there, this → that."],
[["Tri asked me if I had finished the report.","Tri hỏi tôi đã làm xong bản báo cáo chưa."],
["The teacher asked where we had put the dictionaries.","Cô giáo hỏi chúng tôi đã để từ điển ở đâu."],
["My mother told me not to stay up too late.","Mẹ bảo tôi đừng thức quá khuya."],
["She asked Tri to send the email that evening.","Cô ấy nhờ Tri gửi email vào tối hôm đó."]],
[["University",[["A","Excuse me, could you tell me where the library is?","Xin lỗi, bạn cho tôi hỏi thư viện ở đâu?"],["B","It is next to the main hall. Have you got a student card?","Nó ở cạnh hội trường chính. Bạn có thẻ sinh viên chưa?"],["A","Yes, I got it yesterday. The officer asked me to show it at the door.","Rồi, tôi nhận hôm qua. Nhân viên bảo tôi xuất trình thẻ ở cửa."],["B","Then you can borrow up to five books at a time.","Vậy bạn mượn được tối đa năm cuốn mỗi lần."]],"What did the officer ask the student to do?",["Show his student card at the door","Borrow five books every day","Go to the main hall","Register online again"],0,"Đoạn hội thoại nói nhân viên bảo xuất trình thẻ ở cửa: asked me to show it at the door."],
["Everyday problems",[["A","My phone battery died and I missed your call.","Pin điện thoại của tôi hết nên tôi lỡ cuộc gọi của bạn."],["B","I wondered why you did not answer. Did you get my message?","Tôi thắc mắc sao bạn không nghe máy. Bạn nhận được tin nhắn của tôi chưa?"],["A","Yes, my sister told me to call you back at once.","Rồi, chị tôi bảo tôi gọi lại cho bạn ngay."],["B","No problem. Please charge your phone before we leave.","Không sao. Hãy sạc điện thoại trước khi chúng ta đi nhé."]],"Why did A miss B's call?",["A was in a meeting","A's phone battery died","A lost the phone","B called the wrong number"],1,"A nói pin điện thoại hết: My phone battery died, nên lỡ cuộc gọi."]],
["A Morning at the University Office","Last Monday, Tri went to the university office to ask about his timetable. The secretary asked if he had registered online. Tri said that he had tried, but the website had not worked. She told him to fill in a paper form and to bring his student card the next day. She also asked where he lived, because the office needed his new address. Tri thanked her and promised to return early. The next morning, everything was finished in ten minutes.","Sáng thứ Hai tuần trước, Tri đến văn phòng trường đại học để hỏi về thời khóa biểu. Cô thư ký hỏi anh đã đăng ký trực tuyến chưa. Tri nói anh đã thử nhưng trang web không hoạt động. Cô bảo anh điền mẫu giấy và hôm sau mang thẻ sinh viên đến. Cô cũng hỏi anh sống ở đâu vì văn phòng cần địa chỉ mới. Tri cảm ơn và hứa quay lại sớm. Sáng hôm sau, mọi việc xong trong mười phút.","Why did the secretary ask where Tri lived?",["To visit his house","Because the office needed his new address","To send him a timetable by taxi","Because he had lost his card"],1,"Bài đọc nói văn phòng cần địa chỉ mới: the office needed his new address."],
["Viết 2-3 câu thuật lại một lời nhờ và một câu hỏi mà bạn nhận được hôm qua.","Yesterday, my teacher asked me if I could help a new student. She told me to show him the library and the canteen. I promised to meet him after class.","Hôm qua, cô giáo hỏi tôi có thể giúp một học sinh mới không. Cô bảo tôi chỉ cho bạn ấy thư viện và căng tin. Tôi hứa gặp bạn ấy sau giờ học."],
[["She asked me _____ I was free on Sunday.",["that","if","what","to"],1,"Câu hỏi Yes/No tường thuật dùng if/whether: Cô ấy hỏi tôi có rảnh vào Chủ nhật không."],
["He asked where _____ the keys.",["did I put","I had put","do I put","I put yesterday"],1,"Sau wh-word dùng trật tự khẳng định và lùi thì: Anh ấy hỏi tôi đã để chìa khóa ở đâu."],
["The doctor told Tri _____ more water.",["drink","drinks","to drink","drinking"],2,"told + O + to V: Bác sĩ bảo Tri uống nhiều nước hơn."],
["She told us _____ noise in the library.",["not make","not to make","to not making","no make"],1,"Mệnh lệnh phủ định: told us not to make noise = bảo chúng tôi đừng gây ồn trong thư viện."],
["He asked me _____ I lived near the station.",["whether","where","which","whom"],0,"whether dùng cho câu hỏi Yes/No: Anh ấy hỏi tôi có sống gần ga không."],
["My boss asked me _____ the report that day.",["finish","finished","to finish","finishes"],2,"asked + O + to V: Sếp nhờ tôi hoàn thành báo cáo hôm đó."]]],

[22,"Câu bị động","S + be (chia theo thì) + V3/ed (+ by O)",
["Câu bị động nhấn mạnh đối tượng chịu tác động; động từ luôn là be + quá khứ phân từ, be chia theo thì của câu chủ động.",
"Hiện tại đơn: is/are + V3; quá khứ đơn: was/were + V3; tương lai: will be + V3; hiện tại hoàn thành: has/have been + V3.",
"Động từ khuyết thiếu: can/must/should + be + V3. Thể tiếp diễn: is/are being + V3; was/were being + V3.",
"Chỉ thêm by + tác nhân khi thông tin đó quan trọng; bỏ by + đại từ mơ hồ như people, someone. Trạng từ nơi chốn đứng trước by, thời gian đứng sau by."],
[["English is spoken in many countries.","Tiếng Anh được nói ở nhiều quốc gia."],
["This bridge was built in 1998.","Cây cầu này được xây vào năm 1998."],
["Tri's report has been checked by his teacher.","Bản báo cáo của Tri đã được cô giáo kiểm tra."],
["The room must be cleaned before the guests arrive.","Căn phòng phải được dọn sạch trước khi khách đến."]],
[["Education",[["A","Our new library was opened last week.","Thư viện mới của trường được khai trương tuần trước."],["B","Really? How many books are kept there?","Thật sao? Ở đó có bao nhiêu sách?"],["A","About twenty thousand. Computers can also be used for free.","Khoảng hai mươi nghìn cuốn. Máy tính cũng được dùng miễn phí."],["B","Great. I will borrow a grammar book tomorrow.","Tuyệt. Mai tôi sẽ mượn một cuốn sách ngữ pháp."]],"What can be used for free in the library?",["Bicycles","Computers","Printers only","Coffee"],1,"Hội thoại nói máy tính được dùng miễn phí: Computers can also be used for free."],
["Ways of learning",[["A","How is vocabulary taught in your class?","Từ vựng được dạy thế nào trong lớp của bạn?"],["B","New words are written on cards and reviewed every day.","Từ mới được viết lên thẻ và ôn lại mỗi ngày."],["A","Are mistakes corrected at once?","Lỗi có được sửa ngay không?"],["B","Usually yes, but we are encouraged to speak first.","Thường là có, nhưng chúng tôi được khuyến khích nói trước đã."]],"How are new words learned in B's class?",["They are only translated once","They are written on cards and reviewed daily","They are never corrected","They are learned by singing"],1,"Từ mới được viết lên thẻ và ôn hằng ngày: written on cards and reviewed every day."]],
["A Library for Everyone","The small library in Tri's town was built by local volunteers ten years ago. At first, only a few hundred books were kept on wooden shelves. Today, more than fifteen thousand books are offered to readers of all ages. Free classes are held every weekend, and children are taught to read through stories and games. Last month, new computers were given by a company in the city. Because of this help, the library is visited by hundreds of people every week.","Thư viện nhỏ ở thị trấn của Tri được các tình nguyện viên địa phương xây mười năm trước. Ban đầu chỉ vài trăm cuốn sách được để trên kệ gỗ. Nay hơn mười lăm nghìn cuốn được phục vụ độc giả mọi lứa tuổi. Lớp miễn phí được tổ chức mỗi cuối tuần, trẻ em được dạy đọc qua truyện và trò chơi. Tháng trước, máy tính mới được một công ty ở thành phố tặng. Nhờ sự giúp đỡ ấy, hàng trăm người đến thư viện mỗi tuần.","Who built the library?",["A company in the city","Local volunteers","The children","Tri alone"],1,"Bài đọc: thư viện được xây bởi tình nguyện viên địa phương (was built by local volunteers)."],
["Viết 2-3 câu bị động giới thiệu một nơi quen thuộc với bạn.","My school was built near a quiet park. English and computer skills are taught there every day. The classrooms are cleaned by students after lessons.","Trường của tôi được xây gần một công viên yên tĩnh. Tiếng Anh và tin học được dạy ở đó mỗi ngày. Lớp học được học sinh dọn dẹp sau giờ học."],
[["This song _____ by a famous singer in 2020.",["sang","was sung","is sing","sings"],1,"Quá khứ bị động was + V3: Bài hát này được một ca sĩ nổi tiếng hát năm 2020."],
["Homework _____ every evening in our class.",["checks","is checked","checking","check"],1,"Hiện tại bị động is checked: Bài tập về nhà được kiểm tra mỗi tối."],
["The letter has _____ sent already.",["be","been","being","was"],1,"Hiện tại hoàn thành bị động: has been sent = đã được gửi rồi."],
["These rules must _____ carefully.",["follow","be followed","followed","following"],1,"must be + V3: Những quy tắc này phải được tuân thủ cẩn thận."],
["A new hospital will _____ next year.",["build","be built","built","building"],1,"will be built: Một bệnh viện mới sẽ được xây vào năm tới."],
["The windows are _____ now, so please wait.",["clean","cleaned","being cleaned","cleans"],2,"Tiếp diễn bị động are being cleaned: Cửa sổ đang được lau, xin hãy đợi."]]],

[23,"Câu điều kiện","Loại 0: If + HTĐ, HTĐ | Loại 1: If + HTĐ, will V | Loại 2: If + QKĐ, would V | Loại 3: If + had V3, would have V3",
["Loại 0 diễn tả sự thật hiển nhiên: If you heat ice, it melts. Loại 1 là điều kiện có thể xảy ra ở hiện tại/tương lai: If it rains, we will stay home.",
"Loại 2 là giả định không có thật ở hiện tại: If I were rich, I would travel. Động từ be dùng were cho mọi ngôi trong văn trang trọng.",
"Loại 3 là giả định trái với quá khứ: If you had studied, you would have passed. Mệnh đề if dùng had + V3, mệnh đề chính would have + V3.",
"Unless = if...not. Khi mệnh đề if đứng sau, không dùng dấu phẩy. Không dùng will/would trong mệnh đề if của loại 1 và 2 thông thường."],
[["If Tri finishes early, he will call you.","Nếu Tri xong sớm, anh ấy sẽ gọi cho bạn."],
["If I were you, I would take a rest.","Nếu tôi là bạn, tôi sẽ nghỉ ngơi."],
["If she had left earlier, she would not have missed the bus.","Nếu cô ấy đi sớm hơn, cô ấy đã không lỡ xe buýt."],
["Unless you hurry, you will be late.","Nếu bạn không nhanh lên, bạn sẽ bị muộn."]],
[["The city or the country",[["A","Would you rather live in the city or the country?","Bạn thích sống ở thành phố hay nông thôn hơn?"],["B","In the country. If I lived there, I would grow vegetables.","Ở nông thôn. Nếu sống ở đó, tôi sẽ trồng rau."],["A","But if you need a hospital, the city is more convenient.","Nhưng nếu cần bệnh viện, thành phố tiện hơn."],["B","True. Unless I had a car, country life would be hard.","Đúng. Nếu không có ô tô, sống ở quê sẽ vất vả."]],"Why does B like the country?",["To grow vegetables","To visit hospitals","To drive every day","To live near shops"],0,"B nói nếu sống ở quê sẽ trồng rau: I would grow vegetables."],
["Vacation",[["A","What will you do if the weather is fine this weekend?","Cuối tuần này nếu trời đẹp bạn sẽ làm gì?"],["B","We will go to the beach. If it rains, we will visit a museum.","Chúng tôi sẽ đi biển. Nếu mưa, chúng tôi sẽ thăm bảo tàng."],["A","If I had more days off, I would join you.","Nếu tôi có nhiều ngày nghỉ hơn, tôi sẽ đi cùng."],["B","Ask your boss. Unless he agrees, you cannot come.","Hãy hỏi sếp. Nếu ông ấy không đồng ý, bạn không đi được."]],"What will B do if it rains?",["Go to the beach","Stay in bed","Visit a museum","Ask the boss"],2,"Nếu mưa, họ sẽ thăm bảo tàng: If it rains, we will visit a museum."]],
["A Trip That Almost Failed","Tri planned a picnic with his friends last Sunday. If the weather had been fine, they would have gone to the lake early. However, dark clouds appeared, so they stayed at home and cooked together. Tri said that if it rained again, they would watch a film instead. In the afternoon the sun came out, and they walked in the park near his house. Everyone agreed that a good plan matters, but being together matters even more.","Tri lên kế hoạch dã ngoại với bạn bè Chủ nhật trước. Nếu thời tiết đẹp, họ đã đến hồ từ sớm. Tuy nhiên mây đen kéo đến nên họ ở nhà nấu ăn cùng nhau. Tri nói nếu trời lại mưa, họ sẽ xem phim thay thế. Buổi chiều nắng lên, họ đi dạo ở công viên gần nhà anh. Mọi người đồng ý kế hoạch tốt là quan trọng, nhưng ở bên nhau còn quan trọng hơn.","Why did they not go to the lake early?",["The lake was closed","Dark clouds appeared","Tri was ill","They had no food"],1,"Mây đen xuất hiện nên họ ở nhà: dark clouds appeared, so they stayed at home."],
["Viết 2-3 câu: một kế hoạch nếu trời đẹp cuối tuần và một ước muốn không có thật ở hiện tại.","If the weather is fine this weekend, I will cycle around the lake with my friends. If I had a small house there, I would stay for a whole week.","Nếu cuối tuần trời đẹp, tôi sẽ đạp xe quanh hồ cùng bạn bè. Nếu tôi có một ngôi nhà nhỏ ở đó, tôi sẽ ở lại cả tuần."],
[["If it _____ tomorrow, we will cancel the trip.",["rains","rained","will rain","would rain"],0,"Điều kiện loại 1, mệnh đề if dùng hiện tại đơn: Nếu mai mưa, chúng ta sẽ hủy chuyến đi."],
["If I _____ rich, I would help many people.",["am","were","will be","have been"],1,"Loại 2 dùng were: Nếu tôi giàu, tôi sẽ giúp nhiều người."],
["If you had listened, you _____ the answer.",["will know","would know","would have known","know"],2,"Loại 3: would have known = Nếu bạn đã lắng nghe, bạn đã biết đáp án."],
["Unless you study harder, you _____ the exam.",["will fail","would fail yesterday","failed","fail yesterday"],0,"Unless = if not, loại 1: Nếu không học chăm hơn, bạn sẽ trượt kỳ thi."],
["If water reaches 100 degrees, it _____.",["boils","would boil yesterday","will boiled","boiled last week"],0,"Loại 0, sự thật: Nếu nước đạt 100 độ, nó sôi."],
["Tri would travel more if he _____ more free time.",["has","had","will have","have"],1,"Loại 2 mệnh đề if dùng quá khứ đơn: Tri sẽ đi du lịch nhiều hơn nếu có nhiều thời gian rảnh."]]],

[24,"Mệnh đề quan hệ","who (người) / which (vật) / that / whose (sở hữu) / where (nơi) / when (lúc) / whom (tân ngữ người)",
["Mệnh đề quan hệ xác định bổ nghĩa thiết yếu cho danh từ phía trước, không dùng dấu phẩy; có thể dùng that thay who/which và lược bỏ đại từ quan hệ khi nó làm tân ngữ.",
"Mệnh đề quan hệ không xác định bổ sung thông tin, đặt giữa hai dấu phẩy, không dùng that và không lược bỏ đại từ quan hệ: My brother, who lives in Hue, is a teacher.",
"whose + danh từ chỉ sở hữu cho cả người và vật; where = in/at which chỉ nơi chốn, when = in/on which chỉ thời gian.",
"Giới từ có thể đứng trước which/whom trong văn trang trọng (the house in which...) hoặc cuối mệnh đề trong văn thường (the house which I live in)."],
[["The man who called you is my uncle.","Người đàn ông gọi cho bạn là chú của tôi."],
["This is the book that Tri lent me.","Đây là cuốn sách Tri cho tôi mượn."],
["The girl whose bike was stolen is crying.","Cô gái bị mất xe đạp đang khóc."],
["Kyoto, where Tri lives, is famous for old temples.","Kyoto, nơi Tri sống, nổi tiếng với những ngôi chùa cổ."]],
[["Work",[["A","Who is the woman who joined our team yesterday?","Người phụ nữ gia nhập nhóm hôm qua là ai?"],["B","She is Ms Lan, whose experience in sales is excellent.","Đó là chị Lan, người có kinh nghiệm bán hàng rất tốt."],["A","Is she the person that the manager mentioned?","Chị ấy có phải người mà quản lý nhắc tới không?"],["B","Yes. The project which she will lead starts on Monday.","Đúng. Dự án chị ấy sẽ phụ trách bắt đầu vào thứ Hai."]],"What will Ms Lan lead?",["A sales course","A project starting on Monday","The whole company","A team in another city"],1,"Dự án chị ấy phụ trách bắt đầu thứ Hai: The project which she will lead starts on Monday."],
["Being late",[["A","Sorry I am late. The bus which I usually take was full.","Xin lỗi tôi đến muộn. Chiếc xe buýt tôi thường đi đã đầy khách."],["B","That is the reason why many people leave earlier.","Đó là lý do nhiều người đi sớm hơn."],["A","The road where the accident happened was blocked too.","Con đường nơi xảy ra tai nạn cũng bị tắc."],["B","Never mind. The meeting, which started at nine, has just ended.","Không sao. Cuộc họp bắt đầu lúc chín giờ vừa kết thúc."]],"Why was A late?",["A woke up late","The usual bus was full and a road was blocked","The meeting ended early","A lost the way"],1,"Xe buýt đầy khách và đường nơi tai nạn bị tắc khiến A đến muộn."]],
["The Teacher Who Changed My Life","When Tri was fifteen, he met a teacher who believed in every student. She was the person whose lessons made difficult grammar feel simple. The classroom where she taught was always full of questions and laughter. One day, she gave Tri a notebook which he still keeps today. Inside, she had written a short message that encouraged him never to give up. Years later, Tri became a teacher himself, hoping to help others in the same warm way.","Khi Tri mười lăm tuổi, anh gặp một cô giáo tin tưởng mọi học sinh. Cô là người mà những bài giảng khiến ngữ pháp khó trở nên đơn giản. Lớp học nơi cô dạy luôn đầy câu hỏi và tiếng cười. Một hôm, cô tặng Tri cuốn sổ mà anh vẫn giữ đến nay. Bên trong, cô viết lời nhắn ngắn khích lệ anh đừng bao giờ bỏ cuộc. Nhiều năm sau, Tri trở thành giáo viên, mong giúp người khác bằng sự ấm áp ấy.","What does Tri still keep today?",["A photograph","A notebook from his teacher","An old grammar book","A letter from a friend"],1,"Tri vẫn giữ cuốn sổ cô tặng: a notebook which he still keeps today."],
["Viết 2-3 câu giới thiệu một người và một nơi quan trọng với bạn, dùng mệnh đề quan hệ.","My grandmother, who lives in a small village, is the kindest person that I know. The house where she lives has a garden full of flowers.","Bà tôi, người sống ở một ngôi làng nhỏ, là người hiền nhất mà tôi biết. Ngôi nhà nơi bà sống có khu vườn đầy hoa."],
[["The student _____ won the prize is my friend.",["which","who","whose","where"],1,"who thay cho người làm chủ ngữ: Học sinh giành giải là bạn tôi."],
["This is the house _____ I was born.",["which","who","where","whose"],2,"where chỉ nơi chốn: Đây là ngôi nhà nơi tôi sinh ra."],
["The boy _____ father is a doctor sits next to me.",["who","whom","whose","which"],2,"whose + danh từ chỉ sở hữu: Cậu bé có bố là bác sĩ ngồi cạnh tôi."],
["The film _____ we watched last night was moving.",["who","that","where","when"],1,"that thay cho vật làm tân ngữ: Bộ phim chúng ta xem tối qua rất cảm động."],
["My sister, _____ lives abroad, calls me every week.",["that","who","which","where"],1,"Mệnh đề không xác định về người dùng who, không dùng that: Chị tôi, người sống ở nước ngoài, gọi cho tôi mỗi tuần."],
["I remember the day _____ we first met.",["where","who","when","which person"],2,"when chỉ thời gian: Tôi nhớ ngày chúng ta gặp nhau lần đầu."]]],

[25,"Các dạng so sánh","as + adj/adv + as | adj-er/more adj + than | the adj-est/the most adj",
["So sánh bằng: as + tính từ/trạng từ + as; phủ định not as/so...as. So sánh hơn: tính từ ngắn thêm -er, tính từ dài dùng more, theo sau là than.",
"So sánh nhất: the + tính từ ngắn thêm -est hoặc the most + tính từ dài; thường đi với in + nơi chốn, of + nhóm.",
"Bất quy tắc: good/well → better → best; bad/badly → worse → worst; far → farther/further → farthest/furthest; little → less → least.",
"Nhấn mạnh so sánh hơn bằng much, far, a lot; tính từ hai âm tiết tận cùng -y đổi y thành i rồi thêm -er/-est: happy → happier → happiest."],
[["Tri is as tall as his brother.","Tri cao bằng anh trai của mình."],
["This exercise is easier than the last one.","Bài tập này dễ hơn bài trước."],
["She is the most careful student in our class.","Cô ấy là học sinh cẩn thận nhất lớp chúng tôi."],
["Today is much hotter than yesterday.","Hôm nay nóng hơn hôm qua nhiều."]],
[["Nature",[["A","Is the river near your village as wide as this one?","Con sông gần làng bạn có rộng bằng con sông này không?"],["B","No, it is narrower, but the water is cleaner.","Không, nó hẹp hơn nhưng nước sạch hơn."],["A","The mountains here are the highest in the area.","Núi ở đây là cao nhất vùng này."],["B","Yes, and the air is fresher than in the city.","Đúng, và không khí trong lành hơn ở thành phố."]],"How is B's river different from this one?",["It is wider and dirtier","It is narrower and cleaner","It is the longest in the area","It is near the sea"],1,"Sông của B hẹp hơn nhưng sạch hơn: narrower, but the water is cleaner."],
["Emotions",[["A","You look happier today than yesterday.","Hôm nay bạn trông vui hơn hôm qua."],["B","I passed my exam, so I feel much more relaxed.","Tôi đậu kỳ thi nên cảm thấy thư giãn hơn nhiều."],["A","That was the hardest test of the year, was it not?","Đó là bài kiểm tra khó nhất năm, phải không?"],["B","Yes, but now I am as confident as my classmates.","Đúng, nhưng giờ tôi tự tin bằng các bạn cùng lớp."]],"Why does B feel more relaxed?",["B slept longer","B passed the exam","B met classmates","B took an easier test"],1,"B đậu kỳ thi nên thư giãn hơn: I passed my exam, so I feel much more relaxed."]],
["Two Towns","Tri visited two towns during his holiday. The first town was bigger and busier than the second one, with wider streets and taller buildings. However, the second town was quieter and its people were friendlier. The food there was also cheaper, and the market was the most colourful place Tri had ever seen. In the end, he liked the smaller town more, because life there felt slower and happier than in the crowded city.","Tri thăm hai thị trấn trong kỳ nghỉ. Thị trấn đầu lớn và nhộn nhịp hơn thị trấn thứ hai, với đường rộng hơn và nhà cao hơn. Tuy nhiên thị trấn thứ hai yên tĩnh hơn và người dân thân thiện hơn. Đồ ăn ở đó cũng rẻ hơn, chợ là nơi nhiều màu sắc nhất Tri từng thấy. Cuối cùng anh thích thị trấn nhỏ hơn vì cuộc sống ở đó chậm rãi và hạnh phúc hơn thành phố đông đúc.","Why did Tri like the smaller town more?",["It had taller buildings","Life there felt slower and happier","It was busier","Its streets were wider"],1,"Cuộc sống ở đó chậm rãi và hạnh phúc hơn: life there felt slower and happier."],
["Viết 2-3 câu so sánh hai nơi hoặc hai mùa mà bạn biết.","Summer in my hometown is hotter than spring, but the evenings are as pleasant as autumn evenings. Winter is the coldest season of the year.","Mùa hè ở quê tôi nóng hơn mùa xuân, nhưng buổi tối dễ chịu như tối mùa thu. Mùa đông là mùa lạnh nhất trong năm."],
[["My bag is _____ than yours.",["heavy","heavier","heaviest","more heavy"],1,"So sánh hơn của heavy là heavier: Túi của tôi nặng hơn túi của bạn."],
["She sings as _____ as a professional singer.",["beautiful","beautifully","more beautifully","most beautifully"],1,"as + trạng từ + as: Cô ấy hát hay như ca sĩ chuyên nghiệp."],
["This is _____ building in the city.",["tallest","the tallest","taller","most tall"],1,"So sánh nhất cần the: Đây là tòa nhà cao nhất thành phố."],
["His English is _____ than mine now.",["good","better","best","more good"],1,"good → better: Tiếng Anh của anh ấy giờ tốt hơn của tôi."],
["The test was much _____ than I expected.",["difficult","more difficult","most difficult","difficulty"],1,"much + so sánh hơn: Bài kiểm tra khó hơn tôi nghĩ nhiều."],
["Of the three sisters, Lan is _____.",["young","younger","the youngest","more young"],2,"So sánh nhất trong nhóm ba người: Trong ba chị em, Lan trẻ nhất."]]],

[26,"So sánh kép","The + so sánh hơn..., the + so sánh hơn... | adj-er and adj-er | more and more + adj",
["So sánh kép đồng tiến: The + dạng so sánh hơn + mệnh đề, the + dạng so sánh hơn + mệnh đề: The harder you study, the better your results are.",
"Khi tính từ đứng một mình có thể rút gọn: The sooner, the better (Càng sớm càng tốt); The more, the merrier (Càng đông càng vui).",
"Càng ngày càng: tính từ ngắn lặp dạng -er and -er (colder and colder); tính từ dài dùng more and more + tính từ (more and more interesting).",
"Với danh từ dùng more and more + danh từ số nhiều/không đếm được: more and more people. Tránh dùng the most trong cấu trúc the...the..."],
[["The more Tri practises, the more confident he becomes.","Tri càng luyện tập, anh ấy càng tự tin."],
["The earlier we leave, the less traffic we will meet.","Chúng ta đi càng sớm, càng ít gặp tắc đường."],
["It is getting colder and colder.","Trời đang càng ngày càng lạnh."],
["English is becoming more and more important for my job.","Tiếng Anh đang ngày càng quan trọng đối với công việc của tôi."]],
[["Traffic",[["A","The traffic is getting worse and worse in this city.","Giao thông ở thành phố này ngày càng tệ hơn."],["B","Yes. The more cars there are, the slower everyone moves.","Đúng. Càng nhiều ô tô, mọi người di chuyển càng chậm."],["A","If we take the train, the earlier we arrive, the better.","Nếu đi tàu, chúng ta đến càng sớm càng tốt."],["B","Agreed. More and more people are using public transport now.","Đồng ý. Ngày càng nhiều người dùng phương tiện công cộng."]],"What happens when there are more cars?",["Everyone moves faster","Everyone moves more slowly","Trains stop running","Roads become wider"],1,"Càng nhiều ô tô càng chậm: The more cars there are, the slower everyone moves."],
["Eating out",[["A","This restaurant is becoming more and more popular.","Nhà hàng này ngày càng nổi tiếng."],["B","The tastier the food is, the longer people wait for a table.","Đồ ăn càng ngon, người ta càng chờ bàn lâu."],["A","Last week the queue got longer and longer.","Tuần trước hàng chờ càng lúc càng dài."],["B","The sooner we book, the better our seats will be.","Chúng ta đặt chỗ càng sớm, chỗ ngồi càng tốt."]],"Why do people wait longer at the restaurant?",["The food is tastier","The prices are lower","It opens earlier","It has more tables"],0,"Đồ ăn càng ngon càng chờ lâu: The tastier the food is, the longer people wait."]],
["Learning Step by Step","When Tri started learning English, every lesson seemed difficult. The more he listened, the easier the words became. His vocabulary grew larger and larger because he read a little every day. At first, speaking made him nervous, but the more often he practised with friends, the less afraid he felt. Now English is more and more useful in his work. Tri believes that small steps, repeated daily, bring the biggest change over time.","Khi Tri bắt đầu học tiếng Anh, bài học nào cũng khó. Anh càng nghe, từ vựng càng dễ. Vốn từ của anh ngày càng lớn vì anh đọc một ít mỗi ngày. Ban đầu nói khiến anh lo lắng, nhưng càng luyện với bạn bè, anh càng bớt sợ. Nay tiếng Anh ngày càng hữu ích trong công việc. Tri tin rằng những bước nhỏ lặp lại hằng ngày mang lại thay đổi lớn nhất theo thời gian.","Why did Tri's vocabulary grow?",["He read a little every day","He stopped speaking","He bought many dictionaries","He travelled abroad"],0,"Vốn từ lớn lên vì anh đọc một ít mỗi ngày: because he read a little every day."],
["Viết 2-3 câu dùng so sánh kép về việc học hoặc cuộc sống.","The more I read, the more words I remember. My listening is getting better and better because I practise every morning.","Tôi càng đọc, càng nhớ nhiều từ. Kỹ năng nghe của tôi ngày càng tốt vì tôi luyện mỗi sáng."],
[["The harder you work, _____ you will succeed.",["the more likely","more likely","the most likely","likely"],0,"The + so sánh hơn..., the + so sánh hơn...: Bạn càng chăm chỉ, càng dễ thành công."],
["It is getting _____ and hotter every summer.",["hot","hotter","hottest","more hot"],1,"Tính từ ngắn: hotter and hotter = càng ngày càng nóng."],
["The more money he earns, _____ he spends.",["the more","more","the most","most"],0,"The more..., the more...: Anh ấy càng kiếm nhiều tiền, càng tiêu nhiều."],
["This problem is becoming more and _____ complicated.",["most","more","much","many"],1,"more and more + tính từ dài: Vấn đề này ngày càng phức tạp."],
["_____ we start, the sooner we finish.",["The earlier","Earlier","The earliest","More early"],0,"The earlier..., the sooner...: Chúng ta bắt đầu càng sớm, kết thúc càng sớm."],
["More and more students _____ online nowadays.",["studies","study","studying","studied yesterday"],1,"more and more + danh từ số nhiều + động từ số nhiều: Ngày càng nhiều học sinh học trực tuyến."]]],

[27,"Giả định thức","suggest/insist/demand that S (should) V | wish + QKĐ/QKHT | If I were... | It's time S + QKĐ",
["Sau suggest, recommend, insist, demand, require + that, động từ ở dạng nguyên thể không chia (hoặc should + V), kể cả ngôi thứ ba số ít: I suggest that he go now.",
"wish + quá khứ đơn diễn tả ước muốn trái hiện tại (I wish I knew); wish + had V3 tiếc nuối quá khứ; wish + would phàn nàn/mong ai thay đổi.",
"If I were you... dùng were cho mọi ngôi. It's time / It's high time + S + quá khứ đơn: It's time we left (Đã đến lúc chúng ta đi).",
"would rather + S + quá khứ đơn khi muốn người khác làm gì: I'd rather you stayed. as if/as though + quá khứ đơn chỉ điều không thật: He talks as if he knew everything."],
[["The doctor suggested that Tri rest for two days.","Bác sĩ đề nghị Tri nghỉ ngơi hai ngày."],
["I wish I could speak English fluently.","Tôi ước mình nói tiếng Anh lưu loát."],
["It is time we went home.","Đã đến lúc chúng ta về nhà."],
["She acts as if she were the manager.","Cô ấy hành xử như thể mình là quản lý."]],
[["Pollution",[["A","The river looks dirty. I wish people stopped throwing rubbish into it.","Con sông trông bẩn. Tôi ước mọi người ngừng vứt rác xuống đó."],["B","The council insists that factories treat their waste water.","Hội đồng yêu cầu các nhà máy xử lý nước thải."],["A","It is time we protected our environment seriously.","Đã đến lúc chúng ta bảo vệ môi trường nghiêm túc."],["B","I would rather you joined our clean-up day this Sunday.","Tôi mong bạn tham gia ngày dọn vệ sinh Chủ nhật này."]],"What does the council insist on?",["Closing all factories","Factories treating their waste water","People swimming in the river","Building a new council"],1,"Hội đồng yêu cầu nhà máy xử lý nước thải: insists that factories treat their waste water."],
["Love",[["A","I wish I had told her my feelings earlier.","Tôi ước mình đã nói cảm xúc với cô ấy sớm hơn."],["B","If I were you, I would write her a sincere letter.","Nếu là bạn, tôi sẽ viết cho cô ấy một lá thư chân thành."],["A","She talks as if she only saw me as a friend.","Cô ấy nói như thể chỉ xem tôi là bạn."],["B","It is time you were honest with yourself.","Đã đến lúc bạn thành thật với chính mình."]],"What does B advise A to do?",["Forget her at once","Write her a sincere letter","Wait another year","Ask her friend"],1,"B khuyên viết thư chân thành: I would write her a sincere letter."]],
["A Wish for the Town","Tri wished his town were cleaner and greener. The river, which had once been clear, was now full of plastic. At a local meeting, he suggested that every family sort its rubbish and that shops stop giving free plastic bags. Some people acted as if the problem were not theirs, but many agreed. It was time everyone took responsibility. Within three months, the streets looked brighter, and Tri wished other towns would follow the same simple example.","Tri ước thị trấn của mình sạch và xanh hơn. Con sông từng trong nay đầy rác nhựa. Tại buổi họp địa phương, anh đề nghị mỗi gia đình phân loại rác và cửa hàng ngừng phát túi nhựa miễn phí. Một số người hành xử như thể vấn đề không phải của họ, nhưng nhiều người đồng ý. Đã đến lúc mọi người có trách nhiệm. Trong ba tháng, đường phố sáng sủa hơn, và Tri mong các thị trấn khác noi theo tấm gương đơn giản ấy.","What did Tri suggest at the meeting?",["Families sort rubbish and shops stop free plastic bags","People move to another town","The river be closed","Shops sell more plastic"],0,"Tri đề nghị phân loại rác và ngừng túi nhựa miễn phí: sort its rubbish... stop giving free plastic bags."],
["Viết 2-3 câu: một điều ước về hiện tại và một đề nghị dùng giả định thức.","I wish I lived near the sea so that I could walk on the beach every morning. I suggest that my friends join me for a trip there this summer.","Tôi ước sống gần biển để đi dạo trên bãi biển mỗi sáng. Tôi đề nghị bạn bè cùng tôi đi một chuyến đến đó mùa hè này."],
[["I suggest that he _____ earlier tomorrow.",["comes","come","came","coming"],1,"suggest that + S + V nguyên thể: Tôi đề nghị anh ấy đến sớm hơn ngày mai."],
["I wish I _____ the answer now.",["know","knew","will know","have knew"],1,"wish + quá khứ đơn cho hiện tại: Tôi ước mình biết đáp án lúc này."],
["It is high time you _____ your homework.",["start","started","starts","starting"],1,"It's time + S + quá khứ đơn: Đã đến lúc bạn bắt đầu làm bài tập."],
["If I _____ you, I would apologise.",["am","was being","were","be"],2,"If I were you: Nếu tôi là bạn, tôi sẽ xin lỗi."],
["She wishes she _____ harder last year.",["studied","had studied","studies","study"],1,"wish + had V3 tiếc quá khứ: Cô ấy ước năm ngoái mình đã học chăm hơn."],
["I would rather you _____ here tonight.",["stay","stayed","stays","staying"],1,"would rather + S + quá khứ đơn: Tôi muốn bạn ở lại đây tối nay."]]],

[28,"Những câu thường gặp trong giao tiếp","Nice to meet you. / Thank you very much. / Could you...? / Would you like...? / I'm sorry.",
["Chào hỏi, giới thiệu: How are you? - I'm fine, thanks. Nice to meet you. - Nice to meet you too. Lời chào theo thời gian: Good morning/afternoon/evening; Good night chỉ dùng khi chia tay buổi tối.",
"Cảm ơn và đáp lại: Thank you very much. - You're welcome / My pleasure / Don't mention it. Xin lỗi: I'm sorry. - That's all right / Never mind / No problem.",
"Yêu cầu lịch sự: Could you... please? Would you mind + V-ing? Đáp đồng ý: Certainly / Of course; từ chối khéo: I'm sorry, but... kèm lý do.",
"Đề nghị, mời: Would you like...? Shall I...? How about + V-ing? Đáp nhận: Yes, please / That sounds great; từ chối: No, thank you. Chúc tụng: Good luck! Congratulations! Happy birthday!"],
[["Nice to meet you, Tri. I have heard a lot about you.","Rất vui được gặp bạn, Tri. Tôi đã nghe nhiều về bạn."],
["Thank you very much for your help.","Cảm ơn bạn rất nhiều vì đã giúp đỡ."],
["Could you show me the way to the station, please?","Bạn làm ơn chỉ đường đến ga cho tôi được không?"],
["Would you like a cup of tea? - Yes, please.","Bạn dùng một tách trà nhé? - Vâng, cảm ơn."]],
[["Greetings and thanks",[["A","Good morning. How are you today?","Chào buổi sáng. Hôm nay bạn thế nào?"],["B","I'm very well, thank you. And you?","Tôi rất khỏe, cảm ơn. Còn bạn?"],["A","I'm fine. Thank you for the book you lent me.","Tôi khỏe. Cảm ơn cuốn sách bạn cho tôi mượn."],["B","You're welcome. I hope you enjoy it.","Không có gì. Mong bạn thích nó."]],"How does B reply to A's thanks?",["I'm sorry","You're welcome","Good night","See you later"],1,"Đáp lại lời cảm ơn: You're welcome = Không có gì."],
["Requests and offers",[["A","Excuse me, could you open the window, please?","Xin lỗi, bạn mở cửa sổ giúp tôi được không?"],["B","Certainly. Would you like some water as well?","Chắc chắn rồi. Bạn có muốn uống chút nước không?"],["A","No, thank you. I have just had some.","Không, cảm ơn. Tôi vừa uống rồi."],["B","All right. Please let me know if you need anything.","Được rồi. Cần gì cứ cho tôi biết nhé."]],"What does B offer A?",["Some water","A window","A book","A seat"],0,"B mời nước: Would you like some water as well?"]],
["A Polite Morning","Tri arrived at his new office early on Monday morning. He smiled and said good morning to everyone he met. When a colleague showed him his desk, Tri thanked her warmly. Later, he asked if she could help him with the computer, and she replied that she would be happy to. At lunch, Tri offered her a cup of coffee to show his thanks. By the end of the day, he felt welcome, because small polite words had made a big difference.","Tri đến văn phòng mới sớm vào sáng thứ Hai. Anh mỉm cười chào buổi sáng mọi người anh gặp. Khi một đồng nghiệp chỉ bàn làm việc, Tri cảm ơn cô nồng nhiệt. Sau đó anh hỏi cô có thể giúp dùng máy tính không, cô đáp rất sẵn lòng. Buổi trưa, Tri mời cô một tách cà phê để cảm ơn. Cuối ngày anh cảm thấy được chào đón, vì những lời lịch sự nhỏ đã tạo khác biệt lớn.","How did Tri show his thanks at lunch?",["He bought a computer","He offered his colleague a cup of coffee","He left early","He wrote a long letter"],1,"Tri mời đồng nghiệp cà phê để cảm ơn: offered her a cup of coffee to show his thanks."],
["Viết 2-3 câu giao tiếp: chào một người bạn mới và cảm ơn vì một sự giúp đỡ.","Hello, my name is Tri. Nice to meet you. Thank you very much for showing me around the school.","Xin chào, tôi tên Tri. Rất vui được gặp bạn. Cảm ơn bạn rất nhiều đã dẫn tôi tham quan trường."],
[["— Thank you very much for your help. — _____",["You're welcome.","I'm sorry.","Good night.","Never mind me."],0,"Đáp lời cảm ơn: You're welcome = Không có gì. Cảm ơn bạn rất nhiều vì đã giúp."],
["— I'm sorry I'm late. — _____",["Congratulations!","That's all right.","Yes, please.","How do you do?"],1,"Đáp lời xin lỗi: That's all right = Không sao đâu. Xin lỗi tôi đến muộn."],
["— Would you like some coffee? — _____",["Yes, please.","I am coffee.","No, I am not.","Thanks you."],0,"Nhận lời mời: Yes, please = Vâng, cảm ơn. Bạn dùng cà phê nhé?"],
["— Could you pass me the salt, please? — _____",["Certainly. Here you are.","I am fine.","Nice to meet you.","Good luck!"],0,"Đáp yêu cầu lịch sự: Certainly. Here you are = Chắc chắn rồi, của bạn đây."],
["— I have just passed my driving test! — _____",["I'm sorry.","Congratulations!","Excuse me.","You're welcome."],1,"Chúc mừng tin vui: Congratulations! = Chúc mừng! Tôi vừa đậu thi lái xe."],
["— How are you? — _____",["I'm fine, thanks.","I am twenty.","Yes, I am.","Here you are."],0,"Hỏi thăm sức khỏe: I'm fine, thanks = Tôi khỏe, cảm ơn."]]],

[29,"Những tình huống giao tiếp thường gặp và cách đáp lại","I'd like to book... / What's the matter? / How much is it? / Can I try it on? / Which platform...?",
["Khách sạn: I'd like to book a room for two nights. Do you have a single/double room? Is breakfast included? What time is check-out?",
"Khám bệnh: What's the matter? - I have a headache/a sore throat/a temperature. Bác sĩ dặn: Take this medicine twice a day. You should rest.",
"Mua sắm, ăn uống: How much is it? Can I try it on? Do you have a smaller size? I'd like the chicken, please. Could we have the bill, please?",
"Đi lại, hỏi đường: Which platform does the train leave from? How long does it take? Go straight ahead, then turn left. It's on your right, opposite the bank."],
[["I'd like to book a double room for Tri for two nights.","Tôi muốn đặt một phòng đôi cho Tri trong hai đêm."],
["What's the matter? - I have a bad headache.","Bạn bị sao vậy? - Tôi bị đau đầu dữ dội."],
["Excuse me, how much is this shirt? Can I try it on?","Xin lỗi, chiếc áo này bao nhiêu? Tôi thử được không?"],
["Could we have the bill, please? The food was delicious.","Cho chúng tôi xin hóa đơn được không? Đồ ăn rất ngon."]],
[["At the hotel",[["A","Good evening. I'd like to book a single room for tonight.","Chào buổi tối. Tôi muốn đặt một phòng đơn cho tối nay."],["B","Certainly. Is breakfast included in your plan, or would you like to add it?","Chắc chắn rồi. Bữa sáng đã gồm trong gói của bạn chưa, hay bạn muốn thêm?"],["A","Please add it. What time is check-out tomorrow?","Hãy thêm giúp tôi. Mai mấy giờ trả phòng?"],["B","Check-out is at eleven. Here is your key card, room 305.","Trả phòng lúc mười một giờ. Đây là thẻ khóa của bạn, phòng 305."]],"What time is check-out?",["At nine","At ten","At eleven","At twelve"],2,"Trả phòng lúc mười một giờ: Check-out is at eleven."],
["Seeing a doctor",[["A","Good morning, doctor. I have had a sore throat since yesterday.","Chào bác sĩ. Tôi bị đau họng từ hôm qua."],["B","Let me check your temperature. Do you have a cough as well?","Để tôi đo nhiệt độ cho bạn. Bạn có ho nữa không?"],["A","Yes, a little. Should I take any medicine?","Có, một chút. Tôi có cần uống thuốc không?"],["B","Take this medicine twice a day and drink plenty of warm water.","Uống thuốc này hai lần mỗi ngày và uống nhiều nước ấm."]],"How often should A take the medicine?",["Once a day","Twice a day","Three times a day","Every hour"],1,"Uống hai lần mỗi ngày: Take this medicine twice a day."]],
["A Night in a New Town","Tri arrived in a new town late in the evening and looked for a hotel near the station. At the reception desk, he asked for a quiet single room and whether breakfast was included. The receptionist smiled, gave him a key card and explained that check-out was at eleven. Although Tri was tired, he felt relaxed because the staff were friendly. After a hot shower, he slept well and woke up ready to explore the town the next morning.","Tri đến một thị trấn mới vào buổi tối muộn và tìm khách sạn gần ga. Ở quầy lễ tân, anh hỏi phòng đơn yên tĩnh và bữa sáng có gồm không. Nhân viên mỉm cười, đưa thẻ khóa và giải thích trả phòng lúc mười một giờ. Dù mệt, Tri thấy thư giãn vì nhân viên thân thiện. Sau khi tắm nước nóng, anh ngủ ngon và thức dậy sẵn sàng khám phá thị trấn sáng hôm sau.","What did Tri ask at the reception desk?",["For a quiet single room and about breakfast","For a taxi to the airport","For a doctor","For a bigger town map"],0,"Tri hỏi phòng đơn yên tĩnh và bữa sáng: a quiet single room and whether breakfast was included."],
["Viết 2-3 câu đóng vai khách đặt phòng khách sạn hoặc bệnh nhân nói triệu chứng.","Good afternoon. I'd like to book a double room for two nights. Is breakfast included, and what time is check-out?","Chào buổi chiều. Tôi muốn đặt phòng đôi hai đêm. Bữa sáng có gồm không và mấy giờ trả phòng?"],
[["— I'd like to book a room for two nights. — _____",["Certainly. Single or double?","Take this medicine.","Turn left at the bank.","It is on your right."],0,"Đặt phòng khách sạn, lễ tân hỏi: Single or double? = Phòng đơn hay phòng đôi?"],
["— What's the matter with you? — _____",["I have a temperature.","It is fifty dollars.","Room 305, please.","The bill, please."],0,"Nói triệu chứng: I have a temperature = Tôi bị sốt. Bạn bị sao vậy?"],
["— How much is this jacket? — _____",["You should rest.","It is forty dollars.","Check-out is at eleven.","Go straight ahead."],1,"Hỏi giá, đáp giá tiền: It is forty dollars = Bốn mươi đô la."],
["— Excuse me, where is the nearest bank? — _____",["Go straight and turn left.","Yes, please.","Twice a day.","Congratulations!"],0,"Chỉ đường: Go straight and turn left = Đi thẳng rồi rẽ trái."],
["— Could we have the bill, please? — _____",["Certainly. Here you are.","I have a headache.","Single or double?","Nice to meet you."],0,"Xin hóa đơn, phục vụ đáp: Certainly. Here you are = Chắc chắn rồi, của quý khách đây."],
["— Can I try this dress on? — _____",["Of course. The changing room is over there.","You should take medicine.","It leaves from platform two.","You're welcome."],0,"Thử đồ: The changing room is over there = Phòng thử đồ ở đằng kia."]]],

[30,"Thành ngữ, tục ngữ trong giao tiếp","break the ice / piece of cake / under the weather / Practice makes perfect. / Actions speak louder than words.",
["Thành ngữ là cụm từ nghĩa bóng, không dịch từng chữ: break the ice = phá vỡ sự ngượng ngùng ban đầu; a piece of cake = việc rất dễ; under the weather = cảm thấy không khỏe.",
"Thành ngữ thường gặp: once in a blue moon = rất hiếm khi; cost an arm and a leg = rất đắt; hit the books = bắt đầu học chăm; call it a day = kết thúc công việc hôm nay.",
"Tục ngữ đúc kết kinh nghiệm sống: Practice makes perfect (Có công mài sắt có ngày nên kim); Better late than never (Muộn còn hơn không); Honesty is the best policy (Thật thà là thượng sách).",
"Dùng thành ngữ/tục ngữ đúng ngữ cảnh thân mật; tránh lạm dụng trong văn trang trọng và luôn kiểm tra nghĩa bóng trước khi dùng."],
[["The test was a piece of cake for Tri.","Bài kiểm tra dễ như ăn bánh đối với Tri."],
["I feel a bit under the weather today.","Hôm nay tôi cảm thấy hơi không khỏe."],
["Practice makes perfect, so speak English every day.","Có công mài sắt có ngày nên kim, hãy nói tiếng Anh mỗi ngày."],
["Actions speak louder than words.","Hành động có giá trị hơn lời nói."]],
[["Idioms in daily life",[["A","How was your driving test?","Bài thi lái xe của bạn thế nào?"],["B","It was a piece of cake. I passed easily.","Dễ như ăn bánh. Tôi đậu dễ dàng."],["A","Great! But you look under the weather today.","Tuyệt! Nhưng hôm nay trông bạn hơi mệt."],["B","I stayed up late. I will call it a day early tonight.","Tôi thức khuya. Tối nay tôi sẽ nghỉ sớm."]],"What does a piece of cake mean here?",["Very expensive","Very easy","Very sweet","Very long"],1,"a piece of cake nghĩa là rất dễ: It was a piece of cake. I passed easily."],
["Proverbs and advice",[["A","I keep making mistakes when I speak English.","Tôi cứ mắc lỗi khi nói tiếng Anh."],["B","Do not give up. Practice makes perfect.","Đừng bỏ cuộc. Có công mài sắt có ngày nên kim."],["A","I wanted to start last year, but I delayed it.","Tôi muốn bắt đầu từ năm ngoái nhưng cứ trì hoãn."],["B","Better late than never. Start today and keep going.","Muộn còn hơn không. Hãy bắt đầu hôm nay và tiếp tục."]],"What advice does B give A?",["Stop speaking English","Start today because better late than never","Wait until next year","Only study grammar"],1,"B khuyên bắt đầu hôm nay: Better late than never. Start today."]],
["Words That Encourage","When Tri began his new job, he felt nervous during the first week. His manager smiled and told him to break the ice by introducing himself to the team. Some tasks were a piece of cake, while others took time to learn. Whenever Tri wanted to give up, he remembered that practice makes perfect. He also learned that actions speak louder than words, so he helped his colleagues whenever he could. Slowly, the office began to feel like a second home.","Khi Tri bắt đầu công việc mới, anh lo lắng trong tuần đầu. Quản lý mỉm cười bảo anh phá vỡ sự ngượng ngùng bằng cách giới thiệu bản thân với nhóm. Một số việc dễ như ăn bánh, việc khác cần thời gian học. Mỗi khi muốn bỏ cuộc, Tri nhớ rằng có công mài sắt có ngày nên kim. Anh cũng học được hành động hơn lời nói, nên giúp đồng nghiệp khi có thể. Dần dần văn phòng trở thành ngôi nhà thứ hai.","How did Tri break the ice at work?",["By buying cake","By introducing himself to the team","By working alone","By arriving late"],1,"Tri giới thiệu bản thân với nhóm: introducing himself to the team."],
["Viết 2-3 câu dùng một thành ngữ và một tục ngữ để động viên bạn bè.","Do not worry about the exam; with good preparation it will be a piece of cake. Remember that practice makes perfect, so review a little every day.","Đừng lo về kỳ thi; chuẩn bị tốt thì nó sẽ dễ như ăn bánh. Hãy nhớ có công mài sắt có ngày nên kim, ôn một ít mỗi ngày nhé."],
[["The homework was a piece of cake. It was _____.",["very easy","very expensive","very long","impossible"],0,"a piece of cake = rất dễ: Bài tập về nhà rất dễ."],
["I am feeling under the weather, so I will _____.",["run a marathon","stay home and rest","buy a cake","speak louder"],1,"under the weather = không khỏe, nên ở nhà nghỉ ngơi."],
["We only eat out once in a blue moon. We eat out _____.",["every day","very rarely","twice a day","at noon"],1,"once in a blue moon = rất hiếm khi: Chúng tôi rất hiếm khi ăn ngoài."],
["That car costs an arm and a leg. It is _____.",["very cheap","very expensive","very old","very small"],1,"cost an arm and a leg = rất đắt: Chiếc xe đó rất đắt."],
["— I am afraid of making mistakes. — Remember, _____.",["practice makes perfect","actions are cakes","better never than late","honesty is expensive"],0,"Practice makes perfect = Có công mài sắt có ngày nên kim, lời động viên khi sợ mắc lỗi."],
["He promised to help but did nothing. Actions speak _____ than words.",["louder","quieter","slower","cheaper"],0,"Actions speak louder than words = Hành động có giá trị hơn lời nói."]]]
];
const GRAMMAR_UNITS = [].concat(UNITS_A, UNITS_B, UNITS_C);
const UNIT_TABS = [
  ['grammar', 'grammar', 'I. Grammar'],
  ['listen', 'listen', 'II. Listening and speaking'],
  ['read', 'read', 'III. Reading'],
  ['write', 'write', 'IV. Writing']
];
let unitCur = null;
let unitTab = 'grammar';
function unitByNo(n) { return GRAMMAR_UNITS.find(u => u[0] === n) || null; }
function unitText(t) {
  if (!currentUser || !t) return t;
  const account = String(currentUser.displayName || '').trim();
  if (!account || account.length > 40 || account.includes('@')) return t;
  return replaceSampleName(String(t), account);
}
function unitRec(n) { return (S.units || {})[n] || {}; }
function viewUnits() {
  const done = GRAMMAR_UNITS.filter(u => unitRec(u[0]).done).length;
  const cards = GRAMMAR_UNITS.map(u => {
    const r = unitRec(u[0]);
    const secs = r.sections || {};
    const secDone = UNIT_TABS.filter(t => secs[t[0]]).length;
    return `<button class="unit-card ${r.done ? 'done' : ''}" onclick="openUnit(${u[0]})">
      <span class="unit-card-top"><span class="unit-no">Unit ${u[0]}</span>${r.done ? '<span class="pill ok">✓ ĐÃ HỌC</span>' : r.best != null ? `<span class="pill gold">Cao nhất ${r.best}%</span>` : ''}</span>
      <b class="unit-card-title">${esc(u[1])}</b>
      <span class="unit-card-formula">${esc(u[2])}</span>
      <span class="unit-card-topics">${esc(u[5][0][0])} · ${esc(u[5][1][0])}</span>
      <span class="progress"><i style="width:${Math.round(secDone / 4 * 100)}%"></i></span>
      <span class="unit-card-meta">${secDone}/4 phần đã luyện</span>
    </button>`;
  }).join('');
  return `<div class="card"><h2>${jjIcon('grammar', 26)} Lộ trình Unit ngữ pháp 1–30</h2>
    <div class="mut" style="margin-top:6px">Đã hoàn thành ${done}/30 Unit. Mỗi Unit gồm Grammar · Listening and speaking · Reading · Writing.</div></div>
  <div class="unit-grid" style="margin-top:18px">${cards}</div>`;
}
function unitTabsHtml(u) {
  const tabs = UNIT_TABS.concat([['practice', 'write', 'Bài tập']]);
  return `<div class="unit-tabs" role="tablist">${tabs.map(([id, ic, name]) =>
    `<button role="tab" class="${unitTab === id ? 'on' : ''}" onclick="openUnit(${u[0]},'${id}')">${jjIcon(ic, 18)} ${name}</button>`).join('')}</div>`;
}
window.openUnit = function (n, tab, fromRoute) {
  const u = unitByNo(Number(n));
  if (!u) { view = 'units'; render(); return; }
  unitCur = u[0];
  unitTab = UNIT_TABS.some(t => t[0] === tab) || tab === 'practice' ? tab : 'grammar';
  view = 'units';
  if (!fromRoute) navPush('unit/' + u[0] + '/' + unitTab);
  renderNav();
  const r = unitRec(u[0]);
  let body = '';
  if (unitTab === 'grammar') {
    body = `<div class="card lesson-panel">
      <h2>${jjIcon('grammar', 26)} I. Grammar</h2>
      <div class="unit-formula">${esc(u[2])}</div>
      <ul class="unit-points">${u[3].map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      <h3 style="margin-top:18px">Ví dụ</h3>
      <div class="lesson-patterns">${u[4].map(ex => `<div class="lesson-pattern"><div class="lp-text"><b>${esc(unitText(ex[0]))}</b><span class="mut">${esc(unitText(ex[1]))}</span></div>
        <span class="lp-btns"><button class="speak-btn" onclick="speakUnitText(${u[0]},'ex',${u[4].indexOf(ex)})">${jjIcon('volume', 17)} Nghe</button></span></div>`).join('')}</div>
      <div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'grammar')">▶ Bài tập Grammar (${u[8].length} câu)</button></div>
    </div>`;
  } else if (unitTab === 'listen') {
    body = `<div class="card lesson-panel"><h2>${jjIcon('listen', 26)} II. Listening and speaking</h2>` +
      u[5].map((t, ti) => `<div class="unit-topic"><h3>${ti + 1}. ${esc(t[0])}</h3>
        <div class="unit-actions" style="margin:10px 0"><button class="btn blue small" onclick="speakUnitDialogue(${u[0]},${ti})">${jjIcon('volume', 17)} Nghe hội thoại</button>
        <button class="btn ghost small" onclick="speakUnitDialogue(${u[0]},${ti},true)">Nghe chậm</button></div>
        <div class="unit-dialogue">${t[1].map((line, li) => `<div class="unit-line ${line[0] === 'B' ? 'b' : 'a'}"><span class="unit-speaker">${esc(line[0])}</span>
          <div class="unit-bubble"><b>${esc(unitText(line[1]))}</b><div class="mut">${esc(unitText(line[2]))}</div></div>
          <button class="word-speak" onclick="speakUnitLine(${u[0]},${ti},${li})" title="Nghe câu này" aria-label="Nghe câu này">${jjIcon('volume', 19)}</button></div>`).join('')}</div>
      </div>`).join('') +
      `<div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'listen')">▶ Bài tập Listening (${u[5].length} câu)</button></div></div>`;
  } else if (unitTab === 'read') {
    const rd = u[6];
    body = `<div class="card lesson-panel"><h2>${jjIcon('read', 26)} III. Reading</h2>
      <h3 style="margin-top:8px">${esc(rd[0])}</h3>
      <div class="passage">${esc(unitText(rd[1]))}</div>
      <div class="unit-actions"><button class="btn blue small" onclick="speakUnitText(${u[0]},'read')">${jjIcon('volume', 17)} Nghe bài đọc</button>
      <button class="btn ghost small" onclick="toggleUnitVi(this)">Hiện bản dịch</button></div>
      <div class="passage unit-vi" hidden>${esc(unitText(rd[2]))}</div>
      <div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'read')">▶ Câu hỏi Reading</button></div></div>`;
  } else if (unitTab === 'practice') {
    body = `<div class="lesson-practice-grid lesson-practice-3">
      <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">${jjIcon('vocab', 36)}</span><h2>1. Từ vựng</h2>
        <p class="mut">Từ và cụm trong hội thoại ${esc(u[5][0][0])} · ${esc(u[5][1][0])}</p>
        <button class="btn blue" onclick="startUnitQuiz(${u[0]},'vocab')">▶ Bài tập Từ vựng</button></div>
      <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">${jjIcon('grammar', 36)}</span><h2>2. Ngữ pháp</h2>
        <p class="mut">${esc(u[1])}</p>
        <button class="btn blue" onclick="startUnitQuiz(${u[0]},'grammar')">▶ Bài tập Ngữ pháp (${u[8].length} câu)</button></div>
      <div class="card lesson-panel lesson-practice-card final"><span class="lt-ic big">${jjIcon('write', 36)}</span><h2>3. Tổng hợp</h2>
        <p class="mut">Grammar · Listening · Reading · Writing của Unit</p>
        <button class="btn" onclick="startUnitQuiz(${u[0]},'all')">▶ Làm bài Tổng hợp (${u[8].length + u[5].length + 2} câu)</button></div>
    </div>`;
  } else {
    const wr = u[7];
    body = `<div class="card lesson-panel"><h2>${jjIcon('write', 26)} IV. Writing</h2>
      <div class="passage">${esc(wr[0])}</div>
      <h3 style="margin-top:16px">Bài mẫu</h3>
      <div class="lesson-pattern"><div class="lp-text"><b>${esc(unitText(wr[1]))}</b><span class="mut">${esc(unitText(wr[2]))}</span></div>
      <span class="lp-btns"><button class="speak-btn" onclick="speakUnitText(${u[0]},'write')">${jjIcon('volume', 17)} Nghe</button></span></div>
      <div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'write')">▶ Luyện viết theo mẫu</button></div></div>`;
  }
  const prev = unitByNo(u[0] - 1), next = unitByNo(u[0] + 1);
  $('#main').innerHTML = `<div class="card lesson-hero"><h2>Unit ${u[0]}. ${esc(u[1])}</h2>
    <div class="mut" style="margin-top:6px">${r.done ? '✓ Đã hoàn thành · ' : ''}${r.best != null ? 'Điểm tổng hợp cao nhất ' + r.best + '%' : 'Grammar · Listening and speaking · Reading · Writing'}</div>
    <div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'all')">▶ Bài tổng hợp Unit (${u[8].length + u[5].length + 2} câu)</button>
    <button class="btn ghost" onclick="go('units')">Tất cả Unit</button></div></div>
    ${unitTabsHtml(u)}${body}
    <div class="lesson-navbtns">${prev ? `<button class="btn ghost" onclick="openUnit(${prev[0]})">← Unit ${prev[0]}</button>` : '<span></span>'}
    ${next ? `<button class="btn blue" onclick="openUnit(${next[0]})">Unit ${next[0]} →</button>` : ''}</div>`;
  window.scrollTo(0, 0);
};
window.toggleUnitVi = function (btn) {
  const el = btn.closest('.lesson-panel').querySelector('.unit-vi');
  if (!el) return;
  el.hidden = !el.hidden;
  btn.textContent = el.hidden ? 'Hiện bản dịch' : 'Ẩn bản dịch';
};
window.speakUnitText = function (n, kind, idx) {
  const u = unitByNo(n); if (!u) return;
  const text = kind === 'ex' ? u[4][idx][0] : kind === 'read' ? u[6][1] : u[7][1];
  speak(unitText(text));
};
window.speakUnitLine = function (n, ti, li) {
  const u = unitByNo(n); if (!u) return;
  const line = u[5][ti][1][li];
  speak((line[0] === 'B' ? 'Man: ' : 'Woman: ') + unitText(line[1]));
};
window.speakUnitDialogue = function (n, ti, slow) {
  const u = unitByNo(n); if (!u) return;
  const text = u[5][ti][1].map(line => (line[0] === 'B' ? 'Man: ' : 'Woman: ') + unitText(line[1])).join(' ');
  speak(text, slow);
};
function unitQuestions(u, section) {
  const qs = [];
  if (section === 'vocab') {
    const lines = [];
    u[5].forEach(t => t[1].forEach(line => lines.push(line)));
    shuffle(lines, u[0] * 41 + 3).slice(0, 6).forEach((line, i) => {
      const o = mkOpts(line[2], distractors(lines.map(x => x[2]), line[2], 3, u[0] * 50 + i), u[0] * 60 + i);
      qs.push({ type: 'Unit Từ vựng', skill: 'Từ vựng', q: `Câu “${line[1]}” nghĩa là gì?`, opts: o.opts, ans: o.ans,
        why: `“${line[1]}” dịch là “${line[2]}”.`, fix: 'Nghe lại hội thoại của Unit và đọc to câu mẫu.' });
    });
    return qs;
  }
  if (section === 'grammar' || section === 'all') {
    u[8].forEach((q, i) => {
      const o = mkOpts(q[1][q[2]], q[1].filter((_, j) => j !== q[2]), u[0] * 100 + i * 7);
      qs.push({ type: 'Unit Grammar', skill: 'Ngữ pháp', q: q[0], opts: o.opts, ans: o.ans, why: q[3], fix: 'Xem lại công thức và ví dụ của Unit rồi làm lại.' });
    });
  }
  if (section === 'listen' || section === 'all') {
    u[5].forEach((t, ti) => {
      const audio = t[1].map(line => (line[0] === 'B' ? 'Man: ' : 'Woman: ') + line[1]).join(' ');
      const o = mkOpts(t[3][t[4]], t[3].filter((_, j) => j !== t[4]), u[0] * 200 + ti * 11);
      qs.push({ type: 'Unit Listening', skill: 'Nghe', audio, slowAudio: u[0] <= 10 ? 0.72 : u[0] <= 20 ? 0.84 : 0, q: t[2], opts: o.opts, ans: o.ans, why: t[5], fix: 'Nghe lại hội thoại, bắt từ khóa trong câu hỏi.' });
    });
  }
  if (section === 'read' || section === 'all') {
    const rd = u[6];
    const o = mkOpts(rd[4][rd[5]], rd[4].filter((_, j) => j !== rd[5]), u[0] * 300);
    qs.push({ type: 'Unit Reading', skill: 'Đọc', passage: rd[1], q: rd[3], opts: o.opts, ans: o.ans, why: rd[6], fix: 'Đọc lại đoạn, tìm câu chứa thông tin được hỏi.' });
  }
  if (section === 'write' || section === 'all') {
    const wr = u[7];
    qs.push({ type: 'Unit Writing', skill: 'Viết', q: 'Viết lại bài mẫu tiếng Anh cho đề: “' + wr[0] + '”', accept: [wr[1]],
      why: `Bài mẫu: “${wr[1]}” Dịch: “${wr[2]}”`, fix: 'Viết theo từng câu của bài mẫu, chú ý cấu trúc ngữ pháp của Unit.' });
  }
  return section === 'all' ? shuffle(qs, u[0] * 31 + 7) : qs;
}
window.startUnitQuiz = function (n, section) {
  const u = unitByNo(Number(n)); if (!u) return;
  const names = { vocab: 'Bài tập Từ vựng', grammar: 'Bài tập Ngữ pháp', listen: 'Listening and speaking', read: 'Reading', write: 'Writing', all: 'Bài tập Tổng hợp' };
  const questions = unitQuestions(u, section);
  startQuiz({
    title: `Unit ${u[0]}. ${u[1]} — ${names[section] || ''}`,
    subtitle: section === 'all' ? `${questions.length} câu · đậu ≥80% để hoàn thành Unit` : '',
    questions,
    deferGrade: section === 'all',
    timeLimit: section === 'all' ? questions.length * 60 : undefined,
    backTo: 'units',
    retry: `startUnitQuiz(${u[0]},'${section}')`,
    onFinish: pct => {
      if (!S.units) S.units = {};
      const rec = S.units[u[0]] || { sections: {} };
      rec.attempts = (rec.attempts || 0) + 1;
      if (section === 'all') {
        rec.best = Math.max(rec.best || 0, pct);
        if (pct >= 80) rec.done = true;
      } else {
        rec.sections = rec.sections || {};
        if (pct >= 80 && UNIT_TABS.some(t => t[0] === section)) rec.sections[section] = true;
        if (UNIT_TABS.every(t => rec.sections[t[0]])) rec.done = true;
      }
      S.units[u[0]] = rec;
      save();
      return pct >= 80
        ? `<b class="t">🎉 Đậu phần này (${pct}%).</b><div class="why">${rec.done ? 'Unit ' + u[0] + ' đã hoàn thành.' : 'Tiếp tục các phần còn lại của Unit nhé.'}</div>`
        : `<b class="t">Chưa đạt 80% (${pct}%).</b><div class="why">Xem lại phần giảng và các câu sai rồi làm lại nhé.</div>`;
    }
  });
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

/* Ban dich tieng Viet cho giai thich (29/12/2026): paraphrase dich cau goc,
   cloze/dictation dich ca doan. Thu tu khop tung muc cua 3 ngan hang tren. */
const PARAPHRASE_VI = [
  'Quyển sách quá đắt, tôi không mua nổi.',
  'Cô ấy đã học tiếng Anh được ba năm.',
  'Nếu trời không mưa, chúng ta sẽ đi leo núi.',
  'Anh ấy được yêu cầu hoàn thành báo cáo trước thứ Sáu.',
  'Nam là học sinh cao nhất lớp.',
  'Đây là món ăn ngon nhất tôi từng ăn.',
  'Vì giao thông đông đúc, chúng tôi đến muộn.',
  'Cô ấy thích học tiếng Nhật.',
  'Sản phẩm sẽ được ra mắt vào tháng tới.',
  'Cô ấy mất hai giờ để làm xong bài tập về nhà.',
  'Dù mệt, anh ấy vẫn tiếp tục làm việc.',
  'Bạn nên đặt vé trước.',
  'Bộ phim chán đến mức chúng tôi ra về sớm.',
  'Anh ấy lái xe cẩn thận hơn anh trai mình.',
  'Nếu bạn học chăm chỉ, bạn sẽ đậu kỳ thi.',
  'Ngôi nhà được xây vào năm 1990.',
  'Tôi đã không gặp cô ấy hai tuần rồi.',
  'Học sinh phải mặc đồng phục.',
  'Thời tiết không đủ ấm để đi bơi.',
  'Cô ấy nói tiếng Anh lưu loát.',
  'Chúng ta nên rời đi ngay bây giờ.',
  'Bạn phải nộp báo cáo trước thứ Hai.',
  'Anh ấy rất vui khi nghe tin tốt.',
  'Không nhiều người tham dự cuộc họp.',
];
const CLOZE_VI = [
  'Mỗi buổi sáng, Lan thức dậy lúc sáu giờ và đi dạo ngắn quanh hồ. Sau bữa sáng, cô bắt xe buýt đi làm và dành cả ngày để hỗ trợ khách hàng. Buổi tối, cô thường nấu bữa tối và đọc sách trước khi đi ngủ.',
  'Thư viện là nơi yên tĩnh để học sinh mượn sách và học tập. Khách đến phải giữ điện thoại im lặng để mọi người tập trung. Cuối tuần, thư viện còn tổ chức lớp tiếng Anh miễn phí cho trẻ em.',
  'Trước chuyến đi, chúng tôi kiểm tra dự báo thời tiết và chuẩn bị quần áo ấm. Chuyến tàu kéo dài bốn giờ, nhưng cảnh núi rất đẹp. Khi đến nơi, nhân viên khách sạn chào đón chúng tôi bằng trà nóng.',
  'Tập thể dục thường xuyên tốt cho cả cơ thể và tinh thần. Bác sĩ khuyên đi bộ ít nhất ba mươi phút mỗi ngày. Người tập thể dục thường ngủ ngon hơn và cảm thấy ít căng thẳng hơn khi làm việc.',
  'Quán cà phê mới gần nhà ga mở cửa lúc bảy giờ sáng. Quán phục vụ bánh mì tươi, bánh ngọt và nhiều loại cà phê. Nhiều nhân viên văn phòng ghé qua trên đường đi làm vì phục vụ nhanh.',
  'Học một ngôn ngữ cần thời gian và sự kiên nhẫn. Học sinh nên luyện tập một chút mỗi ngày thay vì học nhiều giờ một lần mỗi tuần. Mắc lỗi là bình thường, và mỗi lỗi là cơ hội để tiến bộ.',
  'Thành phố dự định xây một công viên mới vào năm tới. Công viên sẽ có hồ nước, lối đi bộ và sân chơi cho trẻ em. Người dân địa phương hy vọng nó sẽ làm khu phố xanh và khỏe mạnh hơn.',
  'Khi mua sắm trực tuyến, khách hàng nên kiểm tra giá và thời gian giao hàng cẩn thận. Nếu sản phẩm bị hỏng, hầu hết cửa hàng cho phép người mua trả lại trong ba mươi ngày và nhận lại tiền.',
  'Đội đã làm việc chăm chỉ để hoàn thành dự án trước hạn chót. Họ họp mỗi buổi sáng để chia sẻ tiến độ và cùng giải quyết vấn đề. Cuối cùng, quản lý khen ngợi họ vì công việc xuất sắc.',
  'Cây cần ánh nắng, nước và không khí để phát triển. Nếu cây không nhận đủ ánh sáng, lá của nó chuyển sang màu vàng. Người làm vườn thường chuyển chậu cây gần cửa sổ vào mùa đông.',
  'Bảo tàng kể câu chuyện của thị trấn từ thời cổ đại đến ngày nay. Khách tham quan có thể xem ảnh cũ, công cụ và quần áo. Hướng dẫn viên giải thích lịch sử bằng cả tiếng Việt và tiếng Anh.',
  'Giấc ngủ ngon giúp học sinh ghi nhớ những gì đã học. Chuyên gia nói thanh thiếu niên cần khoảng tám giờ ngủ mỗi đêm. Dùng điện thoại khuya có thể khiến khó ngủ hơn.',
];
const DICTATION_VI = [
  'Tàu đến sân bay khởi hành mỗi hai mươi phút. Vui lòng mua vé trước khi ra sân ga.',
  'Văn phòng của chúng tôi sẽ chuyển đến tòa nhà mới vào tháng tới. Địa chỉ mới gần ga trung tâm.',
  'Cô ấy đã học tiếng Anh hai năm. Giờ cô ấy có thể nói chuyện với khách hàng nước ngoài một cách tự tin.',
  'Sáng mai thời tiết sẽ nắng. Chúng tôi dự định đi dã ngoại bên sông.',
  'Vui lòng nhớ mang theo hộ chiếu và thẻ lên máy bay. Quầy làm thủ tục đóng bốn mươi phút trước giờ khởi hành.',
  'Thư viện mở cửa lúc chín giờ và đóng lúc tám giờ tối. Học sinh có thể mượn tối đa năm cuốn sách mỗi lần.',
  'Anh ấy thường đi bộ đi làm vì nhà gần văn phòng. Vào những ngày mưa, anh ấy đi xe buýt thay vào đó.',
  'Khách sạn phục vụ bữa sáng miễn phí cho mọi khách. Bạn cũng có thể dùng hồ bơi trên tầng cao nhất.',
  'Học từ mới mỗi ngày rất quan trọng. Hãy thử dùng mỗi từ trong một câu để nhớ tốt hơn.',
  'Cuộc họp đã được dời sang chiều thứ Sáu. Vui lòng chuẩn bị báo cáo trước khi cuộc họp bắt đầu.',
  'Công viên này được các gia đình yêu thích vào cuối tuần. Trẻ em chơi gần hồ trong khi bố mẹ uống cà phê.',
  'Nếu bạn cảm thấy ốm, bạn nên nghỉ ngơi và uống nhiều nước. Hãy đi khám bác sĩ nếu cơn sốt tiếp tục.',
];
function lessonQuestions(lesson, count, seedBase, opts) {
  const vocabOnly = !!(opts && opts.vocabOnly);
  const dich = ex => { const t = exVi(ex); return t ? ` Dịch: “${t}”` : ''; };
  const qs = []; const W = lesson.w, P = lesson.p;
  const viPool = W.map(w => w[3]), enPool = W.map(w => w[0]);
  W.forEach((w, i) => {
    const seed = seedBase + i * 13;
    // 1 Trac nghiem nghia Anh->Viet
    let o = mkOpts(w[3], distractors(viPool, w[3], 3, seed), seed + 1);
    qs.push({ type: 'Trắc nghiệm nghĩa', skill: 'Từ vựng', q: `“${w[0]}” ${w[1]} nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `“${w[0]}” (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: “${w[4]}”${dich(w[4])}`, fix: `Ghi nhớ theo cụm: đọc to “${w[0]} — ${w[3]}” rồi đặt một câu với nó.` });
    // 2 Nghe chon tu
    o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 2), seed + 3);
    qs.push({ type: 'Nghe chọn từ', skill: 'Nghe', audio: w[0], q: 'Nghe và chọn từ bạn nghe được:', opts: o.opts, ans: o.ans,
      why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.`, fix: 'Nghe lại chậm, chú ý âm đầu và trọng âm của từ.' });
    // 3 Go tu theo nghia
    qs.push({ type: 'Gõ từ tiếng Anh', skill: 'Viết', q: `Viết từ tiếng Anh nghĩa là “${w[3]}” (${w[2]}):`, accept: [w[0]],
      why: `Đáp án đúng: “${w[0]}” ${w[1]}. Ví dụ: “${w[4]}”${dich(w[4])}`, fix: 'Viết lại từ 3 lần và đọc to để nhớ mặt chữ.' });
    // 4 Dien cho trong trong cau vi du
    const blanked = w[4].replace(new RegExp(w[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '_____');
    if (blanked !== w[4]) {
      o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 4), seed + 5);
      qs.push({ type: 'Điền chỗ trống', skill: 'Ngữ pháp', q: `Điền từ thích hợp: “${blanked}”`, opts: o.opts, ans: o.ans,
        why: `Câu đầy đủ: “${w[4]}”${dich(w[4])} — “${w[0]}” nghĩa là ${w[3]}, hợp nghĩa và ngữ pháp của câu.`, fix: 'Đọc cả câu, dịch nghĩa rồi mới chọn từ.' });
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
    // 8 Dich Viet -> Anh (chi bai hoc: mau cau da hoc; kho tu/chu de bo qua
    // vi cau vi du chua hoc, dich dung nghia khac chu van bi cham sai)
    if (!vocabOnly) qs.push({ type: 'Dịch Việt → Anh', skill: 'Viết', q: `Dịch sang tiếng Anh: “${p[1]}”`, accept: [p[0]],
      why: `Câu mẫu: “${p[0]}” = “${p[1]}”. Cách diễn đạt khác đúng ngữ pháp cũng có thể chấp nhận khi tự chấm.`, fix: 'Học thuộc mẫu câu theo cụm, không dịch từng chữ.' });
    // 9 Sap xep tu thanh cau
    const words = p[0].replace(/[.!?]/g, '').split(/\s+/);
    if (words.length >= 3 && words.length <= 9) {
      qs.push({ type: 'Sắp xếp câu', skill: 'Ngữ pháp', q: 'Sắp xếp các từ thành câu đúng:', arrange: shuffle(words, seed + 2), accept: [words.join(' ')],
        why: `Câu đúng: “${p[0]}” = “${p[1]}” — chủ ngữ đứng trước động từ.`, fix: 'Tìm chủ ngữ trước, rồi động từ, rồi phần còn lại.' });
    }
    // 10 Hoi dap hoi thoai: chon cau tra loi hop ly (dung mau cau khac lam nhieu)
    o = mkOpts(p[0], distractors(P.map(x => x[0]), p[0], 3, seed + 3), seed + 4);
    qs.push({ type: 'Hội thoại hỏi–đáp', skill: 'Nói', q: `Người đối thoại nói: “${p[1]}” (tiếng Việt). Câu tiếng Anh tương ứng là:`, opts: o.opts, ans: o.ans,
      why: `“${p[1]}” nói bằng tiếng Anh là “${p[0]}”.`, fix: 'Luyện nói to câu mẫu 3 lần với tốc độ tự nhiên.' });
    // 10b True/False + 10c Yes/No: kiem tra hieu nghia cau that, xen ke
    // dung/sai theo seed; cau sai dung ban dich cua mau cau khac lam nhieu.
    const otherVi = distractors(P.map(x => x[1]), p[1], 1, seed + 5)[0];
    if (otherVi) {
      const tfTrue = (seed + i) % 2 === 0;
      const shownVi = tfTrue ? p[1] : otherVi;
      qs.push({ type: 'True/False', skill: 'Đọc', q: `True or False: “${p[0]}” means “${shownVi}”.`,
        opts: ['True', 'False'], ans: tfTrue ? 0 : 1,
        why: `“${p[0]}” dịch là “${p[1]}”${tfTrue ? ', đúng với câu đã cho nên đáp án là True' : `, không phải “${shownVi}” nên đáp án là False`}.`,
        fix: 'Dịch câu tiếng Anh trước, rồi đối chiếu từng ý với nghĩa đã cho.' });
      const ynYes = (seed + i) % 2 !== 0;
      const shownVi2 = ynYes ? p[1] : otherVi;
      qs.push({ type: 'Yes/No', skill: 'Đọc', q: `Does “${p[0]}” mean “${shownVi2}”?`,
        opts: ['Yes', 'No'], ans: ynYes ? 0 : 1,
        why: `“${p[0]}” dịch là “${p[1]}”${ynYes ? ', đúng với nghĩa đã cho nên đáp án là Yes' : `, không phải “${shownVi2}” nên đáp án là No`}.`,
        fix: 'Bắt từ khóa chính trong câu tiếng Anh rồi so với nghĩa tiếng Việt.' });
    }
  });
  // 11-14 tu diem ngu phap cua bai (kho tu/chu de khong co diem ngu phap
  // that nen bo qua, tranh cau hoi gia kieu theo cau truc Kho tu A1)
  if (!vocabOnly) {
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
      for (let j = 1; j < words.length - 1 && variants.length < 3; j++) {
        const wrong = words.slice(); [wrong[j], wrong[j + 1]] = [wrong[j + 1], wrong[j]];
        const v = wrong.join(' ') + '.';
        if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      for (let t = 0; t < 16 && variants.length < 3; t++) {
        const v = shuffle(words, seed + 2 + t * 7).join(' ') + '.';
        if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      o = mkOpts(ex[0], variants, seed + 3);
      qs.push({ type: 'Sửa lỗi sai', skill: 'Ngữ pháp', q: `Câu nào đúng ngữ pháp theo cấu trúc “${g.t}”?`, opts: o.opts, ans: o.ans,
        why: `Câu đúng: “${ex[0]}” = “${ex[1]}”. ${g.note}`, fix: 'So sánh trật tự từ của câu đúng với câu sai để thấy lỗi nằm ở đâu.' });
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
      why: `Câu mẫu: “${ex[0]}” = “${ex[1]}”. ${g.note}`, fix: 'Viết theo mẫu cấu trúc, thay nội dung của bạn vào.' });
  });
  // Doc hieu doan ngan tu mau cau + vi du
  const passage = P.map(p => p[0]).join(' ');
  const pq = P[0];
  const o = mkOpts(pq[1], distractors(P.map(x => x[1]), pq[1], 3, seedBase + 7), seedBase + 8);
  qs.push({ type: 'Đọc hiểu đoạn ngắn', skill: 'Đọc', passage, q: `Trong đoạn trên, câu đầu tiên nghĩa là gì?`, opts: o.opts, ans: o.ans,
    why: `Câu đầu: “${pq[0]}” = “${pq[1]}”.`, fix: 'Đọc lướt cả đoạn lấy ý chính, rồi quay lại câu được hỏi.' });
  }
  // Dang bo sung: paraphrase / dien tu doan van / nghe chep doan dai (xoay vong theo bai)
  const rot = Math.abs(seedBase) % PARAPHRASE_BANK.length;
  for (let k = 0; k < 2; k++) {
    const prIdx = (rot + k * 7) % PARAPHRASE_BANK.length;
    const pr = PARAPHRASE_BANK[prIdx];
    const o = mkOpts(pr[1], pr[2], seedBase + 1300 + k);
    qs.push({ type: 'Viết lại câu (paraphrase)', skill: 'Ngữ pháp', q: `Câu nào diễn đạt lại đúng nghĩa câu: “${pr[0]}”`, opts: o.opts, ans: o.ans,
      why: `“${pr[0]}” = “${pr[1]}” — cùng nghĩa, khác cấu trúc. Dịch: “${PARAPHRASE_VI[prIdx]}”`, fix: 'Tìm từ khóa nghĩa chính, loại câu đổi nghĩa hoặc đổi thì.' });
  }
  const czIdx = rot % CLOZE_BANK.length;
  const cz = CLOZE_BANK[czIdx];
  const czBlank = cz[0].replace(new RegExp('\\b' + cz[1] + '\\b', 'i'), '_____');
  if (czBlank !== cz[0]) {
    const o = mkOpts(cz[1], cz[2], seedBase + 1400);
    qs.push({ type: 'Điền từ đoạn văn', skill: 'Đọc', passage: czBlank, q: 'Điền từ thích hợp vào chỗ trống trong đoạn văn:', opts: o.opts, ans: o.ans,
      why: `Đoạn đầy đủ: “${cz[0]}” Dịch: “${CLOZE_VI[czIdx]}”`, fix: 'Đọc câu trước và sau chỗ trống để đoán loại từ và nghĩa cần điền.' });
  }
  const dictIdx = rot % DICTATION_BANK.length;
  const dict = DICTATION_BANK[dictIdx];
  qs.push({ type: 'Nghe chép đoạn dài', skill: 'Nghe', audio: dict, q: 'Nghe và gõ lại cả đoạn tiếng Anh (2 câu):', accept: [dict],
    why: `Đoạn đúng: “${dict}” Dịch: “${DICTATION_VI[dictIdx]}”`, fix: 'Nghe từng câu, ghi từ khóa trước rồi ghép lại; chú ý âm cuối và mạo từ.' });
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

/* Ca nhan hoa ten rieng trong cau lam bai (29/12/2026): ten mau trong cau
   hoi/vi du/giai thich doi thanh ten hien thi tai khoan dang dang nhap;
   khach giu nguyen ten mau. An toan cham diem:
   - Chi ap dung cau bai hoc/kho tu/chu de; cau de thi TOEIC/IELTS (type
     Part/Listening/Reading hoac co visual) giu nguyen nhu de that.
   - Cau co tu hai nhan vat mau khac nhau tro len (Tom and Mary...) giu
     nguyen, tranh hai nguoi trung mot ten gay kho hieu.
   - Dap an trac nghiem/sap xep doi dong bo theo cau hoi; dap an go tay
     (accept) giu ca ban ten tai khoan lan ban ten mau nen go cach nao
     cung duoc cham dung.
   - Ten de nham voi tu thuong/dia danh (An, Anh, Hoa, Mai, Mark, Jordan...)
     khong nam trong danh sach; Lan/Nam trong Thai Lan/Viet Nam duoc chan. */
const SAMPLE_NAMES = [
  'Tri','Trí','Minh','Lan','Linh','Huy','Tuấn','Hương','Thảo','Trang','Phương','Khánh',
  'Hùng','Dũng','Cường','Sơn','Hải','Phúc','Tâm','Ngọc','Quỳnh','Vy','Nhi','Hân','Thư',
  'Quân','Hằng','Thu','Hà','Nam','Kim','Oanh','Yến','Phượng','Bích','Diễm','Kiều',
  'Trâm','Uyên','Ly','Tiên','Hiền','Diệu','Ánh','Tuyết','Vân','Giang','Thủy','Hồng',
  'Nhung','Thành','Công','Đạt','Khoa','Khang','Bảo','Bình','Quang','Vinh','Tiến','Thắng',
  'Lợi','Tài','Lộc','Phú','Quý','Trọng','Nghĩa','Hiếu','Trung','Kiên',
  'Tom','Mary','John','Anna','Sara','Sarah','David','Emma','Jack','Lucy','Mike','Jane',
  'Peter','Paul','James','Lisa','Helen','Alex','Sam','Kate','Daniel','Donald','Robert',
  'Noah','Matthew','Thomas','Henry','George','Ben','Alice','Olivia','Liam','Sophia',
  'Isabella','Mia','Amelia','Harper','Evelyn','Abigail','Ella','Scarlett','Chloe',
  'Victoria','Riley','Aria','Hannah','Nora','Camila','Elizabeth','Sofia','Avery',
  'Mila','Oliver','Elijah','Lucas','Levi','Ezra','Asher','Benjamin','Sebastian','Owen',
  'Samuel','Joseph','Wyatt','Luke','Julian','Gabriel','Carter','Dylan','Leo','Lincoln',
  'Andrew','Kevin','Brian','Edward','Ronald','Gary','Jeffrey','Ryan','Jacob','Nicholas',
  'Eric','Stephen','Jonathan','Larry','Justin','Scott','Brandon','Gregory',
  'Alexander','Patrick','Dennis','Jerry','Tyler','Aaron','Jose','Nathan','Douglas',
  'Zachary','Kyle','Ethan','Jeremy','Harold','Keith','Roger','Arthur','Gerald','Carl',
  'Terry','Sean','Bryan','Billy','Bruce','Albert','Willie','Alan','Juan','Wayne','Randy',
  'Roy','Eugene','Vincent','Russell','Louis','Philip','Bobby','Johnny','Bradley',
  'Michael','William','Richard','Charles','Jennifer','Jessica','Amanda','Ashley',
  'Kimberly','Emily','Michelle','Dorothy','Melissa','Deborah','Stephanie','Rebecca',
  'Sharon','Laura','Cynthia','Kathleen','Amy','Angela','Shirley','Brenda','Pamela',
  'Nicole','Samantha','Katherine','Christine','Debra','Rachel','Carolyn','Janet','Ruth',
  'Maria','Heather','Diane','Julie','Joyce','Kelly','Christina','Lauren','Joan','Judith',
  'Andrea','Megan','Cheryl','Jacqueline','Martha','Teresa','Gloria','Janice','Julia',
  'Judy','Theresa','Beverly','Denise','Marilyn','Danielle','Brittany',
  'Diana','Natalie','Alexis','Lori','Kayla','Chris','Pat','Jamie','Casey',
  'Taylor','Morgan','Cameron','Skyler','Devon','Emerson','Finley','Harley',
  'Jesse','Kendall','Logan','Marley','Parker','Peyton','Quinn','Reese',
  'Sidney','Tatum','Yuki','Kenji','Hiroshi','Akiko','Yoko','Sakura','Haruka',
  'Mei','Wei','Lei','Jing','Chao','Xiu','Yan',
  'Jie','Juan','Ming'
];
const SAMPLE_NAME_RE = new RegExp('(?<![\\p{L}\\p{N}_])(' + SAMPLE_NAMES.slice().sort((a, b) => b.length - a.length).join('|') + ')(\\s+(?!(?:and|or|the|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|English|Vietnamese)\\b)[A-Z][a-z]+)?(\'s|’s)?(?![\\p{L}\\p{N}_])', 'gu');
function sampleNameGuarded(name, text, idx, matchLen) {
  const before = text.slice(Math.max(0, idx - 14), idx);
  const after = text.slice(idx + matchLen, idx + matchLen + 14);
  if (name === 'Lan' && /(Thái|Ai Nhĩ|Phần|Hà|Ba)\s$/.test(before)) return true;
  if (name === 'Nam' && (/(Việt|miền|phía|hướng)\s$/.test(before) || /^\s(Cực|Tây|Phi|Mỹ|Á|Hàn|Triều|Bộ)\b/.test(after))) return true;
  if (name === 'Thu' && /mùa\s$/i.test(before)) return true;
  if (name === 'Hà' && /^\sNội\b/.test(after)) return true;
  if (name === 'Quân' && /^\sđội\b/.test(after)) return true;
  return false;
}
function sampleNamesIn(text) {
  const found = new Set();
  if (!text) return found;
  SAMPLE_NAME_RE.lastIndex = 0;
  let m;
  while ((m = SAMPLE_NAME_RE.exec(String(text)))) {
    if (!sampleNameGuarded(m[1], String(text), m.index, m[0].length)) found.add(foldVi(m[1]));
  }
  return found;
}
function replaceSampleName(text, account) {
  if (!text) return text;
  SAMPLE_NAME_RE.lastIndex = 0;
  return String(text).replace(SAMPLE_NAME_RE, (whole, name, surname, poss, offset, full) => {
    if (sampleNameGuarded(name, full, offset, whole.length)) return whole;
    return account + (poss || '');
  });
}
function personalizeQuestion(q) {
  if (!currentUser || !q) return q;
  const account = String(currentUser.displayName || '').trim();
  if (!account || account.length > 40 || account.includes('@')) return q;
  if (q.visual || /^(Part \d|Listening|Reading)/.test(q.type || '')) return q;
  const fields = [q.q, q.passage, q.audio, q.why, q.fix]
    .concat(q.opts || []).concat(q.accept || []).concat(q.arrange || []);
  if (fields.some(f => f && String(f).includes(account))) return q;
  const names = new Set();
  fields.forEach(f => sampleNamesIn(f).forEach(n => names.add(n)));
  if (names.size !== 1) return q;
  const out = Object.assign({}, q);
  ['q', 'passage', 'audio', 'why', 'fix'].forEach(k => { if (out[k]) out[k] = replaceSampleName(out[k], account); });
  if (out.opts) {
    out.opts = out.opts.map(o => replaceSampleName(o, account));
    const seen = new Set(out.opts.map(o => norm(o)));
    if (seen.size !== out.opts.length) return q;
  }
  if (out.arrange) out.arrange = out.arrange.map(w => replaceSampleName(w, account));
  if (out.accept) {
    const dual = [];
    out.accept.forEach(a => {
      const p = replaceSampleName(a, account);
      if (!dual.includes(p)) dual.push(p);
      if (!dual.includes(a)) dual.push(a);
    });
    out.accept = dual;
  }
  return out;
}

function startQuiz(cfg) {
  lastQuizCfg = cfg;
  navPush('quiz');
  stopQuizTimer();
  cfg = Object.assign({}, cfg, { questions: (cfg.questions || []).map(personalizeQuestion) });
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
    ${quiz.subtitle ? `<div class="mut">${esc(quiz.subtitle)}</div>` : ''}</div>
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
    <button class="btn blue small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio, quiz.questions[quiz.idx].slowAudio || false)">${ICON_SPEAKER} Nghe</button>
    <button class="btn ghost small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio,true)">${ICON_TURTLE} Nghe chậm</button>
    </div>`;
  body += `<div class="quiz-q">${esc(q.q)}</div>`;
  if (q.opts) {
    body += `<div class="opts">${q.opts.map((o, i) => `<button class="opt${pick && pick.opt === i ? ' selected' : ''}" id="opt${i}" onclick="answerOpt(${i})" aria-pressed="${pick && pick.opt === i ? 'true' : 'false'}"><span class="opt-letter">${'ABCD'[i]}</span><span class="opt-text">${esc(o)}</span></button>`).join('')}</div>`;
  } else if (q.arrange) {
    const usedChips = new Set();
    if (pick && pick.arrangeSel) pick.arrangeSel.forEach(w => { const ci = q.arrange.findIndex((x, xi) => x === w && !usedChips.has(xi)); if (ci >= 0) usedChips.add(ci); });
    body += `<div class="answer-line" id="arrLine">${quiz.arrangeSel.length ? quiz.arrangeSel.map(w => `<span class="wchip">${esc(w)}</span>`).join('') : ''}</div>
      <div class="wordbank">${q.arrange.map((w, i) => `<button class="wchip${usedChips.has(i) ? ' used' : ''}" id="chip${i}" onclick="pickWord(${i})">${esc(w)}</button>`).join('')}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">${quiz.deferGrade ? '' : '<button class="btn blue small" onclick="answerArrange()">Chấm điểm</button>'}
      <button class="btn ghost small" onclick="resetArrange()">↩ Làm lại</button></div>`;
  } else {
    body += `<div class="typebox"><input id="typeAns" name="jj-answer" placeholder="Gõ câu trả lời của bạn..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" data-form-type="other" data-lpignore="true" value="${pick ? esc(pick.userText || '') : ''}"
      oninput="typePick(this.value)" onkeydown="if(event.key==='Enter')answerType()"><button class="btn blue" onclick="answerType()">${quiz.deferGrade ? 'Lưu đáp án' : 'Chấm điểm'}</button></div>
      `;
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
  $('#arrLine').innerHTML = '';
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
  ['grammar', 'Ngữ pháp'], ['practice', 'Bài tập']
];
/* Cuon qua thanh tab bai hoc thi chuyen dang vien tron noi ben phai - ca may tinh lan dien thoai (29/12/2026) */
function initLessonTabsDock() {
  const t = document.getElementById('lessonTabs');
  if (!t) return;
  let spacer = document.getElementById('lessonTabsSpacer');
  if (!spacer) {
    spacer = document.createElement('div');
    spacer.id = 'lessonTabsSpacer';
    spacer.className = 'lesson-tabs-spacer';
    t.parentNode.insertBefore(spacer, t.nextSibling);
  }
  const update = () => {
    const el = document.getElementById('lessonTabs');
    const sp = document.getElementById('lessonTabsSpacer');
    if (!el || !sp) { document.body.classList.remove('lesson-docked'); return; }
    if (!el.classList.contains('dock') && !el.dataset.dockY) {
      el.dataset.dockY = String(el.getBoundingClientRect().top + window.scrollY);
      sp.style.height = (el.offsetHeight + 28) + 'px';
    }
    const dockY = parseFloat(el.dataset.dockY || '0');
    const shouldDock = window.scrollY > dockY - 24;
    el.classList.toggle('dock', shouldDock);
    sp.classList.toggle('on', shouldDock);
    document.body.classList.toggle('lesson-docked', shouldDock);
  };
  if (!window.__lessonDockBound) {
    window.__lessonDockBound = true;
    window.addEventListener('scroll', () => { if (window.__lessonDockUpdate) window.__lessonDockUpdate(); }, { passive: true });
    window.addEventListener('resize', () => { if (window.__lessonDockUpdate) window.__lessonDockUpdate(); });
  }
  window.__lessonDockUpdate = update;
  update();
}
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
  view = 'roadmap'; renderNav();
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
      <button class="lesson-tile" onclick="lessonGo('practice')"><span class="lt-ic">${jjIcon('write', 28)}</span><b>Bài tập</b><small>${rec.done ? 'Đã học ✓ · điểm cao nhất ' + (rec.best || 0) + '%' : 'Đậu ≥80% để mở bài sau'}</small></button>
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

  const practiceHtml = `<div class="lesson-practice-grid lesson-practice-3">
    <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">${jjIcon('vocab', 36)}</span><h2>1. Từ vựng</h2>
      <p class="mut">${lessonWords.length} từ của bài · ${groupCount} nhóm</p>
      <button class="btn blue" onclick="startLessonPartQuiz('${lv}',${pos},'vocab')">▶ Bài tập Từ vựng</button>
      <div class="lesson-groupquiz">${Array.from({ length: groupCount }, (_, g) =>
        `<button class="speak-btn" onclick="startLessonGroupQuiz('${lv}',${pos},${g})">${jjIcon('write', 18)} Nhóm ${g + 1}</button>`).join('')}</div></div>
    <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">${jjIcon('grammar', 36)}</span><h2>2. Ngữ pháp</h2>
      <p class="mut">${esc(l.g.t)}</p>
      <button class="btn blue" onclick="startLessonPartQuiz('${lv}',${pos},'grammar')">▶ Bài tập Ngữ pháp</button></div>
    <div class="card lesson-panel lesson-practice-card final"><span class="lt-ic big">${jjIcon('write', 36)}</span><h2>3. Tổng hợp</h2>
      <p><b>Đạt ≥80%</b> mới đánh dấu ĐÃ HỌC và mở bài tiếp theo.${rec.best != null ? `<br><span class="mut">Điểm cao nhất: <b>${rec.best}%</b> · ${rec.attempts || 0} lần làm</span>` : ''}</p>
      <button class="btn" onclick="startLessonQuiz('${lv}',${pos})">▶ Làm bài Tổng hợp</button></div>
  </div><div class="card lesson-panel" style="margin-top:14px">${navBtns}</div>`;

  const panels = { overview: overviewHtml, vocab: vocabHtml, patterns: patternsHtml, grammar: grammarHtml, practice: practiceHtml };
  $('#main').innerHTML = `
  <div class="hero lesson-hero"><h2 style="margin:0">${esc(l.t)}</h2></div>
  <div class="lesson-tabs" id="lessonTabs" role="tablist">${LESSON_TABS.map(([id, name]) =>
    `<button role="tab" aria-selected="${lessonTab === id}" class="${lessonTab === id ? 'on' : ''}" onclick="lessonGo('${id}')">${name}</button>`).join('')}</div>
  ${panels[lessonTab] || overviewHtml}`;
  initLessonTabsDock();
  if (keepPlace) {
    const t = document.getElementById('lessonTabs');
    if (t) { const y = parseFloat(t.dataset.dockY || '0'); window.scrollTo(0, Math.max(0, y + 40)); initLessonTabsDock(); }
  } else window.scrollTo(0, 0);
};
function lessonWordObjs(lv, pos) { return lessonWordList(lv, pos); }
function lessonSynthesisQuestions(lv, pos, count, seed) {
  const generic = ['Viết lại câu (paraphrase)', 'Điền từ đoạn văn', 'Nghe chép đoạn dài'];
  const audioWords = q => String(q.audio || '').trim().split(/\s+/).filter(Boolean).length;
  const maxAudioWords = { A1: 7, A2: 9, B1: 12 }[lv] || 99;
  const slowRate = { A1: 0.68, A2: 0.74, B1: 0.82 }[lv] || 0;
  const pool = lessonQuestions(effectiveLesson(lv, pos, 40, seed), 160, seed)
    .filter(q => !generic.includes(q.type))
    .filter(q => !q.audio || audioWords(q) <= maxAudioWords)
    .map(q => (q.audio && slowRate) ? Object.assign({}, q, { slowAudio: slowRate }) : q);
  const vocabTypes = ['Trắc nghiệm nghĩa', 'Nghe chọn từ', 'Gõ từ tiếng Anh', 'Điền chỗ trống'];
  const patternTypes = ['Đọc hiểu mẫu câu', 'Nghe câu chọn nghĩa', 'Nghe chép chính tả', 'Dịch Việt → Anh', 'Sắp xếp câu', 'Hội thoại hỏi–đáp', 'True/False', 'Yes/No', 'Đọc hiểu đoạn ngắn'];
  const groups = [
    shuffle(pool.filter(q => vocabTypes.includes(q.type)), seed + 11),
    shuffle(pool.filter(q => patternTypes.includes(q.type)), seed + 22),
    shuffle(pool.filter(q => q.skill === 'Ngữ pháp' && !vocabTypes.includes(q.type)), seed + 33)
  ];
  const quotas = [Math.round(count * 0.4), Math.round(count * 0.3), 0];
  quotas[2] = count - quotas[0] - quotas[1];
  const picked = [];
  groups.forEach((g, gi) => { picked.push(...g.slice(0, quotas[gi])); });
  if (picked.length < count) {
    const rest = shuffle(pool.filter(q => !picked.includes(q)), seed + 44);
    picked.push(...rest.slice(0, count - picked.length));
  }
  // Dam bao it nhat 2 cau nghe bam bai o moi cap (cap cao nghe dai/nhanh hon)
  let audioPicked = picked.filter(q => q.audio).length;
  if (audioPicked < 2) {
    const extraAudio = shuffle(pool.filter(q => q.audio && !picked.includes(q)), seed + 66);
    for (const aq of extraAudio) {
      if (audioPicked >= 2) break;
      const idx = picked.findIndex(q => !q.audio && patternTypes.includes(q.type));
      if (idx < 0) break;
      picked[idx] = aq; audioPicked++;
    }
  }
  return shuffle(picked.slice(0, count), seed + 55);
}
window.startLessonQuiz = function (lv, pos) {
  const { l, i } = lessonsOf(lv)[pos];
  const count = { 15: 12, 25: 16, 40: 20, 60: 24 }[S.settings.minutes] || 16;
  startQuiz({
    title: `Bài tập Tổng hợp: ${l.t}`, subtitle: `${lv} · ${count} câu · đậu ≥80% để mở bài tiếp theo`,
    questions: lessonSynthesisQuestions(lv, pos, count, Date.now() % 100000),
    deferGrade: true, timeLimit: count * 60,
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
window.startLessonPartQuiz = function (lv, pos, part) {
  const { l } = lessonsOf(lv)[pos];
  const seed = Date.now() % 100000;
  let questions, title;
  if (part === 'vocab') {
    title = `Bài tập Từ vựng: ${l.t}`;
    questions = wordsToQuestions(lessonWordList(lv, pos), l.t, 14);
  } else {
    title = `Bài tập Ngữ pháp: ${l.t}`;
    const all = lessonQuestions(effectiveLesson(lv, pos, 40, seed), 90, seed);
    questions = shuffle(all.filter(q => q.skill === 'Ngữ pháp'), seed + 5).slice(0, 12);
    if (questions.length < 6) questions = all.slice(0, 12);
  }
  startQuiz({
    title, subtitle: `${lv} · ${l.t}`,
    questions, backTo: 'roadmap',
    retry: `startLessonPartQuiz('${lv}',${pos},'${part}')`
  });
};
window.startLessonGroupQuiz = function (lv, pos, gi) {
  const { l } = lessonsOf(lv)[pos];
  const GROUP = 25;
  const slice = lessonWordList(lv, pos).slice(gi * GROUP, (gi + 1) * GROUP);
  startQuiz({
    title: `Bài tập nhóm ${gi + 1}: ${l.t}`,
    subtitle: `${lv} · Bài ${pos + 1} · ${slice.length} từ của nhóm ${gi + 1}`,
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
  const seed = Date.now() % 100000;
  const pool = shuffle(words, seed).slice(0, 60);
  // Chi dung cau vi du co ban dich tieng Viet that lam mau cau; khong bao gio
  // dung mau gia kieu Cau vi du voi tu thank (cam on) lam cau de dich.
  const seenEx = new Set();
  const patterns = [];
  const addPattern = w => {
    const vi = w && w.ex ? exVi(w.ex) : '';
    if (vi && !seenEx.has(w.ex)) { seenEx.add(w.ex); patterns.push([w.ex, vi]); }
  };
  pool.forEach(w => { if (patterns.length < 4) addPattern(w); });
  if (patterns.length < 4) {
    shuffle(allWords().filter(w => exVi(w.ex)), seed + 7)
      .forEach(w => { if (patterns.length < 4) addPattern(w); });
  }
  const fakeLesson = {
    w: pool.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]),
    p: patterns,
    g: { t: title, note: '', ex: [] }
  };
  return lessonQuestions(fakeLesson, count, seed, { vocabOnly: true });
}
window.startBankQuiz = function (lv) {
  startQuiz({ title: `Bài tập kho từ ${lv}`, subtitle: '',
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
  return `<h3 class="vt-title">Chia dạng theo thì</h3>` +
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
    title: `Bài tập chủ đề: ${t.name}`, subtitle: '',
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
  startQuiz({ title: (kind === 'toeic' ? 'TOEIC ' : 'IELTS ') + part + ' · Đề ' + (si + 1), subtitle: '', questions: examToQuiz(qs), backTo: 'exam', retry: `startExamSet('${kind}','${part}',${si})` });
};
window.startExamKind = function (kind, kindLabel, setIdx) {
  const all = D.exam[kind].filter(q => q.kind === kindLabel);
  const si = Number.isInteger(setIdx) ? setIdx : 0;
  const qs = all.slice(si * 10, si * 10 + 10);
  startQuiz({ title: (kind === 'toeic' ? 'TOEIC ' : 'IELTS ') + kindLabel + ' · Đề ' + (si + 1), subtitle: '', questions: examToQuiz(qs), backTo: 'exam', retry: `startExamKind('${kind}','${kindLabel}',${si})` });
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
    subtitle: `${qs.length} câu · ${minutes} phút`,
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
  return `<div class="card" style="text-align:center"><h2>${jjIcon('speak', 26)} Luyện nói theo mẫu</h2>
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
    return `<div class="card" style="text-align:center;padding:38px 22px">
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
  return `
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
  return `<div class="card"><h2>⚙️ Cài đặt học tập</h2>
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
