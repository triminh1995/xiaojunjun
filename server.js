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
function saveDB() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}
function seed() {
  const lv = { id: uid(), title: 'Cấp 1 — Nhập môn', order: 1 };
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
  return { users: {}, levels: [lv], lessons, exams: [exam], attempts: [], sessions: {} };
}
function loadDB() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { db = seed(); saveDB(); }
  for (const k of ['users', 'levels', 'lessons', 'exams', 'attempts', 'sessions']) if (!db[k]) db[k] = k === 'users' || k === 'sessions' ? {} : [];
}
loadDB();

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
    u = db.users[email] = { email, name: profile.name || email, picture: profile.picture || '', role, createdAt: now() };
  } else { u.name = profile.name || u.name; u.picture = profile.picture || u.picture; }
  saveDB();
  return u;
}
const isTeacher = u => !!u && u.role === 'teacher';
function needLogin(req, res) { const u = sessionUser(req); if (!u) { sendJSON(res, 401, { error: 'login' }); return null; } return u; }
function needTeacher(req, res) { const u = needLogin(req, res); if (u && !isTeacher(u)) { sendJSON(res, 403, { error: 'teacher' }); return null; } return u; }

// ---------- grading ----------
const normFill = s => String(s || '').trim().toLowerCase().replace(/[\s　]+/g, ' ').replace(/[。.．?？!！]+$/g, '');
function gradeAttempt(at) {
  const exam = db.exams.find(e => e.id === at.examId);
  if (!exam) return;
  at.perQ = {}; at.score = 0; at.maxScore = 0; at.pendingEssay = false;
  for (const q of exam.questions) {
    at.maxScore += Number(q.points) || 0;
    const given = at.answers[q.id];
    if (q.type === 'essay') {
      const prev = (at.essayScores || {})[q.id];
      if (prev === undefined) { at.perQ[q.id] = { earned: 0, max: q.points, correct: null, given: given || '' }; at.pendingEssay = true; }
      else { at.perQ[q.id] = { earned: prev, max: q.points, correct: null, given: given || '' }; at.score += prev; }
    } else if (q.type === 'fill') {
      const ok = given !== undefined && String(q.answer).split('|').map(normFill).includes(normFill(given));
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given || '' };
      at.score += ok ? q.points : 0;
    } else {
      const ok = given !== undefined && String(given) === String(q.answer);
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given === undefined ? '' : given };
      at.score += ok ? q.points : 0;
    }
  }
}
function finalize(at, status) {
  if (at.status !== 'running') return;
  at.status = status; at.finishedAt = now();
  gradeAttempt(at);
  saveDB();
}
function sweepTimeouts() {
  let changed = false;
  for (const at of db.attempts) if (at.status === 'running' && now() > at.deadline) { at.status = 'timeout'; at.finishedAt = at.deadline; gradeAttempt(at); changed = true; }
  if (changed) saveDB();
}
const stripAnswers = exam => ({ ...exam, questions: exam.questions.map(q => { const { answer, ...rest } = q; return rest; }) });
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.pptx': 'application/octet-stream', '.ppt': 'application/octet-stream', '.odp': 'application/octet-stream' };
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
    return sendJSON(res, 200, { user: u ? { email: u.email, name: u.name, picture: u.picture, role: u.role } : null, devLogin: DEV_LOGIN, googleConfigured: !!(GID && GSECRET && BASE_URL) });
  }
  if (p === '/api/tts') return tts(req, res, url);

  const u = needLogin(req, res); if (!u) return;

  // ----- curriculum -----
  if (p === '/api/curriculum' && method === 'GET') {
    const lessons = db.lessons.filter(l => isTeacher(u) || l.published).sort((a, b) => a.order - b.order);
    return sendJSON(res, 200, { levels: [...db.levels].sort((a, b) => a.order - b.order), lessons });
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
    const list = db.exams.filter(e => isTeacher(u) || e.published);
    return sendJSON(res, 200, isTeacher(u) ? list : list.map(stripAnswers));
  }
  if (p === '/api/exams' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const e = { id: uid(), title: String(b.title || 'Đề mới').slice(0, 160), levelId: b.levelId || '', minutes: Math.max(1, Number(b.minutes) || 10), published: !!b.published, questions: Array.isArray(b.questions) ? b.questions : [] };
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
    if (Array.isArray(b.questions)) e.questions = b.questions;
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
    sweepTimeouts();
    // Bai dang lam do ma vao lai = bai cu bi dung tai thoi diem do
    for (const at of db.attempts) if (at.examId === exam.id && at.email === u.email && at.status === 'running') finalize(at, 'stopped');
    const at = { id: uid(), examId: exam.id, email: u.email, name: u.name, startedAt: now(), deadline: now() + exam.minutes * 60000, status: 'running', answers: {}, essayScores: {} };
    db.attempts.push(at); saveDB();
    return sendJSON(res, 200, { attempt: publicAttempt(at), exam: stripAnswers(exam), serverNow: now() });
  }
  if (seg[1] === 'attempts' && seg[2] === 'mine' && method === 'GET') {
    sweepTimeouts();
    return sendJSON(res, 200, db.attempts.filter(a => a.email === u.email).sort((a, b) => b.startedAt - a.startedAt).map(publicAttempt));
  }
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'answer' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status });
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout' }); }
    const b = await readJSON(req);
    if (b.qid) { at.answers[b.qid] = b.value === undefined ? '' : String(b.value).slice(0, 2000); saveDB(); }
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
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'grade' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const at = db.attempts.find(a => a.id === seg[2]); if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    const exam = db.exams.find(e => e.id === at.examId);
    const q = exam && exam.questions.find(x => x.id === b.qid && x.type === 'essay');
    if (!q) return sendJSON(res, 400, { error: 'no essay' });
    at.essayScores = at.essayScores || {};
    at.essayScores[b.qid] = Math.max(0, Math.min(Number(q.points) || 0, Number(b.earned) || 0));
    gradeAttempt(at); saveDB();
    return sendJSON(res, 200, publicAttempt(at));
  }

  // ----- users -----
  if (p === '/api/users' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    return sendJSON(res, 200, Object.values(db.users).map(x => ({ email: x.email, name: x.name, role: x.role, createdAt: x.createdAt })));
  }
  if (p === '/api/users/role' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const target = db.users[String(b.email || '').toLowerCase()];
    if (!target) return sendJSON(res, 404, { error: 'not found' });
    target.role = b.role === 'teacher' ? 'teacher' : 'student';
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
