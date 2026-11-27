// Lop Hoc Tieng Trung - may chu Node thuan (0 phu thuoc)
// Dang nhap Google OAuth that; giao vien dua giao trinh + de len; hoc vien lam bai tinh gio, tu cham.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const BASE_URL = (process.env.BASE_URL || '').replace(/\/+$/, '');
const GID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const GSECRET = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
const DEV_LOGIN = process.env.DEV_LOGIN === '1';
const TEACHER_EMAILS = (process.env.TEACHER_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const UPL = path.join(DATA, 'uploads');
fs.mkdirSync(UPL, { recursive: true });

const DB_FILE = path.join(DATA, 'db.json');
const uid = () => crypto.randomBytes(8).toString('hex');
const now = () => Date.now();

let db = null;
// So phien ban du lieu (chi giu trong bo nho): tang moi lan saveDB() ghi xuong dia,
// bat duoc moi thay doi (bai hoc, de, tai lieu, xep cap, vai tro, quyen tai, cham diem...).
// Client tham do qua GET /api/sync de tu cap nhat khi giao vien thao tac (polling nhe).
// Server khoi dong lai thi rev ve nho -> client thay khac la tu nap lai mot lan, khong loi.
let dataRev = 1;
function saveDB() {
  dataRev++;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}
// Thang cap do chuan tao san de giao vien chon ngay o moi cho chon cap do.
const LEVEL_LADDER = ['Cấp 1 — Nhập môn', 'Cấp 2 — Sơ cấp', 'Cấp 3 — Trung cấp 1', 'Cấp 4 — Trung cấp 2', 'Cấp 5 — Cao cấp 1', 'Cấp 6 — Cao cấp 2'];
function seed() {
  const levels = LEVEL_LADDER.map((title, i) => ({ id: uid(), title, order: i + 1 }));
  const lv = levels[0];
  const mk = (title, order, intro, vocab, dialogue) => ({ id: uid(), levelId: lv.id, title, order, published: true, intro, vocab, dialogue, files: [] });
  const lessons = [
    mk('Bài 1: Chào hỏi', 1, 'Học cách chào hỏi cơ bản và giới thiệu tên.', [
      { han: '你好', pinyin: 'nǐ hǎo', mean: 'Xin chào' },
      { han: '谢谢', pinyin: 'xièxie', mean: 'Cảm ơn' },
      { han: '再见', pinyin: 'zàijiàn', mean: 'Tạm biệt' },
      { han: '老师', pinyin: 'lǎoshī', mean: 'Giáo viên' },
      { han: '学生', pinyin: 'xuésheng', mean: 'Học sinh' }
    ], [
      { who: 'A', han: '你好!', pinyin: 'Nǐ hǎo!', mean: 'Xin chào!' },
      { who: 'B', han: '你好!你叫什么名字?', pinyin: 'Nǐ hǎo! Nǐ jiào shénme míngzi?', mean: 'Chào bạn! Bạn tên là gì?' },
      { who: 'A', han: '我叫小明。', pinyin: 'Wǒ jiào Xiǎomíng.', mean: 'Mình tên là Tiểu Minh.' }
    ]),
    mk('Bài 2: Số đếm 1–10', 2, 'Học số đếm từ 1 đến 10 và cách hỏi tuổi.', [
      { han: '一', pinyin: 'yī', mean: 'Một' }, { han: '二', pinyin: 'èr', mean: 'Hai' },
      { han: '三', pinyin: 'sān', mean: 'Ba' }, { han: '四', pinyin: 'sì', mean: 'Bốn' },
      { han: '五', pinyin: 'wǔ', mean: 'Năm' }, { han: '六', pinyin: 'liù', mean: 'Sáu' },
      { han: '七', pinyin: 'qī', mean: 'Bảy' }, { han: '八', pinyin: 'bā', mean: 'Tám' },
      { han: '九', pinyin: 'jiǔ', mean: 'Chín' }, { han: '十', pinyin: 'shí', mean: 'Mười' }
    ], [
      { who: 'A', han: '你几岁?', pinyin: 'Nǐ jǐ suì?', mean: 'Bạn mấy tuổi?' },
      { who: 'B', han: '我八岁。', pinyin: 'Wǒ bā suì.', mean: 'Mình tám tuổi.' }
    ]),
    mk('Bài 3: Gia đình', 3, 'Từ vựng về các thành viên trong gia đình.', [
      { han: '爸爸', pinyin: 'bàba', mean: 'Bố' }, { han: '妈妈', pinyin: 'māma', mean: 'Mẹ' },
      { han: '哥哥', pinyin: 'gēge', mean: 'Anh trai' }, { han: '姐姐', pinyin: 'jiějie', mean: 'Chị gái' },
      { han: '家', pinyin: 'jiā', mean: 'Nhà / gia đình' }
    ], [
      { who: 'A', han: '这是我妈妈。', pinyin: 'Zhè shì wǒ māma.', mean: 'Đây là mẹ mình.' },
      { who: 'B', han: '你家有几口人?', pinyin: 'Nǐ jiā yǒu jǐ kǒu rén?', mean: 'Nhà bạn có mấy người?' }
    ])
  ];
  const exam = {
    id: uid(), title: 'Kiểm tra Cấp 1 — Bài 1 đến 3', levelId: lv.id, minutes: 10, published: true,
    questions: [
      { id: uid(), type: 'mc', text: '“你好” nghĩa là gì?', options: ['Tạm biệt', 'Xin chào', 'Cảm ơn', 'Xin lỗi'], answer: '1', points: 1 },
      { id: uid(), type: 'mc', text: 'Từ nào nghĩa là “giáo viên”?', options: ['学生', '老师', '爸爸', '妈妈'], answer: '1', points: 1 },
      { id: uid(), type: 'tf', text: '“谢谢” nghĩa là “Cảm ơn”.', answer: 'true', points: 1 },
      { id: uid(), type: 'tf', text: '“八” là số 9.', answer: 'false', points: 1 },
      { id: uid(), type: 'fill', text: 'Điền pinyin của “你好”: ____', answer: 'ni hao|nǐ hǎo|nihao', points: 2 },
      { id: uid(), type: 'fill', text: 'Điền chữ Hán nghĩa là “mẹ”: ____', answer: '妈妈', points: 2 },
      { id: uid(), type: 'mc', text: '“我叫小明” nghĩa là gì?', options: ['Tôi là giáo viên', 'Tôi tên là Tiểu Minh', 'Tôi đi học', 'Tôi cảm ơn bạn'], answer: '1', points: 1 },
      { id: uid(), type: 'essay', text: 'Viết 2–3 câu tiếng Trung tự giới thiệu bản thân (tên, tuổi).', answer: '', points: 1 }
    ]
  };
  return { users: {}, levels, lessons, exams: [exam], attempts: [], sessions: {}, settings: { downloadsLocked: true } };
}
function loadDB() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { db = seed(); saveDB(); }
  for (const k of ['users', 'levels', 'lessons', 'exams', 'attempts', 'sessions']) if (!db[k]) db[k] = k === 'users' || k === 'sessions' ? {} : [];
  // DB con nguyen trang thai mau (chi co Cap 1 mac dinh) thi bo sung san cac cap con lai.
  if (db.levels.length === 1 && db.levels[0].title === LEVEL_LADDER[0]) {
    LEVEL_LADDER.slice(1).forEach((title, i) => db.levels.push({ id: uid(), title, order: i + 2 }));
    saveDB();
  }
  if (!Array.isArray(db.materials)) db.materials = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];
  // Hai muc tai lieu mac dinh: chi tao khi db chua tung co danh sach muc
  // (db moi hoac db tu truoc khi co tinh nang nay). Giao vien xoa het muc thi giu nguyen rong.
  if (!Array.isArray(db.matcats)) {
    db.matcats = [
      { id: uid(), title: 'Tài liệu bài học', order: 1, lessonOrder: true },
      { id: uid(), title: 'Tài liệu ôn tập', order: 2, lessonOrder: false }
    ];
    saveDB();
  }
}
loadDB();

// Quyen tai file cua TUNG hoc vien: user.canDownload (boolean), MAC DINH KHOA (false) cho moi
// hoc vien — ke ca tai khoan cu chua co truong nay (chi true khi giao vien chu dong mo cho
// chinh hoc vien do, hoac mo cho tat ca qua cong tac tong). Giao vien luon tai duoc.
// settings.downloadsLocked chi con la gia tri tham khao cu, khong dung de chan nua.
const userCanDownload = u => !!u && (u.role === 'teacher' || u.canDownload === true);
function storedFileInfo(stored) {
  for (const l of (db.lessons || [])) for (const f of (l.files || [])) if (f.stored === stored) return { kind: f.kind, source: 'lesson', levelId: l.levelId || '' };
  for (const m of (db.materials || [])) if (m.file && m.file.stored === stored) return { kind: m.file.kind, source: 'material', levelId: m.levelId || '' };
  return null;
}
// Chan tai file chi-tai khi hoc vien khong co quyen tai ca nhan: chi ap dung cho hoc vien da dang nhap.
// File xem duoc trong trang khong bi chan: bai hoc -> pdf/video; tai lieu -> pdf/anh/video/audio.
// File khong thuoc bai hoc/tai lieu (vd media trong de thi) khong bi chan.
function isDownloadBlocked(stored, u) {
  if (!u || u.role === 'teacher' || userCanDownload(u)) return false;
  const info = storedFileInfo(stored);
  if (!info) return false;
  if (info.source === 'lesson') return !['pdf', 'video'].includes(info.kind);
  return !['pdf', 'image', 'video', 'audio'].includes(info.kind);
}
// Hoc vien chi mo duoc file thuoc bai hoc/tai lieu cua DUNG cap do cua minh (chan ca file xem trong trang).
// File khong thuoc bai hoc/tai lieu (vd media trong de thi) khong bi chan; giao vien khong bi chan.
function isLevelBlocked(stored, u) {
  if (!u || u.role === 'teacher') return false;
  const info = storedFileInfo(stored);
  if (!info) return false;
  // Tai lieu tham khao KHONG theo cap do: file thuoc tai lieu khong bao gio bi chan theo cap
  // (chi con chan theo quyen tai canDownload o isDownloadBlocked). File bai hoc van chan.
  if (info.source === 'material') return false;
  return info.levelId !== (u.levelId || '');
}

// ---------- helpers ----------
function send(res, code, body, type) {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, { 'Content-Type': type || (Buffer.isBuffer(body) || typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8'), 'Content-Length': b.length });
  res.end(b);
}
const sendJSON = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
function readBody(req, cap) {
  return new Promise((resolve, reject) => {
    const chunks = []; let len = 0;
    req.on('data', c => { len += c.length; if (len > (cap || 200 * 1024 * 1024)) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJSON(req) { const b = await readBody(req, 2 * 1024 * 1024); try { return JSON.parse(b.toString('utf8') || '{}'); } catch (e) { return {}; } }
function cookies(req) {
  const out = {}; const h = req.headers.cookie || '';
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function sessionUser(req) {
  const tok = cookies(req).lt_session;
  if (!tok) return null;
  const s = db.sessions[tok];
  if (!s || s.exp < now()) return null;
  return db.users[s.email] || null;
}
function makeSession(res, email) {
  const tok = crypto.randomBytes(24).toString('hex');
  db.sessions[tok] = { email, exp: now() + 30 * 24 * 3600 * 1000 };
  saveDB();
  res.setHeader('Set-Cookie', 'lt_session=' + tok + '; HttpOnly; Path=/; Max-Age=' + 30 * 24 * 3600 + '; SameSite=Lax' + (BASE_URL.startsWith('https') ? '; Secure' : ''));
}
function upsertUser(profile) {
  const email = String(profile.email || '').toLowerCase();
  if (!email) return null;
  let u = db.users[email];
  if (!u) {
    const anyTeacher = Object.values(db.users).some(x => x.role === 'teacher');
    const role = (TEACHER_EMAILS.includes(email) || !anyTeacher) ? 'teacher' : 'student';
    u = db.users[email] = { email, name: profile.name || email, picture: profile.picture || '', role, displayName: '', levelId: '', canDownload: false, createdAt: now() };
  } else { u.name = profile.name || u.name; u.picture = profile.picture || u.picture; }
  saveDB();
  return u;
}
const isTeacher = u => !!u && u.role === 'teacher';
function needLogin(req, res) { const u = sessionUser(req); if (!u) { sendJSON(res, 401, { error: 'login' }); return null; } return u; }
function needTeacher(req, res) { const u = needLogin(req, res); if (u && !isTeacher(u)) { sendJSON(res, 403, { error: 'teacher' }); return null; } return u; }

// ---------- grading ----------
// Cac kieu cham TAY (giao vien cham trong muc Ket qua): tu luan, dat cau, viet doan van.
// Neu sau nay nguoi dung chot chuyen sang tu cham: chi can sua nhanh cham cua 2 kieu
// make-sentence / write-para trong gradeAttempt (kiem tra co dung du tu da cho...) va
// bo chung khoi HAND_TYPES.
const HAND_TYPES = ['essay', 'make-sentence', 'write-para'];
const normFill = s => String(s || '').trim().toLowerCase().replace(/[\s　]+/g, ' ').replace(/[。.．?？!！]+$/g, '');
function gradeAttempt(at) {
  const exam = db.exams.find(e => e.id === at.examId);
  if (!exam) return;
  at.perQ = {}; at.score = 0; at.maxScore = 0; at.pendingEssay = false;
  for (const q of exam.questions) {
    at.maxScore += Number(q.points) || 0;
    const given = at.answers[q.id];
    if (HAND_TYPES.includes(q.type)) {
      const prev = (at.essayScores || {})[q.id];
      if (prev === undefined) { at.perQ[q.id] = { earned: 0, max: q.points, correct: null, given: given || '' }; at.pendingEssay = true; }
      else { at.perQ[q.id] = { earned: prev, max: q.points, correct: null, given: given || '' }; at.score += prev; }
    } else if (q.type === 'fill') {
      const ok = given !== undefined && String(q.answer).split('|').map(normFill).includes(normFill(given));
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given || '' };
      at.score += ok ? q.points : 0;
    } else if (q.type === 'order-words' || q.type === 'order-sentences') {
      const orig = q.type === 'order-words' ? (q.words || []) : (q.sentences || []);
      let ok = false;
      try {
        const arr = JSON.parse(given || '[]');
        ok = Array.isArray(arr) && arr.length === orig.length && arr.every((x, i) => String(x) === String(orig[i]));
      } catch (e) {}
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given || '' };
      at.score += ok ? q.points : 0;
    } else if (q.type === 'match') {
      // Ghep cap cau: answers[qid] la JSON mang chi so bang chung da chon cho tung cau con.
      // Tu cham theo tung cau con; perQ.subs giu chi tiet de giao vien/hoc vien xem lai.
      let chosen = [];
      try { const a = JSON.parse(given || '[]'); if (Array.isArray(a)) chosen = a; } catch (e) {}
      let earned = 0;
      const subs = (q.items || []).map((it, ii) => {
        const g = chosen[ii];
        const has = g !== undefined && g !== null && g !== '' && Number.isInteger(Number(g)) && Number(g) >= 0;
        const ok = has && Number(g) === Number(it.answer);
        const pts = Number(it.points) || 0;
        if (ok) earned += pts;
        return { given: has ? Number(g) : null, correct: ok, earned: ok ? pts : 0, max: pts };
      });
      const mTotal = subs.reduce((s, x) => s + x.max, 0);
      at.perQ[q.id] = { earned, max: mTotal, correct: subs.length > 0 && subs.every(x => x.correct), given: given || '', subs };
      at.score += earned;
    } else if (q.type === 'reading') {
      // Doc hieu: answers[qid] la JSON mang dap an (chuoi) cua tung cau hoi con.
      // Moi cau con tu cham theo dang cua no (mc/tf so chuoi, fill dung normFill + tach |).
      let givenArr = [];
      try { const a = JSON.parse(given || '[]'); if (Array.isArray(a)) givenArr = a; } catch (e) {}
      let earned = 0;
      const subs = (q.subs || []).map((sb, ii) => {
        const g = givenArr[ii];
        const pts = Number(sb.points) || 0;
        let ok = false;
        if (g !== undefined && g !== null && g !== '') {
          if (sb.type === 'fill') ok = String(sb.answer || '').split('|').map(normFill).includes(normFill(g));
          else ok = String(g) === String(sb.answer);
        }
        if (ok) earned += pts;
        return { given: (g === undefined || g === null) ? '' : String(g), correct: ok, earned: ok ? pts : 0, max: pts };
      });
      const rTotal = subs.reduce((s, x) => s + x.max, 0);
      at.perQ[q.id] = { earned, max: rTotal, correct: subs.length > 0 && subs.every(x => x.correct), given: given || '', subs };
      at.score += earned;
    } else {
      const ok = given !== undefined && String(given) === String(q.answer);
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given === undefined ? '' : given };
      at.score += ok ? q.points : 0;
    }
  }
}
// Thong bao cho giao vien moi khi mot bai lam KET THUC (nop bai / het gio / dung giua chung).
// Chi tao dung mot lan o thoi diem bai chuyen khoi trang thai running (finalize/sweep deu
// da co canh giu trang thai nen khong bi trung). Giu toi da 100 thong bao moi nhat.
function notifyAttemptDone(at) {
  const exam = db.exams.find(e => e.id === at.examId);
  if (!Array.isArray(db.notifications)) db.notifications = [];
  db.notifications.unshift({
    id: uid(), at: now(), attemptId: at.id, examId: at.examId,
    examTitle: exam ? exam.title : 'Đề đã xóa',
    email: at.email, name: at.name || at.email,
    score: at.score, maxScore: at.maxScore, pendingEssay: !!at.pendingEssay,
    status: at.status, read: false
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
}
function finalize(at, status) {
  if (at.status !== 'running') return;
  at.status = status; at.finishedAt = now();
  gradeAttempt(at);
  notifyAttemptDone(at);
  saveDB();
}
function sweepTimeouts() {
  let changed = false;
  for (const at of db.attempts) if (at.status === 'running' && now() > at.deadline) { at.status = 'timeout'; at.finishedAt = at.deadline; gradeAttempt(at); notifyAttemptDone(at); changed = true; }
  if (changed) saveDB();
}
const shuffleArr = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = r[i]; r[i] = r[j]; r[j] = t; } return r; };
// Bo dap an khoi de truoc khi gui cho hoc vien; rieng 2 kieu sap xep phai XAO TRON
// thu tu tu/cau (neu khong, mang words/sentences theo thu tu goc se lo dap an).
// pools: neu attempt da luu san thu tu xao tron (luc start) thi dung lai dung thu tu do.
function stripQ(q, pools) {
  const { answer, ...rest } = q;
  if (q.type === 'order-words') return { ...rest, words: (pools && pools[q.id]) || shuffleArr(q.words || []) };
  if (q.type === 'order-sentences') return { ...rest, sentences: (pools && pools[q.id]) || shuffleArr(q.sentences || []) };
  // Kieu match: dap an dung nam trong tung cau con (items[].answer) -> phai bo het.
  if (q.type === 'match') return { ...rest, items: (q.items || []).map(it => { const { answer, ...ir } = it || {}; return ir; }) };
  // Kieu reading: dap an dung nam trong tung cau hoi con (subs[].answer) -> phai bo het;
  // giu nguyen doan van (passage) va file doc (fileStored/fileName/fileKind).
  if (q.type === 'reading') return { ...rest, subs: (q.subs || []).map(sb => { const { answer, ...sr } = sb || {}; return sr; }) };
  return rest;
}
// Kieu match + reading: diem cua ca nhom = tong diem cac cau con (chuan hoa moi khi luu de).
const normalizeQuestions = qs => (Array.isArray(qs) ? qs : []).map(q => {
  if (q && q.type === 'match') {
    const items = Array.isArray(q.items) ? q.items : [];
    return { ...q, points: items.reduce((s, it) => s + (Number(it && it.points) || 0), 0) };
  }
  if (q && q.type === 'reading') {
    const subs = Array.isArray(q.subs) ? q.subs : [];
    return { ...q, points: subs.reduce((s, sb) => s + (Number(sb && sb.points) || 0), 0) };
  }
  if (q && q.type === 'listen-picture') {
    // Bo cac o hinh TRONG (chua tai hinh) khoi danh sach gui cho hoc vien va anh xa lai
    // chi so dap an dung: chi dem cac hinh co that nam truoc vi tri dap an.
    // Dap an tro vao o trong / ngoai pham vi -> dua ve hinh dau tien (an toan).
    const imgs = Array.isArray(q.images) ? q.images : [];
    const ans = Number(q.answer) || 0;
    let newAns = -1;
    const out = [];
    imgs.forEach((im, k) => { if (im) { if (k === ans) newAns = out.length; out.push(im); } });
    return { ...q, images: out, answer: String(newAns >= 0 ? newAns : 0) };
  }
  return q;
});
const stripAnswers = (exam, pools) => ({ ...exam, questions: exam.questions.map(q => stripQ(q, pools)) });
const publicAttempt = at => { const { ...rest } = at; return rest; };

// ---------- Google OAuth ----------
async function googleCallback(req, res, url) {
  const code = url.searchParams.get('code');
  if (!code || !GID || !GSECRET || !BASE_URL) { send(res, 400, 'Dang nhap Google chua duoc cau hinh day du (thieu code/khoa/BASE_URL).'); return; }
  try {
    const tokRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: GID, client_secret: GSECRET, redirect_uri: BASE_URL + '/auth/google/callback', grant_type: 'authorization_code' })
    });
    const tok = await tokRes.json();
    if (!tok.access_token) throw new Error('no token');
    const uiRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + tok.access_token } });
    const ui = await uiRes.json();
    const u = upsertUser(ui);
    if (!u) throw new Error('no email');
    makeSession(res, u.email);
    res.writeHead(302, { Location: '/' }); res.end();
  } catch (e) { send(res, 502, 'Dang nhap Google that bai, vui long thu lai.'); }
}

// ---------- file upload (multipart don gian, 1 file) ----------
function parseMultipart(buf, boundary) {
  const parts = [];
  const bnd = Buffer.from('--' + boundary);
  let pos = buf.indexOf(bnd);
  while (pos >= 0) {
    const start = pos + bnd.length;
    const next = buf.indexOf(bnd, start);
    if (next < 0) break;
    let part = buf.slice(start, next);
    if (part[0] === 13 && part[1] === 10) part = part.slice(2);
    if (part[part.length - 2] === 13 && part[part.length - 1] === 10) part = part.slice(0, part.length - 2);
    const he = part.indexOf('\r\n\r\n');
    if (he > 0) {
      const head = part.slice(0, he).toString('utf8');
      const nameM = head.match(/name="([^"]+)"/); const fileM = head.match(/filename="([^"]*)"/);
      parts.push({ name: nameM ? nameM[1] : '', filename: fileM ? fileM[1] : '', data: part.slice(he + 4) });
    }
    pos = next;
  }
  return parts;
}
const kindOf = name => {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (['ppt', 'pptx', 'odp', 'key'].includes(ext)) return 'slide';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext)) return 'audio';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  return 'file';
};

// ---------- TTS (giong Google Dich) ----------
const ttsCache = new Map();
async function tts(req, res, url) {
  const text = (url.searchParams.get('text') || '').slice(0, 200);
  const lang = url.searchParams.get('lang') || 'zh-CN';
  if (!text) { send(res, 400, 'no text'); return; }
  const key = lang + '|' + text;
  if (ttsCache.has(key)) { send(res, 200, ttsCache.get(key), 'audio/mpeg'); return; }
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + encodeURIComponent(lang) + '&q=' + encodeURIComponent(text), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('tts ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (ttsCache.size > 300) ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(key, buf);
    send(res, 200, buf, 'audio/mpeg');
  } catch (e) { send(res, 502, 'tts fail'); }
}

// ---------- uploads streaming (Range cho video/PDF) ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.pptx': 'application/octet-stream', '.ppt': 'application/octet-stream', '.odp': 'application/octet-stream' };
function serveFile(req, res, file) {
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1]) : 0;
      const end = m[2] ? parseInt(m[2]) : stat.size - 1;
      res.writeHead(206, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
  }
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
  fs.createReadStream(file).pipe(res);
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const seg = p.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;

  if (p === '/api/app-version') {
    const st = fs.statSync(path.join(PUB, 'index.html'));
    return sendJSON(res, 200, { v: String(st.mtimeMs) });
  }
  if (p === '/api/me') {
    const u = sessionUser(req);
    return sendJSON(res, 200, { user: u ? { email: u.email, name: u.name, displayName: u.displayName || '', picture: u.picture, role: u.role, levelId: u.levelId || '', canDownload: userCanDownload(u) } : null, devLogin: DEV_LOGIN, googleConfigured: !!(GID && GSECRET && BASE_URL), downloadsLocked: u ? !userCanDownload(u) : true, canDownload: userCanDownload(u) });
  }
  // Tham do dong bo nhe cho tinh nang tu cap nhat: tra rev du lieu + thong tin tai khoan
  // moi nhat cua CHINH nguoi goi (vai tro / cap do / quyen tai / ten hien thi).
  if (p === '/api/sync') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    return sendJSON(res, 200, { rev: dataRev, me: { email: u.email, name: u.name, displayName: u.displayName || '', picture: u.picture, role: u.role, levelId: u.levelId || '', canDownload: userCanDownload(u) }, downloadsLocked: !userCanDownload(u), canDownload: userCanDownload(u), unreadCount: isTeacher(u) ? (db.notifications || []).filter(n => !n.read).length : 0 });
  }
  if (p === '/api/me/name' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    const b = await readJSON(req);
    const name = String(b.name || '').trim().slice(0, 80);
    if (!name) return sendJSON(res, 400, { error: 'empty name' });
    u.displayName = name; saveDB();
    return sendJSON(res, 200, { email: u.email, name: u.name, displayName: u.displayName, picture: u.picture, role: u.role, levelId: u.levelId || '' });
  }
  if (p === '/api/tts') return tts(req, res, url);

  // Tai file len dung chung (giao vien): file nghe / hinh cho cau hoi kiem tra.
  // Tra ve { stored, name, kind } de client gan vao cau hoi; file phat qua /uploads/.
  if (p === '/api/uploads' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'multipart' });
    const buf = await readBody(req);
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'no file' });
    const ext = (fp.filename.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const stored = uid() + '.' + ext;
    fs.writeFileSync(path.join(UPL, stored), fp.data);
    return sendJSON(res, 200, { stored, name: fp.filename.slice(0, 160), kind: kindOf(fp.filename), size: fp.data.length });
  }

  const u = needLogin(req, res); if (!u) return;

  // ----- curriculum -----
  if (p === '/api/curriculum' && method === 'GET') {
    const levels = [...db.levels].sort((a, b) => a.order - b.order);
    if (isTeacher(u)) return sendJSON(res, 200, { levels, lessons: [...db.lessons].sort((a, b) => a.order - b.order) });
    // Hoc vien: chi thay bai hoc da xuat ban thuoc DUNG cap do cua minh (chi tiet bai hoc
    // cung lay tu danh sach nay nen cap khac khong lo du lieu); chua xep cap -> rong het.
    const lid = u.levelId || '';
    return sendJSON(res, 200, {
      levels: lid ? levels.filter(l => l.id === lid) : [],
      lessons: lid ? db.lessons.filter(l => l.published && l.levelId === lid).sort((a, b) => a.order - b.order) : []
    });
  }
  if (p === '/api/levels' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const lv = { id: uid(), title: String(b.title || 'Cấp độ mới').slice(0, 120), order: db.levels.length + 1 };
    db.levels.push(lv); saveDB(); return sendJSON(res, 200, lv);
  }
  if (seg[1] === 'levels' && seg[2] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const lv = db.levels.find(x => x.id === seg[2]); if (!lv) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    if (b.title !== undefined) lv.title = String(b.title).slice(0, 120);
    if (b.order !== undefined) lv.order = Number(b.order) || lv.order;
    saveDB(); return sendJSON(res, 200, lv);
  }
  if (seg[1] === 'levels' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    db.levels = db.levels.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/lessons' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const l = { id: uid(), levelId: b.levelId || (db.levels[0] || {}).id || '', title: String(b.title || 'Bài mới').slice(0, 160), order: Number(b.order) || 99, published: !!b.published, intro: String(b.intro || ''), vocab: Array.isArray(b.vocab) ? b.vocab : [], dialogue: Array.isArray(b.dialogue) ? b.dialogue : [], files: [] };
    db.lessons.push(l); saveDB(); return sendJSON(res, 200, l);
  }
  if (seg[1] === 'lessons' && seg[2] && !seg[3] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const l = db.lessons.find(x => x.id === seg[2]); if (!l) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    for (const k of ['levelId', 'title', 'intro']) if (b[k] !== undefined) l[k] = b[k];
    for (const k of ['order']) if (b[k] !== undefined) l[k] = Number(b[k]);
    if (b.published !== undefined) l.published = !!b.published;
    if (Array.isArray(b.vocab)) l.vocab = b.vocab;
    if (Array.isArray(b.dialogue)) l.dialogue = b.dialogue;
    saveDB(); return sendJSON(res, 200, l);
  }
  if (seg[1] === 'lessons' && seg[2] && !seg[3] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const l = db.lessons.find(x => x.id === seg[2]);
    if (l) for (const f of l.files) { try { fs.unlinkSync(path.join(UPL, f.stored)); } catch (e) {} }
    db.lessons = db.lessons.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  if (seg[1] === 'lessons' && seg[3] === 'files' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const l = db.lessons.find(x => x.id === seg[2]); if (!l) return sendJSON(res, 404, { error: 'not found' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'multipart' });
    const buf = await readBody(req);
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'no file' });
    const ext = (fp.filename.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const stored = uid() + '.' + ext;
    fs.writeFileSync(path.join(UPL, stored), fp.data);
    const f = { id: uid(), name: fp.filename.slice(0, 160), kind: kindOf(fp.filename), stored, size: fp.data.length };
    l.files.push(f); saveDB(); return sendJSON(res, 200, f);
  }
  if (seg[1] === 'lessons' && seg[3] === 'files' && seg[4] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const l = db.lessons.find(x => x.id === seg[2]); if (!l) return sendJSON(res, 404, { error: 'not found' });
    const f = l.files.find(x => x.id === seg[4]);
    if (f) { try { fs.unlinkSync(path.join(UPL, f.stored)); } catch (e) {} }
    l.files = l.files.filter(x => x.id !== seg[4]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  // ----- exams -----
  if (p === '/api/exams' && method === 'GET') {
    if (isTeacher(u)) return sendJSON(res, 200, db.exams);
    // Hoc vien: de da xuat ban thuoc cap cua minh + de chung (levelId rong);
    // kem cac de minh DA LAM (du khac cap) de van xem lai duoc ket qua cu binh thuong.
    // Chua xep cap -> chi con cac de da lam (phia client se hien thong bao chua xep cap).
    const lid = u.levelId || '';
    const attemptedIds = new Set(db.attempts.filter(a => a.email === u.email).map(a => a.examId));
    const list = db.exams.filter(e => e.published && ((lid !== '' && (!e.levelId || e.levelId === lid)) || attemptedIds.has(e.id)));
    return sendJSON(res, 200, list.map(stripAnswers));
  }
  if (p === '/api/exams' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const e = { id: uid(), title: String(b.title || 'Đề mới').slice(0, 160), levelId: b.levelId || '', minutes: Math.max(1, Number(b.minutes) || 10), published: !!b.published, questions: normalizeQuestions(b.questions) };
    db.exams.push(e); saveDB(); return sendJSON(res, 200, e);
  }
  if (seg[1] === 'exams' && seg[2] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const e = db.exams.find(x => x.id === seg[2]); if (!e) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    if (b.title !== undefined) e.title = String(b.title).slice(0, 160);
    if (b.levelId !== undefined) e.levelId = b.levelId;
    if (b.minutes !== undefined) e.minutes = Math.max(1, Number(b.minutes) || 10);
    if (b.published !== undefined) e.published = !!b.published;
    if (Array.isArray(b.questions)) e.questions = normalizeQuestions(b.questions);
    saveDB(); return sendJSON(res, 200, e);
  }
  if (seg[1] === 'exams' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    db.exams = db.exams.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  // ----- attempts -----
  if (seg[1] === 'exams' && seg[3] === 'start' && method === 'POST') {
    const exam = db.exams.find(e => e.id === seg[2] && (e.published || isTeacher(u)));
    if (!exam) return sendJSON(res, 404, { error: 'not found' });
    // Hoc vien chi bat dau duoc de thuoc cap cua minh hoac de chung;
    // chua duoc xep cap thi khong bat dau duoc de nao.
    if (!isTeacher(u)) {
      const lid = u.levelId || '';
      if (!lid || (exam.levelId && exam.levelId !== lid)) return sendJSON(res, 403, { error: 'level' });
    }
    sweepTimeouts();
    // Bai dang lam do ma vao lai = bai cu bi dung tai thoi diem do
    for (const at of db.attempts) if (at.examId === exam.id && at.email === u.email && at.status === 'running') finalize(at, 'stopped');
    // Xao tron san thu tu tu/cau cho 2 kieu sap xep va luu vao attempt,
    // de trong suot bai lam hoc vien thay dung mot thu tu xao tron do.
    const pools = {};
    for (const q of exam.questions) {
      if (q.type === 'order-words') pools[q.id] = shuffleArr(q.words || []);
      if (q.type === 'order-sentences') pools[q.id] = shuffleArr(q.sentences || []);
    }
    const at = { id: uid(), examId: exam.id, email: u.email, name: u.displayName || u.name, startedAt: now(), deadline: now() + exam.minutes * 60000, status: 'running', answers: {}, essayScores: {}, pools };
    db.attempts.push(at); saveDB();
    return sendJSON(res, 200, { attempt: publicAttempt(at), exam: stripAnswers(exam, pools), serverNow: now() });
  }
  if (seg[1] === 'attempts' && seg[2] === 'mine' && method === 'GET') {
    sweepTimeouts();
    return sendJSON(res, 200, db.attempts.filter(a => a.email === u.email).sort((a, b) => b.startedAt - a.startedAt).map(publicAttempt));
  }
  // Giao vien xoa han mot bai lam/ket qua (bien mat ca phia giao vien lan hoc vien).
  if (seg[1] === 'attempts' && seg[2] && !seg[3] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const at = db.attempts.find(a => a.id === seg[2]);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    db.attempts = db.attempts.filter(a => a.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'answer' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status });
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout' }); }
    const b = await readJSON(req);
    if (b.qid) { at.answers[b.qid] = b.value === undefined ? '' : String(b.value).slice(0, 8000); saveDB(); }
    return sendJSON(res, 200, { status: 'running', saved: true });
  }
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'finish' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req).catch(() => ({}));
    const reason = b && b.reason;
    if (at.status === 'running') finalize(at, now() > at.deadline ? 'timeout' : (reason === 'submit' ? 'submitted' : 'stopped'));
    return sendJSON(res, 200, publicAttempt(at));
  }
  if (p === '/api/results' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    sweepTimeouts();
    return sendJSON(res, 200, [...db.attempts].sort((a, b) => b.startedAt - a.startedAt).map(publicAttempt));
  }
  // ----- thong bao cho giao vien (hoc vien goi bi 403) -----
  if (p === '/api/notifications' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    const ns = db.notifications || [];
    return sendJSON(res, 200, { notifications: ns, unreadCount: ns.filter(n => !n.read).length });
  }
  if (p === '/api/notifications/read' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    let changed = false;
    for (const n of (db.notifications || [])) if (!n.read) { n.read = true; changed = true; }
    if (changed) saveDB();
    return sendJSON(res, 200, { ok: true, unreadCount: 0 });
  }
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'grade' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const at = db.attempts.find(a => a.id === seg[2]); if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    const exam = db.exams.find(e => e.id === at.examId);
    const q = exam && exam.questions.find(x => x.id === b.qid && HAND_TYPES.includes(x.type));
    if (!q) return sendJSON(res, 400, { error: 'no essay' });
    at.essayScores = at.essayScores || {};
    at.essayScores[b.qid] = Math.max(0, Math.min(Number(q.points) || 0, Number(b.earned) || 0));
    gradeAttempt(at); saveDB();
    return sendJSON(res, 200, publicAttempt(at));
  }

  // ----- tai lieu tham khao -----
  // File vat ly tai truoc qua POST /api/uploads (chi giao vien), roi tao ban ghi o day.
  // Sap xep: muc co lessonOrder=true (mac dinh "Tai lieu bai hoc") xep theo lessonNo tang dan
  // o phia client; cac muc khac client xep theo createdAt moi nhat truoc.
  if (p === '/api/materials' && method === 'GET') {
    const categories = [...db.matcats].sort((a, b) => (a.order || 0) - (b.order || 0));
    // Tai lieu tham khao KHONG theo cap do: moi tai khoan (ke ca hoc vien chua xep cap)
    // deu nhan tai lieu cua MOI cap; kem theo danh sach cap day du de phia hoc vien
    // co o chon cap (S.levels cua hoc vien chi co cap cua minh tu /api/curriculum).
    const levels = [...db.levels].sort((a, b) => a.order - b.order);
    return sendJSON(res, 200, { categories, materials: db.materials, levels });
  }
  if (p === '/api/matcats' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const c = { id: uid(), title: String(b.title || 'Mục mới').slice(0, 120), order: db.matcats.length + 1, lessonOrder: false };
    db.matcats.push(c); saveDB(); return sendJSON(res, 200, c);
  }
  if (seg[1] === 'matcats' && seg[2] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const c = db.matcats.find(x => x.id === seg[2]); if (!c) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    if (b.title !== undefined) c.title = String(b.title).slice(0, 120);
    saveDB(); return sendJSON(res, 200, c);
  }
  if (seg[1] === 'matcats' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    // Xoa muc kem toan bo tai lieu thuoc muc (xoa ca file vat ly, nhu khi xoa bai hoc).
    for (const m of db.materials.filter(x => x.categoryId === seg[2])) { try { fs.unlinkSync(path.join(UPL, m.file.stored)); } catch (e) {} }
    db.materials = db.materials.filter(x => x.categoryId !== seg[2]);
    db.matcats = db.matcats.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/materials' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    if (!b.stored) return sendJSON(res, 400, { error: 'no file' });
    const fname = String(b.name || b.stored);
    const m = {
      id: uid(),
      title: String(b.title || fname || 'Tài liệu').slice(0, 200),
      categoryId: b.categoryId || (db.matcats[0] || {}).id || '',
      levelId: b.levelId || '',
      note: String(b.note || '').slice(0, 1000),
      lessonNo: (b.lessonNo === '' || b.lessonNo === null || b.lessonNo === undefined) ? null : (Number(b.lessonNo) || null),
      file: { stored: String(b.stored), name: fname.slice(0, 160), kind: String(b.kind || kindOf(fname)), size: Number(b.size) || 0 },
      createdAt: now()
    };
    db.materials.push(m); saveDB(); return sendJSON(res, 200, m);
  }
  if (seg[1] === 'materials' && seg[2] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const m = db.materials.find(x => x.id === seg[2]); if (!m) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    if (b.title !== undefined) m.title = String(b.title).slice(0, 200);
    if (b.categoryId !== undefined) m.categoryId = b.categoryId;
    if (b.levelId !== undefined) m.levelId = b.levelId;
    if (b.note !== undefined) m.note = String(b.note).slice(0, 1000);
    if (b.lessonNo !== undefined) m.lessonNo = (b.lessonNo === '' || b.lessonNo === null) ? null : (Number(b.lessonNo) || null);
    saveDB(); return sendJSON(res, 200, m);
  }
  if (seg[1] === 'materials' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const m = db.materials.find(x => x.id === seg[2]);
    if (m) { try { fs.unlinkSync(path.join(UPL, m.file.stored)); } catch (e) {} }
    db.materials = db.materials.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  // ----- users -----
  if (p === '/api/users' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    return sendJSON(res, 200, Object.values(db.users).map(x => ({ email: x.email, name: x.name, displayName: x.displayName || '', role: x.role, levelId: x.levelId || '', canDownload: x.canDownload === true, createdAt: x.createdAt })));
  }
  // Cong tac TONG quyen tai file: mo/khoa cho TAT CA hoc vien cung luc
  // (dat co canDownload cho tung hoc vien; quyen hieu luc la quyen ca nhan nay).
  if (p === '/api/settings/downloads' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const locked = b.locked !== false;
    if (!db.settings) db.settings = {};
    db.settings.downloadsLocked = locked;
    for (const x of Object.values(db.users)) if (x.role !== 'teacher') x.canDownload = !locked;
    saveDB();
    const students = Object.values(db.users).filter(x => x.role !== 'teacher');
    return sendJSON(res, 200, { ok: true, downloadsLocked: locked, openCount: students.filter(x => x.canDownload === true).length, studentCount: students.length });
  }
  // Giao vien mo/khoa quyen tai file cho TUNG hoc vien.
  if (p === '/api/users/download' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const target = db.users[String(b.email || '').toLowerCase()];
    if (!target) return sendJSON(res, 404, { error: 'not found' });
    target.canDownload = b.canDownload === true;
    saveDB(); return sendJSON(res, 200, { ok: true, canDownload: target.canDownload });
  }
  if (p === '/api/users/role' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const target = db.users[String(b.email || '').toLowerCase()];
    if (!target) return sendJSON(res, 404, { error: 'not found' });
    target.role = b.role === 'teacher' ? 'teacher' : 'student';
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  // Giao vien xep/dieu chinh cap do cho hoc vien (levelId rong = chua xep cap).
  if (p === '/api/users/level' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const target = db.users[String(b.email || '').toLowerCase()];
    if (!target) return sendJSON(res, 404, { error: 'not found' });
    const lid = String(b.levelId || '');
    if (lid !== '' && !db.levels.some(l => l.id === lid)) return sendJSON(res, 400, { error: 'bad level' });
    target.levelId = lid;
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  return sendJSON(res, 404, { error: 'not found' });
}

// ---------- main ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    if (p === '/auth/google') {
      if (!GID || !BASE_URL) { send(res, 200, '<meta charset="utf-8"><p style="font-family:sans-serif;padding:24px">Trang chưa được cấu hình đăng nhập Google (thiếu GOOGLE_CLIENT_ID hoặc BASE_URL trên máy chủ).</p>'); return; }
      const q = new URLSearchParams({ client_id: GID, redirect_uri: BASE_URL + '/auth/google/callback', response_type: 'code', scope: 'openid email profile', access_type: 'online', prompt: 'select_account' });
      res.writeHead(302, { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString() }); res.end(); return;
    }
    if (p === '/auth/google/callback') { await googleCallback(req, res, url); return; }
    if (p === '/auth/dev' && DEV_LOGIN) {
      const email = String(url.searchParams.get('email') || '').toLowerCase();
      const name = url.searchParams.get('name') || email;
      if (!email) { send(res, 400, 'thieu email'); return; }
      const u = upsertUser({ email, name, picture: '' });
      makeSession(res, u.email);
      res.writeHead(302, { Location: '/' }); res.end(); return;
    }
    if (p === '/auth/logout') {
      const tok = cookies(req).lt_session;
      if (tok) { delete db.sessions[tok]; saveDB(); }
      res.setHeader('Set-Cookie', 'lt_session=; HttpOnly; Path=/; Max-Age=0');
      res.writeHead(302, { Location: '/' }); res.end(); return;
    }
    if (p.startsWith('/api/')) { await api(req, res, url); return; }
    if (p.startsWith('/uploads/')) {
      const stored = path.basename(p);
      const file = path.join(UPL, stored);
      if (!fs.existsSync(file)) { send(res, 404, 'not found'); return; }
      const su = sessionUser(req);
      if (isLevelBlocked(stored, su)) { send(res, 403, 'level locked'); return; }
      if (isDownloadBlocked(stored, su)) { send(res, 403, 'downloads locked'); return; }
      serveFile(req, res, file); return;
    }
    // static
    let rel = p === '/' ? 'index.html' : p.slice(1);
    const file = path.join(PUB, rel);
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      const idx = path.join(PUB, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(idx).pipe(res); return;
    }
    if (rel === 'index.html') res.setHeader('Cache-Control', 'no-store');
    serveFile(req, res, file);
  } catch (e) {
    try { send(res, 500, 'server error'); } catch (e2) {}
  }
});
server.listen(PORT, () => console.log('Lop Tieng Trung chay tai cong ' + PORT + (DEV_LOGIN ? ' (DEV_LOGIN bat)' : '')));
