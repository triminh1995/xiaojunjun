try{localStorage.setItem('langChoice','en')}catch(e){}
// Hoc Tieng Anh - ung dung hoc tu so 0 den thanh thao (A1-C2, TOEIC, IELTS)
'use strict';
const D = window.DATA;
function exVi(ex){ return (D.exVi && D.exVi[ex]) || ''; }
function exViHtml(ex){ const t=exVi(ex); return t ? `<div class="ex-vi">${esc(unitText(t, ex + ' ' + t))}</div>` : ''; }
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
/* Seed moi cho moi lan lam bai: noi dung, thu tu cau va vi tri dap an
   deu doi giua cac lan lam, khong lap lai de cu. */
function freshSeed() { return ((Date.now() % 100000000) * 31 + Math.floor(Math.random() * 1000000)) % 2000000000; }
function questionAnswerText(q) { return q && q.opts ? q.opts[q.ans] : (q && q.accept ? q.accept[0] : ''); }
function questionKey(q) {
  return norm([q && q.q, q && q.audio, questionAnswerText(q)].join(' | '));
}
function dedupeQuestions(qs) {
  const seen = new Set(); const out = [];
  (qs || []).forEach(q => { const k = questionKey(q); if (q && q.q && !seen.has(k)) { seen.add(k); out.push(q); } });
  return out;
}
/* Tron deu theo dang cau: boc vong tron tung type (thu tu type da xao),
   tranh hai cau cung dang dung canh nhau khi con lua chon khac. */
function mixByType(qs, seed) {
  const byType = {};
  dedupeQuestions(qs).forEach(q => { (byType[q.type || ''] = byType[q.type || ''] || []).push(q); });
  const types = shuffle(Object.keys(byType), seed + 7);
  types.forEach((t, i) => { byType[t] = shuffle(byType[t], seed + 101 + i * 37); });
  const out = []; let round = 0, added = true;
  while (added) {
    added = false;
    for (const t of types) {
      if (byType[t][round]) { out.push(byType[t][round]); added = true; }
    }
    round++;
  }
  for (let i = 1; i < out.length; i++) {
    if (out[i].type !== out[i - 1].type) continue;
    const j = out.findIndex((q, k) => k > i && q.type !== out[i].type && (k + 1 >= out.length || out[k + 1].type !== out[i].type));
    if (j > i) { const t = out[i]; out[i] = out[j]; out[j] = t; }
  }
  return out;
}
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

/* ---------- Logo Jun Jun chinh thuc mau 2: JJ long nhau nen xanh duong (chon 29/12/2026) ---------- */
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
function stateKey() { return 'hta-state-' + currentUser.username.toLowerCase(); }
function clearGuestState() {
  // Khach hoc thu khong luu ben: xoa ca du lieu khach cua ban cu de tai lai
  // trang la tien do khach tro ve trang thai ban dau.
  try { sessionStorage.removeItem('hta-guest-session'); } catch (e) {}
  try { localStorage.removeItem('hta-guest-session'); } catch (e) {}
}
function displayName() { return currentUser ? currentUser.displayName : 'bạn'; }
function hasProgress(st) {
  if (!st || typeof st !== 'object') return false;
  const c = o => (o && typeof o === 'object') ? Object.keys(o).length : 0;
  return c(st.lessons) + c(st.units) + c(st.levelTests) + c(st.srs) + c(st.topicKnown) + c(st.activity) + c(st.examBest) > 0;
}
function readLocal(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
let saveTimer = null;
function save() {
  if (!currentUser) { clearGuestState(); return; } // khach: chi giu trong bo nho trang dang mo, tai lai la mat tien do
  S.updatedAt = Date.now();
  try { localStorage.setItem(stateKey(), JSON.stringify(S)); } catch (e) {}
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
  clearGuestState();
  let local = null;
  if (currentUser) {
    try { local = JSON.parse(localStorage.getItem(stateKey()) || 'null'); } catch (e) {}
  }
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
  clearGuestState();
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

/* Popup xac nhan trong trang (29/12/2026): thay confirm() mac dinh cua trinh
   duyet bang popup theo phong cach trang. Tra ve Promise<boolean>: true khi
   bam nut dong y, false khi huy / bam nen ngoai / phim Esc. Nut huy duoc
   focus mac dinh de tranh nop nham khi go Enter. */
function jjConfirm(opts) {
  opts = opts || {};
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'jj-confirm-back modal-back';
    back.innerHTML = `<div class="jj-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="jjConfirmTitle" aria-describedby="jjConfirmMsg">
      <div class="jj-confirm-ic" aria-hidden="true">?</div>
      <h2 id="jjConfirmTitle">${esc(opts.title || 'Xác nhận')}</h2>
      <p class="jj-confirm-msg" id="jjConfirmMsg">${opts.messageHtml || esc(opts.message || '')}</p>
      <div class="jj-confirm-actions">
        <button type="button" class="btn ghost" data-jj="cancel">${esc(opts.cancelLabel || 'Huỷ')}</button>
        <button type="button" class="btn" data-jj="ok">${esc(opts.okLabel || 'Đồng ý')}</button>
      </div>
    </div>`;
    const prevFocus = document.activeElement;
    function done(val) {
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) {} }
      resolve(val);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Tab') {
        const btns = [...back.querySelectorAll('button')];
        const i = btns.indexOf(document.activeElement);
        e.preventDefault();
        btns[(i + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus();
      }
    }
    back.addEventListener('click', e => { if (e.target === back) done(false); });
    back.querySelector('[data-jj="cancel"]').addEventListener('click', () => done(false));
    back.querySelector('[data-jj="ok"]').addEventListener('click', () => done(true));
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(back);
    back.querySelector('[data-jj="cancel"]').focus();
  });
}
window.jjConfirm = jjConfirm;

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
      u.rate = typeof slow === 'number' ? slow : slow ? 0.3 : 0.92;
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
  // Nut Trang chu (chot 29/12/2026): bam vao ra trang dau tien luc moi vao
  // (man hinh chon ngon ngu), khong phai dashboard trong phan hoc.
  $('#sideNav').innerHTML = VIEWS.map(([id, ic, name]) =>
    id === 'home'
      ? `<button class="${view === id ? 'on' : ''}" onclick="goHomeStart()" title="Trang chủ — về màn hình chọn ngôn ngữ"><span class="ic">${icon(ic)}</span>${name}</button>`
      : `<button class="${view === id ? 'on' : ''}" onclick="go('${id}')"><span class="ic">${icon(ic)}</span>${name}${id === 'review' && due ? ` <span class="pill gold">${due}</span>` : ''}</button>`).join('');
  $('#bottomNav').innerHTML = VIEWS.filter(v => ['home', 'roadmap', 'units', 'vocab', 'exam', 'review'].includes(v[0])).map(([id, ic, name]) =>
    id === 'home'
      ? `<button data-view="${id}" class="${view === id ? 'on' : ''}" onclick="goHomeStart()" title="Trang chủ — về màn hình chọn ngôn ngữ" aria-label="Trang chủ — về màn hình chọn ngôn ngữ"><span class="ic">${icon(ic, 30)}</span>${name}</button>`
      : `<button data-view="${id}" class="${view === id ? 'on' : ''}" onclick="go('${id}')"><span class="ic">${icon(ic, 30)}</span>${name.replace(' chủ đề', '').replace(' SRS', '')}</button>`).join('');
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
  <div class="ex">“${esc(unitText(w.ex))}”</div>${exViHtml(w.ex)}
  <button type="button" class="word-detail-btn" onclick="openWordDetail('${esc(w.key).replace(/'/g, "\\'")}')">${jjIcon('book', 17)} Chi tiết</button></div>`;
}
/* ---------- Popup chi tiet tu (28/12/2026) ---------- */
let wordPopupKey = null;
let wordPopupPushed = false;
function wordDetailHtml(w) {
  const known = S.topicKnown[w.key] || ((S.srs[w.key] || {}).step >= 4);
  return `<div class="wd-head"><span class="word-head"><span class="wd-word">${esc(w.word)}</span><button class="word-speak" onclick="speak('${esc(w.word).replace(/'/g, "\\'")}')" title="Nghe phát âm" aria-label="Nghe phát âm ${esc(w.word)}">${jjIcon('volume', 20)}</button></span><span class="pill ${known ? 'ok' : 'blue'}">${known ? 'Đã thuộc' : esc(w._lvLabel || w.lv)}</span></div>
  <div class="ipa">${esc(w.ipa)} · ${esc(w.pos)}</div><div class="word-vi wd-vi"><b>${esc(w.vi)}</b></div>
  <div class="ex">“${esc(unitText(w.ex))}”</div>${exViHtml(w.ex)}${wordExtraHtml(w)}${wordVerbHtml(w)}
  <div class="wd-actions">
    <button class="speak-btn" onclick="speak('${esc(unitText(w.ex)).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Câu ví dụ</button>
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
      <div class="card"><h3>${due} từ cần ôn hôm nay</h3>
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
    <span class="vocab-card-top"><span class="vocab-ic">${topicIcon(t, 32)}</span><b class="vocab-name" title="${esc(t.name)}">${esc(t.name)}</b><span class="vocab-arrow" aria-hidden="true">→</span></span>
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
  return `<div class="card"><h2>${jjIcon('roadmap', 26)} Lộ trình đầy đủ A1 → C2</h2></div>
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
[1,"Cấu trúc câu trong tiếng Anh","S + V + (O) + (trạng ngữ)",
["Câu tiếng Anh cơ bản cần chủ ngữ (S) và động từ (V); tân ngữ (O) xuất hiện khi động từ cần đối tượng.","Trật tự thường là S-V-O, ví dụ I read books; không đảo tân ngữ lên trước động từ như tiếng Việt đôi khi vẫn hiểu được.","Trạng ngữ (Adverbial) chỉ nơi chốn, thời gian, cách thức thường đặt cuối câu: at school, every day, yesterday. Phân biệt: trạng từ (adverb) là một từ như yesterday, slowly; trạng ngữ là thành phần của câu, có thể là một trạng từ, một cụm như at home, every evening hoặc một mệnh đề.","Câu hỏi đảo trợ động từ lên trước chủ ngữ: Do you like tea?; câu phủ định thêm not sau trợ động từ."],
[["David reads a book every evening.","David đọc một cuốn sách mỗi buổi tối."],["She is a kind teacher.","Cô ấy là một giáo viên tốt bụng."],["We live in a small city.","Chúng tôi sống trong một thành phố nhỏ."],["Do you speak English?","Bạn có nói tiếng Anh không?"]],
[["Alphabet and phonemic chart",[["A","How do you spell your name?","Bạn đánh vần tên mình thế nào?"],["B","D-A-V-I-D. It is David.","D-A-V-I-D. Đó là David."],["A","What sound is in the word cat?","Âm nào có trong từ cat?"],["B","It starts with the /k/ sound.","Nó bắt đầu bằng âm /k/."]],"How does B spell the name?",["D-A-V-I-D","D-A-I-V-D","D-V-A-I-D","D-A-V-I-E"],0,"B đánh vần D-A-V-I-D."],
["Numbers",[["A","What is your phone number?","Số điện thoại của bạn là gì?"],["B","It is zero nine zero, one two three.","Đó là 090, 123."],["A","How many students are here?","Có bao nhiêu học sinh ở đây?"],["B","There are twenty students.","Có hai mươi học sinh."]],"How many students are there?",["Twelve","Twenty","Two","Ten"],1,"B nói twenty, tức hai mươi."]],
["A Small Classroom","David studies in a small classroom near his home. Every morning, he opens his notebook and writes new English words. His teacher speaks slowly and uses clear examples. David listens carefully, repeats the sentences, and asks questions when he does not understand. After class, he reviews the lesson for fifteen minutes. He believes small steps every day can build strong language skills over time. He also writes one short paragraph about his day before going to bed.","David học trong một lớp học nhỏ gần nhà. Mỗi buổi sáng, anh mở vở và viết các từ tiếng Anh mới. Giáo viên nói chậm và dùng ví dụ rõ ràng. David lắng nghe cẩn thận, lặp lại các câu và đặt câu hỏi khi chưa hiểu. Sau giờ học, anh ôn bài mười lăm phút. Anh tin những bước nhỏ mỗi ngày có thể xây dựng kỹ năng ngôn ngữ vững chắc theo thời gian. Anh cũng viết một đoạn ngắn về ngày của mình trước khi đi ngủ.","What does David do after class?",["He sleeps immediately.","He reviews the lesson.","He buys a new phone.","He leaves the city."],1,"Bài đọc nói sau giờ học David ôn bài mười lăm phút."],
["Viết 2-3 câu giới thiệu bản thân, nơi ở và một thói quen học tập.","My name is David. I live in Kyoto and I study English every evening.","Tên tôi là David. Tôi sống ở Kyoto và học tiếng Anh mỗi buổi tối."],
[["She _____ a student.",["is","are","am","be"],0,"Chủ ngữ she đi với is. Câu đúng: She is a student. (Cô ấy là học sinh.)"],["I _____ English every day.",["studies","study","studying","studied yesterday"],1,"Chủ ngữ I dùng động từ nguyên mẫu study. Câu đúng: I study English every day. (Tôi học tiếng Anh mỗi ngày.)"],["_____ you like coffee?",["Does","Do","Is","Are"],1,"Câu hỏi với you dùng Do. Câu đúng: Do you like coffee? (Bạn có thích cà phê không?)"],["They _____ in Hanoi.",["lives","live","living","is live"],1,"Chủ ngữ số nhiều they đi với live. Câu đúng: They live in Hanoi. (Họ sống ở Hà Nội.)"],["He does not _____ football.",["plays","play","playing","played"],1,"Sau does not dùng động từ nguyên mẫu play. Câu đúng: He does not play football. (Anh ấy không chơi bóng đá.)"],["We _____ happy today.",["is","am","are","be"],2,"Chủ ngữ we đi với are. Câu đúng: We are happy today. (Hôm nay chúng tôi vui.)"]]],

[2,"Danh từ & đại từ","Danh từ đếm được / không đếm được; đại từ nhân xưng",
["Danh từ đếm được có số ít và số nhiều: a book, two books; đa số thêm -s hoặc -es.","Danh từ không đếm được như water, rice, information thường không thêm -s và dùng động từ số ít.","Đại từ chủ ngữ: I, you, he, she, it, we, they; đại từ tân ngữ: me, you, him, her, it, us, them.","Tính từ sở hữu đứng trước danh từ (my book), còn đại từ sở hữu đứng một mình (mine)."],
[["David has two notebooks.","David có hai cuốn vở."],["This water is cold.","Nước này lạnh."],["She gave him a pen.","Cô ấy đưa cho anh ấy một cây bút."],["Our house is near the river.","Nhà của chúng tôi gần sông."]],
[["Saying hello",[["A","Hello, I am Anna. Nice to meet you.","Xin chào, tôi là Anna. Rất vui được gặp bạn."],["B","Hi Anna, I am David. Nice to meet you too.","Chào Anna, tôi là David. Tôi cũng rất vui được gặp bạn."],["A","Where are you from?","Bạn đến từ đâu?"],["B","I am from Vietnam.","Tôi đến từ Việt Nam."]],"Where is David from?",["Japan","Vietnam","Korea","Thailand"],1,"David nói anh đến từ Việt Nam."],
["Goodbye",[["A","I have to go now. Goodbye!","Tôi phải đi bây giờ. Tạm biệt!"],["B","Goodbye. See you tomorrow.","Tạm biệt. Hẹn gặp bạn ngày mai."],["A","Have a nice evening.","Chúc bạn buổi tối vui vẻ."],["B","Thank you. You too.","Cảm ơn bạn. Bạn cũng vậy."]],"When will they meet again?",["Tonight","Tomorrow","Next year","Never"],1,"B nói hẹn gặp ngày mai."]],
["My Family Photo","In this photo, David stands beside his mother and his younger sister. His mother holds a small bag, and his sister smiles at the camera. Behind them, there is a green garden with many flowers. David likes this photo because everyone looks relaxed and happy. He keeps a copy on his desk and shows it to his friends when they ask about his family. The photo always reminds him of a warm and peaceful afternoon at home.","Trong bức ảnh này, David đứng cạnh mẹ và em gái. Mẹ anh cầm một chiếc túi nhỏ, còn em gái mỉm cười trước máy ảnh. Phía sau họ là khu vườn xanh với nhiều hoa. David thích bức ảnh này vì mọi người trông thoải mái và hạnh phúc. Anh giữ một bản trên bàn và cho bạn bè xem khi họ hỏi về gia đình anh. Bức ảnh luôn nhắc anh nhớ về một buổi chiều ấm áp và bình yên ở nhà.","Who is beside David in the photo?",["His father and brother","His mother and sister","His teacher and friend","His neighbours"],1,"Bài đọc nói David đứng cạnh mẹ và em gái."],
["Viết 2-3 câu về hai đồ vật của bạn và một thành viên trong gia đình.","I have a blue bag and two pens. My mother is kind and she cooks very well.","Tôi có một chiếc túi màu xanh và hai cây bút. Mẹ tôi tốt bụng và nấu ăn rất ngon."],
[["There are three _____ on the table.",["book","books","bookes","a book"],1,"Số ba cần danh từ số nhiều books. Câu đúng: There are three books on the table. (Có ba cuốn sách trên bàn.)"],["_____ is my sister.",["Her","She","Hers","Him"],1,"Đại từ chủ ngữ she đứng đầu câu. Câu đúng: She is my sister. (Cô ấy là chị/em gái của tôi.)"],["Please give _____ the key.",["I","me","my","mine"],1,"Sau động từ give dùng đại từ tân ngữ me. Câu đúng: Please give me the key. (Hãy đưa tôi chìa khóa.)"],["This bag is _____.",["my","me","mine","I"],2,"Đại từ sở hữu mine đứng một mình. Câu đúng: This bag is mine. (Chiếc túi này là của tôi.)"],["_____ information is useful.",["These","This","Those","Many"],1,"Information không đếm được, dùng this. Câu đúng: This information is useful. (Thông tin này hữu ích.)"],["The children are playing with _____ toys.",["their","them","theirs","they"],0,"Tính từ sở hữu their đứng trước toys. Câu đúng: The children are playing with their toys. (Bọn trẻ đang chơi với đồ chơi của chúng.)"]]],

[3,"Mạo từ","a/an + danh từ số ít; the + danh từ xác định; không mạo từ",
["Dùng a trước âm phụ âm và an trước âm nguyên âm: a book, an apple, an hour.","Dùng the khi người nghe biết rõ đối tượng nào, hoặc khi vật là duy nhất: the sun, the book on the table.","Không dùng mạo từ trước danh từ số nhiều/không đếm được nói chung: I like music; Dogs are friendly.","Không dùng a/an với danh từ không đếm được; dùng some hoặc lượng từ: some water, a glass of water."],
[["David bought an umbrella yesterday.","David đã mua một chiếc ô hôm qua."],["The sun rises in the east.","Mặt trời mọc ở phía đông."],["She is a doctor.","Cô ấy là bác sĩ."],["I drink water every morning.","Tôi uống nước mỗi buổi sáng."]],
[["Myself",[["A","Tell me about yourself.","Hãy kể về bản thân bạn."],["B","I am David. I am a worker in Japan.","Tôi là David. Tôi là công nhân ở Nhật Bản."],["A","What do you do in your free time?","Bạn làm gì lúc rảnh?"],["B","I study English and take photos.","Tôi học tiếng Anh và chụp ảnh."]],"What does David do in his free time?",["He only sleeps.","He studies English and takes photos.","He drives a bus.","He teaches music."],1,"David học tiếng Anh và chụp ảnh lúc rảnh."],
["Hobbies",[["A","What is your hobby?","Sở thích của bạn là gì?"],["B","I like playing the guitar.","Tôi thích chơi ghi-ta."],["A","How often do you practise?","Bạn luyện tập bao lâu một lần?"],["B","I practise three times a week.","Tôi luyện tập ba lần một tuần."]],"How often does B practise?",["Every day","Once a month","Three times a week","Never"],2,"B luyện tập ba lần một tuần."]],
["A New Umbrella","On a rainy afternoon, David went to a small shop near the station. He bought a blue umbrella because he did not want to get wet. The shopkeeper smiled and put the umbrella in a paper bag. When David walked outside, the rain became heavier, but he stayed dry. At home, he placed the umbrella by the door so he could find it easily the next morning. He was glad that he had made a wise choice at the shop.","Vào một buổi chiều mưa, David đến một cửa hàng nhỏ gần ga. Anh mua một chiếc ô màu xanh vì không muốn bị ướt. Chủ cửa hàng mỉm cười và đặt chiếc ô vào túi giấy. Khi David bước ra ngoài, mưa nặng hạt hơn nhưng anh vẫn khô ráo. Về nhà, anh đặt chiếc ô cạnh cửa để sáng hôm sau dễ tìm. Anh vui vì đã lựa chọn khôn ngoan ở cửa hàng.","Why did David buy an umbrella?",["He liked the colour only.","He did not want to get wet.","It was a gift for his friend.","The shop was closing."],1,"David mua ô vì không muốn bị ướt."],
["Viết 2-3 câu về một đồ vật bạn mua gần đây, dùng a/an và the.","I bought a notebook yesterday. The notebook has a green cover and many pages.","Tôi đã mua một cuốn vở hôm qua. Cuốn vở có bìa xanh và nhiều trang."],
[["She eats _____ apple every day.",["a","an","the apples","some apple"],1,"Apple bắt đầu bằng âm nguyên âm nên dùng an. Câu đúng: She eats an apple every day. (Cô ấy ăn một quả táo mỗi ngày.)"],["_____ moon is bright tonight.",["A","An","The","No article"],2,"Mặt trăng là duy nhất nên dùng the. Câu đúng: The moon is bright tonight. (Tối nay trăng sáng.)"],["He is _____ honest man.",["a","an","the man","some"],1,"Honest bắt đầu bằng âm nguyên âm /ɒ/ nên dùng an. Câu đúng: He is an honest man. (Anh ấy là người trung thực.)"],["I like _____ music.",["a","an","the a","no article"],3,"Music nói chung không dùng mạo từ. Câu đúng: I like music. (Tôi thích âm nhạc.)"],["Please close _____ door.",["a","an","the","some"],2,"Cửa được xác định trong ngữ cảnh nên dùng the. Câu đúng: Please close the door. (Hãy đóng cửa lại.)"],["She wants to be _____ engineer.",["a","an","the engineers","some"],1,"Engineer bắt đầu bằng âm nguyên âm nên dùng an. Câu đúng: She wants to be an engineer. (Cô ấy muốn trở thành kỹ sư.)"]]],

[4,"Lượng từ","some/any, much/many, a lot of, few/little, each/every",
["Many dùng với danh từ đếm được số nhiều; much dùng với danh từ không đếm được, thường trong câu hỏi/phủ định.","Some thường dùng trong câu khẳng định và lời mời; any dùng trong câu hỏi và phủ định.","A few = một ít (đếm được, nghĩa tích cực); few = rất ít; a little = một ít (không đếm được); little = rất ít.","Each nhấn mạnh từng cá thể, every nhấn mạnh toàn bộ nhóm; cả hai đi với danh từ số ít."],
[["David has a few close friends.","David có một vài người bạn thân."],["There is not much time left.","Không còn nhiều thời gian."],["Would you like some tea?","Bạn có muốn uống chút trà không?"],["Every student has a notebook.","Mỗi học sinh đều có một cuốn vở."]],
[["Price and money",[["A","How much is this shirt?","Chiếc áo này giá bao nhiêu?"],["B","It is two thousand yen.","Nó giá hai nghìn yên."],["A","That is a little expensive.","Hơi đắt một chút."],["B","But it is good quality.","Nhưng chất lượng của nó tốt."]],"How much is the shirt?",["Two hundred yen","Two thousand yen","Twenty thousand yen","Five thousand yen"],1,"Áo giá hai nghìn yên."],
["Shopping",[["A","Can I help you?","Tôi có thể giúp bạn không?"],["B","Yes, I am looking for a warm jacket.","Vâng, tôi đang tìm một chiếc áo khoác ấm."],["A","What size do you need?","Bạn cần cỡ nào?"],["B","Medium, please.","Cỡ trung bình, làm ơn."]],"What is B looking for?",["A pair of shoes","A warm jacket","A hat","A bag"],1,"B đang tìm áo khoác ấm."]],
["At the Market","David went to the market on Sunday morning to buy food for the week. He bought some rice, a few eggs, and many fresh vegetables. He did not buy much meat because it was expensive that day. The seller gave him a small discount, so David smiled and thanked her. At home, he put everything in the kitchen and planned simple, healthy meals for the next few days. Careful shopping helped him save money and avoid wasting good food.","David đi chợ sáng Chủ nhật để mua thực phẩm cho tuần. Anh mua một ít gạo, vài quả trứng và nhiều rau tươi. Anh không mua nhiều thịt vì hôm đó thịt đắt. Người bán giảm giá một chút nên David mỉm cười và cảm ơn bà. Về nhà, anh cất mọi thứ vào bếp và lên kế hoạch các bữa ăn đơn giản, lành mạnh cho vài ngày tới. Mua sắm cẩn thận giúp anh tiết kiệm tiền và tránh lãng phí thực phẩm ngon.","Why did David buy little meat?",["He forgot his money.","Meat was expensive.","He does not eat meat.","The market had no meat."],1,"Bài đọc nói thịt đắt hôm đó."],
["Viết 2-3 câu về đồ bạn mua ở chợ, dùng some, a few và many.","I bought some fruit and a few eggs. There were many people at the market.","Tôi đã mua một ít trái cây và vài quả trứng. Có nhiều người ở chợ."],
[["How _____ books do you have?",["much","many","little","a little"],1,"Books đếm được số nhiều nên dùng many. Câu đúng: How many books do you have? (Bạn có bao nhiêu cuốn sách?)"],["There is not _____ sugar in the jar.",["many","much","a few","each"],1,"Sugar không đếm được nên dùng much. Câu đúng: There is not much sugar in the jar. (Không có nhiều đường trong lọ.)"],["Would you like _____ coffee?",["any","some","many","few"],1,"Lời mời dùng some. Câu đúng: Would you like some coffee? (Bạn có muốn uống cà phê không?)"],["She has _____ friends, so she often feels lonely.",["a few","few","a little","much"],1,"Few nghĩa rất ít, hợp với cảm giác cô đơn. Câu đúng: She has few friends, so she often feels lonely. (Cô ấy có rất ít bạn nên thường cảm thấy cô đơn.)"],["_____ student must bring a pen.",["Many","Every","Much","Some students"],1,"Every đi với danh từ số ít student. Câu đúng: Every student must bring a pen. (Mỗi học sinh phải mang một cây bút.)"],["I do not have _____ money today.",["some","any","many","a few"],1,"Câu phủ định dùng any với money. Câu đúng: I do not have any money today. (Hôm nay tôi không có tiền.)"]]],

[5,"Thì hiện tại đơn","S + V(s/es); do/does + S + V?",
["Hiện tại đơn diễn tả thói quen, sự thật hiển nhiên và lịch trình cố định.","He/she/it đi với động từ thêm -s/-es: works, watches; I/you/we/they dùng động từ nguyên mẫu.","Câu hỏi và phủ định dùng do/does; sau does, động từ chính trở về nguyên mẫu.","Trạng từ tần suất (always, usually, often, sometimes, never) thường đứng trước động từ chính."],
[["David gets up at six every day.","David dậy lúc sáu giờ mỗi ngày."],["Water boils at 100 degrees Celsius.","Nước sôi ở 100 độ C."],["She does not work on Sundays.","Cô ấy không làm việc vào Chủ nhật."],["Does he speak Japanese well?","Anh ấy nói tiếng Nhật giỏi không?"]],
[["Greetings",[["A","Good morning, Mrs Lee.","Chào buổi sáng, bà Lee."],["B","Good morning, David. How are you?","Chào buổi sáng, David. Bạn khỏe không?"],["A","I am fine, thank you.","Tôi khỏe, cảm ơn bà."],["B","Have a good day.","Chúc bạn một ngày tốt lành."]],"How is David?",["Tired","Fine","Sick","Busy"],1,"David nói anh khỏe."],
["Family",[["A","How many people are in your family?","Gia đình bạn có bao nhiêu người?"],["B","There are four people in my family.","Gia đình tôi có bốn người."],["A","What does your father do?","Bố bạn làm nghề gì?"],["B","He is a farmer.","Ông là nông dân."]],"What does B's father do?",["He is a teacher.","He is a farmer.","He is a driver.","He is a doctor."],1,"Bố của B là nông dân."]],
["David's Daily Routine","David usually wakes up at six in the morning. He drinks a glass of water, exercises for ten minutes, and eats a simple breakfast. Then he takes the train to work. In the evening, he cooks dinner, studies English, and calls his family. He goes to bed before eleven because he wants enough sleep. His routine is simple, but it helps him stay healthy and focused. On weekends, he relaxes with friends but still keeps his sleeping time regular.","David thường thức dậy lúc sáu giờ sáng. Anh uống một cốc nước, tập thể dục mười phút và ăn bữa sáng đơn giản. Sau đó anh đi tàu đến nơi làm việc. Buổi tối, anh nấu bữa tối, học tiếng Anh và gọi cho gia đình. Anh đi ngủ trước mười một giờ vì muốn ngủ đủ. Thói quen của anh đơn giản nhưng giúp anh khỏe mạnh và tập trung. Vào cuối tuần, anh thư giãn với bạn bè nhưng vẫn giữ giờ ngủ đều đặn.","Why does David go to bed before eleven?",["He wants enough sleep.","He has no work.","He watches television.","He visits friends."],0,"David đi ngủ sớm vì muốn ngủ đủ."],
["Viết 2-3 câu về thói quen hằng ngày của bạn ở hiện tại đơn.","I wake up early and go to work by train. In the evening, I study English for thirty minutes.","Tôi dậy sớm và đi làm bằng tàu. Buổi tối, tôi học tiếng Anh ba mươi phút."],
[["He _____ to work by bus.",["go","goes","going","gone"],1,"He đi với goes. Câu đúng: He goes to work by bus. (Anh ấy đi làm bằng xe buýt.)"],["They _____ football on Sundays.",["plays","play","playing","is play"],1,"They dùng động từ nguyên mẫu play. Câu đúng: They play football on Sundays. (Họ chơi bóng đá vào Chủ nhật.)"],["_____ she like spicy food?",["Do","Does","Is","Are"],1,"She dùng trợ động từ does. Câu đúng: Does she like spicy food? (Cô ấy có thích đồ ăn cay không?)"],["My father does not _____ coffee.",["drinks","drink","drinking","drank"],1,"Sau does not dùng drink nguyên mẫu. Câu đúng: My father does not drink coffee. (Bố tôi không uống cà phê.)"],["The train _____ at seven every morning.",["leave","leaves","leaving","left"],1,"The train số ít nên dùng leaves. Câu đúng: The train leaves at seven every morning. (Tàu khởi hành lúc bảy giờ mỗi sáng.)"],["I always _____ my homework after dinner.",["does","do","doing","done"],1,"I dùng do. Câu đúng: I always do my homework after dinner. (Tôi luôn làm bài tập sau bữa tối.)"]]],

[6,"Thì hiện tại tiếp diễn","S + am/is/are + V-ing",
["Hiện tại tiếp diễn diễn tả hành động đang xảy ra lúc nói hoặc quanh thời điểm hiện tại.","Công thức: am/is/are + động từ thêm -ing; bỏ e cuối trước -ing: make → making.","Một số động từ trạng thái như know, like, want, believe thường không dùng dạng tiếp diễn.","Dấu hiệu thường gặp: now, right now, at the moment, Look!, Listen!"],
[["David is studying English now.","David đang học tiếng Anh bây giờ."],["Look! The baby is smiling.","Nhìn kìa! Em bé đang mỉm cười."],["They are not working today.","Hôm nay họ không làm việc."],["Is she cooking dinner at the moment?","Hiện tại cô ấy có đang nấu bữa tối không?"]],
[["Habits",[["A","What are you doing these days?","Dạo này bạn đang làm gì?"],["B","I am learning to cook healthy food.","Tôi đang học nấu món ăn lành mạnh."],["A","That sounds great. Is it difficult?","Nghe hay đấy. Có khó không?"],["B","A little, but I enjoy it.","Hơi khó, nhưng tôi thích."]],"What is B learning?",["To drive","To cook healthy food","To sing","To paint"],1,"B đang học nấu món ăn lành mạnh."],
["Outdoor activities",[["A","It is sunny today. Shall we go cycling?","Hôm nay trời nắng. Chúng ta đi đạp xe nhé?"],["B","Good idea. I am putting on my shoes now.","Ý hay. Tôi đang mang giày bây giờ."],["A","Do not forget your water bottle.","Đừng quên bình nước."],["B","Thanks, I have it in my bag.","Cảm ơn, tôi có nó trong túi rồi."]],"What are they going to do?",["Go swimming","Go cycling","Play tennis","Climb a mountain"],1,"Họ sẽ đi đạp xe."]],
["A Busy Kitchen","It is Sunday evening, and David is cooking dinner in his small kitchen. He is cutting vegetables while rice is cooking in the pot. His friend is setting the table and pouring tea into two cups. Outside, rain is falling softly against the window. The kitchen smells warm and pleasant. David is smiling because cooking with a friend makes an ordinary evening feel special and relaxing. Soon, they will sit down together and enjoy the hot, delicious meal.","Đó là tối Chủ nhật, và David đang nấu bữa tối trong căn bếp nhỏ. Anh đang cắt rau trong khi cơm đang nấu trong nồi. Bạn anh đang dọn bàn và rót trà vào hai chiếc cốc. Bên ngoài, mưa đang rơi nhẹ vào cửa sổ. Căn bếp có mùi ấm áp dễ chịu. David đang mỉm cười vì nấu ăn cùng bạn khiến buổi tối bình thường trở nên đặc biệt và thư giãn. Chẳng mấy chốc, họ sẽ ngồi cùng nhau và thưởng thức bữa ăn nóng hổi, ngon miệng.","What is David's friend doing?",["Cutting vegetables","Setting the table and pouring tea","Washing the car","Reading a book"],1,"Bạn của David đang dọn bàn và rót trà."],
["Viết 2-3 câu tả điều bạn và người thân đang làm lúc này.","I am writing English sentences now. My sister is listening to music in her room.","Tôi đang viết các câu tiếng Anh bây giờ. Em gái tôi đang nghe nhạc trong phòng."],
[["She _____ a letter now.",["write","writes","is writing","wrote"],2,"Now cần hiện tại tiếp diễn is writing. Câu đúng: She is writing a letter now. (Cô ấy đang viết thư bây giờ.)"],["Listen! Someone _____ at the door.",["knock","knocks","is knocking","knocked yesterday"],2,"Listen! báo hiệu hành động đang xảy ra. Câu đúng: Listen! Someone is knocking at the door. (Nghe kìa! Ai đó đang gõ cửa.)"],["They _____ football at the moment.",["is playing","are playing","plays","play yesterday"],1,"They đi với are playing. Câu đúng: They are playing football at the moment. (Họ đang chơi bóng đá lúc này.)"],["I _____ the answer.",["am knowing","know","is knowing","knowing"],1,"Know là động từ trạng thái, dùng hiện tại đơn. Câu đúng: I know the answer. (Tôi biết câu trả lời.)"],["_____ he sleeping now?",["Do","Does","Is","Are"],2,"Câu hỏi tiếp diễn với he dùng Is. Câu đúng: Is he sleeping now? (Anh ấy đang ngủ phải không?)"],["We are _____ for the bus.",["wait","waits","waiting","waited"],2,"Sau are dùng waiting. Câu đúng: We are waiting for the bus. (Chúng tôi đang chờ xe buýt.)"]]],

[7,"Thì hiện tại hoàn thành","S + have/has + V3 (past participle)",
["Hiện tại hoàn thành nối quá khứ với hiện tại: hành động vừa xảy ra, kinh nghiệm, hoặc kết quả còn liên quan.","He/she/it dùng has, các chủ ngữ còn lại dùng have; động từ chính ở dạng quá khứ phân từ (V3).","For + khoảng thời gian (for two years); since + mốc thời gian (since 2020).","Already, just, ever, never, yet là dấu hiệu thường gặp; yet dùng trong câu hỏi và phủ định."],
[["David has lived in Japan for three years.","David đã sống ở Nhật Bản được ba năm."],["I have just finished my homework.","Tôi vừa làm xong bài tập."],["Have you ever visited Kyoto?","Bạn đã từng đến Kyoto chưa?"],["She has not called me yet.","Cô ấy vẫn chưa gọi cho tôi."]],
[["Jobs",[["A","What job do you want in the future?","Tương lai bạn muốn làm nghề gì?"],["B","I want to be a teacher.","Tôi muốn trở thành giáo viên."],["A","Have you worked with children before?","Bạn đã từng làm việc với trẻ em chưa?"],["B","Yes, I have helped at a summer class.","Rồi, tôi đã hỗ trợ ở một lớp hè."]],"What job does B want?",["A doctor","A teacher","A cook","An engineer"],1,"B muốn trở thành giáo viên."],
["School",[["A","Have you finished the English homework?","Bạn đã làm xong bài tập tiếng Anh chưa?"],["B","Yes, I have just finished it.","Rồi, tôi vừa làm xong."],["A","Was it difficult?","Bài có khó không?"],["B","A little, but the examples helped me.","Hơi khó, nhưng các ví dụ đã giúp tôi."]],"Has B finished the homework?",["No, not yet.","Yes, just now.","Yes, last week.","No, never."],1,"B vừa làm xong bài tập."]],
["Learning a New Skill","David has studied English for two years. At first, he could only say a few simple sentences. Since then, he has learned many useful words and has practised speaking with friends. He has not become perfect, but he feels more confident now. Last week, he helped a visitor at the station in English. That small success showed him that steady practice really works. Now he plans to join a speaking club to improve even faster.","David đã học tiếng Anh được hai năm. Ban đầu, anh chỉ nói được vài câu đơn giản. Từ đó, anh đã học nhiều từ hữu ích và luyện nói với bạn bè. Anh chưa trở nên hoàn hảo nhưng giờ cảm thấy tự tin hơn. Tuần trước, anh đã giúp một du khách ở ga bằng tiếng Anh. Thành công nhỏ đó cho anh thấy luyện tập đều đặn thật sự hiệu quả. Giờ anh dự định tham gia câu lạc bộ nói để tiến bộ nhanh hơn nữa.","How long has David studied English?",["For two months","For two years","For ten years","Since yesterday"],1,"David đã học tiếng Anh được hai năm."],
["Viết 2-3 câu về một kỹ năng bạn đã học và thời gian học.","I have learned Japanese for three years. I have just passed a speaking test.","Tôi đã học tiếng Nhật được ba năm. Tôi vừa đậu một bài kiểm tra nói."],
[["She _____ finished her work.",["have","has","is","does"],1,"She dùng has trong hiện tại hoàn thành. Câu đúng: She has finished her work. (Cô ấy đã hoàn thành công việc.)"],["I have lived here _____ 2021.",["for","since","from yesterday","at"],1,"Since đi với mốc thời gian 2021. Câu đúng: I have lived here since 2021. (Tôi đã sống ở đây từ năm 2021.)"],["Have you _____ eaten sushi?",["ever","yet yesterday","for","since"],0,"Ever dùng trong câu hỏi kinh nghiệm. Câu đúng: Have you ever eaten sushi? (Bạn đã từng ăn sushi chưa?)"],["They have not arrived _____.",["already","yet","ever","just now yesterday"],1,"Yet dùng trong câu phủ định. Câu đúng: They have not arrived yet. (Họ vẫn chưa đến.)"],["He has _____ his keys, so he cannot open the door.",["lose","lost","loses","losing"],1,"Sau has dùng V3 lost. Câu đúng: He has lost his keys, so he cannot open the door. (Anh ấy đã mất chìa khóa nên không mở được cửa.)"],["We have known each other _____ five years.",["since","for","at","in yesterday"],1,"For đi với khoảng thời gian five years. Câu đúng: We have known each other for five years. (Chúng tôi đã quen nhau được năm năm.)"]]],

[8,"Thì quá khứ đơn","S + V2/ed; did + S + V?",
["Quá khứ đơn diễn tả hành động đã kết thúc tại thời điểm xác định trong quá khứ.","Động từ có quy tắc thêm -ed: worked, watched; nhiều động từ bất quy tắc: go → went, see → saw.","Câu hỏi và phủ định dùng did/did not, động từ chính trở về nguyên mẫu.","Dấu hiệu: yesterday, last night/week/year, ago, in 2020."],
[["David visited his hometown last year.","David đã về thăm quê năm ngoái."],["She cooked dinner yesterday evening.","Cô ấy đã nấu bữa tối tối qua."],["Did you watch the film last night?","Tối qua bạn có xem phim không?"],["We did not go out because it rained.","Chúng tôi đã không ra ngoài vì trời mưa."]],
[["Holiday",[["A","Where did you go on holiday?","Bạn đã đi đâu vào kỳ nghỉ?"],["B","I went to the beach with my family.","Tôi đã đi biển với gia đình."],["A","Did you swim in the sea?","Bạn có bơi ở biển không?"],["B","Yes, we swam every morning.","Có, chúng tôi bơi mỗi buổi sáng."]],"Where did B go on holiday?",["To the mountains","To the beach","To a museum","To school"],1,"B đã đi biển."],
["Past life",[["A","Where did you live when you were a child?","Khi còn nhỏ bạn sống ở đâu?"],["B","I lived in a village near a river.","Tôi sống ở một ngôi làng gần sông."],["A","Did you walk to school?","Bạn có đi bộ đến trường không?"],["B","Yes, I walked with my friends.","Có, tôi đi bộ với bạn bè."]],"How did B go to school?",["By bus","By bicycle","On foot","By train"],2,"B đi bộ đến trường."]],
["A Trip to the Sea","Last summer, David travelled to the sea with two friends. They left early in the morning and arrived before noon. The water was clear, and the sky was bright blue. They swam, ate fresh seafood, and took many photos near the shore. In the evening, they watched the sunset together. David felt tired but happy because the short trip gave him wonderful memories. He promised himself that he would return to that beach again one day.","Mùa hè năm ngoái, David đi biển với hai người bạn. Họ khởi hành sớm vào buổi sáng và đến trước buổi trưa. Nước trong và bầu trời xanh sáng. Họ bơi, ăn hải sản tươi và chụp nhiều ảnh gần bờ. Buổi tối, họ cùng ngắm hoàng hôn. David cảm thấy mệt nhưng hạnh phúc vì chuyến đi ngắn đã cho anh những kỷ niệm tuyệt vời. Anh tự hứa một ngày nào đó sẽ quay lại bãi biển ấy.","When did David travel to the sea?",["Last winter","Last summer","Yesterday morning","Next year"],1,"David đi biển vào mùa hè năm ngoái."],
["Viết 2-3 câu về một chuyến đi hoặc kỷ niệm trong quá khứ.","Last year, I visited my hometown. I met old friends and ate delicious food.","Năm ngoái, tôi đã về thăm quê. Tôi gặp bạn cũ và ăn món ngon."],
[["She _____ to school yesterday.",["go","goes","went","gone"],2,"Quá khứ của go là went. Câu đúng: She went to school yesterday. (Hôm qua cô ấy đã đi học.)"],["_____ you see him last night?",["Do","Does","Did","Are"],2,"Câu hỏi quá khứ dùng Did. Câu đúng: Did you see him last night? (Tối qua bạn có gặp anh ấy không?)"],["They did not _____ the match.",["won","win","wins","winning"],1,"Sau did not dùng win nguyên mẫu. Câu đúng: They did not win the match. (Họ đã không thắng trận đấu.)"],["He _____ a new bike two days ago.",["buy","buys","bought","buying"],2,"Quá khứ của buy là bought. Câu đúng: He bought a new bike two days ago. (Anh ấy đã mua xe đạp mới hai ngày trước.)"],["I _____ very happy at the party.",["was","were","am","be"],0,"I trong quá khứ đi với was. Câu đúng: I was very happy at the party. (Tôi đã rất vui ở bữa tiệc.)"],["We _____ television last evening.",["watch","watched","watches","watching now"],1,"Last evening cần quá khứ watched. Câu đúng: We watched television last evening. (Tối qua chúng tôi đã xem ti-vi.)"]]],

[9,"Thì quá khứ tiếp diễn","S + was/were + V-ing",
["Quá khứ tiếp diễn diễn tả hành động đang diễn ra tại một thời điểm trong quá khứ.","I/he/she/it dùng was, you/we/they dùng were, theo sau là động từ thêm -ing.","Hành động dài đang diễn ra thường bị một hành động ngắn xen vào: I was cooking when he called.","While thường đi với hành động dài; when thường đi với hành động ngắn hoặc thời điểm."],
[["David was reading when I called him.","David đang đọc sách khi tôi gọi cho anh ấy."],["At eight last night, we were eating dinner.","Lúc tám giờ tối qua, chúng tôi đang ăn tối."],["She was not sleeping at midnight.","Lúc nửa đêm cô ấy không ngủ."],["Were they playing football at that time?","Lúc đó họ có đang chơi bóng đá không?"]],
[["Weather",[["A","What was the weather like yesterday?","Thời tiết hôm qua thế nào?"],["B","It was raining all afternoon.","Trời mưa suốt buổi chiều."],["A","Were you at home then?","Lúc đó bạn ở nhà phải không?"],["B","Yes, I was reading a book.","Đúng, tôi đang đọc sách."]],"What was B doing yesterday afternoon?",["Playing outside","Reading a book at home","Driving to work","Shopping"],1,"B ở nhà đọc sách khi trời mưa."],
["Restaurant",[["A","Good evening. Are you ready to order?","Chào buổi tối. Quý khách sẵn sàng gọi món chưa?"],["B","Yes, I would like grilled fish, please.","Vâng, tôi muốn cá nướng."],["A","Would you like rice with it?","Quý khách có muốn cơm kèm theo không?"],["B","Yes, a small bowl of rice, please.","Vâng, cho tôi một bát cơm nhỏ."]],"What does B order?",["Grilled fish and rice","Chicken soup","A salad only","Noodles"],0,"B gọi cá nướng và một bát cơm nhỏ."]],
["Rainy Evening","At seven last night, rain was falling heavily outside David's window. He was making hot tea when his friend knocked on the door. His friend was carrying a wet umbrella and smiling. They sat together, drank tea, and talked about their plans for the weekend. While they were talking, the rain slowly stopped. David opened the window and enjoyed the fresh, cool air. The quiet street outside looked clean and bright under the street lights.","Lúc bảy giờ tối qua, mưa đang rơi nặng hạt ngoài cửa sổ của David. Anh đang pha trà nóng khi bạn anh gõ cửa. Bạn anh đang cầm một chiếc ô ướt và mỉm cười. Họ ngồi cùng nhau, uống trà và nói về kế hoạch cuối tuần. Trong lúc họ đang trò chuyện, mưa dần tạnh. David mở cửa sổ và tận hưởng không khí trong lành, mát mẻ. Con phố yên tĩnh bên ngoài trông sạch sẽ và sáng dưới ánh đèn đường.","What was David doing when his friend knocked?",["Sleeping","Making hot tea","Cooking rice","Watching television"],1,"David đang pha trà nóng khi bạn gõ cửa."],
["Viết 2-3 câu tả một việc đang diễn ra tối qua và một việc xen vào.","At nine last night, I was studying English. My phone rang while I was writing new words.","Lúc chín giờ tối qua, tôi đang học tiếng Anh. Điện thoại reo trong khi tôi đang viết từ mới."],
[["At 8 p.m. yesterday, I _____ dinner.",["cook","cooked now","was cooking","am cooking"],2,"Thời điểm quá khứ cụ thể dùng was cooking. Câu đúng: At 8 p.m. yesterday, I was cooking dinner. (Lúc 8 giờ tối qua, tôi đang nấu bữa tối.)"],["They _____ football when it started to rain.",["was playing","were playing","plays","play"],1,"They dùng were playing. Câu đúng: They were playing football when it started to rain. (Họ đang chơi bóng đá khi trời bắt đầu mưa.)"],["She was sleeping _____ I came home.",["while yesterday","when","for","since"],1,"When đi với hành động ngắn xen vào. Câu đúng: She was sleeping when I came home. (Cô ấy đang ngủ khi tôi về nhà.)"],["_____ you studying at midnight?",["Was","Were","Did be","Are"],1,"You dùng were. Câu đúng: Were you studying at midnight? (Lúc nửa đêm bạn có đang học không?)"],["While he _____ , the phone rang.",["drives","was driving","drive","driven"],1,"While đi với hành động dài was driving. Câu đúng: While he was driving, the phone rang. (Trong lúc anh ấy đang lái xe, điện thoại reo.)"],["We were not _____ TV at that time.",["watch","watched","watching","watches"],2,"Sau were not dùng watching. Câu đúng: We were not watching TV at that time. (Lúc đó chúng tôi không xem ti-vi.)"]]],

[10,"Thì quá khứ hoàn thành","S + had + V3 (past participle)",
["Quá khứ hoàn thành diễn tả hành động xảy ra trước một hành động hoặc thời điểm khác trong quá khứ.","Mọi chủ ngữ đều dùng had + quá khứ phân từ (V3): had finished, had gone.","Before, after, by the time thường giúp làm rõ thứ tự hai hành động quá khứ.","Không lạm dụng thì này khi thứ tự đã rõ bằng before/after và cả hai đều là quá khứ đơn trong kể chuyện đơn giản."],
[["David had finished work before he went home.","David đã hoàn thành công việc trước khi về nhà."],["The train had left when we arrived.","Tàu đã rời đi khi chúng tôi đến."],["She had never seen snow before that winter.","Cô ấy chưa từng thấy tuyết trước mùa đông đó."],["Had you eaten before the meeting started?","Bạn đã ăn trước khi cuộc họp bắt đầu chưa?"]],
[["Celebrity",[["A","Who is your favourite singer?","Ca sĩ yêu thích của bạn là ai?"],["B","I like a singer from my country.","Tôi thích một ca sĩ từ đất nước của tôi."],["A","Have you seen her concert?","Bạn đã xem buổi hòa nhạc của cô ấy chưa?"],["B","Yes, I saw her last year. It was amazing.","Rồi, tôi đã xem năm ngoái. Thật tuyệt vời."]],"When did B see the singer?",["Last year","Yesterday","Next month","Never"],0,"B đã xem ca sĩ vào năm ngoái."],
["City life",[["A","Do you like living in the city?","Bạn có thích sống ở thành phố không?"],["B","Yes, it is convenient, but sometimes noisy.","Có, tiện lợi nhưng đôi khi ồn ào."],["A","What do you like most?","Bạn thích điều gì nhất?"],["B","I like the trains and the many shops.","Tôi thích tàu điện và nhiều cửa hàng."]],"What does B like most about the city?",["The quiet streets","The trains and shops","The farms","The mountains"],1,"B thích tàu điện và nhiều cửa hàng."]],
["Too Late for the Train","David ran to the station early in the morning, but he was too late. The train had already left five minutes before he arrived. He had woken up late because his alarm clock had not rung. Feeling disappointed, he bought a cup of coffee and checked the next train time. Fortunately, another train came twenty minutes later, so he still reached work on time. That evening, he set two alarms to avoid the same problem.","David chạy đến ga vào sáng sớm nhưng đã quá muộn. Tàu đã rời đi năm phút trước khi anh đến. Anh đã dậy muộn vì đồng hồ báo thức không reo. Cảm thấy thất vọng, anh mua một cốc cà phê và kiểm tra giờ tàu tiếp theo. May mắn thay, một chuyến tàu khác đến hai mươi phút sau nên anh vẫn đến nơi làm việc đúng giờ. Tối hôm đó, anh đặt hai chuông báo để tránh lặp lại vấn đề.","Why had David woken up late?",["His alarm clock had not rung.","The station was closed.","He missed the bus.","It was raining."],0,"Đồng hồ báo thức của David đã không reo."],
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
["David will call his mother tonight.","David sẽ gọi cho mẹ tối nay."],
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
["A Small Promise","David had a busy week at work, but he noticed that his neighbour, an old lady, carried heavy bags up the stairs every evening. One day he stopped and said, \"I will help you tomorrow and every day this week.\" She smiled with surprise. The next evening, David arrived on time with a small trolley. They talked about her garden and his hometown while he carried the bags. At the end of the week, she gave him warm soup and said, \"Kindness will always come back to you.\"",
"David có một tuần bận rộn ở chỗ làm, nhưng anh để ý bà hàng xóm lớn tuổi tối nào cũng xách túi nặng lên cầu thang. Một hôm anh dừng lại và nói: \"Ngày mai và mỗi ngày tuần này cháu sẽ giúp bà.\" Bà mỉm cười ngạc nhiên. Tối hôm sau, David đến đúng giờ với một chiếc xe đẩy nhỏ. Họ trò chuyện về khu vườn của bà và quê hương của anh trong lúc anh xách túi. Cuối tuần, bà cho anh súp nóng và nói: \"Lòng tốt sẽ luôn quay lại với cháu.\"",
"What did David promise to do?",["Cook soup for his neighbour","Help his neighbour with her bags","Plant a garden for her","Visit his hometown"],1,"David hứa giúp bà xách túi: I will help you tomorrow and every day this week."],
["Viết 2-3 câu về một lời hứa của bạn với gia đình, dùng will.","I will call my parents every Sunday evening. I will also save money and visit them next spring.","Tôi sẽ gọi cho bố mẹ vào mỗi tối Chủ nhật. Tôi cũng sẽ tiết kiệm tiền và về thăm họ vào mùa xuân tới."],
[["I think our team _____ the match tomorrow.",["will win","wins yesterday","won last week","winning now"],0,"Câu đúng: I think our team will win the match tomorrow. — Tôi nghĩ đội của chúng ta sẽ thắng trận đấu ngày mai."],
["A: This box is heavy. B: I _____ you.",["help yesterday","will help","helps last night","am help"],1,"Câu đúng: I will help you. — Tôi sẽ giúp bạn (quyết định ngay lúc nói)."],
["She _____ come to the party because she is ill. She told me so.",["will","won't","doesn't will","is will"],1,"Câu đúng: She won't come to the party because she is ill. — Cô ấy sẽ không đến bữa tiệc vì bị ốm."],
["_____ you open the window, please?",["Will","Does","Are","Did yesterday"],0,"Câu đúng: Will you open the window, please? — Bạn mở cửa sổ giúp tôi được không?"],
["David promises he _____ late again.",["won't be","isn't be","doesn't be","not will"],0,"Câu đúng: David promises he won't be late again. — David hứa anh ấy sẽ không đến muộn nữa."],
["Next year, they _____ a new house near the river.",["builds","will build","built yesterday","building now"],1,"Câu đúng: Next year, they will build a new house near the river. — Năm tới, họ sẽ xây một ngôi nhà mới gần sông."]]],

[12,"Tương lai gần","S + am/is/are + going to + V (nguyên mẫu)",
["Dùng be going to cho kế hoạch, ý định đã quyết định trước lúc nói: I'm going to study tonight.",
"Dùng be going to cho dự đoán có dấu hiệu rõ ràng trước mắt: Look at the clouds! It's going to rain.",
"Chia be theo chủ ngữ: I am, he/she/it is, we/you/they are. Sau going to là động từ nguyên mẫu.",
"Phủ định thêm not sau be; câu hỏi đưa be lên trước chủ ngữ: Are you going to travel?"],
[["We are going to visit Kyoto this weekend.","Cuối tuần này chúng tôi sẽ đi thăm Kyoto."],
["David is going to buy a new bicycle.","David sắp mua một chiếc xe đạp mới."],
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
["A Weekend Plan","On Friday evening, David and his friends made a clear plan for Saturday. They were going to leave the city early, take a bus to the lake, and rent small boats. David was going to bring sandwiches, while Lan was going to prepare fruit and cold tea. They checked the weather together and saw dark clouds on the screen. \"It is going to rain in the afternoon,\" Lan said. So they decided to start at seven and return before lunch. Their plan was simple, but everyone felt excited.",
"Vào tối thứ Sáu, David và bạn bè lập kế hoạch rõ ràng cho ngày thứ Bảy. Họ sẽ rời thành phố sớm, đi xe buýt tới hồ và thuê thuyền nhỏ. David sẽ mang bánh mì kẹp, còn Lan sẽ chuẩn bị trái cây và trà lạnh. Họ cùng xem thời tiết và thấy mây đen trên màn hình. Lan nói: \"Chiều nay trời sắp mưa.\" Vì vậy họ quyết định khởi hành lúc bảy giờ và trở về trước bữa trưa. Kế hoạch đơn giản nhưng ai cũng hào hứng.",
"Why did they decide to return before lunch?",["The bus was expensive","It was going to rain in the afternoon","The boats were closed","Lan was tired"],1,"Vì chiều trời sắp mưa: It is going to rain in the afternoon."],
["Viết 2-3 câu về kế hoạch cuối tuần của bạn, dùng be going to.","I am going to clean my room on Saturday morning. In the afternoon, I am going to meet my friends at the park.","Sáng thứ Bảy tôi sẽ dọn phòng. Buổi chiều, tôi sẽ gặp bạn bè ở công viên."],
[["Look at those black clouds! It _____ rain.",["is going to","go yesterday","goes last night","going"],0,"Câu đúng: It is going to rain. — Trời sắp mưa (có dấu hiệu mây đen)."],
["We _____ visit our grandparents next Sunday. We have already bought the tickets.",["are going to","is going to","am going to","be going"],0,"Câu đúng: We are going to visit our grandparents next Sunday. — Chủ nhật tới chúng tôi sẽ thăm ông bà."],
["David _____ study Japanese after dinner. That is his plan.",["are going to","is going to","am going to","is go to"],1,"Câu đúng: David is going to study Japanese after dinner. — David sẽ học tiếng Nhật sau bữa tối."],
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
["Everyone in the class likes David.","Mọi người trong lớp đều quý David."],
["There are three chairs in the kitchen.","Có ba chiếc ghế trong bếp."]],
[["Weekend plan",
[["A","What are your friends doing this weekend?","Cuối tuần này bạn bè của bạn làm gì?"],
["B","They are going camping near the river.","Họ sẽ đi cắm trại gần sông."],
["A","Is your sister going with them?","Chị gái bạn có đi cùng họ không?"],
["B","Yes, she loves camping very much.","Có, chị ấy rất thích cắm trại."]],
"Who loves camping very much?",["A","B's sister","B's friends only","Nobody"],1,"Chị của B rất thích cắm trại: she loves camping very much."],
["Friendship",
[["A","David and Nam are close friends, aren't they?","David và Nam là bạn thân, đúng không?"],
["B","Yes. They help each other every day.","Đúng vậy. Họ giúp đỡ nhau mỗi ngày."],
["A","Everyone in our group trusts them.","Mọi người trong nhóm đều tin tưởng họ."],
["B","That is because they are honest.","Đó là vì họ trung thực."]],
"Why does everyone trust David and Nam?",["They are rich","They are honest","They are famous","They are quiet"],1,"Vì họ trung thực: they are honest."]],
["The Library Club","The library club at our school has twelve members, and each member has a small job. Mai checks the new books, while two boys repair old covers. Everyone arrives early on Friday because the room is quiet and bright. There is a long table near the window, and there are colourful posters on the wall. The teacher says, \"A good team works together, but each person matters.\" When a new student joins, the members smile and show her around. Reading feels easier when friends share it.",
"Câu lạc bộ thư viện ở trường chúng tôi có mười hai thành viên, và mỗi thành viên có một nhiệm vụ nhỏ. Mai kiểm tra sách mới, còn hai bạn nam sửa bìa sách cũ. Mọi người đến sớm vào thứ Sáu vì căn phòng yên tĩnh và sáng sủa. Có một chiếc bàn dài gần cửa sổ và có những tấm áp phích nhiều màu trên tường. Giáo viên nói: \"Một đội tốt làm việc cùng nhau, nhưng mỗi người đều quan trọng.\" Khi một học sinh mới tham gia, các thành viên mỉm cười và dẫn bạn ấy đi xem. Đọc sách trở nên dễ dàng hơn khi bạn bè cùng chia sẻ.",
"How many members does the club have?",["Ten","Twelve","Two","Twenty"],1,"Câu lạc bộ có mười hai thành viên: has twelve members."],
["Viết 2-3 câu giới thiệu gia đình bạn, chú ý hòa hợp chủ ngữ và động từ.","My father works in a hospital, and my mother teaches children. My sisters are students, and everyone in my family loves music.","Bố tôi làm việc ở bệnh viện, còn mẹ tôi dạy trẻ em. Các chị tôi là học sinh, và mọi người trong gia đình tôi đều yêu âm nhạc."],
[["My sister _____ English very well.",["speak","speaks","speaking","are speak"],1,"Câu đúng: My sister speaks English very well. — Chị tôi nói tiếng Anh rất tốt."],
["The children _____ in the garden now.",["is","am","are","be"],2,"Câu đúng: The children are in the garden now. — Bọn trẻ đang ở trong vườn."],
["Everyone _____ a ticket for the concert.",["have","has","are having tickets","haves"],1,"Câu đúng: Everyone has a ticket for the concert. — Mọi người đều có vé xem hòa nhạc."],
["There _____ two bottles of water on the table.",["is","are","am","be"],1,"Câu đúng: There are two bottles of water on the table. — Có hai chai nước trên bàn."],
["David and his friend _____ to school by bus every day.",["goes","go","is go","going"],1,"Câu đúng: David and his friend go to school by bus every day. — David và bạn anh ấy đi học bằng xe buýt mỗi ngày."],
["Each student _____ a notebook.",["need","needs","are need","needing"],1,"Câu đúng: Each student needs a notebook. — Mỗi học sinh cần một cuốn vở."]]],

[14,"Trật tự của tính từ trước danh từ","Ý kiến → Kích thước → Tuổi → Hình dạng → Màu sắc → Nguồn gốc → Chất liệu → Mục đích + danh từ",
["Khi nhiều tính từ đứng trước danh từ, xếp theo thứ tự: ý kiến, kích thước, tuổi, hình dạng, màu sắc, nguồn gốc, chất liệu, mục đích.",
"Ví dụ: a beautiful small old round red Japanese wooden box — đẹp, nhỏ, cũ, tròn, đỏ, Nhật Bản, gỗ.",
"Trong thực tế chỉ nên dùng hai hoặc ba tính từ để câu tự nhiên: a lovely new blue dress.",
"Tính từ chỉ ý kiến (lovely, terrible) đứng trước tính từ mô tả sự thật (big, red, wooden)."],
[["She bought a beautiful long red dress.","Cô ấy mua một chiếc váy đỏ dài xinh đẹp."],
["David lives in a small old wooden house.","David sống trong một ngôi nhà gỗ cũ nhỏ."],
["We saw a big black Japanese car.","Chúng tôi thấy một chiếc ô tô Nhật Bản màu đen lớn."],
["He gave me a lovely round silver ring.","Anh ấy tặng tôi một chiếc nhẫn bạc tròn xinh xắn."]],
[["People around you",
[["A","Who is that tall young man over there?","Người đàn ông trẻ cao ráo đằng kia là ai?"],
["B","He is David, my kind new neighbour.","Đó là David, người hàng xóm mới tốt bụng của tôi."],
["A","He has a friendly warm smile.","Anh ấy có nụ cười thân thiện ấm áp."],
["B","Yes, everyone likes him.","Đúng vậy, mọi người đều quý anh ấy."]],
"Who is the tall young man?",["A's brother","David, B's neighbour","A teacher","A visitor"],1,"Đó là David, hàng xóm mới của B: He is David, my kind new neighbour."],
["Wedding",
[["A","What did the bride wear at the wedding?","Cô dâu mặc gì trong lễ cưới?"],
["B","She wore a beautiful long white dress.","Cô ấy mặc một chiếc váy trắng dài xinh đẹp."],
["A","And the groom wore a smart black suit.","Còn chú rể mặc bộ vest đen lịch lãm."],
["B","They looked so happy together.","Họ trông thật hạnh phúc bên nhau."]],
"What colour was the bride's dress?",["Red","Black","White","Blue"],2,"Váy cô dâu màu trắng: a beautiful long white dress."]],
["A Gift for Grandma","For Grandma's birthday, David wanted something special. In a quiet shop, he found a lovely small round blue ceramic vase. The shopkeeper told him it was handmade, so no two vases were exactly the same. David also bought fresh yellow flowers from the market near his house. When he arrived, Grandma opened the box slowly and smiled. \"What a beautiful gift!\" she said. She put the vase on the wooden table by the window. All afternoon, the bright flowers made the little room feel warm and alive.",
"Nhân sinh nhật bà, David muốn một món quà đặc biệt. Trong một cửa hàng yên tĩnh, anh tìm thấy một chiếc bình gốm xanh tròn nhỏ xinh xắn. Chủ cửa hàng nói bình được làm thủ công nên không có hai chiếc nào giống hệt nhau. David cũng mua hoa vàng tươi ở chợ gần nhà. Khi anh đến, bà mở hộp chậm rãi và mỉm cười. Bà nói: \"Món quà đẹp quá!\" Bà đặt bình lên bàn gỗ cạnh cửa sổ. Suốt buổi chiều, những bông hoa rực rỡ khiến căn phòng nhỏ trở nên ấm áp và tràn đầy sức sống.",
"What did David buy for Grandma?",["A wooden table","A ceramic vase","A blue dress","A round mirror"],1,"David mua một chiếc bình gốm: a lovely small round blue ceramic vase."],
["Viết 2-3 câu mô tả một món đồ bạn yêu thích, dùng ít nhất hai tính từ đúng trật tự.","I have a beautiful small brown leather bag. I carry it every day because it is light and strong.","Tôi có một chiếc túi da màu nâu nhỏ xinh đẹp. Tôi mang nó mỗi ngày vì nó nhẹ và bền."],
[["She wore a _____ dress to the party.",["red long beautiful","beautiful long red","long red beautiful","red beautiful long"],1,"Câu đúng: She wore a beautiful long red dress to the party. — Cô ấy mặc chiếc váy đỏ dài xinh đẹp đến bữa tiệc."],
["David bought a _____ table.",["wooden small round","small round wooden","round wooden small","wooden round small"],1,"Câu đúng: David bought a small round wooden table. — David mua một chiếc bàn gỗ tròn nhỏ."],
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
["David was born in June and lives in Kyoto.","David sinh vào tháng Sáu và sống ở Kyoto."],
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
["The Morning Market","Every Saturday, David wakes up at six and walks to the market near his house. The market is on a narrow street between the river and the old temple. Farmers put fresh vegetables on wooden tables, and the smell of herbs fills the air. David usually buys eggs, fruit, and flowers for his mother. He talks with the sellers about the weather and their gardens. In spring, the market is full of colour; in winter, people drink hot tea and wear warm coats. For David, Saturday morning at the market is a small, happy tradition.",
"Mỗi thứ Bảy, David thức dậy lúc sáu giờ và đi bộ tới chợ gần nhà. Chợ nằm trên một con phố hẹp giữa sông và ngôi đền cổ. Nông dân bày rau tươi trên bàn gỗ, và mùi thảo mộc lan tỏa trong không khí. David thường mua trứng, trái cây và hoa cho mẹ. Anh trò chuyện với người bán về thời tiết và khu vườn của họ. Vào mùa xuân, chợ tràn ngập màu sắc; vào mùa đông, mọi người uống trà nóng và mặc áo ấm. Với David, sáng thứ Bảy ở chợ là một truyền thống nhỏ hạnh phúc.",
"What time does David wake up on Saturday?",["At five","At six","At seven","At eight"],1,"David thức dậy lúc sáu giờ: wakes up at six."],
["Viết 2-3 câu về lịch trình một ngày của bạn, dùng at, on và in.","On weekdays, I get up at six in the morning. I leave home at seven and arrive at work by train.","Vào các ngày trong tuần, tôi dậy lúc sáu giờ sáng. Tôi rời nhà lúc bảy giờ và đến chỗ làm bằng tàu."],
[["The class begins _____ eight o'clock.",["in","on","at","by"],2,"Câu đúng: The class begins at eight o'clock. — Lớp học bắt đầu lúc tám giờ."],
["We have a holiday _____ July.",["at","in","on","of"],1,"Câu đúng: We have a holiday in July. — Chúng tôi có kỳ nghỉ vào tháng Bảy."],
["David's birthday is _____ Sunday this year.",["in","at","on","by"],2,"Câu đúng: David's birthday is on Sunday this year. — Sinh nhật David năm nay vào Chủ nhật."],
["The keys are _____ the table.",["on","at seven","in June","by"],0,"Câu đúng: The keys are on the table. — Chìa khóa ở trên bàn."],
["She goes to school _____ bus.",["with","by","for","about"],1,"Câu đúng: She goes to school by bus. — Cô ấy đi học bằng xe buýt."],
["He is good _____ playing the piano.",["in","of","at","for"],2,"Câu đúng: He is good at playing the piano. — Anh ấy chơi piano giỏi."]]],

[16,"Danh động từ và động từ nguyên mẫu","V-ing (danh động từ) / to + V (nguyên mẫu có to)",
["Sau các động từ enjoy, finish, avoid, mind, practise, suggest, keep thường dùng V-ing: I enjoy reading.",
"Sau want, hope, decide, plan, promise, learn, need thường dùng to + V: She decided to leave.",
"Một số động từ dùng được cả hai với nghĩa gần giống nhau: like, love, hate, start, begin + V-ing/to V.",
"Sau giới từ luôn dùng V-ing: Thank you for helping. Tính từ + to V: It is easy to learn."],
[["David enjoys cooking for his friends.","David thích nấu ăn cho bạn bè."],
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
["Learning to Swim","David had always been afraid of deep water, so he decided to take swimming lessons at the local pool. At first, he avoided putting his face in the water and kept holding the side of the pool. His teacher was patient and told him to practise breathing slowly. After two weeks, David began to enjoy floating on his back. He promised himself to swim twice a week. By the end of summer, he could swim across the pool without stopping. He smiled and said, \"Learning something new is hard, but finishing it feels wonderful.\"",
"David luôn sợ nước sâu nên anh quyết định học bơi ở bể bơi địa phương. Ban đầu, anh tránh úp mặt xuống nước và cứ bám vào thành bể. Giáo viên kiên nhẫn và bảo anh luyện thở chậm rãi. Sau hai tuần, David bắt đầu thích nổi ngửa trên mặt nước. Anh tự hứa bơi hai lần một tuần. Đến cuối mùa hè, anh có thể bơi qua bể mà không dừng lại. Anh mỉm cười và nói: \"Học điều mới thì khó, nhưng hoàn thành nó thật tuyệt vời.\"",
"What was David afraid of at first?",["Cold weather","Deep water","His teacher","The local pool"],1,"David sợ nước sâu: afraid of deep water."],
["Viết 2-3 câu về một sở thích và một kế hoạch học tập của bạn.","I enjoy listening to music after work. This year, I want to learn photography and take better pictures.","Tôi thích nghe nhạc sau giờ làm. Năm nay, tôi muốn học nhiếp ảnh và chụp những bức ảnh đẹp hơn."],
[["She enjoys _____ in the morning.",["run","running","to runs","ran"],1,"Câu đúng: She enjoys running in the morning. — Cô ấy thích chạy bộ vào buổi sáng."],
["We decided _____ a taxi because it was raining.",["take","taking","to take","took"],2,"Câu đúng: We decided to take a taxi because it was raining. — Chúng tôi quyết định đi taxi vì trời mưa."],
["David finished _____ his homework at nine.",["do","doing","to does","done"],1,"Câu đúng: David finished doing his homework at nine. — David làm xong bài tập lúc chín giờ."],
["He hopes _____ his family soon.",["see","seeing","to see","saw"],2,"Câu đúng: He hopes to see his family soon. — Anh ấy hy vọng sớm gặp gia đình."],
["Thank you for _____ me with the bags.",["help","helping","to helps","helped yesterday"],1,"Câu đúng: Thank you for helping me with the bags. — Cảm ơn bạn đã giúp tôi xách túi."],
["It is important _____ enough sleep.",["get","getting","to get","gets"],2,"Câu đúng: It is important to get enough sleep. — Ngủ đủ giấc là điều quan trọng."]]],

[17,"Cấu tạo từ","Tiền tố (un-, re-, dis-) + gốc từ; gốc từ + hậu tố (-er, -ness, -ful, -less, -ly, -tion)",
["Tiền tố đổi nghĩa: un- (unhappy), re- (rewrite), dis- (disagree), im-/in- (impossible, incorrect).",
"Hậu tố đổi loại từ: teach → teacher (danh từ), happy → happiness, careful → carefully (trạng từ).",
"-ful nghĩa là đầy/có: careful, helpful, beautiful. -less nghĩa là không có: careless, homeless, useless.",
"Đoán nghĩa từ gốc quen thuộc và ngữ cảnh; chú ý đổi chính tả: happy → happiness, create → creation."],
[["This exercise is not difficult; it is easy and useful.","Bài tập này không khó; nó dễ và hữu ích."],
["David is a careful driver, so he drives carefully.","David là tài xế cẩn thận nên anh lái xe cẩn thận."],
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
["David speaks English _____ and clearly.",["slow","slowly","slowness","slower person"],1,"Câu đúng: David speaks English slowly and clearly. — David nói tiếng Anh chậm rãi và rõ ràng."],
["Please _____ this letter. There are many mistakes.",["rewrite","unwrite","diswrite","writer"],0,"Câu đúng: Please rewrite this letter. — Hãy viết lại bức thư này."],
["Her _____ made the children smile.",["kind","kindness","kindly person","unkind"],1,"Câu đúng: Her kindness made the children smile. — Lòng tốt của cô ấy khiến bọn trẻ mỉm cười."]]],

[18,"Liên từ","and, but, or, so, because, although, when, if, before, after",
["and nối ý thêm vào; but nối ý trái ngược; or đưa lựa chọn; so chỉ kết quả.",
"because chỉ lý do: I stayed home because I was tired. Although chỉ nhượng bộ: Although it rained, we went out.",
"when, before, after, while chỉ thời gian; if chỉ điều kiện. Sau although/because không thêm but/so trong cùng câu theo kiểu thừa.",
"Đặt dấu phẩy khi mệnh đề phụ đứng trước: If it rains, we will stay home."],
[["David likes tea, but he drinks coffee at work.","David thích trà nhưng anh uống cà phê ở chỗ làm."],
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
["A Rainy Picnic","Last Sunday, David and his friends planned a picnic by the river. Although the sky was grey, they packed sandwiches, fruit, and a big umbrella. When they arrived, rain began to fall, so they moved under a large tree. They ate, laughed, and played cards while the rain sang on the leaves. After the rain stopped, a rainbow appeared over the water. Nobody was disappointed because the day had become a funny story. On the way home, David said, \"A good day does not need perfect weather; it only needs good friends.\"",
"Chủ nhật tuần trước, David và bạn bè lên kế hoạch dã ngoại bên sông. Mặc dù trời xám, họ gói bánh mì kẹp, trái cây và một chiếc ô lớn. Khi họ đến nơi, mưa bắt đầu rơi nên họ chuyển vào dưới một cây lớn. Họ ăn uống, cười đùa và chơi bài trong khi mưa hát trên lá. Sau khi mưa tạnh, cầu vồng xuất hiện trên mặt nước. Không ai thất vọng vì ngày hôm đó đã trở thành một câu chuyện vui. Trên đường về, David nói: \"Một ngày đẹp không cần thời tiết hoàn hảo; nó chỉ cần những người bạn tốt.\"",
"What appeared after the rain stopped?",["A boat","A rainbow","A big umbrella","A large tree"],1,"Cầu vồng xuất hiện: a rainbow appeared over the water."],
["Viết 2-3 câu về một ngày mưa, dùng although và because.","Although it rained all morning, I went to the market. I bought hot soup because I felt cold.","Mặc dù mưa suốt buổi sáng, tôi vẫn đi chợ. Tôi mua súp nóng vì tôi cảm thấy lạnh."],
[["I wanted to go out, _____ it was raining heavily.",["but","or","and so happy","because of"],0,"Câu đúng: I wanted to go out, but it was raining heavily. — Tôi muốn ra ngoài nhưng trời mưa to."],
["She studied hard, _____ she passed the exam.",["so","but","or","although"],0,"Câu đúng: She studied hard, so she passed the exam. — Cô ấy học chăm chỉ nên đã đậu kỳ thi."],
["David stayed home _____ he was ill.",["because","but","or","so"],0,"Câu đúng: David stayed home because he was ill. — David ở nhà vì anh ấy bị ốm."],
["_____ it was cold, they went swimming.",["Because","Although","So","Or"],1,"Câu đúng: Although it was cold, they went swimming. — Mặc dù trời lạnh, họ vẫn đi bơi."],
["Would you like tea _____ coffee?",["but","so","or","because"],2,"Câu đúng: Would you like tea or coffee? — Bạn muốn trà hay cà phê?"],
["_____ you finish your homework, you can watch TV.",["If","But","Or","So"],0,"Câu đúng: If you finish your homework, you can watch TV. — Nếu bạn làm xong bài tập, bạn có thể xem TV."]]],

[19,"Động từ khuyết thiếu","can, could, must, have to, should, may, might + V (nguyên mẫu)",
["can chỉ khả năng hoặc xin phép thân mật; could lịch sự hơn hoặc khả năng trong quá khứ.",
"must chỉ bắt buộc từ người nói/quy định mạnh; have to chỉ nghĩa vụ do hoàn cảnh bên ngoài. Mustn't là cấm, don't have to là không cần.",
"should dùng để khuyên: You should rest. May/might chỉ khả năng có thể xảy ra hoặc xin phép lịch sự.",
"Sau động từ khuyết thiếu dùng động từ nguyên mẫu không to và không chia theo chủ ngữ: She can swim."],
[["David can speak Vietnamese and some Japanese.","David có thể nói tiếng Việt và một chút tiếng Nhật."],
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
["Rules at the Pool","David took his younger cousin to the swimming pool on a hot Saturday. At the entrance, a sign listed the rules clearly. Children must stay with an adult, and nobody could run on the wet floor. Swimmers had to shower before entering the water, and they should not swim alone. David's cousin asked, \"Can I jump from the side?\" David shook his head and said, \"You mustn't. It might hurt you or someone else.\" They swam slowly, laughed a lot, and followed every rule. Safety made the afternoon more relaxing.",
"David đưa em họ tới bể bơi vào một ngày thứ Bảy nóng bức. Ở lối vào, một tấm biển ghi rõ các quy định. Trẻ em phải ở cùng người lớn và không ai được chạy trên sàn ướt. Người bơi phải tắm trước khi xuống nước và không nên bơi một mình. Em họ của David hỏi: \"Em nhảy từ thành bể được không?\" David lắc đầu và nói: \"Không được. Nó có thể làm em hoặc người khác bị thương.\" Họ bơi chậm rãi, cười rất nhiều và tuân theo mọi quy định. Sự an toàn khiến buổi chiều thư giãn hơn.",
"What must children do at the pool?",["Run on the floor","Stay with an adult","Jump from the side","Swim alone"],1,"Trẻ em phải ở cùng người lớn: Children must stay with an adult."],
["Viết 2-3 câu khuyên một người bạn bị mệt, dùng should và mustn't.","You should rest and drink warm water. You mustn't work too late tonight.","Bạn nên nghỉ ngơi và uống nước ấm. Tối nay bạn không được làm việc quá khuya."],
[["She _____ swim very well when she was ten.",["can","could","must","should to"],1,"Câu đúng: She could swim very well when she was ten. — Cô ấy có thể bơi rất giỏi khi mười tuổi."],
["You _____ stop when the light is red.",["must","might to","can to","shoulds"],0,"Câu đúng: You must stop when the light is red. — Bạn phải dừng khi đèn đỏ."],
["David has a headache. He _____ rest.",["should","mustn't to","cans","may to"],0,"Câu đúng: He should rest. — Anh ấy nên nghỉ ngơi."],
["You _____ smoke in the hospital. It is forbidden.",["don't have to","mustn't","should","might"],1,"Câu đúng: You mustn't smoke in the hospital. — Bạn không được hút thuốc trong bệnh viện."],
["It is cloudy. It _____ rain later.",["might","must to","cans","shoulds"],0,"Câu đúng: It might rain later. — Lát nữa trời có thể mưa."],
["_____ I borrow your pen, please?",["May","Must to","Shoulds","Have"],0,"Câu đúng: May I borrow your pen, please? — Tôi mượn bút của bạn được không?"]]],

[20,"Câu tường thuật (phần 1)","S + said (that) + mệnh đề lùi thì; told + O + (that) + mệnh đề",
["Câu tường thuật kể lại lời người khác: \"I am tired.\" → She said (that) she was tired.",
"Lùi thì khi động từ tường thuật ở quá khứ: hiện tại đơn → quá khứ đơn, hiện tại tiếp diễn → quá khứ tiếp diễn, will → would, can → could.",
"Đổi đại từ và trạng ngữ theo người kể: I → he/she, my → his/her, today → that day, tomorrow → the next day, here → there.",
"say không có tân ngữ người ngay sau; tell phải có tân ngữ: He told me that... Không lùi thì nếu sự thật luôn đúng."],
[["\"I am busy today.\" → David said that he was busy that day.","\"Hôm nay tôi bận.\" → David nói rằng hôm đó anh ấy bận."],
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
["A Message from Lan","Yesterday, David received a message from his friend Lan. She said that she was working in a small town near the sea. She told him that the people there were friendly and that she would visit the city the next month. Lan also said she could bring some dried fish for David's family. David smiled when he read the message because he had not seen Lan for a long time. He replied at once and said that he would cook dinner for her. Old friends, he thought, always find their way back.",
"Hôm qua, David nhận được tin nhắn từ bạn Lan. Cô nói rằng cô đang làm việc ở một thị trấn nhỏ gần biển. Cô kể với anh rằng mọi người ở đó thân thiện và cô sẽ thăm thành phố vào tháng tới. Lan cũng nói cô có thể mang ít cá khô cho gia đình David. David mỉm cười khi đọc tin nhắn vì anh đã lâu không gặp Lan. Anh trả lời ngay và nói rằng anh sẽ nấu bữa tối cho cô. Anh nghĩ, bạn cũ luôn tìm được đường quay lại với nhau.",
"Where was Lan working?",["In a big city","In a small town near the sea","At David's house","In a school"],1,"Lan làm việc ở thị trấn nhỏ gần biển: she was working in a small town near the sea."],
["Viết 2-3 câu tường thuật lời một người bạn đã nói với bạn.","My friend said that she was learning English. She told me that she would practise speaking every day.","Bạn tôi nói rằng cô ấy đang học tiếng Anh. Cô ấy nói với tôi rằng cô ấy sẽ luyện nói mỗi ngày."],
[["\"I am tired.\" → She said that she _____ tired.",["is","was","am","be"],1,"Câu đúng: She said that she was tired. — Cô ấy nói rằng cô ấy mệt."],
["\"We will come tomorrow.\" → They said they _____ come the next day.",["will","would","can","are"],1,"Câu đúng: They said they would come the next day. — Họ nói họ sẽ đến vào ngày hôm sau."],
["\"I can swim.\" → David said that he _____ swim.",["can","could","will","is"],1,"Câu đúng: David said that he could swim. — David nói rằng anh ấy có thể bơi."],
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
[["David asked me if I had finished the report.","David hỏi tôi đã làm xong bản báo cáo chưa."],
["The teacher asked where we had put the dictionaries.","Cô giáo hỏi chúng tôi đã để từ điển ở đâu."],
["My mother told me not to stay up too late.","Mẹ bảo tôi đừng thức quá khuya."],
["She asked David to send the email that evening.","Cô ấy nhờ David gửi email vào tối hôm đó."]],
[["University",[["A","Excuse me, could you tell me where the library is?","Xin lỗi, bạn cho tôi hỏi thư viện ở đâu?"],["B","It is next to the main hall. Have you got a student card?","Nó ở cạnh hội trường chính. Bạn có thẻ sinh viên chưa?"],["A","Yes, I got it yesterday. The officer asked me to show it at the door.","Rồi, tôi nhận hôm qua. Nhân viên bảo tôi xuất trình thẻ ở cửa."],["B","Then you can borrow up to five books at a time.","Vậy bạn mượn được tối đa năm cuốn mỗi lần."]],"What did the officer ask the student to do?",["Show his student card at the door","Borrow five books every day","Go to the main hall","Register online again"],0,"Đoạn hội thoại nói nhân viên bảo xuất trình thẻ ở cửa: asked me to show it at the door."],
["Everyday problems",[["A","My phone battery died and I missed your call.","Pin điện thoại của tôi hết nên tôi lỡ cuộc gọi của bạn."],["B","I wondered why you did not answer. Did you get my message?","Tôi thắc mắc sao bạn không nghe máy. Bạn nhận được tin nhắn của tôi chưa?"],["A","Yes, my sister told me to call you back at once.","Rồi, chị tôi bảo tôi gọi lại cho bạn ngay."],["B","No problem. Please charge your phone before we leave.","Không sao. Hãy sạc điện thoại trước khi chúng ta đi nhé."]],"Why did A miss B's call?",["A was in a meeting","A's phone battery died","A lost the phone","B called the wrong number"],1,"A nói pin điện thoại hết: My phone battery died, nên lỡ cuộc gọi."]],
["A Morning at the University Office","Last Monday, David went to the university office to ask about his timetable. The secretary asked if he had registered online. David said that he had tried, but the website had not worked. She told him to fill in a paper form and to bring his student card the next day. She also asked where he lived, because the office needed his new address. David thanked her and promised to return early. The next morning, everything was finished in ten minutes.","Sáng thứ Hai tuần trước, David đến văn phòng trường đại học để hỏi về thời khóa biểu. Cô thư ký hỏi anh đã đăng ký trực tuyến chưa. David nói anh đã thử nhưng trang web không hoạt động. Cô bảo anh điền mẫu giấy và hôm sau mang thẻ sinh viên đến. Cô cũng hỏi anh sống ở đâu vì văn phòng cần địa chỉ mới. David cảm ơn và hứa quay lại sớm. Sáng hôm sau, mọi việc xong trong mười phút.","Why did the secretary ask where David lived?",["To visit his house","Because the office needed his new address","To send him a timetable by taxi","Because he had lost his card"],1,"Bài đọc nói văn phòng cần địa chỉ mới: the office needed his new address."],
["Viết 2-3 câu thuật lại một lời nhờ và một câu hỏi mà bạn nhận được hôm qua.","Yesterday, my teacher asked me if I could help a new student. She told me to show him the library and the canteen. I promised to meet him after class.","Hôm qua, cô giáo hỏi tôi có thể giúp một học sinh mới không. Cô bảo tôi chỉ cho bạn ấy thư viện và căng tin. Tôi hứa gặp bạn ấy sau giờ học."],
[["She asked me _____ I was free on Sunday.",["that","if","what","to"],1,"Câu hỏi Yes/No tường thuật dùng if/whether: Cô ấy hỏi tôi có rảnh vào Chủ nhật không."],
["He asked where _____ the keys.",["did I put","I had put","do I put","I put yesterday"],1,"Sau wh-word dùng trật tự khẳng định và lùi thì: Anh ấy hỏi tôi đã để chìa khóa ở đâu."],
["The doctor told David _____ more water.",["drink","drinks","to drink","drinking"],2,"told + O + to V: Bác sĩ bảo David uống nhiều nước hơn."],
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
["David's report has been checked by his teacher.","Bản báo cáo của David đã được cô giáo kiểm tra."],
["The room must be cleaned before the guests arrive.","Căn phòng phải được dọn sạch trước khi khách đến."]],
[["Education",[["A","Our new library was opened last week.","Thư viện mới của trường được khai trương tuần trước."],["B","Really? How many books are kept there?","Thật sao? Ở đó có bao nhiêu sách?"],["A","About twenty thousand. Computers can also be used for free.","Khoảng hai mươi nghìn cuốn. Máy tính cũng được dùng miễn phí."],["B","Great. I will borrow a grammar book tomorrow.","Tuyệt. Mai tôi sẽ mượn một cuốn sách ngữ pháp."]],"What can be used for free in the library?",["Bicycles","Computers","Printers only","Coffee"],1,"Hội thoại nói máy tính được dùng miễn phí: Computers can also be used for free."],
["Ways of learning",[["A","How is vocabulary taught in your class?","Từ vựng được dạy thế nào trong lớp của bạn?"],["B","New words are written on cards and reviewed every day.","Từ mới được viết lên thẻ và ôn lại mỗi ngày."],["A","Are mistakes corrected at once?","Lỗi có được sửa ngay không?"],["B","Usually yes, but we are encouraged to speak first.","Thường là có, nhưng chúng tôi được khuyến khích nói trước đã."]],"How are new words learned in B's class?",["They are only translated once","They are written on cards and reviewed daily","They are never corrected","They are learned by singing"],1,"Từ mới được viết lên thẻ và ôn hằng ngày: written on cards and reviewed every day."]],
["A Library for Everyone","The small library in David's town was built by local volunteers ten years ago. At first, only a few hundred books were kept on wooden shelves. Today, more than fifteen thousand books are offered to readers of all ages. Free classes are held every weekend, and children are taught to read through stories and games. Last month, new computers were given by a company in the city. Because of this help, the library is visited by hundreds of people every week.","Thư viện nhỏ ở thị trấn của David được các tình nguyện viên địa phương xây mười năm trước. Ban đầu chỉ vài trăm cuốn sách được để trên kệ gỗ. Nay hơn mười lăm nghìn cuốn được phục vụ độc giả mọi lứa tuổi. Lớp miễn phí được tổ chức mỗi cuối tuần, trẻ em được dạy đọc qua truyện và trò chơi. Tháng trước, máy tính mới được một công ty ở thành phố tặng. Nhờ sự giúp đỡ ấy, hàng trăm người đến thư viện mỗi tuần.","Who built the library?",["A company in the city","Local volunteers","The children","David alone"],1,"Bài đọc: thư viện được xây bởi tình nguyện viên địa phương (was built by local volunteers)."],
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
[["If David finishes early, he will call you.","Nếu David xong sớm, anh ấy sẽ gọi cho bạn."],
["If I were you, I would take a rest.","Nếu tôi là bạn, tôi sẽ nghỉ ngơi."],
["If she had left earlier, she would not have missed the bus.","Nếu cô ấy đi sớm hơn, cô ấy đã không lỡ xe buýt."],
["Unless you hurry, you will be late.","Nếu bạn không nhanh lên, bạn sẽ bị muộn."]],
[["The city or the country",[["A","Would you rather live in the city or the country?","Bạn thích sống ở thành phố hay nông thôn hơn?"],["B","In the country. If I lived there, I would grow vegetables.","Ở nông thôn. Nếu sống ở đó, tôi sẽ trồng rau."],["A","But if you need a hospital, the city is more convenient.","Nhưng nếu cần bệnh viện, thành phố tiện hơn."],["B","True. Unless I had a car, country life would be hard.","Đúng. Nếu không có ô tô, sống ở quê sẽ vất vả."]],"Why does B like the country?",["To grow vegetables","To visit hospitals","To drive every day","To live near shops"],0,"B nói nếu sống ở quê sẽ trồng rau: I would grow vegetables."],
["Vacation",[["A","What will you do if the weather is fine this weekend?","Cuối tuần này nếu trời đẹp bạn sẽ làm gì?"],["B","We will go to the beach. If it rains, we will visit a museum.","Chúng tôi sẽ đi biển. Nếu mưa, chúng tôi sẽ thăm bảo tàng."],["A","If I had more days off, I would join you.","Nếu tôi có nhiều ngày nghỉ hơn, tôi sẽ đi cùng."],["B","Ask your boss. Unless he agrees, you cannot come.","Hãy hỏi sếp. Nếu ông ấy không đồng ý, bạn không đi được."]],"What will B do if it rains?",["Go to the beach","Stay in bed","Visit a museum","Ask the boss"],2,"Nếu mưa, họ sẽ thăm bảo tàng: If it rains, we will visit a museum."]],
["A Trip That Almost Failed","David planned a picnic with his friends last Sunday. If the weather had been fine, they would have gone to the lake early. However, dark clouds appeared, so they stayed at home and cooked together. David said that if it rained again, they would watch a film instead. In the afternoon the sun came out, and they walked in the park near his house. Everyone agreed that a good plan matters, but being together matters even more.","David lên kế hoạch dã ngoại với bạn bè Chủ nhật trước. Nếu thời tiết đẹp, họ đã đến hồ từ sớm. Tuy nhiên mây đen kéo đến nên họ ở nhà nấu ăn cùng nhau. David nói nếu trời lại mưa, họ sẽ xem phim thay thế. Buổi chiều nắng lên, họ đi dạo ở công viên gần nhà anh. Mọi người đồng ý kế hoạch tốt là quan trọng, nhưng ở bên nhau còn quan trọng hơn.","Why did they not go to the lake early?",["The lake was closed","Dark clouds appeared","David was ill","They had no food"],1,"Mây đen xuất hiện nên họ ở nhà: dark clouds appeared, so they stayed at home."],
["Viết 2-3 câu: một kế hoạch nếu trời đẹp cuối tuần và một ước muốn không có thật ở hiện tại.","If the weather is fine this weekend, I will cycle around the lake with my friends. If I had a small house there, I would stay for a whole week.","Nếu cuối tuần trời đẹp, tôi sẽ đạp xe quanh hồ cùng bạn bè. Nếu tôi có một ngôi nhà nhỏ ở đó, tôi sẽ ở lại cả tuần."],
[["If it _____ tomorrow, we will cancel the trip.",["rains","rained","will rain","would rain"],0,"Điều kiện loại 1, mệnh đề if dùng hiện tại đơn: Nếu mai mưa, chúng ta sẽ hủy chuyến đi."],
["If I _____ rich, I would help many people.",["am","were","will be","have been"],1,"Loại 2 dùng were: Nếu tôi giàu, tôi sẽ giúp nhiều người."],
["If you had listened, you _____ the answer.",["will know","would know","would have known","know"],2,"Loại 3: would have known = Nếu bạn đã lắng nghe, bạn đã biết đáp án."],
["Unless you study harder, you _____ the exam.",["will fail","would fail yesterday","failed","fail yesterday"],0,"Unless = if not, loại 1: Nếu không học chăm hơn, bạn sẽ trượt kỳ thi."],
["If water reaches 100 degrees, it _____.",["boils","would boil yesterday","will boiled","boiled last week"],0,"Loại 0, sự thật: Nếu nước đạt 100 độ, nó sôi."],
["David would travel more if he _____ more free time.",["has","had","will have","have"],1,"Loại 2 mệnh đề if dùng quá khứ đơn: David sẽ đi du lịch nhiều hơn nếu có nhiều thời gian rảnh."]]],

[24,"Mệnh đề quan hệ","who (người) / which (vật) / that / whose (sở hữu) / where (nơi) / when (lúc) / whom (tân ngữ người)",
["Mệnh đề quan hệ xác định bổ nghĩa thiết yếu cho danh từ phía trước, không dùng dấu phẩy; có thể dùng that thay who/which và lược bỏ đại từ quan hệ khi nó làm tân ngữ.",
"Mệnh đề quan hệ không xác định bổ sung thông tin, đặt giữa hai dấu phẩy, không dùng that và không lược bỏ đại từ quan hệ: My brother, who lives in Hue, is a teacher.",
"whose + danh từ chỉ sở hữu cho cả người và vật; where = in/at which chỉ nơi chốn, when = in/on which chỉ thời gian.",
"Giới từ có thể đứng trước which/whom trong văn trang trọng (the house in which...) hoặc cuối mệnh đề trong văn thường (the house which I live in)."],
[["The man who called you is my uncle.","Người đàn ông gọi cho bạn là chú của tôi."],
["This is the book that David lent me.","Đây là cuốn sách David cho tôi mượn."],
["The girl whose bike was stolen is crying.","Cô gái bị mất xe đạp đang khóc."],
["Kyoto, where David lives, is famous for old temples.","Kyoto, nơi David sống, nổi tiếng với những ngôi chùa cổ."]],
[["Work",[["A","Who is the woman who joined our team yesterday?","Người phụ nữ gia nhập nhóm hôm qua là ai?"],["B","She is Ms Lan, whose experience in sales is excellent.","Đó là chị Lan, người có kinh nghiệm bán hàng rất tốt."],["A","Is she the person that the manager mentioned?","Chị ấy có phải người mà quản lý nhắc tới không?"],["B","Yes. The project which she will lead starts on Monday.","Đúng. Dự án chị ấy sẽ phụ trách bắt đầu vào thứ Hai."]],"What will Ms Lan lead?",["A sales course","A project starting on Monday","The whole company","A team in another city"],1,"Dự án chị ấy phụ trách bắt đầu thứ Hai: The project which she will lead starts on Monday."],
["Being late",[["A","Sorry I am late. The bus which I usually take was full.","Xin lỗi tôi đến muộn. Chiếc xe buýt tôi thường đi đã đầy khách."],["B","That is the reason why many people leave earlier.","Đó là lý do nhiều người đi sớm hơn."],["A","The road where the accident happened was blocked too.","Con đường nơi xảy ra tai nạn cũng bị tắc."],["B","Never mind. The meeting, which started at nine, has just ended.","Không sao. Cuộc họp bắt đầu lúc chín giờ vừa kết thúc."]],"Why was A late?",["A woke up late","The usual bus was full and a road was blocked","The meeting ended early","A lost the way"],1,"Xe buýt đầy khách và đường nơi tai nạn bị tắc khiến A đến muộn."]],
["The Teacher Who Changed My Life","When David was fifteen, he met a teacher who believed in every student. She was the person whose lessons made difficult grammar feel simple. The classroom where she taught was always full of questions and laughter. One day, she gave David a notebook which he still keeps today. Inside, she had written a short message that encouraged him never to give up. Years later, David became a teacher himself, hoping to help others in the same warm way.","Khi David mười lăm tuổi, anh gặp một cô giáo tin tưởng mọi học sinh. Cô là người mà những bài giảng khiến ngữ pháp khó trở nên đơn giản. Lớp học nơi cô dạy luôn đầy câu hỏi và tiếng cười. Một hôm, cô tặng David cuốn sổ mà anh vẫn giữ đến nay. Bên trong, cô viết lời nhắn ngắn khích lệ anh đừng bao giờ bỏ cuộc. Nhiều năm sau, David trở thành giáo viên, mong giúp người khác bằng sự ấm áp ấy.","What does David still keep today?",["A photograph","A notebook from his teacher","An old grammar book","A letter from a friend"],1,"David vẫn giữ cuốn sổ cô tặng: a notebook which he still keeps today."],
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
[["David is as tall as his brother.","David cao bằng anh trai của mình."],
["This exercise is easier than the last one.","Bài tập này dễ hơn bài trước."],
["She is the most careful student in our class.","Cô ấy là học sinh cẩn thận nhất lớp chúng tôi."],
["Today is much hotter than yesterday.","Hôm nay nóng hơn hôm qua nhiều."]],
[["Nature",[["A","Is the river near your village as wide as this one?","Con sông gần làng bạn có rộng bằng con sông này không?"],["B","No, it is narrower, but the water is cleaner.","Không, nó hẹp hơn nhưng nước sạch hơn."],["A","The mountains here are the highest in the area.","Núi ở đây là cao nhất vùng này."],["B","Yes, and the air is fresher than in the city.","Đúng, và không khí trong lành hơn ở thành phố."]],"How is B's river different from this one?",["It is wider and dirtier","It is narrower and cleaner","It is the longest in the area","It is near the sea"],1,"Sông của B hẹp hơn nhưng sạch hơn: narrower, but the water is cleaner."],
["Emotions",[["A","You look happier today than yesterday.","Hôm nay bạn trông vui hơn hôm qua."],["B","I passed my exam, so I feel much more relaxed.","Tôi đậu kỳ thi nên cảm thấy thư giãn hơn nhiều."],["A","That was the hardest test of the year, was it not?","Đó là bài kiểm tra khó nhất năm, phải không?"],["B","Yes, but now I am as confident as my classmates.","Đúng, nhưng giờ tôi tự tin bằng các bạn cùng lớp."]],"Why does B feel more relaxed?",["B slept longer","B passed the exam","B met classmates","B took an easier test"],1,"B đậu kỳ thi nên thư giãn hơn: I passed my exam, so I feel much more relaxed."]],
["Two Towns","David visited two towns during his holiday. The first town was bigger and busier than the second one, with wider streets and taller buildings. However, the second town was quieter and its people were friendlier. The food there was also cheaper, and the market was the most colourful place David had ever seen. In the end, he liked the smaller town more, because life there felt slower and happier than in the crowded city.","David thăm hai thị trấn trong kỳ nghỉ. Thị trấn đầu lớn và nhộn nhịp hơn thị trấn thứ hai, với đường rộng hơn và nhà cao hơn. Tuy nhiên thị trấn thứ hai yên tĩnh hơn và người dân thân thiện hơn. Đồ ăn ở đó cũng rẻ hơn, chợ là nơi nhiều màu sắc nhất David từng thấy. Cuối cùng anh thích thị trấn nhỏ hơn vì cuộc sống ở đó chậm rãi và hạnh phúc hơn thành phố đông đúc.","Why did David like the smaller town more?",["It had taller buildings","Life there felt slower and happier","It was busier","Its streets were wider"],1,"Cuộc sống ở đó chậm rãi và hạnh phúc hơn: life there felt slower and happier."],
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
[["The more David practises, the more confident he becomes.","David càng luyện tập, anh ấy càng tự tin."],
["The earlier we leave, the less traffic we will meet.","Chúng ta đi càng sớm, càng ít gặp tắc đường."],
["It is getting colder and colder.","Trời đang càng ngày càng lạnh."],
["English is becoming more and more important for my job.","Tiếng Anh đang ngày càng quan trọng đối với công việc của tôi."]],
[["Traffic",[["A","The traffic is getting worse and worse in this city.","Giao thông ở thành phố này ngày càng tệ hơn."],["B","Yes. The more cars there are, the slower everyone moves.","Đúng. Càng nhiều ô tô, mọi người di chuyển càng chậm."],["A","If we take the train, the earlier we arrive, the better.","Nếu đi tàu, chúng ta đến càng sớm càng tốt."],["B","Agreed. More and more people are using public transport now.","Đồng ý. Ngày càng nhiều người dùng phương tiện công cộng."]],"What happens when there are more cars?",["Everyone moves faster","Everyone moves more slowly","Trains stop running","Roads become wider"],1,"Càng nhiều ô tô càng chậm: The more cars there are, the slower everyone moves."],
["Eating out",[["A","This restaurant is becoming more and more popular.","Nhà hàng này ngày càng nổi tiếng."],["B","The tastier the food is, the longer people wait for a table.","Đồ ăn càng ngon, người ta càng chờ bàn lâu."],["A","Last week the queue got longer and longer.","Tuần trước hàng chờ càng lúc càng dài."],["B","The sooner we book, the better our seats will be.","Chúng ta đặt chỗ càng sớm, chỗ ngồi càng tốt."]],"Why do people wait longer at the restaurant?",["The food is tastier","The prices are lower","It opens earlier","It has more tables"],0,"Đồ ăn càng ngon càng chờ lâu: The tastier the food is, the longer people wait."]],
["Learning Step by Step","When David started learning English, every lesson seemed difficult. The more he listened, the easier the words became. His vocabulary grew larger and larger because he read a little every day. At first, speaking made him nervous, but the more often he practised with friends, the less afraid he felt. Now English is more and more useful in his work. David believes that small steps, repeated daily, bring the biggest change over time.","Khi David bắt đầu học tiếng Anh, bài học nào cũng khó. Anh càng nghe, từ vựng càng dễ. Vốn từ của anh ngày càng lớn vì anh đọc một ít mỗi ngày. Ban đầu nói khiến anh lo lắng, nhưng càng luyện với bạn bè, anh càng bớt sợ. Nay tiếng Anh ngày càng hữu ích trong công việc. David tin rằng những bước nhỏ lặp lại hằng ngày mang lại thay đổi lớn nhất theo thời gian.","Why did David's vocabulary grow?",["He read a little every day","He stopped speaking","He bought many dictionaries","He travelled abroad"],0,"Vốn từ lớn lên vì anh đọc một ít mỗi ngày: because he read a little every day."],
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
[["The doctor suggested that David rest for two days.","Bác sĩ đề nghị David nghỉ ngơi hai ngày."],
["I wish I could speak English fluently.","Tôi ước mình nói tiếng Anh lưu loát."],
["It is time we went home.","Đã đến lúc chúng ta về nhà."],
["She acts as if she were the manager.","Cô ấy hành xử như thể mình là quản lý."]],
[["Pollution",[["A","The river looks dirty. I wish people stopped throwing rubbish into it.","Con sông trông bẩn. Tôi ước mọi người ngừng vứt rác xuống đó."],["B","The council insists that factories treat their waste water.","Hội đồng yêu cầu các nhà máy xử lý nước thải."],["A","It is time we protected our environment seriously.","Đã đến lúc chúng ta bảo vệ môi trường nghiêm túc."],["B","I would rather you joined our clean-up day this Sunday.","Tôi mong bạn tham gia ngày dọn vệ sinh Chủ nhật này."]],"What does the council insist on?",["Closing all factories","Factories treating their waste water","People swimming in the river","Building a new council"],1,"Hội đồng yêu cầu nhà máy xử lý nước thải: insists that factories treat their waste water."],
["Love",[["A","I wish I had told her my feelings earlier.","Tôi ước mình đã nói cảm xúc với cô ấy sớm hơn."],["B","If I were you, I would write her a sincere letter.","Nếu là bạn, tôi sẽ viết cho cô ấy một lá thư chân thành."],["A","She talks as if she only saw me as a friend.","Cô ấy nói như thể chỉ xem tôi là bạn."],["B","It is time you were honest with yourself.","Đã đến lúc bạn thành thật với chính mình."]],"What does B advise A to do?",["Forget her at once","Write her a sincere letter","Wait another year","Ask her friend"],1,"B khuyên viết thư chân thành: I would write her a sincere letter."]],
["A Wish for the Town","David wished his town were cleaner and greener. The river, which had once been clear, was now full of plastic. At a local meeting, he suggested that every family sort its rubbish and that shops stop giving free plastic bags. Some people acted as if the problem were not theirs, but many agreed. It was time everyone took responsibility. Within three months, the streets looked brighter, and David wished other towns would follow the same simple example.","David ước thị trấn của mình sạch và xanh hơn. Con sông từng trong nay đầy rác nhựa. Tại buổi họp địa phương, anh đề nghị mỗi gia đình phân loại rác và cửa hàng ngừng phát túi nhựa miễn phí. Một số người hành xử như thể vấn đề không phải của họ, nhưng nhiều người đồng ý. Đã đến lúc mọi người có trách nhiệm. Trong ba tháng, đường phố sáng sủa hơn, và David mong các thị trấn khác noi theo tấm gương đơn giản ấy.","What did David suggest at the meeting?",["Families sort rubbish and shops stop free plastic bags","People move to another town","The river be closed","Shops sell more plastic"],0,"David đề nghị phân loại rác và ngừng túi nhựa miễn phí: sort its rubbish... stop giving free plastic bags."],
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
[["Nice to meet you, David. I have heard a lot about you.","Rất vui được gặp bạn, David. Tôi đã nghe nhiều về bạn."],
["Thank you very much for your help.","Cảm ơn bạn rất nhiều vì đã giúp đỡ."],
["Could you show me the way to the station, please?","Bạn làm ơn chỉ đường đến ga cho tôi được không?"],
["Would you like a cup of tea? - Yes, please.","Bạn dùng một tách trà nhé? - Vâng, cảm ơn."]],
[["Greetings and thanks",[["A","Good morning. How are you today?","Chào buổi sáng. Hôm nay bạn thế nào?"],["B","I'm very well, thank you. And you?","Tôi rất khỏe, cảm ơn. Còn bạn?"],["A","I'm fine. Thank you for the book you lent me.","Tôi khỏe. Cảm ơn cuốn sách bạn cho tôi mượn."],["B","You're welcome. I hope you enjoy it.","Không có gì. Mong bạn thích nó."]],"How does B reply to A's thanks?",["I'm sorry","You're welcome","Good night","See you later"],1,"Đáp lại lời cảm ơn: You're welcome = Không có gì."],
["Requests and offers",[["A","Excuse me, could you open the window, please?","Xin lỗi, bạn mở cửa sổ giúp tôi được không?"],["B","Certainly. Would you like some water as well?","Chắc chắn rồi. Bạn có muốn uống chút nước không?"],["A","No, thank you. I have just had some.","Không, cảm ơn. Tôi vừa uống rồi."],["B","All right. Please let me know if you need anything.","Được rồi. Cần gì cứ cho tôi biết nhé."]],"What does B offer A?",["Some water","A window","A book","A seat"],0,"B mời nước: Would you like some water as well?"]],
["A Polite Morning","David arrived at his new office early on Monday morning. He smiled and said good morning to everyone he met. When a colleague showed him his desk, David thanked her warmly. Later, he asked if she could help him with the computer, and she replied that she would be happy to. At lunch, David offered her a cup of coffee to show his thanks. By the end of the day, he felt welcome, because small polite words had made a big difference.","David đến văn phòng mới sớm vào sáng thứ Hai. Anh mỉm cười chào buổi sáng mọi người anh gặp. Khi một đồng nghiệp chỉ bàn làm việc, David cảm ơn cô nồng nhiệt. Sau đó anh hỏi cô có thể giúp dùng máy tính không, cô đáp rất sẵn lòng. Buổi trưa, David mời cô một tách cà phê để cảm ơn. Cuối ngày anh cảm thấy được chào đón, vì những lời lịch sự nhỏ đã tạo khác biệt lớn.","How did David show his thanks at lunch?",["He bought a computer","He offered his colleague a cup of coffee","He left early","He wrote a long letter"],1,"David mời đồng nghiệp cà phê để cảm ơn: offered her a cup of coffee to show his thanks."],
["Viết 2-3 câu giao tiếp: chào một người bạn mới và cảm ơn vì một sự giúp đỡ.","Hello, my name is David. Nice to meet you. Thank you very much for showing me around the school.","Xin chào, tôi tên David. Rất vui được gặp bạn. Cảm ơn bạn rất nhiều đã dẫn tôi tham quan trường."],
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
[["I'd like to book a double room for David for two nights.","Tôi muốn đặt một phòng đôi cho David trong hai đêm."],
["What's the matter? - I have a bad headache.","Bạn bị sao vậy? - Tôi bị đau đầu dữ dội."],
["Excuse me, how much is this shirt? Can I try it on?","Xin lỗi, chiếc áo này bao nhiêu? Tôi thử được không?"],
["Could we have the bill, please? The food was delicious.","Cho chúng tôi xin hóa đơn được không? Đồ ăn rất ngon."]],
[["At the hotel",[["A","Good evening. I'd like to book a single room for tonight.","Chào buổi tối. Tôi muốn đặt một phòng đơn cho tối nay."],["B","Certainly. Is breakfast included in your plan, or would you like to add it?","Chắc chắn rồi. Bữa sáng đã gồm trong gói của bạn chưa, hay bạn muốn thêm?"],["A","Please add it. What time is check-out tomorrow?","Hãy thêm giúp tôi. Mai mấy giờ trả phòng?"],["B","Check-out is at eleven. Here is your key card, room 305.","Trả phòng lúc mười một giờ. Đây là thẻ khóa của bạn, phòng 305."]],"What time is check-out?",["At nine","At ten","At eleven","At twelve"],2,"Trả phòng lúc mười một giờ: Check-out is at eleven."],
["Seeing a doctor",[["A","Good morning, doctor. I have had a sore throat since yesterday.","Chào bác sĩ. Tôi bị đau họng từ hôm qua."],["B","Let me check your temperature. Do you have a cough as well?","Để tôi đo nhiệt độ cho bạn. Bạn có ho nữa không?"],["A","Yes, a little. Should I take any medicine?","Có, một chút. Tôi có cần uống thuốc không?"],["B","Take this medicine twice a day and drink plenty of warm water.","Uống thuốc này hai lần mỗi ngày và uống nhiều nước ấm."]],"How often should A take the medicine?",["Once a day","Twice a day","Three times a day","Every hour"],1,"Uống hai lần mỗi ngày: Take this medicine twice a day."]],
["A Night in a New Town","David arrived in a new town late in the evening and looked for a hotel near the station. At the reception desk, he asked for a quiet single room and whether breakfast was included. The receptionist smiled, gave him a key card and explained that check-out was at eleven. Although David was tired, he felt relaxed because the staff were friendly. After a hot shower, he slept well and woke up ready to explore the town the next morning.","David đến một thị trấn mới vào buổi tối muộn và tìm khách sạn gần ga. Ở quầy lễ tân, anh hỏi phòng đơn yên tĩnh và bữa sáng có gồm không. Nhân viên mỉm cười, đưa thẻ khóa và giải thích trả phòng lúc mười một giờ. Dù mệt, David thấy thư giãn vì nhân viên thân thiện. Sau khi tắm nước nóng, anh ngủ ngon và thức dậy sẵn sàng khám phá thị trấn sáng hôm sau.","What did David ask at the reception desk?",["For a quiet single room and about breakfast","For a taxi to the airport","For a doctor","For a bigger town map"],0,"David hỏi phòng đơn yên tĩnh và bữa sáng: a quiet single room and whether breakfast was included."],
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
[["The test was a piece of cake for David.","Bài kiểm tra dễ như ăn bánh đối với David."],
["I feel a bit under the weather today.","Hôm nay tôi cảm thấy hơi không khỏe."],
["Practice makes perfect, so speak English every day.","Có công mài sắt có ngày nên kim, hãy nói tiếng Anh mỗi ngày."],
["Actions speak louder than words.","Hành động có giá trị hơn lời nói."]],
[["Idioms in daily life",[["A","How was your driving test?","Bài thi lái xe của bạn thế nào?"],["B","It was a piece of cake. I passed easily.","Dễ như ăn bánh. Tôi đậu dễ dàng."],["A","Great! But you look under the weather today.","Tuyệt! Nhưng hôm nay trông bạn hơi mệt."],["B","I stayed up late. I will call it a day early tonight.","Tôi thức khuya. Tối nay tôi sẽ nghỉ sớm."]],"What does a piece of cake mean here?",["Very expensive","Very easy","Very sweet","Very long"],1,"a piece of cake nghĩa là rất dễ: It was a piece of cake. I passed easily."],
["Proverbs and advice",[["A","I keep making mistakes when I speak English.","Tôi cứ mắc lỗi khi nói tiếng Anh."],["B","Do not give up. Practice makes perfect.","Đừng bỏ cuộc. Có công mài sắt có ngày nên kim."],["A","I wanted to start last year, but I delayed it.","Tôi muốn bắt đầu từ năm ngoái nhưng cứ trì hoãn."],["B","Better late than never. Start today and keep going.","Muộn còn hơn không. Hãy bắt đầu hôm nay và tiếp tục."]],"What advice does B give A?",["Stop speaking English","Start today because better late than never","Wait until next year","Only study grammar"],1,"B khuyên bắt đầu hôm nay: Better late than never. Start today."]],
["Words That Encourage","When David began his new job, he felt nervous during the first week. His manager smiled and told him to break the ice by introducing himself to the team. Some tasks were a piece of cake, while others took time to learn. Whenever David wanted to give up, he remembered that practice makes perfect. He also learned that actions speak louder than words, so he helped his colleagues whenever he could. Slowly, the office began to feel like a second home.","Khi David bắt đầu công việc mới, anh lo lắng trong tuần đầu. Quản lý mỉm cười bảo anh phá vỡ sự ngượng ngùng bằng cách giới thiệu bản thân với nhóm. Một số việc dễ như ăn bánh, việc khác cần thời gian học. Mỗi khi muốn bỏ cuộc, David nhớ rằng có công mài sắt có ngày nên kim. Anh cũng học được hành động hơn lời nói, nên giúp đồng nghiệp khi có thể. Dần dần văn phòng trở thành ngôi nhà thứ hai.","How did David break the ice at work?",["By buying cake","By introducing himself to the team","By working alone","By arriving late"],1,"David giới thiệu bản thân với nhóm: introducing himself to the team."],
["Viết 2-3 câu dùng một thành ngữ và một tục ngữ để động viên bạn bè.","Do not worry about the exam; with good preparation it will be a piece of cake. Remember that practice makes perfect, so review a little every day.","Đừng lo về kỳ thi; chuẩn bị tốt thì nó sẽ dễ như ăn bánh. Hãy nhớ có công mài sắt có ngày nên kim, ôn một ít mỗi ngày nhé."],
[["The homework was a piece of cake. It was _____.",["very easy","very expensive","very long","impossible"],0,"a piece of cake = rất dễ: Bài tập về nhà rất dễ."],
["I am feeling under the weather, so I will _____.",["run a marathon","stay home and rest","buy a cake","speak louder"],1,"under the weather = không khỏe, nên ở nhà nghỉ ngơi."],
["We only eat out once in a blue moon. We eat out _____.",["every day","very rarely","twice a day","at noon"],1,"once in a blue moon = rất hiếm khi: Chúng tôi rất hiếm khi ăn ngoài."],
["That car costs an arm and a leg. It is _____.",["very cheap","very expensive","very old","very small"],1,"cost an arm and a leg = rất đắt: Chiếc xe đó rất đắt."],
["— I am afraid of making mistakes. — Remember, _____.",["practice makes perfect","actions are cakes","better never than late","honesty is expensive"],0,"Practice makes perfect = Có công mài sắt có ngày nên kim, lời động viên khi sợ mắc lỗi."],
["He promised to help but did nothing. Actions speak _____ than words.",["louder","quieter","slower","cheaper"],0,"Actions speak louder than words = Hành động có giá trị hơn lời nói."]]]
];
const UNIT_DETAIL_A = {
1: {
 intro: "Câu tiếng Anh cơ bản luôn xoay quanh chủ ngữ (S) và động từ (V), thường thêm tân ngữ (O) để làm rõ đối tượng của hành động. Nắm vững trật tự S + V + (O) giúp bạn đặt đúng mọi thành phần khác như trạng từ, giới từ và tránh dịch từng chữ theo tiếng Việt. Đây là nền tảng của mọi thì và mọi dạng câu hỏi, phủ định về sau.",
 sections: [
  ["1. S + V: câu không cần tân ngữ", "Một số động từ nội động từ tự đủ nghĩa, không cần tân ngữ phía sau, ví dụ sleep, arrive, rain, smile. Sau các động từ này thường là trạng từ chỉ cách thức, nơi chốn hoặc thời gian. Không thêm tân ngữ thừa và không đặt trạng từ chen giữa động từ với giới từ đi kèm cố định.", [["David sleeps early every night.", "David ngủ sớm mỗi tối."], ["Anna arrived at the station at six.", "Anna đến nhà ga lúc sáu giờ."], ["It rains a lot in June.", "Tháng Sáu trời mưa nhiều."]]],
  ["2. S + V + O: câu có tân ngữ trực tiếp", "Đa số động từ hành động cần tân ngữ để trả lời câu hỏi ai hoặc cái gì, ví dụ read a book, help Lan. Tân ngữ đứng ngay sau động từ, trước trạng từ chỉ nơi chốn và thời gian. Trật tự chuẩn thường là S + V + O + nơi chốn + thời gian.", [["Minh reads an English book every evening.", "Minh đọc một cuốn sách tiếng Anh mỗi tối."], ["Lan helps Tom with his homework.", "Lan giúp Tom làm bài tập về nhà."], ["David bought a new bicycle yesterday.", "Hôm qua David mua một chiếc xe đạp mới."]]],
  ["3. Hai tân ngữ: IO (người nhận) và DO (vật)", "Các động từ như give, send, show, teach có thể có tân ngữ gián tiếp — IO (người nhận) đứng trước tân ngữ trực tiếp — DO (vật), hoặc dùng giới từ to/for đặt sau vật. Hai cách đều đúng nhưng trật tự không được trộn lẫn. Với explain, describe, suggest thường chỉ dùng giới từ to trước người nhận.", [["Anna gave Tom a useful dictionary.", "Anna tặng Tom một cuốn từ điển hữu ích."], ["Anna gave a useful dictionary to Tom.", "Anna tặng một cuốn từ điển hữu ích cho Tom."], ["Minh explained the rule to Lan.", "Minh giải thích quy tắc cho Lan."]]],
  ["4. S + be + C: bổ ngữ sau be", "Động từ be (am, is, are) nối chủ ngữ với bổ ngữ (C — Complement) là tính từ, danh từ hoặc cụm chỉ nơi chốn; bổ ngữ này còn gọi là bổ ngữ chủ ngữ (SC) vì nó bổ nghĩa cho chủ ngữ, và phải chia theo chủ ngữ. Không dùng hai động từ chính liên tiếp như is go; muốn nói đang đi phải dùng is going. Tính từ đứng sau be, không thêm trạng từ very vào danh từ.", [["Lan is happy today.", "Hôm nay Lan vui."], ["Tom is a careful driver.", "Tom là một tài xế cẩn thận."], ["David and Minh are at home now.", "David và Minh hiện đang ở nhà."]]],
  ["5. Trạng ngữ (Adv): cách thức, nơi chốn, thời gian", "Trạng ngữ (Adv — Adverbial) là thành phần chỉ cách thức, nơi chốn, thời gian, lý do… bổ nghĩa cho động từ hoặc cả câu; trạng ngữ thường xếp theo thứ tự cách thức, nơi chốn rồi thời gian ở cuối câu, ví dụ carefully at home yesterday. Trạng từ tần suất như always, usually đứng trước động từ thường nhưng sau be. Trạng từ thời gian có thể đưa lên đầu câu để nhấn mạnh, khi đó vẫn giữ nguyên trật tự S + V.", [["Anna speaks English fluently at work.", "Anna nói tiếng Anh trôi chảy ở nơi làm việc."], ["Minh usually studies in the library after class.", "Minh thường học ở thư viện sau giờ học."], ["Yesterday, Lan visited her grandmother.", "Hôm qua Lan thăm bà của mình."]]],
  ["6. Phủ định, câu hỏi và mệnh lệnh", "Câu phủ định và câu hỏi với động từ thường cần trợ động từ do/does/did, sau đó động từ chính trở về dạng nguyên mẫu. Câu hỏi yes/no đưa trợ động từ hoặc be lên trước chủ ngữ, còn câu hỏi wh- đặt từ hỏi ở đầu. Câu mệnh lệnh bắt đầu bằng động từ nguyên mẫu và thường không có chủ ngữ.", [["Tom does not like coffee.", "Tom không thích cà phê."], ["Does Lan speak Japanese?", "Lan có nói tiếng Nhật không?"], ["Please close the door quietly.", "Hãy đóng cửa nhẹ nhàng."]]]
 ],
 table: [["Mẫu câu", "Công thức", "Ví dụ"], ["Không tân ngữ", "S + V", "David sleeps early."], ["Có tân ngữ", "S + V + O", "Lan reads a book."], ["Hai tân ngữ", "S + V + người + vật", "Minh gave Anna a pen."], ["Với be", "S + be + C (bổ ngữ)", "Tom is kind."]],
 mistakes: [
  ["Lan reads book every day.", "Lan reads a book every day.", "Danh từ đếm được số ít book cần mạo từ a; không để danh từ trần trong vị trí tân ngữ."],
  ["Minh is go to school now.", "Minh is going to school now.", "Sau be phải dùng V-ing cho hành động đang diễn ra, không dùng động từ nguyên mẫu go."],
  ["Anna gave to Tom a dictionary.", "Anna gave Tom a dictionary.", "Khi người nhận đứng trước vật thì không dùng to; có to thì vật phải đứng trước người nhận."],
  ["Does David likes music?", "Does David like music?", "Đã có trợ động từ does thì động từ chính trở về nguyên mẫu like, bỏ s."]
 ],
 quiz: [
  ["Choose the correct sentence.", ["Lan reads a book every day.", "Lan a book reads every day.", "Reads Lan a book every day.", "Lan reading a book every day."], 0, "Đúng: Lan reads a book every day. (Lan đọc một cuốn sách mỗi ngày.) Trật tự chuẩn là S + V + O."],
  ["Tom ___ a careful driver.", ["am", "is", "are", "be"], 1, "Đúng: Tom is a careful driver. (Tom là một tài xế cẩn thận.) Chủ ngữ số ít Tom đi với is."],
  ["Minh gave ___ a new pen.", ["to Anna", "for Anna", "Anna", "Anna to"], 2, "Đúng: Minh gave Anna a new pen. (Minh tặng Anna một cây bút mới.) Người nhận đứng trước vật và không có to."],
  ["Which sentence has the correct adverb order?", ["David studied yesterday in the library quietly.", "David yesterday quietly studied in library.", "Quietly David in the library yesterday studied.", "David studied quietly in the library yesterday."], 3, "Đúng: David studied quietly in the library yesterday. (David học lặng lẽ ở thư viện hôm qua.) Thứ tự là cách thức, nơi chốn, thời gian."],
  ["Anna ___ at the station at six yesterday.", ["arrived", "arrive", "arriving", "arrives to"], 0, "Đúng: Anna arrived at the station at six yesterday. (Anna đến nhà ga lúc sáu giờ hôm qua.) Động từ nội động từ không cần tân ngữ."],
  ["Does Lan ___ Japanese?", ["speaks", "speak", "speaking", "spoke"], 1, "Đúng: Does Lan speak Japanese? (Lan có nói tiếng Nhật không?) Sau does, động từ chính ở dạng nguyên mẫu."],
  ["Choose the correct sentence.", ["Minh usually is late.", "Usually Minh late is.", "Minh is usually late.", "Minh late usually is."], 2, "Đúng: Minh is usually late. (Minh thường đến muộn.) Trạng từ tần suất đứng sau be."],
  ["Please ___ the door quietly.", ["closing", "closes", "closed", "close"], 3, "Đúng: Please close the door quietly. (Hãy đóng cửa nhẹ nhàng.) Mệnh lệnh bắt đầu bằng động từ nguyên mẫu."],
  ["It ___ a lot in June.", ["rains", "rain", "raining", "are rain"], 0, "Đúng: It rains a lot in June. (Tháng Sáu trời mưa nhiều.) Chủ ngữ it đi với động từ thêm s."],
  ["David explained the rule ___ Lan.", ["for", "to", "with", "at"], 1, "Đúng: David explained the rule to Lan. (David giải thích quy tắc cho Lan.) Explain dùng cấu trúc explain something to somebody."],
  ["Which is a complete sentence?", ["Because Lan was tired.", "Running in the park.", "Tom smiled.", "A very old house."], 2, "Đúng: Tom smiled. (Tom mỉm cười.) Câu hoàn chỉnh cần ít nhất chủ ngữ và động từ."],
  ["Anna speaks English ___ at work.", ["fluent", "fluency", "fluently speaks", "fluently"], 3, "Đúng: Anna speaks English fluently at work. (Anna nói tiếng Anh trôi chảy ở nơi làm việc.) Cần trạng từ fluently bổ nghĩa cho speaks."]
 ],
 fill: [
  ["Dịch: Lan giúp Tom làm bài tập về nhà. (help ... with ...)", "Lan helps Tom with his homework.", "Đáp án: Lan helps Tom with his homework. Cấu trúc help somebody with something."],
  ["Gõ dạng đúng: Minh (be) ___ at home now.", "is", "Đáp án: Minh is at home now. (Minh hiện đang ở nhà.) Chủ ngữ số ít đi với is."],
  ["Dịch: Hôm qua David mua một chiếc xe đạp mới.", "David bought a new bicycle yesterday.", "Đáp án: David bought a new bicycle yesterday. Trật tự S + V + O + thời gian."],
  ["Gõ dạng đúng: Does Anna (like) ___ coffee?", "like", "Đáp án: Does Anna like coffee? (Anna có thích cà phê không?) Sau does dùng nguyên mẫu."]
 ],
 arrange: [
  ["Lan reads English books every evening.", "Lan đọc sách tiếng Anh mỗi tối."],
  ["Tom gave Anna a useful dictionary yesterday.", "Hôm qua Tom tặng Anna một cuốn từ điển hữu ích."],
  ["Minh usually studies quietly in the library.", "Minh thường học lặng lẽ trong thư viện."]
 ],
 tf: [
  ["Every complete English sentence needs at least a subject and a verb.", true, "Đúng. Câu hoàn chỉnh tối thiểu gồm chủ ngữ và động từ, trừ câu mệnh lệnh có chủ ngữ ẩn you."],
  ["We can say: Minh is go to school now.", false, "Sai. Phải nói Minh is going to school now vì sau be dùng V-ing."],
  ["In Anna gave Tom a pen, Tom is the indirect object.", true, "Đúng. Tom là người nhận, tức tân ngữ gián tiếp; a pen là vật được tặng."],
  ["Adverbs of frequency go before the verb be, as in Lan always is late.", false, "Sai. Trạng từ tần suất đứng sau be: Lan is always late."]
 ]
},
2: {
 intro: "Danh từ gọi tên người, vật, nơi chốn và ý niệm, còn đại từ thay thế cho danh từ để tránh lặp lại. Phân biệt danh từ đếm được và không đếm được quyết định mạo từ, lượng từ và dạng số nhiều. Đại từ phải khớp với người, số và vai trò chủ ngữ hay tân ngữ trong câu.",
 sections: [
  ["1. Danh từ đếm được và không đếm được", "Danh từ đếm được có dạng số ít và số nhiều như book/books, student/students, và số ít cần a/an hoặc the. Danh từ không đếm được như water, rice, information, advice không thêm s và không dùng a/an trực tiếp. Muốn đếm chúng phải dùng đơn vị đo như a glass of water, a piece of advice.", [["Lan bought two notebooks.", "Lan mua hai cuốn vở."], ["Minh needs some information.", "Minh cần một ít thông tin."], ["Tom drinks a glass of water.", "Tom uống một cốc nước."]]],
  ["2. Số nhiều quy tắc và chính tả", "Phần lớn danh từ thêm s; tận cùng s, x, ch, sh thêm es như buses, boxes, watches. Phụ âm + y đổi y thành ies như city/cities, còn nguyên âm + y chỉ thêm s như day/days. Một số danh từ tận cùng f/fe đổi thành ves như leaf/leaves, wife/wives, nhưng roof/roofs là ngoại lệ.", [["Anna visited three cities.", "Anna đã thăm ba thành phố."], ["David has two watches.", "David có hai chiếc đồng hồ."], ["The leaves fall in autumn.", "Lá rụng vào mùa thu."]]],
  ["3. Số nhiều bất quy tắc và danh từ đặc biệt", "Một số danh từ đổi hoàn toàn: man/men, woman/women, child/children, tooth/teeth, foot/feet, mouse/mice. Sheep, fish, deer giữ nguyên dạng ở số nhiều. News, mathematics, physics trông như số nhiều nhưng thường đi với động từ số ít, còn people là số nhiều của person.", [["The children are playing outside.", "Bọn trẻ đang chơi bên ngoài."], ["Minh saw five sheep on the hill.", "Minh thấy năm con cừu trên đồi."], ["The news is good today.", "Tin tức hôm nay tốt."]]],
  ["4. Đại từ nhân xưng: chủ ngữ và tân ngữ", "Đại từ chủ ngữ gồm I, you, he, she, it, we, they và đứng trước động từ. Đại từ tân ngữ gồm me, you, him, her, it, us, them và đứng sau động từ hoặc giới từ. Không dùng me làm chủ ngữ và không dùng I sau giới từ như between you and me.", [["She helps him every day.", "Cô ấy giúp anh ấy mỗi ngày."], ["Lan called us last night.", "Lan gọi cho chúng tôi tối qua."], ["This gift is for you and me.", "Món quà này dành cho bạn và tôi."]]],
  ["5. Tính từ sở hữu và đại từ sở hữu", "Tính từ sở hữu my, your, his, her, its, our, their luôn đứng trước danh từ. Đại từ sở hữu mine, yours, his, hers, ours, theirs đứng một mình thay cho cụm sở hữu + danh từ. Lưu ý its là sở hữu, còn it is viết tắt là it is với dấu nháy.", [["This is my book, and that is yours.", "Đây là sách của tôi, còn kia là của bạn."], ["Anna lost her keys yesterday.", "Hôm qua Anna làm mất chìa khóa của mình."], ["The dog wagged its tail.", "Con chó vẫy đuôi của nó."]]],
  ["6. Đại từ phản thân và đại từ chỉ định", "Đại từ phản thân myself, yourself, himself, herself, itself, ourselves, themselves dùng khi tân ngữ cùng người với chủ ngữ hoặc để nhấn mạnh tự mình. This/that chỉ vật số ít, these/those chỉ vật số nhiều; this/these gần người nói, that/those xa hơn. Không dùng phản thân thay đại từ tân ngữ thông thường.", [["Tom taught himself to swim.", "Tom tự học bơi."], ["These shoes are new, but those are old.", "Đôi giày này mới, còn đôi kia cũ."], ["Lan made the cake herself.", "Lan tự làm chiếc bánh."]]],
  ["7. Danh từ riêng, danh từ chung và sở hữu cách", "Danh từ riêng như David, Kyoto, Monday viết hoa và thường không dùng mạo từ. Sở hữu cách thêm dấu nháy s cho người và động vật như Lan's bag, còn vật thường dùng of như the cover of the book. Danh từ số nhiều tận cùng s chỉ thêm dấu nháy như the students' room.", [["David lives in Kyoto.", "David sống ở Kyoto."], ["This is Lan's bag.", "Đây là túi của Lan."], ["The cover of the book is blue.", "Bìa cuốn sách màu xanh."]]]
 ],
 table: [["Loại", "Chủ ngữ", "Tân ngữ / sở hữu"], ["Tôi", "I", "me / my / mine"], ["Anh ấy", "he", "him / his / his"], ["Cô ấy", "she", "her / her / hers"], ["Chúng tôi", "we", "us / our / ours"], ["Họ", "they", "them / their / theirs"]],
 mistakes: [
  ["Minh gave me an advice.", "Minh gave me some advice.", "Advice là danh từ không đếm được, không dùng an; có thể nói a piece of advice."],
  ["The childs are playing outside.", "The children are playing outside.", "Child có số nhiều bất quy tắc là children, không thêm s."],
  ["Me and Lan went to school.", "Lan and I went to school.", "Đại từ làm chủ ngữ phải là I, và thường đặt người khác trước mình."],
  ["This book is my.", "This book is mine.", "My là tính từ sở hữu cần danh từ phía sau; đứng một mình phải dùng mine."]
 ],
 quiz: [
  ["Lan bought two ___.", ["notebook", "notebooks", "notebookes", "a notebook"], 1, "Đáp án notebooks vì sau two cần danh từ số nhiều. Câu đúng: Lan bought two notebooks. (Lan mua hai cuốn vở.)"],
  ["Which noun is uncountable?", ["chair", "student", "information", "city"], 2, "Information là danh từ không đếm được. Ví dụ: Minh needs some information. (Minh cần một ít thông tin.)"],
  ["The plural of city is ___.", ["citys", "cityes", "citises", "cities"], 3, "Đáp án cities: phụ âm + y đổi thành ies. Ví dụ: Anna visited three cities. (Anna đã thăm ba thành phố.)"],
  ["She helps ___ every day.", ["him", "he", "his", "himself"], 0, "Đáp án him vì đứng sau động từ helps làm tân ngữ. Câu đúng: She helps him every day. (Cô ấy giúp anh ấy mỗi ngày.)"],
  ["This is my book, and that is ___.", ["your", "yours", "you", "yourself"], 1, "Đáp án yours là đại từ sở hữu đứng một mình. Câu đúng: This is my book, and that is yours. (Đây là sách của tôi, còn kia là của bạn.)"],
  ["The ___ are playing outside.", ["childs", "child", "children", "childrens"], 2, "Đáp án children là số nhiều bất quy tắc của child. Câu đúng: The children are playing outside. (Bọn trẻ đang chơi bên ngoài.)"],
  ["Tom taught ___ to swim.", ["him", "his", "he", "himself"], 3, "Đáp án himself vì người học và người dạy là cùng một người. Câu đúng: Tom taught himself to swim. (Tom tự học bơi.)"],
  ["The news ___ good today.", ["is", "are", "were", "be"], 0, "Đáp án is vì news đi với động từ số ít. Câu đúng: The news is good today. (Tin tức hôm nay tốt.)"],
  ["___ shoes are new, but those are old.", ["This", "These", "That", "It"], 1, "Đáp án These vì shoes số nhiều và ở gần. Câu đúng: These shoes are new, but those are old. (Đôi giày này mới, còn đôi kia cũ.)"],
  ["Minh saw five ___ on the hill.", ["sheeps", "sheepes", "sheep", "a sheep"], 2, "Đáp án sheep vì dạng số nhiều giữ nguyên. Câu đúng: Minh saw five sheep on the hill. (Minh thấy năm con cừu trên đồi.)"],
  ["This gift is for you and ___.", ["I", "my", "mine", "me"], 3, "Đáp án me vì sau giới từ for dùng đại từ tân ngữ. Câu đúng: This gift is for you and me. (Món quà này dành cho bạn và tôi.)"],
  ["The dog wagged ___ tail.", ["its", "it is", "it's", "it"], 0, "Đáp án its là tính từ sở hữu. Câu đúng: The dog wagged its tail. (Con chó vẫy đuôi của nó.)"]
 ],
 fill: [
  ["Gõ số nhiều của tooth.", "teeth", "Đáp án: teeth. Ví dụ: Tom brushes his teeth. (Tom đánh răng.)"],
  ["Dịch: Đây là túi của Lan.", "This is Lan's bag.", "Đáp án: This is Lan's bag. Sở hữu cách của người dùng dấu nháy s."],
  ["Gõ đại từ đúng: Anna lost ___ keys yesterday. (của cô ấy)", "her", "Đáp án: Anna lost her keys yesterday. (Hôm qua Anna làm mất chìa khóa của mình.) Her đứng trước danh từ."],
  ["Dịch: Minh cần một ít thông tin.", "Minh needs some information.", "Đáp án: Minh needs some information. Information không đếm được nên không thêm s."]
 ],
 arrange: [
  ["The children are playing outside today.", "Bọn trẻ đang chơi bên ngoài hôm nay."],
  ["Anna lost her keys yesterday morning.", "Anna làm mất chìa khóa của mình sáng hôm qua."],
  ["This book is mine, not yours.", "Cuốn sách này là của tôi, không phải của bạn."]
 ],
 tf: [
  ["Information is an uncountable noun and does not take a plural s.", true, "Đúng. Information không đếm được, không nói informations hay an information."],
  ["The plural of sheep is sheeps.", false, "Sai. Sheep giữ nguyên dạng ở cả số ít và số nhiều."],
  ["Mine can stand alone without a noun after it.", true, "Đúng. Mine là đại từ sở hữu, ví dụ This book is mine."],
  ["We say: Me and Lan went to school.", false, "Sai. Chủ ngữ phải là I: Lan and I went to school."]
 ]
},
3: {
 intro: "Mạo từ a, an, the và trường hợp không mạo từ cho biết danh từ đang nói chung hay đã xác định cụ thể. Chọn đúng mạo từ phụ thuộc vào âm đầu, số ít hay số nhiều, đếm được hay không, và người nghe đã biết đối tượng chưa. Đây là lỗi rất thường gặp với người Việt vì tiếng Việt không có hệ mạo từ tương đương.",
 sections: [
  ["1. A và an theo âm đầu, không theo chữ cái", "Dùng an trước âm nguyên âm như an apple, an hour, an honest man vì h câm; dùng a trước âm phụ âm như a book, a university, a European vì bắt đầu bằng âm /ju:/. A/an chỉ đi với danh từ đếm được số ít. Không dùng a/an trước danh từ số nhiều hay không đếm được.", [["Lan ate an apple.", "Lan ăn một quả táo."], ["Minh waited for an hour.", "Minh chờ một tiếng."], ["Tom studies at a university.", "Tom học tại một trường đại học."]]],
  ["2. A/an: nhắc lần đầu, nghề nghiệp, số lượng", "Dùng a/an khi nhắc một vật lần đầu, chưa xác định, hoặc nói một thành viên bất kỳ của một nhóm. Nghề nghiệp số ít sau be cần a/an như She is a teacher. A/an còn mang nghĩa một trong cụm tần suất và giá cả như twice a week, 100 yen a kilo.", [["Anna bought a new bag.", "Anna mua một chiếc túi mới."], ["David is an engineer.", "David là một kỹ sư."], ["Minh exercises three times a week.", "Minh tập thể dục ba lần một tuần."]]],
  ["3. The: đã xác định, đã nhắc, chỉ rõ", "Dùng the khi cả người nói và người nghe đều biết vật nào, thường vì đã nhắc trước đó hoặc có cụm bổ nghĩa xác định. The cũng dùng khi vật được chỉ rõ trong tình huống như Close the door. Nếu nhắc lần đầu dùng a, lần sau chuyển sang the.", [["Lan bought a bag. The bag is blue.", "Lan mua một chiếc túi. Chiếc túi màu xanh."], ["Please close the door.", "Hãy đóng cửa lại."], ["The book on the table is mine.", "Cuốn sách trên bàn là của tôi."]]],
  ["4. The: duy nhất, so sánh nhất, thứ tự, nhạc cụ", "Dùng the trước vật duy nhất như the sun, the moon, the Earth, và trước so sánh nhất, số thứ tự như the best, the first. Nhạc cụ thường dùng the như play the piano, play the guitar. The còn dùng với họ gia đình số nhiều, sông, biển, dãy núi và một số quốc gia như the United States.", [["The sun rises in the east.", "Mặt trời mọc ở phía đông."], ["Minh is the tallest student in class.", "Minh là học sinh cao nhất lớp."], ["Anna plays the piano very well.", "Anna chơi piano rất hay."]]],
  ["5. Không mạo từ: nói chung, trừu tượng, không đếm được", "Danh từ số nhiều và không đếm được nói chung không dùng mạo từ như Dogs are loyal, Water is important. Danh từ trừu tượng như love, freedom, happiness nói chung cũng không có the. Chỉ thêm the khi đã xác định cụ thể, ví dụ the water in this bottle.", [["Dogs are loyal animals.", "Chó là loài vật trung thành."], ["Water is important for life.", "Nước quan trọng cho sự sống."], ["Love makes people kind.", "Tình yêu làm con người nhân hậu."]]],
  ["6. Không mạo từ: bữa ăn, thể thao, môn học, ngôn ngữ", "Bữa ăn nói chung, môn thể thao, môn học và ngôn ngữ thường không dùng mạo từ: have breakfast, play football, study English, learn mathematics. Ngoại lệ khi bữa ăn cụ thể có tính từ bổ nghĩa như a big breakfast, hoặc ngôn ngữ kèm từ language như the English language. Đi học, đi nhà thờ với mục đích chính cũng không mạo từ: go to school, go to church.", [["David has breakfast at seven.", "David ăn sáng lúc bảy giờ."], ["Minh plays football on Sundays.", "Minh chơi bóng đá vào các ngày Chủ nhật."], ["Lan studies English every day.", "Lan học tiếng Anh mỗi ngày."]]],
  ["7. Địa danh và cụm cố định", "Phần lớn thành phố, quốc gia đơn, đường phố, núi đơn không dùng the như Kyoto, Vietnam, Mount Fuji. Sông, biển, đại dương, dãy núi, quần đảo và quốc gia dạng hợp nhất dùng the như the Mekong, the Pacific, the Alps. Nhiều cụm cố định cần học thuộc: at home, by bus, in bed, go to work, nhưng in the morning, on the left, at the station.", [["David lives in Kyoto, Japan.", "David sống ở Kyoto, Nhật Bản."], ["The Mekong flows through Vietnam.", "Sông Mê Kông chảy qua Việt Nam."], ["Anna goes to work by bus.", "Anna đi làm bằng xe buýt."]]]
 ],
 table: [["Mạo từ", "Khi dùng", "Ví dụ"], ["a/an", "số ít, nhắc lần đầu, nghề nghiệp", "a teacher, an apple"], ["the", "đã xác định, duy nhất, nhất", "the sun, the best"], ["không mạo từ", "nói chung, thể thao, bữa ăn", "play football, have lunch"]],
 mistakes: [
  ["Minh waited for a hour.", "Minh waited for an hour.", "Hour bắt đầu bằng âm nguyên âm vì h câm nên dùng an."],
  ["Lan is teacher.", "Lan is a teacher.", "Nghề nghiệp danh từ đếm được số ít sau be cần a/an."],
  ["Tom plays the football every Sunday.", "Tom plays football every Sunday.", "Môn thể thao nói chung không dùng the; nhạc cụ mới dùng the."],
  ["Anna bought bag. Bag is blue.", "Anna bought a bag. The bag is blue.", "Lần đầu nhắc dùng a, lần sau đã xác định dùng the."]
 ],
 quiz: [
  ["Lan ate ___ apple.", ["an", "a", "the any", "no article"], 0, "Đáp án an vì apple bắt đầu bằng âm nguyên âm. Câu đúng: Lan ate an apple. (Lan ăn một quả táo.)"],
  ["Tom studies at ___ university.", ["an", "a", "the a", "no article"], 1, "Đáp án a vì university bắt đầu bằng âm /ju:/. Câu đúng: Tom studies at a university. (Tom học tại một trường đại học.)"],
  ["David is ___ engineer.", ["a", "the any", "an", "no article"], 2, "Đáp án an trước âm nguyên âm của engineer và nghề nghiệp số ít. Câu đúng: David is an engineer. (David là một kỹ sư.)"],
  ["___ sun rises in the east.", ["A", "An", "No article", "The"], 3, "Đáp án The vì mặt trời là duy nhất. Câu đúng: The sun rises in the east. (Mặt trời mọc ở phía đông.)"],
  ["Minh is ___ tallest student in class.", ["the", "a", "an", "no article"], 0, "Đáp án the trước so sánh nhất tallest. Câu đúng: Minh is the tallest student in class. (Minh là học sinh cao nhất lớp.)"],
  ["Anna plays ___ piano very well.", ["a", "the", "an", "no article"], 1, "Đáp án the với nhạc cụ. Câu đúng: Anna plays the piano very well. (Anna chơi piano rất hay.)"],
  ["Tom plays ___ football on Sundays.", ["the", "a", "no article", "an"], 2, "Không dùng mạo từ với môn thể thao nói chung. Câu đúng: Tom plays football on Sundays. (Tom chơi bóng đá vào các ngày Chủ nhật.)"],
  ["Lan has ___ breakfast at seven.", ["a the", "the", "an", "no article"], 3, "Không dùng mạo từ với bữa ăn nói chung. Câu đúng: Lan has breakfast at seven. (Lan ăn sáng lúc bảy giờ.)"],
  ["___ book on the table is mine.", ["The", "A", "An", "No article"], 0, "Đáp án The vì cụm on the table xác định cuốn sách nào. Câu đúng: The book on the table is mine. (Cuốn sách trên bàn là của tôi.)"],
  ["Minh exercises three times ___ week.", ["an", "a", "the", "no article"], 1, "Đáp án a mang nghĩa mỗi trong cụm tần suất. Câu đúng: Minh exercises three times a week. (Minh tập thể dục ba lần một tuần.)"],
  ["___ water is important for life.", ["The", "A", "No article", "An"], 2, "Không mạo từ vì water không đếm được và nói chung. Câu đúng: Water is important for life. (Nước quan trọng cho sự sống.)"],
  ["David lives in ___ Kyoto.", ["the", "a", "an", "no article"], 3, "Không mạo từ trước tên thành phố. Câu đúng: David lives in Kyoto. (David sống ở Kyoto.)"]
 ],
 fill: [
  ["Gõ mạo từ: Minh waited for ___ hour.", "an", "Đáp án: Minh waited for an hour. (Minh chờ một tiếng.) Hour bắt đầu bằng âm nguyên âm."],
  ["Dịch: Lan là một giáo viên.", "Lan is a teacher.", "Đáp án: Lan is a teacher. Nghề nghiệp số ít cần a."],
  ["Gõ mạo từ hoặc để trống bằng dấu gạch ngang: Anna plays ___ guitar. (nhạc cụ)", "the", "Đáp án: Anna plays the guitar. (Anna chơi ghi-ta.) Nhạc cụ dùng the."],
  ["Dịch: Sông Mê Kông chảy qua Việt Nam.", "The Mekong flows through Vietnam.", "Đáp án: The Mekong flows through Vietnam. Tên sông dùng the, tên quốc gia đơn không dùng."]
 ],
 arrange: [
  ["The sun rises in the east.", "Mặt trời mọc ở phía đông."],
  ["Lan bought a new bag yesterday.", "Hôm qua Lan mua một chiếc túi mới."],
  ["Minh plays football every Sunday morning.", "Minh chơi bóng đá mỗi sáng Chủ nhật."]
 ],
 tf: [
  ["We say an hour because hour begins with a vowel sound.", true, "Đúng. Chữ h câm nên âm đầu là nguyên âm, dùng an."],
  ["We say a university because university begins with a vowel letter only.", false, "Sai về lý do và cách chọn: university bắt đầu bằng âm /ju:/ nên dùng a."],
  ["Sports generally take no article, as in play football.", true, "Đúng. Môn thể thao nói chung không dùng mạo từ."],
  ["We must say the breakfast for every normal breakfast.", false, "Sai. Bữa ăn nói chung không mạo từ: have breakfast."]
 ]
},
4: {
 intro: "Lượng từ cho biết số lượng hoặc mức độ mà không cần con số chính xác, như some, many, few và each. Chọn lượng từ phụ thuộc vào danh từ đếm được hay không, câu khẳng định hay phủ định, và ý nghĩa ít đến mức gần như không hay ít nhưng vẫn đủ. Dùng đúng lượng từ giúp câu tự nhiên và tránh lỗi kinh điển much people hay few water.",
 sections: [
  ["1. Some và any", "Some dùng trong câu khẳng định với danh từ số nhiều hoặc không đếm được, và trong lời mời, đề nghị lịch sự dù là câu hỏi. Any dùng trong câu phủ định, câu hỏi thông thường và câu điều kiện. Any còn mang nghĩa bất kỳ trong khẳng định như Take any seat.", [["Lan bought some apples.", "Lan mua một ít táo."], ["Minh does not have any money.", "Minh không có tiền."], ["Would you like some tea?", "Bạn có muốn dùng một ít trà không?"]]],
  ["2. Much và many", "Many đi với danh từ đếm được số nhiều, much đi với danh từ không đếm được. Trong câu khẳng định thông thường người ta hay dùng a lot of thay much, nhưng much vẫn tự nhiên sau too, so, very và trong câu hỏi, phủ định. How many hỏi số lượng đếm được, how much hỏi lượng không đếm được hoặc giá tiền.", [["Anna has many friends.", "Anna có nhiều bạn."], ["David does not drink much coffee.", "David không uống nhiều cà phê."], ["How much is this bag?", "Chiếc túi này giá bao nhiêu?"]]],
  ["3. Few, a few, little, a little", "Few và a few đi với danh từ đếm được số nhiều; little và a little đi với danh từ không đếm được. A few/a little mang nghĩa một ít nhưng vẫn có, tích cực; few/little mang nghĩa rất ít, gần như không, tiêu cực. Chỉ a few/a little dùng được sau only, và quite a few nghĩa là khá nhiều.", [["Lan has a few close friends.", "Lan có một vài người bạn thân."], ["Few students understood the lesson.", "Rất ít học sinh hiểu bài học."], ["Minh has a little money left.", "Minh còn một ít tiền."]]],
  ["4. Each và every", "Each nhấn mạnh từng cá thể riêng lẻ trong một nhóm xác định và thường dùng khi số lượng nhỏ, rõ ràng; every nhấn mạnh toàn bộ nhóm nói chung và dùng cho thói quen lặp lại. Cả hai đều đi với danh từ số ít và động từ số ít. Every còn kết hợp với số như every two days, còn each có thể đứng một mình như each of them.", [["Each student has a dictionary.", "Mỗi học sinh có một cuốn từ điển."], ["David exercises every morning.", "David tập thể dục mỗi sáng."], ["Each of the answers is correct.", "Mỗi đáp án đều đúng."]]],
  ["5. A lot of, lots of, plenty of, a number of", "A lot of và lots of dùng được với cả danh từ đếm được số nhiều lẫn không đếm được, phổ biến trong khẳng định. Plenty of nghĩa là thừa đủ, nhiều hơn mức cần. A number of đi với danh từ số nhiều và động từ số nhiều, còn the number of đi với động từ số ít.", [["Anna has a lot of books.", "Anna có rất nhiều sách."], ["We have plenty of time.", "Chúng ta có thừa thời gian."], ["A number of students were absent.", "Một số học sinh đã vắng mặt."]]],
  ["6. No, none, both, either, neither, all", "No đứng trước danh từ như no money, còn none đứng một mình hoặc với of như none of them. Both chỉ cả hai, either chỉ một trong hai, neither chỉ không cái nào trong hai, và either/neither đi với danh từ số ít, động từ số ít. All dùng cho toàn bộ từ ba trở lên hoặc toàn bộ lượng không đếm được.", [["Minh has no brothers.", "Minh không có anh em trai."], ["Both Lan and Anna passed.", "Cả Lan và Anna đều đậu."], ["Neither answer is correct.", "Không đáp án nào trong hai đáp án là đúng."]]]
 ],
 table: [["Lượng từ", "Đi với", "Ví dụ"], ["many / few / a few", "đếm được số nhiều", "many books, a few friends"], ["much / little / a little", "không đếm được", "much water, a little money"], ["some / any / a lot of", "cả hai loại", "some rice, any questions"], ["each / every", "số ít", "each student, every day"]],
 mistakes: [
  ["There are much people here.", "There are many people here.", "People đếm được số nhiều nên dùng many, không dùng much."],
  ["Lan has few money.", "Lan has little money.", "Money không đếm được nên dùng little; few dành cho danh từ đếm được."],
  ["Every students has a book.", "Every student has a book.", "Every đi với danh từ số ít và động từ số ít."],
  ["Minh does not have some friends here.", "Minh does not have any friends here.", "Câu phủ định thông thường dùng any thay some."]
 ],
 quiz: [
  ["Lan bought ___ apples.", ["some", "any", "much", "little"], 0, "Đáp án some trong câu khẳng định với danh từ số nhiều. Câu đúng: Lan bought some apples. (Lan mua một ít táo.)"],
  ["Minh does not have ___ money.", ["some", "any", "many", "few"], 1, "Đáp án any trong câu phủ định. Câu đúng: Minh does not have any money. (Minh không có tiền.)"],
  ["Anna has ___ friends.", ["much", "little", "many", "a little"], 2, "Đáp án many với danh từ đếm được số nhiều friends. Câu đúng: Anna has many friends. (Anna có nhiều bạn.)"],
  ["David does not drink ___ coffee.", ["many", "few", "a few", "much"], 3, "Đáp án much với danh từ không đếm được coffee. Câu đúng: David does not drink much coffee. (David không uống nhiều cà phê.)"],
  ["Lan has ___ close friends, so she is not lonely.", ["a few", "few", "little", "much"], 0, "Đáp án a few mang nghĩa một vài, tích cực. Câu đúng: Lan has a few close friends. (Lan có một vài người bạn thân.)"],
  ["___ students understood the difficult lesson.", ["A little", "Few", "Much", "Little"], 1, "Đáp án Few nghĩa rất ít, gần như không. Câu đúng: Few students understood the lesson. (Rất ít học sinh hiểu bài học.)"],
  ["Each student ___ a dictionary.", ["have", "having", "has", "are having"], 2, "Đáp án has vì each đi với động từ số ít. Câu đúng: Each student has a dictionary. (Mỗi học sinh có một cuốn từ điển.)"],
  ["David exercises ___ morning.", ["each of", "all", "many", "every"], 3, "Đáp án every với danh từ số ít chỉ thói quen. Câu đúng: David exercises every morning. (David tập thể dục mỗi sáng.)"],
  ["We have ___ time, so do not hurry.", ["plenty of", "few", "many", "a few"], 0, "Đáp án plenty of nghĩa thừa đủ, đi với time không đếm được. Câu đúng: We have plenty of time. (Chúng ta có thừa thời gian.)"],
  ["Neither answer ___ correct.", ["are", "is", "were", "have"], 1, "Đáp án is vì neither đi với động từ số ít. Câu đúng: Neither answer is correct. (Không đáp án nào đúng.)"],
  ["Would you like ___ tea?", ["any", "many", "some", "few"], 2, "Đáp án some trong lời mời lịch sự dù là câu hỏi. Câu đúng: Would you like some tea? (Bạn có muốn dùng một ít trà không?)"],
  ["How ___ is this bag?", ["many", "few", "a few", "much"], 3, "Đáp án much để hỏi giá. Câu đúng: How much is this bag? (Chiếc túi này giá bao nhiêu?)"]
 ],
 fill: [
  ["Gõ lượng từ: There are ___ people here. (nhiều)", "many", "Đáp án: There are many people here. (Có nhiều người ở đây.) People đếm được."],
  ["Dịch: Minh còn một ít tiền.", "Minh has a little money left.", "Đáp án: Minh has a little money left. A little đi với money không đếm được."],
  ["Gõ dạng đúng: Every student (have) ___ a book.", "has", "Đáp án: Every student has a book. (Mỗi học sinh có một cuốn sách.) Every đi với động từ số ít."],
  ["Dịch: Cả Lan và Anna đều đậu.", "Both Lan and Anna passed.", "Đáp án: Both Lan and Anna passed. Both chỉ cả hai người."]
 ],
 arrange: [
  ["Lan bought some apples this morning.", "Lan mua một ít táo sáng nay."],
  ["Each student has a new dictionary.", "Mỗi học sinh có một cuốn từ điển mới."],
  ["We have plenty of time today.", "Hôm nay chúng ta có thừa thời gian."]
 ],
 tf: [
  ["Many goes with countable plural nouns.", true, "Đúng. Many books, many people; much dành cho danh từ không đếm được."],
  ["A few means almost none and sounds negative.", false, "Sai. A few nghĩa một vài, tích cực; few mới mang nghĩa rất ít, gần như không."],
  ["Every is followed by a singular noun and a singular verb.", true, "Đúng. Ví dụ Every student has a book."],
  ["We normally say: Minh does not have some money.", false, "Sai. Câu phủ định thông thường dùng any: Minh does not have any money."]
 ]
},
5: {
 intro: "Hiện tại đơn diễn tả thói quen, sự thật hiển nhiên, lịch trình cố định và cảm xúc, sở thích ổn định. Động từ chia theo chủ ngữ: ngôi thứ ba số ít thêm s/es, còn phủ định và câu hỏi dùng do/does. Trạng từ tần suất và mốc thời gian như every day, usually là dấu hiệu nhận biết quan trọng.",
 sections: [
  ["1. Cách dùng: thói quen, sự thật, sở thích", "Dùng hiện tại đơn cho hành động lặp lại theo thói quen, sự thật khoa học, quy luật tự nhiên và trạng thái ổn định như thích, biết, sống ở đâu. Hành động không nhất thiết đang xảy ra lúc nói. Các cụm every day, on Mondays, usually, always thường đi kèm.", [["David gets up at six every day.", "David dậy lúc sáu giờ mỗi ngày."], ["The Earth goes around the Sun.", "Trái Đất quay quanh Mặt Trời."], ["Lan likes green tea.", "Lan thích trà xanh."]]],
  ["2. Thêm s/es và quy tắc chính tả", "Chủ ngữ he, she, it và danh từ số ít thêm s vào động từ; tận cùng s, x, ch, sh, o thêm es như watches, goes. Phụ âm + y đổi thành ies như studies, còn nguyên âm + y chỉ thêm s như plays. Have đổi thành has ở ngôi thứ ba số ít.", [["Minh watches TV after dinner.", "Minh xem TV sau bữa tối."], ["Anna studies English every evening.", "Anna học tiếng Anh mỗi tối."], ["Tom has a younger sister.", "Tom có một em gái."]]],
  ["3. Do/does trong phủ định và câu hỏi", "Phủ định dùng do not/does not cộng động từ nguyên mẫu; câu hỏi đưa Do/Does lên đầu và động từ chính bỏ s. Câu trả lời ngắn dùng Yes, I do hoặc No, she does not, không lặp lại động từ chính. Từ hỏi wh- đứng trước trợ động từ như Where does Lan live?", [["Lan does not drink coffee.", "Lan không uống cà phê."], ["Does Minh speak Japanese?", "Minh có nói tiếng Nhật không?"], ["Where does Anna work?", "Anna làm việc ở đâu?"]]],
  ["4. Động từ be ở hiện tại đơn", "Be chia thành am với I, is với ngôi thứ ba số ít, are với you/we/they và danh từ số nhiều. Phủ định và câu hỏi với be không dùng do/does mà thêm not sau be hoặc đảo be lên trước chủ ngữ. Không nói Does Lan is happy.", [["David is a student.", "David là học sinh."], ["They are not at home.", "Họ không ở nhà."], ["Is Anna ready?", "Anna đã sẵn sàng chưa?"]]],
  ["5. Trạng từ tần suất và vị trí", "Always, usually, often, sometimes, rarely, never đứng trước động từ thường nhưng sau be và sau trợ động từ. Sometimes có thể đứng đầu hoặc cuối câu. Hỏi tần suất dùng How often, trả lời bằng once a week, twice a month, every day.", [["Minh usually walks to school.", "Minh thường đi bộ đến trường."], ["Lan is never late.", "Lan không bao giờ đến muộn."], ["How often does Tom exercise?", "Tom tập thể dục bao lâu một lần?"]]],
  ["6. Lịch trình và mệnh đề thời gian tương lai", "Hiện tại đơn dùng cho lịch trình cố định như tàu chạy, phim chiếu, kỳ học bắt đầu, dù nói về tương lai. Sau when, as soon as, before, after, until trong mệnh đề thời gian chỉ tương lai cũng dùng hiện tại đơn, không dùng will. Mệnh đề chính vẫn có thể dùng will.", [["The train leaves at seven tomorrow.", "Tàu khởi hành lúc bảy giờ ngày mai."], ["I will call you when I arrive.", "Tôi sẽ gọi cho bạn khi tôi đến nơi."], ["The film starts at eight tonight.", "Bộ phim bắt đầu lúc tám giờ tối nay."]]]
 ],
 table: [["Chủ ngữ", "Khẳng định", "Phủ định / hỏi"], ["I / you / we / they", "work", "do not work / Do you work?"], ["he / she / it", "works", "does not work / Does he work?"], ["be: I", "am", "am not / Am I?"], ["be: he/she/it", "is", "is not / Is she?"], ["be: we/they", "are", "are not / Are they?"]],
 mistakes: [
  ["Lan go to school by bus.", "Lan goes to school by bus.", "Chủ ngữ số ít Lan, động từ tận cùng o thêm es thành goes."],
  ["Does Minh likes music?", "Does Minh like music?", "Đã có does nên động từ chính trở về nguyên mẫu like."],
  ["David is usually go to bed early.", "David usually goes to bed early.", "Không dùng is trước động từ thường ở hiện tại đơn; bỏ is và thêm es vào go."],
  ["Anna never is late.", "Anna is never late.", "Trạng từ tần suất never đứng sau be, không đứng trước."]
 ],
 quiz: [
  ["David ___ up at six every day.", ["gets", "get", "getting", "got"], 0, "Đáp án gets vì chủ ngữ số ít và thói quen hằng ngày. Câu đúng: David gets up at six every day. (David dậy lúc sáu giờ mỗi ngày.)"],
  ["Anna ___ English every evening.", ["study", "studies", "studys", "studying"], 1, "Đáp án studies: phụ âm + y đổi thành ies. Câu đúng: Anna studies English every evening. (Anna học tiếng Anh mỗi tối.)"],
  ["Lan ___ coffee.", ["do not drink", "does not drinks", "does not drink", "is not drink"], 2, "Đáp án does not drink, động từ nguyên mẫu sau does not. Câu đúng: Lan does not drink coffee. (Lan không uống cà phê.)"],
  ["___ Minh speak Japanese?", ["Do", "Is", "Are", "Does"], 3, "Đáp án Does với chủ ngữ số ít Minh. Câu đúng: Does Minh speak Japanese? (Minh có nói tiếng Nhật không?)"],
  ["Minh usually ___ to school.", ["walks", "walk", "walking", "is walk"], 0, "Đáp án walks vì usually đứng trước động từ thường chia theo chủ ngữ. Câu đúng: Minh usually walks to school. (Minh thường đi bộ đến trường.)"],
  ["Lan is ___ late.", ["always is", "never", "never is", "is never"], 1, "Đáp án never đứng sau is. Câu đúng: Lan is never late. (Lan không bao giờ đến muộn.)"],
  ["The train ___ at seven tomorrow.", ["leave", "leaving", "leaves", "left"], 2, "Đáp án leaves cho lịch trình cố định trong tương lai. Câu đúng: The train leaves at seven tomorrow. (Tàu khởi hành lúc bảy giờ ngày mai.)"],
  ["I will call you when I ___.", ["will arrive", "arrived", "arriving", "arrive"], 3, "Đáp án arrive: sau when chỉ tương lai dùng hiện tại đơn. Câu đúng: I will call you when I arrive. (Tôi sẽ gọi cho bạn khi tôi đến nơi.)"],
  ["Tom ___ a younger sister.", ["has", "have", "having", "haves"], 0, "Đáp án has là dạng ngôi thứ ba số ít của have. Câu đúng: Tom has a younger sister. (Tom có một em gái.)"],
  ["Where ___ Anna work?", ["do", "does", "is", "are"], 1, "Đáp án does trong câu hỏi với chủ ngữ số ít. Câu đúng: Where does Anna work? (Anna làm việc ở đâu?)"],
  ["The Earth ___ around the Sun.", ["go", "going", "goes", "gone"], 2, "Đáp án goes cho sự thật hiển nhiên, chủ ngữ số ít. Câu đúng: The Earth goes around the Sun. (Trái Đất quay quanh Mặt Trời.)"],
  ["How often ___ Tom exercise?", ["do", "is", "are", "does"], 3, "Đáp án does để hỏi tần suất với chủ ngữ số ít. Câu đúng: How often does Tom exercise? (Tom tập thể dục bao lâu một lần?)"]
 ],
 fill: [
  ["Gõ dạng đúng: Lan (watch) ___ TV after dinner.", "watches", "Đáp án: Lan watches TV after dinner. (Lan xem TV sau bữa tối.) Tận cùng ch thêm es."],
  ["Dịch: Minh không uống cà phê.", "Minh does not drink coffee.", "Đáp án: Minh does not drink coffee. Phủ định dùng does not + nguyên mẫu."],
  ["Gõ dạng đúng: Anna (play) ___ the piano well.", "plays", "Đáp án: Anna plays the piano well. (Anna chơi piano hay.) Nguyên âm + y chỉ thêm s."],
  ["Dịch: Tàu khởi hành lúc bảy giờ ngày mai.", "The train leaves at seven tomorrow.", "Đáp án: The train leaves at seven tomorrow. Lịch trình cố định dùng hiện tại đơn."]
 ],
 arrange: [
  ["David gets up early every morning.", "David dậy sớm mỗi sáng."],
  ["Lan usually walks to school daily.", "Lan thường đi bộ đến trường hằng ngày."],
  ["The film starts at eight tonight.", "Bộ phim bắt đầu lúc tám giờ tối nay."]
 ],
 tf: [
  ["The present simple is used for habits and general truths.", true, "Đúng. Hiện tại đơn dùng cho thói quen và sự thật hiển nhiên."],
  ["We say: Does Lan likes music?", false, "Sai. Sau does, động từ chính là like, không thêm s."],
  ["Adverbs of frequency go after the verb be.", true, "Đúng. Ví dụ Lan is never late."],
  ["After when for the future we say: when I will arrive.", false, "Sai. Mệnh đề thời gian dùng hiện tại đơn: when I arrive."]
 ]
}
,
6: {
 intro: "Hiện tại tiếp diễn diễn tả hành động đang diễn ra lúc nói, đang diễn ra quanh thời điểm hiện tại, hoặc kế hoạch tương lai gần đã sắp xếp. Công thức be + V-ing nhấn mạnh tính tạm thời và đang tiến triển, khác với thói quen ổn định của hiện tại đơn. Một số động từ trạng thái thường không dùng ở dạng tiếp diễn.",
 sections: [
  ["1. Công thức be + V-ing, phủ định và câu hỏi", "Am/is/are chia theo chủ ngữ rồi cộng động từ thêm ing; phủ định thêm not sau be, câu hỏi đảo be lên trước chủ ngữ. Câu trả lời ngắn dùng Yes, I am hoặc No, she is not. Không bỏ be trong câu khẳng định chuẩn.", [["Lan is reading a book now.", "Lan đang đọc một cuốn sách bây giờ."], ["Minh is not sleeping.", "Minh không đang ngủ."], ["Are you listening to me?", "Bạn có đang nghe tôi nói không?"]]],
  ["2. Chính tả khi thêm ing", "Phần lớn động từ thêm ing trực tiếp; tận cùng e câm bỏ e như make/making, write/writing, nhưng see/seeing giữ e. Động từ một âm tiết tận cùng phụ âm-nguyên âm-phụ âm gấp đôi phụ âm cuối như run/running, swim/swimming. Tận cùng ie đổi thành y như lie/lying, die/dying.", [["Tom is making tea.", "Tom đang pha trà."], ["Anna is swimming in the pool.", "Anna đang bơi trong hồ."], ["David is lying on the sofa.", "David đang nằm trên ghế sofa."]]],
  ["3. Đang xảy ra lúc nói và quanh hiện tại", "Dùng tiếp diễn cho hành động đang diễn ra đúng lúc nói, thường có now, right now, at the moment, Look!, Listen!. Cũng dùng cho việc đang diễn ra trong giai đoạn hiện tại dù không đúng giây này, như đang học một khóa, đang đọc một cuốn sách. Tính tạm thời là điểm nhấn chính.", [["Look! The baby is smiling.", "Nhìn kìa! Em bé đang mỉm cười."], ["Minh is learning Japanese this year.", "Năm nay Minh đang học tiếng Nhật."], ["Lan is reading a long novel these days.", "Dạo này Lan đang đọc một cuốn tiểu thuyết dài."]]],
  ["4. Kế hoạch tương lai gần đã sắp xếp", "Hiện tại tiếp diễn dùng cho kế hoạch tương lai gần đã quyết định và sắp xếp, thường có thời gian cụ thể như tomorrow, tonight, next week. Cách này tự nhiên hơn will cho lịch hẹn cá nhân đã chốt. Nếu chỉ là ý định chưa sắp xếp hoặc quyết định tức thời, thường dùng going to hoặc will.", [["We are meeting Anna at seven tonight.", "Tối nay chúng ta gặp Anna lúc bảy giờ."], ["David is flying to Hanoi tomorrow.", "Ngày mai David bay đi Hà Nội."], ["Lan is starting her new job on Monday.", "Lan bắt đầu công việc mới vào thứ Hai."]]],
  ["5. Always + tiếp diễn: phàn nàn, thay đổi dần", "Always, constantly, forever kết hợp tiếp diễn để phàn nàn về thói quen gây khó chịu, khác always với hiện tại đơn trung tính. Tiếp diễn cũng diễn tả xu hướng đang thay đổi dần như prices are rising. Các cụm getting + tính từ so sánh thể hiện sự thay đổi tiến triển.", [["Tom is always losing his keys.", "Tom cứ luôn làm mất chìa khóa."], ["Prices are rising quickly.", "Giá cả đang tăng nhanh."], ["The weather is getting colder.", "Thời tiết đang trở lạnh hơn."]]],
  ["6. Động từ trạng thái không dùng tiếp diễn", "Động từ chỉ nhận thức, cảm xúc, sở hữu và giác quan như know, believe, like, love, want, need, own, belong thường dùng hiện tại đơn, không dùng tiếp diễn. Một số động từ đổi nghĩa khi dùng tiếp diễn như think about, have lunch, see a doctor. Không nói I am knowing hay She is wanting.", [["I know the answer.", "Tôi biết đáp án."], ["Lan wants a cup of tea.", "Lan muốn một tách trà."], ["Minh is thinking about the problem.", "Minh đang suy nghĩ về vấn đề."]]],
  ["7. Phân biệt hiện tại đơn và tiếp diễn", "Hiện tại đơn nói thói quen, lịch trình, sự thật ổn định; tiếp diễn nói việc tạm thời đang diễn ra hoặc kế hoạch đã sắp xếp. Cùng một động từ có thể đổi thì theo ngữ cảnh như He works in a bank nhưng He is working late today. Trạng từ every day gợi hiện tại đơn, now/today/this week thường gợi tiếp diễn.", [["Anna works in a bank.", "Anna làm việc trong một ngân hàng."], ["Anna is working late today.", "Hôm nay Anna làm việc muộn."], ["David usually walks, but he is taking a bus now.", "David thường đi bộ, nhưng bây giờ anh ấy đang đi xe buýt."]]]
 ],
 table: [["Chủ ngữ", "Khẳng định", "Phủ định"], ["I", "am working", "am not working"], ["he/she/it", "is working", "is not working"], ["we/you/they", "are working", "are not working"]],
 mistakes: [
  ["Lan reading a book now.", "Lan is reading a book now.", "Thiếu động từ be; công thức phải là is + reading."],
  ["Minh is runing in the park.", "Minh is running in the park.", "Run gấp đôi n trước ing thành running."],
  ["I am knowing the answer.", "I know the answer.", "Know là động từ trạng thái, không dùng tiếp diễn."],
  ["Tom is always lose his keys.", "Tom is always losing his keys.", "Sau is always phải dùng V-ing losing để phàn nàn."]
 ],
 quiz: [
  ["Lan ___ a book now.", ["is reading", "reads book", "reading", "read"], 0, "Đáp án is reading cho hành động đang diễn ra. Câu đúng: Lan is reading a book now. (Lan đang đọc một cuốn sách bây giờ.)"],
  ["Tom is ___ tea.", ["makeing", "making", "make", "makes"], 1, "Đáp án making: bỏ e câm rồi thêm ing. Câu đúng: Tom is making tea. (Tom đang pha trà.)"],
  ["Anna is ___ in the pool.", ["swiming", "swim", "swimming", "swims"], 2, "Đáp án swimming: gấp đôi m. Câu đúng: Anna is swimming in the pool. (Anna đang bơi trong hồ.)"],
  ["Look! The baby ___.", ["smile", "smiles always", "smiled yesterday", "is smiling"], 3, "Đáp án is smiling vì hành động đang xảy ra lúc nói. Câu đúng: Look! The baby is smiling. (Nhìn kìa! Em bé đang mỉm cười.)"],
  ["We ___ Anna at seven tonight.", ["are meeting", "meet yesterday", "meets", "meeting"], 0, "Đáp án are meeting cho kế hoạch đã sắp xếp tối nay. Câu đúng: We are meeting Anna at seven tonight. (Tối nay chúng ta gặp Anna lúc bảy giờ.)"],
  ["Tom is always ___ his keys.", ["lose", "losing", "loses", "lost"], 1, "Đáp án losing trong cấu trúc phàn nàn always + tiếp diễn. Câu đúng: Tom is always losing his keys. (Tom cứ luôn làm mất chìa khóa.)"],
  ["I ___ the answer.", ["am knowing", "knowing", "know", "knows"], 2, "Đáp án know vì động từ trạng thái không dùng tiếp diễn. Câu đúng: I know the answer. (Tôi biết đáp án.)"],
  ["Prices ___ quickly.", ["rise yesterday", "rises", "rising", "are rising"], 3, "Đáp án are rising cho xu hướng đang thay đổi. Câu đúng: Prices are rising quickly. (Giá cả đang tăng nhanh.)"],
  ["Minh ___ Japanese this year.", ["is learning", "learns every year always", "learning", "learn"], 0, "Đáp án is learning cho việc đang diễn ra quanh hiện tại. Câu đúng: Minh is learning Japanese this year. (Năm nay Minh đang học tiếng Nhật.)"],
  ["___ you listening to me?", ["Is", "Are", "Do", "Does"], 1, "Đáp án Are đảo lên đầu câu hỏi tiếp diễn. Câu đúng: Are you listening to me? (Bạn có đang nghe tôi nói không?)"],
  ["David usually walks, but he ___ a bus now.", ["takes usually", "take", "is taking", "taking"], 2, "Đáp án is taking cho hành động tạm thời bây giờ. Câu đúng: David usually walks, but he is taking a bus now. (David thường đi bộ, nhưng bây giờ anh ấy đang đi xe buýt.)"],
  ["The weather is ___ colder.", ["get", "gets", "got", "getting"], 3, "Đáp án getting trong cụm thay đổi dần getting colder. Câu đúng: The weather is getting colder. (Thời tiết đang trở lạnh hơn.)"]
 ],
 fill: [
  ["Gõ dạng đúng: Lan (read) ___ a book now.", "is reading", "Đáp án: Lan is reading a book now. (Lan đang đọc một cuốn sách bây giờ.)"],
  ["Dịch: Ngày mai David bay đi Hà Nội. (kế hoạch đã sắp xếp)", "David is flying to Hanoi tomorrow.", "Đáp án: David is flying to Hanoi tomorrow. Tiếp diễn chỉ kế hoạch tương lai gần đã chốt."],
  ["Gõ dạng ing của lie.", "lying", "Đáp án: lying. Tận cùng ie đổi thành y rồi thêm ing."],
  ["Dịch: Tôi biết đáp án.", "I know the answer.", "Đáp án: I know the answer. Know là động từ trạng thái, dùng hiện tại đơn."]
 ],
 arrange: [
  ["Lan is reading a book now.", "Lan đang đọc một cuốn sách bây giờ."],
  ["We are meeting Anna tonight.", "Tối nay chúng ta gặp Anna."],
  ["The weather is getting colder today.", "Hôm nay thời tiết đang trở lạnh hơn."]
 ],
 tf: [
  ["The present continuous is formed with be + V-ing.", true, "Đúng. Công thức là am/is/are + động từ thêm ing."],
  ["We normally say: I am wanting a cup of tea.", false, "Sai. Want là động từ trạng thái: I want a cup of tea."],
  ["The present continuous can express a fixed future arrangement.", true, "Đúng. Ví dụ We are meeting Anna tonight."],
  ["Run becomes runing with one n.", false, "Sai. Run gấp đôi n thành running."]
 ]
},
7: {
 intro: "Hiện tại hoàn thành nối quá khứ với hiện tại: việc đã xảy ra nhưng kết quả, kinh nghiệm hoặc khoảng thời gian vẫn còn liên quan đến bây giờ. Công thức have/has + phân từ quá khứ (V3) đi kèm just, already, yet, ever, never, since và for. Điểm khó nhất là phân biệt với quá khứ đơn, vốn gắn với thời điểm quá khứ đã kết thúc.",
 sections: [
  ["1. Công thức have/has + V3", "I/you/we/they dùng have, he/she/it dùng has, theo sau là phân từ quá khứ như visited, gone, seen, written. Phủ định thêm not sau have/has, câu hỏi đảo have/has lên trước chủ ngữ. Không dùng did với hiện tại hoàn thành và không bỏ have/has.", [["Lan has visited Kyoto twice.", "Lan đã thăm Kyoto hai lần."], ["Minh has not finished his homework.", "Minh chưa làm xong bài tập về nhà."], ["Have you ever tried sushi?", "Bạn đã bao giờ thử sushi chưa?"]]],
  ["2. Kinh nghiệm tính đến hiện tại", "Dùng hiện tại hoàn thành để nói trải nghiệm trong đời tính đến nay, thường với ever, never, once, twice, many times, before. Không nêu thời điểm cụ thể đã qua; nếu nêu yesterday, last year phải chuyển sang quá khứ đơn. Been chỉ đã đi và trở về, gone chỉ đã đi và chưa về.", [["David has never flown in a plane.", "David chưa bao giờ đi máy bay."], ["Anna has been to Paris twice.", "Anna đã đến Paris hai lần."], ["Tom has gone to the bank.", "Tom đã đi ngân hàng và chưa về."]]],
  ["3. Kết quả hiện tại, just/already/yet", "Hiện tại hoàn thành nhấn mạnh kết quả còn thấy ở hiện tại như mất chìa khóa nên giờ không vào được. Just chỉ vừa mới xong, already chỉ đã xong sớm hơn dự kiến, yet dùng cuối câu phủ định và câu hỏi nghĩa chưa. Already thường đứng giữa have/has và V3, just cũng vậy.", [["Lan has just arrived home.", "Lan vừa mới về đến nhà."], ["Minh has already eaten lunch.", "Minh đã ăn trưa rồi."], ["Anna has not called yet.", "Anna chưa gọi điện."]]],
  ["4. Since và for: khoảng thời gian đến nay", "Since đi với mốc bắt đầu như since 2020, since Monday, since I was a child; for đi với khoảng thời gian như for three years, for a week. Cấu trúc này thường dùng với động từ trạng thái hoặc hành động kéo dài đến hiện tại. Hỏi thời lượng dùng How long have you...?", [["David has lived in Kyoto since 2022.", "David sống ở Kyoto từ năm 2022."], ["Lan has studied English for three years.", "Lan đã học tiếng Anh được ba năm."], ["How long have you known Minh?", "Bạn quen Minh được bao lâu rồi?"]]],
  ["5. Recently, lately, so far, up to now", "Recently, lately, so far, up to now, this week/month/year khi khoảng thời gian chưa kết thúc thường đi với hiện tại hoàn thành. This morning nếu buổi sáng đã qua có thể dùng quá khứ đơn, nếu vẫn đang buổi sáng dùng hoàn thành. Số lần tính đến nay cũng dùng hoàn thành.", [["Tom has read three books this month.", "Tháng này Tom đã đọc ba cuốn sách."], ["Minh has not seen Anna lately.", "Dạo này Minh không gặp Anna."], ["We have learned five units so far.", "Tính đến nay chúng ta đã học năm bài."]]],
  ["6. Phân biệt hiện tại hoàn thành và quá khứ đơn", "Quá khứ đơn gắn với thời điểm xác định đã kết thúc như yesterday, ago, last night, in 2019, và trả lời when. Hiện tại hoàn thành không nêu thời điểm cụ thể, nhấn mạnh kết quả hoặc kinh nghiệm đến nay. Cùng một việc có thể nói hai cách tùy trọng tâm: I have lost my key nhấn mạnh giờ vẫn mất, I lost it yesterday nêu lúc mất.", [["Lan has lost her keys.", "Lan đã làm mất chìa khóa và giờ vẫn chưa tìm thấy."], ["Lan lost her keys yesterday.", "Hôm qua Lan làm mất chìa khóa."], ["Minh visited Hanoi in 2019.", "Minh thăm Hà Nội vào năm 2019."]]]
 ],
 table: [["Dấu hiệu", "Vị trí / cách dùng", "Ví dụ"], ["just / already", "giữa have/has và V3", "has just arrived"], ["yet", "cuối câu phủ định/hỏi", "has not called yet"], ["ever / never", "trước V3", "Have you ever tried?"], ["since", "+ mốc thời gian", "since 2022"], ["for", "+ khoảng thời gian", "for three years"]],
 mistakes: [
  ["Lan has visited Kyoto yesterday.", "Lan visited Kyoto yesterday.", "Yesterday là thời điểm đã kết thúc nên dùng quá khứ đơn, không dùng hoàn thành."],
  ["Minh has went home.", "Minh has gone home.", "Sau has phải dùng phân từ quá khứ gone, không dùng went."],
  ["Anna has lived here since three years.", "Anna has lived here for three years.", "Khoảng thời gian three years đi với for; since đi với mốc bắt đầu."],
  ["David have finished his work.", "David has finished his work.", "Chủ ngữ số ít David đi với has, không dùng have."]
 ],
 quiz: [
  ["Lan ___ Kyoto twice.", ["has visited", "have visited", "visits yesterday", "visited ever"], 0, "Đáp án has visited cho kinh nghiệm đến nay. Câu đúng: Lan has visited Kyoto twice. (Lan đã thăm Kyoto hai lần.)"],
  ["Minh has not finished his homework ___.", ["already", "yet", "ever", "just now ago"], 1, "Đáp án yet cuối câu phủ định nghĩa chưa. Câu đúng: Minh has not finished his homework yet. (Minh chưa làm xong bài tập về nhà.)"],
  ["Have you ___ tried sushi?", ["never ago", "yet yesterday", "ever", "since"], 2, "Đáp án ever trong câu hỏi kinh nghiệm. Câu đúng: Have you ever tried sushi? (Bạn đã bao giờ thử sushi chưa?)"],
  ["David has lived in Kyoto ___ 2022.", ["for", "from ago", "until yesterday", "since"], 3, "Đáp án since với mốc bắt đầu 2022. Câu đúng: David has lived in Kyoto since 2022. (David sống ở Kyoto từ năm 2022.)"],
  ["Lan has studied English ___ three years.", ["for", "since", "from", "at"], 0, "Đáp án for với khoảng thời gian. Câu đúng: Lan has studied English for three years. (Lan đã học tiếng Anh được ba năm.)"],
  ["Anna has ___ arrived home.", ["yet", "just", "ever", "ago"], 1, "Đáp án just nghĩa vừa mới. Câu đúng: Anna has just arrived home. (Anna vừa mới về đến nhà.)"],
  ["Tom has ___ to the bank and is not here.", ["been", "go yesterday", "gone", "went"], 2, "Đáp án gone nghĩa đã đi chưa về. Câu đúng: Tom has gone to the bank. (Tom đã đi ngân hàng và chưa về.)"],
  ["Minh ___ Hanoi in 2019.", ["has visited", "have visited", "visits", "visited"], 3, "Đáp án visited vì in 2019 là thời điểm đã kết thúc. Câu đúng: Minh visited Hanoi in 2019. (Minh thăm Hà Nội vào năm 2019.)"],
  ["We have learned five units ___.", ["so far", "yesterday", "last week ago", "in 2019"], 0, "Đáp án so far nghĩa tính đến nay. Câu đúng: We have learned five units so far. (Tính đến nay chúng ta đã học năm bài.)"],
  ["Lan has ___ flown in a plane.", ["ever", "never", "yet", "ago"], 1, "Đáp án never nghĩa chưa bao giờ. Câu đúng: Lan has never flown in a plane. (Lan chưa bao giờ đi máy bay.)"],
  ["How long ___ you known Minh?", ["did", "does", "have", "are"], 2, "Đáp án have trong cấu trúc How long have you known...? Câu đúng: How long have you known Minh? (Bạn quen Minh được bao lâu rồi?)"],
  ["Minh has already ___ lunch.", ["eat", "ate", "eating", "eaten"], 3, "Đáp án eaten là phân từ quá khứ sau has. Câu đúng: Minh has already eaten lunch. (Minh đã ăn trưa rồi.)"]
 ],
 fill: [
  ["Gõ dạng đúng: Lan (visit) ___ Kyoto twice.", "has visited", "Đáp án: Lan has visited Kyoto twice. (Lan đã thăm Kyoto hai lần.)"],
  ["Dịch: Anna chưa gọi điện.", "Anna has not called yet.", "Đáp án: Anna has not called yet. Yet đứng cuối câu phủ định."],
  ["Gõ giới từ: David has lived here ___ 2022.", "since", "Đáp án: David has lived here since 2022. (David sống ở đây từ năm 2022.) Since + mốc thời gian."],
  ["Dịch: Hôm qua Lan làm mất chìa khóa.", "Lan lost her keys yesterday.", "Đáp án: Lan lost her keys yesterday. Yesterday bắt buộc quá khứ đơn."]
 ],
 arrange: [
  ["Lan has just arrived home safely.", "Lan vừa mới về đến nhà an toàn."],
  ["Minh has studied English for years.", "Minh đã học tiếng Anh nhiều năm."],
  ["Anna has never visited Paris before.", "Anna chưa bao giờ thăm Paris trước đây."]
 ],
 tf: [
  ["The present perfect is formed with have/has + past participle.", true, "Đúng. Công thức là have/has + V3."],
  ["We can say: Lan has visited Kyoto yesterday.", false, "Sai. Yesterday dùng quá khứ đơn: Lan visited Kyoto yesterday."],
  ["Since is followed by a starting point in time.", true, "Đúng. Since 2022, since Monday; for đi với khoảng thời gian."],
  ["Has gone means the person went and has already returned.", false, "Sai. Has gone là đã đi chưa về; has been là đã đi và đã trở về."]
 ]
},
8: {
 intro: "Quá khứ đơn diễn tả hành động, trạng thái đã xảy ra và kết thúc tại một thời điểm xác định trong quá khứ. Động từ có dạng quá khứ quy tắc thêm ed và nhiều động từ bất quy tắc phải học thuộc, còn phủ định và câu hỏi dùng did. Các mốc yesterday, ago, last week, in 2019 là dấu hiệu điển hình.",
 sections: [
  ["1. Cách dùng và dấu hiệu thời gian", "Dùng quá khứ đơn cho việc đã hoàn tất trong quá khứ, chuỗi hành động kể chuyện, và thói quen quá khứ đã chấm dứt. Mốc thời gian thường là yesterday, last night/week/year, two days ago, in 2019, when I was young. Không dùng thì này cho việc còn liên quan trực tiếp đến hiện tại như hiện tại hoàn thành.", [["David visited his parents last week.", "Tuần trước David thăm bố mẹ."], ["Lan moved to Kyoto two years ago.", "Lan chuyển đến Kyoto hai năm trước."], ["Minh was a student in 2019.", "Năm 2019 Minh là học sinh."]]],
  ["2. Động từ quy tắc thêm ed và chính tả", "Phần lớn động từ thêm ed; tận cùng e chỉ thêm d như lived, phụ âm + y đổi thành ied như studied, nguyên âm + y thêm ed như played. Động từ một âm tiết phụ âm-nguyên âm-phụ âm gấp đôi phụ âm cuối như stopped, planned. Cách phát âm ed có ba dạng /t/, /d/, /id/ tùy âm cuối.", [["Anna studied hard last night.", "Tối qua Anna học chăm chỉ."], ["Tom stopped at the red light.", "Tom dừng lại ở đèn đỏ."], ["Lan played tennis yesterday.", "Hôm qua Lan chơi quần vợt."]]],
  ["3. Động từ bất quy tắc thường gặp", "Nhiều động từ đổi dạng hoàn toàn: go/went, see/saw, buy/bought, think/thought, teach/taught, write/wrote, speak/spoke, take/took, eat/ate, give/gave. Một số giữ nguyên như cut, put, read (đọc là /red/). Cần học theo nhóm và dùng trong câu để nhớ lâu.", [["Minh bought a new phone yesterday.", "Hôm qua Minh mua một chiếc điện thoại mới."], ["Anna wrote a letter to Lan.", "Anna viết một lá thư cho Lan."], ["David took the bus to school.", "David đi xe buýt đến trường."]]],
  ["4. Was/were với be", "Be ở quá khứ là was với I/he/she/it và were với you/we/they, danh từ số nhiều. Phủ định was not/were not, câu hỏi đảo was/were lên trước chủ ngữ, không dùng did với be. There was dùng cho danh từ số ít, there were cho số nhiều trong quá khứ.", [["Lan was tired yesterday.", "Hôm qua Lan mệt."], ["They were not at home last night.", "Tối qua họ không ở nhà."], ["There were many people at the festival.", "Có nhiều người tại lễ hội."]]],
  ["5. Did trong phủ định và câu hỏi", "Phủ định dùng did not cộng động từ nguyên mẫu, câu hỏi đưa Did lên đầu và động từ chính bỏ dạng quá khứ. Trả lời ngắn Yes, I did hoặc No, she did not. Câu hỏi wh- đặt từ hỏi trước did như Where did you go, nhưng hỏi chủ ngữ thì không dùng did như Who called you?", [["Minh did not watch TV last night.", "Tối qua Minh không xem TV."], ["Did Anna call you yesterday?", "Hôm qua Anna có gọi cho bạn không?"], ["Where did David go last Sunday?", "Chủ nhật tuần trước David đi đâu?"]]],
  ["6. Chuỗi hành động và thói quen quá khứ", "Kể chuỗi hành động nối tiếp nhau đều dùng quá khứ đơn theo thứ tự thời gian. Thói quen quá khứ đã chấm dứt có thể dùng used to + nguyên mẫu hoặc would + nguyên mẫu cho hành động lặp lại, nhưng trạng thái quá khứ chỉ dùng used to. Phân biệt used to do với be used to doing nghĩa quen với việc gì.", [["Lan woke up, had breakfast and left home.", "Lan thức dậy, ăn sáng và rời nhà."], ["David used to live in Hue.", "Trước đây David từng sống ở Huế."], ["Minh would visit his grandmother every summer.", "Mỗi mùa hè Minh thường thăm bà."]]]
 ],
 table: [["Dạng", "Công thức", "Ví dụ"], ["Khẳng định", "S + V2/ed", "Lan visited Kyoto."], ["Phủ định", "S + did not + V", "Lan did not visit Kyoto."], ["Câu hỏi", "Did + S + V?", "Did Lan visit Kyoto?"], ["Be", "was / were", "Tom was tired."]],
 mistakes: [
  ["Minh did not went home.", "Minh did not go home.", "Sau did not, động từ trở về nguyên mẫu go."],
  ["Lan studyed hard last night.", "Lan studied hard last night.", "Phụ âm + y đổi thành ied: studied."],
  ["They was at home yesterday.", "They were at home yesterday.", "Chủ ngữ số nhiều they đi với were."],
  ["Anna buyed a new bag.", "Anna bought a new bag.", "Buy là động từ bất quy tắc, quá khứ là bought."]
 ],
 quiz: [
  ["David ___ his parents last week.", ["visited", "visits", "has visited yesterday", "visit"], 0, "Đáp án visited với mốc last week. Câu đúng: David visited his parents last week. (Tuần trước David thăm bố mẹ.)"],
  ["Anna ___ hard last night.", ["studyed", "studied", "studies", "study"], 1, "Đáp án studied: phụ âm + y đổi thành ied. Câu đúng: Anna studied hard last night. (Tối qua Anna học chăm chỉ.)"],
  ["Minh ___ a new phone yesterday.", ["buyed", "buys", "bought", "buying"], 2, "Đáp án bought là quá khứ bất quy tắc của buy. Câu đúng: Minh bought a new phone yesterday. (Hôm qua Minh mua một chiếc điện thoại mới.)"],
  ["They ___ at home last night.", ["was", "is", "are", "were"], 3, "Đáp án were với chủ ngữ số nhiều trong quá khứ. Câu đúng: They were at home last night. (Tối qua họ ở nhà.)"],
  ["Minh did not ___ TV last night.", ["watch", "watched", "watches", "watching"], 0, "Đáp án watch nguyên mẫu sau did not. Câu đúng: Minh did not watch TV last night. (Tối qua Minh không xem TV.)"],
  ["___ Anna call you yesterday?", ["Does", "Did", "Is", "Was call"], 1, "Đáp án Did mở đầu câu hỏi quá khứ đơn. Câu đúng: Did Anna call you yesterday? (Hôm qua Anna có gọi cho bạn không?)"],
  ["Lan moved to Kyoto two years ___.", ["since", "for", "ago", "yet"], 2, "Đáp án ago đi với khoảng thời gian trước hiện tại. Câu đúng: Lan moved to Kyoto two years ago. (Lan chuyển đến Kyoto hai năm trước.)"],
  ["Tom ___ at the red light.", ["stoped", "stops", "stop", "stopped"], 3, "Đáp án stopped gấp đôi p trước ed. Câu đúng: Tom stopped at the red light. (Tom dừng lại ở đèn đỏ.)"],
  ["Anna ___ a letter to Lan yesterday.", ["wrote", "write", "writes", "written"], 0, "Đáp án wrote là quá khứ của write. Câu đúng: Anna wrote a letter to Lan yesterday. (Hôm qua Anna viết thư cho Lan.)"],
  ["Where ___ David go last Sunday?", ["does", "did", "was", "is"], 1, "Đáp án did trong câu hỏi wh- quá khứ. Câu đúng: Where did David go last Sunday? (Chủ nhật tuần trước David đi đâu?)"],
  ["David ___ live in Hue, but now he lives in Kyoto.", ["use to", "uses to", "used to", "is used to"], 2, "Đáp án used to cho trạng thái quá khứ đã chấm dứt. Câu đúng: David used to live in Hue. (Trước đây David từng sống ở Huế.)"],
  ["There ___ many people at the festival.", ["was", "is", "are", "were"], 3, "Đáp án were vì many people số nhiều trong quá khứ. Câu đúng: There were many people at the festival. (Có nhiều người tại lễ hội.)"]
 ],
 fill: [
  ["Gõ dạng quá khứ của teach.", "taught", "Đáp án: taught. Ví dụ: Lan taught English yesterday. (Hôm qua Lan dạy tiếng Anh.)"],
  ["Dịch: Tối qua Minh không xem TV.", "Minh did not watch TV last night.", "Đáp án: Minh did not watch TV last night. Did not + nguyên mẫu."],
  ["Gõ dạng đúng: They (be) ___ tired yesterday.", "were", "Đáp án: They were tired yesterday. (Hôm qua họ mệt.)"],
  ["Dịch: Hôm qua Anna có gọi cho bạn không?", "Did Anna call you yesterday?", "Đáp án: Did Anna call you yesterday? Did đứng đầu câu hỏi."]
 ],
 arrange: [
  ["David visited his parents last week.", "Tuần trước David thăm bố mẹ."],
  ["Lan woke up and left home.", "Lan thức dậy và rời nhà."],
  ["Minh bought a new phone yesterday.", "Hôm qua Minh mua một chiếc điện thoại mới."]
 ],
 tf: [
  ["Last week and yesterday are typical past simple time markers.", true, "Đúng. Đây là mốc quá khứ xác định đã kết thúc."],
  ["After did not we use the past form, as in did not went.", false, "Sai. Sau did not dùng nguyên mẫu: did not go."],
  ["They were is correct, but they was is not.", true, "Đúng. Chủ ngữ số nhiều đi với were."],
  ["Buy becomes buyed in the past simple.", false, "Sai. Buy bất quy tắc, quá khứ là bought."]
 ]
}
,
9: {
 intro: "Quá khứ tiếp diễn diễn tả hành động đang diễn ra tại một thời điểm trong quá khứ, làm nền cho một hành động ngắn khác xen vào. Công thức was/were + V-ing giúp kể chuyện sinh động: việc dài đang diễn ra, việc ngắn cắt ngang dùng quá khứ đơn. Hai hành động dài song song trong quá khứ cũng dùng thì này với while.",
 sections: [
  ["1. Công thức was/were + V-ing", "I/he/she/it dùng was, you/we/they dùng were, theo sau là động từ thêm ing với cùng quy tắc chính tả như hiện tại tiếp diễn. Phủ định thêm not sau was/were, câu hỏi đảo was/were lên trước chủ ngữ. Không dùng did với cấu trúc này.", [["Lan was reading at nine last night.", "Lúc chín giờ tối qua Lan đang đọc sách."], ["Minh was not sleeping at midnight.", "Lúc nửa đêm Minh không đang ngủ."], ["Were you studying at eight yesterday?", "Lúc tám giờ hôm qua bạn có đang học không?"]]],
  ["2. Đang diễn ra tại một thời điểm quá khứ", "Dùng quá khứ tiếp diễn khi nhấn mạnh hành động đang tiến triển quanh một mốc giờ, ngày cụ thể trong quá khứ như at 7 p.m. yesterday, at this time last week. Hành động bắt đầu trước mốc đó và chưa kết thúc tại mốc đó. Nếu chỉ nêu việc đã hoàn tất, dùng quá khứ đơn.", [["David was driving home at six yesterday.", "Lúc sáu giờ hôm qua David đang lái xe về nhà."], ["At this time last week, Anna was flying to Tokyo.", "Giờ này tuần trước Anna đang bay đi Tokyo."], ["Tom was working all morning yesterday.", "Sáng hôm qua Tom làm việc suốt cả buổi sáng."]]],
  ["3. When và while: hành động dài bị cắt ngang", "Hành động dài đang diễn ra dùng quá khứ tiếp diễn, hành động ngắn xen vào dùng quá khứ đơn. While thường đứng trước mệnh đề tiếp diễn, when thường đứng trước mệnh đề quá khứ đơn ngắn. Trật tự hai mệnh đề có thể đổi, dấu phẩy dùng khi mệnh đề phụ đứng trước.", [["Lan was cooking when Minh called.", "Lan đang nấu ăn thì Minh gọi điện."], ["While Anna was walking home, it started to rain.", "Khi Anna đang đi bộ về nhà, trời bắt đầu mưa."], ["David was sleeping when the alarm rang.", "David đang ngủ thì chuông báo thức reo."]]],
  ["4. Hai hành động song song với while", "Hai hành động dài diễn ra cùng lúc trong quá khứ đều dùng quá khứ tiếp diễn, nối bằng while. Cấu trúc này thường gặp khi mô tả hai người làm hai việc khác nhau cùng thời điểm. Nếu cả hai đều là chuỗi việc ngắn nối tiếp, dùng quá khứ đơn.", [["While Lan was cooking, Minh was washing the dishes.", "Trong khi Lan nấu ăn, Minh rửa bát."], ["Anna was reading while Tom was watching TV.", "Anna đọc sách trong khi Tom xem TV."], ["While David was studying, his sister was playing piano.", "Trong khi David học, em gái anh ấy chơi piano."]]],
  ["5. Bối cảnh kể chuyện và always phàn nàn", "Quá khứ tiếp diễn dựng bối cảnh cho câu chuyện: trời đang mưa, mọi người đang chờ, rồi sự kiện chính xảy ra ở quá khứ đơn. Always, constantly với tiếp diễn quá khứ phàn nàn thói quen gây khó chịu trong quá khứ. Cách dùng này làm câu chuyện có chiều sâu thời gian.", [["The sun was shining and birds were singing.", "Mặt trời đang chiếu sáng và chim đang hót."], ["Everyone was waiting when the train arrived.", "Mọi người đang chờ khi tàu đến."], ["Tom was always forgetting his homework.", "Tom cứ luôn quên bài tập về nhà."]]],
  ["6. Phân biệt quá khứ đơn, tiếp diễn và động từ trạng thái", "Quá khứ đơn nêu việc hoàn tất hoặc chuỗi việc; tiếp diễn nhấn mạnh quá trình đang diễn ra tại mốc quá khứ. Động từ trạng thái như know, like, want, belong thường dùng quá khứ đơn, không dùng tiếp diễn. Một số động từ như think about, have dinner dùng tiếp diễn được vì chỉ hành động.", [["Lan read a book last night.", "Tối qua Lan đọc một cuốn sách và đã đọc xong."], ["Lan was reading a book at nine last night.", "Lúc chín giờ tối qua Lan đang đọc một cuốn sách."], ["Minh knew the answer yesterday.", "Hôm qua Minh biết đáp án."]]]
 ],
 table: [["Cấu trúc", "Ý nghĩa", "Ví dụ"], ["was/were + V-ing", "đang diễn ra trong quá khứ", "Lan was cooking."], ["while + tiếp diễn", "hành động dài làm nền", "While Lan was cooking, ..."], ["when + quá khứ đơn", "hành động ngắn xen vào", "... when Minh called."], ["while + tiếp diễn, tiếp diễn", "hai việc song song", "While Lan was cooking, Minh was washing."]],
 mistakes: [
  ["Lan was cook when Minh called.", "Lan was cooking when Minh called.", "Sau was phải dùng V-ing cooking."],
  ["They was studying at eight yesterday.", "They were studying at eight yesterday.", "Chủ ngữ số nhiều they đi với were."],
  ["While Anna walked home, it was starting to rain suddenly.", "While Anna was walking home, it started to rain.", "Việc dài đi bộ dùng tiếp diễn, việc ngắn trời mưa dùng quá khứ đơn."],
  ["Minh was knowing the answer.", "Minh knew the answer.", "Know là động từ trạng thái, dùng quá khứ đơn knew."]
 ],
 quiz: [
  ["Lan ___ at nine last night.", ["was reading", "reads", "read now", "is reading"], 0, "Đáp án was reading cho việc đang diễn ra lúc chín giờ tối qua. Câu đúng: Lan was reading at nine last night. (Lúc chín giờ tối qua Lan đang đọc sách.)"],
  ["Minh was not ___ at midnight.", ["sleep", "sleeping", "sleeps", "slept"], 1, "Đáp án sleeping sau was not. Câu đúng: Minh was not sleeping at midnight. (Lúc nửa đêm Minh không đang ngủ.)"],
  ["___ you studying at eight yesterday?", ["Was", "Did", "Were", "Are"], 2, "Đáp án Were với chủ ngữ you trong câu hỏi quá khứ tiếp diễn. Câu đúng: Were you studying at eight yesterday? (Lúc tám giờ hôm qua bạn có đang học không?)"],
  ["Lan was cooking when Minh ___.", ["calls", "is calling", "call", "called"], 3, "Đáp án called là hành động ngắn xen vào. Câu đúng: Lan was cooking when Minh called. (Lan đang nấu ăn thì Minh gọi điện.)"],
  ["While Anna ___ home, it started to rain.", ["was walking", "walks", "walk", "is walking"], 0, "Đáp án was walking cho hành động dài làm nền. Câu đúng: While Anna was walking home, it started to rain. (Khi Anna đang đi bộ về nhà, trời bắt đầu mưa.)"],
  ["While Lan was cooking, Minh ___ the dishes.", ["washes", "was washing", "wash", "is washing"], 1, "Đáp án was washing cho hai hành động song song. Câu đúng: While Lan was cooking, Minh was washing the dishes. (Trong khi Lan nấu ăn, Minh rửa bát.)"],
  ["Everyone was waiting when the train ___.", ["arrives", "is arriving", "arrived", "arrive"], 2, "Đáp án arrived là sự kiện chính xen vào bối cảnh chờ. Câu đúng: Everyone was waiting when the train arrived. (Mọi người đang chờ khi tàu đến.)"],
  ["Tom was always ___ his homework.", ["forget", "forgets", "forgot", "forgetting"], 3, "Đáp án forgetting trong cấu trúc phàn nàn quá khứ. Câu đúng: Tom was always forgetting his homework. (Tom cứ luôn quên bài tập về nhà.)"],
  ["At this time last week, Anna ___ to Tokyo.", ["was flying", "flies", "fly", "is flying"], 0, "Đáp án was flying tại mốc giờ này tuần trước. Câu đúng: At this time last week, Anna was flying to Tokyo. (Giờ này tuần trước Anna đang bay đi Tokyo.)"],
  ["Minh ___ the answer yesterday.", ["was knowing", "knew", "knows", "know"], 1, "Đáp án knew vì know là động từ trạng thái. Câu đúng: Minh knew the answer yesterday. (Hôm qua Minh biết đáp án.)"],
  ["The sun was shining and birds ___ singing.", ["was", "is", "were", "are"], 2, "Đáp án were với chủ ngữ số nhiều birds. Câu đúng: The sun was shining and birds were singing. (Mặt trời đang chiếu sáng và chim đang hót.)"],
  ["David was sleeping when the alarm ___.", ["rings", "ring", "is ringing", "rang"], 3, "Đáp án rang là hành động ngắn cắt ngang giấc ngủ. Câu đúng: David was sleeping when the alarm rang. (David đang ngủ thì chuông báo thức reo.)"]
 ],
 fill: [
  ["Gõ dạng đúng: Lan (cook) ___ when Minh called.", "was cooking", "Đáp án: Lan was cooking when Minh called. (Lan đang nấu ăn thì Minh gọi điện.)"],
  ["Dịch: Lúc sáu giờ hôm qua David đang lái xe về nhà.", "David was driving home at six yesterday.", "Đáp án: David was driving home at six yesterday. Mốc giờ quá khứ dùng tiếp diễn."],
  ["Gõ dạng đúng: They (study) ___ at eight yesterday.", "were studying", "Đáp án: They were studying at eight yesterday. (Lúc tám giờ hôm qua họ đang học.)"],
  ["Dịch: Trong khi Lan nấu ăn, Minh rửa bát.", "While Lan was cooking, Minh was washing the dishes.", "Đáp án: While Lan was cooking, Minh was washing the dishes. Hai việc song song cùng tiếp diễn."]
 ],
 arrange: [
  ["Lan was cooking when Minh called.", "Lan đang nấu ăn thì Minh gọi điện."],
  ["Everyone was waiting for the train.", "Mọi người đang chờ tàu."],
  ["Anna was reading while Tom slept.", "Anna đang đọc sách trong khi Tom ngủ."]
 ],
 tf: [
  ["The past continuous is formed with was/were + V-ing.", true, "Đúng. Công thức là was/were cộng động từ thêm ing."],
  ["In Lan was cooking when Minh called, called is the long background action.", false, "Sai. Cooking là hành động dài làm nền, called là hành động ngắn xen vào."],
  ["While can connect two long actions happening at the same time.", true, "Đúng. Ví dụ While Lan was cooking, Minh was washing the dishes."],
  ["We normally say: Minh was knowing the answer.", false, "Sai. Know là động từ trạng thái: Minh knew the answer."]
 ]
},
10: {
 intro: "Quá khứ hoàn thành diễn tả hành động đã hoàn tất trước một thời điểm hoặc một hành động khác trong quá khứ, tức quá khứ của quá khứ. Công thức had + phân từ quá khứ (V3) dùng cho mọi chủ ngữ, thường đi với before, after, by the time, already và just. Thì này giúp làm rõ thứ tự trước sau khi kể lại các sự kiện quá khứ.",
 sections: [
  ["1. Công thức had + V3 cho mọi chủ ngữ", "Mọi chủ ngữ đều dùng had cộng phân từ quá khứ; phủ định had not, viết tắt had not thành hadn't, câu hỏi đảo Had lên trước chủ ngữ. Không chia had theo số ít hay số nhiều. Sau had luôn là V3, không dùng dạng quá khứ đơn V2.", [["Lan had finished her homework before dinner.", "Lan đã làm xong bài tập trước bữa tối."], ["Minh had not seen Anna before that day.", "Minh chưa từng gặp Anna trước ngày hôm đó."], ["Had you eaten before the meeting?", "Bạn đã ăn trước cuộc họp chưa?"]]],
  ["2. Việc xảy ra trước một mốc quá khứ", "Dùng quá khứ hoàn thành cho việc hoàn tất trước một giờ, ngày hoặc sự kiện quá khứ khác, thường có by + mốc thời gian. Việc xảy ra sau dùng quá khứ đơn. Nếu thứ tự đã rõ bằng before/after và chỉ là chuỗi đơn giản, đôi khi quá khứ đơn cũng chấp nhận, nhưng hoàn thành nhấn mạnh rõ việc nào trước.", [["By seven, David had left home.", "Đến bảy giờ, David đã rời nhà rồi."], ["When Lan arrived, the film had started.", "Khi Lan đến, bộ phim đã bắt đầu rồi."], ["Minh had saved enough money by 2024.", "Đến năm 2024, Minh đã tiết kiệm đủ tiền."]]],
  ["3. Before, after, by the time, when", "Before thường đi với quá khứ đơn ở mệnh đề sau, hành động trước dùng hoàn thành; after thường đi với hoàn thành ở mệnh đề sau nó. By the time + quá khứ đơn, mệnh đề chính dùng hoàn thành để chỉ việc đã xong trước mốc đó. When có thể đi với cả hai tùy thứ tự muốn nhấn mạnh.", [["Anna had cleaned the room before Tom came.", "Anna đã dọn phòng trước khi Tom đến."], ["After Lan had eaten, she went for a walk.", "Sau khi ăn xong, Lan đi dạo."], ["By the time we arrived, everyone had left.", "Khi chúng tôi đến nơi, mọi người đã rời đi hết."]]],
  ["4. Nguyên nhân và kết quả trong quá khứ", "Quá khứ hoàn thành giải thích nguyên nhân xảy ra trước kết quả quá khứ, thường với because, so, therefore. Việc trước gây ra trạng thái ở mốc quá khứ sau. Cấu trúc này rất hữu ích khi kể lại lý do muộn, mệt, đói hoặc không làm được việc gì.", [["Minh was tired because he had worked all day.", "Minh mệt vì anh ấy đã làm việc cả ngày."], ["Lan could not enter because she had lost her key.", "Lan không vào được vì đã làm mất chìa khóa."], ["Tom was hungry because he had not eaten lunch.", "Tom đói vì anh ấy chưa ăn trưa."]]],
  ["5. Just, already, never, ever trong quá khứ hoàn thành", "Just, already, never đứng giữa had và V3; yet đứng cuối câu phủ định, ever dùng trong câu hỏi về kinh nghiệm trước một mốc quá khứ. Cách dùng tương tự hiện tại hoàn thành nhưng mốc tham chiếu là quá khứ thay vì hiện tại. Đây là dấu hiệu nhận biết quan trọng trong bài đọc.", [["David had just arrived when the meeting began.", "David vừa mới đến thì cuộc họp bắt đầu."], ["Anna had already booked the tickets.", "Anna đã đặt vé rồi."], ["Lan had never seen snow before that winter.", "Lan chưa từng thấy tuyết trước mùa đông đó."]]],
  ["6. Tường thuật, điều kiện loại 3 và phân biệt quá khứ đơn", "Trong câu tường thuật, hiện tại hoàn thành và quá khứ đơn thường lùi thành quá khứ hoàn thành. Điều kiện loại 3 dùng If + had + V3 để nói điều trái với quá khứ. Không lạm dụng hoàn thành cho mọi việc quá khứ; chỉ việc nào xảy ra trước mốc quá khứ còn lại mới cần thì này.", [["Minh said he had finished the report.", "Minh nói rằng anh ấy đã hoàn thành báo cáo."], ["If Lan had studied harder, she would have passed.", "Nếu Lan học chăm hơn, cô ấy đã đậu rồi."], ["Tom left after he had paid the bill.", "Tom rời đi sau khi đã thanh toán hóa đơn."]]]
 ],
 table: [["Thứ tự", "Thì dùng", "Ví dụ"], ["Việc trước", "had + V3", "The film had started."], ["Việc sau / mốc", "quá khứ đơn", "when Lan arrived."], ["Nguyên nhân trước", "had + V3", "because she had lost her key."], ["Điều kiện trái quá khứ", "If + had + V3", "If Lan had studied harder, ..."]],
 mistakes: [
  ["When Lan arrived, the film already started.", "When Lan arrived, the film had already started.", "Phim bắt đầu trước khi Lan đến nên dùng quá khứ hoàn thành had started."],
  ["Minh had went home before dinner.", "Minh had gone home before dinner.", "Sau had dùng phân từ quá khứ gone, không dùng went."],
  ["Anna had finished, she went out yesterday after.", "After Anna had finished, she went out.", "Mệnh đề after + hoàn thành đứng trước, mệnh đề chính quá khứ đơn theo sau."],
  ["David has left before I arrived yesterday.", "David had left before I arrived yesterday.", "Mốc tham chiếu là quá khứ arrived nên việc trước dùng had left, không dùng has left."]
 ],
 quiz: [
  ["When Lan arrived, the film ___ started.", ["had already", "has already", "already starts", "already start"], 0, "Đáp án had already started vì phim bắt đầu trước khi Lan đến. Câu đúng: When Lan arrived, the film had already started. (Khi Lan đến, bộ phim đã bắt đầu rồi.)"],
  ["Minh had ___ home before dinner.", ["went", "gone", "go", "goes"], 1, "Đáp án gone là phân từ quá khứ sau had. Câu đúng: Minh had gone home before dinner. (Minh đã về nhà trước bữa tối.)"],
  ["After Lan had eaten, she ___ for a walk.", ["goes", "go", "went", "gone"], 2, "Đáp án went là việc sau ở quá khứ đơn. Câu đúng: After Lan had eaten, she went for a walk. (Sau khi ăn xong, Lan đi dạo.)"],
  ["By the time we arrived, everyone ___.", ["leaves", "leave", "has left now", "had left"], 3, "Đáp án had left vì mọi người rời đi trước lúc chúng tôi đến. Câu đúng: By the time we arrived, everyone had left. (Khi chúng tôi đến nơi, mọi người đã rời đi hết.)"],
  ["Lan could not enter because she ___ her key.", ["had lost", "loses", "lose", "has lose"], 0, "Đáp án had lost là nguyên nhân xảy ra trước. Câu đúng: Lan could not enter because she had lost her key. (Lan không vào được vì đã làm mất chìa khóa.)"],
  ["David had just ___ when the meeting began.", ["arrive", "arrived", "arrives", "arriving"], 1, "Đáp án arrived là phân từ quá khứ sau had just. Câu đúng: David had just arrived when the meeting began. (David vừa mới đến thì cuộc họp bắt đầu.)"],
  ["Anna had never ___ snow before that winter.", ["see", "saw", "seen", "sees"], 2, "Đáp án seen là phân từ quá khứ của see. Câu đúng: Anna had never seen snow before that winter. (Anna chưa từng thấy tuyết trước mùa đông đó.)"],
  ["If Lan had studied harder, she ___ passed.", ["will have", "would", "would has", "would have"], 3, "Đáp án would have trong điều kiện loại 3. Câu đúng: If Lan had studied harder, she would have passed. (Nếu Lan học chăm hơn, cô ấy đã đậu rồi.)"],
  ["Minh said he ___ the report.", ["had finished", "finishes now", "finish", "has finish"], 0, "Đáp án had finished khi lùi thì trong tường thuật. Câu đúng: Minh said he had finished the report. (Minh nói rằng anh ấy đã hoàn thành báo cáo.)"],
  ["Tom was hungry because he ___ lunch.", ["does not eat", "had not eaten", "not eats", "has not eat"], 1, "Đáp án had not eaten là nguyên nhân trước trạng thái đói. Câu đúng: Tom was hungry because he had not eaten lunch. (Tom đói vì anh ấy chưa ăn trưa.)"],
  ["___ you eaten before the meeting?", ["Have yesterday", "Did had", "Had", "Has"], 2, "Đáp án Had đảo lên đầu câu hỏi quá khứ hoàn thành. Câu đúng: Had you eaten before the meeting? (Bạn đã ăn trước cuộc họp chưa?)"],
  ["By seven, David ___ home.", ["leaves", "leave", "has leave", "had left"], 3, "Đáp án had left với by + mốc quá khứ. Câu đúng: By seven, David had left home. (Đến bảy giờ, David đã rời nhà rồi.)"]
 ],
 fill: [
  ["Gõ dạng đúng: When Lan arrived, the film (start) ___ already.", "had already started", "Đáp án: When Lan arrived, the film had already started. (Khi Lan đến, bộ phim đã bắt đầu rồi.)"],
  ["Dịch: Sau khi ăn xong, Lan đi dạo.", "After Lan had eaten, she went for a walk.", "Đáp án: After Lan had eaten, she went for a walk. Việc trước hoàn thành, việc sau quá khứ đơn."],
  ["Gõ phân từ quá khứ của write.", "written", "Đáp án: written. Ví dụ: Anna had written the letter. (Anna đã viết lá thư.)"],
  ["Dịch: Minh mệt vì đã làm việc cả ngày.", "Minh was tired because he had worked all day.", "Đáp án: Minh was tired because he had worked all day. Nguyên nhân trước dùng quá khứ hoàn thành."]
 ],
 arrange: [
  ["The film had started before Lan arrived.", "Bộ phim đã bắt đầu trước khi Lan đến."],
  ["Minh had finished homework before dinner.", "Minh đã làm xong bài tập trước bữa tối."],
  ["Everyone had left by seven o'clock.", "Mọi người đã rời đi trước bảy giờ."]
 ],
 tf: [
  ["The past perfect is formed with had + past participle for all subjects.", true, "Đúng. Mọi chủ ngữ đều dùng had + V3."],
  ["In When Lan arrived, the film had started, Lan arrived first.", false, "Sai. Phim bắt đầu trước, Lan đến sau."],
  ["By the time often introduces the later past moment.", true, "Đúng. By the time + quá khứ đơn làm mốc, việc trước dùng had + V3."],
  ["We say: Minh had went home.", false, "Sai. Sau had dùng gone: Minh had gone home."]
 ]
}
};
const UNIT_DETAIL_B = {
11: {
 intro: "Tương lai đơn với will dùng để nói quyết định ngay lúc nói, lời hứa, lời đề nghị giúp đỡ và dự đoán không có căn cứ chắc chắn. Đây là cách nói tương lai phổ biến nhất trong giao tiếp hằng ngày. Động từ sau will luôn ở dạng nguyên mẫu không to.",
 sections: [
  ["1. Cấu trúc khẳng định", "Công thức: S + will + V nguyên mẫu. Will dùng cho mọi chủ ngữ I, you, he, she, we, they, thường rút gọn thành 'll trong văn nói. Sau will không chia động từ, không thêm s/es hay ed.", [["David will call you tonight.", "David sẽ gọi cho bạn tối nay."], ["Anna will be late tomorrow.", "Anna sẽ đến muộn ngày mai."], ["They will help us.", "Họ sẽ giúp chúng ta."]]],
  ["2. Phủ định và nghi vấn", "Phủ định: S + will not (won't) + V. Nghi vấn: Will + S + V? Trả lời ngắn: Yes, S will. / No, S won't. Câu hỏi Wh-: Wh- + will + S + V?", [["Minh will not come to class.", "Minh sẽ không đến lớp."], ["Will Lan join us tomorrow?", "Lan sẽ tham gia với chúng ta ngày mai chứ?"], ["When will Tom arrive?", "Khi nào Tom sẽ đến?"]]],
  ["3. Quyết định ngay lúc nói", "Khi người nói vừa quyết định tại thời điểm nói, không có kế hoạch từ trước, ta dùng will. Dấu hiệu thường là tình huống bất ngờ, điện thoại reo, ai đó cần giúp ngay.", [["The phone is ringing. I will answer it.", "Điện thoại đang reo. Tôi sẽ nghe máy."], ["It is cold. I will close the window.", "Trời lạnh. Tôi sẽ đóng cửa sổ."], ["I forgot my book. I will go back home.", "Tôi quên sách. Tôi sẽ quay về nhà."]]],
  ["4. Lời hứa, đề nghị và yêu cầu", "Will dùng cho lời hứa (I promise I will...), đề nghị giúp đỡ (I will carry it for you) và yêu cầu lịch sự (Will you please...?). Đây là chức năng giao tiếp rất quan trọng của will.", [["I promise I will study harder.", "Tôi hứa tôi sẽ học chăm hơn."], ["I will carry this bag for you.", "Tôi sẽ xách túi này giúp bạn."], ["Will you open the door, please?", "Bạn mở cửa giúp tôi được không?"]]],
  ["5. Dự đoán và sự thật tương lai", "Will dùng cho dự đoán dựa trên ý kiến cá nhân, thường đi với think, hope, probably, maybe, I am sure. Cũng dùng cho sự việc chắc chắn xảy ra trong tương lai như lịch trình tự nhiên, tuổi tác.", [["I think David will pass the exam.", "Tôi nghĩ David sẽ đậu kỳ thi."], ["It will probably rain tomorrow.", "Ngày mai có lẽ sẽ mưa."], ["Lan will be twenty next month.", "Tháng tới Lan sẽ tròn hai mươi tuổi."]]],
  ["6. Dấu hiệu nhận biết", "Các trạng từ tương lai: tomorrow, next week/month/year, soon, in the future, in + khoảng thời gian, tonight, later. Tuy nhiên dấu hiệu chỉ hỗ trợ, ý nghĩa quyết định/dự đoán mới là căn cứ chính.", [["We will meet again soon.", "Chúng ta sẽ sớm gặp lại."], ["Tom will travel to Hue next month.", "Tháng tới Tom sẽ đi Huế."], ["Anna will finish her work later.", "Anna sẽ hoàn thành công việc sau."]]]
 ],
 table: [["Dạng câu", "Cấu trúc", "Ví dụ"], ["Khẳng định", "S + will + V", "David will come."], ["Phủ định", "S + won't + V", "David won't come."], ["Nghi vấn", "Will + S + V?", "Will David come?"], ["Wh-question", "Wh- + will + S + V?", "When will David come?"]],
 mistakes: [["I will to go home tomorrow.", "I will go home tomorrow.", "Sau will dùng động từ nguyên mẫu không to."], ["She wills help us.", "She will help us.", "Will không chia theo chủ ngữ, không thêm s."], ["Will you helps me?", "Will you help me?", "Sau will trong câu hỏi vẫn là V nguyên mẫu."], ["I will not to be late.", "I will not be late.", "Phủ định won't/will not + V nguyên mẫu, không có to."]],
 quiz: [
  ["David ___ call you tonight.", ["will", "wills", "will to", "is will"], 0, "Sau chủ ngữ dùng will + V nguyên mẫu: David will call you tonight. (David sẽ gọi bạn tối nay.)"],
  ["I am thirsty. I ___ get some water.", ["gets", "will", "am get", "will to"], 1, "Quyết định ngay lúc nói dùng will: I will get some water. (Tôi sẽ lấy ít nước.)"],
  ["___ Lan come tomorrow?", ["Does will", "Is will", "Will", "Do will"], 2, "Câu hỏi tương lai đơn bắt đầu bằng Will: Will Lan come tomorrow? (Lan sẽ đến ngày mai chứ?)"],
  ["They ___ not be here next week.", ["are will", "does", "will to", "will"], 3, "Phủ định: will not + V: They will not be here next week. (Họ sẽ không ở đây tuần tới.)"],
  ["I promise I ___ help you.", ["will", "helps", "helping", "to will"], 0, "Lời hứa dùng will: I promise I will help you. (Tôi hứa sẽ giúp bạn.)"],
  ["Anna ___ twenty next year.", ["will is", "will to be", "is will be", "will be"], 3, "will + be: Anna will be twenty next year. (Năm tới Anna sẽ hai mươi tuổi.)"],
  ["When ___ Tom arrive?", ["does will", "will", "is will", "will to"], 1, "Wh- + will + S + V: When will Tom arrive? (Khi nào Tom sẽ đến?)"],
  ["It ___ probably rain tomorrow.", ["rain will", "will to", "will", "rains will"], 2, "Dự đoán dùng will: It will probably rain tomorrow. (Ngày mai có lẽ sẽ mưa.)"],
  ["We ___ meet again soon.", ["will to", "meets will", "is will", "will"], 3, "will + V nguyên mẫu: We will meet again soon. (Chúng ta sẽ sớm gặp lại.)"],
  ["___ you open the door, please?", ["Will", "Do will", "Are will", "Will to"], 0, "Yêu cầu lịch sự: Will you open the door, please? (Bạn mở cửa giúp tôi nhé?)"],
  ["Minh won't ___ to class today.", ["comes", "come", "to come", "coming"], 1, "Sau won't dùng V nguyên mẫu: Minh won't come to class today. (Minh sẽ không đến lớp hôm nay.)"],
  ["I think she ___ pass the exam.", ["pass will", "will to pass", "will pass", "passes will"], 2, "Dự đoán ý kiến: I think she will pass the exam. (Tôi nghĩ cô ấy sẽ đậu.)"]
 ],
 fill: [["Dịch: David sẽ giúp bạn ngày mai. (David / help you / tomorrow)", "David will help you tomorrow.", "will + help. David will help you tomorrow = David sẽ giúp bạn ngày mai."], ["Điền dạng đúng: Lan ___ (not come) tonight.", "will not come", "Phủ định will not come, cũng chấp nhận won't come. Lan will not come tonight = Lan sẽ không đến tối nay."], ["Dịch: Tôi hứa tôi sẽ học chăm hơn.", "I promise I will study harder.", "Lời hứa dùng will. I promise I will study harder = Tôi hứa tôi sẽ học chăm hơn."], ["Điền: ___ Tom arrive tomorrow? (Hỏi Tom có đến ngày mai không)", "Will", "Câu hỏi bắt đầu bằng Will. Will Tom arrive tomorrow? = Tom sẽ đến ngày mai chứ?"]],
 arrange: [["David will call Anna tonight.", "David sẽ gọi Anna tối nay."], ["I will help you tomorrow.", "Tôi sẽ giúp bạn ngày mai."], ["Will Lan come next week?", "Lan sẽ đến tuần tới chứ?"]],
 tf: [["We say: She will helps us.", false, "Sai. Sau will dùng V nguyên mẫu: She will help us."], ["Will is used for a decision made at the moment of speaking.", true, "Đúng. Ví dụ điện thoại reo: I will answer it."], ["The negative form of will is willn't.", false, "Sai. Dạng phủ định rút gọn là won't."], ["I think it will rain tomorrow is a prediction.", true, "Đúng. Đây là dự đoán dựa trên ý kiến cá nhân."]]
},
12: {
 intro: "Tương lai gần be going to dùng cho kế hoạch, ý định đã quyết định trước và dự đoán có dấu hiệu rõ ràng ở hiện tại. Khác với will là quyết định tức thì, going to cho thấy người nói đã nghĩ trước. Cấu trúc gồm be chia theo chủ ngữ + going to + động từ nguyên mẫu.",
 sections: [
  ["1. Cấu trúc khẳng định", "Công thức: S + am/is/are + going to + V nguyên mẫu. I am, he/she/it is, we/you/they are. Không bỏ be và không bỏ to trong văn viết chuẩn.", [["David is going to study English tonight.", "David sẽ học tiếng Anh tối nay (đã có kế hoạch)."], ["We are going to travel to Da Lat.", "Chúng tôi sắp đi du lịch Đà Lạt."], ["I am going to buy a new bike.", "Tôi sắp mua một chiếc xe đạp mới."]]],
  ["2. Phủ định và nghi vấn", "Phủ định thêm not sau be: S + be not + going to + V. Nghi vấn đưa be lên đầu: Be + S + going to + V? Trả lời ngắn Yes, S + be. / No, S + be not.", [["Lan is not going to come today.", "Lan sẽ không đến hôm nay."], ["Are you going to join us?", "Bạn có định tham gia với chúng tôi không?"], ["What is Tom going to do tomorrow?", "Ngày mai Tom định làm gì?"]]],
  ["3. Kế hoạch và ý định có trước", "Khi đã quyết định, đã chuẩn bị hoặc đã hẹn trước, dùng be going to. Dấu hiệu: đã mua vé, đã đặt lịch, đã nói với bạn bè về kế hoạch.", [["Anna has bought a ticket. She is going to fly to Hanoi.", "Anna đã mua vé. Cô ấy sắp bay ra Hà Nội."], ["Minh is going to learn Japanese next year.", "Minh định học tiếng Nhật năm tới."], ["They are going to get married in June.", "Họ sắp kết hôn vào tháng Sáu."]]],
  ["4. Dự đoán có bằng chứng hiện tại", "Khi nhìn thấy dấu hiệu rõ ràng sắp xảy ra, dùng be going to: mây đen kéo đến, người sắp ngã, xe chạy quá nhanh. Đây là điểm khác biệt quan trọng so với will.", [["Look at the clouds! It is going to rain.", "Nhìn mây kìa! Trời sắp mưa rồi."], ["Be careful! You are going to fall.", "Cẩn thận! Bạn sắp ngã đấy."], ["The baby is going to cry.", "Em bé sắp khóc rồi."]]],
  ["5. Phân biệt will và be going to", "Will: quyết định ngay lúc nói, hứa, đề nghị, dự đoán ý kiến. Going to: kế hoạch đã có, dự đoán có dấu hiệu. Trong nhiều câu cả hai đều đúng nhưng sắc thái khác nhau.", [["I will help you now. (vừa quyết định)", "Tôi sẽ giúp bạn ngay bây giờ."], ["I am going to help Lan tomorrow. (đã hẹn)", "Tôi định giúp Lan ngày mai."], ["I think David will win. (ý kiến)", "Tôi nghĩ David sẽ thắng."]]],
  ["6. Dấu hiệu và lưu ý", "Thường đi với tomorrow, next week, tonight, soon, in the future. Tránh dùng going to go quá nhiều lần liên tiếp, có thể thay bằng going to + địa điểm trong văn nói, nhưng văn viết nên giữ động từ chính rõ ràng.", [["We are going to meet at seven tonight.", "Chúng ta sẽ gặp lúc bảy giờ tối nay."], ["Tom is going to start a new job soon.", "Tom sắp bắt đầu công việc mới."], ["Lan is going to visit her parents next week.", "Tuần tới Lan định về thăm bố mẹ."]]]
 ],
 table: [["Chủ ngữ", "Be", "Ví dụ"], ["I", "am going to + V", "I am going to study."], ["He/She/It", "is going to + V", "She is going to study."], ["We/You/They", "are going to + V", "They are going to study."], ["Phủ định", "be not going to + V", "He is not going to study."]],
 mistakes: [["I going to study tonight.", "I am going to study tonight.", "Thiếu động từ be: I am going to..."], ["She is go to buy a car.", "She is going to buy a car.", "Phải là going to, không phải go to trong cấu trúc này."], ["They are going to studies English.", "They are going to study English.", "Sau going to dùng V nguyên mẫu."], ["Are you going to comes tomorrow?", "Are you going to come tomorrow?", "Sau going to không thêm s vào động từ."]],
 quiz: [
  ["David ___ going to study tonight.", ["is", "are", "am", "be"], 0, "David là ngôi thứ ba số ít nên dùng is: David is going to study tonight. (David định học tối nay.)"],
  ["We ___ going to travel tomorrow.", ["is", "are", "am", "be"], 1, "We đi với are: We are going to travel tomorrow. (Chúng tôi định đi du lịch ngày mai.)"],
  ["Look at the clouds! It ___ rain.", ["will to", "is go to", "is going to", "going to"], 2, "Dự đoán có dấu hiệu: It is going to rain. (Trời sắp mưa rồi.)"],
  ["Anna is going to ___ a new phone.", ["buys", "buying", "to buy", "buy"], 3, "Sau going to là V nguyên mẫu buy: Anna is going to buy a new phone. (Anna sắp mua điện thoại mới.)"],
  ["___ you going to join us?", ["Are", "Is", "Do", "Will to"], 0, "Câu hỏi đưa be lên đầu: Are you going to join us? (Bạn định tham gia chứ?)"],
  ["Minh is not going to ___ today.", ["comes", "come", "to come", "coming"], 1, "Sau going to dùng come: Minh is not going to come today. (Minh sẽ không đến hôm nay.)"],
  ["I ___ going to learn Japanese.", ["is", "are", "am", "be"], 2, "I đi với am: I am going to learn Japanese. (Tôi định học tiếng Nhật.)"],
  ["What ___ Lan going to do tomorrow?", ["are", "do", "will to", "is"], 3, "Lan số ít nên dùng is: What is Lan going to do tomorrow? (Ngày mai Lan định làm gì?)"],
  ["They ___ going to get married in June.", ["are", "is", "am", "be"], 0, "They đi với are: They are going to get married in June. (Họ sắp cưới tháng Sáu.)"],
  ["Be careful! You are going to ___.", ["falls", "fall", "to fall", "falling"], 1, "Sau going to là fall: You are going to fall. (Bạn sắp ngã đấy.)"],
  ["Tom has a ticket. He ___ fly to Hue.", ["will to", "going to", "is going to", "is go to"], 2, "Kế hoạch đã có vé: He is going to fly to Hue. (Anh ấy sắp bay đi Huế.)"],
  ["She ___ going to visit her parents.", ["are", "am", "be", "is"], 3, "She đi với is: She is going to visit her parents. (Cô ấy định thăm bố mẹ.)"]
 ],
 fill: [["Dịch: Lan định học tiếng Anh tối nay.", "Lan is going to study English tonight.", "Lan is going to study English tonight = Lan định học tiếng Anh tối nay."], ["Điền be: We ___ going to meet tomorrow.", "are", "We are going to meet tomorrow = Chúng ta sẽ gặp ngày mai."], ["Dịch: Nhìn mây kìa! Trời sắp mưa.", "Look at the clouds! It is going to rain.", "Dự đoán có dấu hiệu dùng is going to rain."], ["Điền: Tom is going to ___ (buy) a bike.", "buy", "Sau going to dùng nguyên mẫu buy. Tom is going to buy a bike = Tom sắp mua xe đạp."]],
 arrange: [["Anna is going to study tonight.", "Anna định học tối nay."], ["We are going to travel tomorrow.", "Chúng tôi định đi du lịch ngày mai."], ["It is going to rain soon.", "Trời sắp mưa rồi."]],
 tf: [["Be going to is used for plans made before speaking.", true, "Đúng. Đây là ý định/kế hoạch đã quyết định trước."], ["We say: I going to study tonight.", false, "Sai. Thiếu am: I am going to study tonight."], ["Look! He is going to fall shows evidence in the present.", true, "Đúng. Dấu hiệu hiện tại cho thấy việc sắp xảy ra."], ["After going to, we use V-ing.", false, "Sai. Sau going to dùng động từ nguyên mẫu."]]
},
13: {
 intro: "Hòa hợp chủ ngữ và động từ nghĩa là động từ phải khớp với chủ ngữ về số ít/số nhiều và ngôi. Đây là nền tảng để viết câu đúng ở hiện tại đơn và với động từ be. Lỗi thường gặp nhất là bị danh từ đứng gần đánh lừa, thay vì nhìn chủ ngữ thật.",
 sections: [
  ["1. Nguyên tắc cơ bản hiện tại đơn", "Chủ ngữ số ít ngôi thứ ba (he, she, it, một người/vật) thêm s/es vào động từ. Chủ ngữ I, you, we, they và danh từ số nhiều dùng động từ nguyên mẫu. Với be: I am, he/she/it is, we/you/they are.", [["David plays football every Sunday.", "David chơi bóng đá mỗi Chủ nhật."], ["They play football every Sunday.", "Họ chơi bóng đá mỗi Chủ nhật."], ["Lan is a teacher.", "Lan là giáo viên."]]],
  ["2. Chủ ngữ nối bằng and / or / nor", "Hai chủ ngữ nối bằng and thường là số nhiều nên động từ số nhiều, trừ khi chỉ một món ăn/khái niệm duy nhất. Với or/nor, động từ hòa hợp với chủ ngữ đứng gần nhất.", [["Minh and Lan are friends.", "Minh và Lan là bạn."], ["Either David or his friends are coming.", "Hoặc David hoặc bạn của cậu ấy sẽ đến."], ["Neither Anna nor Tom is here.", "Cả Anna lẫn Tom đều không ở đây."]]],
  ["3. Cụm giới từ và danh từ chen giữa", "Cụm như of..., in..., with..., together with... không làm thay đổi số của chủ ngữ chính. Hãy tìm danh từ đầu câu làm chủ ngữ thật, bỏ qua phần chen giữa.", [["The box of books is heavy.", "Hộp sách thì nặng."], ["The students in this class are hard-working.", "Học sinh trong lớp này chăm chỉ."], ["David, together with his friends, is coming.", "David cùng bạn bè sẽ đến."]]],
  ["4. Danh từ không đếm được và danh từ tập hợp", "Danh từ không đếm được (water, money, information, news) dùng động từ số ít. Danh từ tập hợp (team, family, class) thường số ít khi xem là một đơn vị, số nhiều khi nhấn mạnh từng thành viên, tùy Anh-Anh/Anh-Mỹ.", [["The news is good today.", "Tin tức hôm nay tốt."], ["Water boils at 100 degrees.", "Nước sôi ở 100 độ."], ["Our team is winning.", "Đội của chúng ta đang thắng."]]],
  ["5. Each, every, everyone, somebody", "Each, every, everyone, everybody, someone, nobody, everything đều xem là số ít và đi với động từ số ít. Đây là nhóm hay bị dùng sai thành số nhiều vì nghĩa tưởng như nhiều người.", [["Everyone likes Anna.", "Mọi người đều thích Anna."], ["Each student has a book.", "Mỗi học sinh có một quyển sách."], ["Somebody is at the door.", "Có ai đó ở cửa."]]],
  ["6. There is / there are và số lượng", "There is + danh từ số ít/không đếm được, there are + danh từ số nhiều. Với a number of + danh từ số nhiều dùng động từ số nhiều, the number of dùng số ít.", [["There is a book on the table.", "Có một quyển sách trên bàn."], ["There are many students here.", "Có nhiều học sinh ở đây."], ["A number of people are waiting.", "Một số người đang chờ."]]],
  ["7. Thời gian, tiền, khoảng cách và tựa đề", "Khoảng thời gian, số tiền, khoảng cách xem như một đơn vị nên dùng số ít: Ten dollars is enough. Tựa sách/phim dù số nhiều vẫn là một tác phẩm nên dùng số ít.", [["Five years is a long time.", "Năm năm là khoảng thời gian dài."], ["Ten dollars is enough.", "Mười đô la là đủ."], ["Two kilometers is not far.", "Hai ki-lô-mét không xa."]]]
 ],
 table: [["Chủ ngữ", "Động từ", "Ví dụ"], ["He/She/It + danh từ số ít", "V-s/es, is, has", "Lan has a cat."], ["I", "V nguyên mẫu, am, have", "I have a cat."], ["We/You/They + số nhiều", "V nguyên mẫu, are, have", "They have cats."], ["Everyone/Each", "số ít", "Everyone is happy."]],
 mistakes: [["The box of books are heavy.", "The box of books is heavy.", "Chủ ngữ thật là box số ít, không phải books."], ["Everyone are happy.", "Everyone is happy.", "Everyone xem là số ít."], ["David and Lan is friends.", "David and Lan are friends.", "Hai người nối bằng and là số nhiều."], ["There is many people here.", "There are many people here.", "Many people số nhiều nên dùng there are."]],
 quiz: [
  ["David ___ football every Sunday.", ["plays", "play", "playing", "to play"], 0, "David số ít nên plays: David plays football every Sunday. (David chơi bóng đá mỗi Chủ nhật.)"],
  ["They ___ English every day.", ["studies", "study", "studying", "is study"], 1, "They số nhiều nên study: They study English every day. (Họ học tiếng Anh mỗi ngày.)"],
  ["The box of books ___ heavy.", ["are", "be", "is", "were"], 2, "Chủ ngữ box số ít: The box of books is heavy. (Hộp sách nặng.)"],
  ["Everyone ___ Anna.", ["like", "are like", "liking", "likes"], 3, "Everyone số ít nên likes: Everyone likes Anna. (Mọi người thích Anna.)"],
  ["Minh and Lan ___ friends.", ["are", "is", "am", "be"], 0, "Hai người là số nhiều: Minh and Lan are friends. (Minh và Lan là bạn.)"],
  ["The news ___ good today.", ["are", "is", "be", "were"], 1, "News không đếm được, số ít: The news is good today. (Tin hôm nay tốt.)"],
  ["There ___ many students here.", ["is", "be", "are", "am"], 2, "Many students số nhiều: There are many students here. (Có nhiều học sinh ở đây.)"],
  ["Each student ___ a book.", ["have", "are have", "having", "has"], 3, "Each student số ít nên has: Each student has a book. (Mỗi học sinh có một sách.)"],
  ["Water ___ at 100 degrees.", ["boils", "boil", "boiling", "are boil"], 0, "Water số ít nên boils: Water boils at 100 degrees. (Nước sôi ở 100 độ.)"],
  ["Either David or his friends ___ coming.", ["is", "are", "am", "be"], 1, "Động từ theo chủ ngữ gần nhất friends: Either David or his friends are coming. (Hoặc David hoặc bạn cậu ấy sẽ đến.)"],
  ["Five years ___ a long time.", ["are", "be", "is", "were"], 2, "Khoảng thời gian xem là một đơn vị: Five years is a long time. (Năm năm là dài.)"],
  ["Lan ___ a teacher.", ["are", "am", "be", "is"], 3, "Lan số ít nên is: Lan is a teacher. (Lan là giáo viên.)"]
 ],
 fill: [["Điền: David ___ (play) tennis every week.", "plays", "David số ít nên plays. David plays tennis every week = David chơi tennis mỗi tuần."], ["Điền be: The students ___ hard-working.", "are", "Students số nhiều nên are. The students are hard-working = Học sinh chăm chỉ."], ["Điền: Everyone ___ (like) Tom.", "likes", "Everyone số ít nên likes. Everyone likes Tom = Mọi người thích Tom."], ["Điền: There ___ a cat under the table.", "is", "A cat số ít nên there is. There is a cat under the table = Có một con mèo dưới bàn."]],
 arrange: [["David plays football every Sunday.", "David chơi bóng đá mỗi Chủ nhật."], ["Everyone likes Anna very much.", "Mọi người rất thích Anna."], ["There are many books here.", "Có nhiều sách ở đây."]],
 tf: [["Everyone is happy is correct.", true, "Đúng. Everyone đi với động từ số ít."], ["The box of books are heavy is correct.", false, "Sai. Chủ ngữ box số ít nên is heavy."], ["Minh and Lan are friends is correct.", true, "Đúng. Chủ ngữ nối bằng and là số nhiều."], ["The news are good is correct.", false, "Sai. News dùng động từ số ít: The news is good."]]
},
14: {
 intro: "Khi nhiều tính từ cùng bổ nghĩa cho một danh từ, tiếng Anh có trật tự cố định thay vì xếp tùy ý như tiếng Việt. Nắm trật tự này giúp câu nghe tự nhiên, đặc biệt trong viết và thi. Tính từ luôn đứng trước danh từ và không thêm s số nhiều.",
 sections: [
  ["1. Trật tự tổng quát OSASCOMP", "Thứ tự chuẩn: Opinion (ý kiến) - Size (kích thước) - Age (tuổi) - Shape (hình dáng) - Color (màu) - Origin (nguồn gốc) - Material (chất liệu) - Purpose (mục đích) + Noun. Không cần dùng hết, chỉ giữ đúng thứ tự của những tính từ có mặt.", [["a beautiful small old house", "một ngôi nhà cũ nhỏ xinh đẹp"], ["a big red car", "một chiếc xe hơi đỏ lớn"], ["an interesting Vietnamese book", "một quyển sách Việt Nam thú vị"]]],
  ["2. Opinion đứng trước Size và Age", "Tính từ ý kiến như beautiful, lovely, terrible, nice đứng trước kích thước và tuổi. Ví dụ a lovely little girl, không nói a little lovely girl trong cách dùng chuẩn.", [["Lan has a lovely little cat.", "Lan có một con mèo nhỏ đáng yêu."], ["David bought a nice big bag.", "David mua một chiếc túi lớn đẹp."], ["It was a terrible old building.", "Đó là một tòa nhà cũ tồi tệ."]]],
  ["3. Size - Age - Shape", "Sau opinion là size (big, small, long), rồi age (old, new, young), rồi shape (round, square, thin). Ví dụ a small old round table: nhỏ - cũ - tròn.", [["Anna has a small round table.", "Anna có một chiếc bàn tròn nhỏ."], ["Tom lives in a big new house.", "Tom sống trong ngôi nhà mới lớn."], ["Minh drew a long thin line.", "Minh vẽ một đường dài mỏng."]]],
  ["4. Color - Origin - Material", "Màu sắc đứng trước nguồn gốc, nguồn gốc trước chất liệu: a red Vietnamese silk dress. Chất liệu như wooden, plastic, leather, silk đứng gần danh từ hơn màu và nguồn gốc.", [["Lan wears a red silk dress.", "Lan mặc váy lụa đỏ."], ["David has a brown leather bag.", "David có túi da nâu."], ["This is a Japanese wooden chair.", "Đây là ghế gỗ Nhật Bản."]]],
  ["5. Purpose và danh từ bổ nghĩa", "Tính từ/danh từ chỉ mục đích đứng sát danh từ chính nhất: a coffee cup, a swimming pool, a tennis shoe. Nhóm này thường tạo thành cụm cố định, không tách ra.", [["Anna drinks from a coffee cup.", "Anna uống bằng cốc cà phê."], ["We swim in a swimming pool.", "Chúng tôi bơi trong hồ bơi."], ["Tom bought new tennis shoes.", "Tom mua giày tennis mới."]]],
  ["6. Tính từ sau động từ liên kết (bổ ngữ chủ ngữ — SC)", "Sau be, look, feel, seem, become, tính từ đứng sau động từ làm bổ ngữ chủ ngữ (SC — Subject Complement) và bổ nghĩa cho chủ ngữ: She is beautiful. Khi hai tính từ cùng loại, nối bằng and: big and red.", [["Lan looks beautiful today.", "Hôm nay Lan trông xinh đẹp."], ["The house is big and old.", "Ngôi nhà lớn và cũ."], ["David feels happy and relaxed.", "David cảm thấy vui và thư giãn."]]]
 ],
 table: [["Thứ tự", "Loại", "Ví dụ"], ["1", "Opinion", "beautiful, lovely"], ["2-3", "Size - Age", "small, old"], ["4-5", "Shape - Color", "round, red"], ["6-8", "Origin - Material - Purpose", "Vietnamese, silk, coffee"]],
 mistakes: [["a red big car", "a big red car", "Size đứng trước Color: big red car."], ["a wooden small table", "a small wooden table", "Size đứng trước Material."], ["She has hairs long black.", "She has long black hair.", "Tính từ đứng trước danh từ, hair không đếm được."], ["a Vietnamese beautiful girl", "a beautiful Vietnamese girl", "Opinion đứng trước Origin."]],
 quiz: [
  ["Choose the correct phrase: a ___ car.", ["red big", "big red", "car big red", "big car red"], 1, "Size trước Color: a big red car. (một chiếc xe đỏ lớn)"],
  ["Lan has a ___ cat.", ["little lovely", "cat little lovely", "lovely little", "lovely cat little"], 2, "Opinion trước Size: a lovely little cat. (một con mèo nhỏ đáng yêu)"],
  ["David bought a ___ bag.", ["leather brown", "brown bag leather", "bag brown leather", "brown leather"], 3, "Color trước Material: a brown leather bag. (túi da nâu)"],
  ["Anna wears a ___ dress.", ["beautiful red silk", "red beautiful silk", "silk red beautiful", "beautiful silk red"], 0, "Opinion-Color-Material: a beautiful red silk dress. (váy lụa đỏ đẹp)"],
  ["This is a ___ house.", ["old big", "big old", "house big old", "big house old"], 1, "Size trước Age: a big old house. (ngôi nhà cũ lớn)"],
  ["Minh has ___ hair.", ["black long", "hair long black", "long black", "long hair black"], 2, "Size/độ dài trước Color: long black hair. (tóc đen dài)"],
  ["Tom lives in a ___ house.", ["Japanese small wooden", "wooden Japanese small", "small wooden Japanese", "small Japanese wooden"], 3, "Size-Origin-Material: a small Japanese wooden house. (ngôi nhà gỗ Nhật nhỏ)"],
  ["She is a ___ girl.", ["beautiful Vietnamese", "Vietnamese beautiful", "girl beautiful Vietnamese", "beautiful girl Vietnamese"], 0, "Opinion trước Origin: a beautiful Vietnamese girl. (cô gái Việt xinh đẹp)"],
  ["We need a ___ table.", ["round small", "small round", "table small round", "small table round"], 1, "Size trước Shape: a small round table. (bàn tròn nhỏ)"],
  ["Lan bought ___ shoes.", ["tennis new", "shoes tennis new", "new tennis", "new shoes tennis"], 2, "Age trước Purpose: new tennis shoes. (giày tennis mới)"],
  ["It is a ___ book.", ["Vietnamese interesting old", "old Vietnamese interesting", "interesting Vietnamese old", "interesting old Vietnamese"], 3, "Opinion-Age-Origin: an interesting old Vietnamese book. (sách Việt cũ thú vị)"],
  ["David has a ___ phone.", ["new black", "black new", "phone new black", "new phone black"], 0, "Age trước Color: a new black phone. (điện thoại đen mới)"]
 ],
 fill: [["Sắp xếp đúng: a (red / big) car", "big red", "Size trước Color: a big red car = xe đỏ lớn."], ["Sắp xếp đúng: a (silk / beautiful) dress", "beautiful silk", "Opinion trước Material: a beautiful silk dress = váy lụa đẹp."], ["Dịch cụm: một ngôi nhà cũ nhỏ xinh đẹp", "a beautiful small old house", "Opinion-Size-Age: beautiful small old house."], ["Sắp xếp đúng: (leather / brown) bag", "brown leather", "Color trước Material: brown leather bag = túi da nâu."]],
 arrange: [["Lan has a lovely little cat.", "Lan có một con mèo nhỏ đáng yêu."], ["David bought a big red car.", "David mua một chiếc xe đỏ lớn."], ["Anna wears a beautiful silk dress.", "Anna mặc một chiếc váy lụa đẹp."]],
 tf: [["We say a big red car, not a red big car.", true, "Đúng. Size đứng trước Color."], ["Opinion adjectives come after color adjectives.", false, "Sai. Opinion đứng đầu, trước Size và Color."], ["Material comes before origin.", false, "Sai. Origin đứng trước Material: Japanese wooden chair."], ["Adjectives go before the noun in English.", true, "Đúng. Ví dụ a beautiful house."]]
},
15: {
 intro: "Giới từ in, on, at, by, with, for là nhóm từ nhỏ nhưng quyết định độ tự nhiên của câu. Mỗi giới từ có logic riêng về thời gian, nơi chốn, phương tiện và mục đích. Học theo cụm cố định sẽ hiệu quả hơn học từng từ rời.",
 sections: [
  ["1. In/on/at chỉ thời gian", "At dùng cho giờ và thời điểm cụ thể: at 7 o'clock, at noon, at night. On dùng cho ngày và thứ: on Monday, on 5 May. In dùng cho tháng, năm, mùa, buổi và khoảng dài: in June, in 2026, in the morning.", [["David gets up at six.", "David thức dậy lúc sáu giờ."], ["Lan has class on Monday.", "Lan có lớp vào thứ Hai."], ["Anna was born in June.", "Anna sinh vào tháng Sáu."]]],
  ["2. In/on/at chỉ nơi chốn", "At là điểm cụ thể: at school, at the station, at home. On là bề mặt hoặc đường: on the table, on the wall, on the street. In là không gian bao quanh: in the room, in Hanoi, in Vietnam.", [["Minh is at school now.", "Minh đang ở trường."], ["The book is on the table.", "Quyển sách ở trên bàn."], ["Tom lives in Kyoto.", "Tom sống ở Kyoto."]]],
  ["3. Phương tiện và cách thức: by/with", "By + phương tiện không mạo từ: by bus, by train, by car, nhưng on foot là đi bộ. With chỉ công cụ hoặc người đi cùng: write with a pen, go with Lan. By cũng chỉ tác nhân trong câu bị động và hạn chót: by Friday.", [["David goes to work by train.", "David đi làm bằng tàu."], ["Lan writes with a blue pen.", "Lan viết bằng bút xanh."], ["Please finish it by Friday.", "Hãy hoàn thành trước thứ Sáu."]]],
  ["4. For: mục đích, người nhận, khoảng thời gian", "For chỉ mục đích (for studying), người hưởng lợi (a gift for Anna), khoảng thời gian kéo dài (for two years) và lý do. Phân biệt for + khoảng thời gian với since + mốc thời gian.", [["This gift is for Anna.", "Món quà này dành cho Anna."], ["David has lived here for two years.", "David đã sống ở đây hai năm."], ["We study English for our future.", "Chúng ta học tiếng Anh vì tương lai."]]],
  ["5. Cụm cố định với in/on/at", "Nhiều cụm phải học thuộc: in the morning/afternoon/evening nhưng at night; on time là đúng giờ, in time là kịp lúc; at home, at work, in bed, on holiday, on the phone, in a hurry.", [["Lan is on holiday this week.", "Tuần này Lan đang đi nghỉ."], ["David arrived on time.", "David đến đúng giờ."], ["Anna is in a hurry.", "Anna đang vội."]]],
  ["6. Giới từ sau tính từ và động từ", "Một số cụm cố định: good at, interested in, afraid of, different from, depend on, listen to, wait for, look at, look for, arrive in/at. Không dịch giới từ theo tiếng Việt từng chữ.", [["Minh is good at math.", "Minh giỏi toán."], ["Lan is interested in music.", "Lan thích âm nhạc."], ["We are waiting for Tom.", "Chúng tôi đang đợi Tom."]]],
  ["7. Lỗi dịch từng chữ cần tránh", "Không nói in Monday, at June, by foot, discuss about. Arrive in thành phố/quốc gia, arrive at điểm nhỏ như sân bay, nhà ga. Married to, not married with trong chuẩn hiện đại.", [["They arrived in Hanoi yesterday.", "Họ đến Hà Nội hôm qua."], ["She arrived at the station early.", "Cô ấy đến nhà ga sớm."], ["Anna is married to Tom.", "Anna kết hôn với Tom."]]]
 ],
 table: [["Giới từ", "Thời gian", "Nơi chốn"], ["at", "at 7, at night", "at school, at home"], ["on", "on Monday, on 5 May", "on the table, on the wall"], ["in", "in June, in 2026", "in the room, in Hanoi"], ["by/for", "by Friday, for two years", "by bus, for Anna"]],
 mistakes: [["David has class in Monday.", "David has class on Monday.", "Thứ trong tuần dùng on."], ["Lan goes to school by foot.", "Lan goes to school on foot.", "Đi bộ là on foot, không phải by foot."], ["Anna is good in English.", "Anna is good at English.", "Cụm cố định good at."], ["We arrived to Hanoi yesterday.", "We arrived in Hanoi yesterday.", "Arrive in + thành phố, arrive at + điểm nhỏ."]],
 quiz: [
  ["David gets up ___ six o'clock.", ["at", "on", "in", "by"], 0, "Giờ cụ thể dùng at: at six o'clock. (lúc sáu giờ)"],
  ["Lan has class ___ Monday.", ["at", "on", "in", "for"], 1, "Thứ dùng on: on Monday. (vào thứ Hai)"],
  ["Anna was born ___ June.", ["at", "on", "in", "by"], 2, "Tháng dùng in: in June. (vào tháng Sáu)"],
  ["The book is ___ the table.", ["at", "in", "for", "on"], 3, "Trên bề mặt dùng on: on the table. (trên bàn)"],
  ["Minh goes to work ___ train.", ["by", "with", "on foot", "for"], 0, "Phương tiện dùng by: by train. (bằng tàu)"],
  ["This gift is ___ Anna.", ["at", "for", "by", "on"], 1, "Người nhận dùng for: for Anna. (dành cho Anna)"],
  ["Tom lives ___ Kyoto.", ["at", "on", "in", "by"], 2, "Thành phố dùng in: in Kyoto. (ở Kyoto)"],
  ["Lan writes ___ a blue pen.", ["by", "for", "at", "with"], 3, "Công cụ dùng with: with a blue pen. (bằng bút xanh)"],
  ["We are waiting ___ Tom.", ["for", "at", "in", "by"], 0, "Wait for là đợi: waiting for Tom. (đang đợi Tom)"],
  ["Minh is good ___ math.", ["in", "at", "on", "for"], 1, "Good at là giỏi về: good at math. (giỏi toán)"],
  ["Please finish it ___ Friday.", ["in", "on", "by", "with"], 2, "Hạn chót dùng by: by Friday. (trước thứ Sáu)"],
  ["She goes to school ___ foot.", ["by", "with", "at", "on"], 3, "Đi bộ là on foot: She goes to school on foot. (Cô ấy đi bộ đến trường.)"]
 ],
 fill: [["Điền giới từ: David has class ___ Tuesday.", "on", "Thứ dùng on Tuesday = vào thứ Ba."], ["Điền giới từ: Anna lives ___ Vietnam.", "in", "Quốc gia dùng in Vietnam = ở Việt Nam."], ["Điền giới từ: Lan goes to work ___ bus.", "by", "Phương tiện by bus = bằng xe buýt."], ["Điền giới từ: Minh is interested ___ music.", "in", "Interested in music = thích âm nhạc."]],
 arrange: [["David gets up at six.", "David thức dậy lúc sáu giờ."], ["The book is on the table.", "Quyển sách ở trên bàn."], ["Lan goes to school by bus.", "Lan đi học bằng xe buýt."]],
 tf: [["We say on Monday and in June.", true, "Đúng. Thứ dùng on, tháng dùng in."], ["We say by foot for walking.", false, "Sai. Đi bộ là on foot."], ["At night is correct, but in the morning is also correct.", true, "Đúng. At night là ngoại lệ, buổi sáng dùng in the morning."], ["Good in English is the fixed phrase.", false, "Sai. Cụm đúng là good at English."]]
},
16: {
 intro: "Sau một số động từ ta dùng V-ing, sau một số khác dùng to V, và một số dùng được cả hai nhưng đổi nghĩa. Đây là phần cần học theo nhóm động từ và cụm cố định. Sau giới từ, động từ luôn chuyển thành V-ing.",
 sections: [
  ["1. Động từ theo sau là V-ing", "Enjoy, finish, avoid, mind, keep, practice, suggest, consider, imagine, miss, give up + V-ing. Nhóm này thường chỉ hoạt động đang diễn ra hoặc trải nghiệm.", [["David enjoys reading books.", "David thích đọc sách."], ["Lan finished doing her homework.", "Lan đã làm xong bài tập."], ["Anna avoids driving at night.", "Anna tránh lái xe ban đêm."]]],
  ["2. Động từ theo sau là to V", "Want, need, hope, decide, plan, promise, learn, agree, refuse, offer, expect, would like + to V. Nhóm này thường hướng tới mục tiêu hoặc việc chưa làm.", [["Minh wants to learn Japanese.", "Minh muốn học tiếng Nhật."], ["Lan decided to study abroad.", "Lan quyết định đi du học."], ["Tom hopes to pass the exam.", "Tom hy vọng đậu kỳ thi."]]],
  ["3. Cả hai không đổi nghĩa nhiều", "Like, love, hate, prefer, start, begin, continue có thể đi với V-ing hoặc to V với nghĩa gần như nhau. Tuy nhiên would like/would love/would hate bắt buộc dùng to V.", [["David likes playing football.", "David thích chơi bóng đá."], ["David likes to play football.", "David thích chơi bóng đá."], ["Anna would like to drink tea.", "Anna muốn uống trà."]]],
  ["4. Cả hai nhưng đổi nghĩa: stop, remember, forget", "Stop + V-ing là ngừng việc đang làm, stop + to V là dừng lại để làm việc khác. Remember/forget + V-ing là nhớ/quên việc đã làm, + to V là nhớ/quên việc phải làm.", [["Lan stopped smoking.", "Lan đã bỏ hút thuốc."], ["Lan stopped to smoke.", "Lan dừng lại để hút thuốc."], ["Remember to lock the door.", "Nhớ khóa cửa nhé."]]],
  ["5. Try, regret, mean đổi nghĩa", "Try + to V là cố gắng làm, try + V-ing là thử cách làm. Regret + V-ing là hối tiếc việc đã làm, regret + to V là tiếc phải thông báo. Mean + V-ing là có nghĩa là, mean + to V là định làm.", [["David tried to open the door.", "David cố mở cửa."], ["Try opening the window.", "Hãy thử mở cửa sổ xem."], ["I regret telling her the truth.", "Tôi hối tiếc vì đã nói sự thật với cô ấy."]]],
  ["6. Sau giới từ và cụm cố định dùng V-ing", "Sau in, on, at, of, about, for, without, before, after, động từ phải là V-ing. Cụm cố định: be good at, be interested in, look forward to, be used to, spend time, have difficulty + V-ing.", [["Anna is interested in learning English.", "Anna thích học tiếng Anh."], ["David is looking forward to seeing you.", "David mong được gặp bạn."], ["Lan left without saying goodbye.", "Lan rời đi mà không chào tạm biệt."]]],
  ["7. Động từ + tân ngữ + to V và make/let", "Tell/ask/want/need/expect + somebody + to V: I want you to help me. Nhưng make/let + somebody + V nguyên mẫu không to: Let me go, She made me cry.", [["David asked Lan to help him.", "David nhờ Lan giúp mình."], ["Please let me go.", "Hãy để tôi đi."], ["The story made Anna cry.", "Câu chuyện khiến Anna khóc."]]]
 ],
 table: [["Nhóm", "Cấu trúc", "Ví dụ động từ"], ["V-ing", "enjoy/finish/avoid + V-ing", "enjoy reading"], ["To V", "want/decide/hope + to V", "want to learn"], ["Đổi nghĩa", "stop/remember/try", "stop smoking / stop to smoke"], ["Sau giới từ", "prep + V-ing", "interested in learning"]],
 mistakes: [["David enjoys to read books.", "David enjoys reading books.", "Enjoy đi với V-ing."], ["Lan wants learning English.", "Lan wants to learn English.", "Want đi với to V."], ["Anna is interested in learn music.", "Anna is interested in learning music.", "Sau giới từ in dùng V-ing."], ["Please let me to go.", "Please let me go.", "Let + tân ngữ + V nguyên mẫu không to."]],
 quiz: [
  ["David enjoys ___ books.", ["reading", "to read", "read", "reads"], 0, "Enjoy + V-ing: enjoys reading books. (thích đọc sách)"],
  ["Lan wants ___ Japanese.", ["learning", "to learn", "learns", "learned"], 1, "Want + to V: wants to learn Japanese. (muốn học tiếng Nhật)"],
  ["Anna finished ___ her homework.", ["to do", "do", "doing", "does"], 2, "Finish + V-ing: finished doing her homework. (đã làm xong bài tập)"],
  ["Minh decided ___ abroad.", ["studying", "study", "studies", "to study"], 3, "Decide + to V: decided to study abroad. (quyết định du học)"],
  ["She is interested in ___ English.", ["learning", "to learn", "learn", "learns"], 0, "Sau giới từ in dùng V-ing: interested in learning English. (thích học tiếng Anh)"],
  ["Tom stopped ___ because it was bad for him.", ["to smoke", "smoking", "smoke", "smokes"], 1, "Stop + V-ing là bỏ thói quen: stopped smoking. (đã bỏ hút thuốc)"],
  ["Remember ___ the door before you leave.", ["locking", "lock", "to lock", "locks"], 2, "Remember + to V là nhớ việc phải làm: Remember to lock the door. (Nhớ khóa cửa.)"],
  ["I would like ___ tea.", ["drinking", "drink", "drinks", "to drink"], 3, "Would like + to V: would like to drink tea. (muốn uống trà)"],
  ["Lan avoids ___ at night.", ["driving", "to drive", "drive", "drives"], 0, "Avoid + V-ing: avoids driving at night. (tránh lái xe ban đêm)"],
  ["David asked Anna ___ him.", ["helping", "to help", "helps", "helped"], 1, "Ask somebody to V: asked Anna to help him. (nhờ Anna giúp)"],
  ["Please let me ___.", ["to go", "going", "go", "goes"], 2, "Let + tân ngữ + V nguyên mẫu: let me go. (để tôi đi)"],
  ["He left without ___ goodbye.", ["to say", "say", "says", "saying"], 3, "Sau without dùng V-ing: without saying goodbye. (mà không chào tạm biệt)"]
 ],
 fill: [["Điền dạng đúng: David enjoys ___ (read) books.", "reading", "Enjoy + V-ing: enjoys reading books = thích đọc sách."], ["Điền dạng đúng: Lan wants ___ (learn) English.", "to learn", "Want + to V: wants to learn English = muốn học tiếng Anh."], ["Điền dạng đúng: Anna is good at ___ (sing).", "singing", "Sau at dùng V-ing: good at singing = hát hay."], ["Điền dạng đúng: Remember ___ (lock) the door.", "to lock", "Nhớ việc phải làm: Remember to lock the door = Nhớ khóa cửa."]],
 arrange: [["David enjoys reading English books.", "David thích đọc sách tiếng Anh."], ["Lan wants to learn Japanese.", "Lan muốn học tiếng Nhật."], ["Anna is interested in music.", "Anna thích âm nhạc."]],
 tf: [["Enjoy is followed by V-ing.", true, "Đúng. Ví dụ enjoy reading."], ["Want is followed by V-ing.", false, "Sai. Want đi với to V: want to learn."], ["Stop smoking and stop to smoke have different meanings.", true, "Đúng. Bỏ hút thuốc khác với dừng lại để hút thuốc."], ["After a preposition, we use to V.", false, "Sai. Sau giới từ dùng V-ing."]]
},
17: {
 intro: "Cấu tạo từ giúp đoán nghĩa từ mới từ tiền tố, hậu tố và gốc từ quen thuộc. Tiền tố thường đổi nghĩa, hậu tố thường đổi loại từ. Đây là kỹ năng quan trọng để mở rộng vốn từ cho đọc hiểu và thi cử.",
 sections: [
  ["1. Tiền tố phủ định un-, in-, im-, dis-", "Un- (unhappy, unfair), in- (incorrect, invisible), im- trước m/p (impossible, impatient), dis- (disagree, disappear) tạo nghĩa trái ngược. Cần học theo từng từ vì không phải từ nào cũng dùng un-.", [["David was unhappy with the result.", "David không hài lòng với kết quả."], ["It is impossible to finish today.", "Không thể hoàn thành hôm nay."], ["Lan disagrees with Tom.", "Lan không đồng ý với Tom."]]],
  ["2. Tiền tố re-, pre-, mis-, over-, under-", "Re- là lại (rewrite, reread), pre- là trước (preview, prepare), mis- là sai (misunderstand, mistake), over- là quá (overcook), under- là dưới/thiếu (understand là ngoại lệ cần học thuộc, underestimate).", [["Please rewrite this sentence.", "Hãy viết lại câu này."], ["Anna misunderstood the question.", "Anna hiểu sai câu hỏi."], ["Do not overcook the rice.", "Đừng nấu cơm quá chín."]]],
  ["3. Hậu tố danh từ -er/-or, -tion, -ness, -ment", "-er/-or chỉ người làm nghề: teacher, actor, writer. -tion/-sion tạo danh từ trừu tượng: education, decision. -ness từ tính từ: happiness, kindness. -ment từ động từ: development, agreement.", [["Lan is a teacher.", "Lan là giáo viên."], ["Education is important.", "Giáo dục rất quan trọng."], ["David values kindness.", "David coi trọng lòng tốt."]]],
  ["4. Hậu tố tính từ -ful, -less, -able, -ous, -ive", "-ful là đầy/có: careful, useful, beautiful. -less là không có: careless, useless, homeless. -able là có thể: comfortable, readable. -ous/-ive: famous, dangerous, active, creative.", [["Be careful with the knife.", "Hãy cẩn thận với con dao."], ["This book is useful.", "Quyển sách này hữu ích."], ["Anna is a creative student.", "Anna là học sinh sáng tạo."]]],
  ["5. Hậu tố trạng từ -ly và động từ -ize/-ify", "Tính từ + -ly tạo trạng từ: quick thành quickly, careful thành carefully, happy thành happily. Một số từ kết thúc -ly vẫn là tính từ: friendly, lovely, lonely. -ize/-ify tạo động từ: organize, simplify.", [["David speaks English fluently.", "David nói tiếng Anh trôi chảy."], ["Lan is a friendly girl.", "Lan là cô gái thân thiện."], ["Please simplify the problem.", "Hãy đơn giản hóa vấn đề."]]],
  ["6. Từ ghép và chuyển loại", "Từ ghép: football, notebook, toothbrush, well-known, part-time. Chuyển loại giữ nguyên dạng: water (n/v), book (n/v), clean (adj/v). Ngữ cảnh quyết định loại từ.", [["Minh bought a new notebook.", "Minh mua một quyển vở mới."], ["Please book a table for two.", "Hãy đặt bàn cho hai người."], ["Lan works part-time.", "Lan làm việc bán thời gian."]]],
  ["7. Thay đổi chính tả khi thêm hậu tố", "Happy thành happiness/happily (y thành i), make thành making (bỏ e), big thành bigger (gấp đôi phụ âm), decide thành decision. Nhận biết các biến đổi này giúp viết đúng chính tả.", [["Happiness is important.", "Hạnh phúc rất quan trọng."], ["David is making a cake.", "David đang làm bánh."], ["This house is bigger.", "Ngôi nhà này lớn hơn."]]]
 ],
 table: [["Loại", "Tiền/hậu tố", "Ví dụ"], ["Phủ định", "un-, im-, dis-", "unhappy, impossible, disagree"], ["Danh từ", "-er, -tion, -ness", "teacher, education, kindness"], ["Tính từ", "-ful, -less, -able", "careful, careless, comfortable"], ["Trạng từ", "-ly", "quickly, carefully"]],
 mistakes: [["David is very happiness today.", "David is very happy today.", "Sau be cần tính từ happy, happiness là danh từ."], ["Lan speaks English fluent.", "Lan speaks English fluently.", "Bổ nghĩa cho động từ speaks cần trạng từ fluently."], ["This is a use book.", "This is a useful book.", "Trước danh từ cần tính từ useful."], ["Anna is a friend girl.", "Anna is a friendly girl.", "Friendly là tính từ, friend là danh từ."]],
 quiz: [
  ["The opposite of happy is ___.", ["unhappy", "happiness", "happily", "happyful"], 0, "Un- tạo nghĩa trái ngược: unhappy. (không vui)"],
  ["Lan is a ___. She teaches English.", ["teach", "teacher", "teachingly", "teachful"], 1, "-er chỉ người: teacher. (giáo viên)"],
  ["Please ___ this sentence again.", ["writeful", "writer", "rewrite", "writingly"], 2, "Re- là lại: rewrite. (viết lại)"],
  ["Be ___ with the glass.", ["care", "carelesser", "carefullyness", "careful"], 3, "Sau be dùng tính từ careful: Be careful. (Hãy cẩn thận.)"],
  ["David speaks English ___.", ["fluently", "fluent", "fluency", "fluentful"], 0, "Trạng từ bổ nghĩa cho speaks: fluently. (trôi chảy)"],
  ["It is ___ to finish in one minute.", ["possibleun", "impossible", "possibleness", "possibility"], 1, "Im- trước p: impossible. (không thể)"],
  ["___ is important for children.", ["Educate", "Educationally", "Education", "Educatorly"], 2, "Chủ ngữ là danh từ Education. (Giáo dục quan trọng với trẻ em.)"],
  ["This chair is very ___.", ["comfort", "comfortably", "comfortlesser", "comfortable"], 3, "Sau be dùng tính từ comfortable. (Chiếc ghế này rất thoải mái.)"],
  ["Anna is a ___ student. She has new ideas.", ["creative", "create", "creation", "creatively"], 0, "Trước danh từ student dùng tính từ creative. (học sinh sáng tạo)"],
  ["He ___ with me about the plan.", ["agreeun", "disagrees", "agreement", "agreeablely"], 1, "Dis- tạo trái nghĩa: disagrees. (không đồng ý)"],
  ["Minh bought a new ___.", ["notebook", "notebooking", "notebookly", "notebookful"], 2, "Từ ghép notebook là quyển vở. (Minh mua vở mới.)"],
  ["Lan is a ___ girl. Everyone likes her.", ["friend", "friendship", "friendlily", "friendly"], 3, "Friendly là tính từ thân thiện. (Lan là cô gái thân thiện.)"]
 ],
 fill: [["Thêm tiền tố phủ định: ___happy (không vui)", "unhappy", "Un- + happy = unhappy, không vui."], ["Tạo danh từ chỉ người: teach -> ___", "teacher", "Teach + -er = teacher, giáo viên."], ["Tạo trạng từ: careful -> ___", "carefully", "Careful + -ly = carefully, một cách cẩn thận."], ["Thêm tiền tố 'lại': ___write (viết lại)", "rewrite", "Re- + write = rewrite, viết lại."]],
 arrange: [["Lan is a friendly teacher.", "Lan là một giáo viên thân thiện."], ["David speaks English very fluently.", "David nói tiếng Anh rất trôi chảy."], ["Education is important for children.", "Giáo dục quan trọng đối với trẻ em."]],
 tf: [["Un- often makes the opposite meaning.", true, "Đúng. Ví dụ happy thành unhappy."], ["Friendly is an adverb because it ends in -ly.", false, "Sai. Friendly là tính từ."], ["Teacher is a noun formed with -er.", true, "Đúng. Teach thành teacher."], ["Careless means full of care.", false, "Sai. -less là không có, careless là bất cẩn."]]
},
18: {
 intro: "Liên từ nối từ, cụm từ và mệnh đề để câu văn mạch lạc thay vì các câu ngắn rời rạc. Cần phân biệt liên từ đẳng lập, liên từ phụ thuộc và trạng từ liên kết. Dấu phẩy và cấu trúc song song là hai điểm hay sai nhất.",
 sections: [
  ["1. Liên từ đẳng lập FANBOYS", "For, and, nor, but, or, yet, so nối hai thành phần ngang hàng. And thêm ý, but/yet trái ngược, or lựa chọn, so kết quả, for lý do trang trọng, nor phủ định tiếp nối.", [["David likes tea and coffee.", "David thích trà và cà phê."], ["Lan studied hard, so she passed.", "Lan học chăm nên cô ấy đậu."], ["Anna was tired, but she continued.", "Anna mệt nhưng cô ấy tiếp tục."]]],
  ["2. Because, since, as: lý do", "Because/since/as + mệnh đề chỉ lý do. Because of + danh từ/cụm danh từ/V-ing. Không dùng because...so trong cùng một câu chuẩn.", [["Minh stayed home because he was sick.", "Minh ở nhà vì bị ốm."], ["Because of the rain, we stayed home.", "Vì mưa, chúng tôi ở nhà."], ["Since you are here, let us start.", "Vì bạn đã ở đây, chúng ta bắt đầu nhé."]]],
  ["3. Although, though, even though: nhượng bộ", "Although/though/even though + mệnh đề chỉ sự trái ngược bất ngờ. Despite/in spite of + danh từ/V-ing. Không dùng although...but cùng lúc.", [["Although David was tired, he finished the work.", "Mặc dù mệt, David vẫn hoàn thành công việc."], ["Despite the rain, Lan went out.", "Mặc dù mưa, Lan vẫn đi ra ngoài."], ["Even though it was late, Anna kept studying.", "Mặc dù muộn, Anna vẫn tiếp tục học."]]],
  ["4. When, while, before, after, until, as soon as", "Liên từ thời gian nối hai hành động: when khi, while trong khi, before trước khi, after sau khi, until cho đến khi, as soon as ngay khi. Mệnh đề thời gian nói về tương lai dùng hiện tại đơn, không dùng will.", [["Call me when you arrive.", "Hãy gọi tôi khi bạn đến."], ["Lan was cooking while David was studying.", "Lan đang nấu ăn trong khi David đang học."], ["We will leave as soon as Tom comes.", "Chúng tôi sẽ đi ngay khi Tom đến."]]],
  ["5. If, unless, so that, in order to", "If là nếu, unless là trừ khi (if not). So that + mệnh đề chỉ mục đích, in order to/to + V chỉ mục đích rút gọn. Phân biệt so chỉ kết quả với so that chỉ mục đích.", [["If it rains, we will stay home.", "Nếu mưa, chúng tôi sẽ ở nhà."], ["Unless you hurry, you will be late.", "Trừ khi bạn nhanh lên, bạn sẽ muộn."], ["David studies hard so that he can pass.", "David học chăm để có thể đậu."]]],
  ["6. Both...and, either...or, neither...nor, not only...but also", "Cặp liên từ tương quan nối hai thành phần song song về loại từ. Động từ với either/neither hòa hợp với chủ ngữ gần nhất.", [["Both Lan and Anna are students.", "Cả Lan và Anna đều là học sinh."], ["Either David or Tom will come.", "Hoặc David hoặc Tom sẽ đến."], ["Neither Minh nor Lan is here.", "Cả Minh lẫn Lan đều không ở đây."]]],
  ["7. However, therefore, moreover, besides", "Đây là trạng từ liên kết, thường đứng đầu câu và theo sau là dấu phẩy, nối hai câu độc lập. Không dùng however như but để nối trực tiếp hai mệnh đề bằng dấu phẩy đơn thuần trong văn viết chuẩn.", [["David was tired. However, he finished the work.", "David mệt. Tuy nhiên, anh ấy hoàn thành công việc."], ["Lan studied hard. Therefore, she passed.", "Lan học chăm. Do đó, cô ấy đậu."], ["Anna is kind. Moreover, she is helpful.", "Anna tốt bụng. Hơn nữa, cô ấy hay giúp đỡ."]]]
 ],
 table: [["Nhóm", "Liên từ", "Ví dụ"], ["Thêm ý/kết quả", "and, so, moreover", "studied hard, so passed"], ["Trái ngược", "but, although, however", "tired, but continued"], ["Lý do/mục đích", "because, so that", "because he was sick"], ["Thời gian/điều kiện", "when, if, unless", "when you arrive"]],
 mistakes: [["Because David was tired, so he went home.", "Because David was tired, he went home.", "Không dùng because và so cùng lúc."], ["Although Lan was sick, but she went to school.", "Although Lan was sick, she went to school.", "Không dùng although và but cùng lúc."], ["Because of he was late, we waited.", "Because he was late, we waited.", "Because of đi với danh từ, because đi với mệnh đề."], ["Call me when you will arrive.", "Call me when you arrive.", "Mệnh đề thời gian tương lai dùng hiện tại đơn."]],
 quiz: [
  ["David was tired, ___ he finished the work.", ["but", "and so because", "because of", "unless"], 0, "Trái ngược dùng but: tired, but he finished. (mệt nhưng vẫn hoàn thành)"],
  ["Lan stayed home ___ she was sick.", ["because of", "because", "although", "so that"], 1, "Because + mệnh đề: because she was sick. (vì cô ấy ốm)"],
  ["___ the rain, we went out.", ["Because", "Although", "Despite", "So"], 2, "Despite + danh từ: Despite the rain. (Mặc dù mưa)"],
  ["Call me when you ___.", ["will arrive", "arrives", "arriving", "arrive"], 3, "Mệnh đề when dùng hiện tại đơn: when you arrive. (khi bạn đến)"],
  ["Minh studied hard, ___ he passed.", ["so", "but", "although", "unless"], 0, "Kết quả dùng so: studied hard, so he passed. (học chăm nên đậu)"],
  ["___ it rains, we will stay home.", ["Unless", "If", "Although", "Because of"], 1, "Điều kiện dùng If: If it rains. (Nếu mưa)"],
  ["Both Lan ___ Anna are students.", ["or", "nor", "and", "but"], 2, "Both...and: Both Lan and Anna. (Cả Lan và Anna)"],
  ["David studies hard ___ he can pass.", ["because of", "although", "unless", "so that"], 3, "Mục đích dùng so that: so that he can pass. (để có thể đậu)"],
  ["___ David was tired, he kept working.", ["Although", "Because of", "So", "Unless"], 0, "Nhượng bộ dùng Although + mệnh đề. (Mặc dù mệt, David vẫn làm việc.)"],
  ["Either Minh ___ Tom will come.", ["and", "or", "nor", "but also"], 1, "Either...or: Either Minh or Tom. (Hoặc Minh hoặc Tom)"],
  ["Anna was cooking ___ David was studying.", ["because of", "unless", "while", "so"], 2, "Hai hành động song song dùng while. (trong khi)"],
  ["___ you hurry, you will be late.", ["If", "Although", "Because", "Unless"], 3, "Unless là trừ khi: Unless you hurry. (Trừ khi bạn nhanh lên)"]
 ],
 fill: [["Điền liên từ: David was tired ___ he finished the work. (nhưng)", "but", "But chỉ trái ngược: tired but finished = mệt nhưng hoàn thành."], ["Điền: Lan stayed home because ___ was sick. (cô ấy)", "she", "Because + mệnh đề she was sick = vì cô ấy ốm."], ["Điền liên từ: ___ the rain, we stayed home. (Vì)", "Because of", "Because of + danh từ the rain = vì mưa."], ["Điền: Call me when you ___ (arrive).", "arrive", "Mệnh đề when dùng hiện tại đơn arrive = khi bạn đến."]],
 arrange: [["David was tired but he continued.", "David mệt nhưng anh ấy vẫn tiếp tục."], ["Lan stayed home because she was sick.", "Lan ở nhà vì cô ấy bị ốm."], ["Call me when you arrive home.", "Hãy gọi tôi khi bạn về nhà."]],
 tf: [["Because and so can be used together in one standard sentence.", false, "Sai. Chỉ dùng một trong hai."], ["Despite is followed by a noun or V-ing.", true, "Đúng. Ví dụ Despite the rain."], ["Although is followed by a clause.", true, "Đúng. Although + chủ ngữ + động từ."], ["When you will arrive is correct for future time.", false, "Sai. Dùng when you arrive."]]
},
19: {
 intro: "Động từ khuyết thiếu can, could, must, have to, should, may, might diễn tả khả năng, bắt buộc, khuyên bảo, xin phép và suy đoán. Sau modal luôn là động từ nguyên mẫu không to, trừ have to và ought to. Modal không chia theo chủ ngữ và không đi cùng nhau.",
 sections: [
  ["1. Can/could: khả năng và xin phép", "Can chỉ khả năng hiện tại và xin phép thân mật: I can swim, Can I go? Could là quá khứ của can về khả năng, và lịch sự hơn khi yêu cầu/xin phép: Could you help me?", [["David can speak English well.", "David có thể nói tiếng Anh tốt."], ["Lan could swim when she was five.", "Lan biết bơi khi năm tuổi."], ["Could you open the window, please?", "Bạn mở cửa sổ giúp tôi được không?"]]],
  ["2. Must và have to: bắt buộc", "Must thường là bắt buộc từ người nói/quy định mạnh, have to là bắt buộc do hoàn cảnh bên ngoài. Must not là cấm, do not have to là không cần thiết, hai nghĩa hoàn toàn khác nhau.", [["You must wear a seat belt.", "Bạn phải thắt dây an toàn."], ["Minh has to work on Sunday.", "Minh phải làm việc Chủ nhật."], ["You must not smoke here.", "Bạn không được hút thuốc ở đây."]]],
  ["3. Should/ought to: khuyên bảo", "Should + V dùng để khuyên, đề xuất điều nên làm, nhẹ hơn must. Phủ định should not/shouldn't, câu hỏi Should I...? khi hỏi ý kiến.", [["David should sleep earlier.", "David nên ngủ sớm hơn."], ["You should not eat too much sugar.", "Bạn không nên ăn quá nhiều đường."], ["Should Lan see a doctor?", "Lan có nên đi khám bác sĩ không?"]]],
  ["4. May/might: xin phép và khả năng xảy ra", "May xin phép trang trọng: May I come in? May/might chỉ khả năng có thể xảy ra, might thường ít chắc chắn hơn may. Cả hai đều không dùng cho khả năng thể chất như can.", [["May I come in?", "Tôi vào được không?"], ["It may rain tomorrow.", "Ngày mai có thể mưa."], ["Anna might be late today.", "Hôm nay Anna có thể đến muộn."]]],
  ["5. Suy đoán: must be, can't be, may/might be", "Must be là chắc chắn là, can't be là chắc chắn không phải, may/might/could be là có thể là. Dựa vào bằng chứng để chọn mức độ chắc chắn.", [["David is smiling. He must be happy.", "David đang cười. Anh ấy chắc hẳn vui."], ["That can't be Lan. She is in Hanoi.", "Đó không thể là Lan. Cô ấy ở Hà Nội."], ["Tom may be at home now.", "Tom có thể đang ở nhà."]]],
  ["6. Cấu trúc và dạng quá khứ", "Modal + V nguyên mẫu, phủ định modal + not + V, câu hỏi Modal + S + V? Quá khứ: could cho khả năng, had to cho bắt buộc, should have + V3 là lẽ ra nên làm nhưng đã không làm.", [["Lan had to leave early yesterday.", "Hôm qua Lan phải rời đi sớm."], ["David should have studied harder.", "David lẽ ra nên học chăm hơn."], ["Can Anna help us tomorrow?", "Ngày mai Anna có thể giúp chúng ta không?"]]],
  ["7. Phân biệt dễ nhầm", "Must not khác do not have to. Can khác may về xin phép trang trọng. Could you...? lịch sự hơn Can you...? Need to gần have to, need not là không cần.", [["You do not have to come early.", "Bạn không cần đến sớm."], ["You must not come late.", "Bạn không được đến muộn."], ["Minh needs to rest today.", "Hôm nay Minh cần nghỉ ngơi."]]]
 ],
 table: [["Modal", "Chức năng", "Ví dụ"], ["can/could", "khả năng, xin phép", "I can swim."], ["must/have to", "bắt buộc, cấm", "You must stop."], ["should", "khuyên bảo", "You should rest."], ["may/might", "xin phép, có thể", "It may rain."]],
 mistakes: [["David can to speak English.", "David can speak English.", "Sau can dùng V nguyên mẫu không to."], ["Lan musts study hard.", "Lan must study hard.", "Modal không thêm s theo chủ ngữ."], ["You must not come early. (nghĩa: không cần đến sớm)", "You do not have to come early.", "Must not là cấm, do not have to là không cần."], ["Anna should to sleep earlier.", "Anna should sleep earlier.", "Sau should không có to."]],
 quiz: [
  ["David ___ speak English well.", ["can", "cans", "can to", "is can"], 0, "Can + V nguyên mẫu: can speak. (có thể nói)"],
  ["___ you help me, please?", ["Can to", "Could", "Musts", "Should to"], 1, "Yêu cầu lịch sự dùng Could: Could you help me? (Bạn giúp tôi được không?)"],
  ["You ___ smoke here. It is forbidden.", ["do not have to", "should to", "must not", "may to"], 2, "Cấm dùng must not: You must not smoke here. (Bạn không được hút thuốc ở đây.)"],
  ["Lan ___ sleep earlier. She looks tired.", ["musts", "can to", "should to", "should"], 3, "Khuyên bảo dùng should: should sleep earlier. (nên ngủ sớm hơn)"],
  ["It ___ rain tomorrow. Take an umbrella.", ["may", "must to", "cans", "should to"], 0, "Khả năng xảy ra dùng may: It may rain tomorrow. (Ngày mai có thể mưa.)"],
  ["Minh ___ work on Sunday because of his job.", ["have to", "has to", "musts", "can to"], 1, "Minh số ít nên has to: has to work. (phải làm việc)"],
  ["That ___ be Lan. She is in Hanoi.", ["must", "should", "can't", "may to"], 2, "Chắc chắn không phải dùng can't be. (Đó không thể là Lan.)"],
  ["___ I come in, teacher?", ["Can to", "Musts", "Should to", "May"], 3, "Xin phép trang trọng dùng May I...? (Em vào được không ạ?)"],
  ["You ___ come early. It is not necessary.", ["do not have to", "must not", "can to", "should to"], 0, "Không cần thiết dùng do not have to. (Bạn không cần đến sớm.)"],
  ["Anna ___ swim when she was five.", ["can to", "could", "musts", "may to"], 1, "Khả năng quá khứ dùng could: could swim. (biết bơi)"],
  ["David is smiling. He ___ be happy.", ["can't", "should to", "must", "may to"], 2, "Suy đoán chắc chắn dùng must be. (Anh ấy chắc hẳn vui.)"],
  ["Lan had to ___ early yesterday.", ["leaves", "to leave", "leaving", "leave"], 3, "Had to + V nguyên mẫu leave. (phải rời đi sớm)"]
 ],
 fill: [["Điền modal: David ___ speak English. (có thể)", "can", "Can speak = có thể nói."], ["Điền modal khuyên bảo: You ___ sleep earlier.", "should", "Should sleep earlier = nên ngủ sớm hơn."], ["Điền: You must ___ smoke here. (cấm)", "not", "Must not smoke = không được hút thuốc."], ["Điền modal xin phép trang trọng: ___ I come in?", "May", "May I come in? = Tôi vào được không?"]],
 arrange: [["David can speak English well.", "David có thể nói tiếng Anh tốt."], ["Lan should sleep earlier tonight.", "Lan nên ngủ sớm hơn tối nay."], ["You must not smoke here.", "Bạn không được hút thuốc ở đây."]],
 tf: [["After can, we use the base verb without to.", true, "Đúng. Ví dụ can speak."], ["Must not means it is not necessary.", false, "Sai. Must not là cấm, do not have to là không cần."], ["Could you help me is more polite than Can you help me.", true, "Đúng. Could lịch sự hơn trong yêu cầu."], ["She musts study hard is correct.", false, "Sai. Modal không thêm s: She must study hard."]]
},
20: {
 intro: "Câu tường thuật phần 1 tập trung vào said/told và quy tắc lùi thì khi động từ tường thuật ở quá khứ. Ta thuật lại lời người khác mà không dùng dấu ngoặc kép. Ngoài lùi thì, cần đổi đại từ và trạng từ thời gian/nơi chốn cho phù hợp.",
 sections: [
  ["1. Said và told", "Said không có tân ngữ trực tiếp chỉ người nghe: He said (that)... Told bắt buộc có tân ngữ: He told me (that)... Không nói He told that... và không nói He said me...", [["David said that he was tired.", "David nói rằng anh ấy mệt."], ["Lan told me that she was busy.", "Lan nói với tôi rằng cô ấy bận."], ["Anna said she would come.", "Anna nói cô ấy sẽ đến."]]],
  ["2. Lùi thì hiện tại thành quá khứ", "Khi said/told ở quá khứ: am/is thành was, are thành were, V hiện tại đơn thành quá khứ đơn, hiện tại tiếp diễn thành quá khứ tiếp diễn, have/has + V3 thành had + V3.", [["Direct: I am busy. Reported: Lan said she was busy.", "Trực tiếp: Tôi bận. Gián tiếp: Lan nói cô ấy bận."], ["Direct: I like tea. Reported: David said he liked tea.", "Trực tiếp: Tôi thích trà. Gián tiếp: David nói anh ấy thích trà."], ["Direct: I have finished. Reported: Anna said she had finished.", "Trực tiếp: Tôi đã xong. Gián tiếp: Anna nói cô ấy đã xong."]]],
  ["3. Lùi will, can, may và quá khứ đơn", "Will thành would, can thành could, may thành might, must thường thành had to. Quá khứ đơn thường lùi thành quá khứ hoàn thành had + V3, nhất là khi cần rõ thứ tự thời gian.", [["Direct: I will help you. Reported: Tom said he would help me.", "Trực tiếp: Tôi sẽ giúp bạn. Gián tiếp: Tom nói anh ấy sẽ giúp tôi."], ["Direct: I can swim. Reported: Lan said she could swim.", "Trực tiếp: Tôi biết bơi. Gián tiếp: Lan nói cô ấy biết bơi."], ["Direct: I saw him. Reported: Minh said he had seen him.", "Trực tiếp: Tôi đã thấy anh ấy. Gián tiếp: Minh nói anh ấy đã thấy anh ta."]]],
  ["4. Đổi đại từ và tính từ sở hữu", "Đại từ đổi theo người thuật lại: I thành he/she, you thành I/me hoặc người nghe, my thành his/her, we thành they. Phải xét ngữ cảnh, không đổi máy móc.", [["Direct: I lost my key. Reported: David said he had lost his key.", "Trực tiếp: Tôi mất chìa khóa. Gián tiếp: David nói anh ấy đã mất chìa khóa."], ["Direct: I will call you. Reported: Lan told me she would call me.", "Trực tiếp: Tôi sẽ gọi bạn. Gián tiếp: Lan nói với tôi cô ấy sẽ gọi tôi."], ["Direct: We are ready. Reported: They said they were ready.", "Trực tiếp: Chúng tôi sẵn sàng. Gián tiếp: Họ nói họ sẵn sàng."]]],
  ["5. Đổi trạng từ thời gian và nơi chốn", "Now thành then, today thành that day, tomorrow thành the next day, yesterday thành the day before, here thành there, this thành that, ago thành before. Chỉ đổi khi thời điểm thuật lại khác lúc nói gốc.", [["Direct: I am busy today. Reported: Anna said she was busy that day.", "Trực tiếp: Hôm nay tôi bận. Gián tiếp: Anna nói hôm đó cô ấy bận."], ["Direct: I will come tomorrow. Reported: David said he would come the next day.", "Trực tiếp: Mai tôi sẽ đến. Gián tiếp: David nói hôm sau anh ấy sẽ đến."], ["Direct: I saw her yesterday. Reported: Tom said he had seen her the day before.", "Trực tiếp: Hôm qua tôi thấy cô ấy. Gián tiếp: Tom nói hôm trước anh ấy đã thấy cô ấy."]]],
  ["6. Khi không cần lùi thì", "Nếu động từ tường thuật ở hiện tại (says/tells) thì không lùi thì. Sự thật hiển nhiên, chân lý khoa học cũng thường giữ nguyên thì dù said ở quá khứ.", [["Lan says she is busy.", "Lan nói cô ấy bận."], ["The teacher said the Earth goes around the Sun.", "Giáo viên nói Trái Đất quay quanh Mặt Trời."], ["David says he will come tomorrow.", "David nói ngày mai anh ấy sẽ đến."]]]
 ],
 table: [["Trực tiếp", "Gián tiếp", "Ví dụ"], ["am/is, are", "was, were", "I am busy -> she was busy"], ["V hiện tại đơn", "V quá khứ đơn", "I like tea -> he liked tea"], ["will/can/may", "would/could/might", "I will come -> he would come"], ["today/tomorrow", "that day/the next day", "today -> that day"]],
 mistakes: [["Lan told that she was busy.", "Lan told me that she was busy.", "Told phải có tân ngữ chỉ người nghe."], ["David said me that he was tired.", "David said that he was tired.", "Said không đi trực tiếp với tân ngữ người."], ["Anna said she will come tomorrow. (thuật lại hôm sau)", "Anna said she would come the next day.", "Will lùi thành would, tomorrow thành the next day."], ["Minh said he is busy yesterday.", "Minh said he was busy that day.", "Is lùi thành was và đổi trạng từ thời gian."]],
 quiz: [
  ["Lan told ___ that she was busy.", ["me", "that me", "to that", "say"], 0, "Told + tân ngữ: told me that... (Lan nói với tôi rằng cô ấy bận.)"],
  ["David said that he ___ tired.", ["is", "was", "am", "be"], 1, "Is lùi thành was: he was tired. (anh ấy mệt)"],
  ["Direct: I will help you. Tom said he ___ help me.", ["will", "would to", "would", "wills"], 2, "Will lùi thành would: he would help me. (anh ấy sẽ giúp tôi)"],
  ["Direct: I like tea. Anna said she ___ tea.", ["likes", "like", "liking", "liked"], 3, "Hiện tại đơn lùi thành quá khứ liked. (cô ấy thích trà)"],
  ["Direct: I can swim. Lan said she ___ swim.", ["could", "can to", "cans", "could to"], 0, "Can lùi thành could: she could swim. (cô ấy biết bơi)"],
  ["Direct: I am busy today. Minh said he was busy ___.", ["today", "that day", "tomorrow", "now"], 1, "Today đổi thành that day. (hôm đó bận)"],
  ["Direct: I have finished. David said he ___ finished.", ["has", "have", "had", "having"], 2, "Have finished lùi thành had finished. (anh ấy đã xong)"],
  ["___ said that she would come.", ["Lan told", "Told Lan", "Say Lan", "Lan"], 3, "Said không cần tân ngữ: Lan said that... (Lan nói rằng cô ấy sẽ đến.)"],
  ["Direct: I will come tomorrow. Anna said she would come ___.", ["the next day", "tomorrow", "yesterday", "today"], 0, "Tomorrow đổi thành the next day. (hôm sau)"],
  ["Lan says she ___ busy now.", ["was", "is", "were", "be"], 1, "Says ở hiện tại nên không lùi thì: she is busy. (cô ấy bận)"],
  ["Direct: I lost my key. Tom said he had lost ___ key.", ["my", "your", "his", "her"], 2, "My của Tom đổi thành his. (chìa khóa của anh ấy)"],
  ["Direct: We are ready. They said they ___ ready.", ["are", "am", "is", "were"], 3, "Are lùi thành were: they were ready. (họ sẵn sàng)"]
 ],
 fill: [["Điền: Lan told ___ that she was busy. (tôi)", "me", "Told me that... = nói với tôi rằng..."], ["Lùi thì: David said he ___ (be) tired.", "was", "Is lùi thành was. David said he was tired = David nói anh ấy mệt."], ["Lùi thì: Anna said she ___ (will) come.", "would", "Will lùi thành would. Anna said she would come = Anna nói cô ấy sẽ đến."], ["Đổi trạng từ: today -> ___", "that day", "Today trong câu gián tiếp thành that day = hôm đó."]],
 arrange: [["Lan told me she was busy.", "Lan nói với tôi cô ấy bận."], ["David said he would come tomorrow.", "David nói anh ấy sẽ đến ngày mai."], ["Anna said she liked English very much.", "Anna nói cô ấy rất thích tiếng Anh."]],
 tf: [["Told must have an object like told me.", true, "Đúng. Told bắt buộc có tân ngữ chỉ người nghe."], ["We say: He said me that he was tired.", false, "Sai. Said không đi trực tiếp với me."], ["Will changes to would in reported speech after said.", true, "Đúng. Đây là quy tắc lùi thì."], ["Today stays today in all reported speech.", false, "Sai. Thường đổi thành that day khi thuật lại sau."]]
}
};
const UNIT_DETAIL_C = {
21: {
 intro: "Câu tường thuật phần 2 dùng để thuật lại câu hỏi và mệnh lệnh của người khác mà không giữ nguyên dấu hỏi hay dấu chấm than. Đây là dạng rất hay gặp khi kể lại cuộc hội thoại, phỏng vấn và trong các bài thi viết lại câu. Nắm chắc trật tự từ, lùi thì và động từ tường thuật sẽ giúp bạn tránh lỗi đảo ngữ phổ biến nhất.",
 sections: [
  ["Câu hỏi Yes/No: if / whether", "Với câu hỏi trả lời Yes/No, dùng asked + if/whether + chủ ngữ + động từ lùi thì, bỏ trợ động từ do/does/did và không đảo ngữ. Whether trang trọng hơn if và bắt buộc khi đi kèm or not hoặc đứng sau giới từ, trước to V. Dấu hiệu nhận biết là câu gốc bắt đầu bằng trợ động từ như Do, Are, Can, Will.", [["Tom asked if Lan was busy that day.","Tom hỏi liệu hôm đó Lan có bận không."],["Anna asked whether David could help her or not.","Anna hỏi liệu David có thể giúp cô ấy hay không."],["Minh asked if the train had left.","Minh hỏi liệu tàu đã rời đi chưa."]]],
  ["Câu hỏi Wh-: giữ từ để hỏi", "Với câu hỏi bắt đầu bằng what, where, when, why, who, how..., giữ nguyên từ để hỏi rồi đặt chủ ngữ + động từ lùi thì ngay sau, tuyệt đối không đảo trợ động từ lên trước chủ ngữ. Nếu who/what làm chủ ngữ thì trật tự giữ như câu khẳng định. Cần đổi đại từ và trạng từ thời gian, nơi chốn cho phù hợp ngữ cảnh thuật lại.", [["Lan asked where Minh lived.","Lan hỏi Minh sống ở đâu."],["David asked Anna why she had come late.","David hỏi Anna vì sao cô ấy đến muộn."],["Tom asked who had broken the window.","Tom hỏi ai đã làm vỡ cửa sổ."]]],
  ["Lùi thì và đổi trạng từ", "Khi động từ tường thuật ở quá khứ (asked), thì trong câu thuật lại thường lùi một bậc: hiện tại đơn thành quá khứ đơn, hiện tại tiếp diễn thành quá khứ tiếp diễn, hiện tại hoàn thành và quá khứ đơn thành quá khứ hoàn thành, will thành would, can thành could. Đồng thời today thành that day, tomorrow thành the next day, yesterday thành the day before, here thành there, this thành that. Nếu sự thật vẫn còn đúng hoặc động từ tường thuật ở hiện tại thì có thể không lùi thì.", [["She asked if I would come the next day.","Cô ấy hỏi liệu ngày hôm sau tôi có đến không."],["He asked where I had been the day before.","Anh ấy hỏi hôm trước tôi đã ở đâu."],["Anna asked if David was studying then.","Anna hỏi lúc đó David có đang học không."]]],
  ["Mệnh lệnh khẳng định: told/asked + O + to V", "Câu mệnh lệnh, yêu cầu, lời khuyên được thuật lại bằng told/asked/advised/ordered/reminded/warned + tân ngữ + to V. Told mang tính ra lệnh, asked lịch sự hơn, advised là khuyên, reminded là nhắc. Bắt buộc phải có tân ngữ chỉ người nhận lệnh, không nói told to V thiếu người.", [["The teacher told David to open his book.","Giáo viên bảo David mở sách ra."],["Lan asked Minh to wait for her.","Lan nhờ Minh đợi cô ấy."],["The doctor advised Anna to rest more.","Bác sĩ khuyên Anna nghỉ ngơi nhiều hơn."]]],
  ["Mệnh lệnh phủ định: told/asked + O + not to V", "Với mệnh lệnh Don't + V, dùng told/asked + tân ngữ + not to V, đặt not ngay trước to V. Không dùng do not to V hay to not V trong văn phong chuẩn của bài thi. Các động từ warn, remind cũng theo cùng cấu trúc này.", [["Tom told Lan not to touch the wire.","Tom bảo Lan không được chạm vào dây điện."],["Anna asked David not to be late again.","Anna nhờ David đừng đến muộn nữa."],["Minh reminded Lan not to forget her keys.","Minh nhắc Lan đừng quên chìa khóa."]]],
  ["Lời mời, đề nghị và các động từ đặc biệt", "Lời mời thường thuật lại bằng invited + O + to V, đề nghị giúp đỡ bằng offered + to V, hứa bằng promised + to V, từ chối bằng refused + to V. Câu Let's... thường thành suggested + V-ing hoặc suggested that + chủ ngữ + should V. Chọn đúng động từ tường thuật giúp câu thuật lại truyền đạt đúng thái độ, không chỉ đúng ngữ pháp.", [["Anna invited David to have dinner with her family.","Anna mời David ăn tối cùng gia đình cô ấy."],["Tom offered to carry the bag for Lan.","Tom đề nghị xách túi giúp Lan."],["Minh suggested going home early.","Minh đề nghị về nhà sớm."]]]
 ],
 table: [["Loại câu gốc","Cấu trúc tường thuật","Ví dụ"],["Yes/No question","asked + if/whether + S + V (lùi thì)","He asked if I was ready."],["Wh- question","asked + wh- + S + V (lùi thì)","She asked where I lived."],["Mệnh lệnh","told/asked + O + (not) to V","He told me not to go."]],
 mistakes: [
  ["Lan asked where did Minh live.","Lan asked where Minh lived.","Trong câu tường thuật không đảo ngữ, bỏ did và đưa động từ về quá khứ lived."],
  ["Tom asked if was Anna busy.","Tom asked if Anna was busy.","Sau if phải là chủ ngữ + động từ theo trật tự câu khẳng định."],
  ["The teacher told to David open the book.","The teacher told David to open the book.","Cấu trúc là told + tân ngữ + to V, không có to trước tân ngữ."],
  ["She told me do not to make noise.","She told me not to make noise.","Mệnh lệnh phủ định dùng not to V, bỏ do."]
 ],
 quiz: [
  ["Lan asked me ___ I liked coffee.", ["if","what","where","why"], 0, "Câu hỏi Yes/No dùng if. Câu đúng: Lan asked me if I liked coffee. (Lan hỏi tôi có thích cà phê không.)"],
  ["Tom asked Anna where ___ .", ["did she live","she lived","does she live","she live"], 1, "Không đảo ngữ và lùi thì: where she lived. (Tom hỏi Anna sống ở đâu.)"],
  ["The teacher told David ___ his homework.", ["do","doing","to do","did"], 2, "told + O + to V: told David to do his homework. (Giáo viên bảo David làm bài tập.)"],
  ["Anna asked ___ David could come or not.", ["if","that","what","whether"], 3, "Trước or not bắt buộc dùng whether: whether David could come or not. (Anna hỏi David có đến được hay không.)"],
  ["Minh asked Lan why ___ late.", ["was she","she is","did she","she was"], 3, "why + S + V lùi thì: why she was late. (Minh hỏi vì sao Lan đến muộn.)"],
  ["She told me ___ touch the painting.", ["not to","to not","do not","not"], 0, "Mệnh lệnh phủ định: not to touch. (Cô ấy bảo tôi không chạm vào bức tranh.)"],
  ["He asked if I ___ the next day.", ["will come","would come","come","comes"], 1, "will lùi thành would: if I would come the next day. (Anh ấy hỏi hôm sau tôi có đến không.)"],
  ["Lan invited Minh ___ to her party.", ["come","coming","to come","came"], 2, "invited + O + to V: invited Minh to come. (Lan mời Minh đến bữa tiệc.)"],
  ["Tom asked who ___ the door.", ["did open","open","opens","had opened"], 3, "who làm chủ ngữ, lùi thì thành had opened. (Tom hỏi ai đã mở cửa.)"],
  ["Anna asked David ___ for her.", ["to wait","wait","waiting","waited"], 0, "asked + O + to V: asked David to wait. (Anna nhờ David đợi cô ấy.)"],
  ["He asked where I had been ___ .", ["tomorrow","the day before","yesterday ago","next day"], 1, "yesterday đổi thành the day before. (Anh ấy hỏi hôm trước tôi ở đâu.)"],
  ["Minh suggested ___ early.", ["to go","go","going","went"], 2, "suggested + V-ing: suggested going early. (Minh đề nghị đi sớm.)"]
 ],
 fill: [
  ["Viết lại: Lan asked, 'Are you busy, David?' → Lan asked David if ___ busy. (điền he was / was he)", "he was", "Không đảo ngữ: Lan asked David if he was busy. (Lan hỏi David có bận không.)"],
  ["Điền dạng đúng: The doctor advised Anna ___ (rest) more.", "to rest", "advised + O + to V: advised Anna to rest more. (Bác sĩ khuyên Anna nghỉ nhiều hơn.)"],
  ["Điền từ: Tom asked ___ Minh lived. (where / did where)", "where", "Giữ từ để hỏi where, sau đó S + V: where Minh lived. (Tom hỏi Minh sống ở đâu.)"],
  ["Viết lại phủ định: 'Do not be late,' she told me. → She told me ___ be late.", "not to", "not to be late. (Cô ấy bảo tôi đừng đến muộn.)"]
 ],
 arrange: [
  ["Lan asked where Minh lived.","Lan hỏi Minh sống ở đâu."],
  ["Tom told Anna not to go.","Tom bảo Anna đừng đi."],
  ["She asked if David was ready.","Cô ấy hỏi David đã sẵn sàng chưa."]
 ],
 tf: [
  ["In reported questions, we do not invert the subject and verb.", true, "Đúng: câu hỏi tường thuật dùng trật tự S + V, không đảo ngữ."],
  ["We say: He asked if was I ready.", false, "Sai: phải là He asked if I was ready."],
  ["Whether is required before 'or not' in reported questions.", true, "Đúng: whether ... or not là cấu trúc chuẩn, không dùng if ... or not ngay sau if."],
  ["The structure is told to someone to do something.", false, "Sai: told someone to do something, không có to trước tân ngữ."]
 ]
},
22: {
 intro: "Câu bị động nhấn mạnh đối tượng chịu tác động thay vì người thực hiện hành động, rất phổ biến trong văn viết, tin tức và mô tả quy trình. Công thức cốt lõi là be + quá khứ phân từ (V3/ed), trong đó be chia theo thì của câu chủ động. Biết khi nào dùng bị động và khi nào bỏ by + tác nhân sẽ giúp câu văn tự nhiên, đúng trọng tâm.",
 sections: [
  ["Nguyên tắc chuyển đổi cơ bản", "Tân ngữ của câu chủ động trở thành chủ ngữ câu bị động, động từ đổi thành be + V3, chủ ngữ cũ thành by + tân ngữ nếu cần nêu. Chỉ động từ có tân ngữ (ngoại động từ) mới chuyển bị động được. Thì của câu giữ nguyên, chỉ hình thức của be thay đổi theo thì và chủ ngữ mới.", [["Lan wrote this letter. → This letter was written by Lan.","Lan viết lá thư này. → Lá thư này được viết bởi Lan."],["Tom cleans the room every day. → The room is cleaned every day.","Tom dọn phòng mỗi ngày. → Phòng được dọn mỗi ngày."]]],
  ["Bị động hiện tại và quá khứ đơn", "Hiện tại đơn: am/is/are + V3; quá khứ đơn: was/were + V3. Đây là hai dạng gặp nhiều nhất khi mô tả sự thật, lịch trình và sự kiện đã qua. Trạng từ tần suất như always, usually đứng trước V3 hoặc sau be tùy vị trí tự nhiên.", [["English is spoken in many countries.","Tiếng Anh được nói ở nhiều quốc gia."],["The bridge was built in 1990.","Cây cầu được xây vào năm 1990."],["The shop is opened at 8 a.m. every day.","Cửa hàng mở cửa lúc 8 giờ sáng mỗi ngày."]]],
  ["Bị động tiếp diễn và hoàn thành", "Hiện tại tiếp diễn: am/is/are + being + V3; quá khứ tiếp diễn: was/were + being + V3. Hiện tại hoàn thành: have/has + been + V3; quá khứ hoàn thành: had + been + V3. Điểm cần nhớ là being cho tiếp diễn, been cho hoàn thành, không trộn hai từ này.", [["The house is being painted now.","Ngôi nhà đang được sơn bây giờ."],["The report has been finished.","Bản báo cáo đã được hoàn thành."],["The road was being repaired yesterday.","Con đường đang được sửa hôm qua."]]],
  ["Bị động tương lai và động từ khuyết thiếu", "Tương lai đơn: will + be + V3; be going to + be + V3. Với can, must, should, may... dùng modal + be + V3, riêng must/have to diễn tả bắt buộc. Sau modal luôn là be nguyên thể, không chia is/was.", [["The meeting will be held tomorrow.","Cuộc họp sẽ được tổ chức vào ngày mai."],["This work must be done today.","Công việc này phải được làm hôm nay."],["The tickets can be bought online.","Vé có thể được mua trực tuyến."]]],
  ["Động từ hai tân ngữ", "Động từ như give, send, show, tell, buy, make có hai tân ngữ: người và vật. Ưu tiên đưa tân ngữ chỉ người lên làm chủ ngữ (Anna was given a book), hoặc đưa vật lên kèm giới từ to/for (A book was given to Anna). Buy/make dùng for, give/send/show/tell dùng to.", [["David was given a new bike.","David được tặng một chiếc xe đạp mới."],["A letter was sent to Lan.","Một lá thư đã được gửi cho Lan."],["A cake was made for Minh.","Một chiếc bánh đã được làm cho Minh."]]],
  ["Khi nào dùng by O, khi nào bỏ", "Bỏ by + tác nhân khi người thực hiện không rõ, không quan trọng, hiển nhiên hoặc là đại từ chung chung như people, someone, they. Giữ by O khi tác nhân là thông tin quan trọng, gây bất ngờ hoặc cần ghi công. Chú ý phân biệt by + người thực hiện với with + công cụ, phương tiện.", [["My bike was stolen last night.","Xe đạp của tôi bị trộm tối qua."],["This song was written by a famous singer.","Bài hát này được viết bởi một ca sĩ nổi tiếng."],["The window was broken with a stone.","Cửa sổ bị vỡ bằng một hòn đá."]]],
  ["Bị động đặc biệt: get, have something done, It is said that", "Get + V3 dùng trong văn nói cho sự việc bất ngờ hoặc tiêu cực như get hurt, get fired. Have/get something done diễn tả thuê/nhờ người làm hộ, không tự làm. Cấu trúc It is said/believed/thought that... hoặc S + is said to V dùng khi thuật lại ý kiến chung trong văn trang trọng.", [["Tom got hurt in the game.","Tom bị thương trong trận đấu."],["Lan had her hair cut yesterday.","Lan đã đi cắt tóc hôm qua."],["It is said that Anna is very rich.","Người ta nói rằng Anna rất giàu."]]]
 ],
 table: [["Thì","Công thức bị động","Ví dụ"],["Hiện tại đơn","am/is/are + V3","It is made in Japan."],["Quá khứ đơn","was/were + V3","It was made in 2020."],["Hiện tại hoàn thành","have/has + been + V3","It has been finished."],["Tương lai / modal","will/modal + be + V3","It will be done soon."]],
 mistakes: [
  ["The room is clean every day by Tom.","The room is cleaned every day by Tom.","Bị động cần V3 cleaned, không dùng tính từ clean."],
  ["This house built in 1990.","This house was built in 1990.","Thiếu be ở quá khứ: was built."],
  ["The work has being finished.","The work has been finished.","Hoàn thành dùng been, không dùng being."],
  ["Lan was gave a present.","Lan was given a present.","Sau was phải là V3 given, không phải quá khứ gave."]
 ],
 quiz: [
  ["English ___ in many countries.", ["is spoken","speaks","spoken","is speak"], 0, "Hiện tại đơn bị động: is spoken. (Tiếng Anh được nói ở nhiều nước.)"],
  ["The bridge ___ in 1990.", ["built","is build","was built","builds"], 2, "Quá khứ đơn bị động: was built. (Cây cầu được xây năm 1990.)"],
  ["The report has ___ finished.", ["being","been","be","is"], 1, "has been finished. (Báo cáo đã được hoàn thành.)"],
  ["The meeting will ___ tomorrow.", ["be held","held","is held","holding"], 0, "will be held. (Cuộc họp sẽ được tổ chức ngày mai.)"],
  ["The house is ___ painted now.", ["been","being","be","is"], 1, "Tiếp diễn bị động: is being painted. (Nhà đang được sơn.)"],
  ["This work must ___ today.", ["done","is done","be done","doing"], 2, "modal + be + V3: must be done. (Việc này phải làm hôm nay.)"],
  ["David ___ a new bike yesterday.", ["gave","was given","was gave","given"], 1, "Bị động hai tân ngữ: was given. (David được tặng xe mới hôm qua.)"],
  ["My phone ___ last night.", ["stole","was steal","was stolen","is steal"], 2, "was stolen, bỏ by O vì không rõ kẻ trộm. (Điện thoại tôi bị trộm tối qua.)"],
  ["A letter was sent ___ Lan.", ["for","with","by to","to"], 3, "send something to someone. (Thư được gửi cho Lan.)"],
  ["Lan had her hair ___ yesterday.", ["cut","cuts","cutting","to cut"], 0, "have something done: had her hair cut. (Lan đi cắt tóc hôm qua.)"],
  ["The window was broken ___ a stone.", ["by","from","of","with"], 3, "with + công cụ. (Cửa sổ bị vỡ bằng hòn đá.)"],
  ["It ___ that Anna is rich.", ["says","said","saying","is said"], 3, "It is said that... (Người ta nói Anna giàu.)"]
 ],
 fill: [
  ["Điền dạng bị động: The room ___ (clean) every day.", "is cleaned", "is cleaned every day. (Phòng được dọn mỗi ngày.)"],
  ["Điền dạng bị động: The tickets can ___ (buy) online.", "be bought", "can be bought online. (Vé có thể mua trực tuyến.)"],
  ["Điền giới từ: A cake was made ___ Minh. (for / to)", "for", "make something for someone. (Bánh được làm cho Minh.)"],
  ["Điền dạng đúng: The house is being ___ (paint) now.", "painted", "is being painted now. (Nhà đang được sơn.)"]
 ],
 arrange: [
  ["This letter was written by Lan.","Lá thư này được viết bởi Lan."],
  ["The meeting will be held tomorrow.","Cuộc họp sẽ được tổ chức ngày mai."],
  ["English is spoken in many countries.","Tiếng Anh được nói ở nhiều quốc gia."]
 ],
 tf: [
  ["The passive form is be + past participle.", true, "Đúng: be chia theo thì + V3."],
  ["We say: The work has being done.", false, "Sai: has been done."],
  ["We can omit 'by + agent' when the agent is unknown.", true, "Đúng: tác nhân không rõ thì bỏ by O."],
  ["Only verbs without an object can be made passive.", false, "Sai: chỉ động từ có tân ngữ mới chuyển bị động được."]
 ]
},
23: {
 intro: "Câu điều kiện diễn tả mối quan hệ nếu - thì, từ sự thật hiển nhiên, khả năng có thật trong tương lai đến giả định trái với hiện tại và tiếc nuối về quá khứ. Bốn loại 0, 1, 2, 3 khác nhau ở mức độ có thật và thời gian, thể hiện qua thì của hai mệnh đề. Hiểu đúng bản chất này giúp bạn không học vẹt công thức và dùng unless, provided that linh hoạt.",
 sections: [
  ["Loại 0: sự thật, quy luật", "If + hiện tại đơn, hiện tại đơn. Dùng cho sự thật khoa học, quy luật tự nhiên và thói quen luôn đúng, có thể thay if bằng when mà nghĩa gần như không đổi. Không dùng will ở mệnh đề chính trong loại 0.", [["If you heat ice, it melts.","Nếu đun nóng đá, nó tan ra."],["If Lan is tired, she goes to bed early.","Nếu Lan mệt, cô ấy đi ngủ sớm."],["Plants die if they do not get water.","Cây chết nếu không được tưới nước."]]],
  ["Loại 1: có thể xảy ra ở tương lai", "If + hiện tại đơn, will/can/may + V nguyên thể. Diễn tả điều kiện có khả năng thành hiện thực và kết quả dự kiến. Mệnh đề if không dùng will (trừ trường hợp lịch sự If you will wait...), mệnh đề chính có thể dùng mệnh lệnh thức để khuyên, nhắc.", [["If it rains tomorrow, we will stay home.","Nếu mai trời mưa, chúng ta sẽ ở nhà."],["If David studies hard, he will pass the exam.","Nếu David học chăm, cậu ấy sẽ đậu kỳ thi."],["If you see Anna, please tell her the news.","Nếu bạn gặp Anna, hãy báo tin cho cô ấy."]]],
  ["Loại 2: giả định trái hiện tại", "If + quá khứ đơn, would/could/might + V nguyên thể. Diễn tả tình huống không có thật hoặc khó xảy ra ở hiện tại/tương lai, và lời khuyên với If I were you. Động từ be dùng were cho mọi ngôi trong văn phong chuẩn, nhất là If I were you.", [["If I were rich, I would travel around the world.","Nếu tôi giàu, tôi sẽ đi du lịch vòng quanh thế giới."],["If Lan had more time, she would learn French.","Nếu Lan có nhiều thời gian hơn, cô ấy sẽ học tiếng Pháp."],["If I were you, I would take the job.","Nếu tôi là bạn, tôi sẽ nhận công việc đó."]]],
  ["Loại 3: giả định trái quá khứ", "If + quá khứ hoàn thành (had + V3), would/could/might + have + V3. Diễn tả điều đã không xảy ra trong quá khứ và kết quả tưởng tượng, thường mang sắc thái tiếc nuối hoặc trách móc. Đây là loại duy nhất cả hai mệnh đề đều lùi sâu về quá khứ.", [["If David had left earlier, he would not have missed the train.","Nếu David đi sớm hơn, cậu ấy đã không lỡ tàu."],["If Anna had studied, she could have passed.","Nếu Anna đã học, cô ấy đã có thể đậu."],["If it had not rained, we would have gone out.","Nếu trời đã không mưa, chúng ta đã đi ra ngoài."]]],
  ["Unless = if...not", "Unless nghĩa là trừ khi, nếu không, tương đương if + phủ định, vì vậy mệnh đề sau unless dùng khẳng định, không thêm not nữa. Unless thường dùng trong điều kiện loại 1 và 0, ít dùng cho giả định loại 2/3 mang tính tưởng tượng thuần túy. Cần cẩn thận khi chuyển đổi: Unless you hurry = If you do not hurry.", [["Unless you hurry, you will miss the bus.","Nếu bạn không nhanh lên, bạn sẽ lỡ xe buýt."],["I will not go unless Lan comes with me.","Tôi sẽ không đi trừ khi Lan đi cùng tôi."],["Unless it rains, we will play football.","Nếu trời không mưa, chúng ta sẽ đá bóng."]]],
  ["Từ nối điều kiện khác và đảo ngữ", "Provided that/providing that/as long as nghĩa miễn là, on condition that nghĩa với điều kiện là, in case nghĩa phòng khi (khác if ở chỗ hành động phòng bị làm trước). Đảo ngữ trang trọng: Were I you..., Had I known..., Should you need help... dùng thay if trong văn viết. Nhận biết các dạng này giúp đọc hiểu văn bản chính thức tốt hơn.", [["You can borrow my car as long as you drive carefully.","Bạn có thể mượn xe của tôi miễn là bạn lái cẩn thận."],["Take an umbrella in case it rains.","Hãy mang ô phòng khi trời mưa."],["Had Minh known the truth, he would have helped.","Nếu Minh đã biết sự thật, cậu ấy đã giúp rồi."]]]
 ],
 table: [["Loại","Mệnh đề If","Mệnh đề chính"],["0","hiện tại đơn","hiện tại đơn"],["1","hiện tại đơn","will + V"],["2","quá khứ đơn (were)","would + V"],["3","had + V3","would have + V3"]],
 mistakes: [
  ["If it will rain tomorrow, we will stay home.","If it rains tomorrow, we will stay home.","Mệnh đề if loại 1 dùng hiện tại đơn, không dùng will."],
  ["If I was you, I would go.","If I were you, I would go.","Giả định loại 2 dùng were cho mọi ngôi trong cấu trúc chuẩn."],
  ["Unless you do not hurry, you will be late.","Unless you hurry, you will be late.","Unless đã mang nghĩa phủ định, không thêm do not."],
  ["If she had studied, she would pass yesterday.","If she had studied, she would have passed yesterday.","Loại 3 cần would have + V3 ở mệnh đề chính."]
 ],
 quiz: [
  ["If you heat ice, it ___.", ["melts","will melts","melted","would melt"], 0, "Loại 0: melts. (Đun đá thì đá tan.)"],
  ["If it rains tomorrow, we ___ home.", ["stay yesterday","will stay","would stayed","stays"], 1, "Loại 1: will stay. (Mai mưa thì chúng ta sẽ ở nhà.)"],
  ["If I ___ you, I would take the job.", ["am","was being","were","will be"], 2, "If I were you. (Nếu tôi là bạn, tôi sẽ nhận việc.)"],
  ["If David had left earlier, he ___ the train.", ["will not miss","does not miss","would not miss","would not have missed"], 3, "Loại 3: would not have missed. (Nếu David đi sớm hơn đã không lỡ tàu.)"],
  ["Unless you ___, you will miss the bus.", ["hurry","do not hurry","will hurry","hurried yesterday"], 0, "Unless + khẳng định: Unless you hurry. (Không nhanh sẽ lỡ xe.)"],
  ["If Lan had more time, she ___ French.", ["will learns","would learn","learns yesterday","learned tomorrow"], 1, "Loại 2: would learn. (Nếu Lan có thêm thời gian, cô ấy sẽ học tiếng Pháp.)"],
  ["You can go out as long as you ___ home early.", ["will came","came yesterday","come","comes"], 2, "as long as + hiện tại đơn: come. (Bạn được đi chơi miễn về sớm.)"],
  ["Take a coat in case it ___ cold.", ["will got","got yesterday","getting","gets"], 3, "in case + hiện tại đơn: gets. (Mang áo khoác phòng khi trời lạnh.)"],
  ["If Anna ___ harder, she would have passed.", ["studies","had studied","will study","study"], 1, "Loại 3: had studied. (Nếu Anna đã học chăm hơn, cô ấy đã đậu.)"],
  ["If Minh ___ rich, he would buy a house.", ["is","will be","were","be"], 2, "Loại 2 với be dùng were. (Nếu Minh giàu, cậu ấy sẽ mua nhà.)"],
  ["I will not go unless Lan ___ with me.", ["will comes","came yesterday","coming","comes"], 3, "unless + hiện tại đơn: comes. (Tôi không đi trừ khi Lan đi cùng.)"],
  ["Had I known, I ___ you.", ["would have helped","will help tomorrow","help yesterday","helps"], 0, "Đảo ngữ loại 3: Had I known, I would have helped. (Biết trước thì tôi đã giúp bạn.)"]
 ],
 fill: [
  ["Điền dạng đúng: If it ___ (rain) tomorrow, we will stay home.", "rains", "If + hiện tại đơn: rains. (Mai mưa chúng ta ở nhà.)"],
  ["Điền dạng đúng: If I were you, I ___ (take) the job. (dùng would)", "would take", "Loại 2: would take. (Nếu là bạn tôi sẽ nhận việc.)"],
  ["Viết lại bằng unless: If you do not hurry, you will be late. → Unless you ___, you will be late.", "hurry", "Unless you hurry. (Không nhanh bạn sẽ muộn.)"],
  ["Điền dạng đúng: If she had studied, she would ___ (pass).", "have passed", "would have passed. (Nếu đã học, cô ấy đã đậu.)"]
 ],
 arrange: [
  ["If it rains, we will stay home.","Nếu trời mưa, chúng ta sẽ ở nhà."],
  ["Unless you hurry, you will be late.","Nếu không nhanh, bạn sẽ muộn."],
  ["If I were rich, I would travel.","Nếu tôi giàu, tôi sẽ đi du lịch."]
 ],
 tf: [
  ["Type 1 conditionals use the present simple after if.", true, "Đúng: If + hiện tại đơn, will + V."],
  ["We say: Unless you do not hurry, you will be late.", false, "Sai: Unless you hurry, vì unless đã phủ định."],
  ["Type 3 talks about an unreal past situation.", true, "Đúng: loại 3 giả định trái quá khứ."],
  ["Type 0 is used for imaginary situations in the past.", false, "Sai: loại 0 là sự thật, quy luật luôn đúng."]
 ]
},
24: {
 intro: "Mệnh đề quan hệ bổ nghĩa cho danh từ đứng trước, giúp nối hai câu ngắn thành một câu mạch lạc và chính xác. Chọn đúng who, which, that, whose, where, when, whom phụ thuộc vào danh từ được bổ nghĩa là người hay vật, và vai trò của đại từ quan hệ trong mệnh đề. Phân biệt mệnh đề xác định và không xác định quyết định việc dùng dấu phẩy và có được lược bỏ đại từ hay không.",
 sections: [
  ["Who / whom cho người", "Who thay cho danh từ chỉ người làm chủ ngữ hoặc tân ngữ trong mệnh đề quan hệ; whom chỉ làm tân ngữ và trang trọng hơn, bắt buộc sau giới từ trong văn viết chuẩn (the man to whom...). Trong giao tiếp hằng ngày, who thường thay cả whom khi không có giới từ đứng trước. Không dùng which cho người.", [["The girl who is singing is Lan.","Cô gái đang hát là Lan."],["The man whom Anna met yesterday is a doctor.","Người đàn ông Anna gặp hôm qua là bác sĩ."],["David is the friend who helped me most.","David là người bạn đã giúp tôi nhiều nhất."]]],
  ["Which / that cho vật", "Which thay cho vật, sự việc và cả mệnh đề phía trước; that thay được cho cả người lẫn vật trong mệnh đề xác định. Sau dấu phẩy của mệnh đề không xác định chỉ dùng which, không dùng that. That thường được ưu tiên sau so sánh nhất, all, everything, the only, the first...", [["The book which I bought yesterday is interesting.","Cuốn sách tôi mua hôm qua rất thú vị."],["This is the best film that I have ever seen.","Đây là bộ phim hay nhất tôi từng xem."],["He passed the exam, which made his parents happy.","Cậu ấy đậu kỳ thi, điều đó làm bố mẹ cậu ấy vui."]]],
  ["Whose: sở hữu", "Whose + danh từ chỉ sự sở hữu của người hoặc vật, thay cho his/her/their/its, và không bao giờ đứng một mình mà luôn đi kèm danh từ phía sau. Không nhầm whose với who's (who is/has). Cấu trúc này tránh phải dùng of which dài dòng cho vật.", [["The student whose bag was lost is Minh.","Học sinh bị mất túi là Minh."],["Anna is the girl whose father is a teacher.","Anna là cô gái có bố là giáo viên."],["I saw a house whose roof was red.","Tôi thấy một ngôi nhà có mái màu đỏ."]]],
  ["Where / when / why: trạng ngữ quan hệ", "Where thay cho in/at/on which chỉ nơi chốn, when thay cho in/on/at which chỉ thời gian, why thay cho for which sau the reason. Nếu động từ trong mệnh đề cần giới từ chỉ nơi chốn thì phải dùng which + giới từ hoặc where kèm động từ không giới từ, không dùng cả hai cùng lúc (where...in là thừa).", [["This is the school where Lan studied.","Đây là ngôi trường nơi Lan đã học."],["I remember the day when we first met.","Tôi nhớ ngày chúng ta gặp nhau lần đầu."],["Tell me the reason why you were late.","Hãy cho tôi biết lý do bạn đến muộn."]]],
  ["Mệnh đề xác định và không xác định", "Mệnh đề xác định là thông tin cần thiết để biết danh từ nào, không có dấu phẩy, được dùng that và được lược bỏ đại từ tân ngữ. Mệnh đề không xác định chỉ bổ sung thêm, đặt giữa hai dấu phẩy, không dùng that, không lược bỏ đại từ. Tên riêng và danh từ đã xác định duy nhất thường đi với mệnh đề không xác định.", [["The man who lives next door is kind.","Người đàn ông sống cạnh nhà rất tốt bụng."],["My brother, who lives in Kyoto, is a teacher.","Anh trai tôi, người sống ở Kyoto, là giáo viên."],["Lan, whom I met in 2020, is my best friend.","Lan, người tôi gặp năm 2020, là bạn thân nhất của tôi."]]],
  ["Lược bỏ đại từ và giới từ đi kèm", "Khi who/which/that làm tân ngữ trong mệnh đề xác định, có thể lược bỏ: The book I bought... Khi làm chủ ngữ thì không bao giờ lược bỏ. Giới từ có thể đứng cuối mệnh đề trong văn nói (the house I live in) hoặc trước which/whom trong văn trang trọng (the house in which I live), nhưng không đặt trước that hay where.", [["The film we watched last night was great.","Bộ phim chúng ta xem tối qua rất hay."],["This is the house in which Tom was born.","Đây là ngôi nhà nơi Tom sinh ra."],["The friend I talked to yesterday is Anna.","Người bạn tôi nói chuyện hôm qua là Anna."]]]
 ],
 table: [["Đại từ","Thay cho","Vai trò"],["who","người","chủ ngữ / tân ngữ"],["whom","người","tân ngữ (trang trọng)"],["which","vật, sự việc","chủ ngữ / tân ngữ"],["whose + N","sở hữu","định ngữ"],["where / when","nơi chốn / thời gian","trạng ngữ"]],
 mistakes: [
  ["The girl which is singing is Lan.","The girl who is singing is Lan.","Người dùng who, không dùng which."],
  ["My brother, that lives in Kyoto, is a teacher.","My brother, who lives in Kyoto, is a teacher.","Sau dấu phẩy không dùng that."],
  ["This is the school where Lan studied in.","This is the school where Lan studied.","Where đã bao hàm giới từ, bỏ in thừa ở cuối."],
  ["The student who's bag was lost is Minh.","The student whose bag was lost is Minh.","Sở hữu dùng whose, who's là who is."]
 ],
 quiz: [
  ["The girl ___ is singing is Lan.", ["who","which","where","whose"], 0, "Người làm chủ ngữ dùng who. (Cô gái đang hát là Lan.)"],
  ["The book ___ I bought is interesting.", ["who","which","whom","where"], 1, "Vật dùng which/that. (Cuốn sách tôi mua rất thú vị.)"],
  ["The student ___ bag was lost is Minh.", ["who","which","whose","whom"], 2, "Sở hữu: whose bag. (Học sinh bị mất túi là Minh.)"],
  ["This is the school ___ Lan studied.", ["who","which","whose","where"], 3, "Nơi chốn dùng where. (Đây là trường nơi Lan học.)"],
  ["My brother, ___ lives in Kyoto, is a teacher.", ["who","that","which","where"], 0, "Sau dấu phẩy, người dùng who, không dùng that. (Anh tôi sống ở Kyoto.)"],
  ["I remember the day ___ we first met.", ["where","when","who","whose"], 1, "Thời gian dùng when. (Tôi nhớ ngày đầu gặp nhau.)"],
  ["This is the best film ___ I have ever seen.", ["who","where","that","whom"], 2, "Sau so sánh nhất ưu tiên that. (Phim hay nhất tôi từng xem.)"],
  ["The man ___ Anna met is a doctor.", ["where","whose","which","whom"], 3, "Người làm tân ngữ trang trọng: whom. (Người Anna gặp là bác sĩ.)"],
  ["He passed the exam, ___ made his parents happy.", ["which","that","who","where"], 0, "Which thay cả mệnh đề trước. (Cậu ấy đậu, điều đó làm bố mẹ vui.)"],
  ["Tell me the reason ___ you were late.", ["where","why","who","which"], 1, "the reason why. (Lý do bạn đến muộn.)"],
  ["The house ___ roof is red is old.", ["who","where","whose","whom"], 2, "whose roof. (Ngôi nhà mái đỏ thì cũ.)"],
  ["The friend ___ I talked to is Anna.", ["where","whose","which","who"], 3, "Người làm tân ngữ: who, có thể lược bỏ. (Bạn tôi nói chuyện là Anna.)"]
 ],
 fill: [
  ["Điền đại từ: The girl ___ is singing is Lan.", "who", "who cho người làm chủ ngữ. (Cô gái đang hát là Lan.)"],
  ["Điền đại từ: This is the place ___ we met.", "where", "where cho nơi chốn. (Đây là nơi chúng ta gặp nhau.)"],
  ["Điền đại từ: Anna is the girl ___ father is a teacher.", "whose", "whose father. (Anna có bố là giáo viên.)"],
  ["Điền đại từ: I remember the day ___ we met.", "when", "when cho thời gian. (Tôi nhớ ngày chúng ta gặp.)"]
 ],
 arrange: [
  ["The girl who is singing is Lan.","Cô gái đang hát là Lan."],
  ["This is the school where Lan studied.","Đây là trường nơi Lan đã học."],
  ["The book which I bought is interesting.","Cuốn sách tôi mua rất thú vị."]
 ],
 tf: [
  ["We use who for people and which for things.", true, "Đúng: who cho người, which cho vật."],
  ["We can use that after a comma in non-defining clauses.", false, "Sai: sau dấu phẩy không dùng that."],
  ["Whose is always followed by a noun.", true, "Đúng: whose + danh từ chỉ sở hữu."],
  ["We can omit who when it is the subject of the clause.", false, "Sai: đại từ làm chủ ngữ không lược bỏ được."]
 ]
},
25: {
 intro: "So sánh giúp diễn tả hai đối tượng bằng nhau, hơn kém nhau hoặc một đối tượng nổi bật nhất trong nhóm. Ba dạng chính là so sánh bằng as...as, so sánh hơn với -er/more và so sánh nhất với the -est/the most. Chọn đúng dạng tính từ ngắn hay dài và các trường hợp bất quy tắc là nền tảng của unit này.",
 sections: [
  ["So sánh bằng: as + adj/adv + as", "Dùng as + tính từ/trạng từ nguyên thể + as để nói hai đối tượng bằng nhau; phủ định not as/so...as nghĩa không bằng. Có thể thêm trạng từ mức độ trước như just as, twice as, half as. Sau as thứ hai là chủ ngữ + trợ động từ hoặc tân ngữ tùy cấu trúc rút gọn.", [["Lan is as tall as Anna.","Lan cao bằng Anna."],["David runs as fast as Tom.","David chạy nhanh bằng Tom."],["This bag is not as expensive as that one.","Chiếc túi này không đắt bằng chiếc kia."]]],
  ["So sánh hơn: tính từ ngắn -er than", "Tính từ một âm tiết và một số tính từ hai âm tiết tận cùng -y, -le, -er, -ow thêm -er: taller, bigger (gấp đôi phụ âm), happier (y thành i). Sau dạng hơn dùng than, và có thể thêm much/far/a lot để nhấn mạnh mức chênh lệch. Không dùng more cùng lúc với -er.", [["Minh is taller than David.","Minh cao hơn David."],["Today is hotter than yesterday.","Hôm nay nóng hơn hôm qua."],["This exercise is easier than that one.","Bài tập này dễ hơn bài kia."]]],
  ["So sánh hơn: tính từ dài more...than", "Tính từ hai âm tiết trở lên (trừ các trường hợp trên) dùng more + tính từ + than: more beautiful, more careful. Trạng từ tận cùng -ly cũng dùng more: more quickly, more carefully. Một số tính từ dùng được cả hai dạng như clever, quiet, simple.", [["Anna is more careful than Tom.","Anna cẩn thận hơn Tom."],["This book is more interesting than that one.","Cuốn sách này thú vị hơn cuốn kia."],["Lan speaks English more fluently than Minh.","Lan nói tiếng Anh lưu loát hơn Minh."]]],
  ["So sánh nhất: the -est / the most", "So sánh nhất dùng the + tính từ ngắn -est hoặc the most + tính từ dài, thường kèm phạm vi in + nơi chốn, of + nhóm, hoặc mệnh đề quan hệ. Bắt buộc có the (trừ một số trường hợp trạng từ) và không dùng than sau dạng nhất. Quy tắc gấp đôi phụ âm và đổi y thành i giống so sánh hơn.", [["David is the tallest student in the class.","David là học sinh cao nhất lớp."],["This is the most beautiful city in Vietnam.","Đây là thành phố đẹp nhất Việt Nam."],["Anna is the happiest girl of the three.","Anna là cô gái hạnh phúc nhất trong ba người."]]],
  ["Bất quy tắc: good, bad, far, many/much", "Good/well - better - the best; bad/badly - worse - the worst; far - farther/further - the farthest/furthest; many/much - more - the most; little - less - the least. Farther thiên về khoảng cách vật lý, further thiên về mức độ trừu tượng. Học thuộc bảng này vì chúng xuất hiện rất thường xuyên.", [["Lan is better at English than Minh.","Lan giỏi tiếng Anh hơn Minh."],["Today the weather is worse than yesterday.","Hôm nay thời tiết tệ hơn hôm qua."],["This is the best day of my life.","Đây là ngày tuyệt vời nhất đời tôi."]]],
  ["Cấu trúc liên quan: less, the same as, different from", "Less + tính từ + than diễn tả kém hơn, trang trọng và ít dùng trong văn nói hơn not as...as. The same as nghĩa giống hệt, different from nghĩa khác với, similar to nghĩa tương tự. Chú ý giới từ đi kèm cố định, không dùng different than trong văn phong chuẩn bài thi.", [["This room is less comfortable than that one.","Phòng này kém thoải mái hơn phòng kia."],["My bag is the same as Lan's.","Túi của tôi giống hệt túi của Lan."],["Kyoto is different from Hanoi.","Kyoto khác với Hà Nội."]]]
 ],
 table: [["Dạng","Tính từ ngắn","Tính từ dài"],["Bằng","as tall as","as beautiful as"],["Hơn","taller than","more beautiful than"],["Nhất","the tallest","the most beautiful"],["Bất quy tắc","good - better - best","bad - worse - worst"]],
 mistakes: [
  ["Minh is more taller than David.","Minh is taller than David.","Không dùng more cùng -er, chỉ chọn một dạng."],
  ["This is most beautiful city.","This is the most beautiful city.","So sánh nhất bắt buộc có the."],
  ["Lan is as tall than Anna.","Lan is as tall as Anna.","So sánh bằng dùng as...as, không dùng than."],
  ["Tom is the better student in the class.","Tom is the best student in the class.","Trong cả lớp dùng so sánh nhất the best, không dùng better."]
 ],
 quiz: [
  ["Lan is as tall ___ Anna.", ["as","than","to","from"], 0, "as tall as. (Lan cao bằng Anna.)"],
  ["Minh is ___ than David.", ["tall","taller","tallest","more tall"], 1, "taller than. (Minh cao hơn David.)"],
  ["This book is ___ interesting than that one.", ["most","much","more","many"], 2, "more interesting than. (Cuốn này thú vị hơn cuốn kia.)"],
  ["David is the ___ student in the class.", ["tall","taller","more tall","tallest"], 3, "the tallest. (David cao nhất lớp.)"],
  ["Today is ___ than yesterday.", ["hotter","hot","hottest","more hot"], 0, "hotter, gấp đôi t. (Hôm nay nóng hơn hôm qua.)"],
  ["Anna is ___ at English than Minh.", ["good","better","best","more good"], 1, "better than. (Anna giỏi tiếng Anh hơn Minh.)"],
  ["This is the ___ beautiful city here.", ["more","much","most","many"], 2, "the most beautiful. (Thành phố đẹp nhất ở đây.)"],
  ["The weather today is ___ than yesterday.", ["bad","baddest","more bad","worse"], 3, "worse than. (Thời tiết hôm nay tệ hơn.)"],
  ["Lan is ___ than her sister.", ["happier","happy","happiest","more happy"], 0, "happier, y thành i. (Lan hạnh phúc hơn chị/em gái.)"],
  ["My bag is the same ___ Lan's.", ["than","as","to","from"], 1, "the same as. (Túi tôi giống túi Lan.)"],
  ["Kyoto is different ___ Hanoi.", ["as","than","from","to"], 2, "different from. (Kyoto khác Hà Nội.)"],
  ["This bag is not as ___ as that one.", ["expensively","more expensive","most expensive","expensive"], 3, "not as expensive as. (Túi này không đắt bằng túi kia.)"]
 ],
 fill: [
  ["Điền dạng hơn: Minh is ___ (tall) than David.", "taller", "taller than. (Minh cao hơn David.)"],
  ["Điền dạng nhất: This is the ___ (good) day of my life.", "best", "the best. (Ngày tuyệt vời nhất đời tôi.)"],
  ["Điền từ: Lan is as fast ___ Tom.", "as", "as fast as. (Lan nhanh bằng Tom.)"],
  ["Điền dạng hơn: Anna speaks more ___ (fluent) than Minh. Dùng trạng từ.", "fluently", "more fluently. (Anna nói lưu loát hơn Minh.)"]
 ],
 arrange: [
  ["Minh is taller than David.","Minh cao hơn David."],
  ["Lan is as tall as Anna.","Lan cao bằng Anna."],
  ["This is the best day ever.","Đây là ngày tuyệt vời nhất từ trước đến nay."]
 ],
 tf: [
  ["We say taller than, not more taller than.", true, "Đúng: không dùng more cùng -er."],
  ["Good becomes gooder in the comparative.", false, "Sai: good - better - the best."],
  ["The superlative usually needs 'the'.", true, "Đúng: the tallest, the most beautiful."],
  ["We use than after as...as.", false, "Sai: as...as dùng as thứ hai, không dùng than."]
 ]
},
26: {
 intro: "So sánh kép diễn tả sự thay đổi song song hoặc thay đổi dần dần theo thời gian: càng... càng..., và ngày càng... Đây là cấu trúc nâng cao giúp câu văn giàu hình ảnh và rất hay xuất hiện trong bài viết lại câu. Unit này tập trung vào the + so sánh hơn..., the + so sánh hơn..., dạng -er and -er / more and more, cùng các biến thể với danh từ và động từ.",
 sections: [
  ["The...the... với tính từ/trạng từ", "Cấu trúc The + so sánh hơn + S + V, the + so sánh hơn + S + V nghĩa càng... càng..., hai vế thay đổi tỉ lệ thuận hoặc nghịch. Cả hai vế đều bắt đầu bằng the + dạng hơn, không dùng than. Vế đầu là điều kiện, vế sau là kết quả, có thể đảo thứ tự khi nghĩa cho phép.", [["The harder David studies, the better his results are.","David càng học chăm, kết quả càng tốt."],["The more you practice, the more fluent you become.","Bạn càng luyện tập, bạn càng lưu loát."],["The earlier we leave, the sooner we arrive.","Chúng ta càng đi sớm, càng đến sớm."]]],
  ["The...the... với danh từ và động từ", "Khi so sánh lượng danh từ dùng the more/less + danh từ; khi nhấn mạnh hành động dùng the more + S + V. Dạng rút gọn The more, the merrier (càng đông càng vui) bỏ động từ khi ngữ cảnh rõ. Chú ý less đi với danh từ không đếm được, fewer với danh từ đếm được số nhiều.", [["The more books Lan reads, the more knowledge she gains.","Lan càng đọc nhiều sách, cô ấy càng có nhiều kiến thức."],["The less time we have, the more carefully we must work.","Chúng ta càng ít thời gian, càng phải làm cẩn thận."],["The more Anna practices speaking, the more confident she feels.","Anna càng luyện nói, cô ấy càng tự tin."]]],
  ["Ngày càng: -er and -er", "Tính từ ngắn dùng dạng -er and -er để diễn tả mức độ tăng dần theo thời gian: hotter and hotter, bigger and bigger. Cấu trúc này thường đi với động từ get/become/grow và trạng từ thời gian. Không thêm more vào trước dạng -er.", [["The weather is getting hotter and hotter.","Thời tiết ngày càng nóng hơn."],["The city is becoming bigger and bigger.","Thành phố ngày càng lớn hơn."],["Minh is getting taller and taller.","Minh ngày càng cao hơn."]]],
  ["Ngày càng: more and more + tính từ dài", "Tính từ dài dùng more and more + tính từ: more and more beautiful, more and more difficult. Với danh từ dùng more and more + danh từ số nhiều/không đếm được để nói số lượng tăng dần. Ngược lại, less and less diễn tả giảm dần.", [["English is becoming more and more important.","Tiếng Anh ngày càng quan trọng hơn."],["More and more people use smartphones.","Ngày càng nhiều người dùng điện thoại thông minh."],["The lesson is getting more and more difficult.","Bài học ngày càng khó hơn."]]],
  ["So sánh hơn gấp bội và mức độ", "Dùng twice as...as, three times as...as để nói gấp hai, gấp ba lần; half as...as là bằng một nửa. Much/far/a lot + so sánh hơn nhấn mạnh chênh lệch lớn, a little/bit + so sánh hơn là chênh lệch nhỏ. Các cụm này giúp so sánh chính xác thay vì chỉ nói hơn chung chung.", [["This room is twice as big as that one.","Phòng này lớn gấp đôi phòng kia."],["Lan is much taller than Anna.","Lan cao hơn Anna rất nhiều."],["Today is a little colder than yesterday.","Hôm nay lạnh hơn hôm qua một chút."]]],
  ["Lỗi thường gặp và cách viết lại câu", "Khi viết lại câu với the...the..., phải xác định đúng hai yếu tố thay đổi song song và đổi cả hai sang dạng hơn. Không giữ than, không quên the ở vế thứ hai, không dùng so sánh nhất. Câu gốc dạng As... , ... thường chuyển thành the...the... rất tự nhiên.", [["As David practiced more, he spoke better. → The more David practiced, the better he spoke.","David càng luyện tập, cậu ấy nói càng tốt."],["As the price rises, fewer people buy it. → The higher the price is, the fewer people buy it.","Giá càng cao, càng ít người mua."],["As Lan got older, she became wiser. → The older Lan got, the wiser she became.","Lan càng lớn tuổi, cô ấy càng khôn ngoan."]]]
 ],
 table: [["Cấu trúc","Ý nghĩa","Ví dụ"],["The + hơn..., the + hơn...","càng... càng...","The harder you work, the luckier you get."],["-er and -er","ngày càng (tính từ ngắn)","hotter and hotter"],["more and more + adj","ngày càng (tính từ dài)","more and more difficult"],["twice as...as","gấp đôi","twice as big as"]],
 mistakes: [
  ["The more you practice, more fluent you become.","The more you practice, the more fluent you become.","Vế thứ hai cũng cần the + dạng hơn."],
  ["The harder David studies, the best his results are.","The harder David studies, the better his results are.","Dùng so sánh hơn better, không dùng nhất best."],
  ["The weather is getting more hotter and hotter.","The weather is getting hotter and hotter.","Không dùng more cùng -er."],
  ["English is becoming more important and more.","English is becoming more and more important.","Trật tự đúng: more and more + tính từ."]
 ],
 quiz: [
  ["The harder you study, ___ your results are.", ["the better","better than","the best","more better"], 0, "the better. (Càng học chăm, kết quả càng tốt.)"],
  ["The weather is getting ___.", ["hot and hot","hotter and hotter","more hot and hot","hottest and hottest"], 1, "hotter and hotter. (Thời tiết ngày càng nóng.)"],
  ["English is becoming ___ important.", ["more important and more","most and most","more and more","much and much"], 2, "more and more important. (Tiếng Anh ngày càng quan trọng.)"],
  ["The more you practice, the ___ you become.", ["fluent","most fluent","fluently","more fluent"], 3, "the more fluent. (Càng luyện càng lưu loát.)"],
  ["This room is twice ___ big as that one.", ["as","than","more","so"], 0, "twice as big as. (Phòng này gấp đôi phòng kia.)"],
  ["The earlier we leave, the ___ we arrive.", ["soon","sooner","soonest","more soon"], 1, "the sooner. (Đi càng sớm đến càng sớm.)"],
  ["More and more ___ use smartphones.", ["person","peoples","people","a people"], 2, "more and more people. (Ngày càng nhiều người dùng điện thoại.)"],
  ["Lan is much ___ than Anna.", ["tall","tallest","more tall","taller"], 3, "much taller than. (Lan cao hơn Anna nhiều.)"],
  ["The ___ the price is, the fewer people buy it.", ["higher","high","highest","more high"], 0, "the higher. (Giá càng cao càng ít người mua.)"],
  ["The city is becoming ___.", ["big and big","bigger and bigger","more big and big","biggest and biggest"], 1, "bigger and bigger. (Thành phố ngày càng lớn.)"],
  ["The less time we have, the ___ carefully we must work.", ["most","much","more","many"], 2, "the more carefully. (Ít thời gian càng phải cẩn thận.)"],
  ["Today is a little ___ than yesterday.", ["cold","coldest","more cold","colder"], 3, "a little colder than. (Hôm nay lạnh hơn một chút.)"]
 ],
 fill: [
  ["Điền từ: The harder you work, ___ luckier you get.", "the", "the luckier. (Càng chăm chỉ càng may mắn.)"],
  ["Điền dạng đúng: It is getting ___ and hotter. (hot)", "hotter", "hotter and hotter. (Trời ngày càng nóng.)"],
  ["Điền cụm từ: English is more ___ more important now.", "and", "more and more important. (Tiếng Anh ngày càng quan trọng.)"],
  ["Điền dạng đúng: The more Lan reads, the ___ knowledge she gains. (much)", "more", "the more knowledge. (Đọc càng nhiều càng nhiều kiến thức.)"]
 ],
 arrange: [
  ["The harder you study, the better you get.","Bạn càng học chăm, bạn càng tiến bộ."],
  ["It is getting hotter and hotter.","Trời ngày càng nóng hơn."],
  ["The more you practice, the more fluent you become.","Càng luyện tập, bạn càng lưu loát."]
 ],
 tf: [
  ["Both parts of the...the... use the comparative form.", true, "Đúng: cả hai vế đều là the + so sánh hơn."],
  ["We say more hotter and hotter.", false, "Sai: hotter and hotter, không thêm more."],
  ["More and more is used before long adjectives.", true, "Đúng: more and more difficult/beautiful."],
  ["The...the... structure uses than after the comparative.", false, "Sai: cấu trúc này không dùng than."]
 ]
},
27: {
 intro: "Giả định thức diễn tả điều ước, đề nghị, yêu cầu và tình huống trái với thực tế, thường dùng động từ nguyên thể không chia hoặc lùi thì để thể hiện tính không thật. Unit này gồm suggest/recommend that, wish, If I were, It's time và các cấu trúc trang trọng như It is essential that. Đây là phần ngữ pháp nâng cao giúp câu văn lịch sự, chính xác trong cả nói và viết.",
 sections: [
  ["Suggest / recommend / insist that + S + V nguyên thể", "Sau suggest, recommend, insist, demand, propose, require + that, động từ trong mệnh đề that dùng nguyên thể không chia cho mọi ngôi (gọi là subjunctive), phủ định là not + V. Có thể thêm should trong tiếng Anh Anh: suggest that he should go. Không dùng suggest + O + to V.", [["Anna suggested that David go home early.","Anna đề nghị David về nhà sớm."],["The teacher recommended that Lan read more books.","Giáo viên khuyên Lan đọc thêm sách."],["Minh insisted that Anna not pay for dinner.","Minh nhất quyết Anna không trả tiền bữa tối."]]],
  ["It is essential / important / necessary that...", "Cấu trúc It is + tính từ chỉ sự cần thiết (essential, important, necessary, vital) + that + S + V nguyên thể, hoặc should + V. Dùng trong văn trang trọng, quy định, lời khuyên mạnh. Phân biệt với It is important for someone to do something là cấu trúc thông thường.", [["It is essential that everyone be on time.","Điều thiết yếu là mọi người phải đúng giờ."],["It is important that David not miss the train.","Quan trọng là David không được lỡ tàu."],["It is necessary that Lan submit the form today.","Cần thiết là Lan nộp mẫu đơn hôm nay."]]],
  ["Wish ở hiện tại: wish + quá khứ đơn", "Wish + S + quá khứ đơn diễn tả ước điều trái với hiện tại; be dùng were cho mọi ngôi. Đây thực chất là lùi thì một bậc để thể hiện tính không thật, giống điều kiện loại 2. Không dùng wish + will cho điều ước hiện tại của chính mình.", [["I wish I were taller.","Tôi ước mình cao hơn."],["Lan wishes she had more free time.","Lan ước cô ấy có nhiều thời gian rảnh hơn."],["David wishes he lived near the sea.","David ước cậu ấy sống gần biển."]]],
  ["Wish ở quá khứ và tương lai", "Wish + S + had + V3 ước điều trái với quá khứ, mang tiếc nuối. Wish + S + would + V ước ai đó thay đổi hành vi trong tương lai hoặc phàn nàn nhẹ, thường dùng với người khác, không dùng cho chính mình. If only mạnh hơn wish và cùng quy tắc lùi thì.", [["Anna wishes she had studied harder.","Anna ước cô ấy đã học chăm hơn."],["I wish Tom would stop making noise.","Tôi ước Tom ngừng làm ồn."],["If only Minh had come earlier!","Giá như Minh đã đến sớm hơn!"]]],
  ["If I were you và lời khuyên giả định", "If I were you, I would + V là mẫu khuyên lịch sự kinh điển, were dùng cho mọi ngôi trong giả định. Mở rộng: If I were in your position/shoes... Had better + V nguyên thể cũng khuyên mạnh, phủ định had better not + V. Phân biệt would rather + V (thích làm hơn) với would rather + S + quá khứ đơn (muốn người khác làm).", [["If I were you, I would accept the offer.","Nếu tôi là bạn, tôi sẽ chấp nhận lời đề nghị."],["You had better leave now.","Bạn nên đi ngay bây giờ."],["Lan would rather stay home tonight.","Lan thích ở nhà tối nay hơn."]]],
  ["It's time + S + quá khứ đơn", "It's time + S + quá khứ đơn nghĩa đã đến lúc ai đó phải làm gì, hàm ý lẽ ra đã làm rồi, thường kèm sắc thái nhắc nhở. Khác với It's time to V chỉ đơn thuần thông báo đến giờ làm việc. It's high time nhấn mạnh hơn, đã quá lúc rồi.", [["It's time we went home.","Đã đến lúc chúng ta về nhà rồi."],["It's time David went to bed.","Đã đến lúc David đi ngủ rồi."],["It's high time Anna stopped worrying.","Đã quá lúc Anna ngừng lo lắng rồi."]]],
  ["As if / as though và would rather người khác", "As if/as though + quá khứ đơn diễn tả trông như thể điều không thật ở hiện tại; + quá khứ hoàn thành cho điều không thật ở quá khứ. Would rather + S + quá khứ đơn diễn tả muốn người khác làm gì ở hiện tại/tương lai. Cả hai đều lùi thì để thể hiện tính giả định.", [["Tom talks as if he knew everything.","Tom nói như thể cậu ấy biết mọi thứ."],["Lan looks as though she had not slept.","Lan trông như thể cô ấy đã không ngủ."],["I would rather you came tomorrow.","Tôi muốn bạn đến vào ngày mai hơn."]]]
 ],
 table: [["Cấu trúc","Công thức","Ý nghĩa"],["suggest that","suggest that S + V nguyên thể","đề nghị ai làm gì"],["wish hiện tại","wish S + quá khứ đơn/were","ước trái hiện tại"],["wish quá khứ","wish S + had V3","tiếc nuối quá khứ"],["It's time","It's time S + quá khứ đơn","đã đến lúc phải làm"]],
 mistakes: [
  ["Anna suggested David to go home.","Anna suggested that David go home.","Không dùng suggest + O + to V, dùng suggest that + S + V."],
  ["I wish I am taller.","I wish I were taller.","Wish hiện tại lùi thì, be dùng were."],
  ["It's time we go home now.","It's time we went home now.","It's time + S + quá khứ đơn."],
  ["It is essential that he is on time.","It is essential that he be on time.","Giả định thức dùng be nguyên thể cho mọi ngôi."]
 ],
 quiz: [
  ["Anna suggested that David ___ home early.", ["go","goes","went yesterday","to go"], 0, "suggest that + V nguyên thể: go. (Anna đề nghị David về sớm.)"],
  ["I wish I ___ taller.", ["am","were","will be","be yesterday"], 1, "wish + were. (Tôi ước mình cao hơn.)"],
  ["It's time we ___ home.", ["go","goes","went","will go"], 2, "It's time + quá khứ đơn: went. (Đã đến lúc về nhà.)"],
  ["It is essential that everyone ___ on time.", ["is","are","was","be"], 3, "Giả định thức: be. (Mọi người phải đúng giờ.)"],
  ["Lan wishes she ___ more time.", ["had","has","will have","have yesterday"], 0, "wish hiện tại: had. (Lan ước có thêm thời gian.)"],
  ["Anna wishes she ___ harder last year.", ["studies","had studied","will study","study"], 1, "wish quá khứ: had studied. (Anna ước đã học chăm hơn.)"],
  ["If I ___ you, I would accept.", ["am","was being","were","will be"], 2, "If I were you. (Nếu là bạn tôi sẽ chấp nhận.)"],
  ["I wish Tom ___ stop making noise.", ["will","shall yesterday","stops","would"], 3, "wish + would cho hành vi người khác. (Ước Tom ngừng làm ồn.)"],
  ["The teacher recommended that Lan ___ more.", ["read","reads","to read","reading yesterday"], 0, "recommend that + V nguyên thể: read. (Khuyên Lan đọc thêm.)"],
  ["You had better ___ now.", ["leaves","leave","to leave","left yesterday"], 1, "had better + V nguyên thể: leave. (Bạn nên đi ngay.)"],
  ["Tom talks as if he ___ everything.", ["knows","know","knew","will know"], 2, "as if + quá khứ đơn: knew. (Nói như thể biết mọi thứ.)"],
  ["I would rather you ___ tomorrow.", ["come","comes","will come","came"], 3, "would rather + S + quá khứ đơn: came. (Tôi muốn bạn đến mai.)"]
 ],
 fill: [
  ["Điền dạng đúng: Anna suggested that David ___ (go) home.", "go", "V nguyên thể go. (Anna đề nghị David về nhà.)"],
  ["Điền dạng đúng: I wish I ___ (be) taller.", "were", "were. (Tôi ước cao hơn.)"],
  ["Điền dạng đúng: It's time we ___ (go) home.", "went", "went. (Đã đến lúc về nhà.)"],
  ["Điền dạng đúng: It is essential that he ___ (be) on time.", "be", "be nguyên thể. (Anh ấy phải đúng giờ.)"]
 ],
 arrange: [
  ["I wish I were taller.","Tôi ước mình cao hơn."],
  ["It's time we went home.","Đã đến lúc chúng ta về nhà."],
  ["Anna suggested that David go early.","Anna đề nghị David đi sớm."]
 ],
 tf: [
  ["After suggest that, we use the base form of the verb.", true, "Đúng: suggest that he go, không chia goes."],
  ["We say: I wish I am rich.", false, "Sai: I wish I were rich."],
  ["It's time we went means it is already time to go.", true, "Đúng: hàm ý đã đến lúc, lẽ ra đi rồi."],
  ["We can say suggest someone to do something.", false, "Sai: suggest that someone do something hoặc suggest doing."]
 ]
},
28: {
 intro: "Câu giao tiếp thường gặp là những mẫu câu cố định dùng hằng ngày để chào hỏi, cảm ơn, xin lỗi, đề nghị và bày tỏ ý kiến một cách lịch sự, tự nhiên. Học theo tình huống và mức độ trang trọng giúp bạn phản xạ nhanh thay vì dịch từng chữ từ tiếng Việt. Unit này phân loại theo chức năng giao tiếp, kèm cách đáp lại phù hợp cho từng mẫu.",
 sections: [
  ["Chào hỏi và giới thiệu", "Chào trang trọng dùng Good morning/afternoon/evening, How do you do? khi mới gặp; thân mật dùng Hi, Hello, How are you? How is it going? Đáp lại: I am fine, thanks. And you? Giới thiệu bản thân: My name is..., I am from..., Nice to meet you - đáp Nice to meet you too. Hỏi thăm sức khỏe, công việc giúp mở đầu cuộc trò chuyện tự nhiên.", [["Good morning. How are you today?","Chào buổi sáng. Hôm nay bạn thế nào?"],["My name is David. Nice to meet you.","Tôi tên là David. Rất vui được gặp bạn."],["How is it going, Lan? - Pretty well, thanks.","Dạo này thế nào, Lan? - Khá tốt, cảm ơn."]]],
  ["Cảm ơn và đáp lại", "Thank you very much, Thanks a lot, I really appreciate it thể hiện mức độ cảm ơn tăng dần; trang trọng hơn là I am grateful for your help. Đáp lại: You are welcome, No problem, My pleasure, Don't mention it. Khi được khen, đáp Thank you, that is very kind of you thay vì phủ nhận.", [["Thank you very much for your help.","Cảm ơn bạn rất nhiều vì đã giúp đỡ."],["You are welcome. My pleasure.","Không có gì. Tôi rất vui được giúp."],["I really appreciate your kindness, Anna.","Tôi thật sự trân trọng lòng tốt của bạn, Anna."]]],
  ["Xin lỗi và tha thứ", "Sorry dùng thân mật, I am sorry for + V-ing/danh từ, I apologize for... trang trọng, Excuse me dùng để gây chú ý, xin phép qua hoặc chưa nghe rõ, Pardon? khi nhờ nhắc lại. Đáp lại lời xin lỗi: That's all right, Never mind, No worries, I forgive you. Phân biệt sorry (xin lỗi/hối tiếc) với excuse me (xin phép).", [["I am sorry for being late.","Tôi xin lỗi vì đến muộn."],["Excuse me, could you say that again?","Xin lỗi, bạn có thể nói lại không?"],["Never mind, Tom. That's all right.","Đừng bận tâm, Tom. Không sao đâu."]]],
  ["Đề nghị, yêu cầu và xin phép", "Yêu cầu lịch sự: Could you...? Would you mind + V-ing? May I...? xin phép; đề nghị giúp: Shall I...? Would you like...? Let me help you. Đáp đồng ý: Sure, Of course, Certainly; từ chối lịch sự: I am afraid I can't, Sorry, I am busy now. Thêm please và thank you để câu mềm mại hơn.", [["Could you help me, please?","Bạn có thể giúp tôi được không?"],["Would you like some tea, Lan?","Lan có muốn uống trà không?"],["May I come in? - Of course, please do.","Tôi vào được không? - Tất nhiên, mời vào."]]],
  ["Ý kiến, đồng ý và không đồng ý", "Nêu ý kiến: I think..., In my opinion..., As far as I know...; đồng ý: I agree, That's right, Exactly; không đồng ý lịch sự: I see your point, but..., I am not sure about that, I disagree because... Tránh nói You are wrong trực tiếp trong giao tiếp lịch sự. Hỏi ý kiến: What do you think? How about you?", [["In my opinion, Kyoto is a beautiful city.","Theo tôi, Kyoto là một thành phố đẹp."],["I agree with you, Minh.","Tôi đồng ý với bạn, Minh."],["I see your point, but I think differently.","Tôi hiểu ý bạn, nhưng tôi nghĩ khác."]]],
  ["Mời, hẹn và chào tạm biệt", "Mời: Would you like to...? How about + V-ing? Shall we...?; nhận lời: I would love to, Sounds great; từ chối khéo: I would love to, but... Hẹn gặp: See you tomorrow, Let's meet at...; tạm biệt: Goodbye, See you later, Take care, Have a nice day/weekend. Chúc may mắn: Good luck! Chúc mừng: Congratulations!", [["Would you like to have dinner with us?","Bạn có muốn ăn tối cùng chúng tôi không?"],["Sounds great. See you at seven.","Nghe hay đấy. Gặp bạn lúc bảy giờ."],["Take care, Anna. Have a nice weekend!","Bảo trọng nhé Anna. Chúc cuối tuần vui vẻ!"]]]
 ],
 table: [["Chức năng","Mẫu câu","Đáp lại"],["Cảm ơn","Thank you very much.","You are welcome."],["Xin lỗi","I am sorry for being late.","Never mind."],["Đề nghị","Would you like some tea?","Yes, please. / No, thanks."],["Tạm biệt","See you later.","Take care!"]],
 mistakes: [
  ["How do you do? - I am fine, thanks.","How do you do? - How do you do?","How do you do khi mới gặp đáp lại bằng chính câu đó, không đáp I am fine."],
  ["Excuse me for being late.","I am sorry for being late.","Xin lỗi vì lỗi của mình dùng sorry, excuse me là xin phép/gây chú ý."],
  ["Would you like to drink tea? - Yes, I like.","Would you like some tea? - Yes, please.","Lời mời đáp Yes, please hoặc No, thanks."],
  ["I am very thank you for your help.","Thank you very much for your help.","Thank you là cụm cố định, nhấn mạnh bằng very much đặt sau, không dùng I am very thank you."]
 ],
 quiz: [
  ["Nice to meet you. - ___", ["Nice to meet you too.","I am fine.","Goodbye.","Sorry."], 0, "Đáp: Nice to meet you too. (Rất vui được gặp bạn - Tôi cũng vậy.)"],
  ["Thank you very much. - ___", ["Never mind.","You are welcome.","Excuse me.","See you."], 1, "You are welcome. (Cảm ơn - Không có gì.)"],
  ["I am sorry for being late. - ___", ["Yes, please.","Good luck.","Never mind.","Congratulations."], 2, "Never mind. (Xin lỗi đến muộn - Đừng bận tâm.)"],
  ["Would you like some tea? - ___", ["I am sorry.","How do you do?","Take care.","Yes, please."], 3, "Yes, please. (Mời trà - Vâng, cảm ơn.)"],
  ["How are you today? - ___", ["I am fine, thanks.","Nice to meet you.","You are welcome.","Pardon me."], 0, "I am fine, thanks. (Bạn khỏe không? - Tôi khỏe, cảm ơn.)"],
  ["___ , could you say that again?", ["Thank you","Excuse me","Goodbye","Congratulations"], 1, "Excuse me để nhờ nhắc lại. (Xin lỗi, bạn nói lại được không?)"],
  ["In my ___, Kyoto is beautiful.", ["mind","head","opinion","idea of me"], 2, "In my opinion. (Theo tôi, Kyoto đẹp.)"],
  ["Would you like to join us? - I would ___ to.", ["like love","loves","loving","love"], 3, "I would love to. (Bạn tham gia không? - Tôi rất muốn.)"],
  ["Good luck with your exam! - ___", ["Thank you.","Sorry.","Never mind.","Excuse me."], 0, "Thank you. (Chúc thi tốt - Cảm ơn.)"],
  ["May I come in? - ___", ["Never mind.","Of course, please do.","You are welcome.","See you later."], 1, "Of course, please do. (Tôi vào được không? - Tất nhiên.)"],
  ["See you tomorrow. - ___", ["Yes, please.","I agree.","Take care.","Sorry."], 2, "Take care. (Mai gặp nhé - Bảo trọng.)"],
  ["Congratulations on your success! - ___", ["Never mind.","Excuse me.","Pardon?","Thank you so much."], 3, "Thank you so much. (Chúc mừng thành công - Cảm ơn nhiều.)"]
 ],
 fill: [
  ["Điền đáp lại: Thank you. - You are ___.", "welcome", "You are welcome. (Không có gì.)"],
  ["Điền từ: I am ___ for being late.", "sorry", "I am sorry for being late. (Xin lỗi vì đến muộn.)"],
  ["Điền từ: Would you ___ some coffee?", "like", "Would you like some coffee? (Bạn muốn cà phê không?)"],
  ["Điền từ: Nice to ___ you.", "meet", "Nice to meet you. (Rất vui được gặp bạn.)"]
 ],
 arrange: [
  ["Thank you very much for your help.","Cảm ơn bạn rất nhiều vì đã giúp đỡ."],
  ["Could you help me, please?","Bạn có thể giúp tôi được không?"],
  ["Nice to meet you, Lan.","Rất vui được gặp bạn, Lan."]
 ],
 tf: [
  ["You are welcome is a reply to thank you.", true, "Đúng: đáp lại lời cảm ơn."],
  ["Excuse me is used to apologize for being late.", false, "Sai: xin lỗi đến muộn dùng I am sorry."],
  ["Would you like...? is used to offer or invite.", true, "Đúng: mời/đề nghị lịch sự."],
  ["How do you do? is answered with I am fine.", false, "Sai: đáp lại How do you do? khi mới gặp."]
 ]
},
29: {
 intro: "Tình huống giao tiếp là vận dụng mẫu câu vào bối cảnh thực tế như mua sắm, nhà hàng, khách sạn, hỏi đường, sân bay và bệnh viện. Mỗi tình huống có từ vựng và mẫu câu đặc thù, cùng cách đáp lại của nhân viên phục vụ mà bạn cần nghe hiểu. Học theo cặp hỏi - đáp sẽ giúp bạn tự tin xử lý tình huống thật khi đi du lịch, học tập và làm việc.",
 sections: [
  ["Mua sắm", "Hỏi giá: How much is this? Hỏi size/màu: Do you have this in a larger size/blue? Thử đồ: Can I try it on? - Fitting rooms are over there. Mặc cả, giảm giá: Is there a discount? Trả tiền: I will take it, Can I pay by card? - Cash or card? Đổi trả: I would like to return this, kèm hóa đơn receipt.", [["How much is this shirt?","Chiếc áo này giá bao nhiêu?"],["Can I try it on, please?","Tôi có thể thử nó không?"],["I will take it. Can I pay by card?","Tôi sẽ lấy cái này. Tôi trả bằng thẻ được không?"]]],
  ["Nhà hàng và quán cà phê", "Đặt bàn: I would like to book a table for two. Gọi món: I would like..., Can I have the menu, please? Hỏi món: What do you recommend? Yêu cầu đặc biệt: without sugar, less spicy. Tính tiền: Can I have the bill, please? - Here you are. Khen món: It is delicious.", [["I would like to book a table for two.","Tôi muốn đặt bàn cho hai người."],["Can I have the menu, please?","Cho tôi xem thực đơn được không?"],["Can we have the bill, please?","Cho chúng tôi hóa đơn được không?"]]],
  ["Khách sạn và lưu trú", "Đặt phòng: I would like a single/double room for two nights. Nhận phòng: I have a reservation under the name David. Hỏi tiện ích: Is breakfast included? Does the room have Wi-Fi? Trả phòng: I would like to check out. Yêu cầu thêm: Could I have an extra towel, please?", [["I have a reservation under the name David.","Tôi có đặt phòng dưới tên David."],["Is breakfast included in the price?","Giá đã bao gồm bữa sáng chưa?"],["I would like to check out, please.","Tôi muốn trả phòng."]]],
  ["Hỏi đường và giao thông", "Hỏi đường lịch sự: Excuse me, how can I get to the station? Is it far from here? Chỉ đường: Go straight, turn left/right at the corner, it is on your left, next to the bank, opposite the park. Hỏi phương tiện: Which bus goes to...? How long does it take? Mua vé: A single/return ticket to Kyoto, please.", [["Excuse me, how can I get to the station?","Xin lỗi, làm sao tôi đến được ga?"],["Go straight and turn left at the corner.","Đi thẳng rồi rẽ trái ở góc đường."],["A return ticket to Kyoto, please.","Cho tôi một vé khứ hồi đến Kyoto."]]],
  ["Sân bay, du lịch và khẩn cấp", "Sân bay: Where is the check-in desk? My flight is delayed/cancelled. Hải quan: I am here on holiday/for work. Khẩn cấp: Help! Call an ambulance/the police. Tôi bị mất hộ chiếu: I have lost my passport. Cần bác sĩ: I need a doctor, I have a fever/headache. Giữ bình tĩnh và nói ngắn gọn, rõ ràng.", [["Where is the check-in desk, please?","Quầy làm thủ tục ở đâu ạ?"],["I have lost my passport.","Tôi đã làm mất hộ chiếu."],["I need a doctor. I have a fever.","Tôi cần bác sĩ. Tôi bị sốt."]]],
  ["Điện thoại, công việc và hẹn gặp", "Nghe điện thoại: Hello, this is David speaking. May I speak to Lan? Để lại lời nhắn: Could you take a message? Hẹn gặp: Are you free on Friday? How about meeting at three? Dời hẹn: I am afraid I have to reschedule. Công việc: Could we discuss this later? I will send you an email.", [["Hello, this is David speaking.","Xin chào, David đang nghe đây."],["May I speak to Lan, please?","Cho tôi nói chuyện với Lan được không?"],["Are you free on Friday afternoon?","Chiều thứ Sáu bạn rảnh không?"]]]
 ],
 table: [["Tình huống","Hỏi","Đáp / mẫu liên quan"],["Mua sắm","How much is this?","It is 20 dollars."],["Nhà hàng","Can I have the bill?","Here you are."],["Khách sạn","Is breakfast included?","Yes, from 7 to 9."],["Hỏi đường","How can I get to the station?","Go straight, turn left."]],
 mistakes: [
  ["How much this shirt is?","How much is this shirt?","Câu hỏi trực tiếp đảo is lên trước chủ ngữ this shirt."],
  ["I want book a table.","I would like to book a table.","Dùng would like to + V lịch sự, không thiếu to."],
  ["Can I have bill?","Can I have the bill, please?","Cần mạo từ the trước bill và please cho lịch sự."],
  ["Where I can get to station?","How can I get to the station?","Hỏi cách đi dùng How can I get to...? và cần the."]
 ],
 quiz: [
  ["How much ___ this shirt?", ["is","are","does","do"], 0, "How much is this shirt? (Áo này bao nhiêu?)"],
  ["Can I ___ it on, please?", ["tries","try","trying yesterday","tried to"], 1, "Can I try it on? (Tôi thử được không?)"],
  ["I would like to book a table ___ two.", ["of","with","for","by"], 2, "a table for two. (Đặt bàn cho hai người.)"],
  ["Can we have the ___, please? (tính tiền)", ["menu book","ticket","room","bill"], 3, "the bill. (Cho chúng tôi hóa đơn.)"],
  ["I have a reservation ___ the name David.", ["under","on","at","with name"], 0, "under the name David. (Đặt phòng dưới tên David.)"],
  ["Is breakfast ___ in the price?", ["include","included","includes","including yesterday"], 1, "Is breakfast included? (Đã gồm bữa sáng chưa?)"],
  ["Excuse me, how can I ___ to the station?", ["goes","going","get","gets"], 2, "how can I get to...? (Làm sao đến ga?)"],
  ["Go straight and ___ left at the corner.", ["turns","turning","turned yesterday","turn"], 3, "Mệnh lệnh: turn left. (Đi thẳng rồi rẽ trái.)"],
  ["A return ticket ___ Kyoto, please.", ["to","for go","at","on"], 0, "a ticket to Kyoto. (Vé khứ hồi đến Kyoto.)"],
  ["I have lost my ___. (hộ chiếu)", ["ticket book","passport","menu","bill"], 1, "passport. (Tôi mất hộ chiếu.)"],
  ["May I speak ___ Lan, please?", ["with speak","at","to","for speak"], 2, "speak to Lan. (Cho tôi gặp Lan.)"],
  ["Are you ___ on Friday afternoon?", ["busy free","freely","freeing","free"], 3, "Are you free...? (Chiều thứ Sáu bạn rảnh không?)"]
 ],
 fill: [
  ["Điền từ: How ___ is this bag?", "much", "How much is this bag? (Túi này bao nhiêu?)"],
  ["Điền từ: Can I have the ___, please? (thực đơn)", "menu", "the menu. (Cho tôi thực đơn.)"],
  ["Điền từ: I would like to check ___, please. (trả phòng)", "out", "check out. (Tôi muốn trả phòng.)"],
  ["Điền từ: Go straight and turn ___ at the corner. (trái)", "left", "turn left. (Rẽ trái ở góc.)"]
 ],
 arrange: [
  ["How much is this shirt?","Chiếc áo này giá bao nhiêu?"],
  ["Can I have the bill, please?","Cho tôi hóa đơn được không?"],
  ["I have a reservation under the name David.","Tôi có đặt phòng dưới tên David."]
 ],
 tf: [
  ["Can I try it on? is used when shopping for clothes.", true, "Đúng: xin thử quần áo."],
  ["The bill is the list of food in a restaurant.", false, "Sai: bill là hóa đơn, menu là thực đơn."],
  ["Check out means leave a hotel and pay.", true, "Đúng: trả phòng khách sạn."],
  ["A single ticket is for going and returning.", false, "Sai: single là một chiều, return là khứ hồi."]
 ]
},
30: {
 intro: "Thành ngữ là cụm từ nghĩa bóng không suy ra từ từng chữ, còn tục ngữ là câu nói ngắn chứa bài học kinh nghiệm của cộng đồng. Dùng đúng thành ngữ giúp tiếng Anh tự nhiên, sinh động, nhưng lạm dụng hoặc dùng sai ngữ cảnh sẽ gây khó hiểu. Unit này phân loại theo chủ đề đời sống, học tập, công việc và kèm tục ngữ phổ biến nhất với nghĩa tiếng Việt tương đương.",
 sections: [
  ["Thành ngữ về cảm xúc và con người", "On cloud nine nghĩa hạnh phúc tột độ, down in the dumps là buồn chán, a couch potato là người lười chỉ thích xem TV, a bookworm là mọt sách. Nhóm này mô tả tính cách, trạng thái rất sinh động trong giao tiếp thân mật. Chú ý sắc thái: couch potato mang tính chê nhẹ.", [["Lan was on cloud nine after passing the exam.","Lan hạnh phúc tột độ sau khi đậu kỳ thi."],["Minh is a bookworm; he reads every day.","Minh là mọt sách; cậu ấy đọc sách mỗi ngày."],["Tom felt down in the dumps yesterday.","Hôm qua Tom cảm thấy buồn chán."]]],
  ["Thành ngữ về thời gian và cơ hội", "Once in a blue moon là rất hiếm khi, in the nick of time là vừa kịp lúc, kill time là giết thời gian, a golden opportunity là cơ hội vàng. Better late than never là thà muộn còn hơn không. Nhóm này hay gặp trong văn nói và bài đọc hiểu.", [["We eat out once in a blue moon.","Chúng tôi rất hiếm khi ăn ngoài."],["David arrived in the nick of time.","David đến vừa kịp lúc."],["Do not miss this golden opportunity, Anna.","Đừng bỏ lỡ cơ hội vàng này, Anna."]]],
  ["Thành ngữ về công việc và học tập", "Hit the books là bắt đầu học chăm, burn the midnight oil là thức khuya làm việc/học, learn by heart là học thuộc lòng, piece of cake là dễ như ăn bánh, break the ice là phá vỡ sự ngượng ngùng ban đầu. Các cụm này xuất hiện dày đặc trong môi trường học đường và công sở.", [["It is time to hit the books, Minh.","Đã đến lúc học bài rồi, Minh."],["The test was a piece of cake for Lan.","Bài kiểm tra dễ như ăn bánh với Lan."],["A funny story helped break the ice.","Một câu chuyện vui đã giúp phá vỡ sự ngượng ngùng."]]],
  ["Thành ngữ về tiền bạc và đời sống", "Cost an arm and a leg là đắt cắt cổ, save for a rainy day là tiết kiệm phòng lúc khó khăn, make ends meet là xoay xở đủ sống, under the weather là cảm thấy không khỏe. Nghĩa bóng hoàn toàn khác nghĩa đen nên phải học cả cụm kèm ví dụ. Tránh dịch word-by-word sang tiếng Việt.", [["That car costs an arm and a leg.","Chiếc xe đó đắt cắt cổ."],["David saves money for a rainy day.","David tiết kiệm tiền phòng lúc khó khăn."],["Anna is feeling under the weather today.","Hôm nay Anna cảm thấy không khỏe."]]],
  ["Tục ngữ về nỗ lực và kiên nhẫn", "Practice makes perfect (có công mài sắt có ngày nên kim), No pain, no gain (không chịu khó thì không thành công), Actions speak louder than words (hành động hơn lời nói), Where there is a will, there is a way (có chí thì nên). Tục ngữ thường dùng để khuyên nhủ, kết bài luận hoặc động viên. Dùng nguyên câu, không tự sửa chữ.", [["Practice makes perfect, so keep speaking English.","Có công mài sắt có ngày nên kim, hãy cứ nói tiếng Anh."],["Actions speak louder than words.","Hành động có giá trị hơn lời nói."],["Where there is a will, there is a way.","Có chí thì nên."]]],
  ["Tục ngữ về cẩn trọng và quan hệ", "Look before you leap (uốn lưỡi bảy lần trước khi nói / nghĩ kỹ trước khi làm), Better safe than sorry (cẩn tắc vô áy náy), A friend in need is a friend indeed (bạn lúc hoạn nạn mới là bạn thật), Honesty is the best policy (thật thà là thượng sách). Nhóm này chứa bài học ứng xử phổ quát, dễ liên hệ với tục ngữ Việt tương đương.", [["Better safe than sorry, so check again.","Cẩn tắc vô áy náy, hãy kiểm tra lại."],["A friend in need is a friend indeed.","Bạn lúc hoạn nạn mới là bạn thật."],["Honesty is the best policy.","Thật thà là thượng sách."]]],
  ["Cách dùng đúng ngữ cảnh", "Thành ngữ hợp văn nói, văn thân mật và bài viết sáng tạo, hạn chế trong văn bản học thuật trang trọng, hợp đồng, báo cáo khoa học. Mỗi thành ngữ có sắc thái khen/chê/hài hước riêng, cần kiểm tra ví dụ trước khi dùng. Học theo chủ đề và tự đặt câu về bản thân sẽ nhớ lâu hơn học danh sách rời rạc.", [["Let us call it a day and go home.","Hãy kết thúc công việc hôm nay và về nhà."],["Tom let the cat out of the bag about the party.","Tom lỡ tiết lộ bí mật về bữa tiệc."],["Lan has a heart of gold.","Lan có tấm lòng vàng, rất tốt bụng."]]]
 ],
 table: [["Thành ngữ / tục ngữ","Nghĩa","Chủ đề"],["a piece of cake","dễ như ăn bánh","học tập / công việc"],["once in a blue moon","rất hiếm khi","thời gian"],["under the weather","không khỏe","sức khỏe"],["Practice makes perfect","có công mài sắt có ngày nên kim","tục ngữ nỗ lực"]],
 mistakes: [
  ["The exam was a piece of bread.","The exam was a piece of cake.","Thành ngữ cố định là a piece of cake, không đổi cake thành bread."],
  ["I feel under weather today.","I feel under the weather today.","Cụm cố định có the: under the weather."],
  ["Practice make perfect.","Practice makes perfect.","Chủ ngữ practice số ít nên động từ makes, và tục ngữ giữ nguyên dạng."],
  ["That bag costs an arm and leg.","That bag costs an arm and a leg.","Thiếu a trước leg trong cụm cố định."]
 ],
 quiz: [
  ["A piece of cake means ___.", ["very easy","very delicious","a birthday party","very expensive"], 0, "very easy. (Dễ như ăn bánh.)"],
  ["Once in a blue moon means ___.", ["every night","very rarely","at midnight","once a month"], 1, "very rarely. (Rất hiếm khi.)"],
  ["Under the weather means ___.", ["in the rain","very happy","not feeling well","very cold"], 2, "not feeling well. (Cảm thấy không khỏe.)"],
  ["Hit the books means ___.", ["throw books away","buy books","read a story","start studying"], 3, "start studying. (Bắt đầu học bài.)"],
  ["Cost an arm and a leg means ___.", ["be very expensive","be very cheap","hurt your body","be free"], 0, "be very expensive. (Đắt cắt cổ.)"],
  ["Practice makes ___ .", ["perfectly","perfect","perfection day","a perfect"], 1, "Practice makes perfect. (Có công mài sắt có ngày nên kim.)"],
  ["A bookworm is a person who ___.", ["sells books","hates reading","reads a lot","writes worms"], 2, "reads a lot. (Mọt sách.)"],
  ["Break the ice means ___.", ["make ice cubes","start a fight","end a meeting","ease initial awkwardness"], 3, "ease initial awkwardness. (Phá vỡ ngượng ngùng ban đầu.)"],
  ["Better safe than ___ .", ["sorry","happy","late","rich"], 0, "Better safe than sorry. (Cẩn tắc vô áy náy.)"],
  ["On cloud nine means ___.", ["very sad","extremely happy","very tired","in the sky"], 1, "extremely happy. (Hạnh phúc tột độ.)"],
  ["Save for a rainy day means save for ___.", ["a holiday trip","rainy weather","future difficulties","a new umbrella"], 2, "future difficulties. (Tiết kiệm phòng khó khăn.)"],
  ["Actions speak louder than ___ .", ["voices","songs","people","words"], 3, "Actions speak louder than words. (Hành động hơn lời nói.)"]
 ],
 fill: [
  ["Điền từ: The test was a piece of ___.", "cake", "a piece of cake. (Bài kiểm tra dễ như ăn bánh.)"],
  ["Điền từ: Practice makes ___.", "perfect", "Practice makes perfect. (Có công mài sắt có ngày nên kim.)"],
  ["Điền từ: I feel under the ___ today.", "weather", "under the weather. (Tôi cảm thấy không khỏe.)"],
  ["Điền từ: Better late than ___.", "never", "Better late than never. (Thà muộn còn hơn không.)"]
 ],
 arrange: [
  ["Practice makes perfect every day.","Luyện tập mỗi ngày sẽ thành thạo."],
  ["The test was a piece of cake.","Bài kiểm tra dễ như ăn bánh."],
  ["Actions speak louder than words.","Hành động có giá trị hơn lời nói."]
 ],
 tf: [
  ["An idiom's meaning is usually not literal.", true, "Đúng: thành ngữ mang nghĩa bóng."],
  ["A piece of cake means a delicious dessert only.", false, "Sai: nghĩa thành ngữ là rất dễ."],
  ["Proverbs often give advice or a life lesson.", true, "Đúng: tục ngữ chứa bài học kinh nghiệm."],
  ["Idioms are best used heavily in formal contracts.", false, "Sai: văn trang trọng nên hạn chế thành ngữ."]
 ]
}
};
const UNIT_BOOK_EXTRA_1={
1:{sections:[
["Bảng chữ cái, nguyên âm và phụ âm","Tiếng Anh có 26 chữ cái. Năm chữ nguyên âm là A, E, I, O, U; chữ Y đôi khi cũng phát âm như nguyên âm, ví dụ trong từ happy. Các chữ còn lại là phụ âm. Khi đánh vần tên, hãy đọc từng chữ cái rõ ràng và có thể thêm một từ quen thuộc để người nghe khỏi nhầm, chẳng hạn B như trong boy. Chữ cái viết hoa dùng ở đầu câu, trong tên riêng và đại từ I.",[["My name is Lan. L-A-N.","Tên tôi là Lan. L-A-N."],["A, E, I, O and U are vowels.","A, E, I, O và U là các nguyên âm."],["Please spell your name slowly.","Vui lòng đánh vần tên của bạn chậm rãi."]]],
["Số đếm và số thứ tự","Số đếm trả lời câu hỏi bao nhiêu: one, two, three, ten, twenty. Số thứ tự chỉ vị trí trong một dãy: first, second, third, fourth, tenth. Hầu hết số thứ tự thêm -th vào số đếm, nhưng first, second, third, fifth, eighth, ninth và twelfth là các dạng đặc biệt cần nhớ. Khi viết ngày tháng hoặc tầng nhà, người ta thường dùng số thứ tự, ví dụ the second floor.",[["David has three books.","David có ba quyển sách."],["Anna is the first student in the line.","Anna là học sinh đầu tiên trong hàng."],["Our classroom is on the second floor.","Lớp học của chúng tôi ở tầng hai."]]]
],quiz:[
["Which letters are vowels? A, E, I, O, ___",["U","B","M","S"],0,"Năm nguyên âm là A, E, I, O, U. Câu đúng: Which letters are vowels? A, E, I, O, U? — Những chữ nào là nguyên âm? A, E, I, O, U?"],
["Lan is number one in the line. She is ___ .",["the first","the one","firstly","a first"],0,"Vị trí số một là the first. Câu đúng: She is the first. — Cô ấy là người đầu tiên."],
["How do you spell ___ name? — T-O-M.",["your","you","yours","you're"],0,"Trước danh từ name cần tính từ sở hữu your. Câu đúng: How do you spell your name? — Bạn đánh vần tên của mình thế nào?"],
["Minh has ___ apples: one, two, three, four, five.",["five","fifth","the fifth","fives"],0,"Đếm số lượng dùng số đếm five. Câu đúng: Minh has five apples. — Minh có năm quả táo."]
],fill:[
["Write the ordinal number: three → ___","third","Số thứ tự của three là third, nghĩa là thứ ba."],
["Complete the alphabet: A, B, C, ___, E","D","Chữ cái sau C là D trong bảng chữ cái tiếng Anh."]
],arrange:[
["Tom is the second student in the class.","Tom là học sinh thứ hai trong lớp."]
],tf:[
["The letter Y is always a consonant in every English word.",false,"Y đôi khi phát âm như nguyên âm, ví dụ happy, nên nhận định này sai."],
["We use ordinal numbers to show position, for example first and second.",true,"Số thứ tự chỉ vị trí trong một dãy, ví dụ first là thứ nhất và second là thứ hai."]
],skills:{listen:["Nghe bạn học đánh vần một tên riêng gồm 4 đến 6 chữ cái, viết lại tên đó rồi đánh vần ngược lại để kiểm tra.","Nghe đọc năm số đếm và năm số thứ tự lẫn lộn, giơ tay khi nghe số thứ tự và nói lại số đó."],read:["Nối nửa câu: ghép 6 nửa câu đầu với nửa câu sau cho hợp nghĩa, ví dụ My name is... nối với Lan, rồi đọc to cả câu hoàn chỉnh.","Sắp xếp hội thoại: xếp 6 câu chào hỏi và đánh vần tên bị xáo trộn thành một đoạn hội thoại đúng thứ tự."],write:["Viết giờ bằng chữ: đổi 7:00, 8:30 và 9:15 thành câu đầy đủ, ví dụ It is seven o'clock.","Điền chữ cái còn thiếu để hoàn thành tên năm bạn trong lớp, rồi viết hoa chữ cái đầu của mỗi tên.","Viết 4 câu giới thiệu bản thân có tên đánh vần từng chữ, tuổi bằng số đếm và vị trí của bạn trong hàng bằng số thứ tự."]}},

2:{sections:[
["Đại từ bất định, nghi vấn và quan hệ","Đại từ bất định chỉ người hoặc vật không xác định: someone, anyone, everyone, something, nothing. Trong câu phủ định và câu hỏi, ta thường dùng anyone và anything; everyone và everything dùng khi nói về toàn bộ. Đại từ nghi vấn dùng để hỏi: who hỏi người, what hỏi vật, which hỏi lựa chọn, whose hỏi sở hữu. Đại từ quan hệ who, which, that nối một mệnh đề phụ vào danh từ đứng trước để bổ sung thông tin.",[["Someone is at the door.","Có ai đó ở cửa."],["Whose bag is this?","Cái túi này là của ai?"],["The girl who sits near Lan is Anna.","Cô gái ngồi gần Lan là Anna."]]],
["Chức năng của từng loại đại từ","Đại từ nhân xưng làm chủ ngữ hoặc tân ngữ: I, you, he, him, them. Đại từ sở hữu đứng một mình thay cho cụm sở hữu: mine, yours, hers. Đại từ phản thân như myself, yourself nhấn mạnh chủ ngữ tự làm việc gì. Đại từ chỉ định this, that, these, those chỉ vị trí gần hay xa, còn đại từ bất định và quan hệ giúp câu tránh lặp lại danh từ. Chọn đúng loại đại từ giúp câu ngắn gọn mà vẫn rõ nghĩa.",[["This book is mine, not yours.","Quyển sách này là của tôi, không phải của bạn."],["David taught himself to cook.","David tự học nấu ăn."],["Those are Minh's shoes over there.","Đôi giày ở đằng kia là của Minh."]]]
],quiz:[
["Is there ___ in the classroom? I need some help.",["anyone","someone","everyone","no one"],0,"Câu hỏi dùng anyone. Câu đúng: Is there anyone in the classroom? — Có ai trong lớp không?"],
["___ jacket is this? — It is Anna's.",["Whose","Who","Which of","Whom"],0,"Hỏi sở hữu dùng whose. Câu đúng: Whose jacket is this? — Chiếc áo khoác này là của ai?"],
["The book ___ Tom bought yesterday is very interesting.",["that","who","whose","whom"],0,"Danh từ chỉ vật the book dùng đại từ quan hệ that hoặc which. Câu đúng: The book that Tom bought yesterday is very interesting. — Quyển sách Tom mua hôm qua rất thú vị."],
["Lan did the homework by ___ . Nobody helped her.",["herself","her","she","hers"],0,"Tự làm một mình dùng phản thân herself. Câu đúng: Lan did the homework by herself. — Lan tự làm bài tập về nhà."]
],fill:[
["Complete with an indefinite pronoun: I cannot see ___ in the dark room.","anyone","Trong câu phủ định cannot see dùng anyone, nghĩa là không thấy ai."],
["Complete with a relative pronoun: The man ___ lives next door is a teacher.","who","Danh từ chỉ người the man dùng đại từ quan hệ who."]
],arrange:[
["Everyone in the class likes the new teacher.","Mọi người trong lớp đều thích giáo viên mới."]
],tf:[
["We usually use anything in negative sentences and questions.",true,"Anything thường dùng trong câu phủ định và câu hỏi, ví dụ I do not have anything."],
["A possessive pronoun like mine must always stand before a noun.",false,"Mine đứng một mình thay cho cụm sở hữu, còn my mới đứng trước danh từ."]
],skills:{listen:["Nghe một đoạn hội thoại hỏi đáp về đồ vật trong lớp, ghi lại ai sở hữu món đồ nào bằng whose và mine/yours/hers.","Nghe 6 câu có someone, anyone, everyone, nothing và chọn tranh hoặc tình huống khớp với mỗi câu."],read:["Đọc đoạn văn ngắn và gạch chân mọi đại từ, rồi ghi bên cạnh mỗi đại từ thuộc loại nào và thay cho danh từ nào.","Đọc hai câu rời và nối thành một câu bằng who, which hoặc that sao cho nghĩa không đổi."],write:["Viết 5 câu hỏi dùng who, what, which, whose và where về một người bạn mới.","Viết đoạn 4 câu về lớp học dùng someone, everyone, nothing và anything đúng ngữ cảnh.","Viết lại 3 cặp câu thành câu có đại từ quan hệ who/which/that, gạch chân mệnh đề quan hệ."]}},

3:{sections:[
["The + tính từ chỉ nhóm người, họ gia đình, báo/tổ chức, loài, phương hướng và N + of + N","Khi the đứng trước một tính từ, cụm này chỉ cả một nhóm người có chung đặc điểm và luôn đi với động từ số nhiều: the young, the old, the rich, the poor. Để chỉ cả một gia đình theo họ, ta thêm -s vào họ và dùng the ở trước: the Nguyens nghĩa là gia đình nhà Nguyễn, động từ cũng chia số nhiều. Tên báo và nhiều tổ chức thường có the như the Times, the United Nations, nhưng tên tạp chí và công ty thường không. Khi nói về cả một loài, ta có thể dùng the + danh từ số ít như the tiger; phương hướng và vị trí đặc biệt cũng dùng the: the north, on the left, in the middle. Cụm danh từ + of + danh từ như the roof of the house cho thấy quan hệ sở hữu hoặc bộ phận của một vật.",[["The young learn new technology quickly.","Người trẻ học công nghệ mới rất nhanh."],["The Nguyens live near our school.","Gia đình nhà Nguyễn sống gần trường của chúng tôi."],["The tiger lives in the north of the country.","Loài hổ sống ở phía bắc của đất nước."],["The roof of the house is red.","Mái của ngôi nhà màu đỏ."]]],
["Hospital, school, church, prison: mục đích hay địa điểm","Khi đến bệnh viện để chữa bệnh, đến trường để học, đến nhà thờ để dự lễ hay vào tù vì bị giam, ta không dùng the: go to hospital, go to school, go to church, in prison. Khi nói về tòa nhà hay đến đó với mục đích khác, ta dùng the: go to the hospital to visit Anna, the school is old. Điểm mấu chốt là mục đích chính của nơi đó so với việc chỉ coi nó là một địa điểm. Cách phân biệt tương tự cũng gặp ở bed, work và home trong nhiều ngữ cảnh.",[["Minh goes to school by bus every day.","Minh đi học bằng xe buýt mỗi ngày."],["Lan went to the hospital to visit her friend.","Lan đến bệnh viện để thăm bạn của cô ấy."],["They go to church on Sunday morning.","Họ đi lễ nhà thờ vào sáng Chủ nhật."]]]
],quiz:[
["___ rich should share more with the poor.",["The","A","An","Some of"],0,"The + tính từ rich chỉ nhóm người giàu và đi với động từ số nhiều. Câu đúng: The rich should share more with the poor. — Người giàu nên chia sẻ nhiều hơn với người nghèo."],
["___ live in the house at the end of the street. Their family name is Tran.",["The Trans","The Tran","Tran family is","A Trans"],0,"Cả gia đình theo họ dùng the + họ thêm -s. Câu đúng: The Trans live in the house at the end of the street. — Gia đình nhà Trần sống trong ngôi nhà ở cuối phố."],
["David was ill, so he went to ___ for treatment.",["hospital","the hospital building","a hospital roof","hospitals"],0,"Đến bệnh viện để chữa bệnh thì không dùng the. Câu đúng: He went to hospital for treatment. — Anh ấy vào bệnh viện để điều trị."],
["Look at ___ of the mountain. It is covered with snow.",["the top","a tops","top of a","the tops"],0,"Cụm the top of + danh từ chỉ phần trên cùng của một vật xác định. Câu đúng: Look at the top of the mountain. — Hãy nhìn đỉnh núi."]
],fill:[
["Complete: ___ old need our care and respect. (the + adjective)","The","The old chỉ nhóm người cao tuổi nói chung."],
["Complete: Anna went to ___ to visit her sick grandmother, not for treatment herself.","the hospital","Đến bệnh viện để thăm người khác là đến một địa điểm cụ thể nên dùng the hospital."]
],arrange:[
["The students of this school wear blue uniforms.","Học sinh của trường này mặc đồng phục màu xanh dương."]
],tf:[
["The young is followed by a plural verb because it means young people in general.",true,"The + tính từ chỉ nhóm người nên động từ chia số nhiều, ví dụ The young are energetic."],
["Go to school and go to the school always mean exactly the same thing.",false,"Go to school là đi học theo mục đích, còn go to the school là đến tòa nhà trường vì việc khác."]
],skills:{listen:["Nghe 6 câu về hospital, school, church và prison, quyết định người nói đến đó vì mục đích chính hay chỉ đến địa điểm.","Nghe chỉ đường có the north, on the left, in the middle và vẽ lại vị trí các tòa nhà trên bản đồ đơn giản."],read:["Đọc đoạn văn về một thị trấn, khoanh các cụm the + tính từ chỉ nhóm người và cụm danh từ + of + danh từ, giải thích nghĩa từng cụm.","Đọc tên các báo, tổ chức, loài vật và phương hướng trong bài, phân loại mục nào cần the và mục nào không."],write:["Viết 4 câu dùng the young, the old, the rich, the poor với động từ số nhiều.","Viết đoạn ngắn giới thiệu một gia đình theo họ ở dạng số nhiều và ngôi nhà của họ bằng cụm danh từ + of + danh từ.","Viết 4 cặp câu đối lập go to school / go to the school và go to hospital / go to the hospital, ghi rõ mục đích mỗi câu."]}},

4:{sections:[
["Most, mostly và almost","Most có nghĩa là hầu hết hoặc phần lớn nhất: most students, most of the time, the most interesting. Mostly là trạng từ nghĩa là chủ yếu, phần lớn là: The class is mostly girls. Almost nghĩa là gần như, suýt nữa: almost finished, almost every day. Ba từ này dễ nhầm vì hình thức giống nhau nhưng chức năng khác nhau: most thường đi với danh từ hoặc đứng đầu cụm so sánh nhất, mostly bổ nghĩa cho cả câu, còn almost đứng trước tính từ, trạng từ hoặc số lượng.",[["Most students in this class ride bicycles.","Hầu hết học sinh trong lớp này đi xe đạp."],["The bag is mostly empty.","Cái túi gần như trống, phần lớn là trống."],["Lan has almost finished her homework.","Lan đã gần làm xong bài tập về nhà."]]],
["Another, other, others, the other và the others","Another dùng với danh từ số ít đếm được khi nói thêm một cái nữa hoặc một cái khác chưa xác định: another cup. Other đi với danh từ số nhiều hoặc không đếm được: other students, other information. Others đứng một mình thay cho other + danh từ số nhiều. The other chỉ cái còn lại duy nhất trong hai cái, còn the others chỉ tất cả những cái còn lại trong một nhóm xác định. Hãy tự hỏi: số ít hay số nhiều, đã xác định hay chưa, còn một hay còn nhiều.",[["Would you like another cup of tea?","Bạn có muốn thêm một tách trà nữa không?"],["Some students are here; the others are outside.","Một số học sinh ở đây; những bạn còn lại ở ngoài."],["I have two pens. One is blue and the other is black.","Tôi có hai cây bút. Một cây màu xanh và cây còn lại màu đen."]]]
],quiz:[
["___ students passed the test. Only two failed.",["Most","Mostly","Almost","The most of"],0,"Trước danh từ số nhiều students dùng most nghĩa hầu hết. Câu đúng: Most students passed the test. — Hầu hết học sinh đã đỗ bài kiểm tra."],
["David is ___ ready. He just needs to put on his shoes.",["almost","most","mostly of","the most"],0,"Trước tính từ ready dùng almost nghĩa gần như. Câu đúng: David is almost ready. — David gần như đã sẵn sàng."],
["This shirt is too small. Please show me ___ one.",["another","other","others","the others"],0,"Một cái khác số ít chưa xác định dùng another. Câu đúng: Please show me another one. — Vui lòng cho tôi xem một cái khác."],
["Anna and Lan are here, but where are ___ ?",["the others","another","other one","the other"],0,"Tất cả những người còn lại trong nhóm xác định dùng the others. Câu đúng: Where are the others? — Những người còn lại ở đâu?"]
],fill:[
["Complete: The soup is ___ water, with very few vegetables. (mostly / almost)","mostly","Mostly nghĩa là chủ yếu, phần lớn là nước."],
["Complete: I do not like this book. Do you have ___ books about animals?","other","Other đi với danh từ số nhiều books."]
],arrange:[
["Most of my friends live near the school.","Hầu hết bạn bè của tôi sống gần trường."]
],tf:[
["Almost means nearly, for example almost finished.",true,"Almost nghĩa là gần như, ví dụ almost finished là gần xong."],
["Another can stand directly before a plural noun, for example another books.",false,"Another chỉ đi với danh từ số ít đếm được; với số nhiều phải dùng other books."]
],skills:{listen:["Nghe 6 câu có most, mostly, almost và ghi lại từ nghe được cùng nghĩa tiếng Việt của từng câu.","Nghe đoạn hội thoại mua sắm chọn giữa hai món đồ, xác định món nào là the other và những món còn lại là the others."],read:["Đọc đoạn văn và điền another, other, others, the other, the others vào 5 chỗ trống, giải thích vì sao chọn mỗi từ.","Đọc biểu đồ thói quen của lớp và viết lại thông tin bằng most, mostly và almost."],write:["Viết 3 câu phân biệt most, mostly, almost về lớp học của bạn, mỗi từ một câu.","Viết đoạn 4 câu về hai cây bút hoặc hai quyển sách dùng one... the other...","Viết đoạn ngắn về một nhóm bạn dùng some..., others... và the others... đúng nghĩa."]}},

5:{sections:[
["Hiện tại đơn chỉ nghề nghiệp và nguồn gốc","Hiện tại đơn dùng để nói sự thật ổn định lâu dài như nghề nghiệp, nơi ở và nguồn gốc. Ta nói She is a teacher, He works in a bank, They come from Vietnam. Động từ be chia theo chủ ngữ, còn động từ thường thêm -s hoặc -es khi chủ ngữ là he, she, it. Những thông tin này không chỉ đúng ở giây phút nói mà đúng trong một thời gian dài, vì vậy không dùng hiện tại tiếp diễn.",[["Anna is a doctor at a big hospital.","Anna là bác sĩ tại một bệnh viện lớn."],["Tom comes from Canada.","Tom đến từ Canada."],["Minh works in a small office near his home.","Minh làm việc trong một văn phòng nhỏ gần nhà."]]],
["Hiện tại đơn trong bình phẩm trực tiếp","Khi bình luận trực tiếp một trận đấu, một buổi trình diễn hay hướng dẫn từng bước, người nói dùng hiện tại đơn cho hành động vừa xảy ra ngay trước mắt: He passes the ball, Lan scores! Cách dùng này khác với hiện tại tiếp diễn vốn mô tả hành động đang diễn ra quanh thời điểm nói. Bình phẩm viên cần câu ngắn, nhanh, nên hiện tại đơn rất phù hợp. Tựa đề báo và hướng dẫn nấu ăn cũng thường dùng hiện tại đơn theo cách tương tự.",[["Tom passes the ball to Minh.","Tom chuyền bóng cho Minh."],["Lan runs fast and scores a goal!","Lan chạy nhanh và ghi một bàn thắng!"],["First, you add the sugar and mix well.","Đầu tiên, bạn cho đường vào và trộn đều."]]]
],quiz:[
["Anna ___ from Vietnam, but she lives in Japan now.",["comes","is coming from","come","came from every day"],0,"Nguồn gốc là sự thật ổn định nên dùng hiện tại đơn comes. Câu đúng: Anna comes from Vietnam. — Anna đến từ Việt Nam."],
["Listen to the commentator: Minh ___ the ball and scores!",["kicks","kick","is kick","kicked yesterday"],0,"Bình phẩm trực tiếp dùng hiện tại đơn, chủ ngữ số ít thêm -s. Câu đúng: Minh kicks the ball and scores! — Minh sút bóng và ghi bàn!"],
["David ___ as a designer in a small company.",["works","work","working","are work"],0,"Nghề nghiệp lâu dài dùng hiện tại đơn works với chủ ngữ số ít. Câu đúng: David works as a designer. — David làm nhà thiết kế."],
["Water ___ at 100 degrees Celsius.",["boils","boil","is boil","boiling always"],0,"Sự thật khoa học dùng hiện tại đơn boils. Câu đúng: Water boils at 100 degrees Celsius. — Nước sôi ở 100 độ C."]
],fill:[
["Complete with the present simple: Lan ___ (teach) English at a primary school.","teaches","Nghề nghiệp lâu dài, chủ ngữ Lan số ít nên teach thêm -es thành teaches."],
["Complete the live commentary: Anna ___ (catch) the ball and throws it to Tom!","catches","Bình phẩm trực tiếp dùng hiện tại đơn catches."]
],arrange:[
["My father works in a factory near our house.","Bố của tôi làm việc trong một nhà máy gần nhà chúng tôi."]
],tf:[
["We use the present simple for jobs and origins because they are long-term facts.",true,"Nghề nghiệp và nguồn gốc là sự thật ổn định lâu dài nên dùng hiện tại đơn."],
["Sports commentators usually use the past simple for actions happening right now in a live match.",false,"Bình luận trực tiếp thường dùng hiện tại đơn cho hành động vừa xảy ra trước mắt."]
],skills:{listen:["Nghe giới thiệu 4 người về nghề nghiệp và quê quán, điền bảng tên, nghề, nơi đến từ.","Nghe bình luận một đoạn trận đấu ngắn và ghi lại 4 động từ hiện tại đơn mà bình luận viên dùng."],read:["Đọc hồ sơ ngắn của 3 người, gạch chân câu chỉ nghề nghiệp và nguồn gốc, rồi trả lời ai làm gì và đến từ đâu.","Đọc một đoạn bình phẩm trận đấu và sắp xếp các hành động theo đúng thứ tự xảy ra."],write:["Viết đoạn giới thiệu 5 câu về một người bạn gồm nghề nghiệp, nơi làm việc và quê quán.","Viết 5 câu bình phẩm trực tiếp cho một tình huống thể thao tưởng tượng bằng hiện tại đơn.","Viết hướng dẫn 4 bước làm một món ăn đơn giản bằng hiện tại đơn, bắt đầu bằng First,..."]}},

6:{sections:[
["Hiện tại tiếp diễn chỉ sự thay đổi dần của thói quen","Ngoài hành động đang xảy ra, hiện tại tiếp diễn còn diễn tả một thói quen hoặc tình hình đang thay đổi dần theo thời gian: More people are riding bicycles, The weather is getting warmer. Các dấu hiệu thường gặp là gradually, slowly, these days, more and more. Điểm khác với hiện tại đơn là hiện tại đơn nói thói quen ổn định, còn dạng tiếp diễn nhấn mạnh quá trình chuyển biến chưa kết thúc. Động từ get + tính từ so sánh hơn rất hay dùng trong mẫu này.",[["The days are getting longer in spring.","Ngày đang dần dài hơn vào mùa xuân."],["More students are learning English online these days.","Ngày nay ngày càng nhiều học sinh học tiếng Anh trực tuyến."],["Lan is gradually becoming more confident.","Lan đang dần trở nên tự tin hơn."]]],
["Continuously và hành động kéo dài không ngừng","Trạng từ continuously nghĩa là liên tục không ngừng nghỉ, thường đi với hiện tại tiếp diễn hoặc hiện tại hoàn thành tiếp diễn để nhấn mạnh hành động kéo dài suốt một khoảng thời gian. Ví dụ It has been raining continuously since morning. Cần phân biệt với continually, vốn chỉ việc lặp đi lặp lại nhiều lần có ngắt quãng. Khi muốn nhấn mạnh không hề dừng lại, continuously là lựa chọn chính xác.",[["It has been raining continuously since morning.","Trời đã mưa liên tục không ngừng từ sáng."],["The baby is crying continuously.","Em bé đang khóc liên tục không ngừng."],["Tom worked continuously for three hours.","Tom đã làm việc liên tục suốt ba giờ."]]]
],quiz:[
["The weather is ___ warmer every week now.",["getting","get","gets always","got yesterday"],0,"Thay đổi dần dùng hiện tại tiếp diễn is getting. Câu đúng: The weather is getting warmer. — Thời tiết đang dần ấm hơn."],
["More and more people ___ bicycles to work these days.",["are riding","ride always in the past","rides","rode tomorrow"],0,"Xu hướng đang thay đổi dùng are riding. Câu đúng: More and more people are riding bicycles to work these days. — Ngày càng nhiều người đạp xe đi làm."],
["It has been snowing ___ since last night, without a break.",["continuously","continuous","continue","continual"],0,"Bổ nghĩa cho hành động kéo dài không ngừng dùng trạng từ continuously. Câu đúng: It has been snowing continuously since last night. — Tuyết đã rơi liên tục từ tối qua."],
["Minh ___ more confident gradually as he practises speaking.",["is becoming","become","becomes yesterday","become always"],0,"Quá trình thay đổi dần dùng is becoming. Câu đúng: Minh is becoming more confident gradually. — Minh đang dần tự tin hơn."]
],fill:[
["Complete: Prices ___ (rise) gradually this year.","are rising","Thay đổi dần trong năm nay dùng hiện tại tiếp diễn are rising."],
["Complete: The phone rang ___ for five minutes and nobody answered. (continuously / continuous)","continuously","Cần trạng từ continuously để bổ nghĩa cho rang."]
],arrange:[
["Our town is slowly becoming cleaner and greener.","Thị trấn của chúng tôi đang dần trở nên sạch hơn và xanh hơn."]
],tf:[
["The present continuous can describe a habit that is slowly changing.",true,"Hiện tại tiếp diễn diễn tả thói quen hoặc tình hình đang thay đổi dần, ví dụ More people are cycling."],
["Continuously means again and again with many breaks.",false,"Continuously nghĩa là liên tục không ngừng nghỉ; lặp lại có ngắt quãng là continually."]
],skills:{listen:["Nghe bản tin ngắn về thay đổi trong thành phố, ghi lại 3 điều đang dần thay đổi và động từ tiếp diễn đi kèm.","Nghe 4 câu và phân biệt câu nào nói hành động liên tục không ngừng, câu nào chỉ thói quen ổn định."],read:["Đọc đoạn văn về một thói quen đang thay đổi, gạch chân các dấu hiệu gradually, these days, more and more.","Đọc hai đoạn ngắn, một dùng hiện tại đơn và một dùng hiện tại tiếp diễn, giải thích khác biệt về nghĩa."],write:["Viết 4 câu về những thay đổi dần trong cuộc sống của bạn dùng is getting / are becoming.","Viết đoạn ngắn 4 câu về một ngày mưa dùng continuously và hiện tại hoàn thành tiếp diễn.","Viết so sánh thói quen trước đây và xu hướng hiện nay của học sinh bằng hiện tại đơn và hiện tại tiếp diễn."]}},

7:{sections:[
["Hiện tại hoàn thành chỉ hành động lặp lại nhiều lần","Hiện tại hoàn thành dùng để nói một hành động đã xảy ra nhiều lần tính đến hiện tại, thường kèm số lần như twice, three times, several times, many times. Ta không nêu thời điểm cụ thể trong quá khứ vì trọng tâm là kinh nghiệm hoặc tổng số lần đến nay. Ví dụ I have visited Hue three times. Nếu nêu rõ thời điểm đã qua như last year thì phải chuyển sang quá khứ đơn.",[["Lan has visited Hue three times.","Lan đã đến Huế ba lần."],["We have watched this film several times.","Chúng tôi đã xem bộ phim này nhiều lần."],["Tom has called me twice today.","Tom đã gọi cho tôi hai lần hôm nay."]]],
["Until now, so far và up to now","Các cụm until now, so far, up to now nghĩa là tính đến bây giờ và thường đi với hiện tại hoàn thành để tổng kết những gì đã xảy ra trong khoảng thời gian kéo dài tới hiện tại. Ví dụ So far, we have learned ten units. Khoảng thời gian này chưa kết thúc, nên kết quả còn có thể thay đổi thêm. Đây là lý do không dùng quá khứ đơn với so far khi nói về giai đoạn chưa khép lại.",[["So far, Minh has read five English books.","Tính đến nay, Minh đã đọc năm quyển sách tiếng Anh."],["Until now, Anna has never missed a class.","Tính đến bây giờ, Anna chưa bao giờ bỏ một buổi học nào."],["We have learned a lot up to now.","Chúng tôi đã học được rất nhiều tính đến nay."]]]
],quiz:[
["David ___ this song many times.",["has heard","hear yesterday","hears last week","heard tomorrow"],0,"Hành động lặp lại nhiều lần đến nay dùng hiện tại hoàn thành has heard. Câu đúng: David has heard this song many times. — David đã nghe bài hát này nhiều lần."],
["So far, we ___ seven units in this book.",["have finished","finish last month","finished yesterday only","finishes"],0,"So far đi với hiện tại hoàn thành have finished. Câu đúng: So far, we have finished seven units. — Tính đến nay, chúng tôi đã học xong bảy bài."],
["Lan has been to Da Lat ___ . This is her third trip.",["twice before","two time yesterday","twice last year only","second times"],0,"Số lần lặp lại dùng twice before. Câu đúng: Lan has been to Da Lat twice before. — Lan đã đến Đà Lạt hai lần trước đây."],
["Until now, Tom ___ any mistakes in the test.",["has not made","does not made","did not makes","not make"],0,"Until now với kết quả đến hiện tại dùng has not made. Câu đúng: Until now, Tom has not made any mistakes. — Tính đến bây giờ, Tom chưa mắc lỗi nào."]
],fill:[
["Complete: I ___ (meet) Anna several times at the library.","have met","Hành động lặp lại nhiều lần đến nay dùng have met."],
["Complete: Up to now, Minh ___ (not / fail) any exam.","has not failed","Up to now đi với hiện tại hoàn thành phủ định has not failed."]
],arrange:[
["We have practised this dialogue many times.","Chúng tôi đã luyện đoạn hội thoại này nhiều lần."]
],tf:[
["We use the present perfect with several times to talk about repeated actions up to now.",true,"Several times chỉ số lần lặp lại tính đến hiện tại nên dùng hiện tại hoàn thành."],
["So far is normally used with the past simple for a finished time period.",false,"So far chỉ giai đoạn kéo dài tới hiện tại chưa kết thúc nên thường đi với hiện tại hoàn thành."]
],skills:{listen:["Nghe một người kể kinh nghiệm du lịch, ghi lại mỗi nơi họ đã đến bao nhiêu lần.","Nghe báo cáo tiến độ học tập có so far và until now, điền số bài đã hoàn thành tính đến nay."],read:["Đọc đoạn văn về kinh nghiệm của một học sinh, gạch chân các cụm chỉ số lần và cụm tính đến nay.","Đọc 6 câu và phân loại câu nào cần hiện tại hoàn thành, câu nào cần quá khứ đơn vì có thời điểm cụ thể."],write:["Viết 4 câu về những việc bạn đã làm nhiều lần dùng twice, several times, many times.","Viết đoạn tổng kết việc học tiếng Anh tính đến nay bắt đầu bằng So far, I have...","Viết 3 câu dùng until now về những điều bạn chưa từng làm hoặc chưa từng mắc phải."]}},

8:{sections:[
["Thói quen trong quá khứ với quá khứ đơn và trạng từ tần suất","Để kể một thói quen đã kết thúc trong quá khứ, ta có thể dùng quá khứ đơn kèm trạng từ/trạng ngữ tần suất như always, usually, often, every day cùng một mốc thời gian đã qua. Ví dụ When I was a child, I walked to school every day. Cách nói này đơn giản và rõ ràng khi ngữ cảnh đã cho thấy thói quen thuộc về quá khứ. Cần tránh nhầm với hiện tại đơn vốn chỉ thói quen còn đúng ở hiện tại.",[["When Minh was young, he played football every afternoon.","Khi còn nhỏ, Minh chơi bóng đá mỗi buổi chiều."],["Lan usually rode her bicycle to school in those days.","Hồi đó Lan thường đạp xe đến trường."],["We often visited our grandparents on Sundays.","Chúng tôi thường thăm ông bà vào các ngày Chủ nhật."]]],
["Used to và cách phân biệt với be used to","Used to + động từ nguyên mẫu chỉ thói quen hoặc trạng thái trong quá khứ nay không còn nữa: I used to live in Hue. Dạng phủ định là did not use to và câu hỏi là Did you use to...? Khác hẳn, be used to + danh từ hoặc V-ing nghĩa là quen với việc gì ở hiện tại: I am used to getting up early. Nhầm hai cấu trúc này là lỗi rất phổ biến, hãy nhớ used to đi với động từ nguyên mẫu còn be used to đi với V-ing.",[["David used to drink coffee every morning, but now he drinks tea.","Trước đây David thường uống cà phê mỗi sáng, nhưng giờ anh ấy uống trà."],["Anna is used to living in a big city.","Anna đã quen với việc sống ở thành phố lớn."],["Did you use to play the piano when you were a child?","Hồi nhỏ bạn có từng chơi piano không?"]]]
],quiz:[
["When Lan was a child, she ___ to school every day.",["walked","walks","walk tomorrow","is walking now"],0,"Thói quen quá khứ đã kết thúc dùng quá khứ đơn walked. Câu đúng: She walked to school every day. — Cô ấy đi bộ đến trường mỗi ngày."],
["Tom ___ smoke, but he stopped last year.",["used to","is used to","uses to","use to now"],0,"Thói quen quá khứ nay đã bỏ dùng used to + động từ nguyên mẫu. Câu đúng: Tom used to smoke. — Trước đây Tom thường hút thuốc."],
["Minh is used to ___ up early for his job.",["getting","get","got","gets"],0,"Be used to đi với V-ing. Câu đúng: Minh is used to getting up early. — Minh đã quen dậy sớm."],
["___ you use to live near the sea?",["Did","Do yesterday","Are","Were use"],0,"Câu hỏi với used to dùng trợ động từ Did. Câu đúng: Did you use to live near the sea? — Trước đây bạn có sống gần biển không?"]
],fill:[
["Complete: Anna did not ___ to like spicy food, but now she loves it.","use","Phủ định của used to là did not use to."],
["Complete: We ___ (visit) our grandparents every Sunday when we were children.","visited","Thói quen quá khứ dùng quá khứ đơn visited."]
],arrange:[
["I used to ride a bicycle to school every day.","Trước đây tôi thường đạp xe đến trường mỗi ngày."]
],tf:[
["Used to + infinitive describes a past habit that no longer happens.",true,"Used to + động từ nguyên mẫu chỉ thói quen quá khứ nay không còn nữa."],
["Be used to + V-ing means the same as used to + infinitive.",false,"Be used to + V-ing nghĩa là quen với việc gì, khác với used to chỉ thói quen quá khứ."]
],skills:{listen:["Nghe một người kể về tuổi thơ, ghi lại 4 thói quen quá khứ và cho biết nay còn tiếp tục hay không.","Nghe 6 câu và phân biệt câu nào dùng used to, câu nào dùng be used to dựa vào nghĩa."],read:["Đọc đoạn hồi ức tuổi thơ, gạch chân các thói quen quá khứ và viết lại hai câu bằng used to.","Đọc đoạn văn so sánh cuộc sống xưa và nay, trả lời điều gì đã thay đổi."],write:["Viết đoạn 5 câu về thói quen hồi nhỏ của bạn dùng used to và quá khứ đơn.","Viết 3 câu về những việc bạn đã quen làm ở hiện tại dùng be used to + V-ing.","Viết đoạn so sánh thói quen học tập trước đây và bây giờ, dùng cả used to và hiện tại đơn."]}},

9:{sections:[
["Quá khứ tiếp diễn với at this time yesterday","Cụm at this time yesterday, at 8 p.m. last night chỉ một thời điểm cụ thể trong quá khứ, và hành động đang diễn ra tại thời điểm đó dùng quá khứ tiếp diễn was/were + V-ing. Ví dụ At this time yesterday, Lan was cooking dinner. Ta không dùng quá khứ đơn vì hành động chưa kết thúc tại mốc đó mà đang ở giữa quá trình. Đây là cách trả lời tự nhiên cho câu hỏi What were you doing at this time yesterday?",[["At this time yesterday, David was studying English.","Vào giờ này hôm qua, David đang học tiếng Anh."],["At 9 p.m. last night, we were watching a film.","Lúc 9 giờ tối qua, chúng tôi đang xem một bộ phim."],["What were you doing at this time yesterday?","Bạn đang làm gì vào giờ này hôm qua?"]]],
["Bối cảnh quá khứ: hành động dài và hành động chen ngang","Quá khứ tiếp diễn thường dựng bối cảnh cho một câu chuyện: hành động dài đang diễn ra thì một hành động ngắn chen ngang bằng quá khứ đơn. Mẫu câu quen thuộc là While/When + quá khứ tiếp diễn, quá khứ đơn, hoặc quá khứ đơn + when + quá khứ tiếp diễn. Hai hành động dài diễn ra song song cùng lúc thì cả hai đều dùng quá khứ tiếp diễn nối bằng while. Hiểu vai trò bối cảnh giúp bài kể chuyện sinh động và rõ trình tự.",[["While Anna was cooking, Tom was setting the table.","Trong khi Anna đang nấu ăn, Tom đang bày bàn."],["Minh was walking home when it started to rain.","Minh đang đi bộ về nhà thì trời bắt đầu mưa."],["The sun was shining and birds were singing that morning.","Sáng hôm đó nắng đang chiếu và chim đang hót."]]]
],quiz:[
["At this time yesterday, Lan ___ her homework.",["was doing","does","do","did do every day"],0,"Hành động đang diễn ra tại mốc quá khứ dùng was doing. Câu đúng: Lan was doing her homework. — Lan đang làm bài tập về nhà."],
["While David was sleeping, the phone ___ .",["rang","rings","ringing now","ring"],0,"Hành động ngắn chen ngang dùng quá khứ đơn rang. Câu đúng: While David was sleeping, the phone rang. — Trong khi David đang ngủ, điện thoại reo."],
["At 7 a.m. yesterday, we ___ breakfast together.",["were having","have","has","having"],0,"Chủ ngữ we đi với were having. Câu đúng: We were having breakfast together. — Chúng tôi đang ăn sáng cùng nhau."],
["What ___ you doing at this time last night?",["were","was","did doing","are yesterday"],0,"Câu hỏi quá khứ tiếp diễn với you dùng were. Câu đúng: What were you doing at this time last night? — Bạn đang làm gì vào giờ này tối qua?"]
],fill:[
["Complete: At this time yesterday, Minh ___ (play) football with his friends.","was playing","Mốc at this time yesterday dùng quá khứ tiếp diễn was playing."],
["Complete: Anna was reading when Tom ___ (arrive).","arrived","Hành động ngắn chen ngang dùng quá khứ đơn arrived."]
],arrange:[
["While I was cooking, my sister was cleaning the house.","Trong khi tôi đang nấu ăn, chị tôi đang dọn nhà."]
],tf:[
["At this time yesterday is a typical time marker for the past continuous.",true,"At this time yesterday chỉ thời điểm cụ thể trong quá khứ nên dùng quá khứ tiếp diễn."],
["In a story, the past continuous often gives the background and the past simple gives a short interrupting action.",true,"Quá khứ tiếp diễn dựng bối cảnh dài, quá khứ đơn là hành động ngắn chen ngang."]
],skills:{listen:["Nghe 4 người trả lời họ đang làm gì vào giờ này hôm qua, điền bảng tên và hoạt động.","Nghe một câu chuyện ngắn và xác định hành động bối cảnh dài cùng hành động ngắn chen ngang."],read:["Đọc đoạn kể chuyện có bối cảnh quá khứ, gạch chân quá khứ tiếp diễn và khoanh quá khứ đơn, giải thích vai trò từng loại.","Đọc nhật ký một buổi tối và trả lời nhân vật đang làm gì tại ba mốc giờ khác nhau."],write:["Viết 4 câu trả lời bạn và gia đình đang làm gì vào giờ này hôm qua.","Viết đoạn kể chuyện 5 câu có bối cảnh bằng quá khứ tiếp diễn và một sự việc chen ngang bằng quá khứ đơn.","Viết hai câu song song dùng while + quá khứ tiếp diễn ở cả hai vế về một buổi sáng ở nhà."]}},

10:{sections:[
["Quá khứ hoàn thành với by + mốc quá khứ","Cụm by + mốc thời gian quá khứ như by 2020, by the time we arrived, by last night cho thấy một việc đã hoàn thành trước mốc đó, nên động từ chính dùng quá khứ hoàn thành had + phân từ quá khứ. Ví dụ By 2020, Lan had finished university. Điểm cần nhớ là mốc by nằm trong quá khứ và hành động xảy ra trước mốc ấy. Nếu chỉ nói việc xảy ra tại mốc đó thì dùng quá khứ đơn, còn by nhấn mạnh sự hoàn thành sớm hơn.",[["By 2020, Minh had learned to drive a car.","Tính đến năm 2020, Minh đã học lái xe xong."],["By the time we arrived, the film had already started.","Khi chúng tôi đến nơi, bộ phim đã bắt đầu rồi."],["Anna had finished her work by 6 p.m. yesterday.","Anna đã làm xong việc trước 6 giờ tối qua."]]],
["Câu tường thuật và quy tắc lùi thì","Khi tường thuật lại lời nói trong quá khứ với động từ tường thuật như said, told, asked ở quá khứ, thì của câu gốc thường lùi một bước: hiện tại đơn thành quá khứ đơn, hiện tại tiếp diễn thành quá khứ tiếp diễn, quá khứ đơn và hiện tại hoàn thành thành quá khứ hoàn thành, will thành would, can thành could. Đại từ và trạng từ thời gian cũng đổi theo người nói và thời điểm: today thành that day, tomorrow thành the next day, here thành there. Nếu sự thật vẫn còn đúng ở hiện tại, đôi khi không bắt buộc lùi thì, nhưng trong bài tập cơ bản hãy lùi thì đều đặn.",[["Lan said that she was tired.","Lan nói rằng cô ấy mệt."],["Tom told me that he would come the next day.","Tom bảo tôi rằng anh ấy sẽ đến vào ngày hôm sau."],["Anna said that she had finished her homework.","Anna nói rằng cô ấy đã làm xong bài tập về nhà."]]]
],quiz:[
["By 2019, David ___ from university.",["had graduated","graduates","graduate tomorrow","graduating now"],0,"Việc hoàn thành trước mốc by 2019 dùng quá khứ hoàn thành had graduated. Câu đúng: By 2019, David had graduated from university. — Tính đến năm 2019, David đã tốt nghiệp đại học."],
["Lan said, I am busy today. → Lan said that she ___ busy that day.",["was","is yesterday","am","be"],0,"Lùi thì hiện tại đơn am thành quá khứ đơn was. Câu đúng: Lan said that she was busy that day. — Lan nói rằng hôm đó cô ấy bận."],
["Tom said, I will help you tomorrow. → Tom said that he ___ help me the next day.",["would","will yesterday","can tomorrow","shall now"],0,"Will lùi thành would trong câu tường thuật. Câu đúng: Tom said that he would help me the next day. — Tom nói anh ấy sẽ giúp tôi vào ngày hôm sau."],
["By the time Anna arrived, we ___ dinner already.",["had finished","finish","finishes","finishing"],0,"Việc xong trước lúc Anna đến dùng had finished. Câu đúng: By the time Anna arrived, we had finished dinner already. — Khi Anna đến, chúng tôi đã ăn tối xong rồi."]
],fill:[
["Complete: By last night, Minh ___ (read) the whole book.","had read","Hoàn thành trước mốc by last night dùng had read."],
["Report the sentence: Anna said, I can swim. → Anna said that she ___ swim.","could","Can lùi thành could trong câu tường thuật."]
],arrange:[
["By the time we got home, the rain had stopped.","Khi chúng tôi về đến nhà, mưa đã tạnh rồi."]
],tf:[
["By + a past time point often goes with the past perfect for an action completed before that point.",true,"By + mốc quá khứ đi với quá khứ hoàn thành cho việc đã xong trước mốc đó."],
["In reported speech, tomorrow usually changes to the next day.",true,"Khi tường thuật, tomorrow đổi thành the next day và today đổi thành that day."]
],skills:{listen:["Nghe một dòng thời gian các sự kiện và xác định việc nào đã hoàn thành trước mỗi mốc by + thời gian.","Nghe 5 câu nói trực tiếp rồi nói lại dưới dạng tường thuật với lùi thì đúng."],read:["Đọc đoạn văn có by 2018, by the time... và sắp xếp các sự kiện theo thứ tự thời gian thật.","Đọc một đoạn hội thoại và gạch chân những câu có thể tường thuật, ghi thì gốc và thì sau khi lùi."],write:["Viết 4 câu dùng by + mốc quá khứ và quá khứ hoàn thành về quá trình học của bạn.","Chuyển 5 câu trực tiếp sang câu tường thuật, đổi cả đại từ và trạng từ thời gian.","Viết đoạn ngắn thuật lại lời một người bạn kể về kế hoạch ngày mai, dùng would và the next day."]}}
};
const UNIT_BOOK_EXTRA_2={
11:{sections:[
["In + khoảng thời gian: sau bao lâu nữa","Khi nói một việc tương lai sẽ xảy ra sau một khoảng thời gian tính từ bây giờ, dùng in + khoảng thời gian, chẳng hạn in two days là sau hai ngày nữa và in a week là sau một tuần nữa. Cách nói này khác với in + năm hoặc tháng như in 2030 hay in June, vốn chỉ mốc thời gian cụ thể trên lịch. Đừng nhầm với after two days, thường dùng khi kể một chuỗi việc đã qua hoặc sau một mốc khác, không phải tính từ lúc nói. Hỏi về khoảng chờ này dùng How soon...?, còn hỏi mốc cụ thể dùng When...?.",[["Lan will return in three days.","Lan sẽ trở về sau ba ngày nữa."],["The new library will open in September.","Thư viện mới sẽ mở vào tháng Chín."],["How soon will the bus arrive? In ten minutes.","Bao lâu nữa xe buýt tới? Sau mười phút nữa."]]],
["Think, believe, suppose, perhaps, probably: dự đoán có mức chắc chắn","Think, believe và suppose đều đi với mệnh đề that (có thể lược that) để nêu ý kiến về tương lai, trong đó believe chắc chắn và trang trọng hơn think, còn suppose mang sắc thái đoán chừng, kém chắc hơn. Probably nghĩa là có lẽ, khả năng cao, thường đứng sau will hoặc trước động từ thường; perhaps nghĩa là có lẽ, khả năng thấp hơn, thường đứng đầu câu. Khi chủ ngữ là I và động từ là think/believe ở dạng phủ định, tiếng Anh thường đưa phủ định lên trước: I do not think he will come, thay vì giữ phủ định ở mệnh đề sau. Mức chắc chắn tăng dần có thể nhớ là perhaps, rồi suppose, rồi probably, rồi believe.",[["I think Minh will pass the exam.","Tôi nghĩ Minh sẽ đỗ kỳ thi."],["David will probably travel by train.","Có lẽ David sẽ đi bằng tàu, khả năng khá cao."],["Perhaps Anna will join us, but I am not sure.","Có lẽ Anna sẽ tham gia cùng chúng ta, nhưng tôi không chắc."]]]
],quiz:[
["The course will start ___ two weeks, so we still have time to prepare.",["in","after","at","since"],0,"Đúng: in. Câu đúng: The course will start in two weeks, so we still have time to prepare. Dịch: Khóa học sẽ bắt đầu sau hai tuần nữa, nên chúng ta vẫn còn thời gian chuẩn bị. In + khoảng thời gian tính từ bây giờ nghĩa là sau bao lâu nữa."],
["I do not think Lan ___ late tonight.",["will be","is be","will to be","be will"],0,"Đúng: will be. Câu đúng: I do not think Lan will be late tonight. Dịch: Tôi không nghĩ tối nay Lan sẽ đến muộn. Sau think dùng mệnh đề có will + động từ nguyên mẫu."],
["Tom will ___ win the race because he has trained hard for months.",["probably","perhaps","suppose","believe"],0,"Đúng: probably. Câu đúng: Tom will probably win the race because he has trained hard for months. Dịch: Có lẽ Tom sẽ thắng cuộc đua vì cậu ấy đã tập luyện chăm chỉ nhiều tháng. Probably đứng sau will và chỉ khả năng cao."],
["___ Anna will call us tonight, but nobody knows for certain.",["Perhaps","Probably will","Suppose to","Believe that"],0,"Đúng: Perhaps. Câu đúng: Perhaps Anna will call us tonight, but nobody knows for certain. Dịch: Có lẽ tối nay Anna sẽ gọi cho chúng ta, nhưng không ai biết chắc. Perhaps đứng đầu câu chỉ khả năng chưa chắc."]
],fill:[
["David will finish this report ___ an hour. (sau một giờ nữa; điền giới từ)","in","In + khoảng thời gian tính từ bây giờ nghĩa là sau bao lâu nữa: in an hour = sau một giờ nữa."],
["I ___ Lan will enjoy the trip because she loves the sea. (nghĩ rằng; điền động từ ý kiến)","think","I think + mệnh đề: I think Lan will enjoy the trip = Tôi nghĩ Lan sẽ thích chuyến đi."]
],arrange:[["Minh will probably visit his grandparents in two weeks.","Có lẽ Minh sẽ thăm ông bà sau hai tuần nữa."]],
tf:[
["In two days tính từ lúc nói nghĩa là sau hai ngày nữa.",true,"Đúng. In + khoảng thời gian trong câu tương lai chỉ thời điểm sau khoảng đó tính từ bây giờ."],
["Perhaps chắc chắn hơn probably.",false,"Sai. Probably chỉ khả năng cao hơn; perhaps chỉ là có lẽ, còn nhiều ngờ vực."]
],skills:{listen:["Nghe một đoạn tự soạn về kế hoạch du lịch của Lan: ghi lại ba mốc dùng in + khoảng thời gian và mức chắc chắn của từng dự đoán (perhaps/probably/think).","Đóng vai hỏi đáp: một người hỏi How soon...? và When...?, người kia trả lời bằng in + khoảng thời gian hoặc mốc tháng/năm, rồi đổi vai."],read:["Đọc một thông báo lịch khai giảng tự soạn: gạch chân mọi cụm in + thời gian và phân loại mốc cụ thể hay sau bao lâu nữa.","Đọc một đoạn dự đoán thời tiết cuối tuần: xếp các dự đoán theo mức chắc chắn từ perhaps đến believe và nêu bằng chứng trong bài."],write:["Dịch ngược sang tiếng Anh: Sau ba ngày nữa David sẽ về nhà. Tôi nghĩ anh ấy sẽ đi tàu, nhưng có lẽ trời sẽ mưa.","Viết đoạn 5-6 câu về một tình huống tương lai (chuyển nhà, thi cử hoặc chuyến đi), dùng in + khoảng thời gian, think/believe và probably/perhaps.","Viết lời nhắn hứa với bạn: nêu việc sẽ làm, thời điểm bằng in + khoảng thời gian và một dự đoán kèm mức chắc chắn."]}},

12:{sections:[
["Lịch trình dự định: sắp xếp các bước của một kế hoạch","Khi trình bày lịch trình dự định, hãy nêu thời gian, địa điểm và thứ tự từng bước bằng First, Then, After that và Finally để người nghe theo dõi dễ dàng. Việc đã định trước dùng be going to hoặc hiện tại tiếp diễn cho sắp xếp cá nhân, còn giờ giấc cố định của tàu xe, phim, lớp học thường dùng hiện tại đơn. Mỗi bước nên có một động từ rõ ràng và tránh nhảy thời gian qua lại giữa quá khứ và tương lai. Cuối lịch trình, thêm một câu dự phòng như If it rains, we are going to... sẽ làm kế hoạch thực tế hơn.",[["First, we are going to meet at the station at seven.","Trước tiên, chúng ta sẽ gặp nhau ở ga lúc bảy giờ."],["The train leaves at seven thirty, and then we are going to visit the museum.","Tàu khởi hành lúc bảy giờ ba mươi, rồi chúng ta sẽ thăm bảo tàng."],["Finally, Lan is going to buy some gifts before we go home.","Cuối cùng, Lan sẽ mua vài món quà trước khi chúng ta về nhà."]]],
["Thư kế hoạch: mời bạn và trình bày dự định","Một lá thư kế hoạch ngắn thường mở bằng lời chào và lý do viết, thân thư trình bày dự định theo thứ tự thời gian, rồi kết bằng lời mời hoặc câu hỏi chờ hồi âm. Dùng be going to cho các dự định đã quyết và các từ nối First, Then, After lunch, In the evening để đoạn văn mạch lạc. Giọng thư thân mật dùng Dear + tên, các câu rút gọn như I am going to... vẫn viết đầy đủ cho rõ, và ký tên ở cuối. Trước khi gửi, kiểm tra mỗi hoạt động đã có thời gian hoặc địa điểm chưa.",[["Dear Anna, I am writing to tell you about our plan for Sunday.","Anna thân mến, mình viết thư để kể cho bạn nghe kế hoạch Chủ nhật của chúng ta."],["After lunch, we are going to walk around the lake.","Sau bữa trưa, chúng ta sẽ đi dạo quanh hồ."],["Please write back and tell me if you can come.","Hãy viết lại cho mình và cho biết bạn có đến được không nhé."]]]
],quiz:[
["First we are going to visit the market. ___, we are going to have lunch near the river.",["Then","Yesterday","Because","Although"],0,"Đúng: Then. Câu đúng: First we are going to visit the market. Then, we are going to have lunch near the river. Dịch: Trước tiên chúng ta sẽ thăm chợ. Sau đó, chúng ta sẽ ăn trưa gần sông. Then nối bước tiếp theo trong lịch trình."],
["The film ___ at eight tonight, so we are going to leave home at seven.",["starts","is start","starting","start"],0,"Đúng: starts. Câu đúng: The film starts at eight tonight, so we are going to leave home at seven. Dịch: Tối nay phim bắt đầu lúc tám giờ, nên chúng ta sẽ rời nhà lúc bảy giờ. Giờ cố định dùng hiện tại đơn."],
["Dear Tom, I am writing to ___ you about our trip next week.",["tell","telling","tells","told"],0,"Đúng: tell. Câu đúng: Dear Tom, I am writing to tell you about our trip next week. Dịch: Tom thân mến, mình viết thư để kể cho bạn nghe về chuyến đi tuần tới. Sau to dùng động từ nguyên mẫu."],
["If it rains on Saturday, we ___ stay at home and cook together.",["are going to","goes to","going","is go to"],0,"Đúng: are going to. Câu đúng: If it rains on Saturday, we are going to stay at home and cook together. Dịch: Nếu thứ Bảy trời mưa, chúng ta sẽ ở nhà và nấu ăn cùng nhau. Chủ ngữ we đi với are going to."]
],fill:[
["___ lunch, we are going to visit Minh at his house. (sau bữa trưa; điền từ nối chỉ thứ tự)","After","After lunch = sau bữa trưa, dùng để sắp xếp bước tiếp theo trong lịch trình."],
["Please write ___ soon and tell me your plan. (viết thư trả lời; điền trạng từ)","back","Write back nghĩa là viết thư trả lời, cụm quen thuộc ở cuối thư kế hoạch."]
],arrange:[["After breakfast, Lan is going to take Anna to the old town.","Sau bữa sáng, Lan sẽ đưa Anna đến khu phố cổ."]],
tf:[
["Giờ khởi hành cố định của tàu thường dùng hiện tại đơn, dù nói về tương lai.",true,"Đúng. Lịch trình cố định dùng hiện tại đơn, chẳng hạn The train leaves at seven."],
["Thư kế hoạch chỉ cần liệt kê hoạt động, không cần lời chào và lời kết.",false,"Sai. Thư cần lời chào, lý do viết, thân thư theo thứ tự và lời kết chờ hồi âm."]
],skills:{listen:["Nghe một lịch trình dự định tự soạn cho ngày dã ngoại: điền bảng giờ, địa điểm, hoạt động và đánh dấu bước dự phòng khi trời mưa.","Nghe một lá thư kế hoạch được đọc thành tiếng: ghi lại ba hoạt động theo thứ tự First, Then, Finally và câu mời ở cuối."],read:["Đọc một lịch trình chuyến đi hai ngày tự soạn: trả lời câu hỏi về thứ tự, giờ giấc cố định và dự định cá nhân.","Đọc hai lá thư kế hoạch ngắn: so sánh bố cục mở thư, thân thư, lời kết và chỉ ra thư nào rõ thời gian, địa điểm hơn."],write:["Viết lịch trình dự định một ngày ở thành phố của bạn gồm 5 bước, dùng First, Then, After that, Finally và be going to.","Viết thư 80-100 từ mời Anna tham gia kế hoạch cuối tuần, nêu thời gian, địa điểm, hoạt động và chờ hồi âm.","Viết kế hoạch dự phòng: nếu trời mưa hoặc tàu chậm thì nhóm sẽ làm gì, dùng be going to cho phương án thay thế."]}},

13:{sections:[
["Chủ ngữ đặc biệt: many a, to V, V-ing, mệnh đề và the + tính từ","Many a + danh từ số ít mang nghĩa nhiều nhưng động từ chia số ít, chẳng hạn Many a student has...; đây là cách nói trang trọng, ít dùng trong giao tiếp thường ngày. Khi to V, V-ing hoặc một mệnh đề that đứng đầu làm chủ ngữ, động từ chính thường chia số ít vì cả cụm được coi là một ý, như Learning English takes time. The + tính từ chỉ một nhóm người nói chung, như the poor hay the young, và động từ chia số nhiều vì hiểu là nhiều người. Cần nhìn vào bản chất của chủ ngữ, không chỉ nhìn từ đứng ngay trước động từ.",[["Many a traveller has visited this old bridge.","Nhiều du khách đã đến thăm cây cầu cổ này."],["To learn a language well takes patience.","Học tốt một ngôn ngữ cần sự kiên nhẫn."],["The young often learn new technology quickly.","Người trẻ thường học công nghệ mới rất nhanh."]]],
["Lượng, one of, a pair of và đảo ngữ nơi chốn","The majority of và the minority of chia động từ theo danh từ phía sau: số nhiều đi với động từ số nhiều, danh từ không đếm được đi với động từ số ít; phân số và phần trăm cũng theo nguyên tắc này. One of + danh từ số nhiều + mệnh đề quan hệ thì động từ trong mệnh đề quan hệ chia số nhiều vì nó bổ nghĩa cho danh từ số nhiều, còn động từ chính chia theo one. A pair of + vật có hai phần đi với động từ số ít khi nhấn mạnh một đôi, nhưng bản thân vật như scissors hay trousers thường số nhiều. Đảo ngữ nơi chốn đưa cụm nơi chốn lên đầu rồi đặt động từ trước chủ ngữ, như On the hill stands a small temple, để tả cảnh sinh động.",[["The majority of students in this class are girls.","Đa số học sinh trong lớp này là nữ."],["Lan is one of the students who have won a prize.","Lan là một trong những học sinh đã đoạt giải."],["On the hill stands a small temple.","Trên đồi có một ngôi chùa nhỏ."]]]
],quiz:[
["Many a student ___ this mistake in the test.",["has made","have made","make","are making"],0,"Đúng: has made. Câu đúng: Many a student has made this mistake in the test. Dịch: Nhiều học sinh đã mắc lỗi này trong bài kiểm tra. Many a + danh từ số ít đi với động từ số ít."],
["___ English every day helps David speak more confidently.",["Practising","Practise to","Practised","To practising"],0,"Đúng: Practising. Câu đúng: Practising English every day helps David speak more confidently. Dịch: Luyện tiếng Anh mỗi ngày giúp David nói tự tin hơn. V-ing làm chủ ngữ, động từ chính chia số ít."],
["Two thirds of the water in this tank ___ already been used.",["has","have","are","were"],0,"Đúng: has. Câu đúng: Two thirds of the water in this tank has already been used. Dịch: Hai phần ba lượng nước trong bể này đã được dùng. Phân số chia theo danh từ không đếm được water nên số ít."],
["Minh is one of the boys who ___ football every Sunday.",["play","plays","playing","is play"],0,"Đúng: play. Câu đúng: Minh is one of the boys who play football every Sunday. Dịch: Minh là một trong những cậu bé chơi bóng đá mỗi Chủ nhật. Who bổ nghĩa cho the boys số nhiều nên dùng play."]
],fill:[
["The poor ___ help and respect. (cần; điền động từ số nhiều)","need","The + tính từ chỉ nhóm người, động từ số nhiều: The poor need help and respect = Người nghèo cần sự giúp đỡ và tôn trọng."],
["This pair of shoes ___ too small for Tom. (thì; điền be số ít)","is","A pair of nhấn mạnh một đôi nên động từ số ít: This pair of shoes is too small for Tom = Đôi giày này quá nhỏ với Tom."]
],arrange:[["In front of the house grows a tall mango tree.","Trước nhà mọc một cây xoài cao."]],
tf:[
["That Lan passed the exam surprised everyone: mệnh đề làm chủ ngữ đi với động từ số ít surprised.",true,"Đúng. Cả mệnh đề that... là một ý làm chủ ngữ nên động từ chính chia số ít."],
["Fifty percent of the students is absent today là câu đúng.",false,"Sai. Phần trăm chia theo students số nhiều, phải nói Fifty percent of the students are absent today."]
],skills:{listen:["Nghe một bản tin trường học tự soạn có majority, phần trăm và phân số: ghi lại con số và động từ đi kèm để kiểm tra hòa hợp.","Nghe một đoạn tả cảnh có đảo ngữ nơi chốn: vẽ sơ đồ vị trí các vật được nhắc và ghi lại câu đảo ngữ."],read:["Đọc một báo cáo khảo sát tự soạn: tìm các câu với majority/minority, phân số, phần trăm và giải thích vì sao động từ số ít hay số nhiều.","Đọc một đoạn giới thiệu câu lạc bộ: gạch chân one of + mệnh đề quan hệ và the + tính từ, xác định danh từ mà mệnh đề quan hệ bổ nghĩa."],write:["Viết 5 câu về lớp học dùng the majority of, a percentage, one of... who và a pair of, chú ý hòa hợp động từ.","Viết đoạn tả một nơi chốn 5 câu, mở đầu bằng một câu đảo ngữ nơi chốn và dùng một chủ ngữ V-ing.","Viết lại ba câu cho sẵn bằng many a, the + tính từ và mệnh đề làm chủ ngữ, giữ nguyên nghĩa."]}},

14:{sections:[
["Dấu phẩy giữa tính từ cùng loại: coordinate và cumulative","Tính từ cùng loại, tức cùng cấp độ miêu tả và có thể nối bằng and hoặc đổi chỗ cho nhau, thì ngăn cách bằng dấu phẩy, chẳng hạn a warm, friendly smile. Tính từ khác loại xếp theo trật tự cố định thì không dùng dấu phẩy và không chèn and, chẳng hạn a big old wooden house. Cách thử nhanh: nếu chèn and vào giữa mà vẫn tự nhiên, hoặc đảo thứ tự mà nghĩa không đổi, đó là tính từ cùng loại. Tính từ cuối cùng ngay trước danh từ không bao giờ có dấu phẩy ngăn với danh từ.",[["Anna has a warm, friendly smile.","Anna có nụ cười ấm áp, thân thiện."],["David bought a big old wooden table.","David đã mua một chiếc bàn gỗ cũ, lớn."],["It was a long, tiring, rainy day.","Đó là một ngày dài, mệt mỏi và mưa."]]],
["Phân loại tính từ: miêu tả, giới hạn, riêng và ghép","Tính từ miêu tả nêu tính chất như kind, large, red; tính từ giới hạn xác định phạm vi như this, my, some, each, first và thường đứng trước tính từ miêu tả. Tính từ riêng bắt nguồn từ tên riêng và viết hoa, như Vietnamese food hay English lessons. Tính từ ghép nối bằng dấu gạch nối khi đứng trước danh từ, như a well-known singer hay a ten-year-old boy, và phần số trong tính từ ghép không thêm s. Phân biệt thêm tính từ đuôi -ed chỉ cảm xúc của người và -ing chỉ tính chất gây cảm xúc, như bored và boring.",[["My kind Vietnamese teacher helps us every day.","Cô giáo người Việt tốt bụng của tôi giúp chúng tôi mỗi ngày."],["Lan met a well-known singer at the festival.","Lan đã gặp một ca sĩ nổi tiếng ở lễ hội."],["Minh felt bored because the film was boring.","Minh cảm thấy chán vì bộ phim nhàm chán."]]]
],quiz:[
["Which sentence is punctuated correctly?",["She wore a soft, warm scarf.","She wore a soft warm, scarf.","She wore a, soft warm scarf.","She wore soft, a warm scarf."],0,"Đúng: She wore a soft, warm scarf. Dịch: Cô ấy đeo một chiếc khăn mềm, ấm. Soft và warm cùng loại miêu tả nên ngăn bằng dấu phẩy."],
["David lives in a ___ house near the river.",["small old stone","small, old, stone","stone old small","old stone, small"],0,"Đúng: small old stone. Câu đúng: David lives in a small old stone house near the river. Dịch: David sống trong một ngôi nhà đá cũ, nhỏ gần sông. Tính từ khác loại theo trật tự kích thước, tuổi, chất liệu và không dùng dấu phẩy."],
["Anna is a ___ girl who loves drawing.",["ten-year-old","ten-years-old","ten year olds","ten-years old"],0,"Đúng: ten-year-old. Câu đúng: Anna is a ten-year-old girl who loves drawing. Dịch: Anna là cô bé mười tuổi thích vẽ. Tính từ ghép trước danh từ dùng gạch nối và year không thêm s."],
["The lesson was ___, so several students felt ___.",["boring / bored","bored / boring","bore / bored","boring / bore"],0,"Đúng: boring / bored. Câu đúng: The lesson was boring, so several students felt bored. Dịch: Bài học nhàm chán nên vài học sinh cảm thấy chán. Vật gây cảm xúc dùng -ing, người cảm nhận dùng -ed."]
],fill:[
["It was a cold, ___ morning, so Lan wore a thick coat. (mưa; tính từ cùng loại với cold)","rainy","Cold và rainy cùng miêu tả thời tiết, ngăn bằng dấu phẩy: a cold, rainy morning = một buổi sáng lạnh, mưa."],
["We visited a ___ village in the mountains. (người Việt; tính từ riêng viết hoa)","Vietnamese","Tính từ riêng viết hoa: a Vietnamese village = một ngôi làng Việt Nam."]
],arrange:[["Minh gave Anna a small round silver box.","Minh tặng Anna một chiếc hộp bạc nhỏ, tròn."]],
tf:[
["Nếu chèn and giữa hai tính từ mà vẫn tự nhiên, hai tính từ đó thường ngăn bằng dấu phẩy.",true,"Đúng. Đó là phép thử cho tính từ cùng loại, chẳng hạn a warm and friendly smile thành a warm, friendly smile."],
["A big, old, wooden house là cách viết dấu phẩy chuẩn cho tính từ khác loại.",false,"Sai. Big, old, wooden khác loại và theo trật tự cố định nên viết a big old wooden house, không dấu phẩy."]
],skills:{listen:["Nghe một đoạn tả người và đồ vật tự soạn: ghi lại các cụm tính từ, đánh dấu cụm nào cần dấu phẩy và giải thích bằng phép thử and.","Nghe hai người tả cùng một món quà: so sánh tính từ miêu tả, giới hạn và riêng mà mỗi người dùng."],read:["Đọc một đoạn quảng cáo tự soạn: phân loại tính từ thành miêu tả, giới hạn, riêng, ghép và sửa dấu phẩy sai.","Đọc một truyện ngắn tả cảnh: gạch chân tính từ -ed và -ing, nêu ai cảm nhận và vật gì gây cảm xúc."],write:["Viết đoạn tả một người bạn 5 câu, dùng ít nhất hai cụm tính từ cùng loại có dấu phẩy và một tính từ ghép.","Viết đoạn tả một món đồ 5 câu theo trật tự tính từ khác loại, không dùng dấu phẩy thừa, kèm một tính từ riêng.","Sửa và viết lại 4 câu có lỗi dấu phẩy tính từ, giải thích ngắn vì sao sửa như vậy."]}},

15:{sections:[
["Giới từ chuyển động: hướng đi của người và vật","Giới từ chuyển động cho biết đường đi: across là băng qua bề mặt, through là xuyên qua không gian có chiều sâu như rừng hay đường hầm, along là dọc theo, round là vòng quanh. Into là đi vào trong, out of là đi ra khỏi, towards là hướng về phía nhưng chưa chắc tới nơi, up và down là lên và xuống theo dốc, cầu thang hay đường. Chọn giới từ theo hình dung đường đi: qua cầu là across the bridge, qua rừng là through the forest. Nhiều giới từ chuyển động cũng dùng với động từ như walk, run, climb, jump và drive.",[["Lan walked across the bridge to the market.","Lan đi bộ qua cầu đến chợ."],["The cat jumped out of the box and ran towards the door.","Con mèo nhảy ra khỏi hộp và chạy về phía cửa."],["We cycled along the river and then up the hill.","Chúng tôi đạp xe dọc sông rồi lên đồi."]]],
["During, by, until, between và các cụm giới từ cố định","During + danh từ chỉ khoảng thời gian việc xảy ra bên trong, như during the lesson; by + mốc là chậm nhất vào lúc đó, như by Friday; until là cho đến khi, nhấn mạnh việc kéo dài tới mốc đó. Between dùng cho hai mốc hoặc hai vật, như between Monday and Friday, còn among dùng cho nhóm nhiều hơn hai. According to là theo như nguồn tin, in spite of là mặc dù, instead of là thay vì và đều đi với danh từ hoặc V-ing; like là giống như, khác với as là với tư cách hoặc như cách làm. Các cụm này học theo khối, không dịch từng chữ.",[["David finished the report by Friday.","David đã hoàn thành báo cáo chậm nhất vào thứ Sáu."],["In spite of the rain, Anna went to school on foot.","Mặc dù trời mưa, Anna vẫn đi bộ đến trường."],["According to Lan, the shop closes early on Sunday.","Theo Lan, cửa hàng đóng cửa sớm vào Chủ nhật."]]]
],quiz:[
["The children ran ___ the forest and came out on the other side.",["through","across of","into to","along of"],0,"Đúng: through. Câu đúng: The children ran through the forest and came out on the other side. Dịch: Bọn trẻ chạy xuyên qua rừng và ra ở phía bên kia. Through dùng cho không gian có chiều sâu."],
["Please send me the file ___ tomorrow morning at the latest.",["by","until to","during of","between"],0,"Đúng: by. Câu đúng: Please send me the file by tomorrow morning at the latest. Dịch: Hãy gửi cho tôi tệp chậm nhất vào sáng mai. By + mốc nghĩa là không muộn hơn mốc đó."],
["___ the bad weather, Minh still cycled to work.",["In spite of","Instead of to","According","Like of"],0,"Đúng: In spite of. Câu đúng: In spite of the bad weather, Minh still cycled to work. Dịch: Mặc dù thời tiết xấu, Minh vẫn đạp xe đi làm. In spite of + danh từ nghĩa là mặc dù."],
["Lan drank tea ___ coffee because she wanted to sleep early.",["instead of","in spite of","according to","between"],0,"Đúng: instead of. Câu đúng: Lan drank tea instead of coffee because she wanted to sleep early. Dịch: Lan uống trà thay vì cà phê vì cô ấy muốn ngủ sớm. Instead of chỉ sự thay thế."]
],fill:[
["Tom walked ___ the stairs slowly because his bag was heavy. (xuống cầu thang; điền giới từ chuyển động)","down","Walk down the stairs = đi xuống cầu thang; up là đi lên."],
["We stayed at home ___ the storm. (trong suốt cơn bão; điền giới từ)","during","During + danh từ chỉ khoảng thời gian: during the storm = trong suốt cơn bão."]
],arrange:[["Anna ran round the lake and then towards the station.","Anna chạy vòng quanh hồ rồi hướng về phía ga."]],
tf:[
["Towards chỉ hướng về phía một nơi, không khẳng định đã tới nơi đó.",true,"Đúng. Towards nhấn mạnh hướng di chuyển; to thường nhấn mạnh đích đến."],
["Between dùng cho nhóm ba người trở lên, còn among chỉ dùng cho hai người.",false,"Sai. Between thường cho hai mốc hoặc hai vật; among dùng cho nhóm nhiều hơn hai."]
],skills:{listen:["Nghe một đoạn chỉ đường tự soạn: vẽ đường đi trên sơ đồ và ghi lại mọi giới từ chuyển động theo thứ tự.","Nghe một thông báo lịch trình tự soạn: phân biệt hạn chót by, khoảng during và mốc until trong các câu nghe được."],read:["Đọc một đoạn kể chuyến đi bộ tự soạn: gạch chân giới từ chuyển động và vẽ lại lộ trình bằng mũi tên.","Đọc một bài thông tin ngắn tự soạn: tìm according to, in spite of, instead of và like, nêu chức năng của từng cụm."],write:["Viết đoạn chỉ đường từ nhà đến trường 5 câu, dùng across, along, through hoặc round và towards.","Viết 5 câu về một ngày bận rộn dùng during, by, until và between đúng nghĩa.","Viết đoạn ngắn về một lựa chọn thay thế dùng instead of, in spite of và according to."]}},

16:{sections:[
["Chức năng của danh động từ và phân biệt các dạng V-ing","Danh động từ V-ing đóng vai trò như danh từ: làm chủ ngữ như Swimming is fun, làm tân ngữ như I enjoy swimming, làm bổ ngữ như Her hobby is drawing và đứng sau giới từ như interested in learning. Cần phân biệt với V-ing trong thì tiếp diễn đi sau be để chỉ hành động đang diễn ra, và phân từ hiện tại bổ nghĩa cho danh từ như the girl singing over there. Cách nhận biết là hỏi cụm V-ing trả lời câu hỏi gì: nếu thay được bằng it hoặc một danh từ thì là danh động từ. Cùng một dạng ing nhưng chức năng khác nhau sẽ quyết định cách dịch.",[["Reading aloud helps Minh remember new words.","Đọc to giúp Minh nhớ từ mới."],["Lan is reading a story now.","Lan đang đọc một câu chuyện lúc này."],["The boy reading near the window is Tom.","Cậu bé đang đọc gần cửa sổ là Tom."]]],
["Bare infinitive, had better, would rather, why not, need và go on","Sau let, make và động từ tri giác như see, hear, watch dùng động từ nguyên mẫu không to ở thể chủ động, nhưng khi chuyển sang bị động, make và tri giác phải thêm to, chẳng hạn He was made to wait. Had better + nguyên mẫu là lời khuyên mạnh, would rather + nguyên mẫu là thích hơn, why not + nguyên mẫu là gợi ý; cả ba đều không có to. Need có hai cách: need to do khi chủ ngữ cần làm, và need doing mang nghĩa bị động khi vật cần được làm; go on + V-ing là tiếp tục việc đang làm, go on to do là chuyển sang việc tiếp theo. Phân biệt các cặp này bằng chủ ngữ là người làm hay vật chịu tác động.",[["David let Anna use his dictionary.","David để Anna dùng từ điển của mình."],["You had better leave early, or you will miss the bus.","Bạn nên đi sớm, nếu không sẽ lỡ xe buýt."],["This room needs cleaning before the guests arrive.","Căn phòng này cần được dọn trước khi khách đến."]]]
],quiz:[
["In the sentence Swimming keeps Lan healthy, swimming is ___.",["a gerund as subject","a present participle","part of the present continuous","an infinitive"],0,"Đúng: a gerund as subject. Câu đúng: Swimming keeps Lan healthy. Dịch: Bơi lội giúp Lan khỏe mạnh. Swimming đứng đầu làm chủ ngữ nên là danh động từ."],
["The teacher made Minh ___ the exercise again.",["do","to do","doing","done"],0,"Đúng: do. Câu đúng: The teacher made Minh do the exercise again. Dịch: Giáo viên bắt Minh làm lại bài tập. Make + tân ngữ + nguyên mẫu không to ở thể chủ động."],
["Minh was made ___ outside because he arrived late.",["to wait","wait","waiting","waited"],0,"Đúng: to wait. Câu đúng: Minh was made to wait outside because he arrived late. Dịch: Minh bị bắt chờ bên ngoài vì đến muộn. Make ở bị động phải thêm to trước động từ."],
["Why not ___ Anna for help with this lesson?",["ask","to ask","asking","asked"],0,"Đúng: ask. Câu đúng: Why not ask Anna for help with this lesson? Dịch: Sao không nhờ Anna giúp bài học này? Why not + nguyên mẫu không to để gợi ý."]
],fill:[
["Lan would rather ___ at home than go out in the rain. (ở lại; điền nguyên mẫu không to)","stay","Would rather + nguyên mẫu: would rather stay = thích ở lại hơn."],
["After a short break, David went on ___ his homework. (làm tiếp; điền dạng V-ing của do)","doing","Go on + V-ing là tiếp tục việc đang làm: went on doing his homework = tiếp tục làm bài tập."]
],arrange:[["We heard Tom sing a song in the next room.","Chúng tôi nghe Tom hát một bài hát ở phòng bên."]],
tf:[
["Had better đi với động từ nguyên mẫu không to.",true,"Đúng. Had better leave, had better not wait; không dùng to sau had better."],
["Need doing và need to do luôn có cùng chủ ngữ là người thực hiện hành động.",false,"Sai. Need doing thường có chủ ngữ là vật cần được làm, mang nghĩa bị động; need to do có chủ ngữ là người cần làm."]
],skills:{listen:["Nghe một đoạn hội thoại tự soạn về sở thích: xác định V-ing nào là danh động từ, V-ing nào thuộc thì tiếp diễn.","Nghe một đoạn khuyên bảo tự soạn: ghi lại các câu had better, would rather và why not cùng lý do đi kèm."],read:["Đọc một đoạn văn tự soạn: phân loại mọi dạng V-ing theo chức năng chủ ngữ, tân ngữ, bổ ngữ, sau giới từ, tiếp diễn và phân từ.","Đọc một mẩu chuyện ngắn tự soạn: tìm let/make/tri giác + bare infinitive và câu bị động tương ứng, giải thích chỗ thêm to."],write:["Viết 5 câu về sở thích dùng danh động từ ở các chức năng khác nhau: chủ ngữ, tân ngữ, bổ ngữ và sau giới từ.","Viết đoạn khuyên bạn 5 câu dùng had better, would rather và why not.","Viết 4 câu phân biệt need to do, need doing, go on doing và go on to do trong một tình huống học tập."]}},

17:{sections:[
["Vị trí từ loại trong câu: nhìn chỗ trống để đoán loại từ","Từ loại được quyết định bởi vị trí: sau mạo từ hoặc tính từ sở hữu thường là danh từ hoặc cụm tính từ + danh từ; sau be hoặc động từ liên kết thường là tính từ; trước động từ thường hoặc sau tân ngữ thường là trạng từ. Trước danh từ là tính từ, sau động từ thường cần trạng từ bổ nghĩa cách thức, và sau giới từ là danh từ hoặc V-ing. Khi làm bài điền từ, hãy đọc cả cụm quanh chỗ trống thay vì chỉ dịch nghĩa của từ cho sẵn. Một gốc từ có thể biến thành nhiều loại, chẳng hạn care, careful, carefully, careless.",[["Lan is a careful student.","Lan là một học sinh cẩn thận."],["Lan writes carefully in her notebook.","Lan viết cẩn thận trong vở của mình."],["Care is important when you cross the street.","Sự cẩn thận là quan trọng khi bạn băng qua đường."]]],
["Dấu hiệu nhận biết nhanh theo vị trí và hậu tố","Các mẫu thường gặp: a/an/the + ___ + danh từ thì chỗ trống là tính từ; động từ + ___ ở cuối câu thường là trạng từ; be + ___ có thể là tính từ, danh từ hoặc V-ing tùy nghĩa. Hậu tố gợi ý loại từ: -tion, -ness, -ment thường là danh từ; -ful, -less, -able thường là tính từ; -ly thường là trạng từ nhưng friendly, lovely lại là tính từ. Đừng chỉ dựa vào hậu tố, luôn kiểm tra vị trí và nghĩa của cả câu. Với câu có hai chỗ trống, xác định loại từ của từng chỗ trước khi chọn đáp án.",[["Minh gave a helpful answer to Anna.","Minh đã đưa ra một câu trả lời hữu ích cho Anna."],["Anna answered the question helpfully.","Anna đã trả lời câu hỏi một cách hữu ích."],["Her helpfulness made the class easier for everyone.","Sự nhiệt tình giúp đỡ của cô ấy làm lớp học dễ dàng hơn cho mọi người."]]]
],quiz:[
["David is a ___ driver, so everyone feels safe with him.",["careful","carefully","care","carelessness"],0,"Đúng: careful. Câu đúng: David is a careful driver, so everyone feels safe with him. Dịch: David là một tài xế cẩn thận nên mọi người cảm thấy an toàn khi đi cùng anh ấy. Trước danh từ driver cần tính từ."],
["Lan solved the problem ___ and explained it to Tom.",["quickly","quick","quickness","quicken"],0,"Đúng: quickly. Câu đúng: Lan solved the problem quickly and explained it to Tom. Dịch: Lan giải bài toán nhanh chóng và giải thích cho Tom. Sau động từ solved cần trạng từ chỉ cách thức."],
["Minh's ___ helped the whole team finish on time.",["kindness","kind","kindly","kinder"],0,"Đúng: kindness. Câu đúng: Minh's kindness helped the whole team finish on time. Dịch: Lòng tốt của Minh đã giúp cả đội hoàn thành đúng giờ. Sau sở hữu cách và làm chủ ngữ cần danh từ."],
["Anna looks ___ today because she slept well.",["happy","happily","happiness","happen"],0,"Đúng: happy. Câu đúng: Anna looks happy today because she slept well. Dịch: Hôm nay Anna trông vui vẻ vì cô ấy ngủ ngon. Sau động từ liên kết look cần tính từ."]
],fill:[
["Tom speaks English very ___. (trôi chảy; điền trạng từ của fluent)","fluently","Sau động từ speaks cần trạng từ: speaks English fluently = nói tiếng Anh trôi chảy."],
["This is a ___ book for beginners. (hữu ích; điền tính từ của use)","useful","Trước danh từ book cần tính từ: a useful book = một cuốn sách hữu ích."]
],arrange:[["Lan carefully checked the answer before she handed in her paper.","Lan kiểm tra đáp án cẩn thận trước khi nộp bài."]],
tf:[
["Mọi từ kết thúc bằng -ly đều là trạng từ.",false,"Sai. Friendly, lovely, lonely là tính từ dù kết thúc bằng -ly; phải xét vị trí trong câu."],
["Sau giới từ, chỗ trống thường là danh từ hoặc V-ing.",true,"Đúng. Chẳng hạn interested in music hoặc interested in learning music."]
],skills:{listen:["Nghe một đoạn tả người tự soạn: ghi lại tính từ trước danh từ và trạng từ sau động từ, nêu vị trí của từng từ.","Nghe một đoạn hướng dẫn làm bài từ loại tự soạn: áp dụng ngay vào 5 câu điền từ và giải thích vị trí chỗ trống."],read:["Đọc một đoạn văn tự soạn có chỗ trống từ loại: xác định loại từ cần điền từ vị trí trước khi xem đáp án.","Đọc một bài giới thiệu nghề nghiệp tự soạn: lập bảng gốc từ và các dạng danh từ, tính từ, trạng từ xuất hiện trong bài."],write:["Viết 6 câu dùng cùng một gốc từ ở ba loại khác nhau, gạch chân và ghi chú vị trí của từng từ.","Viết đoạn tả một người bạn 5 câu, dùng ít nhất ba tính từ trước danh từ và ba trạng từ sau động từ.","Tự soạn 4 câu điền từ loại kèm đáp án và giải thích vị trí chỗ trống cho bạn cùng học."]}},

18:{sections:[
["No sooner...than, hardly/scarcely...when, so/such...that","No sooner...than và hardly/scarcely...when diễn tả việc vừa mới xảy ra thì việc khác ập đến; khi đưa no sooner hoặc hardly lên đầu câu phải đảo trợ động từ lên trước chủ ngữ và thường dùng quá khứ hoàn thành cho việc xảy ra trước. So + tính từ/trạng từ + that và such + (a/an) + tính từ + danh từ + that đều chỉ kết quả, cần phân biệt so đi với tính từ đứng một mình còn such đi với cụm danh từ. Whether...or nêu hai khả năng cần cân nhắc, thường thay cho if trong văn trang trọng và sau giới từ. Các cấu trúc này học theo cặp cố định, không trộn than với hardly hay when với no sooner.",[["No sooner had Lan sat down than the phone rang.","Lan vừa ngồi xuống thì điện thoại reo."],["It was such a hot day that we stayed indoors.","Đó là một ngày nóng đến mức chúng tôi ở trong nhà."],["Whether we go by bus or by train, we must leave early.","Dù đi xe buýt hay tàu, chúng ta cũng phải đi sớm."]]],
["Lest, for fear that, in case, suppose, whereas, otherwise","Lest và for fear that nghĩa là e rằng, sợ rằng, mang sắc thái trang trọng và lest thường đi với should hoặc động từ nguyên mẫu giả định; in case là phòng khi, nêu việc chuẩn bị trước một khả năng. Suppose mở đầu một giả định để bàn tiếp, như Suppose it rains tomorrow...; whereas đối chiếu hai mặt trái ngược, trang trọng hơn while; otherwise là nếu không thì, nêu hậu quả khi không làm điều vừa nói. Chọn liên từ theo quan hệ nghĩa: phòng ngừa, giả định, đối chiếu hay hậu quả. Trong giao tiếp thường ngày, in case và otherwise dùng nhiều hơn lest.",[["Take an umbrella in case it rains.","Hãy mang ô phòng khi trời mưa."],["Minh likes tea, whereas Lan prefers coffee.","Minh thích trà, trong khi Lan thích cà phê hơn."],["Hurry up; otherwise, we will miss the train.","Nhanh lên; nếu không, chúng ta sẽ lỡ tàu."]]]
],quiz:[
["Hardly had David closed the door ___ he heard Anna call his name.",["when","than","that","or"],0,"Đúng: when. Câu đúng: Hardly had David closed the door when he heard Anna call his name. Dịch: David vừa đóng cửa thì nghe Anna gọi tên mình. Hardly...when là cặp cố định."],
["It was ___ an interesting film that we watched it twice.",["such","so","very much","too"],0,"Đúng: such. Câu đúng: It was such an interesting film that we watched it twice. Dịch: Đó là một bộ phim thú vị đến mức chúng tôi xem hai lần. Such + a/an + tính từ + danh từ + that."],
["Write the address down ___ you forget it.",["in case","whereas","otherwise","whether"],0,"Đúng: in case. Câu đúng: Write the address down in case you forget it. Dịch: Hãy ghi địa chỉ lại phòng khi bạn quên. In case nêu việc chuẩn bị trước."],
["Lan speaks quietly, ___ her brother speaks very loudly.",["whereas","lest","suppose","in case"],0,"Đúng: whereas. Câu đúng: Lan speaks quietly, whereas her brother speaks very loudly. Dịch: Lan nói nhỏ nhẹ, trong khi anh trai cô ấy nói rất to. Whereas đối chiếu hai mặt trái ngược."]
],fill:[
["No sooner had Minh arrived ___ the meeting began. (thì; điền từ đi cặp với no sooner)","than","No sooner...than là cặp cố định: No sooner had Minh arrived than the meeting began = Minh vừa đến thì cuộc họp bắt đầu."],
["Suppose it ___ tomorrow; what shall we do? (mưa; điền động từ hiện tại đơn)","rains","Suppose + mệnh đề giả định: Suppose it rains tomorrow = Giả sử ngày mai trời mưa."]
],arrange:[["The soup was so hot that Tom could not eat it at once.","Món súp nóng đến mức Tom không thể ăn ngay được."]],
tf:[
["No sooner đi cặp với when, còn hardly đi cặp với than.",false,"Sai. No sooner...than và hardly/scarcely...when mới là cặp đúng."],
["Otherwise có thể hiểu là nếu không thì và nêu hậu quả.",true,"Đúng. Chẳng hạn Hurry up; otherwise, we will miss the train = Nhanh lên, nếu không chúng ta sẽ lỡ tàu."]
],skills:{listen:["Chủ đề Everyday life: nghe một đoạn sinh hoạt hằng ngày tự soạn, ghi lại các câu so/such...that và otherwise cùng hậu quả được nêu.","Chủ đề Communication: nghe một cuộc gọi tự soạn sắp xếp kế hoạch, xác định whether...or, in case và suppose trong lời thoại."],read:["Đọc một truyện ngắn tự soạn: gạch chân no sooner...than và hardly/scarcely...when, xác định việc nào xảy ra trước.","Đọc một bài đối chiếu hai lối sống tự soạn: tìm whereas, whether...or và otherwise, tóm tắt hai mặt đối chiếu."],write:["Viết 5 câu về một ngày bận rộn dùng no sooner...than, so...that và otherwise.","Viết đoạn chuẩn bị cho chuyến đi 5 câu dùng in case, suppose và whether...or.","Viết đoạn đối chiếu hai người bạn 5 câu dùng whereas và such...that."]}},

19:{sections:[
["Shall, would và be able to ở các thì","Shall chủ yếu dùng với I và we trong câu đề nghị hoặc hỏi ý kiến, như Shall we go now?, còn will dùng cho tương lai nói chung. Would là dạng quá khứ của will trong tường thuật, dùng cho thói quen quá khứ, lời mời lịch sự và câu điều kiện. Be able to thay cho can ở các thì can không có dạng, như will be able to, has been able to, was able to; was able to thường nhấn mạnh đã xoay xở làm được một việc cụ thể, còn could chỉ khả năng chung trong quá khứ. Chọn dạng theo thì của câu và sắc thái lịch sự cần thiết.",[["Shall we start the lesson now?","Chúng ta bắt đầu bài học bây giờ nhé?"],["Would you like some tea, Anna?","Anna, bạn có muốn uống trà không?"],["Next month, Lan will be able to swim across the lake.","Tháng tới, Lan sẽ có thể bơi qua hồ."]]],
["Need thường, need khuyết thiếu, need + V-ing và mustn't khác don't have to","Need làm động từ thường đi với to V và chia theo thì, như She needs to rest hoặc Do we need to bring books?; need làm động từ khuyết thiếu chủ yếu ở câu phủ định và nghi vấn trang trọng, như You need not come early. Need + V-ing mang nghĩa bị động, vật cần được làm, như The car needs washing. Mustn't là cấm, không được làm; don't have to là không cần thiết, làm hay không tùy ý, hai nghĩa này trái ngược nhau nên phải phân biệt kỹ. Nhầm mustn't với don't have to là lỗi rất thường gặp.",[["You need not bring any food; we have plenty.","Bạn không cần mang thức ăn; chúng ta có nhiều rồi."],["This bicycle needs repairing before Sunday.","Chiếc xe đạp này cần được sửa trước Chủ nhật."],["You mustn't smoke here, but you don't have to leave.","Bạn không được hút thuốc ở đây, nhưng bạn không cần phải rời đi."]]]
],quiz:[
["___ we meet at the library at four this afternoon?",["Shall","Would to","Must to","Able"],0,"Đúng: Shall. Câu đúng: Shall we meet at the library at four this afternoon? Dịch: Chiều nay bốn giờ chúng ta gặp nhau ở thư viện nhé? Shall we...? dùng để đề nghị."],
["After two months of practice, Minh ___ play the guitar quite well now.",["is able to","able to is","be able","can to"],0,"Đúng: is able to. Câu đúng: After two months of practice, Minh is able to play the guitar quite well now. Dịch: Sau hai tháng luyện tập, giờ Minh có thể chơi ghi-ta khá tốt. Be able to chia theo chủ ngữ và thì."],
["The windows are dirty. They need ___.",["cleaning","to clean them by themselves","clean","cleaned by they"],0,"Đúng: cleaning. Câu đúng: The windows are dirty. They need cleaning. Dịch: Cửa sổ bẩn. Chúng cần được lau. Need + V-ing mang nghĩa bị động."],
["You ___ wear a uniform on Sunday; it is not necessary.",["don't have to","mustn't","must not to","need not to"],0,"Đúng: don't have to. Câu đúng: You don't have to wear a uniform on Sunday; it is not necessary. Dịch: Chủ nhật bạn không cần mặc đồng phục; điều đó không cần thiết. Don't have to chỉ sự không cần thiết, khác mustn't là cấm."]
],fill:[
["Would you ___ to join us for dinner tonight? (muốn; điền động từ sau would you)","like","Would you like to...? là lời mời lịch sự: Would you like to join us? = Bạn có muốn tham gia cùng chúng tôi không?"],
["Lan needs ___ earlier tomorrow because of the exam. (dậy; điền to + động từ)","to get up","Need thường + to V: needs to get up earlier = cần dậy sớm hơn."]
],arrange:[["You must not touch the paintings in this museum.","Bạn không được chạm vào các bức tranh trong bảo tàng này."]],
tf:[
["Mustn't và don't have to đều có nghĩa là không cần thiết.",false,"Sai. Mustn't là cấm, không được làm; don't have to là không cần thiết, được tự chọn."],
["Will be able to dùng để nói khả năng trong tương lai thay cho will can.",true,"Đúng. Can không có dạng tương lai nên dùng will be able to."]
],skills:{listen:["Nghe một đoạn hội thoại tự soạn ở trường học: phân biệt câu cấm mustn't, câu không cần thiết don't have to và lời đề nghị shall we.","Nghe một đoạn kể quá trình học bơi tự soạn: ghi lại could, was able to và will be able to theo mốc thời gian."],read:["Đọc nội quy bể bơi tự soạn: phân loại quy định cấm, việc không cần thiết và việc cần làm với need.","Đọc một thư mời tự soạn: tìm would like, shall we và be able to, nêu chức năng lịch sự của từng cụm."],write:["Viết 5 câu nội quy lớp học phân biệt mustn't và don't have to, kèm lý do ngắn.","Viết đoạn về một kỹ năng bạn đang học 5 câu dùng could, was able to, is able to và will be able to.","Viết lời mời bạn đi chơi dùng Shall we...?, Would you like...? và một câu need not."]}},

20:{sections:[
["Giới thiệu tường thuật câu hỏi Yes/No và Wh- (chi tiết ở Unit 21)","Khi tường thuật câu hỏi, dùng asked + if hoặc whether cho câu hỏi Yes/No và asked + từ hỏi Wh- cho câu hỏi có từ hỏi, sau đó giữ trật tự chủ ngữ + động từ như câu trần thuật, không đảo trợ động từ và không dùng dấu hỏi. Thì, đại từ và trạng từ vẫn lùi và đổi như tường thuật câu trần thuật đã học. Phần này chỉ giới thiệu khung cơ bản; các dạng đặc biệt như câu hỏi lựa chọn, câu hỏi đuôi và lời đề nghị sẽ học chi tiết ở Unit 21. Lỗi thường gặp nhất là giữ nguyên trật tự câu hỏi trực tiếp sau asked.",[["Anna asked if Lan was free on Sunday.","Anna hỏi liệu Lan có rảnh vào Chủ nhật không."],["David asked where Minh lived.","David hỏi Minh sống ở đâu."],["Tom asked whether we would come early.","Tom hỏi liệu chúng ta có đến sớm không."]]],
["Đổi this, that, these, those khi tường thuật","Khi tường thuật lại sau đó hoặc ở nơi khác, this thường đổi thành that, these thành those, và các cụm như this morning có thể thành that morning tùy thời điểm kể. Nếu vật vẫn ở ngay trước mặt hoặc thời gian chưa đổi, đôi khi giữ nguyên this/these cho tự nhiên. Tương tự, here thường thành there và now thành then khi bối cảnh đã thay đổi. Nguyên tắc chung là đổi theo góc nhìn của người kể lại, không đổi máy móc mọi từ.",[["Lan said that that book was very interesting.","Lan nói rằng cuốn sách đó rất thú vị."],["Minh said he would buy those shoes the next day.","Minh nói anh ấy sẽ mua đôi giày đó vào ngày hôm sau."],["Anna told us she was busy that morning.","Anna nói với chúng tôi rằng sáng hôm đó cô ấy bận."]]]
],quiz:[
["Anna asked me ___ I liked the new school.",["if","that do","what do","did"],0,"Đúng: if. Câu đúng: Anna asked me if I liked the new school. Dịch: Anna hỏi tôi có thích trường mới không. Câu hỏi Yes/No tường thuật dùng asked if và trật tự trần thuật."],
["David asked Lan where ___.",["she lived","did she live","she does live","lived she"],0,"Đúng: she lived. Câu đúng: David asked Lan where she lived. Dịch: David hỏi Lan cô ấy sống ở đâu. Sau từ hỏi giữ chủ ngữ + động từ, không đảo did."],
["Minh said, I will read this book tomorrow. Reported: Minh said he would read ___ book the next day.",["that","this here","these","those many"],0,"Đúng: that. Câu đúng: Minh said he would read that book the next day. Dịch: Minh nói anh ấy sẽ đọc cuốn sách đó vào ngày hôm sau. This đổi thành that khi kể lại ở bối cảnh khác."],
["Tom asked ___ we wanted tea or coffee.",["whether","that","what do","if do"],0,"Đúng: whether. Câu đúng: Tom asked whether we wanted tea or coffee. Dịch: Tom hỏi chúng tôi muốn trà hay cà phê. Whether dùng cho lựa chọn và trật tự trần thuật."]
],fill:[
["Lan asked me ___ time the lesson started. (mấy giờ; điền từ hỏi)","what","Asked what time + chủ ngữ + động từ: Lan asked me what time the lesson started = Lan hỏi tôi bài học bắt đầu lúc mấy giờ."],
["Anna said she liked ___ flowers very much. (những bông hoa đó; điền từ chỉ định số nhiều đã đổi từ these)","those","These đổi thành those khi tường thuật: she liked those flowers = cô ấy thích những bông hoa đó."]
],arrange:[["Minh asked Anna if she could help him with the homework.","Minh hỏi Anna liệu cô ấy có thể giúp anh ấy làm bài tập không."]],
tf:[
["Sau asked where, vẫn giữ trật tự đảo như câu hỏi trực tiếp.",false,"Sai. Tường thuật câu hỏi dùng trật tự trần thuật: asked where she lived, không dùng did she live."],
["This luôn luôn phải đổi thành that trong mọi câu tường thuật.",false,"Sai. Đổi theo bối cảnh; nếu vật vẫn ở trước mặt và thời gian chưa đổi, có thể giữ this cho tự nhiên."]
],skills:{listen:["Nghe một đoạn hội thoại hỏi đáp tự soạn: chuyển ba câu hỏi Yes/No và hai câu hỏi Wh- sang tường thuật, kiểm tra trật tự từ.","Nghe một tin nhắn thoại tự soạn có this/these: ghi lại và tường thuật lại với that/those theo bối cảnh mới."],read:["Đọc một đoạn phỏng vấn ngắn tự soạn: gạch chân câu hỏi trực tiếp và viết lại dạng tường thuật cơ bản.","Đọc một mẩu chuyện tự soạn: tìm this/that/these/those và giải thích vì sao người kể chọn dạng đó."],write:["Viết lại 5 câu hỏi trực tiếp (Yes/No và Wh-) thành tường thuật cơ bản, chú ý if/whether và trật tự trần thuật.","Viết đoạn tường thuật một cuộc trò chuyện 5 câu, đổi this/these thành that/those và here/now khi bối cảnh thay đổi.","Viết tin nhắn kể lại cho bạn những gì Anna đã hỏi bạn hôm qua, dùng asked if và asked where/when/why."]}}
};
const UNIT_BOOK_EXTRA_3={
21:{sections:[
["Động từ tường thuật + (O) + to V","Nhiều động từ tường thuật đi với to-infinitive để nói ai được khuyên, được nhắc, được cảnh báo làm gì hoặc người nói hứa, đồng ý, từ chối làm gì. Nhóm cần tân ngữ: advise, ask, remind, tell, warn + O + to V, ví dụ advise Lan to rest. Nhóm không cần tân ngữ: agree, offer, promise, refuse + to V, vì người làm hành động chính là chủ ngữ. Phủ định đặt not trước to: promised not to be late. Đừng dùng that-clause thay thế khi động từ đã có mẫu to V rõ ràng.",[["The doctor advised David to drink more water.","Bác sĩ khuyên David uống nhiều nước hơn."],["Anna promised not to tell anyone the secret.","Anna hứa sẽ không kể bí mật cho ai."],["Tom warned us not to swim in the deep part.","Tom cảnh báo chúng tôi không bơi ở chỗ sâu."]]],
["Động từ tường thuật + (O/giới từ) + V-ing","Một nhóm khác đi với V-ing: admit, deny, suggest + V-ing khi không nêu người thực hiện riêng. Nếu có người thực hiện, dùng O + V-ing hoặc giới từ cố định: insist on, apologize for, thank O for, accuse O of, blame O for + V-ing. Giới từ phải học thuộc theo động từ, không đổi thành to. Câu phủ định có thể là denied taking hoặc denied having taken nếu hành động xảy ra trước. Suggest không đi với O + to V; hãy dùng suggest V-ing hoặc suggest that S should V.",[["Minh admitted breaking the cup by accident.","Minh thừa nhận đã lỡ làm vỡ cốc."],["Lan thanked Anna for helping her move house.","Lan cảm ơn Anna vì đã giúp cô ấy chuyển nhà."],["He insisted on paying for everyone.","Anh ấy khăng khăng đòi trả tiền cho mọi người."]]]
],quiz:[
["She reminded me ___ the door before leaving.",["to lock","locking","lock","locked"],0,"Remind + O + to V. Câu đúng: She reminded me to lock the door before leaving. = Cô ấy nhắc tôi khóa cửa trước khi đi."],
["Tom denied ___ the money.",["to take","take","taking","took"],2,"Deny + V-ing. Câu đúng: Tom denied taking the money. = Tom phủ nhận việc lấy tiền."],
["Anna apologized ___ arriving late.",["to","for","of","with"],1,"Apologize for + V-ing. Câu đúng: Anna apologized for arriving late. = Anna xin lỗi vì đến muộn."],
["They offered ___ us to the station.",["driving","to drive","drive","drove"],1,"Offer + to V. Câu đúng: They offered to drive us to the station. = Họ đề nghị chở chúng tôi ra ga."]
],fill:[
["Lan suggested ___ (take) a short break.","taking","Suggest + V-ing: Lan suggested taking a short break. = Lan đề xuất nghỉ ngắn."],
["He warned the children not ___ (play) near the road.","to play","Warn + O + not to V: He warned the children not to play near the road. = Anh ấy cảnh báo bọn trẻ không chơi gần đường."]
],arrange:[["Minh promised to help Lan with her homework.","Minh hứa giúp Lan làm bài tập về nhà."]],
tf:[["Có thể nói: She suggested me to go home.",false,"Sai. Suggest không dùng O + to V; nói She suggested going home hoặc She suggested that I should go home."],
["Accuse someone of doing something nghĩa là buộc tội ai làm việc gì.",true,"Đúng. Ví dụ: They accused him of lying. = Họ buộc tội anh ta nói dối."]],
skills:{listen:["Nghe-nói: Một bạn đóng vai giáo viên nhắc học sinh nộp bài, bạn kia tường thuật lại bằng reminded/advised + O + to V.","Nghe-nói: Kể lại một lời xin lỗi và một lời cảm ơn, dùng apologized for và thanked ... for + V-ing."],
read:["Đọc đoạn hội thoại ngắn và gạch chân động từ tường thuật, rồi phân loại thành nhóm + to V và nhóm + V-ing.","Đọc tin nhắn xin lỗi/cảm ơn, viết lại mỗi ý bằng một động từ tường thuật khác mà không đổi nghĩa."],
write:["Viết 6 câu tường thuật lời khuyên, lời hứa, lời từ chối bằng advise/promise/refuse.","Viết đoạn 80 từ kể một hiểu lầm, dùng admit, deny, apologize for, thank for.","Viết lại 5 câu trực tiếp thành câu tường thuật, chú ý not to V và giới từ cố định."]}},

22:{sections:[
["Ngoại động từ, nội động từ và câu không bị động","Chỉ ngoại động từ có tân ngữ mới chuyển sang bị động được, vì tân ngữ trở thành chủ ngữ mới. Nội động từ như arrive, happen, sleep, die, belong, consist of không có tân ngữ nên không có dạng bị động. Một số động từ có tân ngữ nhưng vẫn không dùng bị động trong nghĩa sở hữu hoặc trạng thái: have, lack, resemble, suit, fit. Trước khi chuyển câu, hãy hỏi: động từ tác động lên vật/người nào? Nếu không trả lời được, giữ câu chủ động.",[["The train arrived late.","Chuyến tàu đến muộn. (arrive là nội động từ, không bị động)"],["This bag belongs to Lan.","Chiếc túi này thuộc về Lan. (không nói is belonged)"],["The shirt fits Minh well.","Chiếc áo vừa với Minh. (fit ở nghĩa vừa vặn không bị động)"]]],
["Vị trí trạng từ trong bị động và by / with","Trạng từ chỉ cách thức thường đứng giữa be và quá khứ phân từ: was carefully checked, hoặc sau phân từ nếu muốn nhấn mạnh nhẹ hơn. Trạng từ thời gian/nơi chốn thường ở cuối câu. By + người/tác nhân gây ra hành động; with + công cụ, vật liệu hoặc phương tiện dùng để làm. Nếu tác nhân không quan trọng hoặc không biết, bỏ cụm by.",[["The report was carefully checked by Anna.","Bản báo cáo được Anna kiểm tra cẩn thận."],["The window was broken with a stone.","Cửa sổ bị vỡ bằng một hòn đá."],["The soup is made with fresh vegetables.","Món súp được làm bằng rau tươi."]]]
],quiz:[
["Which sentence is correct?",["The accident was happened yesterday.","The accident happened yesterday.","The accident is happened yesterday.","The accident was happen yesterday."],1,"Happen là nội động từ, không bị động. Câu đúng: The accident happened yesterday. = Tai nạn xảy ra hôm qua."],
["The letter was ___ written by Tom.",["careful","carefully","care","caring"],1,"Trạng từ đứng giữa be và phân từ: was carefully written. = Lá thư được Tom viết cẩn thận."],
["The door was opened ___ a key.",["by","with","from","of"],1,"With + công cụ. Câu đúng: The door was opened with a key. = Cửa được mở bằng chìa khóa."],
["This house ___ to my uncle.",["is belonged","was belonged","belongs","is belong"],2,"Belong không dùng bị động. Câu đúng: This house belongs to my uncle. = Ngôi nhà này thuộc về chú tôi."]
],fill:[
["The cake was made ___ fresh eggs and milk. (by/with)","with","With + nguyên liệu/công cụ: made with fresh eggs and milk = làm bằng trứng và sữa tươi."],
["The room was ___ (tidy) cleaned before the guests arrived. Dùng trạng từ của tidy.","tidily","Trạng từ giữa be và phân từ: was tidily cleaned = được dọn dẹp gọn gàng."]
],arrange:[["The bridge was built by local workers in 1990.","Cây cầu được công nhân địa phương xây dựng vào năm 1990."]],
tf:[["Mọi động từ có tân ngữ đều chuyển sang bị động tự nhiên.",false,"Sai. Have, resemble, suit, fit, lack thường không dùng bị động dù có tân ngữ."],
["By thường chỉ tác nhân, with thường chỉ công cụ hoặc vật liệu.",true,"Đúng. Ví dụ: painted by Lan, painted with a brush."]],
skills:{listen:["Nghe-nói: Nghe 5 câu chủ động, chỉ chuyển sang bị động những câu có ngoại động từ và giải thích câu còn lại.","Nghe-nói: Mô tả cách một món ăn được làm, dùng was made with và trạng từ cách thức."],
read:["Đọc đoạn văn về một công trình, khoanh cụm by/with và xác định tác nhân hay công cụ.","Đọc 8 câu, đánh dấu câu nào không thể bị động hóa vì nội động từ hoặc động từ trạng thái."],
write:["Viết 5 câu bị động có trạng từ ở vị trí đúng và cụm by/with phân biệt rõ.","Viết đoạn giới thiệu một sản phẩm: được làm ở đâu, bằng vật liệu gì, bởi ai.","Sửa 5 câu bị động sai kiểu is happened, is belonged thành câu đúng."]}},

23:{sections:[
["Viết lại tình huống bằng câu điều kiện","Khi viết lại, trước hết xác định tình huống thật hay giả định và thời gian của nó. Điều kiện loại 1 dùng cho khả năng thật ở hiện tại/tương lai: If + hiện tại đơn, will/can/may + V. Loại 2 dùng cho điều trái hiện tại: If + quá khứ đơn, would/could + V. Loại 3 dùng cho điều trái quá khứ: If + quá khứ hoàn thành, would have + V3. Từ nối unless = if not, provided/as long as = miễn là, in case = phòng khi.",[["Unless you hurry, you will miss the bus.","Nếu bạn không nhanh, bạn sẽ lỡ xe buýt."],["If I were you, I would rest today.","Nếu tôi là bạn, tôi sẽ nghỉ hôm nay."],["If Lan had left earlier, she would have caught the train.","Nếu Lan đi sớm hơn, cô ấy đã bắt kịp tàu."]]],
["Mệnh lệnh và động từ khuyết thiếu trong điều kiện loại 1","Mệnh đề chính của loại 1 không chỉ có will; có thể là mệnh lệnh để ra chỉ dẫn: If you feel tired, take a rest. Cũng có thể dùng can, may, might, must, should để chỉ khả năng, sự cho phép, bắt buộc hoặc lời khuyên. Mệnh đề if vẫn dùng hiện tại đơn, không dùng will sau if trong mẫu cơ bản. Khi viết lại từ câu có otherwise/or, đổi thành if ... not.",[["If it rains, take an umbrella with you.","Nếu trời mưa, hãy mang theo ô."],["If you finish early, you can go home.","Nếu bạn xong sớm, bạn có thể về nhà."],["Study hard, or you may fail the test. = If you do not study hard, you may fail the test.","Hãy học chăm, nếu không bạn có thể trượt bài kiểm tra."]]]
],quiz:[
["If you see Anna, ___ her this note.",["give","will give","gave","would give"],0,"Mệnh lệnh ở mệnh đề chính loại 1. Câu đúng: If you see Anna, give her this note. = Nếu gặp Anna, hãy đưa cô ấy tờ giấy này."],
["Unless David ___ now, he will be late.",["leaves","will leave","left","would leave"],0,"Unless + hiện tại đơn. Câu đúng: Unless David leaves now, he will be late. = Nếu David không đi bây giờ, anh ấy sẽ muộn."],
["If I had known the address, I ___ you.",["will visit","would visit","would have visited","visit"],2,"Loại 3 trái quá khứ. Câu đúng: If I had known the address, I would have visited you. = Nếu tôi biết địa chỉ, tôi đã đến thăm bạn."],
["If the weather is fine tomorrow, we ___ go for a walk.",["would have","can","had","were"],1,"Loại 1 với can chỉ khả năng. Câu đúng: If the weather is fine tomorrow, we can go for a walk. = Nếu mai trời đẹp, chúng ta có thể đi dạo."]
],fill:[
["If you feel sick, ___ (see) a doctor at once. Dùng mệnh lệnh.","see","Mệnh đề chính là mệnh lệnh: If you feel sick, see a doctor at once. = Nếu thấy ốm, hãy đi khám ngay."],
["Hurry up, or you ___ miss the train. (may)","may","Or = nếu không: Hurry up, or you may miss the train. = Nhanh lên, nếu không bạn có thể lỡ tàu."]
],arrange:[["If Minh studies hard, he can pass the exam.","Nếu Minh học chăm, cậu ấy có thể đỗ kỳ thi."]],
tf:[["Sau if trong điều kiện loại 1 cơ bản, ta dùng will để chỉ tương lai.",false,"Sai. Dùng hiện tại đơn sau if: If it rains, we will stay home."],
["Unless nghĩa là if not.",true,"Đúng. Unless you hurry = If you do not hurry."]],
skills:{listen:["Nghe-nói: Nghe 4 tình huống đời thường và đáp lại bằng điều kiện loại 1 có mệnh lệnh hoặc can/must.","Nghe-nói: Đóng vai tư vấn: If I were you, I would... cho 3 vấn đề học tập/sức khỏe."],
read:["Đọc biển hướng dẫn an toàn, viết lại mỗi chỉ dẫn thành câu If..., mệnh lệnh.","Đọc đoạn kể một chuyến đi lỡ hẹn, viết lại 3 ý bằng điều kiện loại 3."],
write:["Viết lại 6 câu dùng unless, provided, in case, otherwise mà không đổi nghĩa.","Viết đoạn kế hoạch cuối tuần với ít nhất 4 câu loại 1 dùng will/can/may/mệnh lệnh.","Viết thư khuyên bạn bằng điều kiện loại 2 và một câu loại 3 nhìn lại quá khứ."]}},

24:{sections:[
["Mệnh đề quan hệ: khi nào dùng that, khi nào không","That dùng được cho người và vật trong mệnh đề xác định, đặc biệt sau so sánh nhất, all, everything, only, first và khi tiền ngữ gồm cả người lẫn vật. Không dùng that trong mệnh đề không xác định sau dấu phẩy, và không dùng that ngay sau giới từ: the house in which..., không nói in that. Nếu that là tân ngữ trong mệnh đề xác định, có thể bỏ: the book (that) I bought. Nếu that là chủ ngữ thì không bỏ được.",[["This is the best film that I have ever seen.","Đây là bộ phim hay nhất tôi từng xem."],["Lan, who lives near me, is very kind.","Lan, người sống gần tôi, rất tốt bụng. (không dùng that sau dấu phẩy)"],["The book I bought yesterday is interesting.","Cuốn sách tôi mua hôm qua rất thú vị. (bỏ that làm tân ngữ)"]]],
["Câu nhấn mạnh It is/was ... that và kết hợp hai câu","Cấu trúc chẻ It is/was + thành phần nhấn mạnh + that + phần còn lại giúp làm nổi bật người, vật, thời gian hoặc nơi chốn. Khi kết hợp hai câu, bỏ thành phần trùng lặp và giữ đúng thì: It was Lan that called me, không phải It was Lan that she called me. Nếu nhấn mạnh người, có thể dùng who thay that trong văn phong trang trọng. Động từ sau that chia theo chủ ngữ gốc của phần còn lại.",[["It was Minh that fixed the computer.","Chính Minh là người đã sửa máy tính."],["It is on Sunday that we visit our grandparents.","Chính vào Chủ nhật chúng tôi thăm ông bà."],["It was the noise that woke the baby.","Chính tiếng ồn đã làm em bé thức giấc."]]]
],quiz:[
["This is the only key ___ opens the gate.",["that","what","where","whose"],0,"Sau only, dùng that. Câu đúng: This is the only key that opens the gate. = Đây là chiếc chìa duy nhất mở được cổng."],
["Anna, ___ mother is a teacher, studies hard.",["that","whose","which","what"],1,"Mệnh đề không xác định chỉ sở hữu dùng whose. Câu đúng: Anna, whose mother is a teacher, studies hard. = Anna, người có mẹ là giáo viên, học chăm."],
["It was Tom ___ broke the window.",["which","where","that","what"],2,"Câu chẻ nhấn mạnh người. Câu đúng: It was Tom that broke the window. = Chính Tom đã làm vỡ cửa sổ."],
["The house ___ we stayed was very quiet.",["in which","in that","which in","that in"],0,"Giới từ + which, không dùng in that. Câu đúng: The house in which we stayed was very quiet. = Ngôi nhà chúng tôi ở rất yên tĩnh."]
],fill:[
["It ___ Lan that helped me yesterday. (is/was)","was","Quá khứ nên dùng was: It was Lan that helped me yesterday. = Chính Lan đã giúp tôi hôm qua."],
["Everything ___ he said was true.","that","Sau everything dùng that: Everything that he said was true. = Mọi điều anh ấy nói đều đúng."]
],arrange:[["It was Anna that won the first prize.","Chính Anna đã giành giải nhất."]],
tf:[["Có thể bỏ that khi nó làm chủ ngữ trong mệnh đề quan hệ.",false,"Sai. Chỉ bỏ được khi that làm tân ngữ; chủ ngữ phải giữ."],
["Không dùng that trong mệnh đề quan hệ không xác định có dấu phẩy.",true,"Đúng. Dùng who/which/whose tùy tiền ngữ."]],
skills:{listen:["Nghe-nói: Nghe hai câu rời và kết hợp thành một câu nhấn mạnh It was...that...","Nghe-nói: Mô tả người/vật bằng mệnh đề quan hệ, luyện bỏ that khi làm tân ngữ."],
read:["Đọc đoạn văn, gạch chân mệnh đề quan hệ và ghi rõ that bắt buộc, tùy chọn hay cấm dùng.","Đọc hai câu ngắn từng cặp và nối bằng who/which/that/whose cho đúng."],
write:["Viết 5 câu chẻ nhấn mạnh người, thời gian, nơi chốn, lý do khác nhau.","Viết đoạn giới thiệu lớp học dùng ít nhất 4 mệnh đề quan hệ, một câu có dấu phẩy.","Kết hợp 6 cặp câu thành câu quan hệ hoặc câu chẻ, giữ nguyên nghĩa."]}},

25:{sections:[
["So sánh số lượng với danh từ: as many/much...as","As many + danh từ đếm được số nhiều + as dùng cho số lượng bằng nhau: as many books as. As much + danh từ không đếm được + as: as much water as. Phủ định not as/so many/much...as nghĩa là ít hơn. Chú ý danh từ luôn đứng giữa many/much và as thứ hai. Với tiền, thời gian coi như một lượng tổng thể thường dùng much.",[["Lan has as many notebooks as Minh.","Lan có nhiều vở bằng Minh."],["There is not as much sugar as we need.","Không có nhiều đường như chúng ta cần."],["David does not have as many free days as Anna.","David không có nhiều ngày nghỉ bằng Anna."]]],
["More/fewer/less...than và the most/fewest/least","More dùng cho cả đếm được và không đếm được khi nhiều hơn. Fewer + danh từ đếm được số nhiều khi ít hơn về số lượng; less + danh từ không đếm được khi ít hơn về lượng. So sánh nhất: the most + danh từ, the fewest + đếm được, the least + không đếm được. Trong văn nói less people nghe thấy nhưng bài thi chuẩn dùng fewer people. Đừng quên than sau so sánh hơn.",[["This class has fewer students than that class.","Lớp này có ít học sinh hơn lớp kia."],["We use less plastic than before.","Chúng ta dùng ít nhựa hơn trước."],["Anna made the fewest mistakes in the test.","Anna mắc ít lỗi nhất trong bài kiểm tra."]]]
],quiz:[
["Minh has ___ books as Lan.",["as many","as much","more many","the most"],0,"Books đếm được số nhiều. Câu đúng: Minh has as many books as Lan. = Minh có nhiều sách bằng Lan."],
["There is ___ traffic today than yesterday.",["fewer","less","fewest","many"],1,"Traffic không đếm được nên less. Câu đúng: There is less traffic today than yesterday. = Hôm nay ít giao thông hơn hôm qua."],
["Of the three bags, this one holds the ___ items.",["fewest","least","less","fewer"],0,"Items đếm được, so sánh nhất the fewest. Câu đúng: this one holds the fewest items. = túi này chứa ít đồ nhất."],
["She drinks ___ coffee than her brother.",["fewer","less","many","few"],1,"Coffee không đếm được. Câu đúng: She drinks less coffee than her brother. = Cô ấy uống ít cà phê hơn anh trai."]
],fill:[
["We need as ___ chairs as guests. (many/much)","many","Chairs đếm được: as many chairs as guests = số ghế bằng số khách."],
["This route takes the ___ time of all. (least/fewest)","least","Time không đếm được: the least time = ít thời gian nhất."]
],arrange:[["Anna has fewer pencils than Tom.","Anna có ít bút chì hơn Tom."]],
tf:[["Fewer dùng với danh từ không đếm được, less dùng với danh từ đếm được.",false,"Sai, ngược lại: fewer + đếm được số nhiều, less + không đếm được."],
["Not as many...as có nghĩa là ít hơn.",true,"Đúng. Ví dụ: not as many friends as = không nhiều bạn bằng, tức ít bạn hơn."]],
skills:{listen:["Nghe-nói: So sánh hai bức tranh lớp học bằng as many, fewer, less và the most.","Nghe-nói: Nghe số liệu mua sắm và nói lại ai mua nhiều/ít nhất."],
read:["Đọc bảng số liệu dân số/lượng mưa và viết 5 câu so sánh số lượng.","Đọc đoạn văn, sửa lỗi many/much, fewer/less trong các câu so sánh."],
write:["Viết đoạn so sánh hai thành phố về dân số, công viên, giao thông, mưa.","Viết 6 câu dùng as many/much as, more/fewer/less than, the most/fewest/least.","Viết bảng kế hoạch tiết kiệm nước/nhựa với mục tiêu less và fewer cụ thể."]}},

26:{sections:[
["The + so sánh hơn + danh từ: vị trí của danh từ","Trong mẫu the + tính từ so sánh hơn + danh từ, danh từ đứng ngay sau tính từ: the taller boy, the more expensive phone. Khi so sánh hai đối tượng xác định, dùng the + comparative để chỉ người/vật có mức cao hơn trong hai. Nếu tính từ dài, more đứng trước tính từ và danh từ sau tính từ: the more careful driver. Không đặt danh từ giữa more và tính từ.",[["Lan is the taller of the two sisters.","Lan là người cao hơn trong hai chị em."],["Choose the cheaper bag, please.","Hãy chọn chiếc túi rẻ hơn."],["Minh is the more careful driver of the two.","Minh là người lái xe cẩn thận hơn trong hai người."]]],
["Phân biệt the + comparative và comparative + than","Khi có than và đối tượng so sánh mở, thường không có the trước comparative: Anna is taller than Tom. Khi chỉ chọn một trong hai đối tượng đã biết, dùng the + comparative, thường kèm of the two. Mẫu càng...càng: The + comparative + S + V, the + comparative + S + V, danh từ nếu có vẫn sau tính từ: the more books you read... Cần phân biệt the more + danh từ số nhiều với the more + tính từ.",[["Tom is older than Minh.","Tom lớn tuổi hơn Minh."],["Of the two roads, this is the shorter one.","Trong hai con đường, đây là đường ngắn hơn."],["The more books you read, the more words you learn.","Bạn càng đọc nhiều sách, bạn càng học nhiều từ."]]]
],quiz:[
["Of the two phones, I prefer the ___ one.",["more expensive","most expensive","expensive more","expensiver"],0,"Chọn một trong hai dùng the + comparative. Câu đúng: I prefer the more expensive one. = Tôi thích chiếc đắt hơn."],
["Lan is ___ than Anna.",["the taller","taller","tallest","more tall"],1,"Có than, không dùng the. Câu đúng: Lan is taller than Anna. = Lan cao hơn Anna."],
["___ you practise, the better you speak.",["More","The more","Most","The most"],1,"Mẫu càng...càng. Câu đúng: The more you practise, the better you speak. = Bạn càng luyện tập, bạn nói càng tốt."],
["Choose the ___ answer of the two.",["better","best","well","more good"],0,"Hai đáp án dùng the better. Câu đúng: Choose the better answer of the two. = Hãy chọn đáp án tốt hơn trong hai đáp án."]
],fill:[
["Minh is the ___ (young) of the two brothers.","younger","Một trong hai: the younger = người trẻ hơn."],
["The ___ (much) water you drink, the healthier you feel.","more","The more water... = càng uống nhiều nước..."]
],arrange:[["Anna is the more careful student of the two.","Anna là học sinh cẩn thận hơn trong hai người."]],
tf:[["Nói the more expensive phone là đúng vị trí danh từ.",true,"Đúng. Danh từ phone đứng sau tính từ expensive."],
["Khi có than, luôn phải thêm the trước tính từ so sánh hơn.",false,"Sai. Mẫu thường: taller than, không phải the taller than."]],
skills:{listen:["Nghe-nói: Nghe mô tả hai lựa chọn và chọn một bằng the cheaper/the safer/the more convenient.","Nghe-nói: Luyện mẫu càng...càng về học tập, sức khỏe, tiết kiệm."],
read:["Đọc quảng cáo hai sản phẩm và gạch chân the + comparative + danh từ.","Đọc đoạn văn và phân biệt câu có than với câu chọn một trong hai."],
write:["Viết đoạn so sánh hai lựa chọn du lịch, kết luận bằng the better choice.","Viết 5 câu càng...càng, trong đó hai câu có danh từ sau more.","Viết lại câu so sánh hơn thành câu the + comparative + of the two khi phù hợp."]}},

27:{sections:[
["Danh từ phái sinh + that-clause","Một số danh từ phái sinh từ tính từ/động từ đi với mệnh đề that để nêu nội dung: the fact that, the news that, the belief that, the possibility that, the decision that. Danh từ như happiness, kindness, development, agreement cần học hậu tố và giới từ đi kèm. Mệnh đề that sau danh từ không phải mệnh đề quan hệ nên không bỏ that tùy tiện trong văn viết trang trọng và không thay bằng which. Động từ chính chia theo danh từ đứng đầu.",[["The fact that David passed the exam surprised everyone.","Việc David đỗ kỳ thi khiến mọi người ngạc nhiên."],["There is a possibility that it will rain tonight.","Có khả năng tối nay trời mưa."],["Her kindness to strangers is well known.","Lòng tốt của cô ấy với người lạ được nhiều người biết đến."]]],
["Otherwise và quá khứ hoàn thành giả định","Otherwise nghĩa là nếu không thì, nối hậu quả xấu nếu điều trước không xảy ra: Hurry, otherwise you will be late. Nó cũng có thể nghĩa là mặt khác/khác đi tùy ngữ cảnh. Quá khứ hoàn thành giả định xuất hiện trong điều kiện loại 3 và ước muốn trái quá khứ: If I had known..., I wish I had studied... Hành động giả định xảy ra trước một mốc quá khứ nên dùng had + V3. Đừng dùng would have trong mệnh đề if/wish.",[["Take a map; otherwise, you may get lost.","Hãy mang bản đồ; nếu không, bạn có thể bị lạc."],["I wish I had saved more money last year.","Tôi ước năm ngoái mình đã tiết kiệm nhiều tiền hơn."],["If Anna had set an alarm, she would not have overslept.","Nếu Anna đặt báo thức, cô ấy đã không ngủ quên."]]]
],quiz:[
["The news ___ Lan won the prize spread quickly.",["that","what","which of","whose"],0,"Danh từ news + that-clause. Câu đúng: The news that Lan won the prize spread quickly. = Tin Lan giành giải lan nhanh."],
["Hurry up; ___, we will miss the bus.",["otherwise","therefore","however","instead"],0,"Otherwise = nếu không. Câu đúng: Hurry up; otherwise, we will miss the bus. = Nhanh lên; nếu không chúng ta lỡ xe buýt."],
["I wish I ___ harder for the test.",["study","studied","had studied","would study"],2,"Ước trái quá khứ dùng had + V3. Câu đúng: I wish I had studied harder for the test. = Tôi ước mình đã học chăm hơn cho bài kiểm tra."],
["The ___ of the new library took two years.",["develop","development","developed","developing"],1,"Cần danh từ phái sinh development. Câu đúng: The development of the new library took two years. = Việc xây dựng/phát triển thư viện mới mất hai năm."]
],fill:[
["There is a chance ___ Minh will come tomorrow.","that","Danh từ chance + that: There is a chance that Minh will come tomorrow. = Có khả năng Minh sẽ đến ngày mai."],
["If we had left earlier, we ___ (not miss) the train.","would not have missed","Loại 3: would not have missed = đã không lỡ tàu."]
],arrange:[["The fact that Anna speaks three languages is impressive.","Việc Anna nói ba ngôn ngữ thật ấn tượng."]],
tf:[["Otherwise luôn có nghĩa là do đó.",false,"Sai. Otherwise thường nghĩa là nếu không thì; do đó là therefore."],
["Sau I wish về quá khứ, dùng had + quá khứ phân từ.",true,"Đúng. Ví dụ: I wish I had known earlier."]],
skills:{listen:["Nghe-nói: Nghe một tin vui và tường thuật bằng The news that... / The fact that...","Nghe-nói: Kể một tiếc nuối quá khứ bằng I wish I had... và otherwise."],
read:["Đọc đoạn tin tức ngắn, tìm danh từ + that và xác định nội dung mệnh đề that.","Đọc câu chuyện lỡ chuyến đi, viết lại hậu quả bằng otherwise và loại 3."],
write:["Viết đoạn dùng fact, possibility, decision, belief + that-clause.","Viết 5 câu tiếc nuối quá khứ và cách rút kinh nghiệm cho lần sau.","Tạo danh sách 10 danh từ phái sinh kèm câu ví dụ và giới từ đi kèm."]}},

28:{sections:[
["Câu giao tiếp theo tình huống, chữ cái và chủ đề","Học câu giao tiếp hiệu quả nhất khi xếp theo tình huống: chào hỏi, giới thiệu, hỏi đường, mua sắm, đặt bàn, xin lỗi, cảm ơn, tạm biệt. Trong mỗi tình huống, học cặp hỏi-đáp đi cùng nhau thay vì câu rời. Khi tra theo chữ cái, chú ý từ khóa đầu câu như Could you...?, Would you mind...?, How about...? để nhận diện chức năng. Cùng một ý có mức lịch sự khác nhau: Can you...? thân mật hơn Could you please...?",[["Could you tell me the way to the station?","Bạn có thể chỉ đường đến ga không?"],["Would you mind opening the window?","Bạn có phiền mở cửa sổ không?"],["How about meeting at seven?","Gặp nhau lúc bảy giờ thì sao?"]]],
["Practice: nghe đánh số, sắp xếp hội thoại, đọc ghi chú điền lịch","Bài nghe đánh số yêu cầu nghe từ khóa và thứ tự xuất hiện, không chỉ nghe một từ quen. Sắp xếp hội thoại cần tìm câu mở đầu, cặp hỏi-đáp, từ nối như then, after that và câu kết. Bài đọc ghi chú điền lịch phải đối chiếu ngày, giờ, người, địa điểm; chú ý sửa đổi như moved to, cancelled, instead. Ghi chú ngắn thường bỏ chủ ngữ và mạo từ, nên khi điền phải khôi phục đúng thông tin.",[["First, check in; then go to Gate 5.","Trước tiên làm thủ tục; sau đó đến Cổng 5."],["The meeting was moved to Friday afternoon.","Cuộc họp được chuyển sang chiều thứ Sáu."],["Call Lan at 6 p.m. about the tickets.","Gọi Lan lúc 6 giờ tối về vé."]]]
],quiz:[
["A: Would you mind closing the door? B: ___",["Not at all.","Yes, I mind very much yesterday.","I am door.","No, I am closing yesterday."],0,"Đáp lịch sự: Not at all. = Không phiền chút nào."],
["Which sentence is for asking the way?",["Could you tell me how to get to the museum?","How much is this shirt?","I would like a table for two.","See you later."],0,"Hỏi đường: Could you tell me how to get to the museum? = Bạn chỉ đường đến bảo tàng được không?"],
["Note: Dentist moved from Tue 9:00 to Thu 10:30. When is the appointment?",["Tuesday 9:00","Thursday 10:30","Tuesday 10:30","Thursday 9:00"],1,"Moved to chỉ lịch mới: Thursday 10:30. = Hẹn nha sĩ chuyển sang thứ Năm 10:30."],
["Choose the best opening of a dialogue.",["Good morning. Can I help you?","That is all, goodbye.","Then he went home.","Because it was raining."],0,"Câu mở đầu dịch vụ: Good morning. Can I help you? = Chào buổi sáng. Tôi giúp gì được cho bạn?"]
],fill:[
["A: How about ___ (meet) after class?","meeting","How about + V-ing: How about meeting after class? = Gặp nhau sau giờ học thì sao?"],
["Note: Call Tom ___ 7 p.m. (at/on/in)","at","Giờ cụ thể dùng at: at 7 p.m. = lúc 7 giờ tối."]
],arrange:[["Could you please speak more slowly?","Bạn có thể nói chậm hơn được không?"]],
tf:[["Khi sắp xếp hội thoại, câu trả lời thường đứng trước câu hỏi tương ứng.",false,"Sai. Thường hỏi trước, trả lời sau; cần dựa vào cặp hỏi-đáp và ngữ cảnh."],
["Moved to trong ghi chú lịch nghĩa là lịch đã chuyển sang thời gian mới.",true,"Đúng. Phải điền thời gian mới, không điền thời gian cũ."]],
skills:{listen:["Nghe-nói: Nghe 6 câu giao tiếp, đánh số theo thứ tự tình huống được nhắc và nói chức năng từng câu.","Nghe-nói: Nghe hội thoại xáo trộn từng câu, sắp xếp lại rồi đóng vai đọc đúng thứ tự."],
read:["Đọc ghi chú tuần của Lan và điền lịch học, họp, gọi điện, hủy/đổi lịch.","Đọc danh sách câu giao tiếp theo chữ cái, xếp lại theo chủ đề mua sắm, hỏi đường, đặt bàn."],
write:["Viết hội thoại 8 lượt ở quầy vé, có chào, hỏi giá, chọn giờ, cảm ơn, tạm biệt.","Viết ghi chú lịch tuần bằng cụm ngắn, rồi viết lại thành 5 câu đầy đủ.","Soạn thẻ câu giao tiếp cho 4 tình huống, mỗi tình huống 3 cặp hỏi-đáp."]}},

29:{sections:[
["Gọi điện, mời, gợi ý và khen/chúc mừng","Khi gọi điện, giới thiệu tên, xin gặp người cần, để lại lời nhắn và xác nhận số: This is David speaking. May I speak to Lan? Lời mời lịch sự dùng Would you like to...? và đáp nhận/từ chối kèm lý do. Gợi ý dùng Why don't we...?, How about...?, Let's...; khen cụ thể điều gì tốt và chúc mừng kèm lời chúc. Tránh trả lời cụt khi từ chối; thêm cảm ơn và đề xuất khác nếu có thể.",[["Hello, this is Minh speaking. May I speak to Anna?","Xin chào, Minh đây. Tôi có thể nói chuyện với Anna không?"],["Would you like to join us for dinner?","Bạn có muốn ăn tối cùng chúng tôi không?"],["Congratulations on passing your exam!","Chúc mừng bạn đỗ kỳ thi!"]]],
["Ý kiến, đồng tình một phần, tặng quà, tin vui và hỏi thăm","Nêu ý kiến bằng I think, In my opinion; đồng tình một phần dùng I agree to some extent, but... để vừa công nhận vừa thêm ý khác. Khi tặng quà, nói lý do và lời chúc; người nhận cảm ơn và nhận xét món quà. Thông báo tin vui cần nêu tin chính trước, chi tiết sau. Hỏi thăm sức khỏe/công việc dùng How have you been?, How is your family? và lắng nghe trả lời trước khi chuyển chủ đề.",[["I agree with you to some extent, but the cost is high.","Tôi đồng ý với bạn phần nào, nhưng chi phí cao."],["This small gift is for you. I hope you like it.","Món quà nhỏ này dành cho bạn. Tôi hy vọng bạn thích."],["How have you been? How is your new job?","Dạo này bạn thế nào? Công việc mới ra sao?"]]]
],quiz:[
["A: Hello, may I speak to Lan? B: ___",["Speaking.","I am speak Lan.","Yes, she speak yesterday.","No, speaking is."],0,"Người nghe chính là Lan đáp: Speaking. = Tôi đây."],
["Which is a polite invitation?",["Would you like to come to my party?","Come party now.","You must party.","Party is come."],0,"Lời mời lịch sự: Would you like to come to my party? = Bạn có muốn đến bữa tiệc của tôi không?"],
["A: I got a new job! B: ___",["Congratulations! That is great news.","I am sorry to hear that.","Never mind.","What a pity!"],0,"Chúc mừng tin vui: Congratulations! That is great news. = Chúc mừng! Đó là tin tuyệt vời."],
["Which shows partial agreement?",["I agree completely.","I agree to some extent, but we need more time.","I totally disagree.","No idea at all."],1,"Đồng tình một phần: I agree to some extent, but we need more time. = Tôi đồng ý phần nào, nhưng chúng ta cần thêm thời gian."]
],fill:[
["Why don't we ___ (visit) Anna this weekend?","visit","Why don't we + V nguyên mẫu: Why don't we visit Anna...? = Sao chúng ta không thăm Anna cuối tuần này?"],
["Congratulations ___ your graduation! (on/for/at)","on","Congratulations on + danh từ/V-ing: Congratulations on your graduation! = Chúc mừng bạn tốt nghiệp!"]
],arrange:[["How have you been since we last met?","Dạo này bạn thế nào kể từ lần cuối chúng ta gặp nhau?"]],
tf:[["Khi từ chối lời mời lịch sự, nên cảm ơn và nêu lý do ngắn gọn.",true,"Đúng. Ví dụ: Thank you, but I have to work that day."],
["I am sorry to hear that dùng để chúc mừng tin vui.",false,"Sai. Câu đó dùng chia buồn/tiếc khi nghe tin xấu."]],
skills:{listen:["Nghe-nói: Đóng vai gọi điện xin gặp người, để lại lời nhắn và xác nhận số điện thoại.","Nghe-nói: Luyện mời, nhận/từ chối lịch sự, gợi ý hoạt động cuối tuần."],
read:["Đọc thiệp chúc mừng và tin nhắn tặng quà, xác định lời chúc, lý do, chi tiết tin vui.","Đọc đoạn tranh luận ngắn và tìm câu đồng tình hoàn toàn, một phần, phản đối."],
write:["Viết kịch bản gọi điện 8 lượt có giới thiệu, xin gặp, nhắn lại, chào kết.","Viết thiệp chúc mừng kèm tặng quà cho bạn đỗ kỳ thi hoặc có việc mới.","Viết đoạn ý kiến có đồng tình một phần về học trực tuyến."]}},

30:{sections:[
["Thành ngữ theo hình thức: danh từ, tính từ, động từ và giới từ","Thành ngữ không dịch từng từ; hãy học cả cụm và tình huống dùng. Cụm danh từ: a piece of cake = việc dễ, a breath of fresh air = điều mới mẻ dễ chịu. Cụm tính từ: as busy as a bee = bận rộn, as cool as a cucumber = bình tĩnh. Cụm động từ: break the ice = phá vỡ ngượng ngùng, hit the books = bắt đầu học. Cụm giới từ: by heart = thuộc lòng, in the long run = về lâu dài.",[["The test was a piece of cake for Anna.","Bài kiểm tra rất dễ đối với Anna."],["Lan learned the poem by heart.","Lan học thuộc lòng bài thơ."],["A short game helped break the ice.","Một trò chơi ngắn giúp phá vỡ sự ngượng ngùng."]]],
["Thành ngữ màu sắc và bộ phận cơ thể","Màu sắc trong thành ngữ mang nghĩa bóng: feel blue = buồn, green with envy = ghen tị, see red = nổi giận, black and white = rõ ràng. Bộ phận cơ thể: keep an eye on = trông chừng, lend a hand = giúp một tay, cost an arm and a leg = rất đắt, learn by heart. Khi dùng, chú ý động từ chia theo chủ ngữ và tân ngữ đi kèm. Tránh dùng quá nhiều thành ngữ trong văn trang trọng.",[["Minh felt blue after his friend moved away.","Minh cảm thấy buồn sau khi bạn chuyển đi."],["Could you lend me a hand with these boxes?","Bạn giúp tôi một tay với mấy chiếc hộp này được không?"],["Please keep an eye on my bag for a minute.","Hãy trông giúp túi của tôi một phút."]]]
],quiz:[
["The homework was a piece of cake. It was ___.",["very easy","very sweet","a real cake","impossible"],0,"A piece of cake = rất dễ. Câu: The homework was a piece of cake. = Bài tập rất dễ."],
["She knows the song by heart. She ___.",["memorized it","sings with her heart","wrote it on paper","forgot it"],0,"By heart = thuộc lòng. Câu: She knows the song by heart. = Cô ấy thuộc lòng bài hát."],
["He felt blue yesterday. He felt ___.",["happy","sad","angry","hungry"],1,"Feel blue = cảm thấy buồn. Câu: He felt blue yesterday. = Hôm qua anh ấy cảm thấy buồn."],
["Can you lend me a hand? means ___.",["Can you help me?","Can you give me your hand?","Can you shake hands?","Can you lend me money?"],0,"Lend a hand = giúp đỡ. Câu: Can you lend me a hand? = Bạn giúp tôi một tay được không?"]
],fill:[
["Please keep an ___ on the children while I cook. (eye/ear/hand)","eye","Keep an eye on = trông chừng: Keep an eye on the children. = Hãy trông bọn trẻ."],
["It is time to hit the ___ and study for the exam. (books/road/ice)","books","Hit the books = bắt đầu học: hit the books and study = bắt đầu học bài."]
],arrange:[["Learning idioms is useful in the long run.","Học thành ngữ hữu ích về lâu dài."]],
tf:[["Thành ngữ thường nên dịch từng từ để hiểu đúng nghĩa.",false,"Sai. Nghĩa thành ngữ là nghĩa bóng của cả cụm, không cộng nghĩa từng từ."],
["Cost an arm and a leg nghĩa là rất đắt.",true,"Đúng. Ví dụ: That car costs an arm and a leg. = Chiếc xe đó rất đắt."]],
skills:{listen:["Nghe-nói: Nghe 6 câu có thành ngữ màu sắc/cơ thể và đoán nghĩa qua ngữ cảnh trước khi tra.","Nghe-nói: Đóng vai hội thoại ngắn, mỗi người dùng tự nhiên 2 thành ngữ đã học."],
read:["Đọc đoạn truyện ngắn, gạch chân thành ngữ và phân loại danh từ/tính từ/động từ/giới từ.","Đọc câu có thành ngữ và chọn cách diễn đạt lại đúng nghĩa bóng."],
write:["Viết đoạn 90 từ dùng 5 thành ngữ thuộc ít nhất 3 nhóm hình thức khác nhau.","Làm thẻ học 12 thành ngữ: cụm, nghĩa, câu ví dụ gốc, tình huống nên/không nên dùng.","Viết lại 6 câu thường thành câu có thành ngữ mà không đổi nghĩa chính."]}}
};
const UNIT_DETAIL = Object.assign({}, UNIT_DETAIL_A, UNIT_DETAIL_B, UNIT_DETAIL_C);
const UNIT_BOOK_EXTRA = Object.assign({}, UNIT_BOOK_EXTRA_1, UNIT_BOOK_EXTRA_2, UNIT_BOOK_EXTRA_3);
Object.keys(UNIT_BOOK_EXTRA).forEach(function (k) {
  const det = UNIT_DETAIL[k];
  const ex = UNIT_BOOK_EXTRA[k];
  if (!det || !ex) return;
  det.sections = det.sections.concat(ex.sections);
  det.quiz = det.quiz.concat(ex.quiz);
  det.fill = det.fill.concat(ex.fill);
  det.arrange = det.arrange.concat(ex.arrange);
  det.tf = det.tf.concat(ex.tf);
});
function unitBookSkillsHtml(u) {
  const ex = UNIT_BOOK_EXTRA[u[0]];
  if (!ex || !ex.skills) return '';
  const list = function (items) {
    return '<ul class="unit-points">' + items.map(function (t) { return '<li>' + esc(unitText(t)) + '</li>'; }).join('') + '</ul>';
  };
  return '<div class="card lesson-panel" style="margin-top:18px"><h2>' + jjIcon('grammar', 26) + ' Luyện thêm theo kỹ năng</h2>'
    + '<h3 style="margin-top:14px">Listening and speaking</h3>' + list(ex.skills.listen)
    + '<h3 style="margin-top:16px">Reading</h3>' + list(ex.skills.read)
    + '<h3 style="margin-top:16px">Writing</h3>' + list(ex.skills.write) + '</div>';
}

const GRAMMAR_UNITS = [].concat(UNITS_A, UNITS_B, UNITS_C);
const UNIT_TABS = [
  ['grammar', 'grammar', 'Tổng quan'],
  ['detail', 'read', 'Bài học chi tiết'],
  ['practice', 'write', 'Bài tập áp dụng']
];
let unitCur = null;
let unitTab = 'grammar';
function unitByNo(n) { return GRAMMAR_UNITS.find(u => u[0] === n) || null; }
function replaceDavid(text, account) {
  return String(text).replace(/(?<![\p{L}\p{N}_])David('s|’s)?(?![\p{L}\p{N}_])/gu,
    (whole, poss) => account + (poss || ''));
}
function unitText(t, context) {
  if (!currentUser || !t) return t;
  const account = String(currentUser.displayName || '').trim();
  if (!account || account.length > 40 || account.includes('@')) return t;
  const ctx = String(context || t);
  if (/(?<![\p{L}\p{N}_])David(?![\p{L}\p{N}_])/u.test(ctx)
      && !/(?<![\p{L}\p{N}_])David(?![\p{L}\p{N}_])/u.test(account)
      && !ctx.includes(account)) {
    return replaceDavid(t, account);
  }
  // Cau co tu hai nhan vat mau khac nhau tro len thi giu nguyen ten mau:
  // thay ca hai thanh ten tai khoan se thanh trung ten kieu
  // "Minh and Minh are at home now." Chi cau mot nhan vat moi doi ten.
  // context la cap cau Anh-Viet/hoi thoai chua doan dang hien thi, de
  // ban dich va tung dong khong bi doi ten lech voi cau goc.
  if (sampleNamesIn(context || t).size !== 1) return t;
  return replaceSampleName(String(t), account);
}
function unitRec(n) { return (S.units || {})[n] || {}; }
function viewUnits() {
  const done = GRAMMAR_UNITS.filter(u => unitRec(u[0]).done).length;
  const cards = GRAMMAR_UNITS.map(u => {
    const r = unitRec(u[0]);
    const secs = r.sections || {};
    const secDone = ['grammar', 'listen', 'read', 'write'].filter(k => secs[k]).length;
    return `<button class="unit-card ${r.done ? 'done' : ''}" onclick="openUnit(${u[0]})">
      <span class="unit-card-top"><span class="unit-no">Unit ${u[0]}</span>${r.done ? '<span class="pill ok">✓ ĐÃ HỌC</span>' : r.best != null ? `<span class="pill gold">Cao nhất ${r.best}%</span>` : ''}</span>
      <b class="unit-card-title">${esc(u[1])}</b>
      <span class="unit-card-formula">${esc(u[2])}</span>
      <span class="unit-card-topics">${esc(u[5][0][0])} · ${esc(u[5][1][0])}</span>
      <span class="progress"><i style="width:${Math.round(secDone / 4 * 100)}%"></i></span>
      <span class="unit-card-meta">${(UNIT_DETAIL[u[0]] || {}).sections ? UNIT_DETAIL[u[0]].sections.length + ' mục phân loại · ' : ''}${secDone}/4 kỹ năng đã luyện</span>
    </button>`;
  }).join('');
  return `<div class="card"><h2>${jjIcon('grammar', 26)} Lộ trình Unit ngữ pháp 1–30</h2></div>
  <div class="unit-grid" style="margin-top:18px">${cards}</div>`;
}

/* Kien thuc Unit chi tiet (29/12/2026): chuc nang tung thanh phan/cau truc,
   cach ap dung tung buoc, vi du phan tich tung phan + vi sao dung cau truc do. */
const UNIT_DEEP_1 = {
1:{
fn:"Unit này dạy bộ khung của mọi câu tiếng Anh: ai/cái gì làm gì, tác động lên ai/cái gì, ở đâu và khi nào. Tiếng Anh bắt buộc có chủ ngữ và động từ, và trật tự các thành phần cố định hơn tiếng Việt, nên nắm khung S + V + (O) + trạng ngữ là nền để học mọi thì về sau.",
parts:[
["S — chủ ngữ","Người/vật thực hiện hành động hoặc được nói tới; đứng đầu câu, trả lời 'ai/cái gì?'. Dấu hiệu: danh từ hoặc đại từ I/you/he/she/it/we/they ngay trước động từ. Tiếng Anh không bỏ chủ ngữ như tiếng Việt ('Đi học đây' phải là 'I go to school')."],
["V — động từ chính","Hành động hoặc trạng thái của chủ ngữ; đứng ngay sau S, trả lời 'làm gì / thế nào?'. Động từ quyết định câu có cần tân ngữ hay không: sleep, arrive tự đủ nghĩa; read, help cần đối tượng phía sau."],
["O — tân ngữ","Người/vật chịu tác động của động từ, trả lời 'động từ + ai/cái gì?'. Đứng ngay sau V, trước nơi chốn/thời gian: read a book, help Lan. Một số động từ (give, send, show, teach) có hai tân ngữ: người nhận (IO) đứng trước, vật (DO) đứng sau."],
["C — bổ ngữ sau be","Sau be (am/is/are/was/were) không có tân ngữ mà có bổ ngữ mô tả chủ ngữ: nghề nghiệp, tính chất, nơi chốn (She is a teacher / kind / at home). Bổ ngữ nói chủ ngữ là ai/thế nào, không phải đối tượng bị tác động."],
["Trạng ngữ (Adverbial) — nơi chốn, thời gian, cách thức","Thành phần chỉ cách thức, nơi chốn, thời gian, thường đặt cuối câu theo thứ tự: cách thức → nơi chốn → thời gian (carefully at school every day). Trạng ngữ có thể là một trạng từ (yesterday, slowly), một cụm giới từ/danh từ (at home, every evening) hoặc một mệnh đề; trạng từ (adverb) chỉ là một loại từ gồm một từ, còn trạng ngữ là vai trò của cả thành phần đó trong câu."],
["Trợ động từ trong phủ định/câu hỏi","Câu phủ định thêm not sau trợ động từ (do not, is not); câu hỏi đảo trợ động từ lên trước S (Do you like tea?). Động từ chính sau do/does/did luôn về nguyên mẫu không -s/-ed."]
],
apply:[
"Bước 1: Xác định chủ ngữ — hỏi 'ai/cái gì thực hiện việc này?' và đặt S ở đầu câu, không bỏ trống.",
"Bước 2: Chọn động từ và kiểm tra nó có cần tân ngữ không: nếu hành động tác động lên người/vật khác (read, buy, help) thì đặt O ngay sau V; nếu tự đủ nghĩa (sleep, arrive) thì bỏ qua O.",
"Bước 3: Thêm trạng ngữ ở cuối theo thứ tự cách thức → nơi chốn → thời gian; không chen trạng ngữ giữa V và O.",
"Bước 4: Nếu là câu hỏi/phủ định, mượn trợ động từ do/does/did (hoặc đảo be) và đưa động từ chính về nguyên mẫu; đọc lại kiểm tra đủ S + V chưa."
],
analysis:[
{en:"Lan reads an English book at home every evening.",vi:"Lan đọc một cuốn sách tiếng Anh ở nhà mỗi buổi tối.",why:"Câu này dùng khung S + V + O + nơi chốn + thời gian vì hành động 'đọc' tác động lên một vật cụ thể là cuốn sách, nên bắt buộc có tân ngữ đứng ngay sau động từ. Nếu nói 'Lan reads every evening' thì câu vẫn đúng nhưng mất thông tin đọc cái gì; còn đặt 'at home' chen giữa reads và an English book là sai trật tự tiếng Anh.",seg:[["Lan","S — chủ ngữ","Người thực hiện hành động đọc; đứng đầu câu, là chủ ngữ số ít nên động từ phía sau thêm -s."],["reads","V — động từ chính","Hành động Lan làm; thêm -s vì chủ ngữ Lan tương đương she. Động từ read cần tân ngữ nên ngay sau nó phải có vật được đọc."],["an English book","O — tân ngữ","Vật chịu tác động của việc đọc, trả lời 'reads what?'. Đứng ngay sau động từ, trước nơi chốn và thời gian."],["at home","Trạng ngữ nơi chốn (Adverbial)","Cho biết đọc ở đâu; đây là cụm giới từ at + nơi làm trạng ngữ, không phải một trạng từ đơn lẻ, đặt sau tân ngữ theo trật tự chuẩn."],["every evening.","Trạng ngữ thời gian (Adverbial)","Cho biết khi nào/tần suất; đây là cụm danh từ every + evening làm trạng ngữ, không phải một trạng từ đơn lẻ, đặt cuối câu sau nơi chốn."]]},
{en:"David gave Anna a small gift yesterday.",vi:"Hôm qua David tặng Anna một món quà nhỏ.",why:"Động từ give là động từ hai tân ngữ: vừa có người nhận (Anna) vừa có vật được tặng (a small gift), nên câu dùng khung S + V + IO + DO. Cách nói tương đương 'David gave a small gift to Anna yesterday' cũng đúng, nhưng khi người nhận đứng trước vật thì không dùng to; ngược lại vật đứng trước thì bắt buộc có to trước người nhận.",seg:[["David","S — chủ ngữ","Người thực hiện hành động tặng."],["gave","V — động từ chính (quá khứ của give)","Hành động tặng đã xảy ra; gave là dạng quá khứ bất quy tắc của give."],["Anna","IO — tân ngữ gián tiếp (người nhận)","Người nhận món quà; đứng ngay sau động từ, trước vật được tặng, và không có giới từ to ở cách nói này."],["a small gift","DO — tân ngữ trực tiếp (vật)","Vật được tặng, trả lời 'gave what?'; đứng sau người nhận."],["yesterday.","Trạng ngữ thời gian","Mốc thời gian quá khứ, đặt cuối câu và là dấu hiệu cho thấy động từ phải ở quá khứ (gave)."]]}
]
},
2:{
fn:"Unit này dạy cách gọi tên người/vật (danh từ) và cách thay thế chúng bằng đại từ để khỏi lặp lại. Điểm khó nhất với người Việt là danh từ đếm được phải có dạng số nhiều khi nhiều hơn một, còn danh từ không đếm được thì không thêm -s và luôn đi với động từ số ít.",
parts:[
["Danh từ đếm được (countable)","Đếm được thành từng cái: a book, two books, three students. Số ít bắt buộc có a/an hoặc the/my/this đứng trước; số nhiều đa số thêm -s/-es (box→boxes, city→cities), một số bất quy tắc: man→men, child→children, tooth→teeth."],
["Danh từ không đếm được (uncountable)","Chất lỏng, vật liệu, khái niệm trừu tượng: water, rice, information, advice, homework. Không dùng a/an, không thêm -s, động từ chia số ít (The water is cold). Muốn đếm phải mượn đơn vị: a glass of water, a piece of advice."],
["Đại từ chủ ngữ","I, you, he, she, it, we, they — đứng đầu câu làm S, thay cho danh từ đã nhắc. Dạng này quyết định cách chia động từ: he/she/it + V-s/es, còn I/you/we/they + V nguyên mẫu."],
["Đại từ tân ngữ","me, you, him, her, it, us, them — đứng sau động từ hoặc giới từ, thay cho người/vật chịu tác động: I help her, talk to them. Không dùng dạng chủ ngữ ở vị trí này (sai: I help she)."],
["Tính từ sở hữu và đại từ sở hữu","Tính từ sở hữu my/your/his/her/its/our/their luôn đứng trước danh từ (my book). Đại từ sở hữu mine/yours/his/hers/ours/theirs đứng một mình thay cả cụm (This book is mine = my book)."],
["Đại từ phản thân và chỉ định","myself, yourself, himself... dùng khi S và O là cùng một người (He hurt himself) hoặc nhấn mạnh 'tự mình'. this/that (số ít, gần/xa) và these/those (số nhiều) chỉ định vật cụ thể: this book, those students."]
],
apply:[
"Bước 1: Nhìn danh từ và hỏi 'đếm được từng cái không?' — đếm được thì quyết định số ít (thêm a/an/the) hay số nhiều (thêm -s/-es hoặc dạng bất quy tắc); không đếm được thì giữ nguyên, không a/an, không -s.",
"Bước 2: Khi danh từ đã nhắc rồi và muốn thay thế, xác định vị trí: làm chủ ngữ thì dùng I/he/she/they..., đứng sau động từ/giới từ thì dùng me/him/her/them....",
"Bước 3: Nói về sở hữu: còn danh từ phía sau thì dùng my/her/their + danh từ; không còn danh từ thì dùng mine/hers/theirs đứng một mình.",
"Bước 4: Kiểm tra động từ khớp với danh từ/đại từ: số ít và không đếm được đi với is/has/V-s; số nhiều đi với are/have/V nguyên mẫu."
],
analysis:[
{en:"Anna has two children and she loves them very much.",vi:"Anna có hai đứa con và cô ấy rất yêu chúng.",why:"Câu này cho thấy cả hai mặt của Unit: danh từ đếm được số nhiều bất quy tắc (children, không phải childs) và đại từ thay thế để tránh lặp (she thay Anna, them thay two children). Nếu lặp nguyên danh từ 'Anna loves two children' câu vẫn hiểu được nhưng nặng và thiếu tự nhiên; dùng đại từ tân ngữ them vì vị trí sau động từ loves đòi dạng tân ngữ, không phải they.",seg:[["Anna","Danh từ riêng — chủ ngữ","Tên người cụ thể, không dùng mạo từ; là chủ ngữ số ít nên động từ has (không phải have)."],["has","Động từ chính","Dạng của have dành cho he/she/it và danh từ số ít như Anna."],["two children","Danh từ đếm được số nhiều bất quy tắc","child đổi thành children khi số nhiều, không thêm -s; có số đếm two đứng trước vì đếm được."],["and she","Liên từ + đại từ chủ ngữ","she thay cho Anna ở mệnh đề thứ hai để khỏi lặp tên; đứng đầu mệnh đề nên dùng dạng chủ ngữ."],["loves","Động từ chính","Thêm -s vì chủ ngữ she; love cần tân ngữ phía sau."],["them very much.","Đại từ tân ngữ + trạng từ","them thay cho two children, đứng sau động từ nên dùng dạng tân ngữ (không phải they); very much bổ nghĩa mức độ cho loves."]]},
{en:"This information is useful, so please write it in your notebook.",vi:"Thông tin này hữu ích, vì vậy hãy viết nó vào vở của bạn.",why:"information là danh từ không đếm được nên không có a/an, không thêm -s và động từ is chia số ít, dù nghĩa tiếng Việt 'thông tin' không cho biết ít hay nhiều. Đại từ it thay cho information ở mệnh đề sau; nếu viết 'informations are' là lỗi điển hình của người học vì áp quy tắc số nhiều lên danh từ không đếm được.",seg:[["This information","Đại từ chỉ định + danh từ không đếm được","this chỉ định thông tin cụ thể này; information không thêm -s, không dùng a/an vì không đếm được từng cái."],["is useful,","Động từ be + tính từ bổ ngữ","is chia số ít theo information; useful mô tả tính chất của thông tin."],["so please write","Liên từ kết quả + mệnh lệnh lịch sự","so nối nguyên nhân–kết quả; please + động từ nguyên mẫu write tạo câu yêu cầu lịch sự, chủ ngữ you được lược bỏ trong mệnh lệnh."],["it","Đại từ tân ngữ","Thay cho this information, đứng sau động từ write nên dùng dạng tân ngữ it."],["in your notebook.","Giới từ + tính từ sở hữu + danh từ","your đứng trước danh từ notebook để chỉ sở hữu (vở của bạn); in chỉ nơi viết vào."]]}
]
},
3:{
fn:"Unit này dạy khi nào đặt a/an, khi nào đặt the và khi nào không đặt mạo từ nào trước danh từ. Nguyên tắc cốt lõi: a/an giới thiệu một vật chưa xác định, the chỉ vật mà cả người nói và người nghe đều biết rõ là vật nào, còn nói chung chung thì bỏ mạo từ.",
parts:[
["a/an — nhắc lần đầu, chưa xác định","Dùng trước danh từ đếm được số ít khi nhắc lần đầu hoặc nói một vật bất kỳ: I saw a dog. Chọn a hay an theo âm đầu, không theo chữ cái: an hour (âm /aʊ/), a university (âm /juː/)."],
["a/an — nghề nghiệp, số lượng, tần suất","Nói nghề nghiệp bắt buộc có a/an: She is a teacher. Cũng dùng với nghĩa 'một': a hundred, và tần suất: twice a week, 60 km an hour."],
["the — đã xác định, đã nhắc","Dùng khi vật đã nhắc trước đó hoặc cả hai bên đều biết rõ: I saw a dog. The dog was big. Cũng dùng khi có cụm bổ nghĩa xác định phía sau: the book on the table, the students in my class."],
["the — duy nhất, nhất, thứ tự, nhạc cụ","Vật duy nhất: the sun, the moon; so sánh nhất: the best; số thứ tự: the first; chơi nhạc cụ: play the piano. Đây là các trường hợp cố định phải nhớ kèm the."],
["Không mạo từ — nói chung, trừu tượng","Danh từ số nhiều hoặc không đếm được nói chung chung thì bỏ mạo từ: Dogs are friendly, Water is important, Love is... Nếu thêm the sẽ thành nói về nhóm cụ thể đã xác định."],
["Không mạo từ — bữa ăn, thể thao, môn học, ngôn ngữ","have breakfast/lunch/dinner, play football, study English/math, go to school/bed/work (đi với mục đích chính). Tên riêng, tên nước, thành phố, đường phố cũng thường không mạo từ: Vietnam, Hanoi, Oxford Street."]
],
apply:[
"Bước 1: Hỏi danh từ có đếm được số ít không — nếu không (số nhiều/không đếm được) thì loại a/an, chỉ còn chọn the hoặc không mạo từ.",
"Bước 2: Hỏi người nghe có biết chính xác vật nào không: đã nhắc rồi, duy nhất, có bổ nghĩa xác định → the; nhắc lần đầu, một vật bất kỳ, nghề nghiệp → a/an (chọn theo âm đầu).",
"Bước 3: Nếu nói chung chung về cả loại, hoặc thuộc nhóm bữa ăn/thể thao/môn học/ngôn ngữ/tên riêng → không mạo từ.",
"Bước 4: Đọc lại câu: danh từ đếm được số ít không bao giờ đứng trơ trọi — phải có a/an, the, my, this... đứng trước."
],
analysis:[
{en:"Minh bought a new phone yesterday, but the phone stopped working today.",vi:"Hôm qua Minh mua một chiếc điện thoại mới, nhưng chiếc điện thoại đó hôm nay ngừng hoạt động.",why:"Đây là mẫu kinh điển a → the: lần đầu nhắc chiếc điện thoại thì dùng a vì người nghe chưa biết là chiếc nào; lần thứ hai dùng the vì đã xác định rõ là chiếc vừa mua. Nếu dùng the ngay từ đầu, người nghe sẽ thắc mắc 'chiếc nào?'; nếu dùng a ở lần hai, câu nghe như một chiếc điện thoại khác hẳn.",seg:[["Minh","Danh từ riêng — chủ ngữ","Tên người, không dùng mạo từ."],["bought","Động từ quá khứ","Hành động mua đã xảy ra hôm qua."],["a new phone","a + tính từ + danh từ số ít — nhắc lần đầu","a báo hiệu một chiếc điện thoại chưa xác định, người nghe mới nghe lần đầu; new đứng giữa mạo từ và danh từ."],["yesterday, but","Trạng ngữ thời gian + liên từ tương phản","yesterday chốt mốc quá khứ; but nối hai ý trái ngược nhau."],["the phone","the + danh từ — đã xác định","the chỉ đúng chiếc điện thoại vừa nhắc ở vế trước, cả hai bên đều biết là chiếc nào."],["stopped working today.","Động từ + trạng ngữ thời gian","Sự việc xảy ra hôm nay, đối lập với yesterday ở vế đầu."]]},
{en:"Lan plays the piano very well and she loves music.",vi:"Lan chơi piano rất hay và cô ấy yêu âm nhạc.",why:"Câu này đặt cạnh nhau hai quy tắc ngược nhau: nhạc cụ đi với the cố định (play the piano) trong khi music nói chung chung là danh từ không đếm được nên không mạo từ. Nếu nói 'plays piano' thì thiếu the theo chuẩn Anh–Mỹ thông dụng; nếu nói 'loves the music' thì nghĩa đổi thành yêu một bản nhạc cụ thể nào đó đã xác định.",seg:[["Lan","Danh từ riêng — chủ ngữ","Tên người, không mạo từ."],["plays","Động từ chính","Thêm -s vì chủ ngữ Lan (she); play ở đây nghĩa là chơi nhạc cụ."],["the piano","the + nhạc cụ","Cụm cố định play the + tên nhạc cụ: the piano, the guitar, the violin."],["very well","Trạng từ mức độ + cách thức","Bổ nghĩa cho plays: chơi hay đến mức nào."],["and she loves","Liên từ + đại từ chủ ngữ + động từ","she thay cho Lan; loves thêm -s theo she."],["music.","Danh từ không đếm được, không mạo từ","Âm nhạc nói chung chung, không phải một bản nhạc cụ thể, nên bỏ mạo từ và không thêm -s."]]}
]
},
4:{
fn:"Unit này dạy cách nói số lượng mà không cần con số chính xác: một ít, nhiều, ít, mỗi, tất cả. Chọn lượng từ đúng phụ thuộc vào hai điều: danh từ đếm được hay không đếm được, và câu khẳng định, phủ định hay câu hỏi.",
parts:[
["some / any — một ít, một vài","some dùng trong câu khẳng định và lời mời/đề nghị (Would you like some tea?); any dùng trong câu phủ định và câu hỏi thông thường (I don't have any money. Do you have any questions?). Cả hai đi được với danh từ số nhiều và không đếm được."],
["much / many — nhiều","many + danh từ đếm được số nhiều (many books); much + danh từ không đếm được (much water). Trong câu khẳng định thông thường người ta ưa a lot of hơn much/many, nhưng much/many vẫn chuẩn trong câu hỏi và phủ định: How many...? not much."],
["few / a few, little / a little — ít","few/little (không có a) mang nghĩa tiêu cực 'quá ít, gần như không có'; a few/a little nghĩa tích cực 'một ít, đủ dùng'. few/a few + đếm được số nhiều; little/a little + không đếm được."],
["each / every — mỗi","Cả hai + danh từ số ít và động từ số ít: each student, every day. each nhấn từng cá thể riêng lẻ (thường khi số lượng nhỏ, xác định); every nhấn toàn thể không sót một ai/cái nào và dùng cho tần suất: every morning."],
["a lot of / lots of / plenty of — rất nhiều","Đi với cả đếm được số nhiều lẫn không đếm được, dùng thoải mái trong câu khẳng định: a lot of friends, a lot of time. plenty of còn hàm ý 'thừa đủ, không lo thiếu'."],
["no / none, both / either / neither, all","no + danh từ = không có chút nào (no money); none đứng một mình. both = cả hai, either = một trong hai, neither = không cái nào trong hai (động từ số ít với either/neither khi làm chủ ngữ); all = tất cả (từ ba trở lên)."]
],
apply:[
"Bước 1: Xác định danh từ đếm được số nhiều hay không đếm được — đây là điều kiện tiên quyết: many/few cho đếm được, much/little cho không đếm được.",
"Bước 2: Nhìn dạng câu: khẳng định ưu tiên some/a lot of; phủ định và câu hỏi ưu tiên any, much, many.",
"Bước 3: Quyết định sắc thái 'ít': muốn nói ít nhưng đủ, tích cực → a few/a little; ít đến mức đáng lo, gần như không → few/little.",
"Bước 4: Kiểm tra động từ phía sau: each/every + danh từ số ít đi với động từ số ít; lượng từ + danh từ số nhiều đi với động từ số nhiều."
],
analysis:[
{en:"We don't have much time, but we have a few good ideas.",vi:"Chúng tôi không có nhiều thời gian, nhưng chúng tôi có một vài ý tưởng hay.",why:"Câu đối lập hai loại danh từ: time không đếm được nên đi với much trong câu phủ định, còn ideas đếm được số nhiều nên đi với a few. Chọn a few (có a) để mang nghĩa tích cực 'một vài ý tưởng, đủ để làm việc'; nếu bỏ a thành few ideas, nghĩa sẽ thành 'rất ít ý tưởng' mang sắc thái bi quan, ngược ý câu.",seg:[["We","Đại từ chủ ngữ số nhiều","Nhóm người nói, đi với động từ nguyên mẫu have."],["don't have","Phủ định hiện tại đơn","do not rút gọn + have nguyên mẫu; câu phủ định là môi trường điển hình của much/any."],["much time,","much + danh từ không đếm được","time (thời gian) không đếm được nên dùng much, không dùng many; không thêm -s cho time."],["but we have","Liên từ tương phản + khẳng định","but chuyển sang ý tích cực đối lập với vế trước."],["a few good ideas.","a few + tính từ + danh từ số nhiều","ideas đếm được nên dùng a few (một vài, sắc thái tích cực); good đứng giữa lượng từ và danh từ."]]},
{en:"Every student in the class has some homework today.",vi:"Mỗi học sinh trong lớp hôm nay đều có một ít bài tập về nhà.",why:"every nhấn mạnh không sót học sinh nào và bắt buộc đi với danh từ số ít student cùng động từ số ít has, dù nghĩa là nói về cả lớp. some dùng trong câu khẳng định trước homework — danh từ không đếm được nên không có a, không thêm -s; nếu đổi thành any thì câu khẳng định này sẽ sai chuẩn.",seg:[["Every student","every + danh từ số ít","every luôn đi với danh từ số ít dù nghĩa bao quát cả nhóm; nhấn mạnh từng học sinh một, không sót ai."],["in the class","Cụm giới từ bổ nghĩa","Xác định nhóm học sinh nào: trong lớp này (the vì lớp đã xác định)."],["has","Động từ số ít","Chia theo every student (số ít) nên dùng has, không dùng have."],["some homework","some + danh từ không đếm được","some trong câu khẳng định; homework không đếm được nên không a/an, không -s."],["today.","Trạng ngữ thời gian","Mốc thời gian hôm nay, đặt cuối câu."]]}
]
},
5:{
fn:"Thì hiện tại đơn nói về thói quen lặp lại, sự thật luôn đúng và sở thích lâu dài — những việc không gắn với một thời điểm cụ thể. Dấu hiệu nhận biết là always, usually, often, every day/week, và động từ thêm -s/-es khi chủ ngữ là he/she/it hoặc danh từ số ít.",
parts:[
["S + V nguyên mẫu (I/you/we/they)","Chủ ngữ I, you, we, they và danh từ số nhiều dùng động từ nguyên mẫu không thêm gì: They live in Hanoi. Đây là dạng gốc trong từ điển."],
["S + V-s/es (he/she/it)","Chủ ngữ ngôi thứ ba số ít thêm -s: reads, plays; tận cùng -o/-s/-x/-ch/-sh thêm -es: goes, watches; phụ âm + y đổi thành -ies: studies. Đây là lỗi sai phổ biến nhất của thì này."],
["do/does — phủ định và câu hỏi","Phủ định: S + do/does not + V nguyên mẫu (He does not play). Câu hỏi: Do/Does + S + V nguyên mẫu? (Does she like tea?). Khi đã có does, động từ chính bỏ -s vì does đã gánh dấu hiệu ngôi thứ ba."],
["be: am/is/are","Động từ be chia riêng: I am, he/she/it is, you/we/they are; phủ định thêm not sau be, câu hỏi đảo be lên trước S. Không dùng do/does với be (sai: Does she is happy?)."],
["Trạng từ tần suất và vị trí","always (luôn luôn), usually, often, sometimes, rarely, never đặt trước động từ thường (She often reads) nhưng sau be (She is often late). every day/week/month đặt cuối câu."],
["Lịch trình và sự thật","Giờ tàu, lịch học, chương trình dùng hiện tại đơn dù nói về tương lai: The train leaves at 7. Sự thật khoa học cũng vậy: Water boils at 100°C."]
],
apply:[
"Bước 1: Hỏi việc này có phải thói quen/sự thật/sở thích lâu dài không, và tìm dấu hiệu always/usually/every day — nếu đúng thì chọn hiện tại đơn thay vì tiếp diễn.",
"Bước 2: Nhìn chủ ngữ: he/she/it/danh từ số ít → động từ thêm -s/-es theo quy tắc chính tả; còn lại giữ nguyên mẫu.",
"Bước 3: Nếu phủ định hoặc hỏi, mượn do/does theo chủ ngữ và đưa động từ chính về nguyên mẫu (bỏ -s đã thêm).",
"Bước 4: Đặt trạng từ tần suất đúng chỗ: trước động từ thường, sau be; every + thời gian đặt cuối câu."
],
analysis:[
{en:"Tom usually gets up at six and he walks to school every day.",vi:"Tom thường dậy lúc sáu giờ và anh ấy đi bộ đến trường mỗi ngày.",why:"usually và every day cho thấy đây là thói quen lặp lại hằng ngày, đúng chức năng của hiện tại đơn; nếu dùng hiện tại tiếp diễn (is getting up) sẽ nghe như chỉ đang xảy ra ngay lúc này, sai với ý thói quen. Cả hai động từ đều thêm -s vì chủ ngữ Tom/he là ngôi thứ ba số ít.",seg:[["Tom","Chủ ngữ số ít","Tên người, tương đương he, nên động từ phía sau phải thêm -s."],["usually","Trạng từ tần suất","Nghĩa 'thường thường'; đặt trước động từ thường gets, là dấu hiệu của hiện tại đơn."],["gets up","Động từ + tiểu từ","get up nghĩa là thức dậy; thêm -s thành gets vì chủ ngữ Tom."],["at six","Cụm giới từ thời gian","Giờ giấc dùng at: at six, at 7.30."],["and he walks","Liên từ + đại từ chủ ngữ + động từ -s","he thay cho Tom; walks thêm -s theo he."],["to school every day.","Cụm chỉ hướng + trạng ngữ tần suất","to school chỉ hướng đi; every day đặt cuối câu, khẳng định thói quen lặp lại."]]},
{en:"Does Anna speak Japanese at work?",vi:"Anna có nói tiếng Nhật ở nơi làm việc không?",why:"Đây là câu hỏi hiện tại đơn về thói quen/khả năng thường xuyên, nên mượn trợ động từ Does đưa lên đầu câu vì chủ ngữ Anna là ngôi thứ ba số ít. Động từ chính speak giữ nguyên mẫu, không thêm -s, vì Does đã mang dấu hiệu ngôi thứ ba rồi; viết 'Does Anna speaks' là lỗi thừa -s rất hay gặp.",seg:[["Does","Trợ động từ câu hỏi","Dạng của do dành cho he/she/it; đứng đầu câu để tạo câu hỏi Yes/No."],["Anna","Chủ ngữ số ít","Người được hỏi về; đứng sau trợ động từ trong câu hỏi."],["speak","Động từ chính nguyên mẫu","Sau Does, động từ bỏ -s và về nguyên mẫu speak (không phải speaks)."],["Japanese","Danh từ ngôn ngữ — tân ngữ","Tên ngôn ngữ viết hoa, không dùng mạo từ."],["at work?","Cụm giới từ nơi chốn","Nơi làm việc nói chung dùng at work, không có the."]]}
]
},
6:{
fn:"Thì hiện tại tiếp diễn nói về việc đang diễn ra ngay lúc nói hoặc quanh thời điểm hiện tại, và cả kế hoạch tương lai gần đã sắp xếp chắc chắn. Công thức cốt lõi là am/is/are + V-ing; thiếu be hoặc thiếu -ing đều sai.",
parts:[
["S + am/is/are + V-ing","be chia theo chủ ngữ (I am, he/she/it is, you/we/they are) rồi cộng động từ thêm -ing: She is reading. be là phần bắt buộc, không được bỏ như tiếng Việt 'Cô ấy đang đọc'."],
["Chính tả thêm -ing","Đa số thêm thẳng -ing: reading, playing; tận cùng e câm bỏ e: make→making, write→writing; phụ âm đơn sau nguyên âm ngắn gấp đôi: run→running, swim→swimming; ie đổi thành y: lie→lying."],
["Phủ định và câu hỏi","Phủ định thêm not sau be: He is not (isn't) sleeping. Câu hỏi đảo be lên trước S: Are you listening? Không mượn do/does cho thì này."],
["Đang xảy ra lúc nói / quanh hiện tại","Dấu hiệu: now, right now, at the moment, Look!, Listen! Cũng dùng cho việc đang diễn ra quanh giai đoạn này dù không đúng giây nói: I'm studying English this year."],
["Kế hoạch tương lai gần đã sắp xếp","Việc đã hẹn, đã đặt lịch chắc chắn: We are flying to Hanoi tomorrow. Khác will (quyết định tức thời, dự đoán), tiếp diễn tương lai nhấn mạnh đã sắp xếp xong."],
["Động từ trạng thái không dùng tiếp diễn","know, like, love, want, need, believe, understand chỉ trạng thái, không có quá trình đang diễn ra nên dùng hiện tại đơn: I know the answer (không nói I am knowing). always + tiếp diễn còn dùng để phàn nàn: He is always losing his keys!"]
],
apply:[
"Bước 1: Hỏi việc có đang diễn ra ngay lúc nói/quanh hiện tại, hoặc là kế hoạch đã sắp xếp chắc chắn không; tìm dấu hiệu now, at the moment, Look!, tomorrow kèm lịch hẹn.",
"Bước 2: Kiểm tra động từ có phải động từ trạng thái (know, like, want) không — nếu phải, quay về hiện tại đơn.",
"Bước 3: Chia be theo chủ ngữ (am/is/are) rồi thêm -ing vào động từ theo quy tắc chính tả (bỏ e câm, gấp đôi phụ âm khi cần).",
"Bước 4: Phủ định thêm not sau be; câu hỏi đảo be lên trước chủ ngữ; kiểm tra câu có đủ cả be lẫn -ing chưa."
],
analysis:[
{en:"Look! Lan is running to the station now.",vi:"Nhìn kìa! Lan đang chạy đến nhà ga bây giờ.",why:"Look! và now là dấu hiệu việc đang diễn ra đúng lúc nói, nên phải dùng hiện tại tiếp diễn is running chứ không phải hiện tại đơn runs (runs sẽ nghe như thói quen chạy bộ hằng ngày). run gấp đôi n thành running vì tận cùng là phụ âm đơn sau nguyên âm ngắn u.",seg:[["Look!","Thán từ thu hút chú ý","Báo hiệu việc đang xảy ra trước mắt, dấu hiệu kinh điển của hiện tại tiếp diễn."],["Lan","Chủ ngữ số ít","Người đang chạy; tương đương she nên be là is."],["is running","be + V-ing","is chia theo Lan; running gấp đôi chữ n theo quy tắc phụ âm đơn sau nguyên âm ngắn."],["to the station","Cụm giới từ chỉ hướng","to chỉ hướng chạy tới; the station vì nhà ga xác định mà cả hai cùng biết."],["now.","Trạng từ thời gian","Ngay lúc này; chốt dấu hiệu tiếp diễn, đặt cuối câu."]]},
{en:"We are meeting Anna at the airport tomorrow morning.",vi:"Sáng mai chúng tôi sẽ gặp Anna ở sân bay.",why:"Dù tomorrow morning là tương lai, câu dùng hiện tại tiếp diễn vì cuộc gặp đã sắp xếp, hẹn trước chắc chắn — đây là cách nói kế hoạch gần tự nhiên nhất trong tiếng Anh giao tiếp. Nếu dùng will meet sẽ nghe như quyết định vừa nảy ra hoặc lời hứa, kém chắc chắn hơn về mặt sắp xếp.",seg:[["We","Đại từ chủ ngữ số nhiều","Nhóm người nói; be tương ứng là are."],["are meeting","be + V-ing (kế hoạch đã sắp xếp)","are theo we; meeting diễn tả cuộc hẹn đã định sẵn, không phải đang gặp ngay lúc nói."],["Anna","Tân ngữ","Người được gặp, đứng sau động từ."],["at the airport","Cụm giới từ nơi chốn","Địa điểm gặp; the airport vì sân bay xác định trong ngữ cảnh."],["tomorrow morning.","Trạng ngữ thời gian tương lai","Cho biết kế hoạch thuộc tương lai gần; chính mốc này giúp phân biệt nghĩa kế hoạch với nghĩa đang diễn ra."]]}
]
},
7:{
fn:"Thì hiện tại hoàn thành nối quá khứ với hiện tại: việc đã xảy ra nhưng thời điểm chính xác không quan trọng, hoặc kết quả/kinh nghiệm còn giá trị đến bây giờ. Công thức là have/has + V3 (quá khứ phân từ), và tuyệt đối không đi kèm mốc thời gian quá khứ xác định như yesterday, last week.",
parts:[
["S + have/has + V3","I/you/we/they have, he/she/it has, cộng V3: finished, seen, gone. V3 của động từ quy tắc giống dạng -ed; bất quy tắc phải học thuộc: go–went–gone, see–saw–seen, eat–ate–eaten."],
["Kinh nghiệm tính đến hiện tại","ever (đã từng, trong câu hỏi), never (chưa bao giờ): Have you ever been to Japan? I have never eaten sushi. Không nêu thời điểm cụ thể vì trọng tâm là 'đã từng hay chưa' tính đến nay."],
["Kết quả hiện tại: just / already / yet","just = vừa mới (I've just finished); already = đã rồi, sớm hơn mong đợi, đặt giữa have và V3; yet = chưa/vẫn chưa, đặt cuối câu phủ định và câu hỏi: I haven't finished yet."],
["since và for — kéo dài đến nay","since + mốc bắt đầu (since 2020, since Monday); for + khoảng thời gian (for three years, for a week). Việc bắt đầu trong quá khứ và còn tiếp diễn hoặc còn đúng đến hiện tại: I have lived here since 2020."],
["recently / lately / so far / up to now","Các trạng từ chỉ khoảng thời gian chưa kết thúc tính đến nay: I have seen him recently. So far = cho đến nay, thường mở đầu hoặc cuối câu."],
["Phân biệt với quá khứ đơn","Có mốc thời gian quá khứ xác định (yesterday, last night, in 2019, ago) → quá khứ đơn. Không có mốc, hoặc mốc còn kéo đến nay (today, this week, since...) → hiện tại hoàn thành. Đây là ranh giới quan trọng nhất của Unit."]
],
apply:[
"Bước 1: Kiểm tra câu có mốc thời gian quá khứ xác định không (yesterday, last..., ...ago) — có thì dùng quá khứ đơn, dừng tại đây.",
"Bước 2: Xác định ý nghĩa: kinh nghiệm đã từng/chưa từng, kết quả còn thấy ở hiện tại, hay việc kéo dài từ quá khứ đến nay (since/for).",
"Bước 3: Chia have/has theo chủ ngữ rồi cộng V3; tra V3 bất quy tắc nếu động từ không theo quy tắc -ed.",
"Bước 4: Đặt trạng từ đúng vị trí: just/already/never giữa have và V3; yet cuối câu; since/for + thời gian ở cuối câu."
],
analysis:[
{en:"David has lived in Kyoto since 2021.",vi:"David đã sống ở Kyoto từ năm 2021 (đến nay vẫn sống ở đó).",why:"Câu dùng hiện tại hoàn thành vì việc sống ở Kyoto bắt đầu năm 2021 và còn tiếp diễn đến hiện tại, nối quá khứ với bây giờ; since đi với mốc bắt đầu 2021. Nếu dùng quá khứ đơn 'David lived in Kyoto in 2021' sẽ hiểu là anh ấy từng sống ở đó năm 2021 và nay có thể đã chuyển đi — nghĩa khác hẳn.",seg:[["David","Chủ ngữ số ít","Người được nói tới; tương đương he nên trợ động từ là has."],["has lived","has + V3","has chia theo David; lived là V3 của live (quy tắc thêm -d), diễn tả trạng thái kéo dài đến nay."],["in Kyoto","Cụm giới từ nơi chốn","Nơi sinh sống; tên thành phố không dùng mạo từ."],["since 2021.","since + mốc thời gian bắt đầu","since chỉ điểm bắt đầu của khoảng thời gian còn kéo đến hiện tại; phân biệt với for + độ dài (for five years)."]]},
{en:"Have you ever tried Vietnamese coffee?",vi:"Bạn đã từng thử cà phê Việt Nam chưa?",why:"Câu hỏi về kinh nghiệm tính đến hiện tại nên dùng hiện tại hoàn thành với ever; người hỏi quan tâm 'đã từng hay chưa', không hỏi khi nào. Nếu dùng quá khứ đơn 'Did you try...?' sẽ hàm ý một dịp cụ thể trong quá khứ mà hai bên cùng biết, không phải hỏi kinh nghiệm cả đời đến nay.",seg:[["Have","Trợ động từ câu hỏi","have đưa lên đầu câu tạo câu hỏi Yes/No; đi với you nên giữ have, không phải has."],["you","Chủ ngữ","Người được hỏi, đứng sau trợ động từ."],["ever","Trạng từ kinh nghiệm","Nghĩa 'đã từng' trong câu hỏi; đặt giữa trợ động từ và V3."],["tried","V3 của try","try đổi y thành i rồi thêm -ed: tried; đây là dạng bắt buộc sau have."],["Vietnamese coffee?","Tân ngữ","coffee ở đây là danh từ không đếm được nói chung nên không mạo từ; Vietnamese viết hoa vì tính từ quốc tịch."]]}
]
},
8:{
fn:"Thì quá khứ đơn kể việc đã xảy ra và kết thúc hẳn trong quá khứ, thường kèm mốc thời gian rõ ràng như yesterday, last week, ago. Động từ chia dạng quá khứ V2 (thêm -ed hoặc bất quy tắc) và giữ nguyên dạng đó cho mọi chủ ngữ.",
parts:[
["S + V2/ed — mọi chủ ngữ như nhau","Động từ quy tắc thêm -ed: watched, played; bất quy tắc học thuộc: go→went, buy→bought, see→saw. Khác hiện tại đơn, quá khứ đơn không thêm -s theo chủ ngữ: I went, she went, they went."],
["Chính tả thêm -ed","Tận cùng e chỉ thêm -d: live→lived; phụ âm + y đổi thành -ied: study→studied; phụ âm đơn sau nguyên âm ngắn gấp đôi: stop→stopped, plan→planned."],
["Dấu hiệu thời gian quá khứ","yesterday, last night/week/year, ...ago (two days ago), in 2019, when I was a child. Thấy các mốc này là chọn quá khứ đơn, không dùng hiện tại hoàn thành."],
["was/were — be ở quá khứ","I/he/she/it was; you/we/they were. Phủ định was not (wasn't), were not (weren't); câu hỏi đảo was/were lên trước S. Không mượn did với be."],
["did — phủ định và câu hỏi","Phủ định: S + did not (didn't) + V nguyên mẫu; câu hỏi: Did + S + V nguyên mẫu? Động từ chính trở về nguyên mẫu vì did đã mang dấu quá khứ: Did you go? (không phải Did you went?)."],
["Chuỗi hành động và thói quen quá khứ","Kể chuyện theo trình tự dùng quá khứ đơn nối tiếp: He woke up, ate breakfast and left. Thói quen đã chấm dứt cũng dùng quá khứ đơn kèm trạng ngữ tần suất: I played football every Sunday when I was young."]
],
apply:[
"Bước 1: Tìm mốc thời gian quá khứ xác định (yesterday, last..., ago) hoặc xác định việc đã kết thúc hẳn — đó là tín hiệu chọn quá khứ đơn.",
"Bước 2: Đổi động từ sang V2: quy tắc thêm -ed đúng chính tả, bất quy tắc tra bảng (go→went, take→took).",
"Bước 3: Nếu phủ định/hỏi, mượn did và đưa động từ chính về nguyên mẫu; riêng be thì dùng was/were, không dùng did.",
"Bước 4: Kiểm tra không còn -s theo chủ ngữ và không dùng have/has + V3 khi đã có mốc thời gian xác định."
],
analysis:[
{en:"Minh visited his grandmother last Sunday and cooked lunch for her.",vi:"Chủ nhật tuần trước Minh thăm bà của anh ấy và nấu bữa trưa cho bà.",why:"last Sunday là mốc quá khứ xác định và cả hai việc đã kết thúc, nên dùng quá khứ đơn visited, cooked; hiện tại hoàn thành không được đi với last Sunday. Hai động từ nối bằng and cùng chia quá khứ để kể chuỗi hành động theo trình tự, chủ ngữ Minh chỉ cần nêu một lần.",seg:[["Minh","Chủ ngữ","Người thực hiện cả hai hành động."],["visited","Động từ quá khứ quy tắc","visit thêm -ed thành visited; dạng này dùng cho mọi chủ ngữ, không thêm -s."],["his grandmother","Tính từ sở hữu + tân ngữ","his đứng trước danh từ grandmother chỉ bà của Minh; cụm này là tân ngữ của visited."],["last Sunday","Trạng ngữ thời gian quá khứ xác định","Mốc thời gian chốt thì quá khứ đơn và loại trừ hiện tại hoàn thành."],["and cooked lunch","Liên từ + động từ quá khứ thứ hai + tân ngữ","cooked chia quá khứ song song với visited; lunch là bữa ăn nên không mạo từ."],["for her.","Giới từ + đại từ tân ngữ","for chỉ người hưởng lợi; her là dạng tân ngữ của she, đứng sau giới từ."]]},
{en:"Did Anna call you yesterday?",vi:"Hôm qua Anna có gọi cho bạn không?",why:"Câu hỏi quá khứ đơn mượn Did đưa lên đầu, và động từ chính call giữ nguyên mẫu vì Did đã mang dấu quá khứ; viết 'Did Anna called' là lỗi thừa dấu quá khứ. yesterday xác nhận việc thuộc quá khứ xác định nên không thể dùng hiện tại hoàn thành 'Has Anna called you yesterday?'.",seg:[["Did","Trợ động từ quá khứ","Đứng đầu câu tạo câu hỏi Yes/No; did dùng cho mọi chủ ngữ."],["Anna","Chủ ngữ","Người thực hiện cuộc gọi, đứng sau Did."],["call","Động từ chính nguyên mẫu","Sau Did, động từ về nguyên mẫu call, không thêm -ed."],["you","Đại từ tân ngữ","Người nhận cuộc gọi; you giữ nguyên dạng ở vị trí tân ngữ."],["yesterday?","Trạng ngữ thời gian","Mốc quá khứ xác định, dấu hiệu của quá khứ đơn."]]}
]
},
9:{
fn:"Thì quá khứ tiếp diễn tả một hành động đang diễn ra dở dang tại một thời điểm trong quá khứ, thường làm nền cho một hành động ngắn khác cắt ngang. Công thức là was/were + V-ing, đối lập với quá khứ đơn vốn kể việc đã hoàn tất.",
parts:[
["S + was/were + V-ing","I/he/she/it was, you/we/they were, cộng V-ing: She was cooking. Chính tả -ing giống hiện tại tiếp diễn: make→making, run→running."],
["Đang diễn ra tại thời điểm quá khứ","Mốc giờ cụ thể trong quá khứ: At 8 pm last night, I was studying. Nhấn mạnh quá trình đang dở dang tại đúng thời điểm đó, không nói việc đã xong hay chưa."],
["when + quá khứ đơn: hành động ngắn cắt ngang","Mẫu kể chuyện kinh điển: hành động dài (quá khứ tiếp diễn) bị hành động ngắn (quá khứ đơn) cắt ngang: I was sleeping when the phone rang. when thường đi với vế quá khứ đơn."],
["while + quá khứ tiếp diễn: hai việc song song","while nối hai hành động dài diễn ra cùng lúc: While Lan was cooking, Tom was washing dishes. while thường đi với vế tiếp diễn."],
["Bối cảnh kể chuyện","Mở đầu câu chuyện bằng quá khứ tiếp diễn để vẽ bối cảnh (trời đang mưa, mọi người đang...), rồi quá khứ đơn kể sự kiện chính xảy ra trong bối cảnh đó."],
["always + quá khứ tiếp diễn: phàn nàn","He was always losing his keys — phàn nàn về thói quen gây bực trong quá khứ, tương tự always + hiện tại tiếp diễn ở hiện tại. Động từ trạng thái (know, like) vẫn không dùng tiếp diễn."]
],
apply:[
"Bước 1: Xác định có hành động nào đang dở dang tại một thời điểm quá khứ không — dấu hiệu: at + giờ + last night, when/while, bối cảnh kể chuyện.",
"Bước 2: Phân vai: hành động dài làm nền dùng was/were + V-ing; hành động ngắn cắt ngang hoặc sự kiện chính dùng quá khứ đơn V2.",
"Bước 3: Chia was/were theo chủ ngữ rồi thêm -ing đúng chính tả; phủ định thêm not sau was/were, câu hỏi đảo was/were lên trước S.",
"Bước 4: Kiểm tra liên từ: while đi với vế tiếp diễn, when thường đi với vế quá khứ đơn; động từ trạng thái giữ quá khứ đơn."
],
analysis:[
{en:"Lan was cooking dinner when Tom came home.",vi:"Lan đang nấu bữa tối thì Tom về nhà.",why:"Câu dùng đúng mẫu nền–cắt ngang: việc nấu ăn kéo dài dở dang (was cooking) làm nền, việc Tom về nhà là điểm ngắn cắt ngang (came, quá khứ đơn) sau when. Nếu cả hai đều quá khứ đơn 'Lan cooked dinner when Tom came home' sẽ hiểu nấu ăn xảy ra sau khi Tom về, mất ý đang nấu dở thì Tom về.",seg:[["Lan","Chủ ngữ số ít","Người đang nấu ăn; be quá khứ tương ứng là was."],["was cooking","was + V-ing — hành động nền","Diễn tả quá trình nấu đang dở dang trong quá khứ, chưa nói xong hay chưa."],["dinner","Tân ngữ","Bữa tối; bữa ăn không dùng mạo từ."],["when","Liên từ thời gian","Giới thiệu hành động ngắn cắt ngang; when thường đi với vế quá khứ đơn."],["Tom came home.","Chủ ngữ + động từ quá khứ đơn + trạng từ","came là quá khứ bất quy tắc của come, chỉ điểm thời gian ngắn cắt ngang việc nấu; home không có giới từ to."]]},
{en:"While Minh was studying, Anna was listening to music.",vi:"Trong khi Minh đang học, Anna đang nghe nhạc.",why:"while nối hai hành động dài diễn ra song song cùng lúc nên cả hai vế đều dùng quá khứ tiếp diễn was studying / was listening. Nếu đổi một vế sang quá khứ đơn, quan hệ song song sẽ lệch thành một việc ngắn cắt ngang việc kia, không còn đúng ý 'trong khi... thì...' của câu gốc.",seg:[["While","Liên từ song song","while báo hiệu hai hành động dài cùng diễn ra; vế sau while thường dùng tiếp diễn."],["Minh was studying,","Chủ ngữ + was + V-ing","Hành động học kéo dài của Minh; was chia theo chủ ngữ số ít."],["Anna was listening","Chủ ngữ + was + V-ing","Hành động nghe kéo dài song song của Anna, cùng khoảng thời gian với vế đầu."],["to music.","Giới từ cố định + tân ngữ","listen luôn đi với to trước vật được nghe; music không đếm được, nói chung nên không mạo từ."]]}
]
},
10:{
fn:"Thì quá khứ hoàn thành đánh dấu việc đã hoàn tất trước một mốc hoặc một việc khác trong quá khứ — tức là 'quá khứ của quá khứ'. Công thức là had + V3 cho mọi chủ ngữ, và nó chỉ có ý nghĩa khi có một mốc quá khứ thứ hai để so sánh trước–sau.",
parts:[
["S + had + V3 — mọi chủ ngữ","had dùng cho tất cả I/you/he/she/we/they, cộng V3: had finished, had gone, had seen. Phủ định had not (hadn't) + V3; câu hỏi Had + S + V3?"],
["Việc xảy ra trước một mốc quá khứ","Hai việc trong quá khứ: việc trước dùng had + V3, việc sau dùng quá khứ đơn: The film had started before we arrived. Nếu chỉ có một việc quá khứ đơn lẻ, không cần quá khứ hoàn thành."],
["before / after / by the time / when","after + quá khứ hoàn thành, mệnh đề chính quá khứ đơn: After she had finished, she went out. by the time + quá khứ đơn, mệnh đề chính had + V3: By the time he called, I had left."],
["Nguyên nhân và kết quả trong quá khứ","Việc trước là nguyên nhân của trạng thái sau: He was tired because he had worked all day. because + had + V3 giải thích lý do đã tích lũy từ trước."],
["just / already / never / ever","Đặt giữa had và V3: had just left (vừa mới rời đi trước mốc đó), had already eaten, had never seen (chưa từng tính đến mốc quá khứ đó)."],
["Tường thuật và điều kiện loại 3","Câu tường thuật lùi thì: 'I finished' → He said he had finished. Điều kiện loại 3: If + had + V3, would have + V3. Phân biệt: nếu thứ tự trước–sau đã rõ nhờ before/after và chỉ kể trình tự đơn giản, quá khứ đơn đôi khi đủ; had + V3 nhấn mạnh việc trước đã hoàn tất hẳn."]
],
apply:[
"Bước 1: Đếm số mốc quá khứ: chỉ khi có hai việc/mốc trong quá khứ và cần làm rõ việc nào trước mới dùng quá khứ hoàn thành; một việc đơn lẻ dùng quá khứ đơn.",
"Bước 2: Gán vai: việc xảy ra trước, đã hoàn tất trước mốc kia → had + V3; việc/mốc sau → quá khứ đơn V2.",
"Bước 3: Viết had + V3 (had cho mọi chủ ngữ), tra V3 bất quy tắc; đặt just/already/never giữa had và V3 nếu có.",
"Bước 4: Kiểm tra liên từ: after thường đi với vế had + V3, by the time/when đi với vế quá khứ đơn; đọc lại xem thứ tự trước–sau có rõ không."
],
analysis:[
{en:"By the time David arrived at the station, the train had already left.",vi:"Đến lúc David đến nhà ga thì tàu đã rời đi rồi.",why:"Có hai việc quá khứ: tàu rời đi trước, David đến sau; việc trước dùng had already left, mốc sau dùng quá khứ đơn arrived sau by the time. Nếu viết cả hai quá khứ đơn 'the train left' câu vẫn hiểu được nhờ by the time, nhưng had + V3 nhấn mạnh tàu đã đi hẳn trước khi David tới, giải thích vì sao anh ấy lỡ tàu.",seg:[["By the time","Cụm liên từ mốc thời gian","Nghĩa 'đến lúc... thì'; vế sau by the time dùng quá khứ đơn làm mốc so sánh."],["David arrived","Chủ ngữ + động từ quá khứ đơn","Việc xảy ra sau (David đến ga); arrived là mốc quá khứ để so sánh trước–sau."],["at the station,","Cụm giới từ nơi chốn","Địa điểm đến; the station vì nhà ga xác định."],["the train","Chủ ngữ vế chính","Chủ thể của việc xảy ra trước; the vì chuyến tàu cụ thể cả hai cùng biết."],["had already left.","had + already + V3","had dùng cho mọi chủ ngữ; already đặt giữa had và V3 nhấn mạnh đã rời đi từ trước; left là V3 bất quy tắc của leave."]]},
{en:"Anna was hungry because she had not eaten lunch.",vi:"Anna đói vì cô ấy đã không ăn trưa.",why:"Cảm giác đói là trạng thái ở mốc quá khứ (was hungry), còn việc bỏ bữa trưa xảy ra trước đó và là nguyên nhân, nên dùng had not eaten. Nếu nói 'because she did not eat lunch' vẫn đúng ngữ pháp nhưng chỉ kể hai việc ngang hàng; quá khứ hoàn thành làm rõ quan hệ nguyên nhân đã tích lũy trước thời điểm đói.",seg:[["Anna was hungry","Chủ ngữ + was + tính từ","Trạng thái đói tại mốc quá khứ đang kể; was là be quá khứ cho chủ ngữ số ít."],["because","Liên từ nguyên nhân","Giới thiệu lý do; vế sau because là việc xảy ra trước gây ra trạng thái đói."],["she had not eaten","Đại từ chủ ngữ + had not + V3","she thay cho Anna; had not (hadn't) phủ định quá khứ hoàn thành; eaten là V3 bất quy tắc của eat (eat–ate–eaten)."],["lunch.","Tân ngữ","Bữa trưa; bữa ăn không dùng mạo từ."]]}
]
}
};
const UNIT_DEEP_2 = {
11: {
  fn: "Tương lai đơn với will dùng để đặt một hành động hoặc sự việc vào thời gian sau thời điểm nói, nhất là khi người nói vừa quyết định ngay lúc nói, đưa ra lời hứa, đề nghị giúp đỡ hoặc dự đoán theo ý kiến cá nhân. Will không tự mang nghĩa hành động; nó là trợ động từ báo hiệu tương lai, còn động từ chính phía sau mới cho biết sẽ làm gì. Dấu hiệu thường gặp là tomorrow, tonight, next week, soon, I think, probably và I promise.",
  parts: [
    ["will / 'll", "Trợ động từ chỉ tương lai, đứng ngay sau chủ ngữ và dùng giống nhau cho I, you, he, she, we, they. Trong văn nói thường rút gọn thành 'll gắn vào chủ ngữ, ví dụ I'll, she'll. Dấu hiệu: thấy will là biết hành động chưa xảy ra."],
    ["V nguyên mẫu không to", "Động từ chính đứng sau will để nói hành động cụ thể, luôn giữ dạng gốc: will call, will be, will help. Không thêm -s/-es, không thêm -ed và không chèn to, dù chủ ngữ là he hay she."],
    ["will not / won't + V", "Dạng phủ định để nói việc sẽ không xảy ra hoặc người nói từ chối/không hứa làm. Won't là dạng rút gọn thông dụng của will not. Ví dụ: Minh won't come = Minh sẽ không đến."],
    ["Will + S + V?", "Dạng câu hỏi: đưa will lên trước chủ ngữ để hỏi về tương lai hoặc nhờ ai làm gì một cách lịch sự. Trả lời ngắn: Yes, I will. / No, I won't. Câu hỏi có từ để hỏi: What will you do?"],
    ["Quyết định tức thì, lời hứa, đề nghị", "Chức năng giao tiếp quan trọng nhất của will: quyết định ngay khi nói (The phone is ringing. I'll answer it.), lời hứa (I will help you.) và đề nghị giúp (I'll carry your bag.). Dấu hiệu là tình huống vừa phát sinh, chưa có kế hoạch từ trước."],
    ["Dự đoán theo ý kiến + trạng từ tương lai", "Will dùng cho dự đoán dựa trên suy nghĩ, niềm tin hơn là bằng chứng nhìn thấy, thường đi với I think, probably, maybe, tomorrow, next year, in the future. Ví dụ: I think it will rain tomorrow."]
  ],
  apply: [
    "Bước 1: Xác định ý định nói — đây là quyết định vừa nảy ra, lời hứa, lời đề nghị, yêu cầu lịch sự hay dự đoán theo ý kiến? Nếu đúng một trong các ý này, chọn will.",
    "Bước 2: Viết chủ ngữ trước, rồi đặt will (hoặc 'll) ngay sau chủ ngữ; will không thay đổi theo ngôi nên không cần chia.",
    "Bước 3: Đặt động từ chính ở dạng nguyên mẫu không to ngay sau will, rồi thêm tân ngữ và trạng từ thời gian nếu có: S + will + V + O + tomorrow/tonight.",
    "Bước 4: Kiểm tra dạng câu — phủ định dùng won't + V, câu hỏi đưa Will lên đầu; rà lại để chắc chắn không có to, -s hay -ed thừa sau will."
  ],
  analysis: [
    {
      en: "David will call Lan tonight.",
      vi: "David sẽ gọi cho Lan tối nay.",
      why: "Câu này dùng will vì người nói đang thông báo một quyết định hoặc lời hứa về việc sẽ làm tối nay, chứ không nhấn mạnh rằng việc đã được sắp xếp từ trước. Nếu David đã hẹn lịch cố định với Lan từ trước, có thể nói David is going to call Lan tonight để nhấn mạnh kế hoạch có sẵn. Cả hai đều đúng ngữ pháp, khác nhau ở sắc thái: will thiên về quyết định/lời hứa, going to thiên về kế hoạch đã định.",
      seg: [
        ["David", "S — chủ ngữ", "Người thực hiện hành động gọi điện; đứng đầu câu theo trật tự S + V."],
        ["will call", "V — tương lai đơn", "Will báo hiệu tương lai, call là động từ chính ở dạng nguyên mẫu không to cho biết hành động là gọi điện; không viết will calls hay will to call."],
        ["Lan", "O — tân ngữ", "Người nhận cuộc gọi, trả lời câu hỏi gọi cho ai; đứng ngay sau động từ call."],
        ["tonight.", "Trạng từ thời gian", "Cho biết thời điểm trong tương lai gần là tối nay; trạng từ thời gian thường đặt cuối câu."]
      ]
    },
    {
      en: "Will you help me carry this bag?",
      vi: "Bạn giúp mình mang chiếc túi này được không?",
      why: "Will ở đầu câu biến câu thành lời yêu cầu lịch sự nhờ người nghe làm một việc ngay lúc nói, khi người nói vừa gặp khó khăn với chiếc túi. Nếu hỏi bằng cấu trúc are you going to help me thì nghe như đang hỏi về kế hoạch/ý định đã có từ trước, kém tự nhiên trong tình huống nhờ giúp tức thì. Đây là cách dùng will rất phổ biến trong giao tiếp hằng ngày.",
      seg: [
        ["Will", "Trợ động từ tương lai", "Đứng đầu câu để tạo câu hỏi yêu cầu; chức năng là hỏi ý sẵn lòng giúp, không phải hỏi thông tin về tương lai xa."],
        ["you", "S — chủ ngữ", "Người được nhờ giúp; trong câu hỏi, chủ ngữ đứng sau will."],
        ["help me", "V + O — động từ chính và tân ngữ", "Help ở dạng nguyên mẫu sau will; me là người được giúp, trả lời câu hỏi giúp ai."],
        ["carry this bag?", "Cụm động từ bổ sung", "Nói rõ việc cần giúp là mang chiếc túi này; sau help có thể dùng động từ nguyên mẫu không to như carry."]
      ]
    }
  ]
},
12: {
  fn: "Tương lai gần be going to dùng để nói kế hoạch hoặc ý định đã quyết định trước thời điểm nói, và dự đoán có dấu hiệu rõ ràng ngay ở hiện tại. Khác với will là quyết định tức thì, going to cho người nghe thấy người nói đã nghĩ trước hoặc đã nhìn thấy bằng chứng. Cấu trúc gồm động từ be chia theo chủ ngữ, cụm going to cố định và động từ nguyên mẫu.",
  parts: [
    ["am / is / are", "Động từ be mở đầu cấu trúc và phải chia theo chủ ngữ: I am, he/she/it is, we/you/they are. Đây là phần duy nhất thay đổi trong cấu trúc; bỏ be là sai, ví dụ không nói Lan going to study."],
    ["going to", "Cụm cố định báo hiệu ý định/kế hoạch sắp thực hiện, đứng sau be và không thay đổi. Trong văn viết chuẩn phải giữ đủ going to, không viết gonna. Going ở đây không còn nghĩa đang đi."],
    ["V nguyên mẫu không to thêm", "Động từ chính sau going to ở dạng gốc: going to study, going to buy, going to rain. Chữ to đã nằm trong cụm going to nên không thêm to lần nữa và không thêm -s/-ed vào động từ."],
    ["be not going to / Be + S + going to...?", "Phủ định thêm not sau be: She is not going to come. Câu hỏi đưa be lên đầu: Are you going to travel? Trả lời ngắn: Yes, I am. / No, I'm not."],
    ["Kế hoạch, ý định có trước", "Chức năng chính: việc đã quyết định, đã chuẩn bị hoặc đã hẹn trước khi nói. Dấu hiệu là ngữ cảnh có sự chuẩn bị như đã mua vé, đã đăng ký, đã hẹn lịch; thường đi với tonight, next week, next year."],
    ["Dự đoán có bằng chứng hiện tại", "Dùng khi nhìn thấy dấu hiệu ngay trước mắt và kết luận việc sắp xảy ra, thường mở đầu bằng Look! hoặc Watch out!. Ví dụ mây đen kéo đến thì nói It is going to rain, chắc chắn hơn dự đoán bằng will."]
  ],
  apply: [
    "Bước 1: Tự hỏi việc này đã được quyết định/chuẩn bị từ trước, hay mình đang nhìn thấy dấu hiệu rõ ràng nó sắp xảy ra? Nếu có một trong hai, chọn be going to thay vì will.",
    "Bước 2: Chọn be đúng theo chủ ngữ: I am, he/she/it hoặc một người/vật is, we/you/they hoặc nhiều người/vật are.",
    "Bước 3: Thêm cụm going to rồi động từ nguyên mẫu và phần còn lại: S + am/is/are + going to + V + O + thời gian.",
    "Bước 4: Kiểm tra câu phủ định/câu hỏi chỉ thay đổi ở be (is not, Are you...?), còn going to và động từ chính giữ nguyên."
  ],
  analysis: [
    {
      en: "Lan is going to study in Kyoto next year.",
      vi: "Lan sẽ học ở Kyoto vào năm tới (đã có kế hoạch).",
      why: "Câu dùng is going to vì việc học ở Kyoto được hiểu là kế hoạch Lan đã quyết định và chuẩn bị từ trước, chẳng hạn đã nộp hồ sơ hoặc đã chọn trường. Nếu nói Lan will study in Kyoto next year thì vẫn đúng nhưng nghe như một thông báo/dự đoán chung, không nhấn mạnh sự chuẩn bị. Khi kể kế hoạch cá nhân đã định sẵn, be going to là lựa chọn tự nhiên hơn.",
      seg: [
        ["Lan", "S — chủ ngữ số ít", "Người có kế hoạch học; là một người nên động từ be đi kèm phải là is."],
        ["is going to", "Cấu trúc tương lai gần", "Is chia theo chủ ngữ Lan, going to là cụm cố định báo hiệu kế hoạch đã quyết định trước."],
        ["study", "V — động từ chính nguyên mẫu", "Hành động trong kế hoạch là học; giữ dạng gốc study, không viết studies hay to study sau going to."],
        ["in Kyoto", "Cụm giới từ chỉ nơi chốn", "Cho biết nơi sẽ học; in dùng trước tên thành phố."],
        ["next year.", "Trạng từ thời gian", "Mốc thời gian tương lai là năm tới, đặt cuối câu để chốt khi nào kế hoạch diễn ra."]
      ]
    },
    {
      en: "Look! The glass is going to fall.",
      vi: "Nhìn kìa! Cái ly sắp rơi rồi.",
      why: "Người nói dùng is going to vì đang nhìn thấy bằng chứng ngay trước mắt, chẳng hạn cái ly đặt sát mép bàn và đang nghiêng dần, nên kết luận nó sắp rơi. Nếu nói The glass will fall thì đó chỉ là dự đoán chung chung, không gắn với dấu hiệu đang nhìn thấy. Từ Look ở đầu câu chính là dấu hiệu điển hình của dự đoán có bằng chứng.",
      seg: [
        ["Look!", "Câu mệnh lệnh thu hút chú ý", "Kêu người nghe nhìn ngay vào dấu hiệu hiện tại; đây là manh mối cho thấy dự đoán dựa trên bằng chứng."],
        ["The glass", "S — chủ ngữ số ít", "Vật sắp rơi; một cái ly nên be đi kèm là is."],
        ["is going to", "Cấu trúc tương lai gần", "Báo hiệu sự việc sắp xảy ra ngay sau thời điểm nói, dựa trên điều đang nhìn thấy."],
        ["fall.", "V — động từ chính nguyên mẫu", "Hành động sắp xảy ra là rơi; giữ dạng gốc fall sau going to."]
      ]
    }
  ]
},
13: {
  fn: "Hòa hợp chủ ngữ và động từ nghĩa là động từ phải khớp với chủ ngữ thật về số ít/số nhiều và ngôi, đặc biệt ở thì hiện tại đơn và với động từ be, have. Nguyên tắc cốt lõi: chủ ngữ số ít ngôi thứ ba đi với is/has/động từ thêm -s, chủ ngữ số nhiều đi với are/have/động từ nguyên mẫu. Lỗi phổ biến nhất là chia động từ theo danh từ đứng gần nhất thay vì chủ ngữ thật của câu.",
  parts: [
    ["Chủ ngữ số ít → is / has / V-s", "He, she, it và một người/vật duy nhất là số ít: Lan is, David has, the box looks. Ở hiện tại đơn, động từ thường thêm -s/-es. Dấu hiệu: chủ ngữ trả lời được là một đối tượng duy nhất."],
    ["Chủ ngữ số nhiều → are / have / V nguyên mẫu", "We, you, they và danh từ số nhiều dùng are, have và động từ không thêm -s: They are, students have, birds fly. Riêng I đi với am nhưng động từ thường vẫn nguyên mẫu: I play."],
    ["and → số nhiều; or/nor → theo chủ ngữ gần nhất", "Hai chủ ngữ nối bằng and thường gộp thành số nhiều: David and Lan are. Với or/nor, động từ hòa hợp với chủ ngữ đứng gần động từ nhất: Either Lan or her friends are, nhưng Either her friends or Lan is."],
    ["Cụm giới từ chen giữa không đổi chủ ngữ", "Cụm như of books, in my class, with her friends chỉ bổ nghĩa, không phải chủ ngữ. Phải nhìn danh từ đứng đầu cụm chủ ngữ: The box of books is..., vì chủ ngữ thật là box số ít dù books số nhiều đứng gần động từ."],
    ["each / every / everyone / somebody → số ít", "Each student, every day, everyone, somebody, nobody đều được xem là số ít nên dùng is/has/V-s: Everyone is here. Đây là bẫy hay gặp vì nghĩa nghe như nhiều người nhưng ngữ pháp vẫn số ít."],
    ["there is / there are + danh từ phía sau", "Trong cấu trúc there is/are, động từ hòa hợp với danh từ đứng sau nó: There is a book, There are two books. Danh từ không đếm được như water, information, news dùng động từ số ít: The news is good."]
  ],
  apply: [
    "Bước 1: Tìm chủ ngữ thật của câu bằng cách hỏi ai/cái gì thực hiện hành động; gạch bỏ tạm thời các cụm giới từ chen giữa như of..., in..., with... để không bị danh từ gần động từ đánh lừa.",
    "Bước 2: Xác định chủ ngữ là số ít hay số nhiều, đồng thời kiểm tra trường hợp đặc biệt: and thì số nhiều, or/nor thì nhìn chủ ngữ gần nhất, each/every/everyone thì số ít.",
    "Bước 3: Chọn dạng động từ tương ứng: số ít dùng is/has/V-s, số nhiều dùng are/have/V nguyên mẫu; với there is/are thì nhìn danh từ ngay phía sau.",
    "Bước 4: Đọc lại cả câu và thử thay chủ ngữ bằng he/she/it hoặc they để kiểm tra động từ có khớp không trước khi chốt đáp án."
  ],
  analysis: [
    {
      en: "The box of books is on the table.",
      vi: "Cái hộp đựng sách ở trên bàn.",
      why: "Động từ phải là is vì chủ ngữ thật là the box, một cái hộp số ít, còn of books chỉ là cụm giới từ bổ nghĩa cho biết hộp đựng gì. Nhiều người mới học thấy books số nhiều đứng ngay trước động từ nên chọn are, nhưng đó là cái bẫy kinh điển của bài này. Nếu chủ ngữ đổi thành The boxes of books thì mới dùng are.",
      seg: [
        ["The box", "S — chủ ngữ thật, số ít", "Một cái hộp duy nhất là đối tượng chính của câu; đây là thành phần quyết định dạng động từ."],
        ["of books", "Cụm giới từ bổ nghĩa", "Cho biết hộp đựng sách; books số nhiều nhưng chỉ nằm trong cụm bổ nghĩa nên không điều khiển động từ."],
        ["is", "V — động từ be số ít", "Khớp với the box số ít; không dùng are theo books đứng gần."],
        ["on the table.", "Cụm giới từ chỉ nơi chốn", "Cho biết vị trí của cái hộp là trên bề mặt bàn nên dùng on."]
      ]
    },
    {
      en: "Either Lan or her friends are coming today.",
      vi: "Hoặc Lan hoặc các bạn của cô ấy sẽ đến hôm nay.",
      why: "Với cấu trúc either...or, động từ hòa hợp với chủ ngữ đứng gần động từ nhất, ở đây là her friends số nhiều nên dùng are coming. Nếu đảo thứ tự thành Either her friends or Lan is coming today thì động từ phải đổi thành is vì Lan số ít đứng gần nhất. Đây là điểm khác hẳn and, nơi hai chủ ngữ luôn gộp thành số nhiều.",
      seg: [
        ["Either Lan", "Chủ ngữ thứ nhất trong cặp either...or", "Lựa chọn thứ nhất là Lan, số ít, nhưng đứng xa động từ nên không quyết định dạng động từ trong câu này."],
        ["or her friends", "Chủ ngữ thứ hai, đứng gần động từ", "Lựa chọn thứ hai là các bạn của Lan, số nhiều; vì đứng gần động từ nhất nên đây là thành phần điều khiển hòa hợp."],
        ["are coming", "V — hiện tại tiếp diễn số nhiều", "Are khớp với her friends số nhiều; coming cho biết việc đến đã được sắp xếp cho hôm nay."],
        ["today.", "Trạng từ thời gian", "Mốc thời gian hôm nay, đặt cuối câu."]
      ]
    }
  ]
},
14: {
  fn: "Khi nhiều tính từ cùng đứng trước một danh từ, tiếng Anh xếp chúng theo trật tự cố định OSASCOMP: ý kiến, kích thước, tuổi, hình dạng, màu sắc, nguồn gốc, chất liệu, mục đích, rồi mới đến danh từ. Tính từ luôn đứng trước danh từ và không bao giờ thêm -s số nhiều. Không cần dùng đủ tám loại; chỉ cần giữ đúng thứ tự tương đối của những tính từ có mặt trong câu.",
  parts: [
    ["Opinion — ý kiến, cảm nhận", "Đứng đầu tiên, gần mạo từ nhất: beautiful, lovely, nice, terrible, interesting. Đây là đánh giá chủ quan của người nói nên đứng xa danh từ nhất, ví dụ a beautiful house."],
    ["Size — kích thước, rồi Age — tuổi, Shape — hình dạng", "Nhóm mô tả hình thể theo thứ tự size (big, small, long), age (old, new, young), shape (round, square). Ví dụ: a small old round table = kích thước trước tuổi, tuổi trước hình dạng."],
    ["Color — màu sắc, rồi Origin — nguồn gốc", "Màu đứng sau hình dạng và trước nguồn gốc: a red Vietnamese dress, an old black Japanese car. Origin là nơi xuất xứ như Vietnamese, Japanese, American."],
    ["Material — chất liệu, Purpose — mục đích", "Đứng sát danh từ nhất vì gắn chặt với bản chất của vật: wooden table (chất liệu gỗ), leather bag, a writing desk (bàn để viết). Danh từ bổ nghĩa cũng đứng ở vị trí này: a coffee cup."],
    ["a/an + tính từ + danh từ", "Mạo từ a/an đứng trước tính từ đầu tiên và chọn theo âm đầu của tính từ đó, không theo danh từ: an old house vì old bắt đầu bằng nguyên âm, a big house vì big bắt đầu bằng phụ âm."],
    ["Tính từ không thêm -s; sau be thì không xếp chuỗi dài", "Tính từ trước danh từ số nhiều vẫn giữ nguyên: two red cars, không viết reds cars. Sau động từ liên kết be/look/feel, thường chỉ dùng một tính từ làm bổ ngữ: The bag is beautiful, không xếp chuỗi OSASCOMP ở vị trí này."]
  ],
  apply: [
    "Bước 1: Liệt kê các tính từ muốn dùng và gán mỗi tính từ vào một nhóm OSASCOMP: ý kiến, kích thước, tuổi, hình dạng, màu, nguồn gốc, chất liệu, mục đích.",
    "Bước 2: Sắp xếp các tính từ theo đúng thứ tự nhóm từ trái sang phải, bỏ qua những nhóm không có tính từ nào; tính từ càng khách quan, càng gắn với vật thì càng đứng gần danh từ.",
    "Bước 3: Đặt mạo từ a/an ở đầu cụm theo âm đầu của tính từ đầu tiên, và đặt danh từ ở cuối cụm.",
    "Bước 4: Kiểm tra lại: tính từ không thêm -s, không đảo màu lên trước kích thước hay ý kiến xuống sau màu; đọc thành tiếng xem có tự nhiên không."
  ],
  analysis: [
    {
      en: "Lan bought a beautiful small red bag.",
      vi: "Lan đã mua một chiếc túi đỏ nhỏ xinh đẹp.",
      why: "Ba tính từ được xếp theo OSASCOMP: beautiful là ý kiến đứng đầu, small là kích thước đứng giữa, red là màu đứng sát danh từ bag nhất. Tiếng Việt nói ngược lại là túi đỏ nhỏ xinh đẹp, nên người học hay viết a red small beautiful bag theo trật tự tiếng Việt, nhưng tiếng Anh nghe rất gượng. Chỉ cần nhớ ý kiến luôn đi trước kích thước và màu luôn đứng gần danh từ hơn kích thước.",
      seg: [
        ["Lan bought a", "S + V + mạo từ", "Lan là chủ ngữ, bought là động từ quá khứ của buy, a mở đầu cụm danh từ chỉ một chiếc túi chưa xác định cụ thể."],
        ["beautiful", "Tính từ ý kiến (Opinion)", "Đánh giá chủ quan xinh đẹp của người nói nên đứng đầu chuỗi tính từ, xa danh từ nhất."],
        ["small", "Tính từ kích thước (Size)", "Mô tả kích thước nhỏ, đứng sau ý kiến và trước màu theo OSASCOMP."],
        ["red", "Tính từ màu sắc (Color)", "Màu đỏ là đặc điểm khách quan gắn với chiếc túi nên đứng sát danh từ nhất trong ba tính từ."],
        ["bag.", "Danh từ chính (Noun)", "Vật được mô tả là chiếc túi; mọi tính từ phía trước đều bổ nghĩa cho danh từ này và không thêm -s."]
      ]
    },
    {
      en: "Tom has an old round wooden table.",
      vi: "Tom có một chiếc bàn gỗ tròn cũ.",
      why: "Chuỗi tính từ đi đúng thứ tự tuổi, hình dạng, chất liệu: old trước round, round trước wooden, và chất liệu gỗ đứng sát danh từ table nhất vì nó là bản chất cấu thành của chiếc bàn. Mạo từ phải là an vì tính từ đầu tiên old bắt đầu bằng âm nguyên âm, dù danh từ table bắt đầu bằng phụ âm. Nếu viết a wooden round old table thì sai cả trật tự lẫn mạo từ.",
      seg: [
        ["Tom has", "S + V", "Tom là chủ ngữ, has là động từ sở hữu chia theo chủ ngữ số ít ngôi thứ ba."],
        ["an", "Mạo từ bất định", "Dùng an vì từ ngay sau nó là old bắt đầu bằng âm nguyên âm; mạo từ chọn theo tính từ đầu tiên chứ không theo danh từ."],
        ["old", "Tính từ tuổi (Age)", "Cho biết chiếc bàn đã cũ; nhóm tuổi đứng trước hình dạng và chất liệu."],
        ["round", "Tính từ hình dạng (Shape)", "Mô tả mặt bàn hình tròn, đứng sau tuổi và trước chất liệu."],
        ["wooden", "Tính từ chất liệu (Material)", "Cho biết bàn làm bằng gỗ; chất liệu đứng sát danh từ nhất trong chuỗi này."],
        ["table.", "Danh từ chính (Noun)", "Vật được mô tả là chiếc bàn, đứng cuối cụm sau tất cả tính từ."]
      ]
    }
  ]
},
15: {
  fn: "Giới từ là những từ nhỏ đứng trước danh từ hoặc cụm danh từ để nối nó với phần còn lại của câu, cho biết quan hệ về thời gian, nơi chốn, phương tiện, mục đích hay người nhận. Ba giới từ in, on, at có logic riêng: at là điểm cụ thể, on là ngày hoặc bề mặt, in là khoảng thời gian dài hoặc không gian bao quanh. Học giới từ theo cụm cố định như at school, by bus, interested in sẽ hiệu quả hơn dịch từng chữ từ tiếng Việt.",
  parts: [
    ["at — điểm thời gian và điểm nơi chốn", "Dùng cho giờ giấc và thời điểm cụ thể: at seven, at noon, at night; và địa điểm xem như một điểm: at school, at the station, at home. Dấu hiệu: mốc chính xác, không phải khoảng dài."],
    ["on — ngày tháng và bề mặt", "Dùng cho thứ, ngày cụ thể: on Monday, on 5 May, on my birthday; và vật nằm trên bề mặt hoặc trên đường: on the table, on the wall, on the street. Dấu hiệu: có ngày cụ thể hoặc có bề mặt tiếp xúc."],
    ["in — khoảng thời gian dài và không gian bao quanh", "Dùng cho tháng, năm, mùa, buổi: in June, in 2026, in the morning; và nơi chốn có không gian bao quanh: in the room, in Hanoi, in Vietnam. Dấu hiệu: khoảng rộng, chứa được vật bên trong."],
    ["by — phương tiện và hạn chót; with — công cụ và người đi cùng", "By + phương tiện không có mạo từ: by bus, by train, by bike; by + thời điểm nghĩa là không muộn hơn: by Friday. With chỉ công cụ cầm tay (write with a pen) hoặc người đi cùng (go with Anna)."],
    ["for — mục đích, người nhận, khoảng thời gian", "For + danh từ/V-ing chỉ mục đích: a gift for Lan, study for the exam; for + khoảng thời gian chỉ độ dài: for two hours. Phân biệt với since + mốc bắt đầu: since Monday."],
    ["Cụm cố định sau tính từ và động từ", "Nhiều tính từ/động từ đi kèm một giới từ cố định phải học thuộc cả cụm: interested in, good at, afraid of, depend on, listen to, wait for. Đổi giới từ là sai dù dịch nghĩa nghe có vẻ hợp lý."]
  ],
  apply: [
    "Bước 1: Xác định quan hệ cần diễn đạt: thời gian, nơi chốn, phương tiện, mục đích, người nhận hay cụm cố định sau tính từ/động từ.",
    "Bước 2: Nếu là thời gian/nơi chốn, xét độ lớn của mốc: điểm cụ thể dùng at, ngày hoặc bề mặt dùng on, khoảng dài hoặc không gian bao quanh dùng in.",
    "Bước 3: Nếu là phương tiện dùng by không mạo từ, công cụ hoặc người đi cùng dùng with, mục đích/người nhận/khoảng thời gian dùng for; kiểm tra xem có phải cụm cố định phải học thuộc không.",
    "Bước 4: Đặt giới từ ngay trước danh từ/cụm danh từ của nó và đọc lại cả cụm, tránh dịch từng chữ từ tiếng Việt như in Monday hay by a bus."
  ],
  analysis: [
    {
      en: "David has a class at seven on Monday.",
      vi: "David có một buổi học lúc bảy giờ vào thứ Hai.",
      why: "Câu dùng hai giới từ thời gian khác nhau vì hai mốc có độ lớn khác nhau: seven là giờ cụ thể, một điểm trên đồng hồ nên dùng at; Monday là một ngày trong tuần nên dùng on. Người học hay nói in Monday theo thói quen dịch chữ vào, nhưng tiếng Anh quy định ngày dùng on, còn tháng/năm mới dùng in, ví dụ in June. Nhớ thang at giờ, on ngày, in tháng/năm sẽ tránh được hầu hết lỗi.",
      seg: [
        ["David", "S — chủ ngữ", "Người có buổi học, đứng đầu câu."],
        ["has a class", "V + O — động từ và tân ngữ", "Has chia theo chủ ngữ số ít David; a class là buổi học mà David có."],
        ["at seven", "Cụm giới từ chỉ giờ", "At dùng cho điểm thời gian cụ thể là bảy giờ; trả lời câu hỏi lúc mấy giờ."],
        ["on Monday.", "Cụm giới từ chỉ ngày", "On dùng cho thứ trong tuần; trả lời câu hỏi vào ngày nào, đứng sau cụm giờ theo thứ tự từ nhỏ đến lớn."]
      ]
    },
    {
      en: "Lan goes to school by bus with Anna.",
      vi: "Lan đi học bằng xe buýt cùng với Anna.",
      why: "By bus diễn đạt phương tiện di chuyển và trong cấu trúc này không có mạo từ a/the trước bus, vì người nói chỉ nêu cách đi chứ không nhắc một chiếc xe cụ thể. With Anna cho biết người đi cùng, một quan hệ hoàn toàn khác nên phải dùng with chứ không dùng by. Nếu nói in a bus thì nghĩa chuyển thành đang ngồi bên trong một chiếc xe buýt cụ thể, không còn là cách nói phương tiện thông thường.",
      seg: [
        ["Lan", "S — chủ ngữ", "Người thực hiện việc đi học."],
        ["goes to school", "V + cụm chỉ đích đến", "Goes chia theo chủ ngữ số ít; to school cho biết đích đến là trường học, không dùng mạo từ vì đi học theo đúng mục đích của trường."],
        ["by bus", "Cụm giới từ chỉ phương tiện", "By + phương tiện không mạo từ, trả lời câu hỏi đi bằng gì; không viết by a bus trong nghĩa này."],
        ["with Anna.", "Cụm giới từ chỉ người đi cùng", "With giới thiệu Anna là người đi cùng Lan, trả lời câu hỏi đi cùng ai."]
      ]
    }
  ]
},
16: {
  fn: "Sau một số động từ, động từ thứ hai phải ở dạng V-ing gọi là danh động từ; sau một số động từ khác phải dùng to + V nguyên mẫu; và một số động từ dùng được cả hai nhưng đổi nghĩa. Nhóm V-ing thường chỉ hoạt động đang diễn ra hoặc trải nghiệm, nhóm to V thường hướng tới mục tiêu hoặc việc chưa làm. Quy tắc chắc chắn nhất: sau giới từ, động từ luôn chuyển thành V-ing.",
  parts: [
    ["Động từ + V-ing", "Enjoy, finish, avoid, mind, keep, practice, suggest, imagine, give up đi với V-ing: enjoy reading, finish doing. Dấu hiệu: hoạt động được xem như một trải nghiệm hoặc việc đang diễn ra, không phải mục tiêu tương lai."],
    ["Động từ + to V", "Want, need, hope, decide, plan, promise, learn, agree, refuse, would like đi với to V: want to learn, decide to study. Dấu hiệu: việc hướng tới phía trước, chưa thực hiện tại thời điểm nói."],
    ["Sau giới từ luôn là V-ing", "Bất kỳ động từ nào đứng sau giới từ in, on, at, about, of, before, after, without đều thêm -ing: interested in learning, before going, thank you for helping. Đây là quy tắc không có ngoại lệ trong chương trình này."],
    ["stop / remember / forget + V-ing hay to V đổi nghĩa", "Stop doing là dừng hẳn việc đang làm, stop to do là dừng việc khác để làm việc này. Remember doing là nhớ đã làm trong quá khứ, remember to do là nhớ phải làm việc sắp tới. Chọn dạng theo nghĩa muốn nói, không chọn tùy tiện."],
    ["Động từ + tân ngữ + to V", "Ask, tell, want, expect, allow, advise + người + to V: Lan asked me to help. Tân ngữ là người thực hiện hành động thứ hai. Thiếu tân ngữ hoặc thiếu to đều làm câu sai cấu trúc."],
    ["make / let + tân ngữ + V nguyên mẫu không to", "Make somebody do là bắt ai làm gì, let somebody do là cho phép ai làm gì; cả hai không có to trước động từ thứ hai: The teacher made us rewrite. Đây là ngoại lệ cần nhớ riêng so với nhóm ask/tell."]
  ],
  apply: [
    "Bước 1: Tìm động từ chính thứ nhất trong câu và xác định nó thuộc nhóm nào: nhóm V-ing như enjoy/finish, nhóm to V như want/decide, hay nhóm đổi nghĩa như stop/remember.",
    "Bước 2: Kiểm tra từ đứng ngay trước động từ thứ hai: nếu là giới từ thì chắc chắn dùng V-ing, bất kể động từ phía trước là gì.",
    "Bước 3: Nếu động từ thuộc nhóm đổi nghĩa, tự hỏi nghĩa muốn nói: việc đã/đang làm thì V-ing, việc sắp làm hoặc mục đích thì to V.",
    "Bước 4: Viết động từ thứ hai đúng dạng đã chọn, kiểm tra có tân ngữ chen giữa không (ask me to help) và trường hợp make/let thì bỏ to."
  ],
  analysis: [
    {
      en: "David enjoys reading English stories before bed.",
      vi: "David thích đọc truyện tiếng Anh trước khi đi ngủ.",
      why: "Enjoy thuộc nhóm động từ bắt buộc đi với V-ing, nên phải nói enjoys reading chứ không nói enjoys to read, vì việc đọc được xem như một hoạt động/trải nghiệm mà David thích thú khi thực hiện. Nếu đổi động từ chính thành wants thì cấu trúc lại là wants to read, vì want thuộc nhóm to V hướng tới mong muốn. Vì vậy chọn V-ing hay to V phụ thuộc vào động từ đứng trước, không phụ thuộc vào bản thân việc đọc.",
      seg: [
        ["David", "S — chủ ngữ", "Người thích đọc truyện; chủ ngữ số ít nên động từ chính thêm -s."],
        ["enjoys", "V chính — nhóm đi với V-ing", "Enjoy diễn đạt sự thích thú và quy định động từ theo sau phải là V-ing; -s ở enjoys là dấu hòa hợp với chủ ngữ David."],
        ["reading English stories", "Danh động từ + tân ngữ", "Reading là dạng V-ing đóng vai trò tân ngữ của enjoys, trả lời câu hỏi thích làm gì; English stories là thứ được đọc."],
        ["before bed.", "Cụm chỉ thời gian", "Cho biết thói quen đọc diễn ra trước giờ đi ngủ; before ở đây là giới từ nên nếu theo sau là động từ thì phải dùng V-ing như before sleeping."]
      ]
    },
    {
      en: "Lan stopped to drink some water.",
      vi: "Lan dừng lại để uống chút nước.",
      why: "Stop to drink nghĩa là Lan đang làm một việc khác, chẳng hạn đang chạy hoặc đang đi, rồi dừng lại với mục đích uống nước; to drink chỉ mục đích của việc dừng. Nếu nói Lan stopped drinking water thì nghĩa đổi hẳn thành Lan đã ngừng uống nước, có thể vì đã uống đủ. Đây là cặp đổi nghĩa kinh điển: stop + to V là dừng để làm việc mới, stop + V-ing là chấm dứt việc đang làm.",
      seg: [
        ["Lan", "S — chủ ngữ", "Người dừng lại; hành động chính trong quá khứ."],
        ["stopped", "V chính — quá khứ đơn", "Cho biết Lan đã dừng việc đang làm; stop thuộc nhóm đổi nghĩa nên dạng động từ phía sau quyết định ý của cả câu."],
        ["to drink", "Động từ nguyên mẫu chỉ mục đích", "To drink trả lời câu hỏi dừng lại để làm gì; đây là việc mới sắp thực hiện sau khi dừng, không phải việc bị chấm dứt."],
        ["some water.", "O — tân ngữ", "Thứ Lan uống là một ít nước; some dùng trước danh từ không đếm được water trong câu khẳng định."]
      ]
    }
  ]
},
17: {
  fn: "Cấu tạo từ là cách tạo từ mới bằng cách thêm tiền tố vào đầu hoặc hậu tố vào cuối một gốc từ quen thuộc. Tiền tố chủ yếu thay đổi nghĩa, chẳng hạn un- tạo nghĩa trái ngược và re- nghĩa là làm lại; hậu tố chủ yếu thay đổi loại từ, chẳng hạn -ness biến tính từ thành danh từ và -ly biến tính từ thành trạng từ. Nắm các mảnh ghép này giúp đoán nghĩa từ mới khi đọc và chọn đúng loại từ khi viết.",
  parts: [
    ["Tiền tố phủ định un-, in-, im-, dis-", "Tạo nghĩa trái ngược với gốc: unhappy, unfair, incorrect, invisible, impossible (im- trước m/p), disagree, disappear. Không phải từ nào cũng dùng un- nên cần học theo từng từ cụ thể."],
    ["Tiền tố re-, pre-, mis-, over-, under-", "Re- là lại (rewrite, reread), pre- là trước (preview), mis- là sai (misunderstand), over- là quá mức (overcook), under- là dưới/thiếu (underpaid). Tiền tố đổi nghĩa nhưng thường không đổi loại từ."],
    ["Hậu tố danh từ -er/-or, -tion, -ness, -ment", "Biến động từ/tính từ thành danh từ: teacher, actor chỉ người; education, decision chỉ sự việc; happiness từ happy; development từ develop. Dấu hiệu: vị trí trong câu cần một danh từ làm chủ ngữ hoặc tân ngữ."],
    ["Hậu tố tính từ -ful, -less, -able, -ous, -ive", "Useful là có ích, useless là vô ích, comfortable là thoải mái, dangerous là nguy hiểm, active là năng động. Cặp -ful và -less thường trái nghĩa nhau trên cùng một gốc: careful và careless."],
    ["Hậu tố trạng từ -ly; động từ -ize/-ify", "Thêm -ly vào tính từ tạo trạng từ bổ nghĩa cho động từ: careful thành carefully, quick thành quickly. Hậu tố -ize/-ify tạo động từ: modernize, simplify. Vị trí sau động từ chính thường cần trạng từ -ly."],
    ["Thay đổi chính tả khi thêm hậu tố", "Tính từ tận cùng y đổi thành i trước -ness/-ly: happy thành happiness, easy thành easily. Động từ tận cùng e thường bỏ e trước -ing/-able; một số từ gấp đôi phụ âm cuối: stop thành stopped. Kiểm tra chính tả ở bước cuối."]
  ],
  apply: [
    "Bước 1: Tách từ cần xét thành ba phần nếu có thể: tiền tố ở đầu, gốc từ ở giữa, hậu tố ở cuối; xác định nghĩa của gốc quen thuộc trước.",
    "Bước 2: Đọc tiền tố để suy ra nghĩa thay đổi: phủ định, làm lại, trước, sai hay quá mức; đồng thời nhớ tiền tố thường không đổi loại từ.",
    "Bước 3: Nhìn vị trí trống trong câu để quyết định loại từ cần thiết, rồi chọn hậu tố tương ứng: cần danh từ dùng -ness/-tion/-ment, tính từ dùng -ful/-less/-able, trạng từ dùng -ly.",
    "Bước 4: Áp dụng quy tắc chính tả khi ghép: đổi y thành i, bỏ e cuối hoặc gấp đôi phụ âm nếu cần, rồi đọc lại cả câu xem từ mới có đúng loại và đúng nghĩa không."
  ],
  analysis: [
    {
      en: "Lan was unhappy because the lesson was unclear.",
      vi: "Lan không hài lòng vì bài học không rõ ràng.",
      why: "Cả hai từ unhappy và unclear đều dùng tiền tố un- để đảo nghĩa của tính từ gốc: happy thành unhappy là không vui/không hài lòng, clear thành unclear là không rõ ràng. Tiền tố không làm đổi loại từ nên cả hai vẫn là tính từ đứng sau was làm bổ ngữ cho chủ ngữ. Nếu bỏ un- đi, nghĩa câu sẽ đảo ngược hoàn toàn thành Lan vui vì bài học rõ ràng.",
      seg: [
        ["Lan", "S — chủ ngữ", "Người có cảm xúc được mô tả trong mệnh đề chính."],
        ["was", "V — động từ liên kết quá khứ", "Nối chủ ngữ Lan với tính từ phía sau; was là dạng quá khứ của be cho chủ ngữ số ít."],
        ["unhappy", "Tính từ có tiền tố phủ định", "Un- cộng happy tạo nghĩa trái ngược là không hài lòng; đứng sau was làm bổ ngữ chủ ngữ nên phải là tính từ."],
        ["because", "Liên từ chỉ lý do", "Mở đầu mệnh đề giải thích nguyên nhân khiến Lan không hài lòng."],
        ["the lesson was unclear.", "Mệnh đề lý do: S + was + tính từ", "The lesson là chủ ngữ, was là động từ liên kết, unclear là un- cộng clear nghĩa là không rõ ràng; cấu trúc song song với mệnh đề chính giúp câu dễ theo dõi."]
      ]
    },
    {
      en: "David carefully rewrote his homework.",
      vi: "David đã cẩn thận viết lại bài tập về nhà của mình.",
      why: "Câu này ghép hai mảnh cấu tạo từ khác nhau: carefully là tính từ careful thêm hậu tố -ly thành trạng từ để bổ nghĩa cho hành động viết, còn rewrote là tiền tố re- nghĩa là lại gắn vào write rồi chia quá khứ thành rewrote. Nếu viết David careful rewrote thì sai loại từ vì sau chủ ngữ cần trạng từ bổ nghĩa cho động từ, không dùng tính từ trần. Nhận ra tiền tố đổi nghĩa và hậu tố đổi loại từ sẽ giúp tách nghĩa câu rất nhanh.",
      seg: [
        ["David", "S — chủ ngữ", "Người thực hiện hành động viết lại."],
        ["carefully", "Trạng từ: careful + -ly", "Hậu tố -ly biến tính từ careful thành trạng từ, cho biết David viết một cách cẩn thận; trạng từ bổ nghĩa cho động từ rewrote."],
        ["rewrote", "V quá khứ: re- + write", "Tiền tố re- cho nghĩa viết lại, gốc write chia quá khứ bất quy tắc thành wrote nên cả từ là rewrote."],
        ["his homework.", "O — tân ngữ", "Thứ được viết lại là bài tập về nhà của David; his là tính từ sở hữu đứng trước danh từ."]
      ]
    }
  ]
},
18: {
  fn: "Liên từ nối các từ, cụm từ và mệnh đề lại với nhau để thể hiện quan hệ ý như thêm ý, trái ngược, lựa chọn, nguyên nhân, kết quả, thời gian hay điều kiện. Cần phân biệt liên từ đẳng lập nối hai thành phần ngang hàng, liên từ phụ thuộc mở đầu mệnh đề phụ, và trạng từ liên kết như however, therefore cần dấu chấm hoặc chấm phẩy. Chọn liên từ đúng quan hệ ý và đặt dấu phẩy đúng chỗ là hai điểm quyết định câu có mạch lạc hay không.",
  parts: [
    ["Liên từ đẳng lập FANBOYS", "For, and, nor, but, or, yet, so nối hai thành phần ngang hàng: and thêm ý, but/yet trái ngược, or lựa chọn, so kết quả. Khi nối hai mệnh đề độc lập, thường có dấu phẩy trước liên từ: She was tired, but she continued."],
    ["because / since / as — nguyên nhân", "Because, since, as đi với mệnh đề đầy đủ S + V để chỉ lý do: because he was sick. Phân biệt because of đi với danh từ/cụm danh từ/V-ing: because of his sickness. Không dùng because và so trong cùng một câu chuẩn."],
    ["although / though / even though — nhượng bộ", "Mở đầu mệnh đề nhượng bộ chỉ điều trái ngược với kết quả ở mệnh đề chính: Although it rained, we went out. Không dùng but ở mệnh đề chính khi đã có although, vì hai từ cùng đánh dấu tương phản sẽ thừa."],
    ["when / while / before / after / until / as soon as — thời gian", "Nối mệnh đề thời gian với mệnh đề chính: Call me when you arrive. Trong mệnh đề thời gian nói về tương lai, dùng hiện tại đơn thay vì will: when he comes, không nói when he will come."],
    ["if / unless — điều kiện; so that — mục đích", "If mở đầu điều kiện, unless nghĩa là nếu không/trừ khi: Unless you hurry, you will be late. So that đi với mệnh đề chỉ mục đích, còn in order to đi với động từ nguyên mẫu."],
    ["both...and / either...or / neither...nor; however / therefore", "Cặp liên từ tương quan nối hai thành phần song song cùng loại: both tea and coffee, either Lan or Minh. However và therefore là trạng từ liên kết, cần dấu chấm hoặc chấm phẩy trước và dấu phẩy sau, không nối câu như but/so."]
  ],
  apply: [
    "Bước 1: Xác định quan hệ ý giữa hai ý cần nối: thêm ý, trái ngược, lựa chọn, nguyên nhân, kết quả, thời gian, điều kiện hay nhượng bộ.",
    "Bước 2: Kiểm tra thành phần phía sau chỗ nối là mệnh đề đầy đủ S + V, cụm danh từ hay động từ nguyên mẫu, để chọn đúng dạng như because so với because of, so that so với in order to.",
    "Bước 3: Đặt liên từ vào đúng vị trí và xử lý dấu phẩy: mệnh đề phụ đứng đầu câu thì có phẩy ngăn cách, hai mệnh đề độc lập nối bằng FANBOYS thì phẩy đứng trước liên từ.",
    "Bước 4: Rà lỗi thừa liên từ như because...so hoặc although...but, và kiểm tra tính song song khi dùng both...and, either...or, neither...nor."
  ],
  analysis: [
    {
      en: "Anna was tired, but she finished her homework.",
      vi: "Anna đã mệt, nhưng cô ấy vẫn làm xong bài tập về nhà.",
      why: "But được dùng vì hai mệnh đề có ý trái ngược nhau: mệt thường dẫn tới nghỉ, nhưng Anna vẫn làm xong bài, và cả hai mệnh đề đều độc lập ngang hàng nên liên từ đẳng lập but là lựa chọn đúng. Có thể viết lại bằng Although Anna was tired, she finished her homework với cùng nghĩa nhượng bộ, nhưng khi đã dùng although thì không được thêm but ở mệnh đề chính. Dấu phẩy trước but là dấu hiệu hai mệnh đề độc lập được nối với nhau.",
      seg: [
        ["Anna was tired,", "Mệnh đề độc lập thứ nhất", "Có đủ chủ ngữ Anna và động từ was tired, tự đứng thành câu được; dấu phẩy ở cuối chuẩn bị nối sang mệnh đề thứ hai."],
        ["but", "Liên từ đẳng lập chỉ tương phản", "Báo hiệu ý phía sau trái ngược với kỳ vọng từ ý phía trước: mệt nhưng vẫn làm xong bài."],
        ["she finished", "Mệnh đề độc lập thứ hai: S + V", "She thay cho Anna để tránh lặp tên, finished là động từ quá khứ cho biết hành động đã hoàn thành."],
        ["her homework.", "O — tân ngữ", "Thứ Anna làm xong là bài tập về nhà của cô ấy; her là tính từ sở hữu."]
      ]
    },
    {
      en: "Minh stayed home because he was sick.",
      vi: "Minh ở nhà vì anh ấy bị ốm.",
      why: "Because được dùng vì phía sau là một mệnh đề đầy đủ he was sick giải thích nguyên nhân Minh ở nhà. Nếu muốn dùng cụm danh từ thì phải đổi thành because of his sickness, vì because of không đi với mệnh đề S + V. Cũng không thêm so vào đầu câu thành câu có cả so ở đầu lẫn because ở giữa trong văn viết chuẩn, vì because đã đảm nhiệm quan hệ nguyên nhân.",
      seg: [
        ["Minh stayed home", "Mệnh đề chính: S + V + nơi chốn", "Ý chính của câu là Minh ở nhà; stayed là quá khứ của stay, home chỉ nơi ở lại."],
        ["because", "Liên từ phụ thuộc chỉ nguyên nhân", "Mở đầu mệnh đề phụ giải thích lý do; because bắt buộc đi với mệnh đề đầy đủ phía sau."],
        ["he was sick.", "Mệnh đề phụ chỉ lý do: S + V + tính từ", "He thay cho Minh, was sick cho biết tình trạng bị ốm là nguyên nhân của việc ở nhà."]
      ]
    }
  ]
},
19: {
  fn: "Động từ khuyết thiếu như can, could, must, should, may, might đứng trước động từ chính để thêm sắc thái khả năng, bắt buộc, khuyên bảo, xin phép hoặc suy đoán, thay vì chỉ nêu hành động đơn thuần. Sau modal luôn là động từ nguyên mẫu không to, modal không chia theo chủ ngữ và không đứng hai modal cạnh nhau; riêng have to và ought to là trường hợp có to cần nhớ riêng. Chọn modal là chọn mức độ chắc chắn và sức nặng của lời nói.",
  parts: [
    ["can / could — khả năng, xin phép, yêu cầu", "Can chỉ khả năng hiện tại và xin phép thân mật: I can swim, Can I go? Could là khả năng trong quá khứ và cách yêu cầu lịch sự hơn: Could you help me? Dấu hiệu: nói về việc làm được hay không."],
    ["must / have to — bắt buộc", "Must thường là bắt buộc từ người nói hoặc quy định mạnh, have to là bắt buộc do hoàn cảnh bên ngoài như lịch trình, luật lệ. Have to chia theo chủ ngữ và thì: has to, had to; must không chia."],
    ["must not khác do not have to", "Must not là cấm, tuyệt đối không được làm: You must not smoke here. Do not have to là không cần thiết, làm hay không tùy ý: You don't have to come. Đây là cặp dễ nhầm nguy hiểm nhất của bài."],
    ["should / ought to — khuyên bảo", "Dùng để đưa lời khuyên hoặc nói điều nên làm: You should rest, You ought to study. Should nhẹ hơn must: là gợi ý tốt chứ không phải mệnh lệnh hay quy định bắt buộc."],
    ["may / might — xin phép và khả năng xảy ra", "May dùng xin phép trang trọng: May I come in? May/might còn chỉ khả năng xảy ra chưa chắc chắn: Lan might come tonight. Might thường nghe dè dặt, ít chắc hơn may một chút."],
    ["Cấu trúc modal + V nguyên mẫu; suy đoán must be / can't be", "Sau modal không có to và không thêm -s: She can sing, không nói cans hay can to sing. Suy đoán chắc chắn dùng must be (chắc hẳn là), phủ định chắc chắn dùng can't be (không thể nào là), chưa chắc dùng may/might be."]
  ],
  apply: [
    "Bước 1: Xác định sắc thái muốn diễn đạt: khả năng, bắt buộc, cấm, không cần thiết, khuyên bảo, xin phép, khả năng xảy ra hay suy đoán.",
    "Bước 2: Chọn modal đúng mức độ: chắc chắn/bắt buộc mạnh dùng must, khuyên bảo dùng should, chưa chắc dùng may/might, khả năng dùng can/could; đặc biệt phân biệt must not với don't have to.",
    "Bước 3: Đặt modal ngay sau chủ ngữ rồi đến động từ nguyên mẫu không to; không chia modal theo chủ ngữ và không đặt hai modal cạnh nhau.",
    "Bước 4: Kiểm tra dạng phủ định và câu hỏi: phủ định thêm not sau modal như cannot, must not, should not; câu hỏi đưa modal lên đầu như Can you...?, Should I...?"
  ],
  analysis: [
    {
      en: "You must not use your phone during the test.",
      vi: "Bạn không được dùng điện thoại trong lúc làm bài kiểm tra.",
      why: "Must not ở đây diễn đạt điều cấm theo quy định phòng thi: dùng điện thoại là vi phạm, hoàn toàn không được phép. Nếu đổi thành You do not have to use your phone thì nghĩa lật ngược thành bạn không cần dùng điện thoại, dùng hay không cũng được, sai hẳn ý quy định. Phân biệt must not là cấm với don't have to là không cần là điểm mấu chốt của câu này.",
      seg: [
        ["You", "S — chủ ngữ", "Người bị áp dụng quy định cấm; modal phía sau không chia theo chủ ngữ nên giữ nguyên dạng."],
        ["must not", "Modal phủ định chỉ điều cấm", "Must diễn đạt bắt buộc mạnh, thêm not thành cấm tuyệt đối; đây là phần mang sức nặng quy định của câu."],
        ["use", "V — động từ chính nguyên mẫu", "Hành động bị cấm là sử dụng; đứng sau modal ở dạng gốc, không có to và không thêm -s."],
        ["your phone", "O — tân ngữ", "Vật bị cấm sử dụng là điện thoại của bạn; your là tính từ sở hữu."],
        ["during the test.", "Cụm giới từ chỉ thời gian", "Giới hạn thời gian áp dụng điều cấm là trong suốt bài kiểm tra; during đi với danh từ chỉ sự kiện."]
      ]
    },
    {
      en: "Lan might come to the party tonight.",
      vi: "Lan có thể sẽ đến bữa tiệc tối nay (chưa chắc).",
      why: "Might được dùng vì người nói không chắc Lan có đến hay không, chỉ nêu một khả năng xảy ra; mức chắc chắn thấp hơn nhiều so với Lan will come là khẳng định sẽ đến. May come cũng diễn đạt khả năng tương tự và đúng ngữ pháp, còn might nghe dè dặt, ít chắc hơn một chút. Nếu Lan đã xác nhận chắc chắn tham dự thì nên dùng will hoặc is going to thay vì might.",
      seg: [
        ["Lan", "S — chủ ngữ", "Người có thể đến bữa tiệc; modal phía sau không thêm -s dù chủ ngữ số ít."],
        ["might", "Modal chỉ khả năng chưa chắc", "Thêm sắc thái không chắc chắn vào hành động đến; đây là thành phần quyết định mức độ tin cậy của thông tin."],
        ["come", "V — động từ chính nguyên mẫu", "Hành động có thể xảy ra là đến; giữ dạng gốc sau might, không viết comes hay to come."],
        ["to the party", "Cụm giới từ chỉ đích đến", "Cho biết nơi Lan có thể đến là bữa tiệc; to chỉ hướng di chuyển tới một địa điểm/sự kiện cụ thể."],
        ["tonight.", "Trạng từ thời gian", "Mốc thời gian tối nay, đặt cuối câu; sự chưa chắc nằm ở might chứ không nằm ở thời gian."]
      ]
    }
  ]
},
20: {
  fn: "Câu tường thuật phần 1 dùng said và told để thuật lại lời người khác đã nói mà không dùng dấu ngoặc kép. Khi động từ tường thuật ở quá khứ, động từ trong mệnh đề được thuật thường lùi một thì, đồng thời đại từ và trạng từ thời gian, nơi chốn phải đổi theo góc nhìn của người thuật lại. Mục tiêu là giữ nguyên ý của câu gốc nhưng đặt nó đúng vào thời điểm và vị trí của người đang kể.",
  parts: [
    ["said (that) — không có tân ngữ chỉ người nghe", "Said đứng một mình rồi đến mệnh đề: Lan said that she was tired. Không nói said me và không đặt người nghe ngay sau said. That có thể giữ hoặc bỏ trong văn nói: Anna said she would come."],
    ["told + O + (that) — bắt buộc có người nghe", "Told luôn cần tân ngữ chỉ người được nói: David told me that he was busy. Không nói He told that... vì thiếu người nghe. Nhớ cặp cố định: said that, told somebody that."],
    ["Lùi thì hiện tại thành quá khứ", "Khi said/told ở quá khứ: am/is thành was, are thành were, hiện tại đơn thành quá khứ đơn, hiện tại tiếp diễn thành quá khứ tiếp diễn, have/has + V3 thành had + V3. Ví dụ I am busy thành she was busy."],
    ["Lùi will, can, may và quá khứ đơn", "Will thành would, can thành could, may thành might; quá khứ đơn thường lùi thành quá khứ hoàn thành had + V3 trong văn viết cẩn thận: I saw him thành she had seen him. Must thường giữ nguyên hoặc đổi thành had to tùy nghĩa."],
    ["Đổi đại từ và tính từ sở hữu", "Đại từ đổi theo người thuật lại: I của người nói gốc thành he/she, my thành his/her, we thành they, you thành người nghe tương ứng. Phải xác định ai nói, nói với ai trước khi đổi."],
    ["Đổi trạng từ thời gian/nơi chốn; khi không lùi thì", "Now thành then, today thành that day, tomorrow thành the next day, yesterday thành the day before, here thành there. Nếu điều được thuật vẫn còn đúng ở hiện tại hoặc động từ tường thuật ở hiện tại, có thể không lùi thì: She says she is busy."]
  ],
  apply: [
    "Bước 1: Xác định ai là người nói gốc, nói với ai, và câu gốc ở thì nào; gạch chân đại từ, động từ và trạng từ thời gian/nơi chốn cần đổi.",
    "Bước 2: Chọn động từ tường thuật: không nhắc người nghe dùng said (that), có nhắc người nghe dùng told + người nghe + (that).",
    "Bước 3: Đổi đại từ và tính từ sở hữu theo góc nhìn người thuật lại, rồi lùi động từ một thì nếu said/told ở quá khứ: is thành was, will thành would, can thành could.",
    "Bước 4: Đổi trạng từ như tomorrow thành the next day, here thành there, bỏ dấu ngoặc kép và dấu hai chấm, rồi đọc lại xem ý có còn đúng với câu gốc không."
  ],
  analysis: [
    {
      en: "Lan said that she was tired.",
      vi: "Lan nói rằng cô ấy mệt.",
      why: "Câu gốc là Lan nói: I am tired, và khi thuật lại bằng said ở quá khứ thì I đổi thành she theo người nói là Lan, còn am lùi thì thành was. Said được chọn vì câu không nhắc người nghe cụ thể; nếu muốn nêu người nghe thì phải đổi thành Lan told me that she was tired. Giữ nguyên she is tired chỉ phù hợp khi nhấn mạnh Lan hiện tại vẫn còn mệt, còn cách lùi thì was là chuẩn mực của bài này.",
      seg: [
        ["Lan", "S — người nói gốc", "Người đã nói câu gốc; mọi đại từ trong mệnh đề thuật lại đều quy chiếu về Lan."],
        ["said", "Động từ tường thuật quá khứ", "Báo hiệu đây là lời thuật lại và kích hoạt quy tắc lùi thì; said không có tân ngữ chỉ người nghe đi kèm."],
        ["that", "Liên từ nối mệnh đề thuật lại", "Giới thiệu nội dung được thuật; that có thể bỏ trong văn nói mà câu vẫn đúng."],
        ["she was tired.", "Mệnh đề thuật lại đã đổi đại từ và lùi thì", "She thay cho I trong câu gốc, was là dạng lùi thì của am, tired là tính từ chỉ trạng thái mệt của Lan lúc nói."]
      ]
    },
    {
      en: "David told me that he would come the next day.",
      vi: "David nói với tôi rằng anh ấy sẽ đến vào ngày hôm sau.",
      why: "Câu gốc là David nói: I will come tomorrow, và khi thuật lại thì told bắt buộc có tân ngữ me chỉ người nghe, I đổi thành he, will lùi thành would và tomorrow đổi thành the next day vì ngày mai của lúc nói gốc không còn là ngày mai của lúc thuật lại. Nếu viết said me thay cho told me hoặc giữ nguyên tomorrow thì đều sai quy tắc. Đây là câu mẫu gói đủ ba thay đổi quan trọng nhất: told + người nghe, lùi thì và đổi trạng từ thời gian.",
      seg: [
        ["David", "S — người nói gốc", "Người đã hứa sẽ đến; là điểm quy chiếu để đổi đại từ trong mệnh đề thuật lại."],
        ["told me", "Động từ tường thuật + người nghe", "Told bắt buộc đi với tân ngữ me cho biết David nói với tôi; thiếu me câu sẽ sai cấu trúc."],
        ["that", "Liên từ nối mệnh đề thuật lại", "Mở đầu nội dung lời hứa được thuật lại; có thể bỏ trong văn nói thân mật."],
        ["he would come", "Mệnh đề thuật lại: đại từ + lùi thì", "He thay cho I của David, would là dạng lùi thì của will, come giữ nguyên mẫu sau would."],
        ["the next day.", "Trạng từ thời gian đã đổi", "Thay cho tomorrow trong câu gốc, chỉ ngày hôm sau so với thời điểm David nói, không phải ngày mai so với hôm nay."]
      ]
    }
  ]
}
};
const UNIT_DEEP_3 = {
 21: {
  fn: "Câu tường thuật phần 2 dùng để kể lại câu hỏi và mệnh lệnh của người khác bằng lời của mình, không giữ dấu hỏi, dấu chấm than hay nguyên văn trong ngoặc kép. Nó giúp người nghe biết ai đã hỏi hoặc bảo ai làm gì, đồng thời cho thấy thái độ của người nói qua động từ tường thuật như asked, told, advised hay invited. Điểm khó nhất là phải đổi trật tự từ về dạng câu khẳng định, lùi thì khi động từ tường thuật ở quá khứ và đổi đại từ, trạng từ thời gian cho đúng ngữ cảnh kể lại.",
  parts: [
   ["asked + if/whether + S + V lùi thì", "Dùng để thuật lại câu hỏi Yes/No, tức câu hỏi gốc bắt đầu bằng trợ động từ như Do, Are, Can, Will và trả lời được bằng Yes hoặc No. If và whether đều nghĩa là liệu, có... không; whether trang trọng hơn và bắt buộc khi có or not ở cuối, ví dụ whether David could come or not. Dấu hiệu nhận biết: sau if/whether là chủ ngữ rồi mới đến động từ, tuyệt đối không đảo ngữ như câu hỏi trực tiếp."],
   ["asked + từ để hỏi (what/where/when/why/who/how) + S + V lùi thì", "Dùng để thuật lại câu hỏi Wh-, giữ nguyên từ để hỏi ở đầu mệnh đề thuật lại vì nó cho biết thông tin được hỏi là gì, ở đâu, khi nào hay vì sao. Ngay sau từ để hỏi phải đặt chủ ngữ + động từ như câu khẳng định và bỏ do/does/did, ví dụ where Minh lived chứ không phải where did Minh live. Nếu who/what tự làm chủ ngữ thì trật tự vốn đã giống câu khẳng định nên chỉ cần lùi thì."],
   ["Lùi thì và đổi trạng từ", "Khi động từ tường thuật ở quá khứ như asked, told, thì trong phần thuật lại thường lùi một bậc để cho thấy lời nói đó thuộc về quá khứ: hiện tại đơn thành quá khứ đơn, will thành would, can thành could, hiện tại hoàn thành và quá khứ đơn thành quá khứ hoàn thành. Trạng từ cũng phải đổi theo điểm nhìn lúc kể: today thành that day, tomorrow thành the next day, yesterday thành the day before, here thành there, this thành that. Đại từ đổi theo người kể, ví dụ I trong lời gốc có thể thành he/she khi người khác thuật lại."],
   ["told/asked/advised + O + to V", "Dùng để thuật lại mệnh lệnh, yêu cầu, lời khuyên khẳng định, trong đó tân ngữ O là người nhận lệnh và to V là việc người đó phải làm. Told mang sắc thái ra lệnh hoặc bảo thẳng, asked lịch sự hơn kiểu nhờ, advised là khuyên, reminded là nhắc, ordered là ra lệnh trang trọng. Dấu hiệu bắt buộc: phải có người nhận lệnh đứng giữa, không nói told to V khi thiếu tân ngữ."],
   ["told/asked + O + not to V", "Dùng để thuật lại mệnh lệnh phủ định bắt đầu bằng Don't + V trong câu gốc, với not đặt ngay trước to V để phủ định việc sắp làm. Không dùng do not to V hay to not V trong văn phong chuẩn của bài thi. Warn và remind cũng đi theo mẫu này, ví dụ warned Lan not to touch the wire nghĩa là cảnh báo Lan không được chạm vào dây điện."],
   ["invited/offered/promised/refused/suggested", "Các động từ đặc biệt này thuật lại đúng ý định của lời nói gốc thay vì chỉ nói chung chung là said. Invited + O + to V là mời ai làm gì, offered + to V là đề nghị giúp, promised + to V là hứa, refused + to V là từ chối, còn Let's... thường thành suggested + V-ing hoặc suggested that + S + should V. Chọn đúng động từ giúp câu thuật lại truyền đạt được thái độ mà không cần thêm lời giải thích dài."]
  ],
  apply: [
   "Bước 1: Xác định loại câu gốc trước khi viết: nếu trả lời được Yes/No thì chuẩn bị if/whether, nếu bắt đầu bằng what/where/when/why/who/how thì giữ từ để hỏi đó, nếu là mệnh lệnh Don't... hoặc động từ nguyên mẫu mở đầu thì chuẩn bị mẫu told/asked + O + (not) to V.",
   "Bước 2: Chọn động từ tường thuật đúng thái độ và viết người liên quan: asked cho câu hỏi, told cho lệnh thẳng, asked cho lời nhờ lịch sự, advised cho lời khuyên, invited cho lời mời; với mệnh lệnh nhớ đặt tân ngữ chỉ người nhận lệnh ngay sau động từ tường thuật.",
   "Bước 3: Viết phần thuật lại theo trật tự câu khẳng định S + V, bỏ trợ động từ do/does/did và dấu hỏi, rồi lùi thì một bậc nếu động từ tường thuật ở quá khứ, ví dụ is thành was, will thành would, can thành could.",
   "Bước 4: Rà soát lần cuối đại từ và trạng từ theo người kể và thời điểm kể: đổi I/you, today/tomorrow/yesterday/here cho khớp, kiểm tra mệnh lệnh phủ định đã là not to V chưa và câu không còn đảo ngữ kiểu where did he live."
  ],
  analysis: [
   {
    en: "Tom asked if Lan was busy that day.",
    vi: "Tom hỏi liệu hôm đó Lan có bận không.",
    why: "Câu gốc hẳn là một câu hỏi Yes/No kiểu Are you busy today, Lan, nên khi thuật lại phải dùng if để giữ ý liệu có bận hay không mà không cần dấu hỏi. Nếu viết Tom asked Lan, Are you busy today thì đó là trích nguyên văn, còn cách tường thuật này gọn hơn khi kể lại một cuộc hội thoại đã qua và cho thấy thời gian đã dịch chuyển qua that day. Trật tự Lan was cũng cho người đọc biết đây là lời kể lại chứ không còn là câu hỏi trực tiếp.",
    seg: [
     ["Tom asked", "chủ ngữ + động từ tường thuật", "Tom là người đặt câu hỏi và asked cho biết hành động hỏi đã xảy ra trong quá khứ, nên phần sau phải lùi thì. Asked cũng báo hiệu phía sau là nội dung câu hỏi được thuật lại, không phải lời Tom nói nguyên văn."],
     ["if", "từ nối câu hỏi Yes/No", "If ở đây nghĩa là liệu, có... không, dùng thay cho trợ động từ Are ở đầu câu hỏi gốc. Nó biến câu hỏi thành một mệnh đề phụ thuộc vào asked nên không còn dấu hỏi ở cuối câu."],
     ["Lan", "chủ ngữ của mệnh đề thuật lại", "Lan là người được hỏi về, đứng ngay sau if theo trật tự câu khẳng định. Đặt Lan trước động từ là dấu hiệu quan trọng nhất để tránh lỗi đảo ngữ kiểu if was Lan busy."],
     ["was busy", "động từ lùi thì + tính từ", "Was là dạng quá khứ của is trong câu gốc Are you busy, được lùi thì vì asked ở quá khứ. Busy là tính từ chỉ trạng thái bận, đi sau động từ be nên phải giữ was busy chứ không bỏ be."],
     ["that day.", "trạng từ thời gian đã đổi", "That day thay cho today trong lời gốc vì người kể đang đứng ở thời điểm sau ngày hôm đó. Nếu giữ nguyên today, người nghe sẽ hiểu nhầm là ngày hôm nay của lúc kể."]
    ]
   },
   {
    en: "The teacher told David not to be late again.",
    vi: "Giáo viên bảo David không được đến muộn nữa.",
    why: "Câu gốc là mệnh lệnh phủ định kiểu Don't be late again, David, nên cấu trúc told + người nhận lệnh + not to V thuật lại đúng cả nội dung lẫn sắc thái bảo ban của giáo viên. Nếu nói The teacher said David not late thì sai ngữ pháp và mất ý ra lệnh, còn The teacher told David to not be late nghe không chuẩn trong bài thi. Told cũng mạnh hơn asked, hợp với quan hệ giáo viên và học sinh hơn là một lời nhờ lịch sự.",
    seg: [
     ["The teacher told", "chủ ngữ + động từ tường thuật mệnh lệnh", "The teacher là người ra lệnh và told cho thấy đây là lời bảo thẳng, có tính bắt buộc hơn asked. Told trong mẫu này luôn cần tân ngữ chỉ người ngay phía sau."],
     ["David", "tân ngữ chỉ người nhận lệnh", "David là người phải thực hiện yêu cầu, đứng giữa told và cụm not to be late. Thiếu David câu sẽ sai vì không rõ giáo viên bảo ai."],
     ["not to be", "phủ định của to V", "Not đặt ngay trước to be để phủ định mệnh lệnh gốc Don't be, tạo thành mẫu chuẩn not to V. Be ở dạng nguyên mẫu sau to nên không chia thành is hay was dù told ở quá khứ."],
     ["late again.", "tính từ + trạng từ", "Late chỉ trạng thái đến muộn, đi sau be để tạo thành be late nghĩa là bị muộn. Again cho biết việc đến muộn đã từng xảy ra trước đó và giáo viên yêu cầu không lặp lại."]
    ]
   }
  ]
 },
 22: {
  fn: "Câu bị động đưa đối tượng chịu tác động lên làm chủ ngữ để nhấn mạnh việc gì đã xảy ra với nó, thay vì nhấn mạnh ai đã làm việc đó. Cấu trúc cốt lõi là be chia theo thì cộng với quá khứ phân từ V3/ed, còn người thực hiện chỉ nêu bằng by + tân ngữ khi thông tin đó thật sự quan trọng. Dạng này rất phổ biến trong tin tức, văn viết trang trọng và mô tả quy trình, nơi kết quả quan trọng hơn người làm.",
  parts: [
   ["S (đối tượng chịu tác động) + be + V3/ed", "Đây là khung bắt buộc của mọi câu bị động: chủ ngữ là vật hoặc người nhận hành động, be mang thì của câu và V3/ed mang nghĩa hành động đã tác động lên chủ ngữ. Dấu hiệu nhận biết là be đi ngay trước V3/ed như is cleaned, was built, has been finished. Chỉ động từ có tân ngữ mới chuyển bị động được, động từ như sleep, arrive không có tân ngữ nên không dùng mẫu này."],
   ["be chia theo thì: am/is/are, was/were, will be, modal + be", "Be là phần duy nhất thay đổi để thể hiện thời gian: hiện tại đơn dùng am/is/are + V3, quá khứ đơn dùng was/were + V3, tương lai dùng will be + V3, sau can/must/should dùng be nguyên thể + V3. V3 phía sau giữ nguyên ở mọi thì nên lỗi thường gặp nhất là chia nhầm be theo chủ ngữ số ít hay số nhiều. Ví dụ The tickets can be bought online, can quyết định khả năng còn be bought là phần bị động."],
   ["being + V3 và been + V3", "Being xuất hiện trong bị động tiếp diễn để cho thấy hành động đang diễn ra tại một thời điểm, như is being painted là đang được sơn. Been xuất hiện trong bị động hoàn thành để cho thấy hành động đã hoàn tất và còn liên quan đến hiện tại, như has been finished là đã được hoàn thành. Nhớ mẹo ngắn: tiếp diễn thêm being, hoàn thành thêm been, cả hai đều đứng trước V3."],
   ["by + tác nhân và with + công cụ", "By + người hoặc tổ chức cho biết ai thực hiện hành động, chỉ giữ lại khi tác nhân quan trọng, gây bất ngờ hoặc cần ghi công, ví dụ written by a famous singer. Khi người làm không rõ, hiển nhiên hoặc là people/someone/they chung chung thì bỏ hẳn by + tác nhân cho câu gọn. With + vật chỉ công cụ dùng để làm, như broken with a stone, không thay thế cho by chỉ người."],
   ["Động từ hai tân ngữ: give/send/show/buy/make", "Với động từ có tân ngữ người và tân ngữ vật, cách tự nhiên nhất là đưa người lên làm chủ ngữ, ví dụ David was given a new bike. Nếu đưa vật lên trước thì phải thêm giới từ to hoặc for trước người, như A letter was sent to Lan, A cake was made for Minh. Buy và make thường dùng for, give và send thường dùng to."],
   ["get + V3, have something done, It is said that", "Get + V3 dùng trong văn nói cho sự việc bất ngờ hoặc tiêu cực như get hurt, get fired. Have/get + vật + V3 diễn tả thuê hoặc nhờ người khác làm hộ, ví dụ had her hair cut là đi cắt tóc chứ không tự cắt. It is said/believed/thought that + mệnh đề dùng để thuật lại điều người ta nói mà không nêu nguồn cụ thể, rất hay gặp trong báo chí."]
  ],
  apply: [
   "Bước 1: Tìm tân ngữ trong câu chủ động và đưa nó lên đầu làm chủ ngữ mới, đồng thời kiểm tra động từ có tân ngữ thật không; nếu câu gốc không có tân ngữ thì không chuyển bị động được.",
   "Bước 2: Xác định thì của động từ gốc rồi chọn dạng be tương ứng và chia đúng theo chủ ngữ mới số ít hay số nhiều, ví dụ hiện tại đơn is/are, quá khứ đơn was/were, tương lai will be, sau modal là be nguyên thể.",
   "Bước 3: Đổi động từ chính thành V3/ed đặt ngay sau be, thêm being nếu câu gốc ở thì tiếp diễn hoặc been nếu câu gốc ở thì hoàn thành, và giữ nguyên các trạng từ thời gian, nơi chốn ở vị trí tự nhiên.",
   "Bước 4: Quyết định có nêu by + người làm hay không: giữ lại nếu người làm là thông tin quan trọng hoặc gây bất ngờ, bỏ đi nếu không rõ hoặc hiển nhiên, rồi đọc lại câu để chắc chắn chủ ngữ mới thật sự là đối tượng chịu tác động."
  ],
  analysis: [
   {
    en: "The bridge was built in 1990.",
    vi: "Cây cầu được xây vào năm 1990.",
    why: "Câu bị động được dùng vì điều đáng nói là cây cầu và năm nó được xây, còn đội thi công cụ thể không quan trọng hoặc không được nhắc tới. Nếu nói chủ động They built the bridge in 1990 thì người nghe sẽ tự hỏi they là ai, trong khi câu bị động tránh được chủ ngữ mơ hồ đó. Đây là cách viết điển hình trong sách lịch sử, tin tức và mô tả công trình.",
    seg: [
     ["The bridge", "chủ ngữ chịu tác động", "The bridge vốn là tân ngữ của hành động xây, nay được đưa lên đầu câu để làm trung tâm thông tin. Cây cầu không tự xây chính nó nên người đọc hiểu ngay đây là câu bị động."],
     ["was built", "be quá khứ + V3", "Was cho biết sự việc thuộc về quá khứ và hợp với chủ ngữ số ít the bridge, còn built là V3 của build mang nghĩa được xây. Thiếu was câu sẽ thành mệnh đề thiếu động từ, thiếu built câu sẽ mất hành động chính."],
     ["in 1990.", "trạng từ thời gian", "In 1990 chốt mốc thời gian cây cầu hoàn thành và cũng là lý do was phải ở quá khứ đơn. Cụm này giữ nguyên vị trí cuối câu như trong câu chủ động."]
    ]
   },
   {
    en: "Lan had her hair cut yesterday.",
    vi: "Hôm qua Lan đã đi cắt tóc.",
    why: "Cấu trúc have something done được dùng vì Lan không tự cầm kéo cắt tóc mình mà nhờ thợ cắt, và điều Lan muốn kể là kết quả mái tóc đã được cắt xong. Nếu nói Lan cut her hair yesterday, người nghe sẽ hiểu Lan tự cắt tóc, nghĩa hoàn toàn khác. Mẫu này cũng dùng cho việc thuê sửa xe, may áo hay sơn nhà khi người làm hộ không cần nêu tên.",
    seg: [
     ["Lan", "chủ ngữ người sắp xếp việc", "Lan là người chủ động đi làm dịch vụ và là chủ sở hữu mái tóc, nhưng không phải người trực tiếp thực hiện hành động cắt. Vị trí đầu câu cho thấy câu kể từ góc nhìn của Lan."],
     ["had", "động từ have ở quá khứ", "Had là quá khứ của have trong mẫu have something done, cho biết việc cắt tóc đã xảy ra hôm qua. Had ở đây không nghĩa là có sở hữu mà nghĩa là nhờ hoặc thuê người làm."],
     ["her hair", "vật chịu tác động", "Her hair là thứ được cắt, đứng giữa had và cut theo đúng trật tự have + vật + V3. Her cho biết mái tóc thuộc về Lan chứ không phải của người khác."],
     ["cut", "V3 của động từ chính", "Cut là V3 của cut, dạng này trùng với nguyên mẫu nên dễ bị tưởng là động từ thường, nhưng vị trí sau her hair cho thấy nó mang nghĩa bị động được cắt. Chính V3 này phân biệt câu với Lan had her hair yesterday nghĩa là Lan có mái tóc."],
     ["yesterday.", "trạng từ thời gian", "Yesterday xác nhận thời điểm trong quá khứ và khớp với had, giúp người nghe đặt sự việc vào đúng ngày hôm qua."]
    ]
   }
  ]
 },
 23: {
  fn: "Câu điều kiện diễn tả quan hệ nếu thì, trong đó mệnh đề if nêu điều kiện và mệnh đề chính nêu kết quả sẽ xảy ra, có thể xảy ra hoặc chỉ tưởng tượng. Bốn loại 0, 1, 2, 3 khác nhau ở mức độ có thật và thời gian của điều kiện, và sự khác nhau đó thể hiện qua thì của động từ ở cả hai mệnh đề. Hiểu đúng bản chất thật hay giả, hiện tại hay quá khứ, sẽ giúp bạn chọn đúng loại thay vì học vẹt công thức.",
  parts: [
   ["Loại 0: If + hiện tại đơn, hiện tại đơn", "Dùng cho sự thật hiển nhiên, quy luật tự nhiên và thói quen luôn đúng, ví dụ If you heat ice, it melts. Cả hai mệnh đề đều ở hiện tại đơn vì kết quả luôn xảy ra mỗi khi điều kiện xảy ra, và if có thể thay bằng when mà nghĩa gần như không đổi. Dấu hiệu nhận biết: không có will ở mệnh đề chính."],
   ["Loại 1: If + hiện tại đơn, will/can/may + V", "Dùng cho điều kiện có khả năng thành hiện thực trong tương lai và kết quả dự kiến đi kèm, ví dụ If it rains tomorrow, we will stay home. Mệnh đề if dùng hiện tại đơn dù nói về tương lai, tuyệt đối không đặt will ngay sau if trong mẫu chuẩn. Mệnh đề chính cũng có thể là câu mệnh lệnh như If you see Anna, please tell her."],
   ["Loại 2: If + quá khứ đơn, would/could/might + V", "Dùng cho giả định trái với hiện tại hoặc khó xảy ra, ví dụ If I were rich, I would travel around the world. Quá khứ đơn ở đây không chỉ thời gian quá khứ mà là cách lùi thì để đánh dấu tính không thật. Động từ be dùng were cho mọi ngôi trong văn phong chuẩn, đặc biệt trong mẫu khuyên If I were you, I would + V."],
   ["Loại 3: If + had + V3, would/could/might + have + V3", "Dùng cho giả định trái với quá khứ, tức điều đã không xảy ra và kết quả tưởng tượng của nó, thường mang sắc thái tiếc nuối hoặc trách móc. Đây là loại duy nhất cả hai mệnh đề đều chứa dạng hoàn thành: had + V3 ở mệnh đề if và have + V3 sau would/could/might ở mệnh đề chính. Dấu hiệu nhận biết là had đứng ngay sau chủ ngữ trong mệnh đề if."],
   ["Unless = if...not", "Unless nghĩa là trừ khi, nếu không, và bản thân nó đã chứa ý phủ định nên mệnh đề sau unless dùng khẳng định, không thêm not nữa. Ví dụ Unless you hurry, you will miss the bus tương đương If you do not hurry, you will miss the bus. Unless thường dùng với loại 0 và loại 1, ít dùng cho giả định loại 2 và 3."],
   ["provided that/as long as/in case và đảo ngữ", "Provided that, providing that, as long as nghĩa là miễn là, on condition that nghĩa là với điều kiện là, đều nhấn mạnh điều kiện bắt buộc phải thỏa mãn. In case nghĩa là phòng khi, khác if ở chỗ hành động phòng bị được làm trước khi sự việc xảy ra, ví dụ Take an umbrella in case it rains. Đảo ngữ trang trọng bỏ if và đảo trợ động từ lên trước chủ ngữ như Were I you, Had I known, Should you need help."]
  ],
  apply: [
   "Bước 1: Hỏi điều kiện có thật hay chỉ tưởng tượng và thuộc thời gian nào: luôn đúng thì chọn loại 0, có thể xảy ra trong tương lai chọn loại 1, trái với hiện tại chọn loại 2, trái với quá khứ đã qua chọn loại 3.",
   "Bước 2: Viết mệnh đề if trước theo đúng thì của loại đã chọn: hiện tại đơn cho loại 0 và 1, quá khứ đơn với were cho be ở loại 2, had + V3 ở loại 3, và nhớ không đặt will ngay sau if.",
   "Bước 3: Viết mệnh đề chính tương ứng: hiện tại đơn cho loại 0, will/can/may + V nguyên mẫu cho loại 1, would/could/might + V cho loại 2, would/could/might + have + V3 cho loại 3.",
   "Bước 4: Kiểm tra dấu phẩy và các từ thay thế: mệnh đề if đứng trước thì ngăn cách bằng dấu phẩy, đứng sau thì thường không cần; nếu dùng unless thì bỏ not trong mệnh đề điều kiện, nếu dùng in case thì chắc chắn hành động chính là việc phòng bị làm trước."
  ],
  analysis: [
   {
    en: "If David studies hard, he will pass the exam.",
    vi: "Nếu David học chăm, cậu ấy sẽ đậu kỳ thi.",
    why: "Điều kiện loại 1 được dùng vì việc David học chăm là điều hoàn toàn có thể xảy ra trong tương lai và kết quả đậu kỳ thi là dự đoán hợp lý đi kèm. Nếu dùng loại 2 If David studied hard, he would pass, câu sẽ hàm ý David hiện không học chăm và đây chỉ là giả tưởng, sắc thái kém tin tưởng hơn hẳn. Người nói chọn loại 1 để động viên và cho thấy kết quả nằm trong tầm tay.",
    seg: [
     ["If David studies hard,", "mệnh đề điều kiện loại 1", "If mở đầu điều kiện, David là chủ ngữ và studies ở hiện tại đơn dù nói về việc học sắp tới, đúng quy tắc không dùng will sau if. Hard là trạng từ bổ nghĩa cho studies, cho biết mức độ chăm chỉ cần thiết, và dấu phẩy ngăn mệnh đề điều kiện với mệnh đề chính."],
     ["he", "chủ ngữ mệnh đề chính", "He thay cho David để tránh lặp tên, mở đầu phần kết quả của câu điều kiện. Chủ ngữ này đứng trước will theo trật tự khẳng định thông thường."],
     ["will pass", "will + V nguyên mẫu chỉ kết quả tương lai", "Will cho thấy kết quả được dự đoán sẽ xảy ra nếu điều kiện thành hiện thực, còn pass giữ nguyên mẫu không chia sau will. Đây là dấu hiệu phân biệt loại 1 với loại 0 không có will."],
     ["the exam.", "tân ngữ của pass", "The exam là kỳ thi cụ thể mà David sắp thi, làm rõ pass ở đây nghĩa là thi đậu chứ không phải đi qua. Mạo từ the cho thấy cả người nói và người nghe đều biết kỳ thi nào."]
    ]
   },
   {
    en: "If Anna had studied harder, she could have passed the exam.",
    vi: "Nếu Anna đã học chăm hơn, cô ấy đã có thể đậu kỳ thi.",
    why: "Điều kiện loại 3 được dùng vì kỳ thi đã qua, Anna thực tế đã không học chăm hơn và cũng đã không đậu, nên cả điều kiện lẫn kết quả đều là tưởng tượng trái với quá khứ. Nếu dùng loại 1 If Anna studies harder, she will pass, câu sẽ nói về một kỳ thi trong tương lai và mất hẳn sắc thái tiếc nuối. Could thay cho would cho thấy kết quả chỉ là khả năng có thể đạt được chứ không chắc chắn tuyệt đối.",
    seg: [
     ["If Anna had studied harder,", "mệnh đề điều kiện loại 3", "Had studied là quá khứ hoàn thành, lùi sâu hơn quá khứ đơn để đánh dấu điều kiện trái với quá khứ đã khép lại. Harder là dạng so sánh hơn của hard, cho biết mức chăm chỉ cần có cao hơn mức Anna thực tế đã bỏ ra."],
     ["she", "chủ ngữ mệnh đề chính", "She thay cho Anna, mở đầu phần kết quả tưởng tượng. Việc lặp lại chủ ngữ rõ ràng giúp người nghe không nhầm ai là người có thể đã đậu."],
     ["could have passed", "could + have + V3 chỉ kết quả tưởng tượng trong quá khứ", "Could diễn tả khả năng, have passed là dạng hoàn thành đặt kết quả vào quá khứ không có thật. Thiếu have câu sẽ thành could pass nói về hiện tại hoặc tương lai, sai hẳn loại điều kiện."],
     ["the exam.", "tân ngữ của passed", "The exam chỉ kỳ thi đã diễn ra mà Anna đã trượt, khép lại mối liên hệ nhân quả tưởng tượng giữa việc học và kết quả."]
    ]
   }
  ]
 },
 24: {
  fn: "Mệnh đề quan hệ là mệnh đề phụ đứng ngay sau một danh từ để bổ nghĩa, giúp xác định danh từ đó là ai, cái gì hoặc bổ sung thông tin về nó. Nhờ mệnh đề quan hệ, hai câu ngắn rời rạc được nối thành một câu mạch lạc và chính xác mà không phải lặp lại danh từ. Chọn đúng who, which, that, whose, where, when phụ thuộc vào danh từ phía trước là người hay vật và vai trò của đại từ quan hệ trong mệnh đề.",
  parts: [
   ["who/whom cho người", "Who thay cho danh từ chỉ người khi người đó làm chủ ngữ hoặc tân ngữ trong mệnh đề quan hệ, ví dụ The girl who is singing is Lan. Whom chỉ làm tân ngữ và trang trọng hơn, bắt buộc sau giới từ trong văn viết chuẩn như the man to whom I spoke. Trong giao tiếp hằng ngày who thường thay cả whom ở vị trí tân ngữ, còn whom gần như không xuất hiện trong văn nói thân mật."],
   ["which/that cho vật và sự việc", "Which thay cho vật, sự việc và cả một mệnh đề phía trước, ví dụ He passed the exam, which made his parents happy. That thay được cho cả người lẫn vật nhưng chỉ trong mệnh đề xác định không có dấu phẩy, và thường được ưu tiên sau so sánh nhất, the only, the first. Sau dấu phẩy của mệnh đề không xác định chỉ dùng which, tuyệt đối không dùng that."],
   ["whose + danh từ chỉ sở hữu", "Whose đứng trước một danh từ để chỉ sự sở hữu của người hoặc vật phía trước, thay cho his, her, their, its, ví dụ the student whose bag was lost. Whose không bao giờ đứng một mình mà luôn đi kèm danh từ phía sau, và không được nhầm với who's nghĩa là who is hoặc who has. Mẫu này giúp tránh cấu trúc dài dòng of which."],
   ["where/when/why chỉ nơi chốn, thời gian, lý do", "Where thay cho in/at/on which để bổ nghĩa cho danh từ nơi chốn, when thay cho in/on/at which cho danh từ thời gian, why thay cho for which sau the reason. Sau where/when/why là một mệnh đề đã đủ chủ ngữ và động từ, ví dụ the school where Lan studied. Nếu động từ trong mệnh đề còn thiếu tân ngữ chỉ nơi chốn thì phải dùng which kèm giới từ thay vì where."],
   ["Mệnh đề xác định và không xác định", "Mệnh đề xác định chứa thông tin cần thiết để biết danh từ nào, không có dấu phẩy, dùng được that và lược bỏ được đại từ tân ngữ. Mệnh đề không xác định chỉ bổ sung thêm thông tin cho danh từ đã rõ, đặt giữa hai dấu phẩy, không dùng that và không lược bỏ đại từ. Bỏ mệnh đề không xác định câu vẫn rõ nghĩa, bỏ mệnh đề xác định câu sẽ mơ hồ không biết nói về ai hay cái gì."],
   ["Lược bỏ đại từ và giới từ đi kèm", "Khi who/which/that làm tân ngữ trong mệnh đề xác định, có thể lược bỏ hoàn toàn, ví dụ The book I bought yesterday is interesting. Khi đại từ làm chủ ngữ thì không bao giờ lược bỏ vì mệnh đề sẽ thiếu chủ ngữ. Giới từ có thể đứng cuối mệnh đề trong văn nói như the house I live in, hoặc đứng trước which/whom trong văn trang trọng như the house in which Tom was born."]
  ],
  apply: [
   "Bước 1: Xác định danh từ cần bổ nghĩa là người, vật, nơi chốn, thời gian hay sở hữu, và viết mệnh đề quan hệ ngay sau danh từ đó chứ không tách ra cuối câu.",
   "Bước 2: Kiểm tra vai trò còn thiếu trong mệnh đề quan hệ: thiếu chủ ngữ chỉ người thì dùng who, thiếu tân ngữ thì dùng whom/which/that hoặc lược bỏ, chỉ sở hữu thì dùng whose + danh từ, chỉ nơi chốn hay thời gian thì dùng where hoặc when.",
   "Bước 3: Quyết định mệnh đề là xác định hay không xác định: nếu bỏ đi mà không biết danh từ nào thì không dùng dấu phẩy và được dùng that, nếu danh từ đã rõ như tên riêng hay my brother thì đặt mệnh đề giữa hai dấu phẩy và không dùng that.",
   "Bước 4: Đọc lại toàn câu để kiểm tra mệnh đề quan hệ không thừa chủ ngữ hay tân ngữ lặp lại danh từ phía trước, ví dụ không viết the girl who she is singing, và động từ trong mệnh đề chia đúng theo danh từ được bổ nghĩa."
  ],
  analysis: [
   {
    en: "The girl who is singing is Lan.",
    vi: "Cô gái đang hát là Lan.",
    why: "Mệnh đề quan hệ xác định được dùng vì có thể có nhiều cô gái và thông tin đang hát giúp người nghe nhận ra đúng cô gái nào là Lan. Nếu tách thành hai câu rời kiểu The girl is singing rồi She is Lan, câu vẫn hiểu được nhưng rời rạc và phải dùng thêm đại từ she. Không có dấu phẩy quanh who is singing vì bỏ mệnh đề này đi câu The girl is Lan sẽ không còn đủ thông tin để xác định.",
    seg: [
     ["The girl", "danh từ được bổ nghĩa, chủ ngữ chính", "The girl là nhân vật trung tâm của câu nhưng tự nó chưa đủ cụ thể để biết là cô gái nào. Toàn bộ mệnh đề quan hệ phía sau sinh ra để làm rõ danh từ này."],
     ["who is singing", "mệnh đề quan hệ xác định", "Who thay cho the girl và làm chủ ngữ của is singing, cho biết đặc điểm nhận diện là đang hát. Vì who làm chủ ngữ nên không thể lược bỏ, và is chia số ít theo the girl."],
     ["is", "động từ chính của câu", "Is thứ hai này mới là động từ chính nối chủ ngữ the girl với tên Lan, dễ bị nhầm với is trong mệnh đề quan hệ. Nhận ra hai động từ is thuộc hai mệnh đề khác nhau là chìa khóa đọc đúng câu này."],
     ["Lan.", "bổ ngữ chỉ tên", "Lan là đáp án cho câu hỏi cô gái đang hát là ai, khép lại ý xác định danh tính mà mệnh đề quan hệ đã chuẩn bị."]
    ]
   },
   {
    en: "Anna is the girl whose father is a teacher.",
    vi: "Anna là cô gái có bố là giáo viên.",
    why: "Whose được dùng vì mối quan hệ cần diễn tả là sở hữu: người bố thuộc về cô gái, và whose father gói gọn ý đó trong hai từ. Nếu nói the girl who her father is a teacher thì sai ngữ pháp vì thừa her, còn the girl with a father who is a teacher dài dòng và kém tự nhiên hơn. Mẫu whose + danh từ đặc biệt hữu ích khi giới thiệu người qua gia đình, đồ vật hay đặc điểm sở hữu.",
    seg: [
     ["Anna", "chủ ngữ chính", "Anna là người được giới thiệu, đứng đầu câu để người nghe biết ngay nhân vật chính. Phần còn lại của câu giải thích Anna là ai trong số những cô gái được nhắc tới."],
     ["is", "động từ nối chính", "Is nối Anna với cụm danh từ the girl phía sau, khẳng định hai cách gọi này chỉ cùng một người."],
     ["the girl", "bổ ngữ, danh từ được bổ nghĩa", "The girl là danh từ mà mệnh đề quan hệ sắp bổ nghĩa, mạo từ the cho thấy đây là một cô gái cụ thể đã được xác định bằng thông tin phía sau."],
     ["whose father", "đại từ quan hệ sở hữu + danh từ", "Whose thay cho her và chỉ sự sở hữu, father là danh từ bắt buộc đi kèm sau whose. Cụm whose father làm chủ ngữ của mệnh đề quan hệ, nghĩa là bố của cô gái ấy."],
     ["is a teacher.", "động từ + bổ ngữ của mệnh đề quan hệ", "Is chia số ít theo father, a teacher cho biết nghề nghiệp của người bố. Thông tin này là dấu hiệu nhận diện giúp phân biệt Anna với các cô gái khác."]
    ]
   }
  ]
 },
 25: {
  fn: "So sánh giúp diễn tả hai đối tượng bằng nhau, hơn kém nhau hoặc một đối tượng nổi bật nhất trong một nhóm. Ba dạng chính là so sánh bằng as...as, so sánh hơn với -er hoặc more kèm than, và so sánh nhất với the -est hoặc the most. Chọn đúng dạng theo tính từ ngắn hay dài, nhớ các trường hợp bất quy tắc và dùng đúng từ đi kèm than, as, the là nền tảng của toàn bộ unit này.",
  parts: [
   ["So sánh bằng: as + adj/adv + as", "Dùng để nói hai đối tượng bằng nhau về một tính chất, với tính từ hoặc trạng từ nguyên thể nằm giữa hai chữ as, ví dụ David runs as fast as Tom. Phủ định not as/so...as nghĩa là không bằng, ví dụ This bag is not as expensive as that one. Có thể thêm just, twice, half phía trước để chỉ mức độ như twice as big as nghĩa là lớn gấp đôi."],
   ["So sánh hơn tính từ ngắn: adj-er + than", "Tính từ một âm tiết và một số tính từ hai âm tiết tận cùng -y, -le, -er, -ow thêm -er, như taller, bigger gấp đôi phụ âm cuối, happier đổi y thành i. Sau dạng hơn luôn dùng than để giới thiệu đối tượng bị so sánh. Thêm much, far, a lot trước dạng hơn để nhấn mạnh chênh lệch lớn, a little hoặc a bit cho chênh lệch nhỏ."],
   ["So sánh hơn tính từ dài: more + adj + than", "Tính từ hai âm tiết trở lên ngoài các trường hợp trên dùng more đặt trước tính từ nguyên thể, như more beautiful, more careful, và trạng từ tận cùng -ly cũng theo mẫu này như more fluently. Không bao giờ dùng đồng thời cả more và -er cho cùng một tính từ. Một số tính từ như quiet, clever, narrow dùng được cả hai dạng mà nghĩa không đổi."],
   ["So sánh nhất: the adj-est / the most + adj", "Dùng khi một đối tượng nổi bật nhất trong nhóm từ ba đối tượng trở lên, với the bắt buộc đứng trước dạng nhất và không dùng than phía sau. Phạm vi so sánh thường nêu bằng in + nơi chốn, of + nhóm người hoặc mệnh đề quan hệ, ví dụ the tallest student in the class. Tính từ ngắn thêm -est, tính từ dài dùng the most, quy tắc đổi y thành i và gấp đôi phụ âm giống so sánh hơn."],
   ["Bất quy tắc: good, bad, far, many/much, little", "Good và well thành better, the best; bad và badly thành worse, the worst; far thành farther/further, the farthest/furthest, trong đó farther thiên về khoảng cách vật lý còn further thiên về mức độ trừu tượng. Many và much thành more, the most; little thành less, the least. Các dạng này phải học thuộc vì không suy ra được bằng quy tắc thêm -er hay more."],
   ["less...than, the same as, different from, similar to", "Less + tính từ + than diễn tả kém hơn, trang trọng hơn và ít dùng trong văn nói hơn not as...as. The same as nghĩa là giống hệt, different from nghĩa là khác với, similar to nghĩa là tương tự, mỗi cụm đi với giới từ cố định riêng. Lỗi hay gặp là viết different than trong văn chuẩn hoặc same with thay vì same as."]
  ],
  apply: [
   "Bước 1: Đếm số đối tượng và xác định quan hệ: hai đối tượng bằng nhau dùng as...as, hai đối tượng hơn kém dùng dạng hơn + than, một đối tượng nổi bật nhất trong nhóm dùng the + dạng nhất.",
   "Bước 2: Kiểm tra tính từ thuộc nhóm ngắn, dài hay bất quy tắc: một âm tiết thêm -er/-est, tính từ dài dùng more/the most, còn good, bad, far, many, much, little tra dạng bất quy tắc đã học thuộc.",
   "Bước 3: Viết đúng từ đi kèm bắt buộc của từng dạng: as thứ hai khép so sánh bằng, than giới thiệu đối tượng bị so sánh ở dạng hơn, the đứng trước dạng nhất và phạm vi in/of phía sau nếu cần làm rõ nhóm so sánh.",
   "Bước 4: Rà soát lỗi kép và lỗi thiếu: không dùng more + adj-er cùng lúc, không quên than sau dạng hơn, không quên the trước dạng nhất, và kiểm tra chính tả gấp đôi phụ âm hay đổi y thành i ở tính từ ngắn."
  ],
  analysis: [
   {
    en: "Lan speaks English more fluently than Minh.",
    vi: "Lan nói tiếng Anh lưu loát hơn Minh.",
    why: "So sánh hơn với more được dùng vì fluently là trạng từ dài tận cùng -ly bổ nghĩa cho cách Lan nói, không phải tính từ mô tả bản thân Lan. Nếu nói Lan is more fluent than Minh, câu chuyển sang so sánh tính chất của con người và mất trọng tâm vào hành động nói. Than Minh chốt đối tượng bị so sánh, thiếu than câu sẽ không rõ Lan lưu loát hơn ai.",
    seg: [
     ["Lan", "chủ ngữ, đối tượng được so sánh", "Lan là người được đặt lên bàn cân và được khẳng định là vượt trội hơn trong câu này. Vị trí đầu câu cho thấy mọi thông tin phía sau đều nói về Lan."],
     ["speaks English", "động từ + tân ngữ", "Speaks là hành động được so sánh về cách thực hiện, English là ngôn ngữ được nói. Vì so sánh cách nói nên phía sau phải là trạng từ chứ không phải tính từ."],
     ["more fluently", "so sánh hơn của trạng từ dài", "Fluently tận cùng -ly nên dùng more đặt phía trước thay vì thêm -er, tạo thành more fluently nghĩa là lưu loát hơn. Đây là phần mang ý hơn kém chính của câu."],
     ["than Minh.", "than + đối tượng bị so sánh", "Than là từ bắt buộc của so sánh hơn, giới thiệu Minh là mốc để đo mức lưu loát của Lan. Động từ speaks của Minh được lược bỏ vì đã rõ từ vế trước."]
    ]
   },
   {
    en: "David is the tallest student in the class.",
    vi: "David là học sinh cao nhất lớp.",
    why: "So sánh nhất được dùng vì David được so với toàn bộ học sinh trong lớp chứ không chỉ với một người, và kết luận là David đứng đầu về chiều cao. Nếu nói David is taller than the class thì sai cả ngữ pháp lẫn logic vì không so một người với cả tập thể bằng than như vậy. Cụm in the class giới hạn phạm vi, vì David cao nhất lớp chưa chắc đã cao nhất trường.",
    seg: [
     ["David", "chủ ngữ, đối tượng nổi bật nhất", "David là người được khẳng định đứng đầu nhóm về chiều cao. Câu xoay quanh việc xếp hạng David chứ không so sánh David với riêng một bạn nào."],
     ["is", "động từ nối", "Is nối David với cụm danh từ phía sau và chia số ít theo David. Sau be trong câu so sánh nhất thường là the + dạng nhất."],
     ["the tallest", "the + so sánh nhất tính từ ngắn", "Tall là tính từ một âm tiết nên thêm -est thành tallest, và the bắt buộc đứng trước để chỉ người duy nhất cao nhất. Thiếu the câu sẽ sai chuẩn ngữ pháp của so sánh nhất."],
     ["student", "danh từ được bổ nghĩa", "Student cho biết David được xếp hạng trong vai trò học sinh, đồng thời là danh từ mà tallest bổ nghĩa trực tiếp."],
     ["in the class.", "cụm giới từ chỉ phạm vi so sánh", "In the class xác định nhóm dùng để so sánh là lớp học, dùng in cho nơi chốn và tập thể trong không gian. Phạm vi này giúp khẳng định cao nhất trở nên chính xác và không nói quá."]
    ]
   }
  ]
 },
 26: {
  fn: "So sánh kép diễn tả hai sự thay đổi diễn ra song song theo kiểu càng tăng ở vế này thì càng tăng ở vế kia, hoặc một mức độ tăng dần theo thời gian theo kiểu ngày càng. Đây là cấu trúc nâng cao giúp câu văn giàu hình ảnh, thể hiện rõ quan hệ nhân quả và mức độ mà so sánh thường không diễn tả được. Hai mẫu cốt lõi là the cộng so sánh hơn ở cả hai vế và dạng lặp -er and -er hoặc more and more cộng tính từ dài.",
  parts: [
   ["The + so sánh hơn + S + V, the + so sánh hơn + S + V", "Mẫu càng... càng... với tính từ hoặc trạng từ ở dạng hơn đứng ngay sau the ở cả hai vế, ví dụ The harder David studies, the better his results are. Vế đầu nêu điều kiện thay đổi, vế sau nêu kết quả thay đổi theo cùng chiều hoặc ngược chiều. Cả hai vế đều bắt đầu bằng the + dạng hơn và tuyệt đối không dùng than hay so sánh nhất trong mẫu này."],
   ["The more/less + danh từ, the more + S + V", "Khi so sánh lượng danh từ dùng the more hoặc the less cộng danh từ, như the more books Lan reads, the more knowledge she gains. Khi nhấn mạnh hành động dùng the more + chủ ngữ + động từ, như the more Anna practices speaking, the more confident she feels. Less đi với danh từ không đếm được, fewer đi với danh từ đếm được số nhiều, và dạng rút gọn The more, the merrier bỏ động từ khi ngữ cảnh đã rõ."],
   ["Ngày càng với tính từ ngắn: adj-er and adj-er", "Tính từ ngắn lặp lại dạng hơn nối bằng and để diễn tả mức độ tăng dần theo thời gian, như hotter and hotter, bigger and bigger, taller and taller. Mẫu này thường đi với động từ get, become, grow và hàm ý sự thay đổi vẫn đang tiếp diễn. Không thêm more vào trước dạng -er, không viết more hotter and hotter."],
   ["Ngày càng với tính từ dài: more and more + adj", "Tính từ dài dùng more and more đặt trước tính từ nguyên thể, như more and more beautiful, more and more difficult. Với danh từ, more and more + danh từ chỉ số lượng tăng dần, ví dụ more and more people use smartphones. Ngược lại less and less diễn tả mức độ hoặc số lượng giảm dần theo thời gian."],
   ["Gấp bội và mức độ chênh lệch", "Twice as...as, three times as...as diễn tả gấp hai, gấp ba lần, half as...as là bằng một nửa, đều xây trên khung so sánh bằng as...as. Much, far, a lot + so sánh hơn nhấn mạnh chênh lệch lớn, a little hoặc a bit + so sánh hơn chỉ chênh lệch nhỏ. Các cụm này giúp so sánh có con số và mức độ cụ thể thay vì chỉ nói hơn chung chung."],
   ["Viết lại câu với the...the...", "Khi viết lại câu gốc dạng As Lan got older, she became wiser thành The older Lan got, the wiser she became, phải xác định đúng hai yếu tố thay đổi song song và đổi cả hai sang dạng hơn. Lỗi thường gặp là giữ lại than, quên the ở vế thứ hai, dùng so sánh nhất hoặc đảo ngược quan hệ nhân quả giữa hai vế. Kiểm tra bằng cách dịch ngược càng... càng... xem có khớp nghĩa gốc không."]
  ],
  apply: [
   "Bước 1: Xác định quan hệ cần diễn tả: hai yếu tố cùng thay đổi theo nhau thì chọn mẫu the...the..., một mức độ tăng dần theo thời gian thì chọn -er and -er hoặc more and more tùy độ dài tính từ.",
   "Bước 2: Với mẫu the...the..., viết vế điều kiện trước theo khung the + dạng hơn + S + V, đưa tính từ, trạng từ hoặc danh từ cần so sánh lên ngay sau the và bỏ than nếu câu gốc có than.",
   "Bước 3: Viết vế kết quả theo cùng khung the + dạng hơn + S + V, đảm bảo chiều thay đổi khớp logic: điều kiện tăng thì kết quả tăng hay giảm phải đúng với ý muốn nói, và không quên the ở đầu vế thứ hai.",
   "Bước 4: Kiểm tra dạng hơn của từng tính từ ngắn hay dài, bất quy tắc như good thành better, bad thành worse, và đọc lại câu dịch thử càng... càng... hoặc ngày càng... để chắc chắn không dùng nhầm so sánh nhất."
  ],
  analysis: [
   {
    en: "The harder David studies, the better his results are.",
    vi: "David càng học chăm, kết quả của cậu ấy càng tốt.",
    why: "Mẫu the cộng so sánh hơn ở cả hai vế được dùng vì câu muốn nhấn mạnh quan hệ tỉ lệ thuận: mức chăm chỉ tăng bao nhiêu thì kết quả tốt lên bấy nhiêu, chứ không chỉ nói David học chăm hơn một ai đó. Nếu nói If David studies harder, his results will be better, câu điều kiện cũng đúng nhưng chỉ nêu một mốc duy nhất, mất cảm giác thay đổi liên tục từng nấc. Better là dạng bất quy tắc của good nên không thể viết the gooder hay the more good.",
    seg: [
     ["The harder", "the + so sánh hơn của trạng từ hard, mở đầu vế điều kiện", "The harder đặt mức độ chăm chỉ lên đầu câu để làm trục thay đổi thứ nhất, harder là dạng hơn của hard. The ở đây không phải mạo từ chỉ vật cụ thể mà là một phần cố định của mẫu càng... càng...."],
     ["David studies,", "chủ ngữ + động từ của vế điều kiện", "David studies cho biết ai làm hành động và hành động gì gắn với mức harder phía trước, theo trật tự the + dạng hơn + S + V. Dấu phẩy ngăn vế điều kiện với vế kết quả."],
     ["the better", "the + so sánh hơn bất quy tắc, mở đầu vế kết quả", "The better là trục thay đổi thứ hai, better là dạng hơn bất quy tắc của good bổ nghĩa cho results. The thứ hai bắt buộc phải có, thiếu nó mẫu so sánh kép sẽ sụp đổ."],
     ["his results are.", "chủ ngữ + động từ của vế kết quả", "His results là kết quả học tập của David, are chia số nhiều theo results và đứng cuối vế theo trật tự đảo đặc trưng của mẫu này. Vị trí are ở cuối cho thấy tính từ better đã được đưa lên đầu vế."]
    ]
   },
   {
    en: "English is becoming more and more important.",
    vi: "Tiếng Anh ngày càng trở nên quan trọng hơn.",
    why: "More and more + tính từ dài được dùng để diễn tả tầm quan trọng của tiếng Anh tăng dần theo thời gian và vẫn đang tiếp diễn, không so với một ngôn ngữ cụ thể nào. Nếu nói English is more important than before, câu chỉ so hai mốc trước và sau, kém sinh động hơn cảm giác tăng đều từng năm của more and more. Important là tính từ dài nên không thể viết importanter and importanter.",
    seg: [
     ["English", "chủ ngữ", "English là đối tượng đang thay đổi mức độ quan trọng, đứng đầu câu làm trung tâm của nhận định. Không có mạo từ vì English ở đây chỉ ngôn ngữ nói chung."],
     ["is becoming", "động từ chỉ quá trình thay đổi", "Is becoming ở hiện tại tiếp diễn nhấn mạnh quá trình đang diễn ra, hợp với ý ngày càng hơn là một trạng thái cố định như is. Become cũng là động từ thường đi kèm mẫu ngày càng cùng với get và grow."],
     ["more and more", "cụm lặp chỉ mức độ tăng dần", "More and more đặt trước tính từ dài để tạo nghĩa ngày càng, sự lặp lại của more gợi hình ảnh mức độ nhích lên từng bước. Đây là dấu hiệu nhận biết chính của mẫu so sánh kép tăng dần."],
     ["important.", "tính từ dài được bổ nghĩa", "Important là tính chất đang tăng lên, giữ nguyên dạng gốc sau more and more vì phần so sánh đã do more đảm nhận. Thêm -er vào important sẽ sai quy tắc tính từ dài."]
    ]
   }
  ]
 },
 27: {
  fn: "Giả định thức diễn tả điều ước, đề nghị, yêu cầu và tình huống trái với thực tế, dùng động từ nguyên thể không chia hoặc lùi thì để đánh dấu tính không thật của nội dung. Unit này gồm suggest/recommend that + S + V nguyên thể, wish lùi thì, If I were, It's time + quá khứ đơn và các mẫu trang trọng như It is essential that. Điểm chung cần nhớ là hình thức động từ trông như quá khứ nhưng ý nghĩa thường nói về hiện tại không có thật hoặc mong muốn chưa thành hiện thực.",
  parts: [
   ["suggest/recommend/insist/demand that + S + V nguyên thể", "Sau các động từ đề nghị, yêu cầu mạnh như suggest, recommend, insist, demand, propose, require cộng that, động từ trong mệnh đề that dùng nguyên thể không chia cho mọi ngôi, kể cả he/she/it, ví dụ Anna suggested that David go home early. Phủ định dùng not + V nguyên thể như insisted that Anna not pay. Tiếng Anh Anh có thể thêm should thành suggested that David should go mà nghĩa không đổi."],
   ["It is essential/important/necessary that + S + V", "Cấu trúc It is + tính từ chỉ sự cần thiết + that + chủ ngữ + động từ nguyên thể dùng trong văn trang trọng, quy định và lời khuyên mạnh, ví dụ It is essential that everyone be on time. Be giữ nguyên thể be cho mọi ngôi là dấu hiệu rõ nhất của giả định thức ở mẫu này. Phân biệt với It is important for someone to V là mẫu thông thường không mang sắc thái quy định."],
   ["wish + quá khứ đơn cho điều ước hiện tại", "Wish + chủ ngữ + quá khứ đơn diễn tả ước điều trái với hiện tại, ví dụ I wish I were taller khi thực tế tôi không cao, Lan wishes she had more free time khi thực tế cô ấy ít thời gian rảnh. Đây là lùi thì một bậc để đánh dấu tính không thật giống điều kiện loại 2, và be dùng were cho mọi ngôi. Không dùng wish + will cho điều ước về chính mình ở hiện tại."],
   ["wish + had + V3 và wish + would + V", "Wish + quá khứ hoàn thành ước điều trái với quá khứ kèm tiếc nuối, ví dụ Anna wishes she had studied harder. Wish + would + V ước người khác thay đổi hành vi trong tương lai hoặc phàn nàn nhẹ, ví dụ I wish Tom would stop making noise, thường không dùng cho chính người nói. If only mạnh hơn wish và thường đứng độc lập như một câu cảm thán giá như."],
   ["If I were you, had better, would rather", "If I were you, I would + V là mẫu khuyên lịch sự kinh điển, were dùng cho mọi ngôi vì người nói không thể thật sự là người nghe. Had better + V nguyên thể khuyên mạnh kèm hàm ý hậu quả nếu không làm, phủ định là had better not + V. Would rather + V nguyên thể chỉ sở thích của chính mình, còn would rather + S + quá khứ đơn chỉ muốn người khác làm gì."],
   ["It's time + S + quá khứ đơn và as if/as though", "It's time + chủ ngữ + quá khứ đơn nghĩa là đã đến lúc ai đó phải làm gì kèm hàm ý lẽ ra đã làm rồi, ví dụ It's time we went home, khác It's time to V chỉ thông báo đến giờ. It's high time nhấn mạnh đã quá lúc. As if/as though + quá khứ đơn diễn tả trông như thể điều không thật ở hiện tại, cộng quá khứ hoàn thành cho điều không thật ở quá khứ như looks as though she had not slept."]
  ],
  apply: [
   "Bước 1: Xác định ý định thuộc nhóm nào: đề nghị hoặc yêu cầu trang trọng thì chọn suggest/insist/It is essential that, điều ước trái thực tế thì chọn wish, lời khuyên đặt mình vào vị trí người nghe thì chọn If I were you, nhắc đã đến lúc thì chọn It's time.",
   "Bước 2: Với mẫu that giả định, viết chủ ngữ của mệnh đề that rồi đặt động từ nguyên thể không chia ngay sau, kể cả khi chủ ngữ là he/she/it, và đặt not ngay trước động từ nếu phủ định.",
   "Bước 3: Với wish và It's time, lùi thì một bậc so với thực tế: ước hiện tại dùng quá khứ đơn với were cho be, tiếc nuối quá khứ dùng had + V3, ước người khác thay đổi dùng would + V.",
   "Bước 4: Kiểm tra các dấu hiệu dễ sai: không thêm -s vào động từ sau that giả định, không dùng was thay were trong I wish I were và If I were you ở văn chuẩn, không dùng wish + will cho chính mình, và phân biệt It's time we went với It's time to go."
  ],
  analysis: [
   {
    en: "Anna suggested that David go home early.",
    vi: "Anna đề nghị David về nhà sớm.",
    why: "Giả định thức sau suggested that được dùng vì Anna đang đưa ra đề nghị về việc David nên làm, không phải khẳng định một sự thật là David về nhà sớm. Động từ go không chia thành goes dù chủ ngữ là David chính là dấu hiệu của mẫu đề nghị trang trọng này. Trong giao tiếp thân mật người ta cũng nói Anna suggested going home early hoặc Anna told David to go home early, nhưng mẫu that làm rõ người thực hiện là David và giữ sắc thái đề nghị lịch sự.",
    seg: [
     ["Anna suggested", "chủ ngữ + động từ đề nghị", "Anna là người đưa ra đề nghị và suggested thuộc nhóm động từ kích hoạt giả định thức trong mệnh đề that phía sau. Suggested ở quá khứ chỉ thời điểm đề nghị được đưa ra, không quyết định dạng của động từ trong mệnh đề that."],
     ["that", "từ nối mệnh đề giả định", "That mở đầu nội dung đề nghị và báo hiệu động từ phía sau sẽ ở dạng nguyên thể không chia. Trong văn nói that có thể lược bỏ nhưng giữ lại giúp câu rõ ràng và trang trọng hơn."],
     ["David", "chủ ngữ của mệnh đề that", "David là người được đề nghị thực hiện hành động, khác với Anna là người đề nghị. Chủ ngữ riêng này là lý do mẫu that hữu ích hơn suggested + V-ing khi người làm không phải người nói."],
     ["go", "động từ nguyên thể giả định", "Go giữ nguyên mẫu không thêm -es dù chủ ngữ David là ngôi thứ ba số ít, đây là điểm ngữ pháp cốt lõi của câu. Viết goes sẽ biến câu thành khẳng định sự thật và sai mẫu giả định thức."],
     ["home early.", "trạng từ nơi chốn và thời gian", "Home cho biết đích đến của go mà không cần giới từ to, early cho biết về sớm hơn thường lệ. Hai trạng từ này làm rõ nội dung đề nghị của Anna."]
    ]
   },
   {
    en: "I wish I were taller.",
    vi: "Tôi ước mình cao hơn.",
    why: "Wish + quá khứ đơn được dùng vì thực tế hiện tại người nói không cao như mong muốn, và were là cách lùi thì để đánh dấu điều ước không có thật. Nếu nói I hope I am taller, câu trở nên vô lý vì chiều cao hiện tại là sự thật đã biết, hope chỉ dùng cho điều tương lai chưa rõ kết quả. Were thay cho was là dạng chuẩn trong điều ước và giả định, đặc biệt trong bài thi và văn viết cẩn thận.",
    seg: [
     ["I wish", "chủ ngữ + động từ ước", "I là người có điều ước và wish báo hiệu nội dung phía sau trái với thực tế hiện tại. Wish ở hiện tại đơn vì cảm xúc ước đang diễn ra bây giờ."],
     ["I", "chủ ngữ của mệnh đề ước", "I thứ hai chỉ chính người nói trong tình huống tưởng tượng, cho thấy điều ước hướng về bản thân. Lặp lại chủ ngữ là bắt buộc vì wish cần một mệnh đề đầy đủ phía sau."],
     ["were", "be lùi thì giả định", "Were là dạng giả định của be dùng cho mọi ngôi, đánh dấu chiều cao mong muốn không phải sự thật. Đây là thành phần quan trọng nhất phân biệt câu ước với câu khẳng định I am taller."],
     ["taller.", "so sánh hơn của tall", "Taller cho biết mức chiều cao mong muốn cao hơn hiện tại, không nêu con số cụ thể. Dạng hơn này hợp với wish vì người nói luôn so sánh thực tế với hình ảnh lý tưởng trong đầu."]
    ]
   }
  ]
 },
 28: {
  fn: "Câu giao tiếp thường gặp là những mẫu câu cố định dùng hằng ngày để chào hỏi, cảm ơn, xin lỗi, đề nghị, mời và bày tỏ ý kiến một cách lịch sự, tự nhiên. Học theo chức năng giao tiếp và mức độ trang trọng giúp bạn phản xạ nhanh thay vì dịch từng chữ từ tiếng Việt, vốn dễ tạo ra câu đúng ngữ pháp nhưng nghe cứng hoặc thiếu lịch sự. Mỗi mẫu câu thường đi kèm một cách đáp lại quen thuộc, học theo cặp hỏi đáp sẽ giúp cuộc hội thoại không bị đứt quãng.",
  parts: [
   ["Chào hỏi và giới thiệu", "Chào trang trọng dùng Good morning/afternoon/evening và How do you do khi mới gặp lần đầu, thân mật dùng Hi, Hello, How are you, How is it going. Đáp lại quen thuộc là I am fine, thanks. And you hoặc Pretty well, thanks. Giới thiệu bản thân dùng My name is..., I am from..., và Nice to meet you khi mới làm quen, đáp lại là Nice to meet you too."],
   ["Cảm ơn và đáp lại lời cảm ơn", "Thank you very much, Thanks a lot, I really appreciate it thể hiện mức độ cảm ơn tăng dần, trang trọng hơn là I am grateful for your help, và for + danh từ/V-ing nêu rõ lý do cảm ơn. Đáp lại dùng You are welcome, No problem, My pleasure, Don't mention it tùy mức thân mật. Khi được khen, đáp Thank you, that is very kind of you thay vì phủ nhận thẳng."],
   ["Xin lỗi, excuse me và đáp lại lời xin lỗi", "Sorry dùng thân mật, I am sorry for + V-ing/danh từ nêu lỗi cụ thể, I apologize for... trang trọng dùng trong thư từ và công việc. Excuse me dùng để gây chú ý, xin phép đi qua hoặc khi chưa nghe rõ, Pardon dùng khi nhờ nhắc lại. Đáp lại lời xin lỗi bằng That's all right, Never mind, No problem để cho thấy không sao và giữ không khí thân thiện."],
   ["Đề nghị, yêu cầu và xin phép lịch sự", "Could you... please yêu cầu lịch sự hơn Can you, Would you mind + V-ing hỏi xem người kia có phiền không, May I... xin phép trang trọng. Đề nghị giúp dùng Shall I..., Let me help you, mời dùng Would you like... Đồng ý đáp Sure, Of course, Certainly, từ chối lịch sự đáp I am afraid I can't kèm lý do ngắn để không gây cụt hứng."],
   ["Nêu ý kiến, đồng ý và không đồng ý", "Nêu ý kiến dùng I think..., In my opinion..., As far as I know... để cho thấy đây là quan điểm cá nhân. Đồng ý dùng I agree, That's right, Exactly, còn không đồng ý lịch sự dùng I see your point, but... hoặc I am not sure about that trước khi nêu ý khác. Tránh nói thẳng You are wrong vì dễ gây đối đầu, thay bằng cách đưa bằng chứng hoặc góc nhìn khác."],
   ["Mời, hẹn và chào tạm biệt", "Mời dùng Would you like to...?, How about + V-ing?, Shall we...?, nhận lời đáp I would love to, Sounds great, từ chối khéo đáp I would love to, but... kèm lý do. Hẹn gặp dùng See you tomorrow, Let's meet at... kèm giờ và nơi cụ thể. Tạm biệt dùng Goodbye trang trọng, See you later thân mật, Take care và Have a nice weekend để chúc tốt lành khi chia tay."]
  ],
  apply: [
   "Bước 1: Xác định chức năng giao tiếp cần dùng trong tình huống: chào hỏi, cảm ơn, xin lỗi, yêu cầu, mời, nêu ý kiến hay tạm biệt, thay vì dịch nguyên câu tiếng Việt trong đầu.",
   "Bước 2: Chọn mức độ trang trọng theo người đối diện: bạn bè dùng Hi, Thanks, Can you, người lớn tuổi, khách hàng hoặc cấp trên dùng Good morning, Thank you very much, Could you, May I.",
   "Bước 3: Lắp thông tin cụ thể vào mẫu câu cố định: thêm for + lý do sau sorry/thank you, thêm please cuối yêu cầu, thêm giờ và địa điểm khi hẹn, và giữ nguyên trật tự của mẫu thay vì tự chế cấu trúc mới.",
   "Bước 4: Chuẩn bị sẵn câu đáp lại theo cặp quen thuộc như You are welcome sau lời cảm ơn, That's all right sau lời xin lỗi, Sounds great sau lời mời, để cuộc hội thoại tiếp diễn tự nhiên không bị khựng."
  ],
  analysis: [
   {
    en: "Could you help me, please?",
    vi: "Bạn có thể giúp tôi được không?",
    why: "Mẫu Could you kèm please được dùng để nhờ giúp đỡ một cách lịch sự, cho người nghe cảm giác được tôn trọng và có quyền từ chối nếu bận. Nếu nói Help me, câu trở thành mệnh lệnh thẳng, chỉ hợp trong tình huống khẩn cấp hoặc với người rất thân, dễ gây khó chịu với người lạ và đồng nghiệp. Could lịch sự hơn Can you vì nó đặt yêu cầu ở dạng giả định nhẹ nhàng thay vì hỏi thẳng khả năng.",
    seg: [
     ["Could you", "động từ khuyết thiếu lịch sự + chủ ngữ", "Could mở đầu câu hỏi yêu cầu ở mức lịch sự cao, you chỉ người được nhờ. Đảo Could lên trước you tạo dạng câu hỏi, nhưng mục đích thật không phải hỏi khả năng mà là nhờ vả."],
     ["help me,", "động từ nguyên mẫu + tân ngữ", "Help giữ nguyên mẫu sau could và me là người nhận sự giúp đỡ. Cụm này nêu rõ việc cần nhờ, trong thực tế thường nói cụ thể hơn như help me carry this bag."],
     ["please?", "từ lịch sự cuối câu", "Please làm mềm yêu cầu và là dấu hiệu lịch sự gần như bắt buộc khi nhờ người không thân. Dấu hỏi cho thấy người nói chờ câu trả lời đồng ý hoặc từ chối, không ra lệnh."]
    ]
   },
   {
    en: "Would you like some tea, Lan?",
    vi: "Lan có muốn uống một ít trà không?",
    why: "Mẫu Would you like là mẫu mời chuẩn mực vì nó hỏi ý muốn của khách một cách nhẹ nhàng, để Lan tự do nhận hoặc từ chối mà không thấy bị ép. Nếu nói Do you want some tea, câu vẫn đúng nhưng nghe thẳng và thân mật hơn, hợp với bạn bè gần gũi hơn là khi tiếp khách. Some dùng trong lời mời mang ý mời chào tích cực, khác any thường dùng trong câu hỏi trung tính hoặc phủ định.",
    seg: [
     ["Would you like", "mẫu mời lịch sự cố định", "Would you like hỏi về ý muốn trong tình huống giả định lịch sự, luôn đi với danh từ hoặc to + động từ phía sau. Đây là cụm phải học thuộc nguyên khối, không thay would bằng will."],
     ["some tea,", "danh từ không đếm được được mời", "Some tea là lượng trà không xác định được mời, some trong lời mời thể hiện người mời mong khách nhận lời. Tea không đếm được nên không thêm -s và không dùng a tea trong mẫu này."],
     ["Lan?", "từ gọi tên người được mời", "Tên Lan ở cuối câu cho biết lời mời hướng tới ai khi có nhiều người, đồng thời tạo cảm giác thân thiện. Dấu hỏi chờ Lan đáp Yes, please hoặc No, thank you theo cặp đáp quen thuộc."]
    ]
   }
  ]
 },
 29: {
  fn: "Tình huống giao tiếp là vận dụng mẫu câu vào bối cảnh thực tế như mua sắm, nhà hàng, khách sạn, hỏi đường, sân bay và bệnh viện, nơi mỗi nơi có từ vựng và mẫu câu đặc thù riêng. Học theo cặp hỏi đáp của khách và nhân viên phục vụ giúp bạn vừa nói được nhu cầu của mình vừa nghe hiểu được câu trả lời thường gặp. Chuẩn bị trước các mẫu câu cốt lõi của từng tình huống giúp bạn tự tin xử lý việc thật mà không phải dịch từng chữ trong lúc đang vội.",
  parts: [
   ["Mua sắm: giá, size, thử đồ, thanh toán", "Hỏi giá dùng How much is this?, hỏi size hoặc màu khác dùng Do you have this in a larger size/blue?, thử đồ dùng Can I try it on? và nghe đáp Fitting rooms are over there. Hỏi giảm giá dùng Is there a discount?, quyết định mua nói I will take it, thanh toán hỏi Can I pay by card? Mẫu I will take it cho thấy quyết định dứt khoát, khác I will think about it là để suy nghĩ thêm."],
   ["Nhà hàng và quán cà phê: đặt bàn, gọi món, tính tiền", "Đặt bàn dùng I would like to book a table for two, gọi món dùng I would like... hoặc Can I have the menu, please?, hỏi gợi ý dùng What do you recommend? Yêu cầu đặc biệt nói without sugar, less spicy, no ice đặt ngay sau tên món. Tính tiền dùng Can I have the bill, please? và nhân viên thường đáp Certainly, here you are hoặc hỏi Cash or card?"],
   ["Khách sạn và lưu trú: đặt phòng, nhận phòng, trả phòng", "Đặt phòng dùng I would like a single/double room for two nights, nhận phòng nói I have a reservation under the name David để nhân viên tra đúng tên đặt. Hỏi tiện ích dùng Is breakfast included?, Does the room have Wi-Fi?, What time is check-out? Trả phòng nói I would like to check out, yêu cầu thêm dùng Could I have an extra towel, please?"],
   ["Hỏi đường và giao thông", "Hỏi đường lịch sự mở đầu bằng Excuse me, how can I get to the station? và hỏi xa gần bằng Is it far from here? Nghe chỉ đường cần nắm Go straight, turn left/right at the corner, it is on your left, next to the bank, opposite the park. Mua vé dùng A return ticket to Kyoto, please cho vé khứ hồi, a single ticket cho vé một chiều, và hỏi Which platform does the train leave from? để biết sân ga."],
   ["Sân bay, du lịch và khẩn cấp", "Ở sân bay hỏi Where is the check-in desk?, thông báo My flight is delayed/cancelled, trả lời hải quan I am here on holiday hoặc for work kèm thời gian lưu trú. Tình huống khẩn cấp dùng Help!, Call an ambulance/the police, I have lost my passport, I need a doctor, I have a fever. Các câu khẩn cấp nên ngắn, rõ và nói chậm để người nghe hành động ngay."],
   ["Điện thoại, công việc và hẹn gặp", "Nghe điện thoại giới thiệu Hello, this is David speaking, xin gặp người dùng May I speak to Lan, please?, để lại lời nhắn hỏi Could you take a message? Hẹn gặp hỏi Are you free on Friday?, đề xuất How about meeting at three?, dời hẹn nói I am afraid I have to reschedule kèm lời xin lỗi và thời gian thay thế. Mẫu I am afraid ở đây nghĩa là rất tiếc phải nói, không phải sợ hãi."]
  ],
  apply: [
   "Bước 1: Xác định tình huống và vai của mình trước khi nói: đang là khách mua hàng, khách nhà hàng, khách sạn, người hỏi đường hay người gọi điện, để chọn đúng nhóm mẫu câu và từ vựng của nơi đó.",
   "Bước 2: Mở đầu lịch sự bằng Excuse me hoặc lời chào phù hợp thời gian, rồi nêu nhu cầu bằng mẫu cốt lõi như I would like..., Can I have...?, How much is...?, How can I get to...? thay vì nói từng từ rời rạc.",
   "Bước 3: Thêm chi tiết cụ thể vào mẫu câu: số người, số đêm, size, màu, giờ hẹn, địa điểm, yêu cầu đặc biệt như without sugar, để nhân viên xử lý đúng ngay lần đầu.",
   "Bước 4: Lắng nghe câu đáp quen thuộc của nhân viên như Certainly, Here you are, Cash or card, Fitting rooms are over there, và đáp lại bằng Thank you hoặc câu xác nhận ngắn để khép lại giao dịch lịch sự."
  ],
  analysis: [
   {
    en: "I would like to book a table for two.",
    vi: "Tôi muốn đặt một bàn cho hai người.",
    why: "Mẫu I would like to cộng động từ là mẫu nêu nhu cầu lịch sự chuẩn trong nhà hàng, khách sạn và mua sắm vì nó mềm hơn I want rất nhiều. Nếu nói I want to book a table, nhân viên vẫn hiểu nhưng cảm giác như ra lệnh, đặc biệt thiếu lịch sự trong văn hóa phục vụ phương Tây. For two cho biết số khách để nhà hàng xếp bàn đúng kích thước, thiếu chi tiết này nhân viên sẽ phải hỏi lại.",
    seg: [
     ["I would like", "mẫu nêu nhu cầu lịch sự", "I would like nghĩa là tôi muốn một cách lịch sự, would làm mềm ý muốn so với want thẳng thừng. Đây là cụm mở đầu dùng được ở nhà hàng, khách sạn, cửa hàng và sân bay."],
     ["to book", "to + động từ nguyên mẫu chỉ việc cần làm", "To book là hành động đặt trước, đi sau would like theo mẫu would like to + V. Book ở đây nghĩa là đặt chỗ, không phải cuốn sách."],
     ["a table", "tân ngữ của book", "A table là bàn cần đặt, mạo từ a cho thấy một bàn bất kỳ phù hợp chứ không phải bàn cụ thể đã biết. Trong nhà hàng table vừa là cái bàn vừa chỉ chỗ ngồi cho cả nhóm khách."],
     ["for two.", "cụm giới từ chỉ số người", "For two rút gọn của for two people, cho biết bàn dành cho hai khách. Chi tiết số người là thông tin nhân viên cần nhất khi xếp bàn nên đặt ở cuối câu cho dễ nghe."]
    ]
   },
   {
    en: "Excuse me, how can I get to the station?",
    vi: "Xin lỗi, làm sao tôi đến được ga?",
    why: "Mẫu hỏi đường này mở đầu bằng Excuse me để gây chú ý lịch sự với người lạ, rồi hỏi cách đi bằng how can I get to cộng địa điểm thay vì hỏi vị trí đơn thuần. Nếu nói Where is the station, người được hỏi có thể chỉ hướng chung chung, còn how can I get to gợi ý họ chỉ đường đi cụ thể như đi thẳng, rẽ trái. Can trong câu hỏi thể hiện khả năng di chuyển của người hỏi, tự nhiên hơn how do I get to trong nhiều tình huống hỏi đường hằng ngày, cả hai đều dùng được.",
    seg: [
     ["Excuse me,", "cụm gây chú ý lịch sự", "Excuse me dùng trước khi hỏi người lạ để xin phép làm phiền, tương đương xin lỗi cho tôi hỏi. Thiếu cụm này câu hỏi dễ nghe đột ngột, nhất là khi người kia đang bận."],
     ["how can I get", "từ để hỏi + can + chủ ngữ + động từ", "How hỏi về cách thức di chuyển, can I get hỏi tôi có thể đến bằng cách nào, trật tự đảo can lên trước I tạo dạng câu hỏi. Get ở đây nghĩa là đến nơi, không phải nhận hay lấy đồ."],
     ["to the station?", "giới từ + địa điểm đích đến", "To chỉ hướng đích và the station là ga cụ thể mà cả hai cùng hiểu trong khu vực đó. Cụm get to + nơi chốn là mẫu cố định, không nói get the station khi hỏi đường."]
    ]
   }
  ]
 },
 30: {
  fn: "Thành ngữ là cụm từ mang nghĩa bóng không suy ra được từ nghĩa đen của từng chữ, còn tục ngữ là câu nói ngắn chứa bài học kinh nghiệm được cộng đồng truyền lại. Dùng đúng thành ngữ giúp tiếng Anh tự nhiên, sinh động và gần với người bản xứ, nhưng lạm dụng hoặc dùng sai ngữ cảnh sẽ gây khó hiểu hoặc thiếu trang trọng. Học thành ngữ theo chủ đề đời sống, cảm xúc, công việc kèm ví dụ cụ thể sẽ nhớ lâu hơn học danh sách rời rạc.",
  parts: [
   ["Thành ngữ cảm xúc và con người", "On cloud nine nghĩa là hạnh phúc tột độ, down in the dumps là buồn chán ủ rũ, a couch potato là người lười chỉ thích nằm xem TV, a bookworm là mọt sách. Nhóm này mô tả tính cách và trạng thái rất sinh động trong giao tiếp thân mật, nhưng cần chú ý sắc thái khen chê: bookworm thường trung tính hoặc hơi trêu, couch potato mang ý chê lười. Dấu hiệu nhận biết là nghĩa đen nghe vô lý, như ở trên mây thứ chín không liên quan đến mây thật."],
   ["Thành ngữ thời gian và cơ hội", "Once in a blue moon là rất hiếm khi, in the nick of time là vừa kịp lúc, kill time là giết thời gian chờ đợi, a golden opportunity là cơ hội vàng không nên bỏ lỡ. Better late than never là thà muộn còn hơn không, vừa là thành ngữ vừa mang tính tục ngữ khuyên nhủ. Nhóm này hay gặp trong văn nói và bài viết kể chuyện, giúp diễn tả tần suất và thời điểm giàu hình ảnh hơn very rarely hay just in time."],
   ["Thành ngữ công việc và học tập", "Hit the books là bắt đầu học chăm, burn the midnight oil là thức khuya làm việc hoặc học bài, learn by heart là học thuộc lòng, a piece of cake là dễ như ăn bánh, break the ice là phá vỡ sự ngượng ngùng ban đầu. Các cụm này xuất hiện nhiều trong trường học và công sở thân mật. Hit the books không có nghĩa đánh sách, piece of cake không nói về bánh thật, nên phải học cả cụm như một đơn vị nghĩa duy nhất."],
   ["Thành ngữ tiền bạc và đời sống", "Cost an arm and a leg là đắt cắt cổ, save for a rainy day là tiết kiệm phòng lúc khó khăn, make ends meet là xoay xở đủ sống, under the weather là cảm thấy không khỏe. Nghĩa bóng hoàn toàn khác nghĩa đen nên dịch từng chữ sẽ gây hiểu lầm hài hước hoặc nghiêm trọng. Nhóm này hữu ích khi nói về chi tiêu, sức khỏe và khó khăn đời thường với bạn bè, đồng nghiệp thân thiết."],
   ["Tục ngữ nỗ lực và kiên nhẫn", "Practice makes perfect nghĩa là có công mài sắt có ngày nên kim, No pain, no gain là không chịu khó thì không thành công, Actions speak louder than words là hành động hơn lời nói, Where there is a will, there is a way là có chí thì nên. Tục ngữ thường là câu hoàn chỉnh độc lập, dùng để khuyên nhủ, động viên hoặc kết luận một câu chuyện. Khi dùng nên đặt đúng hoàn cảnh để không nghe như giảng đạo lý suông."],
   ["Tục ngữ cẩn trọng, quan hệ và cách dùng đúng ngữ cảnh", "Look before you leap khuyên nghĩ kỹ trước khi làm, Better safe than sorry là cẩn tắc vô áy náy, A friend in need is a friend indeed là bạn lúc hoạn nạn mới là bạn thật, Honesty is the best policy là thật thà là thượng sách. Thành ngữ hợp văn nói, văn thân mật và bài viết sáng tạo, nên hạn chế trong văn bản học thuật trang trọng, hợp đồng và báo cáo khoa học. Mỗi thành ngữ có sắc thái khen, chê hoặc hài hước riêng nên kiểm tra ví dụ mẫu trước khi dùng lần đầu."]
  ],
  apply: [
   "Bước 1: Học cả cụm như một đơn vị nghĩa duy nhất kèm nghĩa bóng tiếng Việt và một ví dụ mẫu, tuyệt đối không dịch từng chữ vì nghĩa đen thường không liên quan đến nghĩa thật.",
   "Bước 2: Ghi nhớ thành ngữ theo chủ đề và sắc thái cảm xúc: khen, chê, hài hước hay trung tính, để tránh dùng cụm chê bai như couch potato với người mình muốn khen.",
   "Bước 3: Lắp thành ngữ vào câu hoàn chỉnh đúng ngữ pháp của nó: kiểm tra động từ trong cụm chia theo thì và chủ ngữ, ví dụ was on cloud nine, costs an arm and a leg, còn tục ngữ thường giữ nguyên dạng câu cố định.",
   "Bước 4: Kiểm tra ngữ cảnh trước khi dùng: giao tiếp thân mật, kể chuyện và bài viết sáng tạo thì phù hợp, văn bản trang trọng, hợp đồng và báo cáo khoa học thì thay bằng cách diễn đạt thẳng, và mỗi đoạn chỉ dùng một hai thành ngữ để không gây rối."
  ],
  analysis: [
   {
    en: "The test was a piece of cake for Lan.",
    vi: "Bài kiểm tra dễ như ăn bánh đối với Lan.",
    why: "Thành ngữ a piece of cake được dùng để nói bài kiểm tra rất dễ một cách sinh động và thân mật, gợi cảm giác nhẹ nhàng như ăn một miếng bánh ngon. Nếu nói The test was very easy for Lan, nghĩa vẫn đúng nhưng phẳng và sách vở hơn, thiếu sắc thái vui vẻ của người vừa làm bài tốt. Cụm này chỉ hợp văn nói và viết thân mật, trong báo cáo trang trọng nên dùng very easy hoặc not difficult.",
    seg: [
     ["The test", "chủ ngữ", "The test là bài kiểm tra cụ thể vừa diễn ra, đối tượng được đánh giá độ khó trong câu. Mạo từ the cho thấy người nói và người nghe đều biết bài kiểm tra nào."],
     ["was", "động từ nối quá khứ", "Was đặt sự việc vào quá khứ vì bài kiểm tra đã làm xong, đồng thời nối chủ ngữ với cụm thành ngữ phía sau. Đổi thời gian nói, was sẽ đổi thành is hoặc will be theo ngữ cảnh."],
     ["a piece of cake", "thành ngữ chỉ việc rất dễ", "Cả cụm a piece of cake mang nghĩa bóng là việc dễ dàng, không liên quan đến bánh thật nên không tách ra dịch từng chữ. A piece of là phần cố định của thành ngữ, thiếu a câu sẽ sai mẫu quen thuộc."],
     ["for Lan.", "cụm giới từ chỉ người cảm nhận", "For Lan cho biết bài kiểm tra dễ đối với Lan, hàm ý với người khác có thể không dễ như vậy. Chi tiết này làm câu chính xác hơn vì độ khó luôn phụ thuộc vào người làm bài."]
    ]
   },
   {
    en: "Practice makes perfect, so keep speaking English every day.",
    vi: "Có công mài sắt có ngày nên kim, vì vậy hãy cứ nói tiếng Anh mỗi ngày.",
    why: "Tục ngữ Practice makes perfect được dùng ở đầu câu để đưa ra bài học kinh nghiệm chung, rồi so nối sang lời khuyên cụ thể cho người học, tạo cấu trúc nguyên lý rồi hành động rất thuyết phục. Nếu chỉ nói Keep speaking English every day, lời khuyên vẫn rõ nhưng thiếu sức nặng của kinh nghiệm được cộng đồng đúc kết. Tục ngữ giữ nguyên dạng cố định makes với chủ ngữ số ít practice, không tự ý đổi thành make hay thêm mạo từ.",
    seg: [
     ["Practice", "chủ ngữ của tục ngữ, danh từ không đếm được", "Practice ở đây là sự luyện tập nói chung, không đếm được nên không dùng a practice hay practices. Đứng đầu câu, nó là nguyên nhân trong mối quan hệ nhân quả của tục ngữ."],
     ["makes", "động từ chính chia số ít", "Makes chia -s theo chủ ngữ số ít practice và mang nghĩa tạo ra, dẫn tới kết quả. Đây là phần cố định của tục ngữ, đổi thành make sẽ sai cả ngữ pháp lẫn mẫu quen thuộc."],
     ["perfect,", "tính từ làm bổ ngữ chỉ kết quả", "Perfect là trạng thái hoàn hảo mà luyện tập hướng tới, đứng sau makes theo mẫu make + tính từ nghĩa là làm cho trở nên. Dấu phẩy khép phần tục ngữ trước khi chuyển sang lời khuyên."],
     ["so keep speaking English", "từ nối kết quả + mệnh lệnh khuyên nhủ", "So nghĩa là vì vậy, nối bài học chung với hành động cụ thể, keep speaking nghĩa là hãy tiếp tục nói đừng dừng lại. Keep + V-ing nhấn mạnh sự bền bỉ, đúng tinh thần của tục ngữ phía trước."],
     ["every day.", "trạng từ tần suất", "Every day cho biết việc luyện nói cần diễn ra hằng ngày, biến lời khuyên thành thói quen cụ thể. Cụm này phân biệt với everyday viết liền là tính từ nghĩa là thường ngày."]
    ]
   }
  ]
 }
};
const UNIT_DEEP = Object.assign({}, UNIT_DEEP_1, UNIT_DEEP_2, UNIT_DEEP_3);

const UNIT_SECTION_HEADINGS = {
  1: 'Các mẫu cấu trúc câu cơ bản',
  2: 'Các loại danh từ và đại từ',
  3: 'Cách dùng a, an, the và trường hợp không dùng mạo từ',
  4: 'Cách dùng some, any, much, many và các lượng từ khác',
  5: 'Cách dùng thì hiện tại đơn',
  6: 'Cách dùng thì hiện tại tiếp diễn',
  7: 'Cách dùng thì hiện tại hoàn thành',
  8: 'Cách dùng thì quá khứ đơn',
  9: 'Cách dùng thì quá khứ tiếp diễn',
  10: 'Cách dùng thì quá khứ hoàn thành',
  11: 'Cách dùng thì tương lai đơn với will',
  12: 'Cách nói kế hoạch và dự định tương lai gần',
  13: 'Quy tắc hòa hợp giữa chủ ngữ và động từ',
  14: 'Thứ tự tính từ đứng trước danh từ',
  15: 'Cách dùng giới từ chỉ thời gian, nơi chốn và chuyển động',
  16: 'Khi nào dùng danh động từ, khi nào dùng động từ nguyên mẫu',
  17: 'Cách tạo từ mới bằng tiền tố và hậu tố',
  18: 'Cách nối các ý trong câu bằng liên từ',
  19: 'Cách dùng can, could, may, might, must, should và các động từ khuyết thiếu khác',
  20: 'Cách chuyển câu trực tiếp sang câu tường thuật',
  21: 'Động từ tường thuật và các mẫu câu tường thuật đặc biệt',
  22: 'Cách chuyển câu chủ động sang câu bị động',
  23: 'Các loại câu điều kiện và cách dùng',
  24: 'Cách dùng mệnh đề quan hệ với who, which, that, whose, where, when',
  25: 'So sánh hơn, so sánh nhất và so sánh bằng',
  26: 'Cấu trúc so sánh kép the… the…',
  27: 'Cách dùng giả định thức với wish, if only và suggest that…',
  28: 'Mẫu câu giao tiếp theo từng tình huống',
  29: 'Cách đáp lại trong các tình huống giao tiếp thường gặp',
  30: 'Thành ngữ và tục ngữ theo chủ đề'
};
function unitTopic(u) {
  const t = String(u[1] || '').replace(/\s*\(phần \d+\)\s*$/, '');
  return t.charAt(0).toLowerCase() + t.slice(1);
}
function unitSectionHeading(u) { return UNIT_SECTION_HEADINGS[u[0]] || ('Nội dung chính của bài ' + unitTopic(u)); }
/* Duoi chu viet tat ghi them chu day du trong cung o bang thanh phan cau,
   vd S / Subject — chu ngu (chot 29/12/2026). */
function unitPartLabelHtml(label, desc) {
  const full = {
    S: 'Subject', V: 'Verb', O: 'Object', C: 'Complement',
    IO: 'Indirect Object', DO: 'Direct Object',
    SC: 'Subject Complement', OC: 'Object Complement',
    Adv: 'Adverbial', aux: 'auxiliary verb', adj: 'adjective',
    adv: 'adverb', prep: 'preposition', N: 'Noun', pron: 'pronoun',
    conj: 'conjunction', 'V-ing': 'verb + -ing', 'V-ed': 'verb + -ed',
    V2: 'past simple verb', V3: 'past participle'
  };
  const lead = label.match(/^([A-Za-z]+(?:-[a-z]+)?[0-9]?) — (.+)$/);
  if (lead && full[lead[1]]) {
    return `<div class="unit-part-abbr">${esc(lead[1])}</div><div class="unit-part-main"><b>${esc(full[lead[1]])} — ${esc(lead[2])}</b><p>${esc(desc)}</p></div>`;
  }
  const viLead = [
    ['Trạng ngữ (Adverbial) — ', 'Adv', 'Adverbial', 'trạng ngữ '],
    ['Trợ động từ', 'aux', 'auxiliary verb', ''],
    ['Danh từ', 'N', 'Noun', ''],
    ['Đại từ', 'pron', 'pronoun', ''],
    ['Tính từ', 'adj', 'adjective', ''],
    ['Trạng từ', 'adv', 'adverb', ''],
    ['Giới từ', 'prep', 'preposition', ''],
    ['Liên từ', 'conj', 'conjunction', '']
  ];
  for (const [prefix, abbr, word, keep] of viLead) {
    if (label.startsWith(prefix)) {
      const rest = keep + label.slice(prefix.length);
      const shown = keep ? rest : label.charAt(0).toLowerCase() + label.slice(1);
      return `<div class="unit-part-abbr">${esc(abbr)}</div><div class="unit-part-main"><b>${esc(word)} — ${esc(shown)}</b><p>${esc(desc)}</p></div>`;
    }
  }
  let expanded = label;
  for (const k of ['V-ing', 'V-ed', 'IO', 'DO', 'SC', 'OC', 'Adv', 'V2', 'V3', 'aux', 'adj', 'adv', 'prep', 'pron', 'conj', 'S', 'V', 'O', 'C', 'N']) {
    expanded = expanded.replace(new RegExp('(^|[^A-Za-z])' + k.replace('-', '\\-') + '(?=$|[^A-Za-z])', 'g'),
      (m, pre) => pre + full[k]);
  }
  if (expanded !== label) {
    return `<div class="unit-part-abbr wide">${esc(label)}</div><div class="unit-part-main"><b>${esc(expanded)}</b><p>${esc(desc)}</p></div>`;
  }
  return `<div class="unit-part-abbr wide">${esc(label)}</div><div class="unit-part-main"><p>${esc(desc)}</p></div>`;
}
function unitDeepHtml(u, part) {
  const d = UNIT_DEEP[u[0]];
  if (!d) return '';
  if (part === 'overview') {
    return `<div class="unit-deep">
      <div><h3>Chức năng của ${esc(unitTopic(u))}</h3><p class="unit-deep-fn">${esc(d.fn)}</p></div>
      <div><h3>Thành phần cấu tạo, cấu trúc</h3>
      <div class="unit-parts-list">${d.parts.map(part => `<div class="unit-part-row">${unitPartLabelHtml(part[0], part[1])}</div>`).join('')}</div></div>
    </div>`;
  }
  return `<div class="unit-deep">
    <div><h3>Cách dùng ${esc(unitTopic(u))} từng bước</h3>
    <ol class="unit-apply">${d.apply.map(a => `<li>${esc(a.replace(/^Bước \d+:\s*/, ''))}</li>`).join('')}</ol></div>
    <div><h3>Ví dụ phân tích ${esc(unitTopic(u))}</h3>
    ${d.analysis.map(a => { const actx = [a.en, a.vi, a.why].concat(a.seg.flat()).join(' '); return `<div class="unit-analysis">
      <div class="unit-analysis-en">${esc(unitText(a.en, actx))}</div>
      <div class="unit-analysis-vi">${esc(unitText(a.vi, actx))}</div>
      <div class="unit-segs">${a.seg.map(sg => `<div class="unit-seg"><b>${esc(unitText(sg[0], actx))}</b><span class="seg-label">${esc(sg[1])}</span><span>${esc(unitText(sg[2], actx))}</span></div>`).join('')}</div>
      <div class="unit-why"><b>Vì sao câu này dùng ${esc(unitTopic(u))}?</b> ${esc(unitText(a.why, actx))}</div>
    </div>`; }).join('')}</div>
  </div>`;
}

/* Bang phan loai bo sung doi chieu sach (29/12/2026): soan lai chi tiet,
   khong chep nguyen van sach. Moi Unit co bang tra cuu rieng trong tab
   Bai hoc chi tiet. */
const UNIT_BOOK_RICH = {
1:{tables:[
 {h:'Những cấu trúc câu cơ bản a–f',cols:['Mẫu','Ví dụ phân tích từng thành phần','Dịch nghĩa'],rows:[
  ['a. S – V','[It]S [is raining]V. · [He]S [smiled]V.','Trời đang mưa. · Anh ấy đã mỉm cười.'],
  ['b. S – V – O','[I]S [like]V [listening to music]O. · [They]S [are playing]V [football]O.','Tôi thích nghe nhạc. · Họ đang chơi bóng đá.'],
  ['c. S – V – O – O','[She]S [gave]V [me]O gián tiếp [a lift]O trực tiếp. · [He]S [teaches]V [us]O gián tiếp [English]O trực tiếp.','Cô ấy đã cho tôi đi nhờ. · Thầy ấy dạy chúng tôi môn tiếng Anh.'],
  ['d. S – V – O – C','[He]S [considers]V [himself]O [an artist]C. · [We]S [painted]V [the door]O [green]C.','Anh ta tự coi mình là nghệ sĩ. · Chúng tôi sơn cửa thành màu xanh.'],
  ['e. S – V – C','[She]S [looks]V [tired]C. · [The soup]S [tastes]V [delicious]C.','Trông cô ấy khá mệt. · Món súp có vị ngon.'],
  ['f. S – V – O – A','[We]S [have known]V [each other]O [for a long time]A. · [Lan]S [reads]V [a book]O [at home every evening]A.','Chúng tôi biết nhau lâu rồi. · Lan đọc sách ở nhà mỗi tối.']]},
 {h:'Trạng ngữ theo dạng và theo ý nghĩa',cols:['Dạng trạng ngữ','Ví dụ','Ý nghĩa / vị trí'],rows:[
  ['Một trạng từ','Yesterday a new shop opened. · She speaks slowly.','Thời gian (đầu câu) · cách thức (cuối câu)'],
  ['Cụm giới từ','I live in the city. · He arrived at noon.','Địa điểm · thời gian'],
  ['Cụm danh từ','She studies every evening. · We met last week.','Tần suất/thời gian'],
  ['Mệnh đề trạng ngữ','I saw him when I was walking along the street.','Thời gian; mệnh đề có S + V riêng'],
  ['Mức độ / tần suất','very tired · quite well · always/usually/often/never','Đứng trước tính từ/trạng từ; tần suất trước động từ thường, sau be'],
  ['Trật tự cuối câu','carefully (cách thức) → at school (nơi chốn) → every day (thời gian)','Cách thức → nơi chốn → thời gian']]},
 {h:'Numbers — số đếm và số thứ tự',cols:['Số đếm (cardinal)','Số thứ tự (ordinal)','Lưu ý'],rows:[
  ['0 zero · 1 one · 2 two · 3 three · 4 four · 5 five','1st first · 2nd second · 3rd third · 4th fourth · 5th fifth','first/second/third đặc biệt'],
  ['6 six · 7 seven · 8 eight · 9 nine · 10 ten','6th sixth · 7th seventh · 8th eighth · 9th ninth · 10th tenth','eight → eighth (một t)'],
  ['11 eleven · 12 twelve · 13 thirteen · 14 fourteen · 15 fifteen','11th eleventh · 12th twelfth · 13th thirteenth · 14th fourteenth · 15th fifteenth','five → fifth, twelve → twelfth'],
  ['16 sixteen · 17 seventeen · 18 eighteen · 19 nineteen · 20 twenty','16th sixteenth · 17th seventeenth · 18th eighteenth · 19th nineteenth · 20th twentieth','twenty → twentieth (y → ie)'],
  ['21 twenty-one · 22 twenty-two · 23 twenty-three · 24 twenty-four','21st twenty-first · 22nd twenty-second · 23rd twenty-third · 24th twenty-fourth','Chỉ đổi phần cuối thành số thứ tự'],
  ['30 thirty · 40 forty · 50 fifty · 60 sixty · 70 seventy · 80 eighty · 90 ninety','30th thirtieth · 31st thirty-first','forty không có u'],
  ['100 one hundred · 1,000 one thousand · 1,000,000 one million · 1,000,000,000 one billion','100th one hundredth','hundred/thousand/million không thêm -s sau số đếm']]},
 {h:'Bảng chữ cái và âm vị (phonemic chart)',cols:['Nhóm','Ký hiệu / chữ','Ví dụ'],rows:[
  ['26 chữ cái','A a · B b · C c · D d · E e · F f · G g · H h · I i · J j · K k · L l · M m · N n · O o · P p · Q q · R r · S s · T t · U u · V v · W w · X x · Y y · Z z','Nguyên âm: A, E, I, O, U; Y đôi khi như nguyên âm (happy)'],
  ['Nguyên âm đơn','/iː/ /ɪ/ /e/ /æ/ /ɑː/ /ɒ/ /ɔː/ /ʊ/ /uː/ /ʌ/ /ɜː/ /ə/','see, sit, bed, cat, car, hot, saw, book, too, cup, bird, about'],
  ['Nguyên âm đôi','/eɪ/ /aɪ/ /ɔɪ/ /aʊ/ /əʊ/ /ɪə/ /eə/ /ʊə/','day, my, boy, now, go, here, hair, tour'],
  ['Phụ âm','/p/ /b/ /t/ /d/ /k/ /g/ /f/ /v/ /θ/ /ð/ /s/ /z/ /ʃ/ /ʒ/ /tʃ/ /dʒ/ /m/ /n/ /ŋ/ /h/ /l/ /r/ /w/ /j/','pen, bag, tea, dog, cat, go, fish, van, think, this, sun, zoo, ship, vision, chair, job, man, no, sing, hat, leg, red, wet, yes']]}]},
2:{tables:[
 {h:'Phân loại danh từ và số nhiều đặc biệt',cols:['Nhóm','Ví dụ','Quy tắc'],rows:[
  ['Chung / riêng','city, teacher / Kyoto, Lan','Danh từ riêng viết hoa'],
  ['Trừu tượng / tập hợp','love, information / team, family, police','Trừu tượng thường không đếm được; tập hợp xét theo nghĩa'],
  ['-o chỉ thêm -s','photos, pianos, kilos, radios','Từ rút gọn/mượn; nhưng potatoes, tomatoes thêm -es'],
  ['f/fe đặc biệt','roofs, beliefs / leaves, lives, knives','Một số đổi f → v + es'],
  ['Không đổi / luôn số nhiều','fish, sheep, aircraft / trousers, scissors, clothes','a pair of trousers + động từ số ít'],
  ['Tận cùng -s nhưng số ít','news, mathematics, physics, billiards','Dùng động từ số ít']]},
 {h:'Bảy loại đại từ',cols:['Loại','Dạng','Ví dụ'],rows:[
  ['Nhân xưng chủ ngữ/tân ngữ','I/me, you/you, he/him, she/her, it/it, we/us, they/them','She helps him.'],
  ['Sở hữu','my/mine, your/yours, his/his, her/hers, its, our/ours, their/theirs','This bag is mine.'],
  ['Phản thân/nhấn mạnh','myself, yourself, himself, herself, itself, ourselves, yourselves, themselves','She did it herself.'],
  ['Bất định','someone/anyone/everyone/no one; something/anything/everything/nothing','Someone is waiting.'],
  ['Chỉ định','this, that, these, those','These books are new.'],
  ['Nghi vấn','who, whom, whose, what, which','Whose bag is this?'],
  ['Quan hệ','who, whom, whose, which, that','The man who called is my uncle.']]}]},
3:{tables:[
 {h:'Cụm số lượng với a/an và trường hợp dùng the',cols:['Nhóm','Ví dụ','Ghi chú'],rows:[
  ['Cụm số lượng','a couple of, a dozen, a quarter, a great deal of, a wide variety of, a piece of, a cup of, a bunch of','a/an là một phần của cụm cố định'],
  ['Duy nhất / đã xác định','the sun, the moon, the book on the table','Người nghe biết rõ đối tượng'],
  ['Quốc gia, địa lý','the United States, the Thames, the Pacific, the Sahara, the Alps','Sông/biển/sa mạc/dãy núi dùng the'],
  ['Nơi công cộng, buổi','go to the cinema, in the morning/afternoon/evening','Nhưng at night, at noon'],
  ['So sánh kép, cụm cố định','the more… the more…; in the middle of, at the end of, at the age of','Cụm cố định học thuộc']]},
 {h:'Không dùng mạo từ (zero article)',cols:['Trường hợp','Ví dụ','Ghi chú'],rows:[
  ['Môn học, thể thao, bữa ăn','study English, play football, have breakfast','Nói chung'],
  ['Số nhiều/không đếm được nói chung','Dogs are friendly. I like music.','Không xác định cụ thể'],
  ['Phương tiện sau by','by bus/train/plane/car','Nhưng on foot'],
  ['Màu sắc, trừu tượng','red is my favourite colour; love is important','Nói chung'],
  ['Sau sở hữu, ngày/tháng/năm/mùa','my book; on Monday, in June, in 2026, in summer','Không thêm the'],
  ['Quốc gia/châu lục/núi/hồ/đường đơn','Vietnam, Asia, Mount Fuji, Lake Biwa','Trừ ngoại lệ ở bảng the']]}]},
4:{tables:[
 {h:'Lượng từ theo số lượng và danh từ',cols:['Cụm','Dùng với','Ví dụ'],rows:[
  ['a great/good many, a wide variety/range of','Danh từ đếm được số nhiều','a wide variety of books'],
  ['a great/good deal of, a large amount/quantity of','Danh từ không đếm được','a great deal of time'],
  ['very/so/too few, only a few','Đếm được, rất ít/chỉ vài','only a few students'],
  ['very/so/too little, only a little','Không đếm được','only a little water'],
  ['any = bất cứ','Câu khẳng định, if/whether','Any student can join.'],
  ['both / all','both = 2, all = từ 3 trở lên','both of us; all of them'],
  ['neither / none','neither = không cái nào trong 2; none = không cái nào từ 3','Neither answer is right.'],
  ['most / mostly / almost','hầu hết / chủ yếu / gần như','Most students…; almost ready'],
  ['another / other / others / the other(s)','another + số đếm + N số nhiều; other ones','another three days'],
  ['every + số + N số nhiều','Mỗi khoảng lặp lại','every two weeks']]},
 {h:'Price and money — hỏi và đọc giá',cols:['Mẫu','Ví dụ','Nghĩa'],rows:[
  ['How much is/are…?','How much is this shirt?','Áo này giá bao nhiêu?'],
  ['What is the price of…?','What is the price of the ticket?','Giá vé là bao nhiêu?'],
  ['How much does it cost?','It costs two thousand yen.','Nó giá hai nghìn yên.'],
  ['Ký hiệu tiền','¥ yen · $ dollar · € euro · £ pound','Đọc số + tên tiền tệ']]}]},
5:{tables:[
 {h:'Hiện tại đơn — cách dùng và dấu hiệu',cols:['Cách dùng','Ví dụ','Dấu hiệu'],rows:[
  ['Thói quen, thường xuyên','I get up at six.','always, usually, often, sometimes, seldom, rarely, hardly, generally, regularly, frequently, never'],
  ['Chân lý, sự thật','Water boils at 100°C.','Sự thật không đổi'],
  ['Lịch trình','The train leaves at seven.','Giờ giấc cố định'],
  ['Nghề nghiệp, nguồn gốc, sở thích','She teaches English. I come from Vietnam. He likes music.','Thông tin ổn định'],
  ['Tần suất theo khoảng','once/twice/three times a day/week/month/year','Đặt cuối câu'],
  ['Chính tả -s/es','watch→watches, study→studies, have→has','He/she/it + V(s/es)']]}]},
6:{tables:[
 {h:'Chính tả thêm -ing và dấu hiệu hiện tại tiếp diễn',cols:['Quy tắc','Ví dụ','Ghi chú'],rows:[
  ['Thêm -ing','work→working, read→reading','Trường hợp thường'],
  ['Bỏ e câm','make→making, write→writing','Giữ ee: see→seeing'],
  ['Gấp đôi phụ âm','sit→sitting, run→running','Một âm tiết, nguyên âm ngắn + phụ âm cuối'],
  ['Hai âm tiết trọng âm cuối','begin→beginning, prefer→preferring','Trọng âm không ở cuối: visit→visiting'],
  ['ie → y','lie→lying, die→dying','Tránh iie'],
  ['Dấu hiệu','now, right now, at the moment, at present, Look!, Listen!','Hành động đang diễn ra/thay đổi tạm thời']]}]},
7:{tables:[
 {h:'Vị trí dấu hiệu hiện tại hoàn thành',cols:['Dấu hiệu','Vị trí','Ví dụ'],rows:[
  ['just, already, ever, never','Sau have/has, trước V3','I have just finished.'],
  ['yet','Cuối câu hỏi/phủ định','Have you finished yet?'],
  ['before','Cuối câu','I have seen it before.'],
  ['recently, lately, so far','Cuối câu','We have met recently.'],
  ['since / for','since + mốc, for + khoảng','since 2021; for five years'],
  ['This is the first time…','This is the first/second time + S + have/has + V3','This is the first time I have flown.'],
  ['So sánh nhất + ever','the best… I have ever + V3','the best film I have ever seen']]}]},
8:{tables:[
 {h:'Chính tả thêm -ed',cols:['Quy tắc','Ví dụ','Ghi chú'],rows:[
  ['Thêm -ed','work→worked, watch→watched','Trường hợp thường'],
  ['Thêm -d sau e','live→lived, hope→hoped','Không thêm -ed'],
  ['Gấp đôi phụ âm','stop→stopped, plan→planned','Một âm tiết, nguyên âm ngắn'],
  ['Hai âm tiết trọng âm cuối','prefer→preferred','visit→visited (trọng âm đầu)'],
  ['y sau phụ âm → ied','study→studied, carry→carried','y sau nguyên âm: play→played'],
  ['used to','I used to walk to school.','Thói quen quá khứ; khác be used to + V-ing = quen với']]}]},
9:{tables:[
 {h:'Cặp thì với when / while / as',cols:['Mẫu','Ví dụ','Ý nghĩa'],rows:[
  ['was/were + V-ing + when + quá khứ đơn','I was cooking when he called.','Việc dài bị việc ngắn xen vào'],
  ['While + was/were + V-ing, quá khứ đơn','While she was driving, the phone rang.','While đi với việc dài'],
  ['Hai việc song song','He was reading while she was cooking.','Cùng diễn ra'],
  ['at + giờ quá khứ','At eight last night, we were eating.','Thời điểm cụ thể trong quá khứ'],
  ['Từ vựng thời tiết','rain/rainy, sun/sunny, wind/windy, cloud/cloudy, humid/humidity','Danh từ ↔ tính từ'],
  ['Nhà hàng','eat out, make a reservation, menu, bill, waiter/waitress, self-service','look forward to + V-ing; prefer…to…']]}]},
10:{tables:[
 {h:'Cặp thì quá khứ hoàn thành',cols:['Mẫu','Ví dụ','Thứ tự'],rows:[
  ['had + V3 + before + quá khứ đơn','I had finished before he came.','Việc had + V3 trước'],
  ['After + had + V3, quá khứ đơn','After she had eaten, she left.','Việc after trước'],
  ['By the time + quá khứ đơn, had + V3','By the time we arrived, the film had started.','Hoàn thành trước mốc'],
  ['by + mốc quá khứ','By noon, he had written three letters.','Trước/đến mốc đó'],
  ['Nguyên nhân','He was tired because he had worked all day.','Nguyên nhân xảy ra trước']]}]},
11:{tables:[
 {h:'Will và các cách nói tương lai',cols:['Mẫu','Cách dùng','Ví dụ'],rows:[
  ['will + V','Quyết định tức thì, hứa, đề nghị, dự đoán','I will help you.'],
  ['be going to + V','Dự định có trước, dự đoán có căn cứ','Look at the clouds. It is going to rain.'],
  ['Hiện tại tiếp diễn','Sắp xếp đã hẹn','We are meeting at eight on Sunday.'],
  ['Hiện tại đơn','Lịch trình','The train leaves at seven.'],
  ['in + khoảng thời gian','Sau khoảng thời gian nữa','in two days = hai ngày nữa'],
  ['think/believe/suppose + will; probably','Dự đoán có ý kiến','I think it will rain. It will probably rain.']]}]},
12:{tables:[
 {h:'Đối chiếu cách nói tương lai',cols:['Mẫu','Khi nào dùng','Ví dụ'],rows:[
  ['will + V','Quyết định ngay lúc nói, hứa, dự đoán chung','I will answer the phone.'],
  ['be going to + V','Kế hoạch/dự định, bằng chứng hiện tại','We are going to travel in May.'],
  ['am/is/are + V-ing','Lịch hẹn đã sắp xếp','She is seeing the dentist tomorrow.'],
  ['Hiện tại đơn','Lịch trình cố định','The class starts at nine.']]}]},
13:{tables:[
 {h:'15 quy tắc hòa hợp chủ ngữ – động từ (tra cứu)',cols:['Trường hợp','Động từ','Ví dụ'],rows:[
  ['Danh từ -s là môn học/thể thao/bệnh','Số ít','Mathematics is difficult.'],
  ['Đo lường, tiền, khoảng cách, thời gian','Số ít','Ten kilometres is far.'],
  ['Tên nước/thành phố tận cùng -s','Số ít','The Philippines is…'],
  ['people, police, cattle, children, teeth, feet, mice','Số nhiều','The police are here.'],
  ['the + tính từ chỉ tập thể người','Số nhiều','The rich are…'],
  ['Danh từ tập hợp','Số ít = cả tập thể; số nhiều = từng thành viên','The team is winning / are arguing.'],
  ['a number of / the number of','Số nhiều / số ít','A number of students are…; The number… is…'],
  ['There is/are','Theo danh từ ngay sau','There is a book and two pens.'],
  ['one of + N số nhiều + mệnh đề quan hệ','Theo N số nhiều','one of the students who are…'],
  ['Danh từ hai mảnh; a pair of','Số nhiều; a pair of số ít','These trousers are…; A pair… is…'],
  ['Đại từ bất định each/everyone/someone…','Số ít','Everyone is ready.'],
  ['no + danh từ','Theo danh từ sau no','No student is…; No students are…'],
  ['Đảo ngữ nơi chốn đầu câu','Theo chủ ngữ sau động từ','In the room are two chairs.'],
  ['and chỉ một người/món/bộ; phép cộng','Số ít','Bread and butter is…; Two and two is four.'],
  ['either/neither, or/nor','Theo chủ ngữ gần động từ hơn','Either you or he is…']]}]},
14:{tables:[
 {h:'Ngân hàng tính từ theo 8 ô OSASCOMP',cols:['Ô','Từ thường gặp','Ví dụ cụm'],rows:[
  ['Opinion — ý kiến','lovely, nice, beautiful, ugly, delicious','a lovely dress'],
  ['Size — kích thước','big, small, huge, tiny, long','a big house'],
  ['Age — tuổi/độ mới','old, new, young, ancient','an old castle'],
  ['Shape — hình dáng','round, square, triangular, flat','a round table'],
  ['Colour — màu sắc','red, blue, green, yellow, pink, purple, brown, grey','a red bag'],
  ['Origin — nguồn gốc','Vietnamese, Japanese, French, Korean','Vietnamese coffee'],
  ['Material — chất liệu','wooden, silk, plastic, golden, leather, paper','a wooden chair'],
  ['Purpose — mục đích','writing, dining, sleeping, shopping','a writing desk']]}]},
15:{tables:[
 {h:'Giới từ thời gian và cụm cố định',cols:['Giới từ','Dùng với','Cụm cố định'],rows:[
  ['on','Ngày, ngày tháng','on Monday, on holiday, on business, on time'],
  ['in','Tháng, năm, mùa, buổi','in June, in 2026, in the morning, in the future/past, in the end'],
  ['at','Giờ, mốc','at seven, at night, at noon, at dawn/dusk, at present, at first'],
  ['since/for','since + mốc; for + khoảng','since 2020; for two years'],
  ['before/after, from…to, till/until, by, between…and, during','Quan hệ thời gian','by Friday = không muộn hơn thứ Sáu; during the lesson']]},
 {h:'Giới từ vị trí, chuyển động, thể cách',cols:['Nhóm','Giới từ','Phân biệt'],rows:[
  ['Vị trí','in (không gian), at (điểm), on (bề mặt)','in the room, at the door, on the table'],
  ['Vị trí','in the middle of, in front of, behind, at the top/bottom of, in the centre, on the left/right','Cụm cố định'],
  ['Vị trí','by/next to/beside; under/below; over/above; between (2) / among (hơn 2); opposite','below = thấp hơn; under = ngay dưới'],
  ['Chuyển động','across, into, towards, along, by, over, from…to, round/around, through, out of, up/down','Chỉ hướng di chuyển'],
  ['Thể cách','with, without, according to, in spite of, instead of, like','with a knife; like a bird']]},
 {h:'Cụm cố định theo giới từ (tra cứu)',cols:['Giới từ','Cụm thường gặp','Nghĩa gợi ý'],rows:[
  ['about','worry about, talk about, think about, dream about, complain about','lo lắng/nói/nghĩ/mơ/phàn nàn về'],
  ['at','good/bad at, look at, smile at, arrive at, laugh at, surprised at','giỏi/kém về, nhìn, mỉm cười với'],
  ['for','wait for, ask for, look for, thank…for, famous for, ready for','chờ, xin, tìm, cảm ơn vì'],
  ['from','different from, suffer from, protect…from, prevent…from, borrow…from','khác với, chịu đựng, bảo vệ khỏi'],
  ['in','interested in, succeed in, believe in, rich in, take part in','quan tâm, thành công, tin vào'],
  ['of','afraid of, proud of, tired of, full of, fond of, aware of','sợ, tự hào, chán, đầy'],
  ['on','depend on, rely on, concentrate on, insist on, congratulate…on','phụ thuộc, tập trung, chúc mừng'],
  ['to','listen to, belong to, similar to, married to, used to, look forward to','nghe, thuộc về, giống với'],
  ['with','agree with, deal with, pleased with, angry with, crowded with','đồng ý, xử lý, hài lòng']]}]},
16:{tables:[
 {h:'Chức năng của danh động từ (V-ing)',cols:['Chức năng','Mẫu','Ví dụ'],rows:[
  ['Chủ ngữ','V-ing + V số ít','Learning English takes time.'],
  ['Tân ngữ','enjoy/avoid/finish + V-ing','She enjoys reading.'],
  ['Sau giới từ','interested in / good at / tired of + V-ing','He is good at drawing.'],
  ['Bổ ngữ chủ ngữ','Her hobby is + V-ing','Her hobby is painting.'],
  ['Cụm cố định','be busy, can’t help, can’t stand, feel like, it’s no use, it’s worth + V-ing','It is worth visiting.'],
  ['Danh từ ghép','gerund + noun / noun + gerund','swimming pool; bird-watching']]},
 {h:'Gerund, phân từ hiện tại và rút gọn mệnh đề',cols:['Dạng','Mẫu','Ví dụ'],rows:[
  ['Thì tiếp diễn','be + V-ing','She is cooking.'],
  ['Tính từ -ing','interesting, exciting, boring','an interesting book'],
  ['Rút gọn đồng thời','V-ing…, S + V','Walking home, I met Lan.'],
  ['Rút gọn việc trước','Having + V3…, S + V','Having finished, he left.'],
  ['Mệnh đề quan hệ chủ động','the man standing there','Người đàn ông đang đứng đó'],
  ['David giác/catch/find/spend + O + V-ing','I saw her crossing the street.','Thấy việc đang diễn ra']]},
 {h:'To-infinitive và bare infinitive',cols:['Mẫu','Dùng khi','Ví dụ'],rows:[
  ['want/hope/decide/plan + to V','Tân ngữ là hành động dự định','I want to learn.'],
  ['adj + to V','Cảm xúc/phản ứng, it is + adj + to V','happy to see you; It is easy to learn.'],
  ['wh-word + to V','Câu gián tiếp, trừ why','I don’t know what to do.'],
  ['V + O + to V','ask/tell/want/allow/advise… somebody to V','She asked me to wait.'],
  ['too…to / enough…to','Quá…không thể / đủ…để','too tired to work; old enough to drive'],
  ['Bare infinitive','Sau modal; let/make/help/tri giác + O + V; had better/would rather/why not','Let me help. Why not rest?']]},
 {h:'Bảng đối chiếu đổi nghĩa',cols:['Động từ','+ V-ing','+ to V / khác'],rows:[
  ['remember/forget','Nhớ/quên việc đã làm','Nhớ/quên việc cần làm'],
  ['stop','Dừng việc đang làm','Dừng lại để làm việc khác'],
  ['try','Thử cách làm','Cố gắng làm'],
  ['regret','Tiếc việc đã làm','Tiếc phải báo tin'],
  ['mean','Có nghĩa là / kéo theo','Dự định'],
  ['need','need + V-ing = cần được làm','need + to V = cần làm'],
  ['go on','Tiếp tục việc cũ','Chuyển sang việc mới'],
  ['advise/allow/permit/encourage','+ V-ing (không tân ngữ người)','+ somebody + to V']]}]},
17:{tables:[
 {h:'Quy tắc tạo danh từ',cols:['Hậu tố','Từ gốc → danh từ','Ví dụ'],rows:[
  ['-ment, -ance/-ence, -ion/-ation','develop→development, important→importance, educate→education','Trừu tượng/kết quả'],
  ['-age, -al, -ing','marry→marriage, arrive→arrival, read→reading','Hành động/kết quả'],
  ['-er/-or, -ress, -ant, -ee, -ist, -ar','teach→teacher, act→actor/actress, assist→assistant, employ→employee','Người thực hiện/nhận'],
  ['-ness, -ity, -y, -ty, -cy','happy→happiness, active→activity, difficult→difficulty','Tính chất'],
  ['-dom, -ism, -th, -hood, -ship, -ledge','free→freedom, tour→tourism, long→length, child→childhood, friend→friendship','Trạng thái/quan hệ']]},
 {h:'Tạo động từ, tính từ, trạng từ',cols:['Loại','Quy tắc','Ví dụ'],rows:[
  ['Động từ','adj + -en; en- + adj; noun + -en; -ise/-ize; -fy','widen, enable, strengthen, modernize, simplify'],
  ['Tính từ','-ful, -less, -ic, -able/-ible, -ous, -some, -al','useful, useless, historic, readable, dangerous'],
  ['Tính từ','-ing/-ed, -ern, -y, -ive, -like, -ish, noun + -ly','interesting/interested, eastern, rainy, active, childlike, friendly'],
  ['Trạng từ','adj + -ly; y→ily; le→ly','quickly, happily, gently'],
  ['Hậu tố đa chức năng','-ly, -al, -ing, -y có thể tạo nhiều loại từ','friendly (adj) / quickly (adv)']]},
 {h:'Vị trí từ loại trong câu (16 vị trí)',cols:['Vị trí','Loại từ','Ví dụ'],rows:[
  ['Sau be; sau feel/look/seem/get/become/find/make + O','Tính từ','She is happy. It makes me tired.'],
  ['Sau động từ thường','Trạng từ','He speaks slowly.'],
  ['Sau mạo từ/sở hữu/this-that/lượng từ/giới từ','Danh từ (hoặc V-ing sau giới từ)','a book; my book; some water; interested in reading'],
  ['Trước danh từ','Tính từ','a beautiful house'],
  ['Trước tính từ; đầu câu bổ nghĩa cả câu','Trạng từ','very beautiful; Fortunately, …'],
  ['Danh từ + danh từ','Danh từ bổ nghĩa','bus station'],
  ['Trợ động từ + … + động từ chính','Trạng từ tần suất','has always wanted'],
  ['Hai vế nối and/or/but','Cùng loại từ','quick and careful; read and write']]}]},
18:{tables:[
 {h:'Liên từ theo nhóm nghĩa',cols:['Nhóm','Liên từ','Ví dụ / lưu ý'],rows:[
  ['Kết hợp','and, but, or, so, for, nor, yet','for = vì (giải thích); yet = nhưng vẫn'],
  ['Tương quan','both…and, either…or, neither…nor, not only…but also, whether…or, rather than','Động từ theo chủ ngữ gần nhất với either/neither'],
  ['Thời gian','when, while, as, before, after, until, since, once, just as','while + việc dài; when + mốc/việc ngắn'],
  ['Nguyên nhân/kết quả','because, since, as, so that, in order that, for fear that/lest','so that/in order that = để mà'],
  ['Điều kiện','if, unless, as/so long as, provided/providing that, in case, suppose/supposing, as if/as though','in case = phòng khi'],
  ['Tương phản','although, though, whereas, while, on the contrary, in contrast, on the other hand','although + mệnh đề'],
  ['Bổ sung, ví dụ, nhấn mạnh','besides, moreover, furthermore, in addition, for example/instance, indeed, in fact, instead, in other words','Trạng từ nối câu, thường có dấu phẩy']]},
 {h:'Biến đổi tương đương',cols:['Dạng 1','Dạng 2','Ví dụ'],rows:[
  ['although + mệnh đề','despite/in spite of + N/V-ing','Although it rained → Despite the rain'],
  ['because + mệnh đề','because of + N/V-ing','because he was ill → because of his illness'],
  ['so + adj/adv + that','such + (a/an) + adj + N + that','so hot that… / such a hot day that…'],
  ['not either…or (phủ định)','neither…nor','He doesn’t like tea or coffee → neither tea nor coffee']]}]},
19:{tables:[
 {h:'Động từ khuyết thiếu đầy đủ',cols:['Modal','Ý nghĩa chính','Lưu ý'],rows:[
  ['can/could','Khả năng, xin phép; could lịch sự hơn','could không luôn là quá khứ của can'],
  ['may/might','Khả năng, xin phép lịch sự; might thấp hơn','might chủ yếu trong gián tiếp/khả năng xa'],
  ['must / have to','Bắt buộc; must từ người nói, have to từ hoàn cảnh','mustn’t = cấm; don’t have to = không cần'],
  ['should / ought to','Khuyên bảo, kỳ vọng','Thang bắt buộc: must > ought to > should'],
  ['will/would','Dự đoán, quyết định, đề nghị/mời','Would you like…?'],
  ['shall','Đề nghị/xin ý kiến với I/we','Shall we go?'],
  ['be able to','Khả năng ở mọi thì','will be able to; was able to = xoay xở được một lần'],
  ['need','Động từ thường: need to V; modal: needn’t, Need I…?; need + V-ing = need + to be + V3','The car needs washing.']]}]},
20:{tables:[
 {h:'Biến đổi đại từ và trạng từ khi tường thuật',cols:['Trực tiếp','Gián tiếp','Ghi chú'],rows:[
  ['I / me / my / mine','he/she, him/her, his/her, his/hers','Theo người nói gốc'],
  ['we / us / our / ours','they / them / their / theirs','Theo nhóm người nói'],
  ['this / these','that / those','Chỉ định xa hơn'],
  ['today / tonight / now','that day / that night / then','Thời gian lùi lại'],
  ['tomorrow / next week','the next/following day/week',''],
  ['yesterday / last week / ago','the day before / the previous week / before',''],
  ['here','there','Nơi chốn']]},
 {h:'Bảng lùi thì và trường hợp không lùi',cols:['Trực tiếp','Gián tiếp','Ví dụ / lưu ý'],rows:[
  ['Hiện tại đơn/tiếp diễn/hoàn thành','Quá khứ đơn/tiếp diễn/hoàn thành','“I am busy” → He said he was busy.'],
  ['Quá khứ đơn','Quá khứ hoàn thành (thường)','Giữ nguyên nếu có mốc thời gian rõ'],
  ['will/shall, be going to','would, was/were going to','Dự định tương lai nhìn từ quá khứ'],
  ['can/may/must (bắt buộc)','could/might/had to','must suy đoán/khuyên/cấm thường giữ nguyên'],
  ['needn’t','needn’t / didn’t need to','Theo ngữ cảnh'],
  ['Không lùi','Động từ tường thuật hiện tại/tương lai; chân lý; used to/should/would/could/might/ought to/had better/would rather; wish/if only','He says the earth is round.']]}]},
21:{tables:[
 {h:'Động từ tường thuật + to V',cols:['Mẫu','Nghĩa','Ví dụ tự soạn'],rows:[
  ['agree/offer/promise/refuse/threaten + to V','Đồng ý/đề nghị/hứa/từ chối/đe dọa làm','He promised to help.'],
  ['advise/encourage/invite/order/remind/tell/warn + somebody + to V','Khuyên/khuyến khích/mời/ra lệnh/nhắc/bảo/cảnh báo ai làm','She invited me to stay.'],
  ['warn + somebody + not to V','Cảnh báo ai không làm','He warned us not to touch it.'],
  ['apologize (to somebody) for + V-ing','Xin lỗi ai vì việc gì','She apologized to me for being late.']]},
 {h:'Động từ tường thuật + V-ing',cols:['Mẫu','Nghĩa','Ví dụ tự soạn'],rows:[
  ['admit/deny/suggest + V-ing','Thừa nhận/phủ nhận/đề xuất','He admitted taking the key.'],
  ['complain about / confess to / object to + V-ing','Phàn nàn/thú nhận/phản đối','They objected to waiting.'],
  ['congratulate/compliment somebody on + V-ing','Chúc mừng/khen ai về việc','I congratulated her on winning.'],
  ['criticize somebody for / warn somebody against + V-ing','Chỉ trích/cảnh báo ai về việc','He warned us against driving fast.'],
  ['thank somebody for + V-ing','Cảm ơn ai vì việc','Thank you for helping me.']]}]},
22:{tables:[
 {h:'Bảng bị động 9 thì/dạng',cols:['Thì/dạng','Chủ động','Bị động'],rows:[
  ['Hiện tại đơn','writes','is written'],
  ['Hiện tại tiếp diễn','is writing','is being written'],
  ['Hiện tại hoàn thành','has written','has been written'],
  ['Quá khứ đơn','wrote','was written'],
  ['Quá khứ tiếp diễn','was writing','was being written'],
  ['Quá khứ hoàn thành','had written','had been written'],
  ['Tương lai đơn','will write','will be written'],
  ['Tương lai gần','is going to write','is going to be written'],
  ['Modal','can/must write','can/must be written']]},
 {h:'Chuyển đổi và tác nhân',cols:['Bước/quy tắc','Cách làm','Ví dụ'],rows:[
  ['1–4 bước','Tân ngữ lên làm chủ ngữ → be theo thì → V3 → by + tác nhân nếu cần','They built the house → The house was built.'],
  ['Bỏ tác nhân','Tác nhân chung chung/không rõ/không quan trọng','English is spoken here.'],
  ['Công cụ','with + công cụ, by + người','cut with a knife; written by Lan'],
  ['Trạng từ cách thức','Thường trước V3 hoặc sau be','was carefully checked']]}]},
23:{tables:[
 {h:'Kết hợp hai câu thành câu điều kiện',cols:['Quan hệ gốc','Cách lấy mệnh đề if','Lưu ý cực tính'],rows:[
  ['Kết quả (so/therefore)','Phần nguyên nhân làm mệnh đề if','Loại 2/3 đảo khẳng định–phủ định'],
  ['Nguyên nhân (because)','Phần sau because làm mệnh đề if','Chọn loại theo thời gian động từ'],
  ['Hai câu tách rời','Câu thứ nhất làm mệnh đề if','Câu thứ hai là kết quả'],
  ['Loại 1 bốn mẫu','will / mệnh lệnh / modal / hiện tại–hiện tại','If it rains, stay home.'],
  ['Dấu phẩy','If đứng đầu: có dấu phẩy; if đứng sau: thường không','If it rains, we stay. We stay if it rains.']]}]},
24:{tables:[
 {h:'Đại từ/trạng từ quan hệ và tương đương',cols:['Từ','Thay cho','Tương đương / lưu ý'],rows:[
  ['who / whom / whose','Người: chủ ngữ / tân ngữ / sở hữu','whom trang trọng; whose + danh từ'],
  ['which','Vật','Sau giới từ dùng which, không that'],
  ['that','Người/vật trong mệnh đề xác định','Không sau dấu phẩy/giới từ'],
  ['where / when / why','Nơi chốn / thời gian / lý do','= in/at which, on/in which, for which'],
  ['Ưu tiên that','Người lẫn vật, bất định, all/much/none/little, so sánh nhất, thứ tự, only','all that I know; the first that…'],
  ['It is/was not until…that…','Nhấn mạnh thời điểm','It was not until 2020 that he returned.'],
  ['Nhận diện chức năng','Sau đại từ là động từ → chủ ngữ; sau là chủ ngữ khác → tân ngữ','the man who called / who I called']]}]},
25:{tables:[
 {h:'So sánh với danh từ và dạng bất quy tắc',cols:['Mẫu','Dùng với','Ví dụ'],rows:[
  ['as many/few + N đếm được số nhiều + as','Số lượng đếm được','as many books as…'],
  ['as much/little + N không đếm được + as','Số lượng không đếm được','as much time as…'],
  ['good/well – better – best','Tốt/giỏi','well là trạng từ'],
  ['bad/badly – worse – worst','Xấu/tệ',''],
  ['much/many – more – most; little – less – least','Nhiều/ít',''],
  ['far – farther/further – farthest/furthest','Xa / thêm nữa','further = thêm thông tin'],
  ['old – older/elder – oldest/eldest','Già/cũ; elder cho anh chị em','my elder sister'],
  ['Tính từ ngắn hai âm tiết -et/-y/-le/-ow','quiet→quieter, happy→happier','-ly từ tính từ: lovely→lovelier; quickly→more quickly']]}]},
26:{tables:[
 {h:'Bốn công thức so sánh kép',cols:['Công thức','Mẫu','Ví dụ'],rows:[
  ['1. Ngắn lặp lại','comparative + and + comparative','hotter and hotter'],
  ['2. Dài','more/less and more/less + adj/adv','more and more difficult'],
  ['3. Danh từ','more and more + noun','more and more people'],
  ['4. Hai mệnh đề','The + comparative…, the + comparative…','The more you practise, the better you get.']]}]},
27:{tables:[
 {h:'Giả định thức — động từ, tính từ, danh từ',cols:['Nhóm','Từ thường gặp','Mẫu'],rows:[
  ['Động từ','suggest, recommend, demand, insist, propose, request, require, urge, ask, order, command, move, decree, stipulate, prefer','S + V + that + S + (should) + V nguyên mẫu'],
  ['Tính từ','important, necessary, essential, vital, crucial, imperative, urgent, obligatory, mandatory, advisable, desirable','It is important that he (should) be on time.'],
  ['Danh từ','demand, recommendation, insistence, request, proposal, suggestion, preference, importance','There is a suggestion that we leave early.'],
  ['Phủ định','not + V nguyên mẫu','I suggest that he not go.']]},
 {h:'Wish, would rather, as if, otherwise, it’s time',cols:['Mẫu','Hiện tại','Quá khứ'],rows:[
  ['wish/if only','wish + quá khứ đơn (không thật hiện tại)','wish + quá khứ hoàn thành (tiếc quá khứ)'],
  ['would rather + S','+ quá khứ đơn','+ quá khứ hoàn thành'],
  ['as if/as though','Lùi một thì so với điều được nói tới','He talks as if he knew.'],
  ['otherwise','Hiện tại: otherwise + S + would + V','Quá khứ: otherwise + S + would have + V3'],
  ['It’s (high/about) time','+ S + quá khứ đơn','It’s time for somebody to do something (mẫu thường)']]}]},
28:{tables:[
 {h:'Ngân hàng câu giao tiếp theo chức năng (tra cứu nhanh)',cols:['Chức năng','Câu mẫu tự soạn','Mức độ'],rows:[
  ['Chào hỏi, tạm biệt','Long time no see! · Take care! · See you around!','Thân mật'],
  ['Cảm ơn, xin lỗi','Thanks a lot. · Sorry about that. · No worries.','Trung tính/thân mật'],
  ['Đồng ý, không đồng ý','Sounds good. · I’m afraid I can’t. · Not really.','Lịch sự'],
  ['Ngạc nhiên, cảm thán','Really? · What a surprise! · How nice!','Đời thường'],
  ['Hỏi lại, làm rõ','Sorry, what do you mean? · Could you say that again?','Lịch sự'],
  ['Chúc, động viên','Good luck! · Well done! · Keep it up!','Thân thiện'],
  ['Lưu ý dùng','Câu rút gọn/lóng chỉ dùng thân mật; tránh câu thô trong ngữ cảnh trang trọng','Gắn nhãn lịch sự/trung tính/lóng']]}]},
29:{tables:[
 {h:'Cách nói — cách đáp theo tình huống',cols:['Tình huống','Cách nói','Cách đáp'],rows:[
  ['Điện thoại','Hello, may I speak to Lan?','Speaking. / Hold on, please. / She isn’t here right now.'],
  ['Mời','Would you like to join us?','I’d love to. / I’m afraid I can’t.'],
  ['Gợi ý','How about going out? / Why don’t we…?','Good idea. / I’d rather stay in.'],
  ['Xin phép / nhờ','May I…? / Could you…?','Of course. / Sure, no problem.'],
  ['Mind','Would you mind if I opened the window? / Do you mind opening…?','No, go ahead. / Not at all. (đồng ý)'],
  ['Ý kiến','I think… / In my opinion…','I agree. / I partly agree. / I don’t think so.'],
  ['Khen, chúc mừng, cảm ơn, xin lỗi','Well done! / Congratulations! / Thank you. / I’m sorry.','Thank you. / You’re welcome. / Never mind.'],
  ['Gặp lần đầu, tặng quà, tin vui, bữa ăn','Nice to meet you. / This is for you. / Great news! / Enjoy your meal!','Nice to meet you too. / Thank you so much.']]},
 {h:'Hỏi đường, mua sắm, nhà hàng, khách sạn, sân bay',cols:['Tình huống','Mẫu hỏi','Mẫu đáp'],rows:[
  ['Hỏi đường','Excuse me, how can I get to the station?','Go straight and turn left.'],
  ['Mua sắm','How much is it? Can I try it on?','It’s… The fitting room is over there.'],
  ['Nhà hàng','A table for two, please. / The bill, please.','Certainly. Here you are.'],
  ['Khách sạn','I have a reservation under the name…','May I see your passport, please?'],
  ['Sân bay','Where is the check-in desk for…?','It’s on the second floor.']]}]},
30:{tables:[
 {h:'Thành ngữ theo nhóm hình thức',cols:['Nhóm','Thành ngữ','Nghĩa'],rows:[
  ['Danh từ/tính từ/động từ','a piece of cake; break the ice; hit the books; call it a day','việc rất dễ; phá ngượng; bắt đầu học; kết thúc hôm nay'],
  ['Cụm giới từ','in the long run; on cloud nine; under the weather; once in a blue moon','về lâu dài; vô cùng hạnh phúc; không khỏe; rất hiếm'],
  ['Màu sắc','feel blue; green with envy; out of the blue; a white lie','buồn; ghen tị; bất ngờ; lời nói dối vô hại'],
  ['Bộ phận cơ thể','cost an arm and a leg; learn by heart; keep an eye on; break a leg','rất đắt; học thuộc; trông chừng; chúc may mắn'],
  ['Tục ngữ','practice makes perfect; better late than never; actions speak louder than words','có công mài sắt; muộn còn hơn không; hành động hơn lời nói']]}]}
};
function unitRichHtml(u) {
  const rich = UNIT_BOOK_RICH[u[0]];
  if (!rich || !rich.tables || !rich.tables.length) return '';
  return '<div class="unit-rich" id="unit-rich">'
    + rich.tables.map(t => '<h4 class="unit-rich-h">' + esc(t.h) + '</h4><div class="unit-table-wrap"><table class="unit-table unit-class-table"><thead><tr>'
      + t.cols.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
      + t.rows.map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('')
      + '</tbody></table></div>').join('') + '</div>';
}

function unitDetail(u) { return UNIT_DETAIL[u[0]] || { intro: '', sections: [], table: null, mistakes: [], quiz: [], fill: [], arrange: [], tf: [] }; }
function unitTabsHtml(u) {
  return `<div class="unit-tabs" id="unitTabs" role="tablist"><button type="button" class="tabs-mini-toggle" aria-label="Mở các tab" aria-expanded="false" onclick="toggleTabsMini(this)">☰</button>${UNIT_TABS.map(([id, ic, name]) =>
    `<button role="tab" class="${unitTab === id ? 'on' : ''}" onclick="openUnit(${u[0]},'${id}',false,true)">${jjIcon(ic, 18)} ${esc(name)}</button>`).join('')}</div>`;
}
function unitExamplesHtml(u, examples, secIdx) {
  return `<div class="lesson-patterns">${examples.map((ex, ei) => `<div class="lesson-pattern"><div class="lp-text"><b>${esc(unitText(ex[0], ex[0] + ' ' + ex[1]))}</b><span class="mut">${esc(unitText(ex[1], ex[0] + ' ' + ex[1]))}</span></div>
    <span class="lp-btns"><button class="speak-btn" onclick="speakUnitDetail(${u[0]},${secIdx},${ei})">${jjIcon('volume', 17)} Nghe</button></span></div>`).join('')}</div>`;
}
window.speakUnitDetail = function (n, si, ei) {
  const u = unitByNo(n); if (!u) return;
  const ex = unitDetail(u).sections[si] && unitDetail(u).sections[si][2][ei];
  if (ex) speak(unitText(ex[0], ex[0] + ' ' + ex[1]));
};
window.openUnit = function (n, tab, fromRoute, keepPlace, anchorSec) {
  const u = unitByNo(Number(n));
  if (!u) { view = 'units'; render(); return; }
  unitCur = u[0];
  const keepY = keepPlace ? window.scrollY : 0;
  const dockedClick = !!(keepPlace && document.getElementById('unitTabs') &&
    document.getElementById('unitTabs').classList.contains('dock'));
  if (tab === 'listen' || tab === 'read' || tab === 'write') tab = 'practice';
  if (/^sec\d+$/.test(tab || '')) { anchorSec = Number(tab.slice(3)); tab = 'detail'; }
  unitTab = tab === 'grammar' || tab === 'detail' || tab === 'practice' ? tab : 'grammar';
  view = 'units';
  if (!fromRoute) navPush('unit/' + u[0] + '/' + unitTab);
  renderNav();
  const r = unitRec(u[0]);
  let body = '';
  const det = unitDetail(u);
  if (unitTab === 'grammar') {
    body = `<div class="card lesson-panel">
      <h2>${jjIcon('grammar', 26)} Tổng quan</h2>
      <div class="unit-formula">${esc(u[2])}</div>
      ${unitDeepHtml(u, 'overview')}
      <h3 style="margin-top:20px">${esc(unitSectionHeading(u))}</h3>
      <div class="unit-sec-list">${det.sections.map((sec, i) => `<button class="unit-sec-link" onclick="openUnit(${u[0]},'detail',false,false,${i})"><span class="unit-sec-no">${i + 1}</span><span>${esc(sec[0].replace(/^\d+\.\s*/, ''))}</span><span class="unit-sec-arrow">→</span></button>`).join('')}</div>
      <div class="unit-actions"><button class="btn blue" onclick="openUnit(${u[0]},'detail')">▶ Bài học chi tiết</button></div>
    </div>`;
  } else if (unitTab === 'detail') {
    const mistakesHtml = det.mistakes.length ? `<h3 style="margin-top:22px">Lỗi thường gặp với ${esc(unitTopic(u))}</h3>
      <div class="unit-mistakes">${det.mistakes.map(m => `<div class="unit-mistake">
        <div class="um-wrong">✕ ${esc(unitText(m[0], m[0] + ' ' + m[1] + ' ' + m[2]))}</div>
        <div class="um-right">✓ ${esc(unitText(m[1], m[0] + ' ' + m[1] + ' ' + m[2]))}</div>
        <div class="mut">${esc(m[2])}</div></div>`).join('')}</div>` : '';
    body = `<div class="card lesson-panel">
      <h2>${jjIcon('read', 26)} Bài học chi tiết</h2>
      ${unitDeepHtml(u, 'detail')}
      <h3 style="margin-top:24px">${esc(unitSectionHeading(u))}</h3>
      ${det.sections.map((sec, si) => `<div class="unit-sec-block" id="unit-sec-${si}">
        <h3 class="unit-sec-title"><span class="unit-sec-no">${si + 1}</span> ${esc(sec[0].replace(/^\d+\.\s*/, ''))}</h3>
        <p class="unit-intro">${esc(sec[1])}</p>
        ${unitExamplesHtml(u, sec[2], si)}
      </div>`).join('')}
      ${unitRichHtml(u)}
      ${mistakesHtml}
      <div class="unit-actions">
        <button class="btn ghost" onclick="openUnit(${u[0]},'grammar')">← Tổng quan</button>
        <button class="btn blue" onclick="openUnit(${u[0]},'practice')">Sang Bài tập áp dụng →</button>
      </div>
    </div>`;
  } else if (unitTab === 'practice') {
    const rd = u[6], wr = u[7];
    const bookPlan = BOOK_PLAN[u[0]] || [0,0,0,0];
    const bookTotal = bookPlan.reduce((a, b) => a + b, 0);
    body = `<div class="card lesson-panel" style="margin-bottom:18px">
      <div class="unit-actions" style="flex-wrap:wrap">
        ${bookPlan[0] ? `<button class="btn blue" onclick="startUnitQuiz(${u[0]},'bookG')">▶ I. Grammar (${bookPlan[0]} câu)</button>` : ''}
        ${bookPlan[1] ? `<button class="btn blue" onclick="startUnitQuiz(${u[0]},'bookL')">▶ II. Listening & Speaking (${bookPlan[1]} câu)</button>` : ''}
        ${bookPlan[2] ? `<button class="btn blue" onclick="startUnitQuiz(${u[0]},'bookR')">▶ III. Reading (${bookPlan[2]} câu)</button>` : ''}
        ${bookPlan[3] ? `<button class="btn blue" onclick="startUnitQuiz(${u[0]},'bookW')">▶ IV. Writing (${bookPlan[3]} câu)</button>` : ''}
        <button class="btn" onclick="startUnitQuiz(${u[0]},'bookAll')">▶ Tổng hợp (${bookTotal} câu)</button>
      </div></div>
`;
  }
  const prev = unitByNo(u[0] - 1), next = unitByNo(u[0] + 1);
  $('#main').innerHTML = `<div class="card lesson-hero"><h2>Unit ${u[0]}. ${esc(u[1])}</h2>
    <div class="mut" style="margin-top:6px">${r.done ? '✓ Đã hoàn thành · ' : ''}${r.best != null ? 'Điểm tổng hợp cao nhất ' + r.best + '%' : ''}</div>
    <div class="unit-actions"><button class="btn" onclick="startUnitQuiz(${u[0]},'bookAll')">▶ Tổng hợp Unit (${(BOOK_PLAN[u[0]] || []).reduce((a, b) => a + b, 0)} câu)</button>
    <button class="btn ghost" onclick="go('units')">Tất cả Unit</button></div></div>
    ${unitTabsHtml(u)}${body}
    <div class="lesson-navbtns">${prev ? `<button class="btn ghost" onclick="openUnit(${prev[0]})">← Unit ${prev[0]}</button>` : '<span></span>'}
    ${next ? `<button class="btn blue" onclick="openUnit(${next[0]})">Unit ${next[0]} →</button>` : ''}</div>`;
  initUnitTabsDock();
  if (anchorSec != null && document.getElementById('unit-sec-' + anchorSec)) {
    const el = document.getElementById('unit-sec-' + anchorSec);
    window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 90));
    initUnitTabsDock();
  } else if (dockedClick) { scrollToTabContent('unitTabsSpacer'); initUnitTabsDock(); }
  else if (keepPlace) { window.scrollTo(0, keepY); initUnitTabsDock(); }
  else window.scrollTo(0, 0);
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
  speak(unitText(text, kind === 'ex' ? u[4][idx][0] + ' ' + u[4][idx][1] : text));
};
window.speakUnitLine = function (n, ti, li) {
  const u = unitByNo(n); if (!u) return;
  const line = u[5][ti][1][li];
  const dctx = u[5][ti][1].map(l => l[1] + ' ' + l[2]).join(' ');
  speak((line[0] === 'B' ? 'Man: ' : 'Woman: ') + unitText(line[1], dctx));
};
window.speakUnitDialogue = function (n, ti, slow) {
  const u = unitByNo(n); if (!u) return;
  const dctx2 = u[5][ti][1].map(l => l[1] + ' ' + l[2]).join(' ');
  const text = u[5][ti][1].map(line => (line[0] === 'B' ? 'Man: ' : 'Woman: ') + unitText(line[1], dctx2)).join(' ');
  speak(text, slow);
};

/* ===== Bai tap theo sach (29/12/2026): dung y het dang bai, so luong,
   cau truc va do kho tung Unit theo sach, cau hoi soan moi tuong
   duong (khong chep nguyen van). Moi cau deu co giai thich + dich nghia.
   So cau [Grammar, Listening&Speaking, Reading, Writing] doi chieu truc
   tiep tu sach 492 trang. ===== */
const BOOK_PLAN = {
  1:[15,0,12,40],2:[85,5,40,50],3:[60,5,18,43],4:[50,10,22,47],5:[30,5,33,51],
  6:[15,5,53,41],7:[20,6,36,46],8:[15,5,36,60],9:[25,5,47,36],10:[25,6,37,31],
  11:[10,22,41,60],12:[35,22,38,34],13:[60,21,29,45],14:[15,22,23,51],15:[100,19,33,41],
  16:[70,21,28,41],17:[80,21,28,35],18:[25,36,53,62],19:[40,21,27,31],20:[50,19,18,41],
  21:[40,18,27,31],22:[30,17,22,41],23:[30,17,26,36],24:[50,17,23,36],25:[50,17,21,31],
  26:[20,17,24,36],27:[46,17,22,50],28:[0,10,12,21],29:[0,5,30,38],30:[15,5,15,10]
};
const BOOK_TASKS = {
  1:'Grammar: xác định S/V/O/C/A (15) · Reading: nối nửa câu (10), sắp xếp hội thoại (2) · Writing: viết giờ bằng chữ (10), điền chữ cái còn thiếu (30)',
  2:'Grammar Ex1–8: điền/chọn đại từ nhân xưng, sở hữu, phản thân, bất định, chỉ định, từ để hỏi, quan hệ (85) · Nghe khoanh câu đáp (5) · Reading 3 đoạn: cloze, đúng/sai, trả lời, tìm từ (40) · Writing: thay danh từ bằng đại từ, viết lại câu, số nhiều, viết câu từ gợi ý (50)',
  3:'Grammar: điền a/an/the/không mạo từ (20) + trắc nghiệm mạo từ (40) · Nghe chọn đáp án (5) · Reading 3 đoạn (18) · Writing: sửa lỗi mạo từ, dịch, thêm mạo từ viết lại câu, trả lời về bản thân (43)',
  4:'Grammar: trắc nghiệm lượng từ (50) · Nghe khoanh đúng giá (10) · Reading 2 đoạn cloze + đọc hiểu (22) · Writing: viết câu từ gợi ý, few/little, another/other, most/almost (47)',
  28:'Practice: nghe đánh số thứ tự câu giao tiếp (10) · sắp xếp hội thoại (6) · điền biểu mẫu từ ghi chú/vé (5) · chọn câu đáp (15) · Right/Wrong/Doesn’t say (7)',
  29:'Practice: nghe nối người–tình huống (5) · chọn câu đáp đúng (30) · hoàn thành hội thoại từ ngân hàng câu (15) · hoàn thành lượt lời từ từ gợi ý (23)',
  30:'Practice: nghe chọn thành ngữ (5) · nối hai nửa câu thành ngữ (10) · dịch dùng thành ngữ (10) · điền thành ngữ có giới từ (15) · đọc đoạn trả lời (5)'
};
function bookTasksText(u) {
  if (BOOK_TASKS[u[0]]) return BOOK_TASKS[u[0]];
  const plan = BOOK_PLAN[u[0]];
  return 'I. Grammar — Bài tập áp dụng (' + plan[0] + ' câu: chia dạng đúng, chọn đáp án, viết lại câu gần nghĩa) · '
    + 'II. Listening and Speaking — 2 hội thoại, hỏi–đáp mẫu + nghe chọn/nối/điền chỗ trống (' + plan[1] + ' câu) · '
    + 'III. Reading — 3 đoạn: cloze, đúng/sai, trả lời, nối, tìm từ theo nghĩa, điền tóm tắt (' + plan[2] + ' câu) · '
    + 'IV. Writing — viết câu từ gợi ý, sửa lỗi, dịch, viết lại/nối câu, đoạn văn mẫu (' + plan[3] + ' câu)';
}
function unitExamplesAll(u) {
  const seen = new Set(); const out = [];
  const add = ex => { if (ex && ex[0] && !seen.has(ex[0])) { seen.add(ex[0]); out.push(ex); } };
  u[4].forEach(add);
  unitDetail(u).sections.forEach(sec => (sec[2] || []).forEach(add));
  return out;
}
const BOOK_VERBS = ['am','is','are','was','were','be','been','being','have','has','had','do','does','did','can','could','will','would','shall','should','may','might','must','go','goes','went','come','comes','came','get','gets','got','make','makes','made','take','takes','took','see','sees','saw','know','knows','knew','think','thinks','thought','want','wants','wanted','like','likes','liked','live','lives','lived','work','works','worked','study','studies','studied','play','plays','played','read','reads','write','writes','wrote','speak','speaks','spoke','help','helps','helped','give','gives','gave','buy','buys','bought','eat','eats','ate','drink','drinks','drank','sleep','sleeps','slept','teach','teaches','taught','learn','learns','learned','visit','visits','visited','travel','travels','traveled','watch','watches','watched','listen','listens','listened','look','looks','looked','feel','feels','felt','seem','seems','seemed','become','becomes','became','keep','keeps','kept','let','lets','begin','begins','began','show','shows','showed','hear','hears','heard','run','runs','ran','move','moves','moved','bring','brings','brought','happen','happens','happened','write','sit','sits','sat','stand','stands','stood','lose','loses','lost','pay','pays','paid','meet','meets','met','continue','continues','continued','set','sets','learn','change','changes','changed','lead','leads','led','understand','understands','understood','follow','follows','followed','stop','stops','stopped','create','creates','created','allow','allows','allowed','add','adds','added','spend','spends','spent','grow','grows','grew','open','opens','opened','walk','walks','walked','win','wins','won','offer','offers','offered','remember','remembers','remembered','love','loves','loved','consider','considers','considered','appear','appears','appeared','buy','wait','waits','waited','serve','serves','served','die','dies','died','send','sends','sent','build','builds','built','stay','stays','stayed','fall','falls','fell','cut','cuts','reach','reaches','reached','kill','kills','killed','remain','remains','remained'];
function bookWords(en) { return String(en).replace(/[.!?,;:"“”]/g, '').split(/\s+/).filter(Boolean); }
function bookWhy(ex, extra, grammar) {
  return (grammar ? 'Ngữ pháp: ' + grammar + '. ' : '')
    + (extra ? extra + ' ' : '') + 'Câu đúng: “' + ex[0] + '” Dịch: “' + ex[1] + '”';
}
function bookBlank(ex, variant) {
  const words = bookWords(ex[0]);
  const target = /^(a|an|the|am|is|are|was|were|be|been|being|have|has|had|do|does|did|can|could|will|would|shall|should|may|might|must|in|on|at|to|for|from|with|without|of|by|about|after|before|since|until|during|between|among|through|into|over|under|i|you|he|she|it|we|they|me|him|her|us|them|my|your|his|its|our|their|mine|yours|hers|ours|theirs|myself|yourself|himself|herself|itself|ourselves|themselves|some|any|much|many|few|little|each|every|both|either|neither|all|none|another|other|and|but|or|so|because|although|though|if|unless|when|while|who|whom|whose|which|that|where|why|how|not|no|very|too|enough|more|most|less|least|than|as)$/i;
  let cand = words.map((w, i) => [w, i]).filter(([w, i]) => target.test(w) && !(i > 0 && /^[A-Z]/.test(w)));
  if (!cand.length) cand = words.map((w, i) => [w, i]).filter(([w, i]) => w.length >= 3 && !(i > 0 && /^[A-Z]/.test(w)));
  const pick = cand.length ? cand[Math.abs(variant) % cand.length] : [words[words.length - 1], words.length - 1];
  const blanked = words.map((w, i) => i === pick[1] ? '_____' : w).join(' ') + (/[?]$/.test(ex[0]) ? '?' : '.');
  return { word: pick[0], blanked, words, at: pick[1] };
}
function bookWordPool(u) {
  const pool = [];
  unitExamplesAll(u).forEach(ex => bookWords(ex[0]).forEach(w => { if (w.length >= 3) pool.push(w); }));
  return pool;
}
const BOOK_WORDFORM = [
  ['happy','happiness','niềm hạnh phúc'],['careful','carefully','một cách cẩn thận'],['decide','decision','quyết định'],
  ['educate','education','giáo dục'],['important','importance','tầm quan trọng'],['develop','development','sự phát triển'],
  ['different','difference','sự khác biệt'],['possible','possibly','có thể'],['beauty','beautiful','đẹp'],
  ['danger','dangerous','nguy hiểm'],['success','successful','thành công'],['use','useful','hữu ích'],
  ['inform','information','thông tin'],['invite','invitation','lời mời'],['collect','collection','bộ sưu tập'],
  ['pollute','pollution','sự ô nhiễm'],['act','active','năng động'],['create','creative','sáng tạo'],
  ['nation','national','thuộc quốc gia'],['tradition','traditional','truyền thống'],['comfort','comfortable','thoải mái'],
  ['health','healthy','khỏe mạnh'],['friend','friendly','thân thiện'],['quick','quickly','một cách nhanh chóng'],
  ['slow','slowly','một cách chậm rãi'],['easy','easily','một cách dễ dàng'],['strong','strength','sức mạnh'],
  ['long','length','chiều dài'],['wide','width','chiều rộng'],['deep','depth','độ sâu']
];
const BOOK_IDIOMS = [
  ['break the ice','phá vỡ sự ngượng ngùng ban đầu'],['piece of cake','việc rất dễ'],['under the weather','cảm thấy không khỏe'],
  ['once in a blue moon','rất hiếm khi'],['hit the books','bắt đầu học chăm chỉ'],['cost an arm and a leg','rất đắt'],
  ['let the cat out of the bag','lỡ tiết lộ bí mật'],['raining cats and dogs','mưa như trút nước'],
  ['the ball is in your court','đến lượt bạn quyết định'],['break a leg','chúc may mắn (trước buổi biểu diễn)'],
  ['call it a day','kết thúc công việc hôm nay'],['on cloud nine','vô cùng hạnh phúc'],
  ['a blessing in disguise','điều tưởng xấu hóa ra lại tốt'],['beat around the bush','nói vòng vo'],
  ['better late than never','muộn còn hơn không'],['actions speak louder than words','hành động quan trọng hơn lời nói'],
  ['practice makes perfect','có công mài sắt có ngày nên kim'],['time flies','thời gian trôi nhanh'],
  ['easy come, easy go','dễ đến dễ đi'],['no pain, no gain','không vất vả không thành công'],['feel blue','cảm thấy buồn'],['green with envy','ghen tị'],['out of the blue','bất ngờ, không báo trước'],['a white lie','lời nói dối vô hại'],['learn by heart','học thuộc lòng'],['keep an eye on','trông chừng, để mắt tới'],['in the long run','về lâu dài'],['a blessing in disguise','điều tưởng xấu hóa ra tốt']
];
function bookGen(u, part, count, sharedSeen, seed) {
  const runSeed = seed == null ? freshSeed() : seed;
  const det = unitDetail(u);
  const exs = unitExamplesAll(u);
  const lines = []; u[5].forEach(t => t[1].forEach(l => lines.push(l)));
  const rdSents = String(u[6][1]).split(/(?<=[.!?])\s+/).filter(x => x.length > 12);
  const wordPool = bookWordPool(u);
  const viSents = String(u[6][2]).split(/(?<=[.!?])\s+/).filter(x => x.length > 5);
  const rdVi = sent => {
    const at = rdSents.indexOf(sent);
    return (at >= 0 && viSents.length === rdSents.length) ? viSents[at] : '';
  };
  const exGrammar = {};
  det.sections.forEach(sec => (sec[2] || []).forEach(ex => {
    exGrammar[ex[0]] = String(sec[0]).replace(/^\d+\.\s*/, '') + ' — cấu trúc ' + u[2];
  }));
  const whyEx = (ex, extra) => {
    const sig = (String(ex[0]).match(/\b(yesterday|last night|last week|last year|ago|since|for|already|just|ever|never|yet|always|usually|often|sometimes|now|right now|at the moment|tomorrow|next week|before|after|by the time|while|when|unless|although|because)\b/i) || [])[0];
    return bookWhy(ex, (sig ? 'Dấu hiệu trong câu: “' + sig + '”. ' : '') + (extra || ''), exGrammar[ex[0]] || (u[1] + ' — cấu trúc ' + u[2]));
  };
  const qs = []; const seen = sharedSeen || new Set();
  const push = q => {
    if (!q || !q.q || !q.why) return false;
    const key = questionKey(q);
    if (seen.has(key)) return false;
    seen.add(key); qs.push(q); return true;
  };
  const salt = { grammar: 0, listen: 3, read: 5, write: 7 }[part] || 0;
  const variantEx = (ex, v) => {
    if (!v) return ex;
    // Chi doi ten khi cau co dung mot nhan vat mau: cau hai nhan vat
    // (Both Lan and Anna...) giu nguyen, tranh trung ten. Khong ghep
    // duoi cau (every morning/at school...) vi de thanh cau vo nghia.
    if (sampleNamesIn(ex[0] + ' ' + ex[1]).size !== 1) return ex;
    const male = ['David','Minh','Tom','John','David'];
    const female = ['Lan','Anna','Mary','Sara','Emma'];
    const names = male.concat(female);
    const found = names.find(n => new RegExp('\\b' + n + '\\b').test(ex[0]));
    if (!found) return ex;
    // Giu dung gioi tinh neu cau co dai tu he/she/his/her hoac anh ay/co ay.
    const gendered = /\b(he|she|his|her|him|herself|himself)\b/i.test(ex[0]) || /(anh ấy|cô ấy|chị ấy|em gái|anh trai)/.test(ex[1]);
    const pool = gendered ? (male.includes(found) ? male : female) : names;
    const repl = pool[(pool.indexOf(found) + v) % pool.length];
    if (repl === found) return ex;
    const re = new RegExp('\\b' + found + '\\b', 'g');
    return [ex[0].replace(re, repl), ex[1].replace(re, repl)];
  };
  const exAt = i => {
    const idx = ((Math.abs(i + salt * 101 + u[0] * 17 + (runSeed % 100003)) * 2654435761) >>> 0) % (exs.length * 7);
    return variantEx(exs[idx % exs.length], Math.floor(idx / exs.length) % 7);
  };
  const otherEx = (ex, i) => exs.filter(e => e[0] !== ex[0])[(Math.abs(i * 5 + 1)) % Math.max(1, exs.length - 1)] || ex;
  const otherExs = (ex, i, count) => {
    const pool = exs.filter(e => e[0] !== ex[0] && e[1] !== ex[1]);
    const out = []; const seenEn = new Set(), seenVi = new Set();
    for (let k = 0; k < pool.length && out.length < (count || 6); k++) {
      const e = pool[(Math.abs(i * 5 + 1) + k * 7) % pool.length];
      if (seenEn.has(e[0]) || seenVi.has(e[1])) continue;
      seenEn.add(e[0]); seenVi.add(e[1]); out.push(e);
    }
    return out;
  };
  function mcq(type, skill, q, correct, wrongs, why, seed, extra) {
    const o = mkOpts(correct, wrongs, seed);
    const need = /True\/False\/Not Given/.test(type) ? 3 : /True\/False/.test(type) ? 2 : 4;
    if (o.opts.length < need) return false;
    return push(Object.assign({ type, skill, q, opts: o.opts, ans: o.ans, why }, extra || {}));
  }
  function typed(type, skill, q, accept, why, extra) {
    const base = Array.isArray(accept) ? accept.slice() : [accept];
    base.slice().forEach(a => {
      const t = String(a);
      const pairs = [[/\bdo not\b/gi, "don't"], [/\bdoes not\b/gi, "doesn't"], [/\bdid not\b/gi, "didn't"],
        [/\bis not\b/gi, "isn't"], [/\bare not\b/gi, "aren't"], [/\bwas not\b/gi, "wasn't"], [/\bwere not\b/gi, "weren't"],
        [/\bwill not\b/gi, "won't"], [/\bcannot\b/gi, "can't"], [/\bI am\b/g, "I'm"], [/\bIt is\b/g, "It's"]];
      pairs.forEach(([re, rep]) => { const v = t.replace(re, rep); if (v !== t && !base.includes(v)) base.push(v); });
    });
    return push(Object.assign({ type, skill, q, accept: base, why }, extra || {}));
  }
  let missingSeq = Math.abs(runSeed) % 17;
  const makers = {
    quizMcq(i) {
      const all = u[8].concat(det.quiz);
      const q = all[i % all.length];
      const round = Math.floor(i / all.length);
      if (round === 0) return mcq('I. Grammar — chọn đáp án đúng', 'Ngữ pháp', q[0], q[1][q[2]], q[1].filter((_, j) => j !== q[2]), q[3], u[0] * 1000 + i * 7);
      const ex = exAt(i + round * 11); const b = bookBlank(ex, i + round);
      return mcq('I. Grammar — chọn đáp án đúng', 'Ngữ pháp', 'Chọn từ đúng hoàn thành câu: “' + b.blanked + '”', b.word,
        distractors(wordPool, b.word, 3, u[0] * 1100 + i), whyEx(ex, 'Từ đúng là “' + b.word + '”.'), u[0] * 1200 + i);
    },
    blankMcq(i) {
      const ex = exAt(i); const b = bookBlank(ex, i * 3 + 1);
      return mcq('Điền từ vào chỗ trống', 'Ngữ pháp', 'Điền từ thích hợp: “' + b.blanked + '”', b.word,
        distractors(wordPool, b.word, 3, u[0] * 1300 + i), whyEx(ex, 'Từ đúng là “' + b.word + '”.'), u[0] * 1400 + i);
    },
    fillTyped(i) {
      const ex = exAt(i + 2); const b = bookBlank(ex, i * 5 + 2);
      return typed('Chia/điền dạng đúng của từ', 'Ngữ pháp',
        'Điền dạng đúng của từ còn thiếu (gợi ý nghĩa cả câu: “' + ex[1] + '”): “' + b.blanked + '”', b.word,
        whyEx(ex, 'Từ đúng là “' + b.word + '”.'));
    },
    meaning(i) {
      const ex = exAt(i + 4);
      return mcq('Hiểu nghĩa câu', 'Đọc', 'Câu “' + ex[0] + '” nghĩa là gì?', ex[1],
        otherExs(ex, i, 6).map(e => e[1]),
        whyEx(ex, ''), u[0] * 1500 + i);
    },
    correctSentence(i) {
      const ex = exAt(i + 6); const words = bookWords(ex[0]);
      if (words.length < 4) return makers.meaning(i);
      const variants = [];
      for (let j = 1; j < words.length - 1 && variants.length < 3; j++) {
        const w = words.slice(); const t = w[j]; w[j] = w[j + 1]; w[j + 1] = t;
        const v = w.join(' ') + '.'; if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      for (let t = 0; t < 24 && variants.length < 3; t++) {
        const v = shuffle(words, u[0] * 1600 + i * 31 + t * 7).join(' ') + '.';
        if (v !== ex[0] && !variants.includes(v)) variants.push(v);
      }
      if (variants.length < 3) return makers.meaning(i);
      return mcq('Sửa lỗi — chọn câu đúng', 'Ngữ pháp', 'Câu nào đúng ngữ pháp?', ex[0], variants,
        whyEx(ex, 'Các câu còn lại sai trật tự từ.'), u[0] * 1600 + i);
    },
    errorTyped(i) {
      const ex = exAt(i + 8); const words = bookWords(ex[0]);
      if (words.length < 4) return makers.fillTyped(i);
      const j = 1 + (i % (words.length - 2));
      const w = words.slice(); const t = w[j]; w[j] = w[j + 1]; w[j + 1] = t;
      return typed('Tìm lỗi và viết lại câu đúng', 'Viết',
        'Câu sau có một lỗi trật tự từ. Viết lại câu đúng: “' + w.join(' ') + '.”', ex[0],
        whyEx(ex, 'Hai từ bị đảo vị trí.'));
    },
    rewriteClosest(i) {
      const ex = exAt(i + 10);
      return mcq('Viết lại câu — nghĩa gần nhất', 'Ngữ pháp',
        'Câu tiếng Anh nào diễn đạt đúng nghĩa: “' + ex[1] + '”', ex[0],
        otherExs(ex, i + 1, 6).map(e => e[0]),
        whyEx(ex, ''), u[0] * 1700 + i);
    },
    component(i) {
      // Ngân hàng câu đã phân tích thủ công: luôn đánh dấu cả cụm thành phần,
      // không suy nhãn theo vị trí của một từ đơn lẻ (vd My trong My name
      // là tính từ sở hữu bổ nghĩa cho name; chủ ngữ là cả cụm My name).
      const S = 'Chủ ngữ (S) — người/vật được nói tới hoặc thực hiện hành động';
      const V = 'Động từ (V) — hành động hoặc trạng thái';
      const OC = 'Tân ngữ/Bổ ngữ (O/C) — đối tượng chịu tác động hoặc bổ nghĩa cho chủ ngữ/tân ngữ';
      const A = 'Trạng ngữ (A) — chỉ thời gian/nơi chốn/cách thức';
      const bank = [
        ['[My name] is Lan. L-A-N.', S, 'Cả cụm “My name” là chủ ngữ. Riêng “My” là tính từ sở hữu bổ nghĩa cho danh từ “name”, không phải chủ ngữ đứng một mình.', 'My name is Lan. L-A-N.', 'Tên tôi là Lan. L-A-N.', 'Phân tích cả câu: S = “My name”; V = “is” (động từ nối); C = “Lan” (bổ ngữ chủ ngữ).'],
        ['My name [is] Lan.', V, '“is” là động từ nối (linking verb), nối chủ ngữ “My name” với bổ ngữ “Lan”.', 'My name is Lan.', 'Tên tôi là Lan.', 'Phân tích cả câu: S = “My name”; V = “is” (động từ nối); C = “Lan” (bổ ngữ chủ ngữ).'],
        ['My name is [Lan].', OC, '“Lan” là bổ ngữ chủ ngữ (subject complement) sau động từ nối “is”, cho biết tên của chủ ngữ; đây không phải tân ngữ chịu tác động.', 'My name is Lan.', 'Tên tôi là Lan.', 'Phân tích cả câu: S = “My name”; V = “is” (động từ nối); C = “Lan” (bổ ngữ chủ ngữ).'],
        ['[She] reads English stories every evening.', S, '“She” là đại từ chủ ngữ, chỉ người thực hiện hành động đọc.', 'She reads English stories every evening.', 'Cô ấy đọc truyện tiếng Anh mỗi buổi tối.', 'Phân tích cả câu: S = “She”; V = “reads”; O = “English stories”; A = “every evening”.'],
        ['She [reads] English stories every evening.', V, '“reads” là động từ chính; thêm -s vì chủ ngữ “She” là ngôi thứ ba số ít.', 'She reads English stories every evening.', 'Cô ấy đọc truyện tiếng Anh mỗi buổi tối.', 'Phân tích cả câu: S = “She”; V = “reads”; O = “English stories”; A = “every evening”.'],
        ['She reads [English stories] every evening.', OC, 'Cả cụm “English stories” là tân ngữ trực tiếp, trả lời “reads what?”. Trong cụm, “English” bổ nghĩa cho danh từ chính “stories”.', 'She reads English stories every evening.', 'Cô ấy đọc truyện tiếng Anh mỗi buổi tối.', 'Phân tích cả câu: S = “She”; V = “reads”; O = “English stories”; A = “every evening”.'],
        ['She reads English stories [every evening].', A, '“every evening” là trạng ngữ chỉ thời gian/tần suất, cho biết việc đọc diễn ra khi nào.', 'She reads English stories every evening.', 'Cô ấy đọc truyện tiếng Anh mỗi buổi tối.', 'Phân tích cả câu: S = “She”; V = “reads”; O = “English stories”; A = “every evening”.'],
        ['[The students] are in the classroom.', S, 'Cả cụm “The students” là chủ ngữ; “The” là mạo từ, danh từ chính là “students”.', 'The students are in the classroom.', 'Các học sinh đang ở trong lớp học.', 'Phân tích cả câu: S = “The students”; V = “are”; A = “in the classroom” (nơi chốn).'],
        ['The students [are] in the classroom.', V, '“are” là động từ be chia theo chủ ngữ số nhiều “The students”.', 'The students are in the classroom.', 'Các học sinh đang ở trong lớp học.', 'Phân tích cả câu: S = “The students”; V = “are”; A = “in the classroom” (nơi chốn).'],
        ['Do you speak [English]?', OC, '“English” là tân ngữ trực tiếp của “speak”, trả lời câu hỏi “speak what?” (nói tiếng gì?). Nó không chỉ thời gian, nơi chốn hay cách thức nên không phải trạng ngữ.', 'Do you speak English?', 'Bạn có nói tiếng Anh không?', 'Phân tích cả câu: trợ động từ = “Do”; S = “you”; V = “speak”; O = “English”.'],
        ['They live [in Kyoto].', A, 'Cụm giới từ “in Kyoto” là trạng ngữ chỉ nơi chốn, cho biết họ sống ở đâu.', 'They live in Kyoto.', 'Họ sống ở Kyoto.', 'Phân tích cả câu: S = “They”; V = “live”; A = “in Kyoto” (nơi chốn).'],
        ['[Yesterday], Anna visited her grandmother.', A, '“Yesterday” là trạng ngữ chỉ thời gian đứng đầu câu; nó không phải chủ ngữ dù đứng ở vị trí đầu câu.', 'Yesterday, Anna visited her grandmother.', 'Hôm qua, Anna đã thăm bà của cô ấy.', 'Phân tích cả câu: A = “Yesterday”; S = “Anna”; V = “visited”; O = “her grandmother”.'],
        ['Anna [visited] her grandmother yesterday.', V, '“visited” là động từ chính ở quá khứ đơn, chỉ hành động Anna đã thực hiện.', 'Anna visited her grandmother yesterday.', 'Hôm qua Anna đã thăm bà của cô ấy.', 'Phân tích cả câu: S = “Anna”; V = “visited”; O = “her grandmother”; A = “yesterday”.'],
        ['Anna visited [her grandmother] yesterday.', OC, 'Cả cụm “her grandmother” là tân ngữ trực tiếp. Riêng “her” là tính từ sở hữu bổ nghĩa cho “grandmother”.', 'Anna visited her grandmother yesterday.', 'Hôm qua Anna đã thăm bà của cô ấy.', 'Phân tích cả câu: S = “Anna”; V = “visited”; O = “her grandmother”; A = “yesterday”.'],
        ['[Her grandmother] lives near the school.', S, 'Cả cụm “Her grandmother” là chủ ngữ. Riêng “Her” là tính từ sở hữu bổ nghĩa cho danh từ chính “grandmother”.', 'Her grandmother lives near the school.', 'Bà của cô ấy sống gần trường.', 'Phân tích cả câu: S = “Her grandmother”; V = “lives”; A = “near the school” (nơi chốn).'],
        ['Her grandmother [lives] near the school.', V, '“lives” là động từ chính; thêm -s vì chủ ngữ “Her grandmother” là số ít.', 'Her grandmother lives near the school.', 'Bà của cô ấy sống gần trường.', 'Phân tích cả câu: S = “Her grandmother”; V = “lives”; A = “near the school” (nơi chốn).'],
        ['[The soup] tastes delicious.', S, 'Cả cụm “The soup” là chủ ngữ; “The” là mạo từ, danh từ chính là “soup”.', 'The soup tastes delicious.', 'Món súp có vị ngon.', 'Phân tích cả câu: S = “The soup”; V = “tastes” (động từ nối); C = “delicious”.'],
        ['The soup tastes [delicious].', OC, '“delicious” là bổ ngữ chủ ngữ sau động từ nối “tastes”, mô tả tính chất của “The soup”.', 'The soup tastes delicious.', 'Món súp có vị ngon.', 'Phân tích cả câu: S = “The soup”; V = “tastes” (động từ nối); C = “delicious”.'],
        ['[We] painted the door green.', S, '“We” là đại từ chủ ngữ, chỉ nhóm người thực hiện hành động sơn.', 'We painted the door green.', 'Chúng tôi đã sơn cánh cửa thành màu xanh lá.', 'Phân tích cả câu: S = “We”; V = “painted”; O = “the door”; C = “green” (bổ ngữ tân ngữ).'],
        ['We painted [the door] green.', OC, 'Cả cụm “the door” là tân ngữ trực tiếp, chỉ vật được sơn; “the” là mạo từ, danh từ chính là “door”.', 'We painted the door green.', 'Chúng tôi đã sơn cánh cửa thành màu xanh lá.', 'Phân tích cả câu: S = “We”; V = “painted”; O = “the door”; C = “green” (bổ ngữ tân ngữ).'],
        ['We painted the door [green].', OC, '“green” là bổ ngữ tân ngữ (object complement), cho biết kết quả/trạng thái của “the door” sau khi sơn.', 'We painted the door green.', 'Chúng tôi đã sơn cánh cửa thành màu xanh lá.', 'Phân tích cả câu: S = “We”; V = “painted”; O = “the door”; C = “green” (bổ ngữ tân ngữ).'],
        ['[Minh] gave Anna a new book.', S, '“Minh” là chủ ngữ, người thực hiện hành động tặng.', 'Minh gave Anna a new book.', 'Minh đã tặng Anna một cuốn sách mới.', 'Phân tích cả câu: S = “Minh”; V = “gave”; O gián tiếp = “Anna”; O trực tiếp = “a new book”.'],
        ['Minh [gave] Anna a new book.', V, '“gave” là động từ chính ở quá khứ đơn của “give”.', 'Minh gave Anna a new book.', 'Minh đã tặng Anna một cuốn sách mới.', 'Phân tích cả câu: S = “Minh”; V = “gave”; O gián tiếp = “Anna”; O trực tiếp = “a new book”.'],
        ['Minh gave [Anna] a new book.', OC, '“Anna” là tân ngữ gián tiếp, chỉ người nhận cuốn sách.', 'Minh gave Anna a new book.', 'Minh đã tặng Anna một cuốn sách mới.', 'Phân tích cả câu: S = “Minh”; V = “gave”; O gián tiếp = “Anna”; O trực tiếp = “a new book”.'],
        ['Minh gave Anna [a new book].', OC, 'Cả cụm “a new book” là tân ngữ trực tiếp, chỉ vật được tặng; “a” là mạo từ và “new” bổ nghĩa cho danh từ chính “book”.', 'Minh gave Anna a new book.', 'Minh đã tặng Anna một cuốn sách mới.', 'Phân tích cả câu: S = “Minh”; V = “gave”; O gián tiếp = “Anna”; O trực tiếp = “a new book”.'],
        ['They arrived [at the station] at noon.', A, 'Cụm giới từ “at the station” là trạng ngữ chỉ nơi chốn, cho biết họ đến đâu.', 'They arrived at the station at noon.', 'Họ đến nhà ga vào buổi trưa.', 'Phân tích cả câu: S = “They”; V = “arrived”; A nơi chốn = “at the station”; A thời gian = “at noon”.'],
        ['They arrived at the station [at noon].', A, 'Cụm giới từ “at noon” là trạng ngữ chỉ thời gian, cho biết họ đến lúc nào.', 'They arrived at the station at noon.', 'Họ đến nhà ga vào buổi trưa.', 'Phân tích cả câu: S = “They”; V = “arrived”; A nơi chốn = “at the station”; A thời gian = “at noon”.'],
        ['[Learning English] takes time.', S, 'Cả cụm danh động từ “Learning English” là chủ ngữ; “English” là tân ngữ của “Learning” trong cụm này.', 'Learning English takes time.', 'Học tiếng Anh cần thời gian.', 'Phân tích cả câu: S = “Learning English”; V = “takes”; O = “time”.'],
        ['Learning English [takes] time.', V, '“takes” là động từ chính; chia số ít vì chủ ngữ là cả cụm “Learning English”.', 'Learning English takes time.', 'Học tiếng Anh cần thời gian.', 'Phân tích cả câu: S = “Learning English”; V = “takes”; O = “time”.'],
        ['Learning English takes [time].', OC, '“time” là tân ngữ trực tiếp của “takes”, trả lời “takes what?”.', 'Learning English takes time.', 'Học tiếng Anh cần thời gian.', 'Phân tích cả câu: S = “Learning English”; V = “takes”; O = “time”.'],
        ['She speaks English [fluently].', A, '“fluently” là trạng ngữ chỉ cách thức, bổ nghĩa cho động từ “speaks” và cho biết cô ấy nói như thế nào.', 'She speaks English fluently.', 'Cô ấy nói tiếng Anh lưu loát.', 'Phân tích cả câu: S = “She”; V = “speaks”; O = “English”; A cách thức = “fluently”.'],
        ['[It] is raining now.', S, '“It” là chủ ngữ giả (dummy subject) trong câu nói về thời tiết; câu vẫn cần chủ ngữ hình thức dù “It” không chỉ một vật cụ thể.', 'It is raining now.', 'Bây giờ trời đang mưa.', 'Phân tích cả câu: S = “It” (chủ ngữ giả); V = “is raining”; A = “now”.'],
        ['It is raining [now].', A, '“now” là trạng ngữ chỉ thời gian, cho biết mưa đang diễn ra lúc này.', 'It is raining now.', 'Bây giờ trời đang mưa.', 'Phân tích cả câu: S = “It” (chủ ngữ giả); V = “is raining”; A = “now”.'],
        ['The teacher made [the lesson] easy.', OC, 'Cả cụm “the lesson” là tân ngữ trực tiếp; “the” là mạo từ, danh từ chính là “lesson”.', 'The teacher made the lesson easy.', 'Giáo viên đã làm cho bài học trở nên dễ hiểu.', 'Phân tích cả câu: S = “The teacher”; V = “made”; O = “the lesson”; C = “easy” (bổ ngữ tân ngữ).'],
        ['The teacher made the lesson [easy].', OC, '“easy” là bổ ngữ tân ngữ, mô tả trạng thái/kết quả của “the lesson”.', 'The teacher made the lesson easy.', 'Giáo viên đã làm cho bài học trở nên dễ hiểu.', 'Phân tích cả câu: S = “The teacher”; V = “made”; O = “the lesson”; C = “easy” (bổ ngữ tân ngữ).'],
        ['[Our teacher] helps us after class.', S, 'Cả cụm “Our teacher” là chủ ngữ. Riêng “Our” là tính từ sở hữu bổ nghĩa cho danh từ chính “teacher”.', 'Our teacher helps us after class.', 'Giáo viên của chúng tôi giúp chúng tôi sau giờ học.', 'Phân tích cả câu: S = “Our teacher”; V = “helps”; O = “us”; A = “after class”.'],
        ['Our teacher helps [us] after class.', OC, '“us” là đại từ tân ngữ trực tiếp, chỉ người được giúp; dạng chủ ngữ tương ứng là “we”.', 'Our teacher helps us after class.', 'Giáo viên của chúng tôi giúp chúng tôi sau giờ học.', 'Phân tích cả câu: S = “Our teacher”; V = “helps”; O = “us”; A = “after class”.'],
        ['She is [a doctor].', OC, 'Cả cụm “a doctor” là bổ ngữ chủ ngữ sau động từ nối “is”, cho biết nghề nghiệp của “She”; đây không phải tân ngữ chịu tác động.', 'She is a doctor.', 'Cô ấy là bác sĩ.', 'Phân tích cả câu: S = “She”; V = “is” (động từ nối); C = “a doctor”.'],
        ['He looks [tired].', OC, '“tired” là bổ ngữ chủ ngữ sau động từ nối “looks”, mô tả trạng thái của “He”.', 'He looks tired.', 'Anh ấy trông mệt.', 'Phân tích cả câu: S = “He”; V = “looks” (động từ nối); C = “tired”.'],
        ['[Birds] fly in the sky.', S, '“Birds” là chủ ngữ số nhiều, chỉ chủ thể thực hiện hành động bay.', 'Birds fly in the sky.', 'Chim bay trên bầu trời.', 'Phân tích cả câu: S = “Birds”; V = “fly”; A = “in the sky”.'],
        ['Birds fly [in the sky].', A, 'Cụm giới từ “in the sky” là trạng ngữ chỉ nơi chốn, cho biết chim bay ở đâu.', 'Birds fly in the sky.', 'Chim bay trên bầu trời.', 'Phân tích cả câu: S = “Birds”; V = “fly”; A = “in the sky”.']
      ];
      const item = bank[Math.abs(Math.floor(i / 37) - 1) % bank.length];
      return mcq('Xác định thành phần câu S/V/O/C/A', 'Ngữ pháp',
        'Trong câu “' + item[0] + '”, phần trong ngoặc [ ] là thành phần nào?', item[1],
        [S, V, OC, A].filter(x => x !== item[1]),
        whyEx([item[3], item[4]], item[2] + ' ' + item[5]), u[0] * 1800 + i);
    },
    matching(i) {
      const ex = exAt(i + 14); const words = bookWords(ex[0]);
      if (words.length < 5) return makers.meaning(i);
      const cut = Math.max(2, Math.floor(words.length / 2));
      const punct = /[?!]$/.test(ex[0]) ? ex[0].slice(-1) : '.';
      const head = words.slice(0, cut).join(' '), tail = words.slice(cut).join(' ') + punct;
      const tails = otherExs(ex, i, 8).map(e2 => { const w2 = bookWords(e2[0]); return w2.slice(Math.max(2, Math.floor(w2.length / 2))).join(' ') + (/[?!]$/.test(e2[0]) ? e2[0].slice(-1) : '.'); });
      return mcq('Nối hai nửa câu', 'Đọc', 'Nối nửa câu sau cho hợp nghĩa: “' + head + ' …”', tail, tails,
        whyEx(ex, ''), u[0] * 1900 + i);
    },
    dialogueOrder(i) {
      const groups = u[5].map(t => t[1].map(l => [l[1], l[2]]));
      if (viSents.length === rdSents.length) {
        for (let k = 0; k + 4 <= rdSents.length; k++) groups.push(rdSents.slice(k, k + 4).map((sent, j) => [sent, viSents[k + j]]));
      }
      const seq = groups[Math.abs(i) % groups.length];
      if (!seq || seq.length < 4) return makers.matching(i);
      const order = shuffle([0, 1, 2, 3], u[0] * 2000 + i * 13 + 5);
      const presented = order.map(idx => seq[idx]);
      const labels = presented.map((l, j) => (j + 1) + '. ' + l[0]);
      const correct = [0, 1, 2, 3].map(idx => String(order.indexOf(idx) + 1)).join(' → ');
      const perms = [[3,2,1,0],[1,2,3,0],[2,3,0,1]].map(pp => pp.map(j => String(j + 1)).join(' → ')).filter(x => x !== correct);
      while (perms.length < 3) perms.push(['4 → 3 → 2 → 1','2 → 1 → 4 → 3','3 → 1 → 4 → 2'].find(x => x !== correct && !perms.includes(x)));
      return mcq('Sắp xếp hội thoại/đoạn văn', 'Đọc',
        'Sắp xếp các câu thành đoạn/hội thoại đúng thứ tự:\n' + labels.join('\n'), correct, perms,
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Thứ tự đúng là ' + correct + '. Đoạn hoàn chỉnh: ' + seq.map(l => '“' + l[0] + '”').join(' ')
          + ' Dịch: ' + seq.map(l => '“' + l[1] + '”').join(' '),
        u[0] * 2000 + i);
    },
    response(i) {
      if (i % 2 === 1) {
        const ex = exAt(i + 30);
        return mcq('Hoàn thành hội thoại — chọn câu đáp', 'Nói',
          'Tình huống: “' + ex[1] + '” Câu tiếng Anh phù hợp nhất là:', ex[0],
          otherExs(ex, i + 1, 6).map(e => e[0]),
          whyEx(ex, ''), u[0] * 2150 + i);
      }
      const t = u[5][i % u[5].length];
      const at = (Math.floor(i / 2) % 2) * 2;
      const ask = t[1][at], ansLine = t[1][at + 1];
      const wrongs = lines.filter(l => l[1] !== ansLine[1]).slice(i % 3, i % 3 + 6).map(l => l[1]);
      return mcq('Hoàn thành hội thoại — chọn câu đáp', 'Nói',
        'Người đối thoại nói: “' + ask[1] + '” (' + ask[2] + '). Câu đáp phù hợp nhất là:', ansLine[1], wrongs,
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Câu đúng: “' + ansLine[1] + '” Dịch: “' + ansLine[2] + '”',
        u[0] * 2100 + i);
    },
    listenMcq(i) {
      const pool = lines.concat(exs.map(e => ['A', e[0], e[1]]));
      const line = pool[(i * 3) % pool.length];
      return mcq('Nghe chọn đáp án', 'Nghe', 'Nghe câu và chọn nghĩa đúng:', line[2],
        pool.filter(l => l[2] !== line[2]).slice(i % 4, i % 4 + 3).map(l => l[2]),
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Câu đúng: “' + line[1] + '” Dịch: “' + line[2] + '”', u[0] * 2200 + i,
        { audio: line[1], slowAudio: u[0] <= 10 ? 0.72 : u[0] <= 20 ? 0.84 : 0 });
    },
    listenFill(i) {
      const pool2 = lines.concat(exs.map(e => ['A', e[0], e[1]]));
      const line = pool2[(i * 5 + 2) % pool2.length];
      const ex = [line[1], line[2]]; const b = bookBlank(ex, i * 3);
      return typed('Nghe điền chỗ trống', 'Nghe',
        'Nghe câu và điền từ còn thiếu: “' + b.blanked + '”', b.word,
        whyEx(ex, 'Từ nghe được là “' + b.word + '”.'),
        { audio: line[1], slowAudio: u[0] <= 10 ? 0.72 : u[0] <= 20 ? 0.84 : 0 });
    },
    dictation(i) {
      const pool3 = lines.concat(exs.map(e => ['A', e[0], e[1]]));
      const line = pool3[(i * 7 + 4) % pool3.length];
      return typed('Nghe chép chính tả', 'Nghe', 'Nghe và gõ lại nguyên câu tiếng Anh:', line[1],
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Câu đúng: “' + line[1] + '” Dịch: “' + line[2] + '”',
        { audio: line[1], slowAudio: u[0] <= 10 ? 0.72 : u[0] <= 20 ? 0.84 : 0 });
    },
    readingDetail(i) {
      const sent = rdSents[i % rdSents.length];
      const vi = rdVi(sent);
      if (!vi) { const ex = exAt(i + 16); return mcq('Reading — trả lời câu hỏi', 'Đọc', 'Câu “' + ex[0] + '” nghĩa là gì?', ex[1], otherExs(ex, i + 2, 6).map(e => e[1]), whyEx(ex, ''), u[0] * 2300 + i, { passage: u[6][1] }); }
      const wrongVis = rdSents.filter(x => x !== sent && rdVi(x)).map(x => rdVi(x));
      return mcq('Reading — trả lời câu hỏi', 'Đọc', 'Theo bài đọc, câu “' + sent + '” nghĩa là gì?', vi,
        wrongVis.length >= 3 ? wrongVis : wrongVis.concat(otherExs([sent, vi], i + 2, 6).map(e => e[1])),
        'Bằng chứng trong bài đọc: “' + sent + '” Dịch: “' + vi + '” Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '.',
        u[0] * 2300 + i, { passage: u[6][1] });
    },
    readingTF(i) {
      const sent = rdSents[i % rdSents.length];
      const isTrue = i % 3 !== 2;
      let statement = sent;
      if (!isTrue) {
        // Tao nhan dinh sai nhung van dung ngu phap: bo/phu dinh tro dong
        // tu, doi so, hoac doi ten rieng; khong thay tu ngau nhien gay
        // cau vo nghia kieu "The photo keys reminds him...".
        if (/\bnot\b/i.test(sent)) statement = sent.replace(/\s+not\b/i, '');
        else if (/\b(am|is|are|was|were|has|have|had|can|could|will|would|should|must)\b/i.test(sent))
          statement = sent.replace(/\b(am|is|are|was|were|has|have|had|can|could|will|would|should|must)\b/i, '$1 not');
        else if (/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(sent))
          statement = sent.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/i,
            m => ({one:'two',two:'three',three:'four',four:'five',five:'six',six:'seven',seven:'eight',eight:'nine',nine:'ten',ten:'eleven'})[m.toLowerCase()]);
        else {
          const words = bookWords(sent);
          const nameAt = words.findIndex((w, j) => j > 0 && /^[A-Z]/.test(w));
          if (nameAt > 0) statement = words.map((w, j) => j === nameAt ? (w === 'Anna' ? 'Tom' : 'Anna') : w).join(' ') + '.';
          else {
            const verbAt = words.findIndex(w => BOOK_VERBS.includes(w.toLowerCase()));
            if (verbAt > 0) statement = words.slice(0, verbAt).concat(['does', 'not', words[verbAt]]).concat(words.slice(verbAt + 1)).join(' ') + '.';
            else statement = 'It is not true that ' + sent.charAt(0).toLowerCase() + sent.slice(1);
          }
        }
        if (statement === sent) statement = 'It is not true that ' + sent.charAt(0).toLowerCase() + sent.slice(1);
      }
      const useNG = u[0] >= 5 && i % 4 === 3;
      const ngAnswer = useNG && i % 8 === 3;
      if (ngAnswer) statement = sent.replace(/\.$/, '') + ' on Monday morning.';
      const answer = ngAnswer ? 'Not Given' : isTrue ? 'True' : 'False';
      return mcq(useNG ? 'Reading — True/False/Not Given' : 'Reading — True/False', 'Đọc',
        'Đọc đoạn văn và phán đoán: “' + statement + '”', answer,
        useNG ? ['True', 'False', 'Not Given'].filter(x => x !== answer) : [isTrue ? 'False' : 'True'],
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. ' + (ngAnswer ? 'Đoạn văn không nhắc chi tiết thời gian này nên là Not Given. ' : isTrue ? 'Nhận định đúng với nội dung đoạn văn. ' : 'Nhận định sai so với nội dung đoạn văn. ')
          + 'Câu gốc: “' + sent + '”' + (rdVi(sent) ? ' Dịch: “' + rdVi(sent) + '”' : ''),
        u[0] * 2500 + i, { passage: u[6][1] });
    },
    readingCloze(i) {
      const sent = rdSents[(i + 1) % rdSents.length];
      const b = bookBlank([sent, ''], i * 7 + 1);
      return mcq('Reading — điền từ vào đoạn văn (cloze)', 'Đọc',
        'Điền từ thích hợp vào chỗ trống trong câu của bài đọc: “' + b.blanked + '”', b.word,
        distractors(wordPool, b.word, 3, u[0] * 2600 + i),
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Từ đúng là “' + b.word + '”. Câu đúng: “' + sent + '”' + (rdVi(sent) ? ' Dịch: “' + rdVi(sent) + '”' : ''),
        u[0] * 2700 + i, { passage: u[6][1] });
    },
    summaryFill(i) {
      const sent = rdSents[(i + 2) % rdSents.length];
      const b = bookBlank([sent, ''], i * 11 + 3);
      return typed('Reading — điền từ vào đoạn tóm tắt', 'Đọc',
        'Dựa vào bài đọc, điền từ còn thiếu: “' + b.blanked + '”', b.word,
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Từ đúng là “' + b.word + '”. Câu đúng: “' + sent + '”' + (rdVi(sent) ? ' Dịch: “' + rdVi(sent) + '”' : ''),
        { passage: u[6][1] });
    },
    vocabFind(i) {
      const ex = exAt(i + 18); const b = bookBlank(ex, i * 13 + 5);
      return mcq('Reading — tìm từ theo nghĩa', 'Đọc',
        'Từ nào trong các câu sau có nghĩa là phần còn thiếu của câu “' + b.blanked + '” (nghĩa cả câu: “' + ex[1] + '”)?', b.word,
        distractors(wordPool, b.word, 3, u[0] * 2800 + i),
        whyEx(ex, 'Từ đúng là “' + b.word + '”.'), u[0] * 2900 + i, { passage: u[6][1] });
    },
    heading(i) {
      const others = GRAMMAR_UNITS.filter(x => x[0] !== u[0]).slice(i % 20, i % 20 + 3).map(x => x[6][0]);
      return mcq('Reading — chọn tiêu đề/ý chính', 'Đọc', 'Tiêu đề/ý chính phù hợp nhất của bài đọc là gì?', u[6][0], others,
        'Ý chính: “' + u[6][0] + '”. Dịch bài đọc: “' + u[6][2] + '”', u[0] * 3000 + i, { passage: u[6][1] });
    },
    translation(i) {
      const ex = exAt(i + 20);
      return typed('Dịch Việt → Anh', 'Viết', 'Dịch sang tiếng Anh: “' + ex[1] + '”', ex[0],
        whyEx(ex, ''));
    },
    translationEnVi(i) {
      const ex = exAt(i + 22);
      return mcq('Dịch Anh → Việt', 'Viết', 'Dịch câu sau sang tiếng Việt: “' + ex[0] + '”', ex[1],
        otherExs(ex, i + 1, 6).map(e => e[1]),
        whyEx(ex, ''), u[0] * 3100 + i);
    },
    arrange(i) {
      const ex = exAt(i + 24); const words = bookWords(ex[0]);
      if (words.length < 3) return makers.translation(i);
      return push({ type: 'Sắp xếp từ thành câu / viết câu từ gợi ý', skill: 'Viết',
        q: 'Sắp xếp các từ gợi ý thành câu đúng (nghĩa: “' + ex[1] + '”):',
        arrange: shuffle(words, u[0] * 3200 + i * 17), accept: [words.join(' ')],
        why: whyEx(ex, '') });
    },
    questionForm(i) {
      const qLines = lines.filter(l => /\?$/.test(l[1]));
      const line = qLines.length ? qLines[i % qLines.length] : lines[i % lines.length];
      const words = bookWords(line[1]);
      if (words.length < 3) return makers.response(i);
      return push({ type: 'Đặt câu hỏi', skill: 'Viết',
        q: 'Sắp xếp các từ thành câu hỏi đúng (nghĩa: “' + line[2] + '”):',
        arrange: shuffle(words, u[0] * 3300 + i * 19), accept: [words.join(' ')],
        why: 'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Câu đúng: “' + line[1] + '” Dịch: “' + line[2] + '”' });
    },
    combine(i) {
      const ex = exAt(i + 26);
      return typed('Nối/viết lại câu không đổi nghĩa', 'Viết',
        'Viết lại câu sau bằng cấu trúc của Unit ' + u[0] + ' (' + u[1] + '), giữ nguyên nghĩa “' + ex[1] + '”:', ex[0],
        whyEx(ex, ''));
    },
    missingLetters(i) {
      const bank = ['school','teacher','student','family','morning','evening','friend','picture','window','garden','kitchen','library','hospital','station','market','weather','holiday','birthday','computer','notebook','language','question','answer','practice','homework','breakfast','together','beautiful','important','different'];
      const pool = [...new Set(bank.concat(wordPool.filter(w => /^[A-Za-z]{5,}$/.test(w)).map(w => w.toLowerCase())))];
      const w = pool[(missingSeq = (missingSeq + 1) % pool.length)];
      const at = 1 + (Math.abs(i * 3) % Math.max(1, w.length - 2));
      const shown = w.slice(0, at) + '_' + w.slice(at + 1);
      return typed('Điền chữ cái còn thiếu', 'Viết',
        'Điền chữ cái còn thiếu rồi viết cả từ: “' + shown + '”', w,
        'Chính tả: từ đúng là “' + w + '”, chữ cái còn thiếu là “' + w[at] + '”.');
    },
    writeTime(i) {
      const hourWords = ['twelve','one','two','three','four','five','six','seven','eight','nine','ten','eleven'];
      const h = (i % 12) + 1;
      const mins = [0,5,10,15,20,25,30,35,40,45,50,55];
      const m = mins[Math.floor(i / 12) % mins.length];
      const minWords = {5:'five',10:'ten',15:'a quarter',20:'twenty',25:'twenty-five',35:'twenty-five',40:'twenty',45:'a quarter',50:'ten',55:'five'};
      let en, vi;
      if (m === 0) { en = "It is " + hourWords[h % 12] + " o'clock."; vi = h + ' giờ đúng.'; }
      else if (m === 30) { en = 'It is half past ' + hourWords[h % 12] + '.'; vi = h + ' giờ rưỡi.'; }
      else if (m < 30) { en = 'It is ' + minWords[m] + ' past ' + hourWords[h % 12] + '.'; vi = h + ' giờ ' + m + ' phút.'; }
      else { en = 'It is ' + minWords[m] + ' to ' + hourWords[(h + 1) % 12] + '.'; vi = (h + 1) + ' giờ kém ' + (60 - m) + ' phút.'; }
      const shown = h + ':' + String(m).padStart(2, '0');
      return typed('Viết giờ bằng chữ', 'Viết', 'Viết giờ sau bằng câu tiếng Anh đầy đủ: ' + shown, [en, 'It is ' + hourWords[h % 12] + (m ? ' ' + (m < 10 ? 'oh ' : '') + m : '') + '.'],
        'Cấu trúc giờ: It is + phút + past/to + giờ. Câu đúng: “' + en + '” Dịch: “' + vi + '”');
    },
    wordForm(i) {
      const w = BOOK_WORDFORM[(i * 7 + u[0]) % BOOK_WORDFORM.length];
      return typed('Tạo dạng từ (word formation)', 'Ngữ pháp',
        'Viết dạng từ đúng của “' + w[0] + '” (nghĩa của dạng cần viết: ' + w[2] + '):', w[1],
        'Cấu tạo từ: “' + w[0] + '” → “' + w[1] + '” (' + w[2] + ').');
    },
    classify(i) {
      const groups = [
        ['opinion (ý kiến)', ['lovely','nice','beautiful','ugly']], ['size (kích thước)', ['big','small','huge','tiny']],
        ['age (tuổi/độ mới)', ['old','new','young','ancient']], ['shape (hình dáng)', ['round','square','triangular','flat']],
        ['colour (màu sắc)', ['red','blue','green','yellow']], ['origin (nguồn gốc)', ['Vietnamese','Japanese','French','Korean']],
        ['material (chất liệu)', ['wooden','silk','plastic','golden']], ['purpose (mục đích)', ['writing','dining','sleeping','shopping']]
      ];
      const g = groups[i % groups.length];
      const word = g[1][Math.floor(i / groups.length) % g[1].length];
      return mcq('Phân loại tính từ', 'Ngữ pháp', 'Tính từ “' + word + '” thuộc nhóm nào trong trật tự tính từ?', g[0],
        groups.filter(x => x[0] !== g[0]).slice(i % 5, i % 5 + 3).map(x => x[0]),
        'Ngữ pháp: trật tự tính từ. “' + word + '” thuộc nhóm ' + g[0] + '. Trật tự chuẩn: ý kiến → kích thước → tuổi → hình dáng → màu → nguồn gốc → chất liệu → mục đích + danh từ.',
        u[0] * 3400 + i);
    },
    idiom(i) {
      const it = BOOK_IDIOMS[(i * 7 + u[0]) % BOOK_IDIOMS.length];
      return mcq('Thành ngữ/tục ngữ — chọn nghĩa đúng', 'Từ vựng',
        'Thành ngữ “' + it[0] + '” nghĩa là gì?', it[1],
        [BOOK_IDIOMS[(i + 3) % BOOK_IDIOMS.length][1], BOOK_IDIOMS[(i + 7) % BOOK_IDIOMS.length][1], BOOK_IDIOMS[(i + 11) % BOOK_IDIOMS.length][1]],
        'Thành ngữ: “' + it[0] + '” nghĩa là “' + it[1] + '”.',
        u[0] * 3500 + i);
    },
    paragraph(i) {
      const wr = u[7];
      return typed('Viết đoạn văn/thư theo mẫu', 'Viết',
        'Viết lại bài mẫu tiếng Anh cho đề: “' + wr[0] + '”', wr[1],
        'Ngữ pháp: ' + u[1] + ' — cấu trúc ' + u[2] + '. Khung bài: mở bài 1 câu, thân bài 7–10 câu dùng cấu trúc của Unit, kết bài 1 câu cảm xúc/ý kiến; thư có chào hỏi–thân–kết. Bài mẫu: “' + wr[1] + '” Dịch: “' + wr[2] + '”');
    }
  };
  const rotations = {
    grammar: u[0] === 1 ? ['component']
      : u[0] === 14 ? ['quizMcq','classify','blankMcq','correctSentence']
      : u[0] === 17 ? ['wordForm','quizMcq','blankMcq','fillTyped']
      : u[0] === 30 ? ['idiom','blankMcq','matching']
      : ['quizMcq','blankMcq','fillTyped','correctSentence','rewriteClosest','quizMcq','errorTyped','meaning'],
    listen: u[0] === 1 ? []
      : ['listenMcq','response','listenFill','dictation','dialogueOrder','listenMcq','response'],
    read: u[0] === 1 ? ['matching','dialogueOrder','matching','meaning']
      : u[0] === 28 ? ['summaryFill','readingTF','readingDetail']
      : u[0] === 29 ? ['response','response','dialogueOrder','completeDialogueBank']
      : u[0] === 30 ? ['matching','idiom','readingDetail']
      : ['readingDetail','readingTF','readingCloze','vocabFind','summaryFill','heading','matching'],
    write: u[0] === 1 ? ['writeTime','missingLetters','missingLetters','missingLetters']
      : u[0] === 28 ? ['response','dialogueOrder','response']
      : u[0] === 29 ? ['response','arrange','response','questionForm']
      : u[0] === 30 ? ['translation','idiom']
      : ['translation','arrange','errorTyped','combine','questionForm','translationEnVi','rewriteClosest','fillTyped']
  };
  makers.completeDialogueBank = makers.response;
  const rot = rotations[part] || rotations.grammar;
  const fallback = { grammar: ['quizMcq','blankMcq','fillTyped','correctSentence'], listen: ['listenMcq','response','listenFill','dictation'], read: ['readingDetail','readingTF','readingCloze','matching'], write: ['translation','arrange','combine','fillTyped'] }[part] || ['meaning','blankMcq'];
  let guard = 0;
  while (qs.length < count && guard < count * 120) {
    const i = guard++;
    const type = rot[i % rot.length];
    const before = qs.length;
    makers[type](guard * 37 + 11 + (runSeed % 9973));
    if (qs.length === before) makers[fallback[guard % fallback.length]](guard * 53 + 1000 + (runSeed % 7919));
  }
  if (part === 'write' && count >= 10 && [5,6,7,9,10,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26].includes(u[0])) {
    const before = qs.length;
    makers.paragraph(0);
    if (qs.length > before && qs.length > count) qs.splice(count - 1, 1);
  }
  return qs.slice(0, count);
}
function bookQuestions(u, part) {
  const plan = BOOK_PLAN[u[0]] || [0, 0, 0, 0];
  const idx = { bookG: 0, bookL: 1, bookR: 2, bookW: 3 }[part];
  const seed = freshSeed();
  if (part === 'bookAll') {
    /* Tong hop Unit: lay cau tu toan bo kho bai tap cau truc sach cua Unit
       (Grammar/Listening & Speaking/Reading/Writing du dang), khu trung
       lap bang kho khoa dung chung, roi tron deu theo dang cau. Moi lan
       lam dung seed moi nen noi dung, thu tu va vi tri dap an deu doi. */
    const shared = new Set();
    const all = [].concat(
      bookGen(u, 'grammar', plan[0], shared, seed),
      bookGen(u, 'listen', plan[1], shared, seed + 1000003),
      bookGen(u, 'read', plan[2], shared, seed + 2000003),
      bookGen(u, 'write', plan[3], shared, seed + 3000017));
    return mixByType(all, seed);
  }
  const key = ['grammar', 'listen', 'read', 'write'][idx];
  return mixByType(bookGen(u, key, plan[idx], null, seed), seed);
}
function unitQuestions(u, section) {
  if (section.indexOf('book') === 0) return bookQuestions(u, section);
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
  const det = unitDetail(u);
  if (section === 'grammar' || section === 'all' || section === 'mix') {
    u[8].forEach((q, i) => {
      const o = mkOpts(q[1][q[2]], q[1].filter((_, j) => j !== q[2]), u[0] * 100 + i * 7);
      qs.push({ type: 'Unit Grammar', skill: 'Ngữ pháp', q: q[0], opts: o.opts, ans: o.ans, why: q[3], fix: 'Xem lại công thức và ví dụ của Unit rồi làm lại.' });
    });
    if (section !== 'all') det.quiz.forEach((q, i) => {
      const o = mkOpts(q[1][q[2]], q[1].filter((_, j) => j !== q[2]), u[0] * 400 + i * 13);
      qs.push({ type: 'Unit Grammar áp dụng', skill: 'Ngữ pháp', q: q[0], opts: o.opts, ans: o.ans, why: q[3], fix: 'Đọc lại mục phân loại liên quan trong Unit rồi làm lại.' });
    });
  }
  if (section === 'fill' || section === 'mix') {
    det.fill.forEach(f => qs.push({ type: 'Unit Gõ đáp án', skill: 'Viết', q: f[0], accept: [f[1]], why: f[2], fix: 'Xem lại công thức và ví dụ của mục phân loại liên quan.' }));
  }
  if (section === 'arrange' || section === 'mix') {
    det.arrange.forEach((a, i) => {
      const words = a[0].replace(/[.!?]$/, '').split(/\s+/);
      qs.push({ type: 'Unit Sắp xếp câu', skill: 'Ngữ pháp', q: 'Sắp xếp các từ thành câu đúng:', arrange: shuffle(words, u[0] * 500 + i * 17), accept: [words.join(' ')],
        why: `Ngữ pháp: ${u[1]} — cấu trúc ${u[2]}. Câu đúng: “${a[0]}” Dịch: “${a[1]}”` });
    });
  }
  if (section === 'tf' || section === 'mix') {
    det.tf.forEach(t => qs.push({ type: 'Unit True/False', skill: 'Ngữ pháp', q: 'True or False: ' + t[0], opts: ['True', 'False'], ans: t[1] ? 0 : 1, why: t[2], fix: 'Đối chiếu với quy tắc trong mục phân loại của Unit.' }));
  }
  if (section === 'mix') return shuffle(qs, u[0] * 37 + 11);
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
  const names = { vocab: 'Bài tập Từ vựng', grammar: 'Bài tập Ngữ pháp', fill: 'Gõ đáp án', arrange: 'Sắp xếp câu', tf: 'True / False', mix: 'Bài tập áp dụng', bookG: 'I. Grammar — Bài tập áp dụng', bookL: 'II. Listening and Speaking', bookR: 'III. Reading', bookW: 'IV. Writing', bookAll: 'Tổng hợp', listen: 'Listening and speaking', read: 'Reading', write: 'Writing', all: 'Bài tập Tổng hợp' };
  const questions = unitQuestions(u, section);
  startQuiz({
    title: `Unit ${u[0]}. ${u[1]} — ${names[section] || ''}`,
    subtitle: (section === 'all' || section === 'bookAll') ? `${questions.length} câu · đậu ≥80% để hoàn thành Unit` : '',
    questions,
    deferGrade: section === 'all' || section === 'bookAll',
    timeLimit: section === 'all' ? questions.length * 60
      : section === 'bookAll' ? Math.min(questions.length * 45, 90 * 60) : undefined,
    backTo: 'units',
    retry: `startUnitQuiz(${u[0]},'${section}')`,
    onFinish: pct => {
      if (!S.units) S.units = {};
      const rec = S.units[u[0]] || { sections: {} };
      rec.attempts = (rec.attempts || 0) + 1;
      if (section === 'all' || section === 'bookAll') {
        rec.best = Math.max(rec.best || 0, pct);
        if (pct >= 80) rec.done = true;
      } else {
        rec.sections = rec.sections || {};
        const secKey = ['grammar', 'fill', 'arrange', 'tf', 'mix'].includes(section) ? 'grammar' : section;
        if (pct >= 80 && ['grammar', 'listen', 'read', 'write'].includes(secKey)) rec.sections[secKey] = true;
        if (['grammar', 'listen', 'read', 'write'].every(k => rec.sections[k])) rec.done = true;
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
  const cat = w => {
    const x = key(w);
    if (/^(a|an|the)$/.test(x)) return 'article';
    if (/^(in|on|at|to|for|from|with|without|of|by|about|after|before|since|until|during|between|among|through|into|over|under)$/.test(x)) return 'prep';
    if (/^(i|you|he|she|it|we|they|me|him|her|us|them|my|your|his|its|our|their|mine|yours|hers|ours|theirs)$/.test(x)) return 'pron';
    if (/^(am|is|are|was|were|be|been|being|have|has|had|do|does|did|can|could|will|would|shall|should|may|might|must)$/.test(x)) return 'aux';
    if (/^(some|any|much|many|few|little|each|every|both|either|neither|all|none|another|other)$/.test(x)) return 'quant';
    if (/^(and|but|or|so|because|although|though|if|unless|when|while)$/.test(x)) return 'conj';
    if (/ing$/.test(x)) return 'ing';
    if (/ed$/.test(x)) return 'ed';
    if (/ly$/.test(x)) return 'ly';
    if (/s$/.test(x)) return 's';
    return 'word';
  };
  const seen = new Set([key(correct)]);
  const uniq = pool.filter(x => { const k = key(x); if (seen.has(k) || (x[0] && x[0] === x[0].toUpperCase() && x[0] !== x[0].toLowerCase())) return false; seen.add(k); return true; });
  const same = uniq.filter(x => cat(x) === cat(correct));
  const rest = uniq.filter(x => cat(x) !== cat(correct));
  return shuffle(same, seed).concat(shuffle(rest, seed + 3)).slice(0, n);
}
function mkOpts(correct, wrongs, seed) {
  const key = x => String(x).trim().toLowerCase();
  const seen = new Set([key(correct)]);
  const uniqWrongs = wrongs.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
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
  const coverAll = !!(opts && opts.coverAll);
  const dich = ex => { const t = exVi(ex); return t ? ` Dịch: “${t}”` : ''; };
  const qs = []; const W = lesson.w, P = lesson.p;
  const viPool = W.map(w => w[3]), enPool = W.map(w => w[0]);
  W.forEach((w, i) => {
    const seed = seedBase + i * 13;
    // 1 Trac nghiem nghia Anh->Viet
    let o = mkOpts(w[3], distractors(viPool, w[3], 3, seed), seed + 1);
    qs.push({ type: 'Trắc nghiệm nghĩa', skill: 'Từ vựng', srcWord: w[0], q: `“${w[0]}” ${w[1]} nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `“${w[0]}” (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: “${w[4]}”${dich(w[4])}`, fix: `Ghi nhớ theo cụm: đọc to “${w[0]} — ${w[3]}” rồi đặt một câu với nó.` });
    // 2 Nghe chon tu
    o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 2), seed + 3);
    qs.push({ type: 'Nghe chọn từ', skill: 'Nghe', srcWord: w[0], audio: w[0], q: 'Nghe và chọn từ bạn nghe được:', opts: o.opts, ans: o.ans,
      why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.`, fix: 'Nghe lại chậm, chú ý âm đầu và trọng âm của từ.' });
    // 3 Go tu theo nghia
    qs.push({ type: 'Gõ từ tiếng Anh', skill: 'Viết', srcWord: w[0], q: `Viết từ tiếng Anh (${w[2]}) nghĩa là “${w[3]}”`, accept: [w[0]],
      why: `Đáp án đúng: “${w[0]}” ${w[1]}. Ví dụ: “${w[4]}”${dich(w[4])}`, fix: 'Viết lại từ 3 lần và đọc to để nhớ mặt chữ.' });
    // 4 Dien cho trong trong cau vi du: che ca tu da chia (years/cooks/
    // finished) thay vi de duoi -s/-ed dinh vao cho trong (_____s).
    const escRe = w[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tokenMatch = w[4].match(new RegExp('\\b(' + escRe + '(?:s|es|ed|d|ing|er|est|ly)?)\\b', 'i'));
    const blanked = tokenMatch ? w[4].replace(tokenMatch[0], '_____') : w[4];
    if (blanked !== w[4]) {
      const token = tokenMatch[0];
      const suffix = token.slice(w[0].length);
      const cap = /^[A-Z]/.test(token);
      const formOf = x => { const f = suffix ? x + suffix : x; return cap ? f.charAt(0).toUpperCase() + f.slice(1) : f; };
      o = mkOpts(token, distractors(enPool, w[0], 3, seed + 4).map(formOf), seed + 5);
      qs.push({ type: 'Điền chỗ trống', skill: vocabOnly ? 'Từ vựng' : 'Ngữ pháp', srcWord: w[0], q: `Điền từ thích hợp: “${blanked}”`, opts: o.opts, ans: o.ans,
        why: `“${w[0]}” (${w[2]}) nghĩa là “${w[3]}”. Câu đúng: “${w[4]}”${dich(w[4])}` });
    }
    {
      // Dang tu vung xoay quanh tu cua bai: chon tu theo nghia,
      // nghe tu chon nghia, nghe go tu, noi tu voi nghia (dung ca o
      // bai tap Tu vung lan de Tong hop bam sat noi dung bai).
      o = mkOpts(w[0], distractors(enPool, w[0], 3, seed + 6), seed + 7);
      qs.push({ type: 'Chọn từ theo nghĩa', skill: 'Từ vựng', srcWord: w[0], q: `Từ tiếng Anh nào (${w[2]}) nghĩa là “${w[3]}”?`, opts: o.opts, ans: o.ans,
        why: `“${w[3]}” là “${w[0]}” ${w[1]} (${w[2]}). Ví dụ: “${w[4]}”${dich(w[4])}` });
      o = mkOpts(w[3], distractors(viPool, w[3], 3, seed + 8), seed + 9);
      qs.push({ type: 'Nghe từ chọn nghĩa', skill: 'Nghe', srcWord: w[0], audio: w[0], q: 'Nghe từ và chọn nghĩa đúng:', opts: o.opts, ans: o.ans,
        why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.` });
      qs.push({ type: 'Nghe gõ từ', skill: 'Nghe', srcWord: w[0], audio: w[0], q: 'Nghe và gõ lại từ tiếng Anh bạn nghe được:', accept: [w[0]],
        why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.` });
      o = mkOpts(w[3], distractors(viPool, w[3], 3, seed + 10), seed + 11);
      qs.push({ type: 'Chọn nghĩa của từ', skill: 'Từ vựng', srcWord: w[0], q: `Từ “${w[0]}” (${w[2]}) có nghĩa là gì?`, opts: o.opts, ans: o.ans,
        why: `“${w[0]}” ${w[1]} (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: “${w[4]}”${dich(w[4])}` });
    }
  });
  if (!vocabOnly) P.forEach((p, i) => {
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
      why: `Câu đúng: “${p[0]}” Dịch: “${p[1]}”` });
    // 9 Sap xep tu thanh cau
    const words = p[0].replace(/[.!?]/g, '').split(/\s+/);
    if (words.length >= 3 && words.length <= 9) {
      qs.push({ type: 'Sắp xếp câu', skill: 'Ngữ pháp', q: 'Sắp xếp các từ thành câu đúng:', arrange: shuffle(words, seed + 2), accept: [words.join(' ')],
        why: `Câu đúng: “${p[0]}” Dịch: “${p[1]}”` });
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
    // 10d Noi hai nua cau + viet lai cau nghia gan nhat (bam mau cau cua bai)
    const pWords = p[0].replace(/[.!?]$/, '').split(/\s+/);
    if (pWords.length >= 5) {
      const cut = Math.max(2, Math.floor(pWords.length / 2));
      const head = pWords.slice(0, cut).join(' ');
      const tail = pWords.slice(cut).join(' ') + (/\?$/.test(p[0]) ? '?' : '.');
      const tails = P.filter(x => x[0] !== p[0]).map(x => {
        const w2 = x[0].replace(/[.!?]$/, '').split(/\s+/);
        return w2.slice(Math.max(2, Math.floor(w2.length / 2))).join(' ') + (/\?$/.test(x[0]) ? '?' : '.');
      });
      o = mkOpts(tail, distractors(tails, tail, 3, seed + 6), seed + 7);
      if (o.opts.length === 4) qs.push({ type: 'Nối hai nửa câu', skill: 'Đọc', q: `Nối nửa câu sau cho hợp nghĩa: “${head} …”`, opts: o.opts, ans: o.ans,
        why: `Câu đúng: “${p[0]}” Dịch: “${p[1]}”` });
    }
    o = mkOpts(p[0], distractors(P.map(x => x[0]), p[0], 3, seed + 8), seed + 9);
    if (o.opts.length === 4) qs.push({ type: 'Viết lại câu — nghĩa gần nhất', skill: 'Ngữ pháp', q: `Câu tiếng Anh nào diễn đạt đúng nghĩa: “${p[1]}”`, opts: o.opts, ans: o.ans,
      why: `Câu đúng: “${p[0]}” Dịch: “${p[1]}”` });
  });
  // 11-14 tu diem ngu phap cua bai (kho tu/chu de khong co diem ngu phap
  // that nen bo qua, tranh cau hoi gia kieu theo cau truc Kho tu A1)
  if (!vocabOnly) {
  const g = lesson.g;
  g.ex.forEach((ex, i) => {
    const seed = seedBase + 900 + i * 19;
    let o = mkOpts(ex[1], distractors(g.ex.map(x => x[1]).concat(P.map(x => x[1])), ex[1], 3, seed), seed + 1);
    qs.push({ type: 'Ngữ pháp: hiểu câu', skill: 'Ngữ pháp', q: `Theo cấu trúc “${g.t}”, câu “${ex[0]}” nghĩa là gì?`, opts: o.opts, ans: o.ans,
      why: `Ngữ pháp: ${g.t}. ${g.note} Câu đúng: “${ex[0]}” Dịch: “${ex[1]}”` });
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
        why: `Ngữ pháp: ${g.t}. ${g.note} Câu đúng: “${ex[0]}” Dịch: “${ex[1]}”` });
    }
    // Chon dang dung: bo mot tu trong cau
    if (words.length >= 3) {
      const k = Math.min(1, words.length - 1);
      const missing = words[k];
      const blanked = words.map((x, xi) => xi === k ? '_____' : x).join(' ') + '.';
      o = mkOpts(missing, distractors(enPool.concat(['is', 'are', 'the', 'to']), missing, 3, seed + 4), seed + 5);
      qs.push({ type: 'Chọn dạng đúng', skill: 'Ngữ pháp', q: `Điền từ đúng: “${blanked}”`, opts: o.opts, ans: o.ans,
        why: `Ngữ pháp: ${g.t}. ${g.note} Câu đúng: “${ex[0]}” Dịch: “${ex[1]}”` });
    }
    // Viet cau co huong dan
    qs.push({ type: 'Viết câu', skill: 'Viết', q: `Viết lại câu tiếng Anh (dùng cấu trúc ${g.t}) nghĩa là “${ex[1]}”`, accept: [ex[0]],
      why: `Ngữ pháp: ${g.t}. ${g.note} Câu đúng: “${ex[0]}” Dịch: “${ex[1]}”` });
  });
  // Doc hieu doan ngan tu mau cau + vi du
  const passage = P.map(p => p[0]).join(' ');
  const pq = P[0];
  const o = mkOpts(pq[1], distractors(P.map(x => x[1]), pq[1], 3, seedBase + 7), seedBase + 8);
  qs.push({ type: 'Đọc hiểu đoạn ngắn', skill: 'Đọc', passage, q: `Trong đoạn trên, câu đầu tiên nghĩa là gì?`, opts: o.opts, ans: o.ans,
    why: `Câu đầu: “${pq[0]}” = “${pq[1]}”.`, fix: 'Đọc lướt cả đoạn lấy ý chính, rồi quay lại câu được hỏi.' });
  }
  // Dang bo sung: paraphrase / dien tu doan van / nghe chep doan dai (xoay vong theo bai);
  // bai tap Tu vung (vocabOnly) khong tron cac dang tong hop nay.
  if (!vocabOnly) {
  const rot = Math.abs(seedBase) % PARAPHRASE_BANK.length;
  for (let k = 0; k < 2; k++) {
    const prIdx = (rot + k * 7) % PARAPHRASE_BANK.length;
    const pr = PARAPHRASE_BANK[prIdx];
    const o = mkOpts(pr[1], pr[2], seedBase + 1300 + k);
    qs.push({ type: 'Viết lại câu (paraphrase)', skill: 'Ngữ pháp', q: `Câu nào diễn đạt lại đúng nghĩa câu: “${pr[0]}”`, opts: o.opts, ans: o.ans,
      why: `Viết lại câu, giữ nguyên nghĩa: “${pr[0]}” → “${pr[1]}” Dịch: “${PARAPHRASE_VI[prIdx]}”` });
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
  }
  // Gan du lieu tu nguon de cau cung co khi tra loi sai
  const wByWord = {}; W.forEach(w => { wByWord[w[0].toLowerCase()] = w; });
  qs.forEach(q => { if (q.srcWord && wByWord[q.srcWord.toLowerCase()]) q.srcWordObj = wByWord[q.srcWord.toLowerCase()]; });
  const validQs = qs.filter(q => !q.opts || q.opts.length >= 4 || q.type === 'True/False' || q.type === 'Yes/No');
  if (vocabOnly && coverAll) {
    // Phu het moi tu cua bai: moi tu dung mot cau, dang cau xoay vong
    // giua cac dang tu vung de khong don dieu.
    const cycle = shuffle(['Trắc nghiệm nghĩa', 'Chọn từ theo nghĩa', 'Nghe chọn từ', 'Nghe từ chọn nghĩa',
      'Gõ từ tiếng Anh', 'Điền chỗ trống', 'Chọn nghĩa của từ', 'Nghe gõ từ'], seedBase + 17);
    const byWordType = {};
    validQs.forEach(q => { if (q.srcWord) byWordType[q.srcWord.toLowerCase() + '|' + q.type] = q; });
    const order = shuffle(W, seedBase + 31);
    const covered = [];
    order.forEach((w, i) => {
      let q = null;
      for (let k = 0; k < cycle.length && !q; k++) q = byWordType[w[0].toLowerCase() + '|' + cycle[(i + k) % cycle.length]];
      if (q) covered.push(q);
    });
    return covered;
  }
  const mixed = shuffle(validQs, seedBase + 99);
  // Dam bao du dang: lay vong tron theo type truoc
  const byType = {}; mixed.forEach(q => { (byType[q.type] = byType[q.type] || []).push(q); });
  const types = Object.keys(byType); const picked = [];
  const usedWords = new Set();
  const tryPick = q => {
    if (!q || picked.length >= count || picked.includes(q)) return false;
    if (vocabOnly && q.srcWord && usedWords.has(q.srcWord.toLowerCase())) return false;
    picked.push(q);
    if (q.srcWord) usedWords.add(q.srcWord.toLowerCase());
    return true;
  };
  let round = 0;
  while (picked.length < Math.min(count, mixed.length)) {
    let added = false;
    for (const t of types) {
      // Bo qua cau trung tu nguon, lay cau tiep theo cung dang neu co
      const cand = vocabOnly
        ? byType[t].find(q => !picked.includes(q) && !(q.srcWord && usedWords.has(q.srcWord.toLowerCase())))
        : byType[t][round];
      if (tryPick(cand)) added = true;
    }
    if (!added) break;
    round++;
    if (round > 80) break;
  }
  // Pool tu nho hon so cau: cho phep lap tu de du so cau
  if (picked.length < Math.min(count, mixed.length)) {
    for (const q of mixed) {
      if (picked.length >= count) break;
      if (!picked.includes(q)) picked.push(q);
    }
  }
  return shuffle(picked, seedBase + 123);
}
/* Cau cung co tu sai (29/12/2026): hoi lai cung mot tu bang dang khac
   (go tu / chon nghia / nghe go) de nho chac truoc khi ket thuc bai. */
function makeVocabReinforce(w, pool, avoidType, round) {
  const seed = Date.now() % 100000 + (round || 0) * 101;
  const viPool = pool.map(x => x[3]), enPool = pool.map(x => x[0]);
  const dich = ex => { const t = exVi(ex); return t ? ` Dịch: “${t}”` : ''; };
  const makers = {
    'Gõ từ tiếng Anh': () => ({ type: 'Gõ từ tiếng Anh', skill: 'Viết', q: `Viết từ tiếng Anh (${w[2]}) nghĩa là “${w[3]}”`, accept: [w[0]],
      why: `Đáp án đúng: “${w[0]}” ${w[1]}. Ví dụ: “${w[4]}”${dich(w[4])}` }),
    'Chọn từ theo nghĩa': () => { const o = mkOpts(w[0], distractors(enPool, w[0], 3, seed), seed + 1);
      return { type: 'Chọn từ theo nghĩa', skill: 'Từ vựng', q: `Từ tiếng Anh nào (${w[2]}) nghĩa là “${w[3]}”?`, opts: o.opts, ans: o.ans,
        why: `“${w[3]}” là “${w[0]}” ${w[1]} (${w[2]}). Ví dụ: “${w[4]}”${dich(w[4])}` }; },
    'Trắc nghiệm nghĩa': () => { const o = mkOpts(w[3], distractors(viPool, w[3], 3, seed + 2), seed + 3);
      return { type: 'Trắc nghiệm nghĩa', skill: 'Từ vựng', q: `“${w[0]}” ${w[1]} nghĩa là gì?`, opts: o.opts, ans: o.ans,
        why: `“${w[0]}” (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: “${w[4]}”${dich(w[4])}` }; },
    'Nghe gõ từ': () => ({ type: 'Nghe gõ từ', skill: 'Nghe', audio: w[0], q: 'Nghe và gõ lại từ tiếng Anh bạn nghe được:', accept: [w[0]],
      why: `Từ được đọc là “${w[0]}” ${w[1]} — ${w[3]}.` }),
    'Chọn nghĩa của từ': () => { const o = mkOpts(w[3], distractors(viPool, w[3], 3, seed + 4), seed + 5);
      return { type: 'Chọn nghĩa của từ', skill: 'Từ vựng', q: `Từ “${w[0]}” (${w[2]}) có nghĩa là gì?`, opts: o.opts, ans: o.ans,
        why: `“${w[0]}” ${w[1]} (${w[2]}) nghĩa là “${w[3]}”. Ví dụ: “${w[4]}”${dich(w[4])}` }; }
  };
  const order = ['Gõ từ tiếng Anh', 'Chọn từ theo nghĩa', 'Trắc nghiệm nghĩa', 'Nghe gõ từ', 'Chọn nghĩa của từ'];
  const start = (round || 0) % order.length;
  for (let k = 0; k < order.length; k++) {
    const t = order[(start + k) % order.length];
    if (t === avoidType) continue;
    const q = makers[t]();
    q.srcWord = w[0]; q.srcWordObj = w; q.reinforce = true; q.kind = '🔁 Củng cố từ vừa sai';
    return q;
  }
  return null;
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
  'David','David','Minh','Lan','Linh','Huy','Tuấn','Hương','Thảo','Trang','Phương','Khánh',
  'Hùng','Dũng','Cường','Sơn','Hải','Phúc','Tâm','Ngọc','Quỳnh','Vy','Nhi','Hân','Thư',
  'Hằng','Thu','Hà','Nam','Kim','Oanh','Yến','Phượng','Bích','Diễm','Kiều',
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
  fields.concat(q.accept || []).forEach(f => sampleNamesIn(f).forEach(n => names.add(n)));
  const hasDavid = names.has('david') && !/(?<![\p{L}\p{N}_])David(?![\p{L}\p{N}_])/u.test(account);
  if (names.size !== 1 && !hasDavid) return q;
  const swap = hasDavid && names.size > 1
    ? (txt) => replaceDavid(txt, account)
    : (txt) => replaceSampleName(txt, account);
  const out = Object.assign({}, q);
  ['q', 'passage', 'audio', 'why', 'fix'].forEach(k => { if (out[k]) out[k] = swap(out[k]); });
  if (out.opts) {
    out.opts = out.opts.map(o => swap(o));
    const seen = new Set(out.opts.map(o => norm(o)));
    if (seen.size !== out.opts.length) return q;
  }
  if (out.arrange) out.arrange = out.arrange.map(w => swap(w));
  if (out.accept) {
    const dual = [];
    out.accept.forEach(a => {
      const p = swap(a);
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
window.submitQuiz = async function () {
  if (!quiz) return;
  const left = quiz.questions.length - (quiz.deferGrade ? Object.keys(quiz.picks).length : quiz.answers.length);
  if (left > 0 && !(await jjConfirm({
    title: 'Nộp bài?',
    messageHtml: 'Còn <b>' + left + ' câu</b> chưa làm. Nộp bài ngay?',
    okLabel: 'Nộp bài ngay',
    cancelLabel: 'Làm tiếp'
  }))) return;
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
function quizLayoutKind(q) {
  const type = String(q.type || ''), text = String(q.q || '');
  if (q.arrange) return 'arrange';
  if (q.passage) return 'reading';
  if (q.audio) return 'listening';
  if (/Sắp xếp.*(hội thoại|đoạn)/i.test(type) || /\n[A-D][.)]\s/.test(text)) return 'order';
  if (/Nối|matching/i.test(type)) return 'matching';
  if (/True\/False|Yes\/No|Not Given|Right\/Wrong/i.test(type) || (q.opts && q.opts.length <= 3 && q.opts.every(o => /^(True|False|Yes|No|Not Given|Right|Wrong|Doesn.t say)$/i.test(String(o).trim())))) return 'judge';
  if (/_{2,}|\[\s*\]/.test(text)) return 'blank';
  if (/Viết lại|Nối\/viết lại|Tìm lỗi|Dịch|Hoàn thành hội thoại|chọn câu đáp/i.test(type)) return 'rewrite';
  if (!q.opts) return 'typed';
  return 'choice';
}
function quizBlankHtml(text) {
  return esc(text).replace(/_{2,}/g, '<span class="quiz-blank" aria-label="chỗ trống"></span>');
}
function quizQuestionHtml(text, q) {
  const raw = String(text || '');
  const lines = raw.split('\n').map(x => x.trim()).filter(Boolean);
  const labelled = lines.filter(x => /^(?:[A-D]|[1-9])[.)]\s+/.test(x));
  if (lines.length >= 3 && labelled.length >= 2) {
    let itemNo = 0;
    return lines.map(line => {
      const m = line.match(/^(?:[A-D]|[1-9])[.)]\s+(.*)$/);
      if (!m) return '<div class="quiz-q-intro">' + quizBlankHtml(line) + '</div>';
      itemNo++;
      return '<div class="quiz-q-line"><span class="quiz-q-label">' + itemNo + '</span><span>' + quizBlankHtml(m[1]) + '</span></div>';
    }).join('');
  }
  const quoted = raw.match(/^([\s\S]*?)[“"]([^“”"]{2,})[”"]([\s\S]*)$/);
  if (quoted && (quoted[1].trim() || quoted[3].trim())) {
    const intro = quoted[1].trim().replace(/\(\s*nghĩa\s*[:：]?\s*$/i, '').replace(/[:：]\s*$/, '');
    const tail = quoted[3].trim().replace(/^\)\s*[:：]?\s*$/, '');
    return (intro ? '<div class="quiz-q-intro">' + quizBlankHtml(intro) + '</div>' : '')
      + '<div class="quiz-source">' + quizBlankHtml(quoted[2].trim()) + '</div>'
      + (tail ? '<div class="quiz-q-tail">' + quizBlankHtml(tail) + '</div>' : '');
  }
  const colon = raw.match(/^([^:\n]{3,90}):\s+([\s\S]{3,})$/);
  if (colon && q && !q.opts) {
    return '<div class="quiz-q-intro">' + esc(colon[1].trim()) + '</div><div class="quiz-source">' + quizBlankHtml(colon[2].trim()) + '</div>';
  }
  return '<div class="quiz-q-plain">' + quizBlankHtml(raw) + '</div>';
}
function quizPassageHtml(passage) {
  const paras = String(passage || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  return '<section class="quiz-passage" aria-label="Bài đọc"><div class="quiz-passage-title">Bài đọc</div>'
    + paras.map(p => '<p>' + quizBlankHtml(p) + '</p>').join('') + '</section>';
}
function quizOptionsHtml(q, pick) {
  const opts = q.opts || [];
  const maxLen = Math.max.apply(null, opts.map(o => String(o).length).concat([0]));
  const kind = quizLayoutKind(q);
  let cls = 'opts';
  if (kind === 'judge') cls += ' opts-judge';
  else if (opts.length >= 3 && maxLen <= 30) cls += ' opts-grid';
  else if (opts.length === 2 && maxLen <= 42) cls += ' opts-pair';
  if (opts.some(o => /→/.test(String(o)))) cls += ' opts-sequence';
  const numberedItems = /\n(?:[A-D]|[1-9])[.)]\s/.test(String(q.q || ''));
  const optDisplay = o => numberedItems && /^[A-D](?:\s*→\s*[A-D])+$/.test(String(o).trim())
    ? String(o).replace(/[A-D]/g, ch => String('ABCD'.indexOf(ch) + 1)) : o;
  return '<div class="' + cls + '" role="group" aria-label="Các đáp án">' + opts.map((o, i) =>
    '<button class="opt' + (pick && pick.opt === i ? ' selected' : '') + '" id="opt' + i + '" onclick="answerOpt(' + i + ')" aria-pressed="' + (pick && pick.opt === i ? 'true' : 'false') + '">'
    + '<span class="opt-letter">' + 'ABCD'[i] + '</span><span class="opt-text">' + quizBlankHtml(optDisplay(o)) + '</span></button>').join('') + '</div>';
}
function arrangeSelectedHtml() {
  return quiz.arrangeSel.length
    ? quiz.arrangeSel.map((w, pos) => `<button type="button" class="wchip selected-wchip" onclick="unpickWord(${pos})" title="Bấm để trả lại từ này" aria-label="Trả lại từ ${esc(w)}">${esc(w)}</button>`).join('')
    : '<span class="quiz-arrange-empty">…</span>';
}
function syncArrangePick() {
  if (!quiz.deferGrade) return;
  const q = quiz.questions[quiz.idx];
  if (!quiz.arrangeSel.length) { delete quiz.picks[quiz.idx]; paintQuizMeta(); return; }
  const val = quiz.arrangeSel.join(' ');
  quiz.picks[quiz.idx] = { q, correct: norm(val) === norm(q.accept[0]), userText: val, arrangeSel: quiz.arrangeSel.slice(), arrangeSelIdx: quiz.arrangeSelIdx.slice() };
  paintQuizMeta();
}
function renderQuiz() {
  renderNav();
  const m = $('#main');
  if (quiz.idx >= quiz.questions.length) return finishQuiz();
  const q = quiz.questions[quiz.idx];
  quiz.answered = false;
  const pick = quiz.deferGrade ? quiz.picks[quiz.idx] : null;
  quiz.arrangeSel = pick && pick.arrangeSel ? pick.arrangeSel.slice() : [];
  quiz.arrangeSelIdx = pick && Array.isArray(pick.arrangeSelIdx) ? pick.arrangeSelIdx.slice() : [];
  if (q.arrange && quiz.arrangeSel.length && quiz.arrangeSelIdx.length !== quiz.arrangeSel.length) {
    const taken = new Set();
    quiz.arrangeSelIdx = quiz.arrangeSel.map(w => {
      const ci = q.arrange.findIndex((x, xi) => x === w && !taken.has(xi));
      if (ci >= 0) taken.add(ci);
      return ci;
    }).filter(ci => ci >= 0);
    quiz.arrangeSel = quiz.arrangeSelIdx.map(ci => q.arrange[ci]);
  }
  let body = '';
  if (q.kind) body += `<div style="margin-bottom:8px"><span class="pill blue">${esc(q.kind)}</span></div>`;
  if (q.visual) body += q.visual;
  if (q.passage) body += quizPassageHtml(q.passage);
  if (q.audio) body += `<div class="audio-row">
    <button class="btn blue small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio, quiz.questions[quiz.idx].slowAudio || false)">${ICON_SPEAKER} Nghe</button>
    <button class="btn ghost small audio-btn" onclick="speak(quiz.questions[quiz.idx].audio,true)">${ICON_TURTLE} Nghe chậm</button>
    </div>`;
  body += `<div class="quiz-q quiz-q--${quizLayoutKind(q)}">${quizQuestionHtml(q.q, q)}</div>`;
  if (q.opts) {
    body += quizOptionsHtml(q, pick);
  } else if (q.arrange) {
    const usedChips = new Set(quiz.arrangeSelIdx);
    body += `<div class="quiz-arrange-zone"><div class="quiz-zone-label">Câu của bạn</div><div class="answer-line" id="arrLine">${arrangeSelectedHtml()}</div></div>
      <div class="quiz-arrange-zone"><div class="quiz-zone-label">Từ gợi ý</div><div class="wordbank">${q.arrange.map((w, i) => `<button class="wchip${usedChips.has(i) ? ' used' : ''}" id="chip${i}" onclick="pickWord(${i})">${esc(w)}</button>`).join('')}</div></div>
      ${quiz.deferGrade ? '' : '<div class="quiz-arrange-actions"><button class="btn blue" onclick="answerArrange()">Chấm điểm</button></div>'}`;
  } else {
    const longWrite = (q.accept && q.accept[0] && q.accept[0].length > 80) || /đoạn văn|bài mẫu|Writing/i.test(String(q.type || ''));
    if (longWrite) {
      body += `<div class="typebox typebox-long"><textarea id="typeAns" name="jj-answer" rows="6" placeholder="Viết câu trả lời của bạn..." autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done" data-form-type="other" data-lpignore="true" oninput="typePick(this.value)">${pick ? esc(pick.userText || '') : ''}</textarea><button class="btn blue" onclick="answerType()">${quiz.deferGrade ? 'Lưu đáp án' : 'Chấm điểm'}</button></div>`;
    } else {
      body += `<div class="typebox"><input id="typeAns" name="jj-answer" placeholder="Gõ câu trả lời của bạn..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" data-form-type="other" data-lpignore="true" value="${pick ? esc(pick.userText || '') : ''}"
        oninput="typePick(this.value)" onkeydown="if(event.key==='Enter')answerType()"><button class="btn blue" onclick="answerType()">${quiz.deferGrade ? 'Lưu đáp án' : 'Chấm điểm'}</button></div>`;
    }
  }
  body += `<div id="feedback"></div>`;
  const deferNav = quiz.deferGrade ? `<div class="quiz-navrow">
      <button class="btn ghost small" onclick="gotoQuestion(${quiz.idx - 1})" ${quiz.idx === 0 ? 'disabled' : ''}>← Câu trước</button>
      ${quiz.idx + 1 < quiz.questions.length ? `<button class="btn blue small" onclick="gotoQuestion(${quiz.idx + 1})">Câu tiếp theo →</button>` : '<button class="btn blue small" onclick="submitQuiz()">📨 Nộp bài</button>'}
    </div>
    <div class="qnav" aria-label="Danh sách câu hỏi">${quiz.questions.map((_, i) => `<button class="qnav-btn${quiz.picks[i] ? ' done' : ''}${i === quiz.idx ? ' cur' : ''}" onclick="gotoQuestion(${i})" aria-label="Câu ${i + 1}${quiz.picks[i] ? ' đã làm' : ''}">${i + 1}</button>`).join('')}</div>` : '';
  m.innerHTML = quizHeader() + `<div class="card quiz-card">${body}${deferNav}</div>`;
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
function cleanWhy(t) {
  return String(t || '')
    .replace(/Bản dịch mẫu dùng đúng cấu trúc[^.]*\.\s*/g, '')
    .replace(/Câu này (giữ nguyên nghĩa và )?dùng đúng cấu trúc[^.]*\.\s*/g, '')
    .replace(/Câu viết lại giữ nguyên nghĩa và dùng đúng cấu trúc[^.]*\.\s*/g, '')
    .replace(/Đối chiếu với đoạn văn và bản dịch của bài đọc\.\s*/g, '')
    .replace(/Đọc to và đánh vần lại cả từ để nhớ mặt chữ\.\s*/g, '')
    .replace(/Học thành ngữ theo cả cụm, không dịch từng từ\.\s*/g, '')
    .replace(/Cách diễn đạt khác đúng ngữ pháp cũng có thể chấp nhận khi tự chấm\.\s*/g, '')
    .replace(/\s{2,}/g, ' ').trim();
}
function showFeedback(correct, userText) {
  const q = quiz.questions[quiz.idx];
  const correctText = q.opts ? q.opts[q.ans] : q.accept[0];
  $('#feedback').innerHTML = `<div class="feedback ${correct ? 'ok' : 'bad'}">
    <b class="t">${correct ? '✅ Đúng rồi! +1 điểm' : '❌ Chưa đúng · Loại lỗi: ' + esc(errorKind(q))}</b>
    ${correct ? '' : `<div style="margin-top:6px">Bạn trả lời: <b>${esc(userText || '(bỏ trống)')}</b><br>Đáp án đúng: <b>${esc(correctText)}</b>${quiz.reinforceVocab && q.srcWordObj && (q.reinforceCount || 0) < 3 ? '<br>🔁 Từ này sẽ lặp lại sau vài câu để củng cố.' : ''}</div>`}
    <div class="why"><b>Giải thích:</b> ${esc(cleanWhy(q.why))}</div>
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
  if (!correct && quiz.reinforceVocab && q.srcWordObj && (q.reinforceCount || 0) < 3) {
    // Lap lai cung co tu sai sau vai cau, dang cau khac; toi da 3 lan/tu
    const rq = makeVocabReinforce(q.srcWordObj, quiz.reinforcePool || [q.srcWordObj], q.type, (q.reinforceCount || 0) + 1);
    if (rq) {
      rq.reinforceCount = (q.reinforceCount || 0) + 1;
      const at = Math.min(quiz.questions.length, quiz.idx + 6);
      quiz.questions.splice(at, 0, personalizeQuestion(rq));
    }
    // Tu sai dua vao lich on SRS, den han ngay
    const wObj = (quiz.reinforceWords || []).find(x => x.word.toLowerCase() === String(q.srcWord || '').toLowerCase());
    if (wObj && wObj.key) S.srs[wObj.key] = { due: Date.now(), step: 0 };
  }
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
  if (!chip || chip.classList.contains('used')) return;
  chip.classList.add('used');
  if (!Array.isArray(quiz.arrangeSelIdx)) quiz.arrangeSelIdx = [];
  quiz.arrangeSelIdx.push(i);
  quiz.arrangeSel.push(quiz.questions[quiz.idx].arrange[i]);
  $('#arrLine').innerHTML = arrangeSelectedHtml();
  syncArrangePick();
};
window.unpickWord = function (pos) {
  if (quiz.answered) return;
  if (!Array.isArray(quiz.arrangeSelIdx) || pos < 0 || pos >= quiz.arrangeSel.length) return;
  const chipIdx = quiz.arrangeSelIdx[pos];
  quiz.arrangeSel.splice(pos, 1);
  quiz.arrangeSelIdx.splice(pos, 1);
  const chip = $('#chip' + chipIdx);
  if (chip) chip.classList.remove('used');
  $('#arrLine').innerHTML = arrangeSelectedHtml();
  syncArrangePick();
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
      <div class="mut" style="margin-top:8px">Ưu tiên ôn lại: <b>${esc(weakList[0][0])}</b>.</div></div>` : (unanswered > 0 ? '<p style="margin-top:14px">Bạn chưa làm câu nào trong bài này.</p>' : '<p style="margin-top:14px">🎉 Không sai câu nào. Xuất sắc!</p>')}
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:20px">
      ${cfg.retry ? `<button class="btn" onclick="${cfg.retry}">↻ Làm lại</button>` : ''}
      <button class="btn blue" onclick="go('${cfg.backTo || 'home'}')">Tiếp tục học →</button>
    </div></div>
  ${cfg.deferGrade ? `<div class="card" style="margin-top:18px"><h2>📝 Bài đã sửa — xem lại toàn bộ (${total} câu)</h2>
    <div class="mut" style="margin-bottom:10px">Đúng ${cfg.correct} · Sai ${wrongs.length - unanswered > 0 ? wrongs.length - unanswered : 0} · Chưa làm ${unanswered}.</div>
    ${cfg.answers.map((a, i) => `<div class="wrong-item review-item ${a.correct ? 'review-ok' : 'review-bad'}">
      <div><span class="pill ${a.correct ? 'green' : 'red'} review-badge">${a.correct ? '✅ Đúng' : (a.userText ? '❌ Sai' : '⬜ Chưa làm')}</span> <b>Câu ${i + 1}. ${esc(a.q.q)}</b></div>
      ${a.q.visual || ''}
      ${a.q.passage ? `<div class="mut" style="margin-top:6px;white-space:pre-line">${esc(a.q.passage)}</div>` : ''}
      ${a.q.audio ? `<div class="mut">Câu nghe: “${esc(a.q.audio)}” <button class="speak-btn" onclick="speak('${esc(a.q.audio).replace(/'/g, "\\'")}')">🔊 Nghe lại</button></div>` : ''}
      <div style="margin-top:6px">Đáp án của bạn: <b>${esc(a.userText || '(chưa làm)')}</b></div>
      <div>Đáp án đúng: <b>${esc(a.q.opts ? a.q.opts[a.q.ans] : a.q.accept[0])}</b></div>
      <div class="mut" style="margin-top:6px"><b>Giải thích:</b> ${esc(cleanWhy(a.q.why))}</div>
      </div>`).join('')}</div>`
  : wrongs.length ? `<div class="card" style="margin-top:18px"><h2>❌ Các câu sai để xem lại (${wrongs.length})</h2>
    ${wrongs.map(a => `<div class="wrong-item">
      <div><b>${esc(a.q.q)}</b></div>
      ${a.q.audio ? `<div class="mut">Câu nghe: “${esc(a.q.audio)}” <button class="speak-btn" onclick="speak('${esc(a.q.audio).replace(/'/g, "\\'")}')">🔊 Nghe lại</button></div>` : ''}
      <div>Bạn trả lời: <b>${esc(a.userText || '(bỏ trống)')}</b></div>
      <div>Đáp án đúng: <b>${esc(a.q.opts ? a.q.opts[a.q.ans] : a.q.accept[0])}</b></div>
      <div class="mut" style="margin-top:6px"><b>Giải thích:</b> ${esc(cleanWhy(a.q.why))}</div>
      </div>`).join('')}</div>` : ''}`;
  window.scrollTo(0, 0);
}

/* ---------- Bai hoc ---------- */
/* Trang bai hoc dang tab tung phan gon (28/12/2026) */
let lessonTab = 'vocab';
let lessonGroup = 0;
let lessonKey = '';
let lessonCur = null;
const LESSON_TABS = [
  ['vocab', 'Từ vựng'], ['patterns', 'Mẫu câu & Nghe'], ['practice', 'Bài tập']
];
/* Cuon qua thanh tab bai hoc thi chuyen dang vien tron noi ben phai - ca may tinh lan dien thoai (29/12/2026) */
function initTabsDock(tabsId, spacerId, bodyClass) {
  const t = document.getElementById(tabsId);
  if (!t) { document.body.classList.remove(bodyClass); return; }
  let spacer = document.getElementById(spacerId);
  if (!spacer) {
    spacer = document.createElement('div');
    spacer.id = spacerId;
    spacer.className = 'lesson-tabs-spacer';
    t.parentNode.insertBefore(spacer, t.nextSibling);
  }
  const update = () => {
    const el = document.getElementById(tabsId);
    const sp = document.getElementById(spacerId);
    if (!el || !sp) { document.body.classList.remove(bodyClass); return; }
    /* Do moc dock theo vi tri tu nhien cua thanh tab: tam thoi bo sticky/fixed
       roi do lai. Neu do truc tiep luc thanh dang dinh (sau khi bam chuyen tab
       o vi tri cuon sau), rect.top la vi tri dinh tren man hinh nen moc bi
       cong don scrollY, thanh tron xuat hien rat tre hoac khong xuat hien,
       thanh ngang dinh de len noi dung (29/12/2026). */
    const prevPos = el.style.position;
    const wasDocked = el.classList.contains('dock');
    if (!wasDocked) document.body.classList.remove(bodyClass);
    el.style.position = 'static';
    const naturalY = el.getBoundingClientRect().top + window.scrollY;
    const naturalH = wasDocked ? 0 : el.offsetHeight;
    el.style.position = prevPos;
    if (!wasDocked) { el.dataset.dockY = String(naturalY); el.dataset.dockH = String(naturalH || 64); }
    if (naturalH) sp.style.height = (naturalH + 28) + 'px';
    /* Dau trang luon la thanh tab ngang; chi khi cuon xuong khoi thanh tab
       goc (qua het chieu cao cua no) moi hien vien tron/mini. Moc tru som
       120px truoc day lam vien tron xuat hien ngay o dau trang desktop
       khi thanh tab nam gan dinh trang (29/12/2026). */
    const dockY = wasDocked ? parseFloat(el.dataset.dockY || naturalY) : naturalY;
    const dockH = parseFloat(el.dataset.dockH || naturalH || 64);
    const shouldDock = window.scrollY > dockY + dockH + 24;
    /* Trang thai mo phai reset khi thanh mini an (cuon ve vung thanh tab
       ngang): bo class open dong thoi dua icon ve ☰ va aria-expanded=false,
       neu khong cuon xuong lai se thay icon × nhung tab khong hien
       (loi iPhone 29/12/2026). Dong bo lai ca khi dang dock ma khong mo. */
    if (!shouldDock) el.classList.remove('open');
    if (!el.classList.contains('open')) {
      const tg = el.querySelector('.tabs-mini-toggle');
      if (tg) {
        if (tg.textContent !== '☰') tg.textContent = '☰';
        tg.setAttribute('aria-expanded', 'false');
        tg.setAttribute('aria-label', 'Mở các tab');
      }
    }
    el.classList.toggle('dock', shouldDock);
    sp.classList.toggle('on', shouldDock);
    document.body.classList.toggle(bodyClass, shouldDock);
  };
  if (!window.__tabsDockBound) {
    window.__tabsDockBound = true;
    window.__tabsDockUpdates = {};
    const runAll = () => Object.values(window.__tabsDockUpdates || {}).forEach(fn => fn());
    window.addEventListener('scroll', runAll, { passive: true });
    window.addEventListener('resize', runAll);
  }
  window.__tabsDockUpdates[tabsId] = update;
  window.__lessonDockUpdate = update;
  update();
}
/* Nut mini tron dien thoai: an vao mo cac tab, an lai thu gon.
   Chon tab xong trang render lai nen thanh tu thu ve nut tron. */
window.toggleTabsMini = function (btn) {
  const bar = btn.closest('.lesson-tabs,.unit-tabs');
  if (!bar) return;
  const open = bar.classList.toggle('open');
  btn.textContent = open ? '×' : '☰';
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Thu gọn các tab' : 'Mở các tab');
};
function initLessonTabsDock() { initTabsDock('lessonTabs', 'lessonTabsSpacer', 'lesson-docked'); }
function initUnitTabsDock() { initTabsDock('unitTabs', 'unitTabsSpacer', 'unit-docked'); }
/* Bam tab trong vien tron mini: chuyen tab va cuon ve dau noi dung tab do
   (dau panel ngay duoi thanh tab), thanh van o dang vien tron ben phai. */
function scrollToTabContent(spacerId) {
  const sp = document.getElementById(spacerId);
  const panel = sp && sp.nextElementSibling;
  if (!panel) return;
  const offset = window.innerWidth <= 820 ? 70 : 16;
  window.scrollTo(0, Math.max(0, panel.getBoundingClientRect().top + window.scrollY - offset));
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
  if (lessonKey !== key) { lessonKey = key; lessonTab = 'vocab'; lessonGroup = 0; }
  if (!LESSON_TABS.some(t => t[0] === lessonTab)) lessonTab = 'vocab';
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
      <div class="lp-text"><b>${esc(unitText(p[0], p[0] + ' ' + p[1]))}</b><span class="mut">${esc(unitText(p[1], p[0] + ' ' + p[1]))}</span></div>
      <div class="lp-btns"><button class="speak-btn" onclick="speak('${esc(unitText(p[0], p[0] + ' ' + p[1])).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe</button>
      <button class="speak-btn" onclick="speak('${esc(unitText(p[0], p[0] + ' ' + p[1])).replace(/'/g, "\\'")}',true)">🐢 Chậm</button></div></div>`).join('')}</div>${navBtns}</div>`;

  const practiceHtml = `<div class="lesson-practice-grid lesson-practice-3">
    <div class="card lesson-panel lesson-practice-card"><span class="lt-ic big">${jjIcon('vocab', 36)}</span><h2>1. Từ vựng</h2>
      <button class="btn blue" onclick="startLessonPartQuiz('${lv}',${pos},'vocab')">▶ Bài tập Từ vựng</button>
      <div class="lesson-groupquiz">${Array.from({ length: groupCount }, (_, g) =>
        `<button class="speak-btn" onclick="startLessonGroupQuiz('${lv}',${pos},${g})">${jjIcon('write', 18)} Nhóm ${g + 1}</button>`).join('')}</div></div>
    <div class="card lesson-panel lesson-practice-card final"><span class="lt-ic big">${jjIcon('write', 36)}</span><h2>2. Tổng hợp</h2>
      <p><b>Đạt ≥80%</b> mới đánh dấu ĐÃ HỌC và mở bài tiếp theo.${rec.best != null ? `<br><span class="mut">Điểm cao nhất: <b>${rec.best}%</b> · ${rec.attempts || 0} lần làm</span>` : ''}</p>
      <button class="btn" onclick="startLessonQuiz('${lv}',${pos})">▶ Làm bài Tổng hợp</button></div>
  </div><div class="card lesson-panel" style="margin-top:14px">${navBtns}</div>`;

  const panels = { vocab: vocabHtml, patterns: patternsHtml, practice: practiceHtml };
  $('#main').innerHTML = `
  <div class="hero lesson-hero"><h2 style="margin:0">${esc(l.t)}</h2></div>
  <div class="lesson-tabs" id="lessonTabs" role="tablist"><button type="button" class="tabs-mini-toggle" aria-label="Mở các tab" aria-expanded="false" onclick="toggleTabsMini(this)">☰</button>${LESSON_TABS.map(([id, name]) =>
    `<button role="tab" aria-selected="${lessonTab === id}" class="${lessonTab === id ? 'on' : ''}" onclick="lessonGo('${id}')">${name}</button>`).join('')}</div>
  ${panels[lessonTab] || vocabHtml}`;
  initLessonTabsDock();
  if (keepPlace) { scrollToTabContent('lessonTabsSpacer'); initLessonTabsDock(); }
  else window.scrollTo(0, 0);
};
function lessonWordObjs(lv, pos) { return lessonWordList(lv, pos); }
function lessonSynthesisQuestions(lv, pos, count, seed) {
  const generic = ['Viết lại câu (paraphrase)', 'Điền từ đoạn văn', 'Nghe chép đoạn dài'];
  const audioWords = q => String(q.audio || '').trim().split(/\s+/).filter(Boolean).length;
  const maxAudioWords = { A1: 7, A2: 9, B1: 12 }[lv] || 99;
  const slowRate = { A1: 0.68, A2: 0.74, B1: 0.82 }[lv] || 0;
  const pool = dedupeQuestions(lessonQuestions(effectiveLesson(lv, pos, 9999, seed), 400, seed)
    .filter(q => !generic.includes(q.type))
    .filter(q => !q.audio || audioWords(q) <= maxAudioWords)
    .map(q => (q.audio && slowRate) ? Object.assign({}, q, { slowAudio: slowRate }) : q));
  /* Da dang dang cau: boc vong tron theo type (trac nghiem, dien cho
     trong, go dap an, sap xep, noi, True/False, Yes/No, nghe, sua loi,
     viet lai, dich...) nen mot dang khong chiem nhieu cau lien tiep.
     Cung mot cau nguon (mau cau/tu cua bai) toi da 2 cau trong de de
     tranh cam giac lap lai; thieu cau moi noi long gioi han. */
  const sourceOf = q => {
    if (q.audio) return 'a:' + norm(q.audio);
    const m = String(q.q || '').match(/“([^”]{4,})”/);
    return m ? 'q:' + norm(m[1]) : 't:' + norm(q.q);
  };
  const byType = {};
  pool.forEach(q => { (byType[q.type] = byType[q.type] || []).push(q); });
  const types = shuffle(Object.keys(byType), seed + 11);
  types.forEach((t, i) => { byType[t] = shuffle(byType[t], seed + 101 + i * 37); });
  const picked = []; const used = new Set(); const sourceCount = {};
  const take = (q, cap) => {
    if (picked.length >= count || used.has(q)) return false;
    const src = sourceOf(q);
    if ((sourceCount[src] || 0) >= cap) return false;
    sourceCount[src] = (sourceCount[src] || 0) + 1;
    used.add(q); picked.push(q); return true;
  };
  // Du moi dang cau hoi truoc: moi dang mot cau, khong de gioi han trung
  // cau nguon lam mat dang (vd hieu cau va sua loi sai cung trich ten
  // cau truc ngu phap cua bai).
  types.forEach(t => { const cand = byType[t].find(q => !used.has(q)); if (cand) take(cand, 99); });
  for (const cap of [2, 99]) {
    let round = 0, added = true;
    while (picked.length < count && added) {
      added = false;
      for (const t of types) {
        const cand = byType[t].find(q => !used.has(q) && (sourceCount[sourceOf(q)] || 0) < cap);
        if (cand && take(cand, cap)) added = true;
        if (picked.length >= count) break;
      }
      round++;
      if (round > 60) break;
    }
    if (picked.length >= count) break;
  }
  // Dam bao it nhat 2 cau nghe bam bai o moi cap (cap cao nghe dai/nhanh hon)
  let audioPicked = picked.filter(q => q.audio).length;
  if (audioPicked < 2) {
    const extraAudio = shuffle(pool.filter(q => q.audio && !used.has(q)), seed + 66);
    for (const aq of extraAudio) {
      if (audioPicked >= 2) break;
      const idx = picked.findIndex(q => !q.audio);
      if (idx < 0) break;
      used.delete(picked[idx]); picked[idx] = aq; used.add(aq); audioPicked++;
    }
  }
  return mixByType(picked.slice(0, count), seed + 55);
}
window.startLessonQuiz = function (lv, pos) {
  const { l, i } = lessonsOf(lv)[pos];
  const count = Math.max(24, { 15: 12, 25: 16, 40: 20, 60: 24 }[S.settings.minutes] || 16); // du moi dang cau hoi, bam sat bai
  startQuiz({
    title: `Bài tập Tổng hợp: ${l.t}`, subtitle: `${lv} · ${count} câu · đậu ≥80% để mở bài tiếp theo`,
    questions: lessonSynthesisQuestions(lv, pos, count, freshSeed()),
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
    title: `Luyện tập: ${l.t}`, subtitle: '',
    questions: lessonQuestions(effectiveLesson(lv, pos, 30, Date.now() % 100000), 10, Date.now() % 100000), backTo: 'roadmap',
    retry: `startLessonPractice('${lv}',${pos})`
  });
};
window.startLessonPartQuiz = function (lv, pos, part) {
  const { l } = lessonsOf(lv)[pos];
  const seed = Date.now() % 100000;
  let questions, title, subtitle, extra = {};
  if (part === 'vocab') {
    // Phu het moi tu cua bai, sai tu nao lap lai cung co tu do
    const words = lessonWordList(lv, pos);
    title = `Bài tập Từ vựng: ${l.t}`;
    subtitle = '';
    questions = wordsToQuestions(words, l.t, words.length, { coverAll: true });
    extra = { reinforceVocab: true, reinforcePool: words.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]), reinforceWords: words };
  } else {
    title = `Bài tập Ngữ pháp: ${l.t}`;
    const all = lessonQuestions(effectiveLesson(lv, pos, 40, seed), 90, seed);
    questions = shuffle(all.filter(q => q.skill === 'Ngữ pháp'), seed + 5).slice(0, 12);
    if (questions.length < 6) questions = all.slice(0, 12);
  }
  startQuiz(Object.assign({
    title, subtitle: subtitle || '',
    questions, backTo: 'roadmap',
    retry: `startLessonPartQuiz('${lv}',${pos},'${part}')`
  }, extra));
};
window.startLessonGroupQuiz = function (lv, pos, gi) {
  const { l } = lessonsOf(lv)[pos];
  const GROUP = 25;
  const slice = lessonWordList(lv, pos).slice(gi * GROUP, (gi + 1) * GROUP);
  startQuiz({
    title: `Bài tập nhóm ${gi + 1}: ${l.t}`,
    subtitle: '',
    questions: wordsToQuestions(slice, 'Nhóm ' + (gi + 1) + ' · ' + l.t, slice.length, { coverAll: true }),
    reinforceVocab: true,
    reinforcePool: slice.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]),
    reinforceWords: slice,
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
  <div class="hero"><h2>${icon('vocab', 30)} Kho từ ${lv}</h2>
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
function wordsToQuestions(words, title, count, opts) {
  const seed = Date.now() % 100000;
  // Bai tap Tu vung xoay quanh TAT CA tu cua bai: coverAll (bai lo trinh +
  // nhom) dung toan bo tu lam nguon cau hoi + lua chon nhieu o moi cap,
  // ke ca bai B2/IELTS nhieu tram tu; chi kho tu/chu de (khong coverAll)
  // moi lay mau 60 tu de khong sinh cau qua nang.
  const coverAll = !!(opts && opts.coverAll);
  const pool = (coverAll || words.length <= 120) ? shuffle(words, seed) : shuffle(words, seed).slice(0, 60);
  const fakeLesson = {
    w: pool.map(w => [w.word, w.ipa, w.pos, w.vi, w.ex]),
    p: [],
    g: { t: title, note: '', ex: [] }
  };
  return lessonQuestions(fakeLesson, count, seed, { vocabOnly: true, coverAll });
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
      <span class="vocab-card-top"><span class="vocab-ic bank">${levelIcon(lv, 34)}</span><b class="vocab-name" title="Kho từ ${lv}"><span class="bank-prefix">Kho từ </span>${lv}</b><span class="vocab-arrow" aria-hidden="true">→</span></span>
      <span class="vocab-meta"><span><strong>${words.length.toLocaleString('vi')}</strong> từ</span><span class="vocab-dot">·</span><span>đã thuộc <strong>${known.toLocaleString('vi')}</strong></span></span>
      <span class="vocab-prog"><span class="progress"><i style="width:${pct}%"></i></span><span class="vocab-pct">${pct}%</span></span>
    </button>`;
  }).join('');
  return topbar() + `<div class="card"><h2>${icon('vocab', 26)} Kho từ vựng đầy đủ</h2>
    <button type="button" class="verb-entry" onclick="go('verbs')"><span class="verb-entry-ic">${jjIcon('grammar', 26)}</span><span class="verb-entry-tx"><b>Động từ bất quy tắc</b><small>${IRREGULAR_VERBS.length} động từ</small></span><span class="verb-entry-arrow" aria-hidden="true">→</span></button>
    <h3 style="margin-top:18px">Kho từ theo cấp độ</h3>
    <div class="topics" style="margin-top:12px">${bankCards}</div>
    <h3 style="margin-top:22px">Từ vựng theo chủ đề</h3></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => !t.id.startsWith('pv-') && !t.id.startsWith('event-') && !t.id.startsWith('phrase-') && !t.id.startsWith('pro-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Chủ đề theo sự kiện</h3></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('event-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Từ vựng theo chuyên ngành</h3></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('pro-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Cụm từ theo loại</h3></div>
  <div class="topics" style="margin-top:18px">${D.topics.filter(t => t.id.startsWith('phrase-')).map(topicCard).join('')}</div>
  <div class="card" style="margin-top:26px"><h3>Cụm động từ với…</h3></div>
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
  <div class="hero"><h2>${topicIcon(t, 32)} ${esc(t.name)}</h2>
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
      <p class="mut" style="margin:12px 0">Hiện không có từ nào đến hạn ôn.</p>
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
</div>
        <div class="face back"><div class="big" style="color:var(--navy)">${esc(w.vi)}</div>
          <div style="font-style:italic">“${esc(unitText(w.ex))}”</div>
          ${exViHtml(w.ex)}
          <button class="speak-btn" onclick="event.stopPropagation();speak('${esc(unitText(w.ex)).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe câu ví dụ</button></div>
      </div></div>
    <div class="rate">
      <button style="background:#e02424" onclick="rateWord(0)">Quên</button>
      <button style="background:#ff8a00" onclick="rateWord(1)">Khó</button>
      <button style="background:#1d6fe0" onclick="rateWord(2)">Nhớ</button>
      <button style="background:#0e9f6e" onclick="rateWord(3)">Dễ · Đã thuộc</button>
    </div>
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
    <div class="mut" id="essayPrompt"></div>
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
    if (q.opts) {
      const keep = q.opts.map((o, oi) => [o, oi]).filter(([o]) => !['—', '-', ''].includes(String(o).trim()));
      if (keep.length && keep.length !== q.opts.length) {
        q = Object.assign({}, q, { opts: keep.map(([o]) => o), ans: keep.findIndex(([, oi]) => oi === q.ans) });
      }
    }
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
    <div style="font-size:26px;font-weight:800;color:var(--navy);margin:16px 0 6px">${esc(unitText(p.en, p.en + ' ' + p.vi))}</div>
    <div class="mut">${esc(unitText(p.vi, p.en + ' ' + p.vi))}</div>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
      <button class="btn blue small" onclick="speak('${esc(unitText(p.en, p.en + ' ' + p.vi)).replace(/'/g, "\\'")}')">${jjIcon('volume', 18)} Nghe mẫu</button>
      <button class="btn ghost small" onclick="speak('${esc(unitText(p.en, p.en + ' ' + p.vi)).replace(/'/g, "\\'")}',true)">🐢 Nghe chậm</button>
      <button class="btn small" onclick="recordSpeak('${esc(unitText(p.en, p.en + ' ' + p.vi)).replace(/'/g, "\\'")}')">${jjIcon('speak', 18)} Đọc theo bằng micro</button>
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
    <div class="setrow"><div><b>Mục tiêu học</b></div>
      <div class="seg">${goals.map(([id, name]) => `<button class="${S.settings.goals.includes(id) ? 'on' : ''}" onclick="toggleGoal('${id}')">${name}</button>`).join('')}</div></div>
    <div class="setrow"><div><b>Thời gian học mỗi ngày</b></div>
      <div class="seg">${[15, 25, 40, 60].map(m => `<button class="${S.settings.minutes === m ? 'on' : ''}" onclick="setMinutes(${m})">${m} phút</button>`).join('')}</div></div>
    <div class="setrow"><div><b>Giọng đọc mẫu</b></div>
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
  let vvRaf = 0, vvTimer = 0;
  function syncVV() {
    if (vvRaf) return;
    vvRaf = requestAnimationFrame(() => {
      vvRaf = 0;
      const ae = document.activeElement;
      const kb = isField(ae) || document.body.classList.contains('kb-open');
      let gap = 0;
      const vv = window.visualViewport;
      if (!kb && vv) gap = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      if (!isFinite(gap) || gap < 0) gap = 0;
      if (gap > 100) gap = 100;
      document.documentElement.style.setProperty('--vvb', gap + 'px');
    });
  }
  function syncVVSoon() { syncVV(); clearTimeout(vvTimer); vvTimer = setTimeout(syncVV, 350); }
  window.addEventListener('resize', syncVV);
  window.addEventListener('orientationchange', syncVVSoon);
  window.addEventListener('scroll', syncVV, { passive: true });
  window.addEventListener('pageshow', syncVVSoon);
  document.addEventListener('focusin', syncVV);
  document.addEventListener('focusout', syncVVSoon);
  syncVV();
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
    vv.addEventListener('resize', syncVV);
    vv.addEventListener('scroll', syncVV);
    onVv();
  }
})();


/* ---------- Tu tai lai khi co ban moi sau deploy (28/12/2026) ---------- */
(function initVersionWatch() {
  // Moc phien ban nhung san trong HTML server tra ve: mo lai app sau deploy
  // ma HTML/JS con ban cu trong cache thi lan hoi dau tien da biet ngay la
  // co ban moi (truoc day lan hoi dau chi lay moc nen khong bao gio tai lai).
  let knownVersion = window.__JJ_VERSION__ || null;
  let pendingVersion = null;
  let checking = false;
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('_v')) { u.searchParams.delete('_v'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
  } catch (e) {}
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
    let tries = 0;
    try { const rec = JSON.parse(sessionStorage.getItem('jj-reload-tries') || '{}'); if (rec.v === pendingVersion) { tries = rec.n || 0; if (tries > 0 && Date.now() - (rec.t || 0) < 3000) return; } } catch (e) {}
    if (tries >= 8) return;
    try { sessionStorage.setItem('jj-reload-tries', JSON.stringify({ v: pendingVersion, n: tries + 1, t: Date.now() })); } catch (e) {}
    // Tai lai kem tham so pha cache de trinh duyet/PWA khong lay lai HTML cu.
    try {
      const u = new URL(location.href);
      u.searchParams.set('_v', pendingVersion + '-' + Date.now());
      location.replace(u.pathname + u.search + u.hash);
    } catch (e) { location.reload(); }
  }
  function onNewVersion(v) {
    pendingVersion = v;
    tryReloadPending();
  }
  function check() {
    if (checking) return;
    checking = true;
    fetch('/api/app-version', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const v = j && (j.v || j.version);
        if (!v) return;
        if (knownVersion === null) { knownVersion = v; return; }
        if (v !== knownVersion && v !== pendingVersion) onNewVersion(v);
      })
      .catch(() => {})
      .finally(() => { checking = false; });
  }
  function watchVersionStream() {
    if (!window.EventSource) return;
    try {
      const stream = new EventSource('/api/app-version-stream');
      stream.addEventListener('version', event => {
        let data = null;
        try { data = JSON.parse(event.data || '{}'); } catch (e) {}
        const v = data && (data.v || data.version);
        if (!v) return;
        if (knownVersion === null) { knownVersion = String(v); return; }
        if (String(v) !== knownVersion && String(v) !== pendingVersion) onNewVersion(String(v));
      });
      stream.onerror = () => setTimeout(check, 250);
    } catch (e) { /* trinh duyet cu: vong hoi 1 giay ben duoi van chay */ }
  }
  check();
  watchVersionStream();
  setInterval(check, 1000);
  setInterval(tryReloadPending, 500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); tryReloadPending(); } });
  window.addEventListener('focus', () => { check(); tryReloadPending(); });
  window.addEventListener('hashchange', () => setTimeout(tryReloadPending, 300));
  window.addEventListener('pageshow', () => { check(); tryReloadPending(); });
  window.addEventListener('online', () => { check(); tryReloadPending(); });
})();

/* ---------- Khoi dong ---------- */
loadState().then(() => {
  const authmsg = new URLSearchParams(location.search).get('authmsg');
  if (authmsg) { try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} }
  const route = location.hash.replace(/^#\/?/, '');
  if (route) applyRoute(route);
  else { try { history.replaceState({ route: 'home' }, '', '#/home'); } catch (e) {} currentRoute = 'home'; render(); }
  if (authmsg === 'google-ok' && currentUser) {
    clearGuestState();
  } else if (authmsg === 'google-unconfigured') {
    openAuth();
    showAuthError('Đăng nhập bằng Google chưa được bật trên trang này. Cần cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên Render.');
  } else if (authmsg === 'google-error') {
    openAuth();
    showAuthError('Đăng nhập bằng Google chưa thành công, hãy thử lại.');
  }
});
