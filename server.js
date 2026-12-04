// Lop Hoc Tieng Trung - may chu Node thuan (0 phu thuoc)
// Dang nhap Google OAuth that; giao vien dua giao trinh + de len; hoc vien lam bai tinh gio, tu cham.
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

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
// Thu muc RIENG cho file tai lieu DOC QUYEN: khong nam trong vung phuc vu tinh,
// chi phat qua endpoint co kiem tra dang nhap GET /api/materials/:id/file.
const PRIV = path.join(DATA, 'private');
fs.mkdirSync(PRIV, { recursive: true });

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
// Thang cap do chuan tao san de giao vien chon ngay o moi cho chon cap do (theo HSK).
const LEVEL_LADDER = ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'];
// Ten mac dinh CU (truoc khi doi sang HSK) — chi dung de nhan dien cac cap mac dinh
// trong DB cu va doi ten sang HSK khi nap DB (giu nguyen id nen moi lien ket giu nguyen).
const OLD_LEVEL_LADDER = ['Cấp 1 — Nhập môn', 'Cấp 2 — Sơ cấp', 'Cấp 3 — Trung cấp 1', 'Cấp 4 — Trung cấp 2', 'Cấp 5 — Cao cấp 1', 'Cấp 6 — Cao cấp 2'];
function seed() {
  const levels = LEVEL_LADDER.map((title, i) => ({ id: uid(), title, order: i + 1 }));
  const lv = levels[0];
  const mk = (title, order, intro, vocab, dialogue) => ({ id: uid(), levelId: lv.id, title, order, published: true, intro, vocab, dialogue, grammar: [], files: [] });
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
  return { users: {}, levels, lessons, exams: [exam], attempts: [], sessions: {}, typeWords: [], listenItems: [], settings: { downloadsLocked: true } };
}
// Phan HAN TU cua bai hoc (giao trinh HSK chuan): moi muc la MOT chu Han kem
// pinyin, bo thu, so net, nghia Viet va cac tu ghep / cau vi du.
function cleanHanzi(g) {
  if (!Array.isArray(g)) return [];
  const s = (x, n) => String(x == null ? '' : x).slice(0, n);
  return g.slice(0, 100).map(c => {
    c = c || {};
    return {
      han: s(c.han, 4),
      pinyin: s(c.pinyin, 60),
      radical: s(c.radical, 60),
      strokes: Math.max(0, Math.min(64, Number(c.strokes) || 0)),
      mean: s(c.mean, 300),
      examples: (Array.isArray(c.examples) ? c.examples : []).slice(0, 20).map(e => s(e, 300)).filter(e => e.trim())
    };
  }).filter(c => c.han.trim());
}
// Phan VI DU cua bai hoc: cac cau vi du mau cua bai (chu Han + pinyin + nghia Viet).
// Ten file anh dinh kem (luu trong data/uploads): chi giu ten file sach.
function cleanStoredName(x) { return String(x == null ? '' : x).split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80); }
function cleanExamples(g) {
  if (!Array.isArray(g)) return [];
  const s = (x, n) => String(x == null ? '' : x).slice(0, n);
  return g.slice(0, 100).map(e => {
    e = e || {};
    return { zh: s(e.zh, 300), pinyin: s(e.pinyin, 300), vi: s(e.vi, 300), img: cleanStoredName(e.img) };
  }).filter(e => e.zh.trim());
}
// ----- Bai giang SLIDE (deck) soan truc tiep tren web -----
// Deck gan vao mot bai hoc; moi slide khung 16:9, nen mau/anh va cac PHAN TU
// tu do. Toa do/kich thuoc phan tu luu theo TI LE (0..1) so voi khung slide
// de trinh chieu co gian dung moi man hinh; thu tu mang elements = thu tu lop.
// Hieu ung HIEN (entrance) theo TUNG PHAN TU: giao vien chon trong thanh mini
// cua trinh soan; phan tu khong co fx -> hien ngay khi vao slide, co fx ->
// an luc vao slide va hien dan tung muc moi lan giao vien bam Tiep.
const DE_EL_FX_S = ['fade', 'up', 'down', 'left', 'right', 'zoom', 'spin', 'bounce', 'flip', 'fadezoom'];
function cleanDeckSlide(sl) {
  sl = sl || {};
  const num = (x, d) => { const n = Number(x); return isFinite(n) ? n : d; };
  const cl = (x, a, b) => Math.max(a, Math.min(b, x));
  const s = (x, n) => String(x == null ? '' : x).slice(0, n);
  const bg = (sl.bg && typeof sl.bg === 'object') ? sl.bg : {};
  const els = (Array.isArray(sl.elements) ? sl.elements : []).slice(0, 60).map(el => {
    el = el || {};
    const base = {
      id: s(el.id, 40) || uid(),
      x: cl(num(el.x, 0.1), -0.5, 1), y: cl(num(el.y, 0.1), -0.5, 1),
      w: cl(num(el.w, 0.3), 0.01, 1.5), h: cl(num(el.h, 0.15), 0.005, 1.5)
    };
    // role: vai tro theo chu de (h/a/b/s cho chu; line/cell/box cho hinh) —
    // phuc vu thay ao slide khi doi chu de; phan tu tu do khong co role.
    const role = ['h', 'a', 'b', 's', 'line', 'cell', 'box'].includes(el.role) ? el.role : '';
    // grp/part: phan tu thuoc mot MUC noi dung cua slide mau (de them/bot muc
    // va tu sap lai bo cuc trong trinh soan). fg: hinh hoc thay the (chi x/w)
    // dung khi trinh chieu ma khung anh minh hoa chua co anh.
    const grp = s(el.grp, 40);
    const part = ['cell', 'han', 'sub', 'meta', 'main', 'ex', 'box', 'zh', 'q', 'line', 'xlabel'].includes(el.part) ? el.part : '';
    const fgv = (el.fg && typeof el.fg === 'object') ? el.fg : null;
    const fg = fgv && (fgv.x != null || fgv.w != null) ? { ...(fgv.x != null ? { x: cl(num(fgv.x, base.x), -0.5, 1) } : {}), ...(fgv.w != null ? { w: cl(num(fgv.w, base.w), 0.01, 1.5) } : {}) } : null;
    const fx = DE_EL_FX_S.includes(el.fx) ? el.fx : '';
    const hzv = (el.hz && typeof el.hz === 'object') ? { radical: s(el.hz.radical, 60), strokes: Math.max(0, Math.min(64, parseInt(el.hz.strokes, 10) || 0)), examples: Array.isArray(el.hz.examples) ? el.hz.examples.slice(0, 8).map(x => s(x, 40)).filter(Boolean) : [] } : null;
    const extra = { ...(role ? { role } : {}), ...(grp ? { grp, part } : {}), ...(fg ? { fg } : {}), ...(fx ? { fx } : {}), ...(hzv ? { hz: hzv } : {}) };
    // ill: khung ANH MINH HOA co dinh theo mau slide — duoc giu lai ke ca khi
    // chua gan anh (stored rong); anh thuong khong co stored thi loai bo.
    if (el.type === 'image') return { ...base, type: 'image', stored: s(el.stored, 200), ...(el.ill ? { ill: true } : {}), ...extra };
    if (el.type === 'icon') return { ...base, type: 'icon', ic: DE_ICON_KEYS.includes(el.ic) ? el.ic : 'monitor', ...extra };
    if (el.type === 'shape') return { ...base, type: 'shape', shape: ['rect', 'round', 'ellipse', 'line'].includes(el.shape) ? el.shape : 'rect', fill: s(el.fill, 40) || '#9e2b25', stroke: s(el.stroke, 40), sw: cl(num(el.sw, 0), 0, 40), ...extra };
    return { ...base, type: 'text', text: s(el.text, 4000), fs: cl(num(el.fs, 0.055), 0.015, 0.4), bold: !!el.bold, color: s(el.color, 40) || '#2b2320', align: ['left', 'center', 'right'].includes(el.align) ? el.align : 'left', ...extra };
  }).filter(el => el.type !== 'image' || el.stored || el.ill);
  return {
    id: s(sl.id, 40) || uid(),
    bg: bg.t === 'i' && bg.v ? { t: 'i', v: s(bg.v, 200) } : { t: 'c', v: s(bg.v, 40) || '#ffffff' },
    // bgk: loai nen theo chu de (main/alt/cover) de doi chu de thay dung nen.
    ...(['main', 'alt', 'cover'].includes(sl.bgk) ? { bgk: sl.bgk } : {}),
    // tpl: khoa mau slide (cover/dialogue/vocab/grammar/examples/hanzi/practice)
    // de trinh soan biet nhom noi dung them/bot duoc; pat: khoa chu de
    // (hinh nen + bo mau gan lien bo chu de da chon cho deck).
    ...(['cover', 'dialogue', 'vocab', 'grammar', 'examples', 'hanzi', 'practice'].includes(sl.tpl) ? { tpl: sl.tpl } : {}),
    ...(DECK_THEME_KEYS.includes(sl.pat) ? { pat: sl.pat } : {}),
    elements: els
  };
}
function cleanDeckSlides(slides) {
  if (!Array.isArray(slides) || !slides.length) return [cleanDeckSlide({})];
  return slides.slice(0, 100).map(cleanDeckSlide);
}
// Hieu ung chuyen slide cua deck: giao vien chon trong man soan, luu cung deck.
// Danh sach cho phep co dinh; gia tri la -> mac dinh 'fade' (mo dan).
const DECK_TRANSITIONS = ['none', 'fade', 'slide', 'zoom', 'slideup', 'slidedown', 'zoomin', 'zoomout', 'spin', 'flip', 'push', 'fadezoom'];
const cleanDeckTransition = t => DECK_TRANSITIONS.includes(t) ? t : 'fade';
// Chu de bai giang (bo mau phoi san): khoa hop le co dinh, mac dinh do-son.
const DECK_THEME_KEYS = ['do-son', 'thanh-hoa', 'muc-tau', 'ngoc-luc', 'truc-xanh', 'tra-am', 'hong-dao', 'dem-vang', 'son-mai', 'sen-teal', 'thuy-mac-lam', 'hoa-dao-xuan', 'truc-vang-nang', 'dem-trang'];
const cleanDeckTheme = t => DECK_THEME_KEYS.includes(t) ? t : 'do-son';
// Khoa icon phong cach C dat truoc tieu de slide mau (phan tu type 'icon').
const DE_ICON_KEYS = ['chat', 'vocab', 'grammar', 'bulb', 'hanzi', 'monitor', 'pencil', 'book', 'cards', 'square', 'film', 'file', 'folder', 'clip'];
const DE_HEAD_ICONS_S = { cover: 'monitor', dialogue: 'chat', vocab: 'vocab', grammar: 'grammar', examples: 'bulb', hanzi: 'hanzi', practice: 'pencil' };
const DE_HEAD_GLYPHS_S = ['课', '词', '法', '例', '字', '练'];
/* Deck mau luu tu truoc con huy hieu chu Han + chua co phan tu icon: khi
   PHUC VU (phien truc tiep / file xuat) bo huy hieu cu + chen icon phong
   cach C — hoc vien thay icon ngay ca khi giao vien chua mo lai trinh soan
   de luu lai. Idempotent, khong sua du lieu goc trong DB. */
function slideHeadIcon(sl) {
  if (!sl || !DE_HEAD_ICONS_S[sl.tpl]) return sl;
  let els = Array.isArray(sl.elements) ? sl.elements.slice() : [];
  const isBadgeShape = e => e.type === 'shape' && e.shape === 'round' && !e.grp && Math.abs(e.x - 0.05) < 0.012 && Math.abs(e.y - 0.042) < 0.012 && Math.abs(e.w - 0.046) < 0.012;
  const isBadgeGlyph = e => e.type === 'text' && !e.grp && DE_HEAD_GLYPHS_S.indexOf(String(e.text || '').trim()) >= 0 && Math.abs(e.x - 0.05) < 0.012 && Math.abs(e.y - 0.044) < 0.012 && Math.abs(e.w - 0.046) < 0.012;
  if (els.some(isBadgeShape) || els.some(isBadgeGlyph)) els = els.filter(e => !isBadgeShape(e) && !isBadgeGlyph(e));
  if (!els.some(e => e.type === 'icon')) {
    const icon = sl.tpl === 'cover'
      ? { id: uid(), type: 'icon', ic: 'monitor', x: 0.3283, y: 0.036, w: 0.0534, h: 0.095, fg: { x: 0.4733 } }
      : { id: uid(), type: 'icon', ic: DE_HEAD_ICONS_S[sl.tpl], x: 0.05, y: 0.040, w: 0.046, h: 0.082 };
    els.unshift(icon);
  }
  // Doi nhan: slide mau cu con tieu de MAC DINH nguyen ban "BÀI KHÓA" (chua
  // bi giao vien sua) -> phuc vu thanh "HỘI THOẠI"; tieu de da sua tay thi
  // giu nguyen. Chi doi tren ban sao phuc vu, khong sua du lieu goc.
  if (sl.tpl === 'dialogue') {
    els = els.map(e => {
      if (e.type === 'text' && !e.grp && e.role === 'h' && Math.abs(e.x - 0.112) < 0.02 && Math.abs(e.y - 0.045) < 0.02) {
        const t = String(e.text || '').trim();
        if (t === 'BÀI KHÓA' || t === 'Bài khóa') return { ...e, text: 'HỘI THOẠI' };
      }
      return e;
    });
  }
  return { ...sl, elements: els };
}
// Mau wash (R,G,B) phu tren HINH NEN chu de khi hien thi/export — giua manh
// de chu doc ro, nhe dan ra goc. Khop voi truong wash trong DECK_THEMES (client).
const DECK_THEME_WASH = { 'do-son': '255,252,244', 'thanh-hoa': '255,255,255', 'muc-tau': '247,243,232', 'ngoc-luc': '255,255,255', 'truc-xanh': '251,253,246', 'tra-am': '255,250,242', 'hong-dao': '255,250,250', 'dem-vang': '20,22,26', 'son-mai': '255,248,234', 'sen-teal': '14,42,48', 'thuy-mac-lam': '244,248,251', 'hoa-dao-xuan': '255,250,243', 'truc-vang-nang': '253,250,240', 'dem-trang': '19,26,46' };
// Bang mau ICON tren slide theo CHU DE cho FILE XUAT (khop DECK_THEMES phia
// client): p = mau tieu de (glyph chinh), a = mau diem nhan (glyph phu),
// d = mau o mem (chi tiet khoet), c = mau o mem (nen vong tron),
// b = mau duong ke o (vien vong tron). Mac dinh = phong cach C co dinh cu.
const DECK_THEME_ICON = {
  'do-son': { p: '#9e2b25', a: '#d9a441', d: '#fdeeec', c: '#fdeeec', b: '#d9a441' },
  'thanh-hoa': { p: '#274b73', a: '#3f6ea5', d: '#e3edf6', c: '#e3edf6', b: '#9db8d2' },
  'muc-tau': { p: '#26313b', a: '#40536b', d: '#e9e2cf', c: '#e9e2cf', b: '#b3a684' },
  'ngoc-luc': { p: '#0e5b3f', a: '#a37f27', d: '#e2efe4', c: '#e2efe4', b: '#9dc3a5' },
  'truc-xanh': { p: '#3d6b1f', a: '#58832f', d: '#e8f3da', c: '#e8f3da', b: '#a9c98b' },
  'tra-am': { p: '#7a4e2d', a: '#bc5c26', d: '#f7e8d2', c: '#f7e8d2', b: '#d9b98c' },
  'hong-dao': { p: '#b23a48', a: '#d9738f', d: '#fde8ec', c: '#fde8ec', b: '#f0b7c3' },
  'dem-vang': { p: '#c9a227', a: '#c9a227', d: '#23262e', c: '#23262e', b: '#8a6d1f' },
  'son-mai': { p: '#8f1d22', a: '#c9962e', d: '#faecd9', c: '#faecd9', b: '#d9a441' },
  'sen-teal': { p: '#e3b94e', a: '#d4af37', d: '#16393f', c: '#16393f', b: '#4a7a6a' },
  'thuy-mac-lam': { p: '#1d4e6b', a: '#2e7ea6', d: '#e2eef5', c: '#e2eef5', b: '#a8c6d8' },
  'hoa-dao-xuan': { p: '#c2533a', a: '#e2708a', d: '#fdeee2', c: '#fdeee2', b: '#f0bfae' },
  'truc-vang-nang': { p: '#7a5a10', a: '#c9962e', d: '#f8eed3', c: '#f8eed3', b: '#ddc078' },
  'dem-trang': { p: '#dfe6f2', a: '#b9c4d6', d: '#1d2947', c: '#1d2947', b: '#5a6c8f' }
};
const DE_ICON_PAL_DEFAULT = { p: '#b3352b', a: '#c9a227', d: '#f8eed9', c: '#f8eed9', b: '#ecd9ae' };
function deRecolorIcon(svg, P) {
  return String(svg || '').split('#b3352b').join('\u0001').split('#c9a227').join('\u0002').split('#f8eed9').join('\u0003')
    .split('\u0001').join(P.p).split('\u0002').join(P.a).split('\u0003').join(P.d);
}
// Glyph SVG phong cach C cho phan tu icon trong FILE XUAT (khop bo SEC_ICONS
// phia client): vong tron kem + glyph hai tong do/vang do CSS .del-ic ve.
const DE_EXPORT_ICONS = {
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#b3352b" d="M12 6.4C9.7 4.7 6.3 4.3 3.5 5.2v12.5c2.8-.9 6.2-.5 8.5 1.2z"/><path fill="#b3352b" d="M12 6.4c2.3-1.7 5.7-2.1 8.5-1.2v12.5c-2.8-.9-6.2-.5-8.5 1.2z"/><rect fill="#f8eed9" x="5.3" y="8.4" width="4.3" height="1.15" rx="0.55"/><rect fill="#f8eed9" x="5.3" y="11" width="4.3" height="1.15" rx="0.55"/><rect fill="#f8eed9" x="14.4" y="8.4" width="4.3" height="1.15" rx="0.55"/><rect fill="#f8eed9" x="14.4" y="11" width="4.3" height="1.15" rx="0.55"/></svg>',
  vocab: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect fill="#b3352b" x="5.6" y="3" width="12.8" height="18" rx="2.4"/><rect fill="#f8eed9" x="8.4" y="6.9" width="7.2" height="1.55" rx="0.7"/><rect fill="#f8eed9" x="8.4" y="10.1" width="7.2" height="1.55" rx="0.7"/><rect fill="#f8eed9" x="9.9" y="13.3" width="4.2" height="1.4" rx="0.65"/><circle fill="#c9a227" cx="12" cy="17.3" r="1.55"/></svg>',
  grammar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="#b3352b" stroke-width="2.1" stroke-linecap="round" fill="none" d="M12 7.4v3.4M12 10.8H7v2.8M12 10.8h5v2.8"/><circle fill="#b3352b" cx="12" cy="5" r="2.5"/><circle fill="#b3352b" cx="7" cy="16.2" r="2.5"/><circle fill="#c9a227" cx="17" cy="16.2" r="2.5"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#b3352b" d="M6 17h3l2-4V7H5v6h3l-2 4zm8 0h3l2-4V7h-6v6h3l-2 4z"/></svg>',
  hanzi: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(38 12 12)"><rect fill="#b3352b" x="10.9" y="2.2" width="2.2" height="8.4" rx="1.1"/><rect fill="#c9a227" x="10.3" y="10.6" width="3.4" height="1.9" rx="0.6"/><path fill="#b3352b" d="M10.3 12.5h3.4c-.3 2.7-.9 5-1.7 6.9-.8-1.9-1.4-4.2-1.7-6.9z"/></g><circle fill="#c9a227" cx="6.4" cy="18.6" r="1.25"/></svg>',
  monitor: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect fill="#b3352b" x="3" y="4.4" width="18" height="11.6" rx="1.6"/><path fill="#f8eed9" d="M10.5 7.7l4.4 2.5-4.4 2.5z"/><path stroke="#b3352b" stroke-width="2" stroke-linecap="round" fill="none" d="M12 16v2.5M8.3 20.5L12 18.5l3.7 2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#b3352b" d="M16.7 3.9l3.4 3.4L9.4 18l-4.5 1.2 1.2-4.5z"/><path fill="#c9a227" d="M16.7 3.9l3.4 3.4-1.9 1.9-3.4-3.4z"/><path fill="#f8eed9" d="M9.4 18l-4.5 1.2 1.2-4.5z"/></svg>'
};
// Sinh FILE HTML TU CHUA cua mot deck de hoc vien tai ve xem offline:
// anh (phan tu + nen) duoc nhung base64 ngay trong file; bo cuc slide giu
// nguyen ti le 16:9 va toa do %, chuyen slide bang phim mui ten / nut bam.
function deckExportHTML(deck) {
  const mimeOf = ext => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' }[ext] || 'application/octet-stream');
  const dataUri = stored => {
    try {
      const fp = path.join(UPL, path.basename(String(stored || '')));
      if (!stored || !fs.existsSync(fp)) return '';
      const ext = (fp.split('.').pop() || '').toLowerCase();
      return 'data:' + mimeOf(ext) + ';base64,' + fs.readFileSync(fp).toString('base64');
    } catch (e) { return ''; }
  };
  // Cung quy tac hien thi nhu app: khung anh minh hoa CHUA co anh thi an han
  // (phan tu mang fg chuyen sang hinh hoc lap day); anh minh hoa cat phu khung.
  const slideForShow = sl => {
    const els = sl.elements || [];
    const ills = els.filter(e => e.ill);
    if (!ills.length || ills.some(e => e.stored)) return els;
    return els.filter(e => !e.ill).map(e => {
      if (!e.fg) return e;
      const n2 = { ...e };
      if (e.fg.x != null) n2.x = e.fg.x;
      if (e.fg.w != null) n2.w = e.fg.w;
      delete n2.fg;
      return n2;
    });
  };
  // Hinh nen theo CHU DE: nhung base64 ANH NEN (public/theme-bg/<khoa>.jpg)
  // cua cac chu de thuc su dung trong deck (moi deck thuong chi 1 chu de).
  const themeBg = {};
  for (const sl of deck.slides) {
    const k = sl.pat;
    if (k && DECK_THEME_KEYS.includes(k) && !themeBg[k]) {
      try { const fp = path.join(PUB, 'theme-bg', k + '.jpg'); if (fs.existsSync(fp)) themeBg[k] = 'data:image/jpeg;base64,' + fs.readFileSync(fp).toString('base64'); } catch (e) {}
    }
  }
  const slides = deck.slides.map(raw => {
    const sl = slideHeadIcon(raw);
    return {
      bg: sl.bg && sl.bg.t === 'i' ? { t: 'i', v: dataUri(sl.bg.v) } : (sl.bg || { t: 'c', v: '#ffffff' }),
      pat: sl.pat || '', bgk: sl.bgk || '',
      elements: slideForShow(sl).map(el => el.type === 'image' ? { ...el, stored: dataUri(el.stored) } : el).filter(el => el.type !== 'image' || el.stored)
    };
  });
  // Icon theo CHU DE cho file xuat: moi chu de deck thuc su dung co mot bo
  // glyph da doi mau san + bang mau vong tron (ICOALL); slide khong co chu
  // de thi dung bo mac dinh phong cach C.
  const icoThemes = { default: { icons: DE_EXPORT_ICONS, pal: DE_ICON_PAL_DEFAULT } };
  for (const sl of deck.slides) {
    const k = sl.pat;
    if (k && DECK_THEME_ICON[k] && !icoThemes[k]) {
      const P = DECK_THEME_ICON[k];
      const set = {};
      for (const ic of Object.keys(DE_EXPORT_ICONS)) set[ic] = deRecolorIcon(DE_EXPORT_ICONS[ic], P);
      icoThemes[k] = { icons: set, pal: P };
    }
  }
  const title = String(deck.title || 'Bài giảng');
  const json = JSON.stringify({ title, slides, transition: deck.transition || 'fade' }).replace(/</g, '\\u003c');
  return '<!DOCTYPE html>\n<html lang="vi"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + title.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</title>' +
    '<style>*{box-sizing:border-box;margin:0;padding:0}body{background:#111;font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;display:flex;flex-direction:column;min-height:100vh}' +
    '#stage{flex:1;display:flex;align-items:center;justify-content:center;padding:10px;min-height:0}' +
    '.dwrap{position:relative;aspect-ratio:16/9;perspective:1400px}' +
    '.dslide{position:absolute;inset:0;overflow:hidden;background:#fff;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.5)}' +
    '.del{position:absolute;box-sizing:border-box}.del-text{white-space:pre-wrap;word-break:break-word;line-height:1.25;padding:.004em .01em;overflow:hidden}' +
    '.del-img{width:100%;height:100%;object-fit:fill;display:block}' +
    '.del-ic{border-radius:50%;background:#f8eed9;border:.004em solid #ecd9ae;display:flex;align-items:center;justify-content:center}.del-ic svg{width:64%;height:64%;display:block}' +
    '.del-wait{visibility:hidden}' +
    '@keyframes delIn-fade{from{opacity:0}to{opacity:1}}' +
    '@keyframes delIn-up{from{opacity:0;transform:translateY(28%)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-down{from{opacity:0;transform:translateY(-28%)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-left{from{opacity:0;transform:translateX(-32%)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-right{from{opacity:0;transform:translateX(32%)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-zoom{from{opacity:0;transform:scale(.55)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-spin{from{opacity:0;transform:rotate(-16deg) scale(.75)}to{opacity:1;transform:none}}' +
    '@keyframes delIn-bounce{0%{opacity:0;transform:translateY(36%) scale(.94)}55%{opacity:1;transform:translateY(-5%) scale(1.02)}78%{transform:translateY(2.5%) scale(.995)}100%{opacity:1;transform:none}}' +
    '@keyframes delIn-flip{from{opacity:0;transform:perspective(700px) rotateX(68deg)}to{opacity:1;transform:perspective(700px) rotateX(0deg)}}' +
    '@keyframes delIn-fadezoom{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:none}}' +
    '.del-anim{animation-duration:.55s;animation-timing-function:cubic-bezier(.25,.6,.3,1);animation-fill-mode:both}' +
    '.del-anim-fade{animation-name:delIn-fade}.del-anim-up{animation-name:delIn-up}.del-anim-down{animation-name:delIn-down}.del-anim-left{animation-name:delIn-left}.del-anim-right{animation-name:delIn-right}.del-anim-zoom{animation-name:delIn-zoom}.del-anim-spin{animation-name:delIn-spin}.del-anim-bounce{animation-name:delIn-bounce}.del-anim-flip{animation-name:delIn-flip}.del-anim-fadezoom{animation-name:delIn-fadezoom}' +
    '#bar{display:flex;align-items:center;gap:10px;padding:10px 14px;color:#fff}#bar button{font:inherit;font-weight:700;border:1.5px solid #d9a441;background:transparent;color:#ffd98a;border-radius:999px;padding:8px 18px;cursor:pointer}#bar button:disabled{opacity:.35}#cnt{font-weight:800}</style></head><body>' +
    '<div id="stage"></div><div id="bar"><button id="prev" type="button">‹ Trước</button><span id="cnt"></span><button id="next" type="button">Tiếp ›</button><span style="flex:1"></span><span id="ttl"></span></div>' +
    '<script>var BGI=' + JSON.stringify(themeBg) + ';var BGW=' + JSON.stringify(DECK_THEME_WASH) + ';var D=' + json + ';var ICOALL=' + JSON.stringify(icoThemes).replace(/</g, '\\u003c') + ';' +
    'var ICO=ICOALL.default.icons;var RM=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);' +
    'var i=0,s=0,cur=null,wrap=null;' +
    'var ANIMCLS=["del-anim","del-anim-fade","del-anim-up","del-anim-down","del-anim-left","del-anim-right","del-anim-zoom","del-anim-spin","del-anim-bounce","del-anim-flip","del-anim-fadezoom"];' +
    'function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}' +
    'function elH(el){var st="left:"+(el.x*100)+"%;top:"+(el.y*100)+"%;width:"+(el.w*100)+"%;height:"+(el.h*100)+"%";var da=" data-el=\\""+el.id+"\\"";' +
    'if(el.type==="image")return "<div class=\\"del\\""+da+" style=\\""+st+"\\"><img class=\\"del-img\\" src=\\""+el.stored+"\\""+(el.ill?" style=\\"object-fit:cover\\"":"")+"></div>";' +
    'if(el.type==="shape"){var ex=el.shape==="ellipse"?"border-radius:50%":el.shape==="round"?"border-radius:.05em":"";var bd=el.sw>0&&el.stroke?"border:"+((el.sw/720))+"em solid "+el.stroke+";":"";return "<div class=\\"del\\""+da+" style=\\""+st+";background:"+esc(el.fill||"transparent")+";"+bd+ex+"\\"></div>";}' +
    'if(el.type==="icon")return "<div class=\\"del del-ic\\""+da+" style=\\""+st+"\\">"+(ICO[el.ic]||"")+"</div>";' +
    'return "<div class=\\"del del-text\\""+da+" style=\\""+st+";font-size:"+el.fs+"em;color:"+esc(el.color)+";font-weight:"+(el.bold?800:400)+";text-align:"+el.align+"\\">"+esc(el.text)+"</div>";}' +
    'function unitsOf(sl){var units=[],seen={};(sl.elements||[]).forEach(function(el){var key=el.grp?("g:"+el.grp):("e:"+el.id);if(!seen[key]){seen[key]={fx:"",ids:[]};units.push(seen[key]);}seen[key].ids.push(el.id);if(el.fx&&!seen[key].fx)seen[key].fx=el.fx;});return units.filter(function(u){return !!u.fx;});}' +
    'function bgOf(sl){if(sl.bg&&sl.bg.t==="i"&&sl.bg.v)return "background-image:url("+sl.bg.v+");background-size:cover;background-position:center";var bg="background-color:"+((sl.bg&&sl.bg.v)||"#ffffff");var im=sl.pat&&BGI[sl.pat];if(im){var w=BGW[sl.pat]||"255,255,255";var a=sl.bgk==="cover"?0.5:0.78;var ae=Math.max(0.08,Math.round((a-0.42)*100)/100);bg+=";background-image:radial-gradient(115% 92% at 50% 45%, rgba("+w+","+a+") 0%, rgba("+w+","+a+") 52%, rgba("+w+","+ae+") 100%),url("+im+");background-size:cover;background-position:center";}return bg;}' +
    'function mkSlide(idx){var sl=D.slides[idx];var d=document.createElement("div");d.className="dslide";d.setAttribute("style",bgOf(sl));ICO=(ICOALL[sl.pat]||ICOALL.default).icons;d.innerHTML=sl.elements.map(elH).join("");var THP=(ICOALL[sl.pat]||ICOALL.default).pal;d.querySelectorAll(".del-ic").forEach(function(n){n.style.background=THP.c;n.style.borderColor=THP.b;});d.style.fontSize=(wrap.clientWidth*9/16)+"px";return d;}' +
    'function applyStep(node,idx,anim){var sl=D.slides[idx];var us=unitsOf(sl);var fxOf={};(sl.elements||[]).forEach(function(el){fxOf[el.id]=el.fx||"";});var byId={};node.querySelectorAll(".del").forEach(function(ch){byId[ch.getAttribute("data-el")]=ch;});us.forEach(function(u,ui){u.ids.forEach(function(id){var ch=byId[id];if(!ch)return;ANIMCLS.forEach(function(c){ch.classList.remove(c);});if(ui<s){ch.classList.remove("del-wait");if(ui===anim&&!RM&&fxOf[id]){void ch.offsetWidth;ch.classList.add("del-anim","del-anim-"+fxOf[id]);}}else ch.classList.add("del-wait");});});}' +
    'function fxStates(fx,dir){var f=dir>0;switch(fx){' +
    'case "fade":return{nF:{opacity:"0"},nT:{opacity:"1"},oF:{opacity:"1"},oT:{opacity:"0"}};' +
    'case "slide":return f?{nF:{transform:"translateX(103%)"},nT:{transform:"translateX(0px)"},oF:{transform:"translateX(0px)"},oT:{transform:"translateX(-103%)"}}:{nF:{transform:"translateX(-103%)"},nT:{transform:"translateX(0px)"},oF:{transform:"translateX(0px)"},oT:{transform:"translateX(103%)"}};' +
    'case "slideup":return f?{nF:{transform:"translateY(103%)"},nT:{transform:"translateY(0px)"},oF:{transform:"translateY(0px)"},oT:{transform:"translateY(-103%)"}}:{nF:{transform:"translateY(-103%)"},nT:{transform:"translateY(0px)"},oF:{transform:"translateY(0px)"},oT:{transform:"translateY(103%)"}};' +
    'case "slidedown":return f?{nF:{transform:"translateY(-103%)"},nT:{transform:"translateY(0px)"},oF:{transform:"translateY(0px)"},oT:{transform:"translateY(103%)"}}:{nF:{transform:"translateY(103%)"},nT:{transform:"translateY(0px)"},oF:{transform:"translateY(0px)"},oT:{transform:"translateY(-103%)"}};' +
    'case "zoom":return{nF:{transform:"scale(.92)",opacity:"0"},nT:{transform:"scale(1)",opacity:"1"},oF:{transform:"scale(1)",opacity:"1"},oT:{transform:"scale(1.05)",opacity:"0"}};' +
    'case "zoomin":return{nF:{transform:"scale(.55)",opacity:"0"},nT:{transform:"scale(1)",opacity:"1"},oF:{transform:"scale(1)",opacity:"1"},oT:{transform:"scale(1.12)",opacity:"0"}};' +
    'case "zoomout":return{nF:{transform:"scale(1.3)",opacity:"0"},nT:{transform:"scale(1)",opacity:"1"},oF:{transform:"scale(1)",opacity:"1"},oT:{transform:"scale(.9)",opacity:"0"}};' +
    'case "spin":return{nF:{transform:"rotate(5deg) scale(.93)",opacity:"0"},nT:{transform:"rotate(0deg) scale(1)",opacity:"1"},oF:{transform:"rotate(0deg)",opacity:"1"},oT:{transform:"rotate(-4deg) scale(.97)",opacity:"0"}};' +
    'case "flip":return{nF:{transform:"rotateY(72deg)",opacity:"0"},nT:{transform:"rotateY(0deg)",opacity:"1"},oF:{transform:"rotateY(0deg)",opacity:"1"},oT:{transform:"rotateY(-52deg)",opacity:"0"}};' +
    'case "push":return f?{nF:{transform:"translateX(103%)"},nT:{transform:"translateX(0px)"},oF:{},oT:{}}:{nF:{transform:"translateX(-103%)"},nT:{transform:"translateX(0px)"},oF:{},oT:{}};' +
    'case "fadezoom":return{nF:{transform:"scale(.88)",opacity:"0"},nT:{transform:"scale(1)",opacity:"1"},oF:{transform:"scale(1)",opacity:"1"},oT:{transform:"scale(1.07)",opacity:"0"}};' +
    '}return null;}' +
    'function applySt(elm,st){if(!st)return;if(st.transform!==undefined)elm.style.transform=st.transform;if(st.opacity!==undefined)elm.style.opacity=st.opacity;}' +
    'function upd(){document.getElementById("cnt").textContent=(i+1)+" / "+D.slides.length;document.getElementById("prev").disabled=(i===0&&s===0);document.getElementById("next").disabled=(i===D.slides.length-1&&s>=unitsOf(D.slides[i]).length);}' +
    'function show(idx,dir){var old=cur;var node=mkSlide(idx);i=idx;s=dir<0?unitsOf(D.slides[idx]).length:0;applyStep(node,idx,-1);cur=node;' +
    'var fx=RM?"none":(D.transition||"fade");var st=(old&&dir&&fx!=="none")?fxStates(fx,dir):null;' +
    'if(st){node.style.zIndex="2";applySt(node,st.nF);applySt(old,st.oF);wrap.appendChild(node);var done=false;var fin=function(){if(done)return;done=true;clearTimeout(tm);if(old.parentNode)old.remove();node.style.transition="";node.style.transform="";node.style.opacity="";node.style.zIndex="";old.style.transition="";old.style.transform="";old.style.opacity="";};node.addEventListener("transitionend",function(e){if(e.target===node)fin();});var tm=setTimeout(fin,640);requestAnimationFrame(function(){requestAnimationFrame(function(){if(done)return;var tr="transform .45s cubic-bezier(.25,.6,.25,1), opacity .45s cubic-bezier(.25,.6,.25,1)";node.style.transition=tr;old.style.transition=tr;applySt(node,st.nT);applySt(old,st.oT);});});}' +
    'else{if(old)old.remove();wrap.appendChild(node);}' +
    'upd();}' +
    'function go(d){var us=unitsOf(D.slides[i]);if(d>0){if(s<us.length){s++;applyStep(cur,i,s-1);upd();return;}if(i>=D.slides.length-1)return;show(i+1,1);}else{if(s>0){s--;applyStep(cur,i,-1);upd();return;}if(i<=0)return;show(i-1,-1);}}' +
    'function layout(){var st=document.getElementById("stage");if(!wrap){wrap=document.createElement("div");wrap.className="dwrap";st.appendChild(wrap);wrap.addEventListener("click",function(e){var r=wrap.getBoundingClientRect();go(e.clientX-r.left>r.width/2?1:-1);});}var aw=st.clientWidth-20,ah=st.clientHeight-20;var w=Math.max(200,Math.min(aw,ah*16/9));wrap.style.width=w+"px";wrap.querySelectorAll(".dslide").forEach(function(n){n.style.fontSize=(w*9/16)+"px";});}' +
    'document.getElementById("prev").onclick=function(){go(-1)};document.getElementById("next").onclick=function(){go(1)};' +
    'document.getElementById("ttl").textContent=D.title;' +
    'document.addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key===" "||e.key==="PageDown"){e.preventDefault();go(1);}else if(e.key==="ArrowLeft"||e.key==="PageUp"){e.preventDefault();go(-1);}});' +
    'window.addEventListener("resize",layout);layout();show(0,0);</' + 'script></body></html>';
}

// ----- Phien TRINH CHIEU TRUC TIEP (chi giu trong bo nho, khong luu DB) -----
// Moi giao vien toi da MOT phien: { email, name, lessonId, deckId, idx, ts }.
// Client giao vien nhip tim ~5s/lan (ke ca khi chuyen slide); qua LIVE_TTL_MS
// khong nhip tim -> phien tu het han (giao vien dong tab / mat mang).
const LIVE_TTL_MS = 30000;
const liveSessions = {};
function liveActive(ls) { return !!ls && (Date.now() - ls.ts) < LIVE_TTL_MS; }
// Danh sach bai hoc dang co phien truc tiep (cho hoc vien): chi bai DA
// XUAT BAN thuoc dung cap cua hoc vien — cung quy tac nhu buildLivePayload.
function liveLessonIdsFor(eu) {
  const out = [];
  for (const k of Object.keys(liveSessions)) {
    const ls = liveSessions[k];
    if (!liveActive(ls)) continue;
    const lesson = db.lessons.find(x => x.id === ls.lessonId);
    if (!lesson || !lesson.published) continue;
    if (!isTeacher(eu) && lesson.levelId !== (eu.levelId || '')) continue;
    if (!out.includes(ls.lessonId)) out.push(ls.lessonId);
  }
  return out;
}
function liveForLesson(lessonId) {
  for (const k of Object.keys(liveSessions)) {
    const ls = liveSessions[k];
    if (ls.lessonId === lessonId && liveActive(ls)) return ls;
  }
  return null;
}

// Payload phien truc tiep dung chung cho GET /api/live va long-poll
// GET /api/live/wait. Slide HIEN TAI chi phat qua kenh phien nay; hoc vien
// (ke ca giao vien o che do xem thu) chi nhan duoc phien cua bai hoc DA XUAT
// BAN thuoc DUNG cap cua minh — cung quy tac nhu curriculum.
function buildLivePayload(eu, lessonId) {
  const ls = lessonId ? liveForLesson(lessonId) : null;
  if (!ls) return { live: null };
  const deck = db.decks.find(x => x.id === ls.deckId);
  if (!isTeacher(eu)) {
    const lesson = db.lessons.find(x => x.id === ls.lessonId);
    if (!lesson || !lesson.published || lesson.levelId !== (eu.levelId || '')) return { live: null };
  }
  return { live: { lessonId: ls.lessonId, deckId: ls.deckId, idx: ls.idx, step: ls.step || 0, teacher: ls.name, title: deck ? deck.title : '', transition: deck ? (deck.transition || 'fade') : 'fade', slide: deck ? slideHeadIcon(deck.slides[ls.idx] || null) : null, prev: deck ? slideHeadIcon(deck.slides[ls.idx - 1] || null) : null, next: deck ? slideHeadIcon(deck.slides[ls.idx + 1] || null) : null, slides: deck ? deck.slides.length : 0, voice: !!(ls.voice && ls.voice.on), listeners: voiceListenerCount(ls), viewers: liveViewerNames(ls) } };
}
// ----- Long-polling dong bo slide truc tiep cho hoc vien -----
// Hoc vien gui kem idx/deckId/voice dang xem; server GIU yeu cau va tra loi
// NGAY khi trang thai phien thay doi (giao vien chuyen slide, bat/tat tieng,
// bat dau phien moi, ket thuc phien) nho wakeLiveWaiters() goi tu cac
// endpoint do. Qua LIVE_WAIT_MS khong doi thi tra { timeout: true } de
// client noi lai ngay. Hoc vien thoat (ket noi dong) thi waiter bi don sach
// — khong de ket noi treo tren server.
const LIVE_WAIT_MS = 25000;
const liveWaiters = new Set();
function liveWaiterSettle(w, payload) {
  if (w.settled) return;
  w.settled = true;
  if (w.timer) clearTimeout(w.timer);
  liveWaiters.delete(w);
  try { sendJSON(w.res, 200, payload); } catch (e) {}
}
function liveWaiterCheck(w) {
  if (w.settled) return true;
  const payload = buildLivePayload(w.u, w.lessonId);
  if (!payload.live || payload.live.idx !== w.idx || (payload.live.step || 0) !== w.step || payload.live.deckId !== w.deckId || !!payload.live.voice !== w.voice) { liveWaiterSettle(w, payload); return true; }
  return false;
}
function wakeLiveWaiters() { for (const w of Array.from(liveWaiters)) liveWaiterCheck(w); }
// ----- CHAT trong phien TRUC TIEP -----
// Tin nhan luu ngay tren phien (ls.chat), CHI trong bo nho — phien ket thuc
// la mat, khong ghi DB. Tin: { n, email, name, teacher, text, ts }; n la so
// thu tu tang dan trong phien, client dung lam moc "since" de nhan tin moi.
const CHAT_MAX = 200;
function liveChat(ls) {
  if (!Array.isArray(ls.chat)) { ls.chat = []; ls.chatSeq = 0; }
  return ls.chat;
}
// Quyen doc/gui chat: chu phien (giao vien dang trinh chieu) HOAC hoc vien
// DANG XEM phien (da ghi danh nguoi xem, con tuoi) cua bai hoc DA XUAT BAN
// dung cap cua minh — cung quy tac nhu buildLivePayload. Nguoi ngoai phien
// (ke ca hoc vien cung cap nhung khong xem) khong doc/gui duoc.
function chatAccessFor(u, eu, lessonId) {
  const own = liveSessions[u.email];
  if (own && liveActive(own) && (!lessonId || own.lessonId === lessonId)) return { ls: own, teacher: true };
  const ls = lessonId ? liveForLesson(lessonId) : null;
  if (!ls) return null;
  if (ls.email === u.email) return { ls, teacher: true };
  if (isTeacher(eu)) return null;
  const lesson = db.lessons.find(x => x.id === ls.lessonId);
  if (!lesson || !lesson.published || lesson.levelId !== (eu.levelId || '')) return null;
  const vw = ls.viewers && ls.viewers[u.email];
  if (!vw || Date.now() - vw.ts > VIEWER_TTL_MS) return null;
  return { ls, teacher: false };
}
// Long-poll chat: server GIU yeu cau, tra loi NGAY khi co tin moi hoac khi
// phien ket thuc; het LIVE_WAIT_MS khong doi -> { timeout: true } de client
// noi lai ngay. Client thoat (dong ket noi) thi waiter duoc don sach.
const chatWaiters = new Set();
function chatWaiterSettle(w, payload) {
  if (w.settled) return;
  w.settled = true;
  if (w.timer) clearTimeout(w.timer);
  chatWaiters.delete(w);
  try { sendJSON(w.res, 200, payload); } catch (e) {}
}
function chatWaiterCheck(w) {
  if (w.settled) return true;
  const ls = liveSessions[w.sessionEmail];
  if (!ls || !liveActive(ls) || ls.lessonId !== w.lessonId) { chatWaiterSettle(w, { ended: true }); return true; }
  const chat = liveChat(ls);
  // Client dang giu moc cao hon server (phien vua khoi dong lai, seq ve 0):
  // tra TOAN BO tin hien co kem co reset de client dung lai danh sach.
  if (w.since > (ls.chatSeq || 0)) { chatWaiterSettle(w, { messages: chat.slice(), last: ls.chatSeq || 0, reset: true }); return true; }
  const msgs = chat.filter(m => m.n > w.since);
  if (msgs.length) { chatWaiterSettle(w, { messages: msgs, last: ls.chatSeq || 0 }); return true; }
  return false;
}
function wakeChatWaiters() { for (const w of Array.from(chatWaiters)) chatWaiterCheck(w); }
// ----- Tieng noi TRUC TIEP (WebRTC): server chi lam TRUNG GIAN TIN HIEU -----
// Trang thai tin hieu giu ngay tren phien live: ls.voice = { on, peers: {
//   [emailHocVien]: { name, offer, answer, answered, iceT: [], iceS: [], ts } } }.
// Hoc vien tao offer (join) -> giao vien poll lay offer, tao answer -> hoc vien
// poll lay answer; ICE hai chieu cung qua poll (iceT: cua giao vien cho hoc
// vien do; iceS: cua hoc vien). Peer khong hoat dong qua VOICE_PEER_TTL_MS bi
// don sach (hoc vien da thoat / mat mang). Phien live ket thuc thi toan bo
// trang thai tieng cung bien mat theo doi tuong phien.
const VOICE_PEER_TTL_MS = 20000;
function liveVoice(ls) {
  if (!ls.voice) ls.voice = { on: false, peers: {} };
  return ls.voice;
}
function voiceSweepPeers(ls) {
  const v = liveVoice(ls); const t = Date.now();
  for (const k of Object.keys(v.peers)) if (t - v.peers[k].ts > VOICE_PEER_TTL_MS) delete v.peers[k];
}
function voiceListenerCount(ls) {
  const v = liveVoice(ls);
  return Object.keys(v.peers).filter(k => v.peers[k].answered).length;
}
// ----- Danh sach HOC VIEN DANG XEM trinh chieu truc tiep -----
// Luu tren phien live: ls.viewers = { [email]: { name, ts } }. Hoc vien dang
// xem truc tiep goi POST /api/live/view theo chu ky tham do san co cua man
// xem (2s/lan) de lam nhip tim; qua VIEWER_TTL_MS khong nhip tim -> coi nhu
// da roi. Giao vien doc danh sach qua GET /api/live (truong viewers).
const VIEWER_TTL_MS = 15000;
function liveViewerNames(ls) {
  if (!ls.viewers) ls.viewers = {};
  const t = Date.now();
  for (const k of Object.keys(ls.viewers)) if (t - ls.viewers[k].ts > VIEWER_TTL_MS) delete ls.viewers[k];
  return Object.values(ls.viewers).map(v => v.name);
}
function cleanGrammar(g) {
  if (!Array.isArray(g)) return [];
  const s = (x, n) => String(x == null ? '' : x).slice(0, n);
  return g.slice(0, 50).map(p => {
    p = p || {};
    const examples = (Array.isArray(p.examples) ? p.examples : []).slice(0, 30)
      .map(e => { e = e || {}; return { zh: s(e.zh, 300), pinyin: s(e.pinyin, 300), vi: s(e.vi, 300), img: cleanStoredName(e.img) }; })
      .filter(e => e.zh.trim());
    return { pattern: s(p.pattern, 300), explanation: s(p.explanation, 5000), examples };
  }).filter(p => p.pattern.trim() || p.explanation.trim() || p.examples.length);
}
function loadDB() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { db = seed(); saveDB(); }
  for (const k of ['users', 'levels', 'lessons', 'exams', 'attempts', 'sessions', 'pushSubs']) if (!db[k]) db[k] = k === 'users' || k === 'sessions' || k === 'pushSubs' ? {} : [];
  // Doi ten cac cap MAC DINH cu sang HSK: cap nao con mang dung ten mac dinh cu theo
  // dung thu tu cua no thi doi ten sang HSK tuong ung — CHI doi ten, giu nguyen id nen
  // hoc vien da xep cap / bai hoc / de / tai lieu gan voi cap deu nguyen ven.
  // Cap giao vien da tu doi ten khac han thi giu nguyen, khong ep doi.
  let renamedLv = false;
  for (const lv of db.levels) {
    const idx = (Number(lv.order) || 0) - 1;
    if (idx >= 0 && idx < OLD_LEVEL_LADDER.length && lv.title === OLD_LEVEL_LADDER[idx] && lv.title !== LEVEL_LADDER[idx]) { lv.title = LEVEL_LADDER[idx]; renamedLv = true; }
  }
  if (renamedLv) saveDB();
  // DB con nguyen trang thai mau (chi co HSK 1 mac dinh) thi bo sung san cac cap con lai.
  if (db.levels.length === 1 && db.levels[0].title === LEVEL_LADDER[0]) {
    LEVEL_LADDER.slice(1).forEach((title, i) => db.levels.push({ id: uid(), title, order: i + 2 }));
    saveDB();
  }
  if (!Array.isArray(db.materials)) db.materials = [];
  if (!Array.isArray(db.decks)) db.decks = [];
  if (!Array.isArray(db.typeWords)) db.typeWords = [];
  if (!Array.isArray(db.listenItems)) db.listenItems = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];
  // Migration nhan "Bai nop moi": thong bao giao vien cu chua co co ack (giao vien
  // da bam Cham/Xem cua bai do) -> suy tu read hien tai de giu nguyen trang thai
  // nhan dang thay luc nang cap: da doc qua chuong coi nhu da xem, chua doc coi
  // nhu chua xem. Tu nay ve sau read va ack tach rieng (xem /api/notifications/ack).
  let ackMig = false;
  for (const n of db.notifications) if (!n.forEmail && n.ack === undefined) { n.ack = n.read ? true : false; ackMig = true; }
  if (ackMig) saveDB();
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
// Chuan hoa diem bai VI PHAM da co trong du lieu (chinh sach 29/11: vi pham
// = 0 diem): chay mot lan luc khoi dong, ep score/perQ/pendingEssay cua moi
// attempt da ket thuc voi finishReason vi pham ve 0 va dong bo ca ban ghi
// thong bao da tao truoc do (thong bao luu chup diem luc bai ket thuc).
(function normalizeViolationScores() {
  let changed = false;
  for (const at of db.attempts || []) {
    if (at.status === 'running') continue;
    if (at.finishReason !== 'violations' && at.finishReason !== 'screenshot') continue;
    if ((at.score || 0) !== 0 || at.pendingEssay) {
      at.score = 0; at.pendingEssay = false;
      if (at.perQ) for (const k of Object.keys(at.perQ)) { at.perQ[k].earned = 0; if (Array.isArray(at.perQ[k].subs)) for (const s of at.perQ[k].subs) s.earned = 0; }
      changed = true;
    }
    for (const n of (db.notifications || [])) if (n.attemptId === at.id && ((n.score || 0) !== 0 || n.pendingEssay)) { n.score = 0; n.pendingEssay = false; changed = true; }
  }
  if (changed) saveDB();
})();

// Quyen TAI FILE chi do TUNG FILE quyet dinh luc tai len (downloadable cua
// tai lieu tham khao, allowDownload cua bai giang) — khong con lop quyen
// theo tai khoan (user.canDownload / settings.downloadsLocked da go bo han:
// du lieu cu con truong nay trong db thi chi nam im, khong con code nao doc).
function storedFileInfo(stored) {
  for (const l of (db.lessons || [])) for (const f of (l.files || [])) if (f.stored === stored) return { kind: f.kind, source: 'lesson', levelId: l.levelId || '' };
  for (const m of (db.materials || [])) if (m.file && m.file.stored === stored) return { kind: m.file.kind, source: 'material', levelId: m.levelId || '', downloadable: m.downloadable !== false };
  return null;
}

// Hoc vien chi mo duoc file thuoc bai hoc/tai lieu cua DUNG cap do cua minh (chan ca file xem trong trang).
// File khong thuoc bai hoc/tai lieu (vd media trong de thi) khong bi chan; giao vien khong bi chan.
function isLevelBlocked(stored, u) {
  if (!u || u.role === 'teacher') return false;
  const info = storedFileInfo(stored);
  if (!info) return false;
  // Tai lieu tham khao KHONG theo cap do: file thuoc tai lieu khong bao gio bi chan theo cap
  // (viec tai do co downloadable cua tung file quyet dinh, khong qua canDownload). File bai hoc van chan.
  if (info.source === 'material') return false;
  return info.levelId !== (u.levelId || '');
}

// ---------- Tai lieu doc quyen (downloadable) ----------
// Ban ghi tai lieu co truong downloadable: false = DOC QUYEN (chi xem trong trang),
// true = duoc tai ve. Ban ghi CU khong co truong nay -> mac dinh true (duoc tai),
// giu nguyen hanh vi truoc day. File doc quyen nam o PRIV (m.file.private === true),
// file duoc tai nam o UPL nhu cu; applyMatPrivacy dua file ve dung thu muc theo co.
const matDownloadable = m => !!m && m.downloadable !== false;
function matFilePath(m) {
  if (!m || !m.file || !m.file.stored) return null;
  return path.join(m.file.private ? PRIV : UPL, m.file.stored);
}
function unlinkMatFile(m) { const fp = matFilePath(m); if (fp) { try { fs.unlinkSync(fp); } catch (e) {} } }
function applyMatPrivacy(m) {
  if (!m || !m.file || !m.file.stored) return false;
  const wantPrivate = !matDownloadable(m);
  const isPrivate = !!m.file.private;
  if (wantPrivate === isPrivate) return false;
  const from = path.join(isPrivate ? PRIV : UPL, m.file.stored);
  const to = path.join(wantPrivate ? PRIV : UPL, m.file.stored);
  try { if (fs.existsSync(from)) fs.renameSync(from, to); } catch (e) {}
  m.file.private = wantPrivate;
  return true;
}
// Don dep luc khoi dong: dua moi file tai lieu ve dung thu muc theo co da luu trong DB.
{ let dirty = false; for (const m of (db.materials || [])) if (applyMatPrivacy(m)) dirty = true; if (dirty) saveDB(); }

// ---------- helpers ----------
function send(res, code, body, type) {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const ct = type || (Buffer.isBuffer(body) || typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8');
  const headers = { 'Content-Type': ct, 'Content-Length': b.length };
  // Muc 7: moi response JSON cua /api/ deu no-store — trinh duyet (nhat la iOS Safari)
  // khong duoc tra du lieu cu tu cache khien hoc vien khong thay cap nhat moi.
  if (ct.indexOf('application/json') === 0) headers['Cache-Control'] = 'no-store';
  res.writeHead(code, headers);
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
function sessionRec(req) {
  const tok = cookies(req).lt_session;
  if (!tok) return null;
  const s = db.sessions[tok];
  if (!s || s.exp < now()) return null;
  return { tok, s };
}
// Che do XEM THU cua giao vien: co luu o phien dang nhap (session.preview = { levelId }),
// KHONG he ghi vao ban ghi user — vai tro that trong DB khong doi. Tra ve { levelId }
// khi phien dang xem thu hop le (tai khoan that la giao vien + cap xem thu con ton tai).
function previewOf(req) {
  const r = sessionRec(req);
  if (!r) return null;
  const u = db.users[r.s.email];
  if (!u || u.role !== 'teacher') return null;
  const pv = r.s.preview;
  if (!pv || !pv.levelId) return null;
  if (!db.levels.some(l => l.id === pv.levelId)) return null;
  return { levelId: pv.levelId };
}
const allLevelsJSON = () => [...db.levels].sort((a, b) => a.order - b.order).map(l => ({ id: l.id, title: l.title }));
// Khoa Han|pinyin cua bank chuan HSK 3.0 theo cap (doc tu public/bank/hskN.json,
// cache trong bo nho): dung de chan tu giao vien them trung voi bank chuan cua cap.
const bankKeyCache = {};
function bankKeysForLevel(level) {
  const m = level && /(\d+)/.exec(level.title || '');
  if (!m) return null;
  const n = m[1];
  if (!bankKeyCache[n]) {
    const set = new Set();
    try {
      const arr = JSON.parse(fs.readFileSync(path.join(PUB, 'bank', 'hsk' + n + '.json'), 'utf8'));
      for (const w of arr) if (w && w.h && w.p) set.add(String(w.h) + '|' + String(w.p));
    } catch (e) {}
    bankKeyCache[n] = set;
  }
  return bankKeyCache[n];
}
// Danh sach muc bank chuan theo SO cap (cache): [{h, p}] — dung cho bo quet
// trung toan kho khi giao vien them tu Luyen go.
const bankEntriesCache = {};
function bankEntriesForLevel(n) {
  if (!bankEntriesCache[n]) {
    const arr = [];
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(PUB, 'bank', 'hsk' + n + '.json'), 'utf8'));
      for (const w of raw) if (w && w.h && w.p) arr.push({ h: String(w.h), p: String(w.p) });
    } catch (e) {}
    bankEntriesCache[n] = arr;
  }
  return bankEntriesCache[n];
}
// So cap rut tu tieu de cap do (vd "HSK 3" -> 3); khong co so -> 0.
function levelNumOf(level) {
  const m = level && /(\d+)/.exec(level.title || '');
  return m ? Number(m[1]) : 0;
}
// Tieu de cap do theo so cap (vd 3 -> "HSK 3"); chua co cap tuong ung -> "HSK n".
function levelTitleForNum(n) {
  const lv = db.levels.find(l => levelNumOf(l) === n);
  return lv ? lv.title : ('HSK ' + n);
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
    const role = (TEACHER_EMAILS.includes(email) || (TEACHER_EMAILS.length === 0 && !anyTeacher)) ? 'teacher' : 'student';
    u = db.users[email] = { email, name: profile.name || email, picture: profile.picture || '', role, displayName: '', levelId: '', createdAt: now() };
  } else {
    u.name = profile.name || u.name; u.picture = profile.picture || u.picture;
    if (TEACHER_EMAILS.includes(email) && u.role !== 'teacher') u.role = 'teacher';
  }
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
const HAND_TYPES = ['essay', 'make-sentence', 'write-para', 'summary-write'];
const normFill = s => String(s || '').trim().toLowerCase().replace(/[\s　]+/g, ' ').replace(/[。.．?？!！]+$/g, '');
// Khoa chuan hoa TEN HIEN THI de so trung giua cac hoc vien: cat khoang trang hai dau,
// gop khoang trang lien tiep (ke ca khoang trang toan bo rong), ha thuong, bo dau tieng
// Viet (NFD + bo moi dau phu/dau thanh bang lop ky tu Mark; rieng chu d/D gach chuyen
// thanh d vi NFD khong tach).
// "Nguyễn Văn A", "nguyen van a", "NGUYỄN  VĂN A" deu cho cung mot khoa.
const normNameKey = s => String(s || '').trim().replace(/[\s　]+/g, ' ').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}/gu, '');
// Kiem tra trung CAP (ten hien thi, cap do) giua cac HOC VIEN: tra ve true neu da co
// mot hoc vien KHAC (email khac, vai tro student) dang dung cung khoa ten chuan hoa VA
// dang o cung cap do dich. Trung ten o cap khac thi khong tinh. Ten chua dat (khoa
// rong) thi khong tinh trung.
function nameLevelTaken(selfEmail, displayName, levelId) {
  const key = normNameKey(displayName);
  if (!key) return false;
  const lv = levelId || '';
  return Object.values(db.users).some(x => x.email !== selfEmail && x.role === 'student' && (x.levelId || '') === lv && normNameKey(x.displayName) === key);
}
// Thong bao trung ten ngan gon theo yeu cau cua giao vien (khong kem cap do/giai thich).
function dupNameMsg(levelId) {
  return 'Tên này đã có người khác sử dụng, hãy chọn tên khác.';
}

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
    } else if (q.type === 'fill' || q.type === 'pinyin-fill') {
      const ok = given !== undefined && String(q.answer).split('|').map(normFill).includes(normFill(given));
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given || '', key: String(q.answer || '') };
      at.score += ok ? q.points : 0;
    } else if (q.type === 'order-words' || q.type === 'order-sentences') {
      const orig = q.type === 'order-words' ? (q.words || []) : (q.sentences || []);
      let ok = false;
      try {
        const arr = JSON.parse(given || '[]');
        ok = Array.isArray(arr) && arr.length === orig.length && arr.every((x, i) => String(x) === String(orig[i]));
      } catch (e) {}
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given || '', key: orig };
      at.score += ok ? q.points : 0;
    } else if (q.type === 'match' || q.type === 'word-fill') {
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
        return { given: has ? Number(g) : null, correct: ok, earned: ok ? pts : 0, max: pts, key: Number(it.answer) };
      });
      const mTotal = subs.reduce((s, x) => s + x.max, 0);
      at.perQ[q.id] = { earned, max: mTotal, correct: subs.length > 0 && subs.every(x => x.correct), given: given || '', subs };
      at.score += earned;
    } else if (q.type === 'passage-fill' || q.type === 'passage-word') {
      // Dien cau vao doan van: answers[qid] la JSON mang chi so cau da chon cho
      // tung cho trong; tu cham theo tung cho, perQ.subs giu chi tiet nhu match.
      let chosen = [];
      try { const a = JSON.parse(given || '[]'); if (Array.isArray(a)) chosen = a; } catch (e) {}
      let earned = 0;
      const subs = (q.blanks || []).map((b, bi) => {
        const g = chosen[bi];
        const has = g !== undefined && g !== null && g !== '' && Number.isInteger(Number(g)) && Number(g) >= 0;
        const ok = has && b.answer !== '' && b.answer !== undefined && b.answer !== null && Number(g) === Number(b.answer);
        const pts = Number(b.points) || 0;
        if (ok) earned += pts;
        return { given: has ? Number(g) : null, correct: ok, earned: ok ? pts : 0, max: pts, key: (b.answer === '' || b.answer === undefined || b.answer === null) ? null : Number(b.answer) };
      });
      const pfTotal = subs.reduce((sm, x) => sm + x.max, 0);
      at.perQ[q.id] = { earned, max: pfTotal, correct: subs.length > 0 && subs.every(x => x.correct), given: given || '', subs };
      at.score += earned;
    } else if (q.type === 'reading' || q.type === 'listening') {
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
        return { given: (g === undefined || g === null) ? '' : String(g), correct: ok, earned: ok ? pts : 0, max: pts, key: (sb.answer === undefined || sb.answer === null) ? '' : String(sb.answer) };
      });
      const rTotal = subs.reduce((s, x) => s + x.max, 0);
      at.perQ[q.id] = { earned, max: rTotal, correct: subs.length > 0 && subs.every(x => x.correct), given: given || '', subs };
      at.score += earned;
    } else {
      const ok = given !== undefined && String(given) === String(q.answer);
      at.perQ[q.id] = { earned: ok ? q.points : 0, max: q.points, correct: ok, given: given === undefined ? '' : given, key: q.answer === undefined ? '' : String(q.answer) };
      at.score += ok ? q.points : 0;
    }
  }
  // CHINH SACH (Tri chot 29/11): bai bi dung do VI PHAM -> 0 diem TOAN BAI,
  // bat ke dap an da luu dung bao nhieu cau. Ep ngay trong gradeAttempt —
  // diem nghen duy nhat ma finalize / sweepTimeouts / cham tay (POST grade)
  // deu phai qua — nen moi noi hien thi (hoc vien, giao vien, thong bao)
  // deu nhat quan 0 diem. Cau cham tay cua bai vi pham khong vao hang cho
  // (pendingEssay=false); neu giao vien da lo cham tay cho bai vi pham,
  // essayScores van duoc ghi nhung diem cong van bi ep ve 0 o day.
  if (at.finishReason === 'violations' || at.finishReason === 'screenshot') {
    for (const k of Object.keys(at.perQ)) {
      const pq = at.perQ[k];
      pq.earned = 0;
      if (Array.isArray(pq.subs)) for (const s of pq.subs) s.earned = 0;
    }
    at.score = 0;
    at.pendingEssay = false;
  }
}
// Thong bao cho giao vien moi khi mot bai lam KET THUC (nop bai / het gio / dung giua chung).
// Chi tao dung mot lan o thoi diem bai chuyen khoi trang thai running (finalize/sweep deu
// da co canh giu trang thai nen khong bi trung). Giu toi da 100 thong bao moi nhat.
function notifyAttemptDone(at) {
  if (at.preview) return; // Bai lam trong che do XEM THU: khong tao thong bao (giao vien test, khong tu bao cho minh)
  const exam = db.exams.find(e => e.id === at.examId);
  if (!Array.isArray(db.notifications)) db.notifications = [];
  db.notifications.unshift({
    id: uid(), at: now(), attemptId: at.id, examId: at.examId,
    examTitle: exam ? exam.title : 'Đề đã xóa',
    email: at.email, name: at.name || at.email,
    score: at.score, maxScore: at.maxScore, pendingEssay: !!at.pendingEssay,
    status: at.status, read: false, ack: false
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
  // WEB PUSH (B): bao moi giao vien co BAI NOP MOI ra man hinh dien thoai.
  // notifyAttemptDone la diem nghen duy nhat khi bai ket thuc (nop / het gio /
  // dung giua chung) nen push gan o day la bao du moi duong ket thuc, khong trung.
  pushToTeachers({ title: 'Bài nộp mới', body: (at.name || at.email) + ' — ' + (exam ? exam.title : 'Đề đã xóa'), url: '/?go=grade:' + at.id, tag: 'nop-' + at.id });
}
// Thong bao RIENG cho giao vien moi khi mot bai lam bi TAM DUNG do MAT
// KET NOI (lop 3, xem maybePauseAttempt): bai KHONG bi chot, dong ho dung
// tai thoi diem mat ket noi va hoc vien se lam tiep khi co mang — thong
// bao mang kind 'disconnect' de chuong hien dung nhan "Mat ket noi khi
// lam bai: [hoc vien] — [de] — bai da tam dung" + nut mo thang bai lam
// do, va day ra dien thoai giao vien (neu da bat) cung kenh nhu "Bai nop
// moi". Moi DOT mat ket noi bao mot lan. Khong dung notifyAttemptDone cho
// duong nay de giao vien khong nham bai tam dung voi bai vua nop.
function notifyDisconnect(at) {
  if (at.preview) return; // Bai xem thu: khong bao (như notifyAttemptDone)
  const exam = db.exams.find(e => e.id === at.examId);
  if (!Array.isArray(db.notifications)) db.notifications = [];
  db.notifications.unshift({
    id: uid(), at: now(), attemptId: at.id, examId: at.examId,
    examTitle: exam ? exam.title : 'Đề đã xóa',
    email: at.email, name: at.name || at.email, kind: 'disconnect', paused: true,
    score: at.score, maxScore: at.maxScore, pendingEssay: !!at.pendingEssay,
    status: at.status, read: false, ack: false
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
  pushToTeachers({ title: 'Mất kết nối khi làm bài', body: (at.name || at.email) + ' — ' + (exam ? exam.title : 'Đề đã xóa') + ' (bài đã tạm dừng)', url: '/?go=grade:' + at.id, tag: 'matkn-' + at.id + '-' + (at.pauseCount || 1) });
}

// ---------- WEB PUSH (0 dependency — tu cai VAPID + ma hoa RFC 8291 bang crypto cua Node) ----------
// Khoa VAPID sinh MOT LAN khi server chay lan dau, luu o data/vapid.json (KHONG
// nam trong code/zip; zip khong chua data/ nen moi moi truong tu sinh khoa rieng).
// Dang ky cua tung tai khoan luu o db.pushSubs[email] = [{ endpoint, keys:{p256dh, auth}, at }].
const VAPID_FILE = path.join(DATA, 'vapid.json');
let _vapid = null;
function vapidKeys() {
  if (_vapid) return _vapid;
  try { const j = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')); if (j && j.publicKey && j.privateKey) { _vapid = j; return _vapid; } } catch (e) {}
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const pub = ecdh.getPublicKey(null, 'uncompressed'); // 65 byte: 0x04 || X || Y
  const privKey = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33, 65).toString('base64url'), d: ecdh.getPrivateKey().toString('base64url') }, format: 'jwk' });
  _vapid = { publicKey: pub.toString('base64url'), privateKey: privKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') };
  try { fs.writeFileSync(VAPID_FILE, JSON.stringify(_vapid), { mode: 0o600 }); } catch (e) { console.error('[push] khong luu duoc khoa VAPID:', e.message); }
  return _vapid;
}
const b64urlBuf = b => Buffer.from(b).toString('base64url');
function vapidJWT(endpoint) {
  const v = vapidKeys();
  const aud = new URL(endpoint).origin;
  const head = b64urlBuf(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64urlBuf(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: BASE_URL ? BASE_URL : 'mailto:jun-jun@localhost' }));
  const data = head + '.' + payload;
  const key = crypto.createPrivateKey({ key: Buffer.from(v.privateKey, 'base64'), format: 'der', type: 'pkcs8' });
  const sig = crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' });
  return data + '.' + b64urlBuf(sig);
}
const hkdfSha256 = (ikm, salt, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));
// Ma hoa payload theo RFC 8291 (aes128gcm) cho mot subscription.
function pushEncrypt(sub, payloadStr) {
  const uaPub = Buffer.from(sub.keys.p256dh, 'base64url');
  const auth = Buffer.from(sub.keys.auth, 'base64url');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(null, 'uncompressed');
  const secret = ecdh.computeSecret(uaPub);
  const ikm = hkdfSha256(secret, auth, Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPub, asPub]), 32);
  const salt = crypto.randomBytes(16);
  const cek = hkdfSha256(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfSha256(ikm, salt, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);
  const plain = Buffer.concat([Buffer.from(payloadStr, 'utf8'), Buffer.from([2])]); // ban ghi cuoi: hau to 0x02, khong dem them
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}
function pushSendOnce(sub, body, jwt) {
  return new Promise(resolve => {
    let u; try { u = new URL(sub.endpoint); } catch (e) { return resolve({ ok: false, status: 0, err: 'bad endpoint' }); }
    const lib = u.protocol === 'http:' ? http : https;
    try {
      const req = lib.request({ method: 'POST', hostname: u.hostname, port: u.port || (u.protocol === 'http:' ? 80 : 443), path: u.pathname + u.search, headers: { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', 'Content-Length': body.length, TTL: '86400', Authorization: 'vapid t=' + jwt + ', k=' + vapidKeys().publicKey } }, resp => { resp.resume(); resp.on('end', () => resolve({ ok: resp.statusCode >= 200 && resp.statusCode < 300, status: resp.statusCode })); });
      req.on('error', e => resolve({ ok: false, status: 0, err: e.message }));
      req.setTimeout(10000, () => { try { req.destroy(); } catch (e) {} resolve({ ok: false, status: 0, err: 'timeout' }); });
      req.end(body);
    } catch (e) { resolve({ ok: false, status: 0, err: e.message }); }
  });
}
// Gui thong bao day toi MOI thiet bi da dang ky cua mot tai khoan. Phu tro tuyet
// doi: moi loi deu chi ghi log, khong nem ra ngoai. Endpoint chet (404/410) thi
// don dang ky do khoi db ngay.
async function pushToEmail(email, payloadObj) {
  const results = [];
  try {
    if (!db || !db.pushSubs) return results;
    const subs = db.pushSubs[email];
    if (!Array.isArray(subs) || !subs.length) return results;
    const payloadStr = JSON.stringify(payloadObj);
    let changed = false;
    for (const sub of [...subs]) {
      try {
        const r = await pushSendOnce(sub, pushEncrypt(sub, payloadStr), vapidJWT(sub.endpoint));
        let host = ''; try { host = new URL(sub.endpoint).host; } catch (e) {}
        results.push({ host, status: r.status || 0, ok: !!r.ok });
        if (r.status === 404 || r.status === 410) { const i = subs.indexOf(sub); if (i >= 0) { subs.splice(i, 1); changed = true; } console.log('[push] dang ky da chet (' + r.status + '), da don cho ' + email); }
        else if (!r.ok) console.log('[push] gui that bai cho ' + email + ': status ' + r.status + (r.err ? ' ' + r.err : ''));
      } catch (e) { console.log('[push] loi gui cho ' + email + ': ' + e.message); results.push({ host: '', status: 0, ok: false }); }
    }
    if (!subs.length && db.pushSubs[email] === subs) delete db.pushSubs[email];
    if (changed) saveDB();
  } catch (e) { console.log('[push] loi tong: ' + e.message); }
  return results;
}
function pushToTeachers(payloadObj) {
  try { for (const usr of Object.values(db.users || {})) if (usr.role === 'teacher') pushToEmail(usr.email, payloadObj).catch(() => {}); } catch (e) {}
}

function finalize(at, status) {
  if (at.status !== 'running') return;
  at.paused = false; at.pauseStart = null;
  at.status = status; at.finishedAt = now();
  gradeAttempt(at);
  notifyAttemptDone(at);
  saveDB();
}
function sweepTimeouts() {
  let changed = false;
  for (const at of db.attempts) {
    if (at.status !== 'running') continue;
    // Bai im lang qua nguong (mat ket noi) thi TAM DUNG truoc — khong bao
    // gio bi chot het gio trong luc dang tam dung.
    if (!at.paused && maybePauseAttempt(at)) changed = true;
    if (at.status === 'running' && !at.paused && now() > at.deadline) { at.status = 'timeout'; at.finishedAt = at.deadline; gradeAttempt(at); notifyAttemptDone(at); changed = true; }
  }
  if (changed) saveDB();
}
// LOP 3 (server): attempt dang chay nhung MAT TIN HIEU (khong ping, khong
// luu dap an) qua 30 giay = hoc vien MAT KET NOI.
// CHINH SACH MOI (Tri chot 22:27 03/12, thay han chinh sach chot bai truoc
// do): mat ket noi thi DUNG DONG HO va TAM DUNG bai lam ngay tai thoi
// diem mat ket noi — KHONG chot bai, KHONG cham, KHONG tinh vi pham.
// Thoi gian mat ket noi khong bi tru vao thoi gian lam bai: khi co mang
// tro lai, server cong toan bo thoi luong tam dung vao deadline roi cho
// hoc vien lam tiep CHINH attempt do, dong ho chay tiep tu moc da dung.
// Giao vien duoc bao rieng (chuong + thong bao day) cho MOI dot mat ket
// noi. Mot attempt tam dung nhieu lan, thoi luong cong don (pausedMs).
// Bai dang tam dung khong bao gio bi het gio (sweep bo qua). Cac vi pham
// chu dong (roi man hinh, thoat toan man hinh, chup man hinh...) van dung
// bai + 0 diem nhu cu qua endpoint /violate rieng — duong do client chu
// dong bao, phan biet ro voi im lang do mat mang o lop nay. Hoc vien chu
// dong thoat giua chung (pagehide gui finish o che do xem thu / nut Thoat)
// van xu ly nhu quy uoc cu, khong gop voi tam dung mat ket noi.
// Bai xem thu cua giao vien (preview) duoc mien nhu moi lop chong gian lan.
const STALE_MS = 30000;
// Danh dau attempt dang TAM DUNG ke tu lan lien lac thanh cong cuoi cung
// (lastSeenAt) va bao giao vien. Chi goi khi attempt chua tam dung.
function pauseAttempt(at) {
  if (!at || at.status !== 'running' || at.preview || at.paused) return false;
  at.paused = true;
  at.pauseStart = at.lastSeenAt || at.startedAt || now();
  at.pauseCount = (at.pauseCount || 0) + 1;
  notifyDisconnect(at);
  saveDB();
  return true;
}
// Attempt dang chay ma im lang qua nguong -> chuyen sang tam dung.
function maybePauseAttempt(at) {
  if (!at || at.status !== 'running' || at.preview || at.paused) return false;
  const seen = at.lastSeenAt || at.startedAt || 0;
  if (now() - seen <= STALE_MS) return false;
  return pauseAttempt(at);
}
// Ket thuc dot tam dung: cong thoi luong tam dung vao deadline (dong ho
// chay tiep tu moc da dung) va mo lai bai cho hoc vien lam tiep.
function resumeAttempt(at) {
  if (!at || at.status !== 'running' || !at.paused) return false;
  const t = now();
  const pStart = at.pauseStart || t;
  const dur = Math.max(0, t - pStart);
  at.pausedMs = (at.pausedMs || 0) + dur;
  at.deadline = (at.deadline || t) + dur;
  // DONG BO cua so DOC cua dang summary-write voi dong ho tong: cua so
  // doc nao dang mo tai moc tam dung (chua het tron thoi gian doc) thi
  // dich moc bat dau doc them dung thoi luong tam dung — thoi diem duoc
  // phep viet (startedAt + readingMinutes) doi theo, giong cach deadline
  // duoc cong pausedMs. Tam dung nhieu lan trong cung cua so doc thi
  // cong don qua tung lan resume. Cua so da ket thuc truoc moc tam dung
  // (dang viet) thi khong cham vao.
  if (at.reads && dur > 0) {
    const exam = db.exams.find(e => e.id === at.examId);
    if (exam) for (const q of exam.questions) {
      if (!q || q.type !== 'summary-write') continue;
      const rs = at.reads[q.id];
      if (!rs || !rs.startedAt) continue;
      const rMs = Math.max(1, Number(q.readingMinutes) || 10) * 60000;
      if (pStart < rs.startedAt + rMs) rs.startedAt += dur;
    }
  }
  at.paused = false; at.pauseStart = null;
  at.lastSeenAt = t;
  saveDB();
  return true;
}
// Ban do cua so doc summary-write hien tai cua attempt (moc bat dau +
// moc ket thuc da tinh ca cac dot tam dung) de client khop lai dong ho
// doc sau khi tiep tuc. Chi gom cac cau da bam doc (co startedAt).
function readWindowsOf(at) {
  const out = {};
  if (!at || !at.reads) return out;
  const exam = db.exams.find(e => e.id === at.examId);
  if (!exam) return out;
  for (const q of exam.questions) {
    if (!q || q.type !== 'summary-write') continue;
    const rs = at.reads[q.id];
    if (rs && rs.startedAt) out[q.id] = { startedAt: rs.startedAt, endsAt: rs.startedAt + Math.max(1, Number(q.readingMinutes) || 10) * 60000 };
  }
  return out;
}
// Diem cham duy nhat khi MOT request cua hoc vien cham toi attempt dang
// chay: request den duoc nghia la ket noi DA tro lai.
// - Dang tam dung -> ket thuc dot tam dung, cong gio, lam tiep.
// - Chua tam dung nhung vua trai qua mot khoang im lang qua nguong (dot
//   mat ket noi nam giua hai request) -> ghi nhan dot tam dung do (bao
//   giao vien) roi cong gio va lam tiep ngay trong cung request nay.
function touchAttempt(at) {
  if (!at || at.status !== 'running' || at.preview) return false;
  if (at.paused) return resumeAttempt(at);
  if (maybePauseAttempt(at)) return resumeAttempt(at);
  return false;
}
const shuffleArr = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = r[i]; r[i] = r[j]; r[j] = t; } return r; };
// Bo dap an khoi de truoc khi gui cho hoc vien; rieng 2 kieu sap xep phai XAO TRON
// thu tu tu/cau (neu khong, mang words/sentences theo thu tu goc se lo dap an).
// pools: neu attempt da luu san thu tu xao tron (luc start) thi dung lai dung thu tu do.
function stripQ(q, pools, at) {
  const { answer, ...rest } = q;
  const om = at && at.optmaps ? at.optmaps[q.id] : null;
  if (q.type === 'order-words') return { ...rest, words: (pools && pools[q.id]) || shuffleArr(q.words || []) };
  if (q.type === 'order-sentences') return { ...rest, sentences: (pools && pools[q.id]) || shuffleArr(q.sentences || []) };
  // Kieu match: dap an dung nam trong tung cau con (items[].answer) -> phai bo het.
  if (q.type === 'match' || q.type === 'word-fill') return { ...rest, items: (q.items || []).map(it => { const { answer, ...ir } = it || {}; return ir; }) };
  // Kieu passage-fill: dap an dung nam trong blanks[].answer -> bo het, chi giu diem
  // tung cho + sourceNo (so cho trong in trong de goc, can cho hien thi so goc).
  if (q.type === 'passage-fill') return { ...rest, blanks: (q.blanks || []).map(b => ({ ...(b.sourceNo !== undefined && b.sourceNo !== null ? { sourceNo: b.sourceNo } : {}), points: b.points })) };
  // Kieu passage-word: moi cho trong co bo lua chon RIENG -> gui options + diem, bo dap an.
  if (q.type === 'passage-word') return { ...rest, blanks: (q.blanks || []).map(b => ({ ...(b.sourceNo !== undefined && b.sourceNo !== null ? { sourceNo: b.sourceNo } : {}), options: b.options || [], points: b.points })) };
  // Kieu reading: dap an dung nam trong tung cau hoi con (subs[].answer) -> phai bo het;
  // giu nguyen doan van (passage) va file doc (fileStored/fileName/fileKind).
  if (q.type === 'reading' || q.type === 'listening') return { ...rest, subs: (q.subs || []).map((sb, j) => { const { answer, ...sr } = sb || {}; if (sb && sb.type === 'mc' && om && Array.isArray(om[j])) sr.options = om[j].map(oi => (sb.options || [])[oi]); return sr; }) };
  if (q.type === 'mc' && Array.isArray(om)) return { ...rest, options: om.map(oi => (q.options || [])[oi]) };
  // Kieu summary-write (viet tom tat doan van): trong payload LAM BAI (at la
  // attempt that, co id) thi KHONG gui bai van - bai van chi duoc cap qua
  // endpoint read-start khi hoc vien bam nut doc, kem moc thoi gian server.
  // Ngoai ngu canh attempt (danh sach de phuc vu man XEM LAI sau khi nop)
  // giu bai van nhu essay de hoc vien doi chieu.
  if (q.type === 'summary-write') {
    const mins = Math.max(1, Number(q.readingMinutes) || 10);
    if (at && at.id) { const { passage, ...r2 } = rest; return { ...r2, passage: '', hasPassage: !!String(q.passage || '').trim(), readingMinutes: mins }; }
    return { ...rest, readingMinutes: mins };
  }
  return rest;
}
// Kieu match + reading: diem cua ca nhom = tong diem cac cau con (chuan hoa moi khi luu de).
const normalizeQuestions = qs => (Array.isArray(qs) ? qs : []).map(q => {
  // Moi cau PHAI co id rieng: thieu id thi cac cau bi trung khoa khi phat de
  // (bang tra theo id trong stripAnswers) - tu cap id moi o day, dung mot
  // noi duy nhat moi lan luu de.
  if (q && !q.id) q = { ...q, id: uid() };
  if (q && (q.type === 'match' || q.type === 'word-fill')) {
    const items = Array.isArray(q.items) ? q.items : [];
    return { ...q, points: items.reduce((s, it) => s + (Number(it && it.points) || 0), 0) };
  }
  if (q && q.type === 'reading') {
    const subs = Array.isArray(q.subs) ? q.subs : [];
    return { ...q, points: subs.reduce((s, sb) => s + (Number(sb && sb.points) || 0), 0) };
  }
  if (q && q.type === 'listening') {
    // Nhom nghe: cau con la trac nghiem (mc) hoac dung/sai (tf) — phan nghe HSK co ca
    // phan phan doan dung/sai. Noi dung cau con mc DUOC TRONG (cau hoi nam trong file
    // nghe nhu de HSK). Cau con tf: dap an luu dung quy uoc cua cau tf doc lap
    // (chuoi 'true'/'false'). Bo lua chon trong o cuoi cua mc, kep dap an ve chi so
    // hop le; diem nhom = tong diem cac cau con.
    const subs = (Array.isArray(q.subs) ? q.subs : []).map(sb => {
      if (sb && sb.type === 'tf') {
        return { type: 'tf', ...(sb.sourceNo !== undefined && sb.sourceNo !== null ? { sourceNo: sb.sourceNo } : {}), text: String(sb.text || ''), options: [], answer: sb.answer === 'false' ? 'false' : 'true', points: Number(sb.points) || 0 };
      }
      if (sb && sb.type === 'pic') {
        // Cau con CHON HINH trong nhom nghe: xu ly nhu cau listen-picture doc
        // lap — bo cac o hinh trong (chua tai hinh) va anh xa lai chi so dap
        // an dung theo cac hinh con lai; vi tri hinh KHONG xao tron.
        const imgs = Array.isArray(sb.images) ? sb.images : [];
        const ans = Number(sb.answer) || 0;
        let newAns = -1;
        const out = [];
        imgs.forEach((im, k) => { if (im) { if (k === ans) newAns = out.length; out.push(String(im)); } });
        return { type: 'pic', ...(sb.sourceNo !== undefined && sb.sourceNo !== null ? { sourceNo: sb.sourceNo } : {}), text: String(sb.text || ''), images: out, answer: String(newAns >= 0 ? newAns : 0), points: Number(sb.points) || 0 };
      }
      const opts = (Array.isArray(sb && sb.options) ? sb.options : []).map(o => String(o == null ? '' : o));
      while (opts.length > 2 && !opts[opts.length - 1].trim()) opts.pop();
      let ans = (sb && sb.answer !== undefined && sb.answer !== null && sb.answer !== '') ? Number(sb.answer) : 0;
      if (!Number.isInteger(ans) || ans < 0 || ans >= opts.length) ans = 0;
      return { type: 'mc', ...(sb && sb.sourceNo !== undefined && sb.sourceNo !== null ? { sourceNo: sb.sourceNo } : {}), text: String((sb && sb.text) || ''), options: opts, answer: String(ans), points: Number(sb && sb.points) || 0 };
    });
    return { ...q, subs, points: subs.reduce((s, sb) => s + sb.points, 0) };
  }
  if (q && q.type === 'pinyin-fill') {
    // Dien chu Han theo pinyin goi y: text chua cho trong ___ , pinyin in phia tren
    // cho trong khi lam bai, answer la chu Han dung (nhieu dap an cach nhau bang |).
    // Cham nhu fill (gradeAttempt dung chung nhanh fill + normFill).
    return { ...q, text: String(q.text || ''), pinyin: String(q.pinyin || '').trim(), answer: String(q.answer || '') };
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
  if (q && q.type === 'mc') {
    // So lua chon DONG 2-6: bo lua chon trong o cuoi day, kep toi da 6; dap an
    // la chi so trong pham vi lua chon, ngoai pham vi -> chua dat ('').
    const opts = (Array.isArray(q.options) ? q.options : []).map(o => String(o == null ? '' : o));
    while (opts.length > 2 && !opts[opts.length - 1].trim()) opts.pop();
    const clean = opts.slice(0, 6);
    let ans = (q.answer === '' || q.answer === null || q.answer === undefined) ? '' : Number(q.answer);
    if (!Number.isInteger(ans) || ans < 0 || ans >= clean.length) ans = '';
    return { ...q, options: clean, answer: ans === '' ? '' : String(ans) };
  }
  if (q && q.type === 'passage-word') {
    // Chon tu dien vao doan van: moi cho trong ___ co bo lua chon RIENG (2-6)
    // + dap an dung (chi so); diem cau = tong diem cac cho trong.
    const pwText = String(q.text || '');
    const pwN = Math.max(0, pwText.split('___').length - 1);
    const pwRaw = Array.isArray(q.blanks) ? q.blanks : [];
    const pwBlanks = [];
    for (let bi = 0; bi < pwN; bi++) {
      const rb = pwRaw[bi] || {};
      const opts = (Array.isArray(rb.options) ? rb.options : []).map(o => String(o == null ? '' : o));
      while (opts.length > 2 && !opts[opts.length - 1].trim()) opts.pop();
      const clean = opts.slice(0, 6);
      let ans = (rb.answer !== undefined && rb.answer !== null && rb.answer !== '') ? Number(rb.answer) : 0;
      if (!Number.isInteger(ans) || ans < 0 || ans >= clean.length) ans = 0;
      pwBlanks.push({ options: clean, ...(rb.sourceNo !== undefined && rb.sourceNo !== null ? { sourceNo: rb.sourceNo } : {}), answer: String(ans), points: Number(rb.points) || 0 });
    }
    return { ...q, blanks: pwBlanks, points: pwBlanks.reduce((s, b) => s + b.points, 0) };
  }
  if (q && q.type === 'passage-fill') {
    // Dien cau vao doan van: options la ngan hang cau (2-8 cau), blanks theo thu
    // tu cho trong ___ trong text; dap an tung cho la chi so (hoac chu cai A-H).
    // Diem cau = tong diem cac cho trong (tu cong nhu match/reading).
    const opts = (Array.isArray(q.options) ? q.options : []).map(o => String(o == null ? '' : o));
    while (opts.length > 2 && !opts[opts.length - 1].trim()) opts.pop();
    const cleanOpts = opts.slice(0, 8);
    const text = String(q.text || '');
    const nBlanks = Math.max(0, text.split('___').length - 1);
    const rawBlanks = Array.isArray(q.blanks) ? q.blanks : [];
    const blanks = [];
    for (let bi = 0; bi < nBlanks; bi++) {
      const rb = rawBlanks[bi] || {};
      let ans = rb.answer;
      if (typeof ans === 'string' && /^[A-Ha-h]$/.test(ans.trim())) ans = ans.trim().toUpperCase().charCodeAt(0) - 65;
      ans = (ans === '' || ans === null || ans === undefined) ? '' : Number(ans);
      if (!Number.isInteger(ans) || ans < 0 || ans >= cleanOpts.length) ans = '';
      blanks.push({ ...(rb.sourceNo !== undefined && rb.sourceNo !== null ? { sourceNo: rb.sourceNo } : {}), answer: ans, points: Number(rb.points) || 0 });
    }
    return { ...q, text, options: cleanOpts, blanks, points: blanks.reduce((sm, b) => sm + b.points, 0) };
  }
  if (q && q.type === 'pic-mc') {
    // Cau hoi co HINH o de + lua chon CHU: chuan hoa nhu mc (bo lua chon trong
    // o cuoi, kep 2-6, dap an la chi so hop le), giu imageStored/audioText.
    // Khong xao tron lua chon (nhat quan voi listen-picture).
    const opts = (Array.isArray(q.options) ? q.options : []).map(o => String(o == null ? '' : o));
    while (opts.length > 2 && !opts[opts.length - 1].trim()) opts.pop();
    const clean = opts.slice(0, 6);
    let ans = (q.answer === '' || q.answer === null || q.answer === undefined) ? '' : Number(q.answer);
    if (!Number.isInteger(ans) || ans < 0 || ans >= clean.length) ans = '';
    return { ...q, options: clean, answer: ans === '' ? '' : String(ans), imageStored: String(q.imageStored || ''), audioText: String(q.audioText || '') };
  }
  if (q && q.type === 'pic-tf') {
    // Cau hoi co HINH o de + danh gia DUNG/SAI mot phat bieu; listen=true thi
    // phat bieu duoc doc TTS va bi an khoi man lam bai (ban Nghe cua HSK).
    return { ...q, imageStored: String(q.imageStored || ''), listen: !!q.listen, answer: q.answer === 'false' ? 'false' : 'true' };
  }
  if (q && q.type === 'summary-write') {
    // Viet tom tat doan van cho san (mo phong phan ShuXie/SuoXie cua HSK):
    // text = huong dan/yeu cau, passage = bai van cho san, readingMinutes =
    // thoi gian doc bai van do giao vien thiet lap (mac dinh 10, kep 1-180).
    // Cham tay nhu tu luan (HAND_TYPES). Cau loai khac khong bi anh huong.
    const mins = Math.round(Number(q.readingMinutes));
    return { ...q, text: String(q.text || ''), passage: String(q.passage || ''), readingMinutes: Number.isFinite(mins) ? Math.min(180, Math.max(1, mins)) : 10, answer: '' };
  }
  return q;
});
// Thong ke quan ly de danh rieng cho GIAO VIEN: so luot lam (khong tinh bai xem thu),
// so luot da nop con cau cho cham tay (theo dung co pendingEssay cua bai lam) va
// thoi diem luot lam gan nhat. Chi tinh luc tra API, khong luu vao ban ghi de.
function examStats(examId) {
  let attemptCount = 0, pendingCount = 0, lastAttemptAt = 0;
  for (const a of db.attempts) {
    if (a.examId !== examId || a.preview) continue;
    attemptCount++;
    if (a.status !== 'running' && a.pendingEssay) pendingCount++;
    const t = a.finishedAt || a.startedAt || 0;
    if (t > lastAttemptAt) lastAttemptAt = t;
  }
  return { attemptCount, pendingCount, lastAttemptAt: lastAttemptAt || null };
}
// Payload hoc vien: bo mo ta + moc cap nhat quan ly cua de (chi giao vien moi thay).
// Giu lai createdAt: phia hoc vien can moc tao de hien nhan "MOI" cho de tao
// trong 7 ngay gan nhat (de cu khong co moc nay thi khong hien nhan).
const stripAnswers = (exam, pools, at) => {
  const { description, updatedAt, ...rest } = exam;
  let qs = exam.questions.map(q => stripQ(q, pools, at));
  if (at && Array.isArray(at.qorder) && at.qorder.length === qs.length) {
    // Chi anh xa lai khi moi cau co id rieng biet; thieu/trung id thi giu
    // nguyen thu tu da map (khong de mot cau bi nhan ban thay cac cau khac).
    const ids = qs.map(q => q.id);
    if (ids.every(Boolean) && new Set(ids).size === ids.length) {
      const byId = {}; qs.forEach(q => { byId[q.id] = q; });
      const ordered = at.qorder.map(id => byId[id]).filter(Boolean);
      if (ordered.length === qs.length) qs = ordered;
    }
  }
  return { ...rest, questions: qs };
};
// Anh xa nguoc dap an hoc vien da chon (theo thu tu HIEN THI da xao) ve thu tu
// GOC cua de truoc khi luu vao attempt: nho vay cham diem + xem lai + chi tiet
// cham bai phia server van dung nguyen mot he toa do goc, khong phai sua.
function unmapGivenAnswer(at, q, raw) {
  const om = at && at.optmaps ? at.optmaps[q.id] : null;
  if (!om) return raw;
  if (q.type === 'mc') {
    if (!Array.isArray(om) || raw === '') return raw;
    const n = Number(raw);
    return (Number.isInteger(n) && om[n] !== undefined) ? String(om[n]) : raw;
  }
  if (q.type === 'reading' || q.type === 'listening') {
    let arr; try { arr = JSON.parse(raw || '[]'); } catch (e) { return raw; }
    if (!Array.isArray(arr)) return raw;
    return JSON.stringify(arr.map((el, j) => {
      const m = om[j];
      if (!Array.isArray(m) || el === null || el === undefined || el === '') return el;
      const n = Number(el);
      return (Number.isInteger(n) && m[n] !== undefined) ? String(m[n]) : el;
    }));
  }
  return raw;
}
const publicAttempt = at => { const { ...rest } = at; return rest; };
// Ban RUT GON cua bai lam cho DANH SACH Ket qua / man Thanh tich: chi giu cac
// truong danh sach can (ten, de, trang thai, diem, thoi gian, co cho cham tay,
// huy hieu vi pham). Truoc day /api/results tra NGUYEN object bai lam (answers +
// perQ + pools + optmaps cua MOI bai) nen payload phinh theo tong dung luong
// dap an (do thuc te: 2,7 MB o 240 bai) va moi lan mo tab Ket qua phai tai lai
// toan bo -> chuyen tab cham ro ret so voi cac tab ve ngay tu bo nho. Chi tiet
// cham bai tai rieng tung bai qua GET /api/results/:id (ban day du publicAttempt).
const slimAttempt = at => ({ id: at.id, examId: at.examId, email: at.email, name: at.name, status: at.status, score: at.score, maxScore: at.maxScore, pendingEssay: !!at.pendingEssay, startedAt: at.startedAt, finishedAt: at.finishedAt || null, finishReason: at.finishReason || null, multiScreen: !!at.multiScreen, paused: !!at.paused, pausedMs: at.pausedMs || 0, pauseCount: at.pauseCount || 0, violations: Array.isArray(at.violations) ? at.violations : [] });
// Chu ky trang thai bai lam cua RIENG mot hoc vien (tinh tu du lieu co san trong
// bo nho, khong them truy van): gom trang thai + diem + co cho cham tay + diem
// cac cau cham tay cua tung bai. Doi la phia client biet bai cua hoc vien vua bi
// giao vien cham xong / sua diem / xoa de tu lam moi ngay, ke ca khi dang mo man
// xem lai (luong dataRev toan cuc bi hoan o man do). Bo qua bai xem thu.
function mineSig(email) {
  const parts = [];
  for (const a of db.attempts) {
    if (a.email !== email || a.preview) continue;
    parts.push(a.id + ':' + a.status + ':' + (a.score || 0) + '/' + (a.maxScore || 0) + ':' + (a.pendingEssay ? 1 : 0) + ':' + JSON.stringify(a.essayScores || {}));
  }
  parts.sort();
  let h = 5381; const s = parts.join('|');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return 'm' + (h >>> 0).toString(36) + '.' + parts.length;
}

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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.pptx': 'application/octet-stream', '.ppt': 'application/octet-stream', '.odp': 'application/octet-stream' };
function serveFile(req, res, file, opts) {
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  const extra = {};
  if (opts && opts.inlineName) {
    // Phat de XEM TRONG TRANG (tai lieu doc quyen): inline + no-store, khong de trinh duyet luu ban sao.
    const fn = String(opts.inlineName);
    const ascii = fn.replace(/[^\x20-\x7E]/g, '').replace(/"/g, '') || 'file';
    extra['Content-Disposition'] = 'inline; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(fn);
    extra['Cache-Control'] = 'no-store';
  }
  if (opts && opts.attachmentName) {
    // Phat de TAI VE (route /api/materials/:id/download): attachment + ten file goc,
    // trinh duyet tai xuong ngay ke ca dinh dang thuong bi mo inline (PDF, anh...).
    const fn = String(opts.attachmentName);
    const ascii = fn.replace(/[^\x20-\x7E]/g, '').replace(/"/g, '') || 'file';
    extra['Content-Disposition'] = 'attachment; filename="' + ascii + '"; filename*=UTF-8\'' + encodeURIComponent(fn);
  }
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1]) : 0;
      const end = m[2] ? parseInt(m[2]) : stat.size - 1;
      res.writeHead(206, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, ...extra });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
  }
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', ...extra });
  fs.createReadStream(file).pipe(res);
}

// ---------- Nhap de kiem tra tu file (.txt / .docx / .pdf) ----------
// Giao vien tai file de co san len; server trich van ban + phan tich theo QUY UOC MAU
// (xem public/mau-de-thi.txt) roi tra ve BAN NHAP cau hoi dung cau truc noi bo de client
// dien vao trinh soan. Giao vien xem lai/sua roi moi bam Luu — server KHONG tu luu de.
// Chi dung module co san cua Node (zlib), khong them thu vien ngoai.
const PDF_NO_TEXT_MSG = 'File PDF này không có lớp chữ để đọc (có thể là bản scan/ảnh chụp). Hãy mở file bằng Word hoặc Google Docs rồi lưu lại thành .docx, dùng file .txt theo mẫu, hoặc chạy file qua một công cụ OCR (nhận dạng chữ từ ảnh) rồi nhập lại file kết quả.';
const DOCX_BAD_MSG = 'File .docx bị hỏng hoặc không đúng định dạng Word. Hãy mở file bằng Word hoặc Google Docs rồi lưu lại thành .docx.';

// Doc zip toi thieu: doc central directory, tra Map(ten file -> Buffer da giai nen).
function zipEntries(buf) {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('zip');
  let eocd = -1;
  const minPos = Math.max(0, buf.length - 22 - 65536);
  for (let i = buf.length - 22; i >= minPos; i--) { if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('zip');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let n = 0; n < count; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    if (localOff + 30 <= buf.length && buf.readUInt32LE(localOff) === 0x04034b50) {
      const lnLen = buf.readUInt16LE(localOff + 26);
      const leLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lnLen + leLen;
      const raw = buf.slice(dataStart, dataStart + csize);
      try { if (method === 0) out.set(name, Buffer.from(raw)); else if (method === 8) out.set(name, zlib.inflateRawSync(raw)); } catch (e) {}
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
function xmlUnescape(s) {
  return s.replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch (e) { return ''; } })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
// .docx -> van ban tho: moi doan w:p la mot dong, w:t la chu, w:tab la khoang, w:br la ngat dong.
function docxXmlToText(xml) {
  return xmlUnescape(xml
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, ''));
}
function docxToText(buf) {
  const entries = zipEntries(buf);
  const doc = entries.get('word/document.xml');
  if (!doc) throw new Error('docx');
  return docxXmlToText(doc.toString('utf8'));
}
// Ban trich docx CO trich hinh: moi hinh trong tai lieu duoc luu vao uploads
// qua callback saveImage(data, ext) -> ten file da luu, va chen mot dong danh
// dau "[[IMG:ten-file]]" vao dung vi tri cua hinh trong van ban, de bo nhan
// dang gan hinh vao cau hoi tuong ung. Hinh nao khong doc duoc thi bo qua
// (giu hanh vi trich chu nhu cu).
function docxToTextWithImages(buf, saveImage) {
  const entries = zipEntries(buf);
  const doc = entries.get('word/document.xml');
  if (!doc) throw new Error('docx');
  let xml = doc.toString('utf8');
  const rels = new Map();
  const relDoc = entries.get('word/_rels/document.xml.rels');
  if (relDoc) {
    const relXml = relDoc.toString('utf8');
    const tagRe = /<Relationship\b[^>]*>/g;
    let tm;
    while ((tm = tagRe.exec(relXml))) {
      const idM = tm[0].match(/Id="([^"]+)"/);
      const tgM = tm[0].match(/Target="([^"]+)"/);
      if (idM && tgM) rels.set(idM[1], tgM[1]);
    }
  }
  xml = xml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, whole => {
    const bm = whole.match(/r:embed="([^"]+)"/);
    if (!bm) return '';
    const target = rels.get(bm[1]);
    if (!target) return '';
    const key = 'word/' + target.replace(/^\.\//, '').replace(/^\//, '');
    const data = entries.get(key);
    if (!data) return '';
    const ext = (target.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    let stored = '';
    try { stored = saveImage(data, ext) || ''; } catch (e) { stored = ''; }
    if (!stored) return '';
    return '<w:p><w:r><w:t>[[IMG:' + stored + ']]</w:t></w:r></w:p>';
  });
  return docxXmlToText(xml);
}

// ----- Trich van ban PDF (best-effort): giai nen stream FlateDecode, doc bang ma
// ToUnicode (CMap) de lay dung chu tieng Viet, doc cac toan tu Tj/TJ theo thu tu trang.
function pdfInflate(data) { try { return zlib.inflateSync(data); } catch (e) { try { return zlib.inflateRawSync(data); } catch (e2) { return null; } } }
function pdfParseObjects(buf) {
  const s = buf.toString('latin1');
  const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const num = parseInt(m[1], 10);
    const start = m.index + m[0].length;
    let end = s.indexOf('endobj', start);
    if (end < 0) end = s.length;
    const body = s.slice(start, end);
    let dict = body, stream = null;
    const sm = body.match(/stream(\r\n|\n|\r)/);
    if (sm) {
      const dStart = sm.index + sm[0].length;
      const dEnd = body.indexOf('endstream', dStart);
      if (dEnd >= 0) {
        let raw = body.slice(dStart, dEnd);
        if (raw.endsWith('\r\n')) raw = raw.slice(0, -2); else if (raw.endsWith('\n') || raw.endsWith('\r')) raw = raw.slice(0, -1);
        stream = Buffer.from(raw, 'latin1');
        dict = body.slice(0, sm.index);
      }
    }
    objs.set(num, { dict, stream });
  }
  return objs;
}
function pdfStreamData(o) {
  if (!o || !o.stream) return null;
  if (/FlateDecode/.test(o.dict)) return pdfInflate(o.stream);
  if (/\/Filter\b/.test(o.dict)) return null; // bo loc khac (anh DCT...) khong doc
  return o.stream;
}
function pdfHexToStr(h) { let out = ''; for (let i = 0; i + 4 <= h.length; i += 4) out += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return out; }
function pdfParseCMap(text) {
  const map = new Map();
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const pr of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))
      map.set(pr[1].toUpperCase(), pdfHexToStr(pr[2].toUpperCase()));
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    // Dang mang: <lo> <hi> [<d1> <d2> ...]
    for (const r of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g)) {
      const lo = parseInt(r[1], 16), w = r[1].length;
      [...r[3].matchAll(/<([0-9A-Fa-f]+)>/g)].forEach((d, i) => map.set((lo + i).toString(16).toUpperCase().padStart(w, '0'), pdfHexToStr(d[1].toUpperCase())));
    }
    // Dang khoang lien tiep: <lo> <hi> <dstBatDau> (bo cac dong dang mang truoc khi quet)
    const noArr = block[1].replace(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[[^\]]*\]/g, '');
    for (const r of noArr.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const lo = parseInt(r[1], 16), hi = parseInt(r[2], 16), w = r[1].length;
      if (hi < lo || hi - lo > 8192) continue;
      const dst0 = parseInt(r[3], 16);
      for (let c = lo; c <= hi; c++) map.set(c.toString(16).toUpperCase().padStart(w, '0'), String.fromCharCode(dst0 + (c - lo)));
    }
  }
  return map;
}
function pdfCmapInfo(map) {
  const cnt = {}; let best = 4, bn = 0;
  for (const k of map.keys()) { cnt[k.length] = (cnt[k.length] || 0) + 1; if (cnt[k.length] > bn) { bn = cnt[k.length]; best = k.length; } }
  return { map, keyLen: best };
}
function pdfLiteralBytes(raw) {
  const b = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const nx = raw[++i];
      if (nx === 'n') b.push(10);
      else if (nx === 'r') b.push(13);
      else if (nx === 't') b.push(9);
      else if (nx === 'b') b.push(8);
      else if (nx === 'f') b.push(12);
      else if (nx === '(' || nx === ')' || nx === '\\') b.push(nx.charCodeAt(0));
      else if (nx >= '0' && nx <= '7') { let oct = nx; while (i + 1 < raw.length && oct.length < 3 && raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i]; b.push(parseInt(oct, 8) & 0xff); }
      else if (nx === '\n') { /* noi dong */ }
      else if (nx === '\r') { if (raw[i + 1] === '\n') i++; }
      else b.push(nx.charCodeAt(0) & 0xff);
    } else b.push(ch.charCodeAt(0) & 0xff);
  }
  return Buffer.from(b);
}
function pdfDecodeBytes(bytes, cmapInfo) {
  if (cmapInfo && cmapInfo.map.size) {
    const { map, keyLen } = cmapInfo;
    const step = Math.max(1, Math.round(keyLen / 2));
    let out = ''; let i = 0;
    while (i < bytes.length) {
      let done = false;
      for (const len of (step === 2 ? [2, 1] : [1, 2])) {
        if (i + len > bytes.length) continue;
        const h = bytes.slice(i, i + len).toString('hex').toUpperCase();
        if (map.has(h)) { out += map.get(h); i += len; done = true; break; }
        // Doan cuoi ngan hon mot ma day du: thu khoa dem so 0 o truoc
        // (vd byte don 0x37 duoi CMap 2-byte -> khoa <0037>).
        if (bytes.length - i < step && h.length < keyLen) {
          const hp = '0'.repeat(keyLen - h.length) + h;
          if (map.has(hp)) { out += map.get(hp); i += len; done = true; break; }
        }
      }
      if (!done) {
        // Fallback kieu poppler: mot so file (Word/3-Heights) ghi cac cum ky
        // tu ASCII (so cau, so lieu nhu "1000") bang byte ASCII don ngay
        // duoi font CID 2-byte; CMap khong chua cac ma nay. Byte ASCII in
        // duoc thi giu nguyen, cac byte khac bo qua nhu cu.
        if (bytes[i] >= 0x20 && bytes[i] <= 0x7e) { out += String.fromCharCode(bytes[i]); i += 1; }
        else i += step;
      }
    }
    return out;
  }
  return bytes.toString('latin1');
}
// Dien giai mot content stream: theo doi font hien tai (Tf), trich chuoi cua Tj/TJ/'/",
// chen ngat dong khi T*, Td/TD co ty != 0, hoac Tm doi toa do y.
function pdfContentText(content, fontFor) {
  let out = '';
  let curCmap = null;
  let lastY = null;
  const stack = [];
  const pushLine = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const emitTok = t => {
    if (!t || t.str === undefined) return;
    if (t.hex) { const h = t.str.length % 2 ? t.str + '0' : t.str; out += pdfDecodeBytes(Buffer.from(h, 'hex'), curCmap); }
    else out += pdfDecodeBytes(pdfLiteralBytes(t.str), curCmap);
  };
  let i = 0; const n = content.length;
  while (i < n) {
    const c = content[i];
    if (c === '%') { while (i < n && content[i] !== '\n' && content[i] !== '\r') i++; continue; }
    if (c === '(') {
      let depth = 1, j = i + 1, str = '';
      while (j < n && depth > 0) {
        const ch = content[j];
        if (ch === '\\') { str += ch + (content[j + 1] || ''); j += 2; continue; }
        if (ch === '(') { depth++; str += ch; j++; continue; }
        if (ch === ')') { depth--; j++; if (depth === 0) break; str += ch; continue; }
        str += ch; j++;
      }
      stack.push({ str, hex: false }); i = j; continue;
    }
    if (c === '<' && content[i + 1] !== '<') {
      let j = content.indexOf('>', i + 1); if (j < 0) j = n;
      stack.push({ str: content.slice(i + 1, j).replace(/\s+/g, ''), hex: true }); i = Math.min(j + 1, n); continue;
    }
    if (c === '<') { i += 2; continue; }
    if (c === '>') { i += (content[i + 1] === '>' ? 2 : 1); continue; }
    if (c === '[') { stack.push({ arrStart: true }); i++; continue; }
    if (c === ']') { const arr = []; while (stack.length && !stack[stack.length - 1].arrStart) arr.unshift(stack.pop()); if (stack.length) stack.pop(); stack.push({ arr }); i++; continue; }
    if (c === '/') { let j = i + 1; while (j < n && !/[\s<>\[\]()\/%]/.test(content[j])) j++; stack.push({ name: content.slice(i + 1, j) }); i = j; continue; }
    if (/\s/.test(c)) { i++; continue; }
    let j = i; while (j < n && !/[\s<>\[\]()\/%]/.test(content[j])) j++;
    if (j === i) { i++; continue; }
    const tok = content.slice(i, j); i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) { stack.push({ num: parseFloat(tok) }); continue; }
    if (tok === 'Tf') { stack.pop(); const f = stack.pop(); if (f && f.name) { const cm = fontFor(f.name); if (cm !== undefined) curCmap = cm; } }
    else if (tok === 'Tj') { const s = stack.pop(); emitTok(s); stack.length = 0; }
    else if (tok === 'TJ') { const a = stack.pop(); if (a && a.arr) for (const el of a.arr) emitTok(el); stack.length = 0; }
    else if (tok === "'") { const s = stack.pop(); pushLine(); emitTok(s); stack.length = 0; }
    else if (tok === '"') { const s = stack.pop(); stack.pop(); stack.pop(); pushLine(); emitTok(s); stack.length = 0; }
    else if (tok === 'T*') { pushLine(); stack.length = 0; }
    else if (tok === 'Td' || tok === 'TD') { const ty = stack.pop(); stack.pop(); if (ty && ty.num) pushLine(); stack.length = 0; }
    else if (tok === 'Tm') { const fy = stack.pop(); stack.pop(); stack.pop(); stack.pop(); stack.pop(); stack.pop(); const y = fy && fy.num; if (y != null) { if (lastY != null && Math.abs(y - lastY) > 1) pushLine(); lastY = y; } stack.length = 0; }
    else stack.length = 0;
  }
  return out;
}
// Trich map ten font -> so object font tu dict cua mot nut (trang hoac nut
// Pages): /Resources co the nam ngay trong dict, hoac la mot object rieng;
// /Font ben trong Resources cung co the la dict inline hoac object rieng.
function pdfFontMapOf(dictText, objs) {
  let resText = dictText;
  const rm = dictText.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
  if (rm) { const ro = objs.get(parseInt(rm[1], 10)); if (ro) resText = ro.dict; }
  let fontText = null;
  const fi = resText.match(/\/Font\s*<<([\s\S]*?)>>/);
  if (fi) fontText = fi[1];
  else {
    const fr = resText.match(/\/Font\s+(\d+)\s+\d+\s+R/);
    if (fr) { const fo = objs.get(parseInt(fr[1], 10)); if (fo) fontText = fo.dict; }
  }
  const map = new Map();
  if (fontText) for (const e of fontText.matchAll(/\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g)) map.set(e[1], parseInt(e[2], 10));
  return map;
}
// Duyet cay trang: tra ve [{ num, fonts }] — fonts la map ten font HIEU LUC
// cho trang do (ke thua tu cac nut Pages cha, nut con ghi de). PDF ghep tu
// nhieu file nguon (vd de thi merge) tai dung cac ten F1, F2... cho NHUNG
// font khac nhau o moi phan; map toan cuc theo ten se lam cac trang o phan
// sau giai ma bang CMap cua phan truoc -> chu rac. Vi vay phai pham vi theo
// cay trang.
function pdfPageOrder(objs) {
  const isPage = d => /\/Type\s*\/Page(?![a-zA-Z])/.test(d);
  let root = null;
  for (const [, o] of objs) if (/\/Type\s*\/Catalog/.test(o.dict)) { const m = o.dict.match(/\/Pages\s+(\d+)\s+\d+\s+R/); if (m) { root = parseInt(m[1], 10); break; } }
  const pages = [];
  const walk = (num, inherited) => {
    const o = objs.get(num); if (!o) return;
    const own = pdfFontMapOf(o.dict, objs);
    const fonts = new Map(inherited);
    for (const [k, v] of own) fonts.set(k, v);
    if (isPage(o.dict)) { pages.push({ num, fonts }); return; }
    const kids = o.dict.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kids) for (const r of kids[1].matchAll(/(\d+)\s+\d+\s+R/g)) walk(parseInt(r[1], 10), fonts);
  };
  if (root != null) walk(root, new Map());
  if (!pages.length) [...objs.keys()].sort((a, b) => a - b).forEach(num => { if (isPage(objs.get(num).dict)) pages.push({ num, fonts: pdfFontMapOf(objs.get(num).dict, objs) }); });
  return pages;
}
function pdfToText(buf) {
  if (buf.length < 5 || buf.toString('latin1', 0, 5) !== '%PDF-') throw new Error('notpdf');
  const objs = pdfParseObjects(buf);
  const cmapByObj = new Map();
  for (const [num, o] of objs) {
    const data = pdfStreamData(o);
    if (data) { const t = data.toString('latin1'); if (/beginbf(char|range)/.test(t)) cmapByObj.set(num, pdfCmapInfo(pdfParseCMap(t))); }
  }
  const fontCmap = new Map(); // so object font -> cmapInfo | null
  for (const [num, o] of objs) {
    const m = o.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (m) fontCmap.set(num, cmapByObj.get(parseInt(m[1], 10)) || null);
  }
  let out = '';
  for (const pg of pdfPageOrder(objs)) {
    const o = objs.get(pg.num); if (!o) continue;
    const fontFor = name => { const fn = pg.fonts.get(name); return fn != null && fontCmap.has(fn) ? fontCmap.get(fn) : null; };
    let refs = [];
    const arr = o.dict.match(/\/Contents\s*\[([^\]]*)\]/);
    if (arr) refs = [...arr[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(x => parseInt(x[1], 10));
    else { const one = o.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/); if (one) refs = [parseInt(one[1], 10)]; }
    for (const r of refs) {
      const data = pdfStreamData(objs.get(r));
      if (data) out += pdfContentText(data.toString('latin1'), fontFor) + '\n';
    }
  }
  return out;
}
function extractExamText(buf, ext) {
  if (ext === 'txt') return buf.toString('utf8').replace(/^\uFEFF/, '');
  if (ext === 'docx') {
    if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error(DOCX_BAD_MSG);
    try { return docxToText(buf); } catch (e) { throw new Error(DOCX_BAD_MSG); }
  }
  // pdf
  if (buf.length < 5 || buf.toString('latin1', 0, 5) !== '%PDF-') throw new Error('File .pdf bị hỏng hoặc không đúng định dạng PDF.');
  let t = '';
  try { t = pdfToText(buf); } catch (e) { t = ''; }
  // PDF ma lop chu khong co tieng Trung that (vd de chinh thuc ve bang glyph khong
  // anh xa duoc chu) thi trich ra toan so/chu cai roi rac: coi nhu ban scan, bao
  // than thien thay vi sinh cau rac. File de that cua lop luon co rat nhieu chu Han.
  const cjkCount = (t.match(/[\u3400-\u9fff]/g) || []).length;
  if (cjkCount < 30) throw new Error(PDF_NO_TEXT_MSG);
  if (t.replace(/\s+/g, '').length < 20) throw new Error(PDF_NO_TEXT_MSG);
  return t;
}

// ----- Bo phan tich quy uoc mau (dung chung cho ca 3 dinh dang sau khi co van ban tho) -----
// Tra ve { questions, skipped, warnings, total }: questions la ban nhap dung cau truc noi bo;
// skipped la cac khoi khong nhan dang duoc (khong nuot mat); warnings la cau da nhap duoc
// nhung giao vien can kiem tra lai (vd thieu dong dap an).
function parseExamTextCore(text) {
  const questions = [], skipped = [], warnings = [];
  const Q_START1 = /^\s*câu\s*(\d{1,3})\s*[:.\)]\s*(.*)$/i;
  const Q_START2 = /^\s*(\d{1,3})\s*[\.\)]\s*(.*)$/;
  const Q_START2B = /^\s*(\d{1,3})\s*[\.\)]\s*$/;
  const ANS_RE = /^\s*(?:đáp\s*án(?:\s*đúng)?|answer)\s*[:：]\s*(.+?)\s*$/i;
  const OPT_MARK = /(^|\s)([A-F])\s*[\.\):：]\s*/g;
  const trunc = (s, n2) => { s = String(s || ''); return s.length > (n2 || 80) ? s.slice(0, (n2 || 80)) + '…' : s; };
  // ----- cac dinh dang bo sung cho de HSK tron nhieu phan -----
  const PART_RE = /^第[一二三四五六七八九十\d]+部分\s*[:：]?|^第?\s*\d{1,3}\s*部分\s*[:：]?|^[一二三四五六七八九十]+\s*[、．.]\s*\S{1,12}$/;
  const SECT_RE = /^第[一二三四五六七八九十\d]+[题題]\s*[：:]/;
  const RANGE_RE = /^第?\s*\d{1,3}\s*[-–—~～]\s*\d{1,3}\s*[题題]\s*[：:]?/;
  const EXAMPLE_RE = /^例如\s*[:：]?/;
  const ORDER_RE = /^（\s*(\d{1,3})\s*）\s*(.*)$/;
  const BARE_NUM_RE = /^\d{1,3}$/;
  // Ngu canh phan hien tai (dat lai o moi tieu de phan): picture = cau chon hinh
  // (lua chon la hinh anh dung chung); wordbankFill = phan chon tu dien vao cho trong,
  // dong chu ngay sau tieu de la ngan hang tu.
  const ctx = { picture: false, wordbankFill: false, bankDisplay: null, listening: false };
  let bareNoAns = 0;   // so cau chi co lua chon, chua co noi dung + dap an (de nghe HSK)
  let tempAnsCount = 0; // so cau trac nghiem phai de TAM dap an A vi file khong in dap an
  let unclearCount = 0; // so cau khong ro kieu -> de tam tu luan
  // Tach cac lua chon lien tiep A, B, C... trong mot dong (ke ca nhieu lua chon cung dong).
  function splitOptionLine(line, startIdx) {
    const marks = [];
    OPT_MARK.lastIndex = 0;
    let mm;
    while ((mm = OPT_MARK.exec(line))) {
      const li = mm[2].charCodeAt(0) - 65;
      if (li === startIdx + marks.length) marks.push({ markerStart: mm.index + mm[1].length, textStart: mm.index + mm[0].length });
      else if (li > startIdx + marks.length) break;
      if (marks.length >= 6 - startIdx) break;
    }
    if (!marks.length) return null;
    const opts = marks.map((mk, i2) => line.slice(mk.textStart, i2 + 1 < marks.length ? marks[i2 + 1].markerStart : line.length).trim());
    return { firstAt: marks[0].markerStart, opts };
  }
  // Bien the DINH LIEN: cac moc "A." "B." khong co khoang trang phia truoc
  // (vd dong lua chon cua de HSK: "A.xièxièB.xièxieC.xièxiēD.xièxié").
  // Chi nhan khi tim duoc tu 2 moc dung thu tu lien tiep tro len.
  function splitOptionsTight(line, startIdx) {
    const re = /([A-F])[\.\):：]\s*/g;
    let mm, first = null;
    while ((mm = re.exec(line))) {
      if (mm[1].charCodeAt(0) - 65 === startIdx) { first = mm; break; }
    }
    if (!first) return null;
    const marks = [{ markerStart: first.index, textStart: first.index + first[0].length }];
    while ((mm = re.exec(line))) {
      const li = mm[1].charCodeAt(0) - 65;
      if (li === startIdx + marks.length) marks.push({ markerStart: mm.index, textStart: mm.index + mm[0].length });
      if (marks.length >= 6 - startIdx) break;
    }
    if (marks.length < 2) return null;
    const opts = marks.map((mk, i2) => line.slice(mk.textStart, i2 + 1 < marks.length ? marks[i2 + 1].markerStart : line.length).trim());
    if (opts.some(o => !o || o.length > 100)) return null;
    return { firstAt: first.index, opts };
  }
  // Bien the CHU CAI TRON (de nghe HSK in tren giay): "A 太贵了 B 不放糖 C 只要果汁" —
  // moc chi la chu cai + khoang trang, khong dau cau. Chi nhan khi dong BAT DAU bang
  // moc dung thu tu va tach duoc du cac doan lien tiep (dong bat dau cau phai >= 2 doan).
  function splitBareOptions(line, startIdx) {
    const re = /(^|\s)([A-D])(?=\s)/g;
    const marks = [];
    let mm;
    while ((mm = re.exec(line))) {
      const li = mm[2].charCodeAt(0) - 65;
      if (li === startIdx + marks.length) marks.push({ markerStart: mm.index + mm[1].length, textStart: mm.index + mm[0].length + 1 });
      else if (li > startIdx + marks.length) break;
      if (marks.length >= 4 - startIdx) break;
    }
    if (!marks.length || marks[0].markerStart !== 0) return null;
    if (startIdx === 0 && marks.length < 2) return null;
    const opts = marks.map((mk, i2) => line.slice(mk.textStart, i2 + 1 < marks.length ? marks[i2 + 1].markerStart : line.length).trim());
    if (opts.some(o => !o)) return null;
    return { firstAt: 0, opts };
  }
  // Tach tu tieng Trung dinh lien (bo trich PDF lam mat khoang trang giua cac tu,
  // vd cum tu sap xep "玛丽多少住号楼" hay dong ngan hang tu). Tham lam theo tu dai
  // nhat trong tu dien tieng Trung pho thong muc HSK1-2; ky tu nao khong co tu ghep
  // thi dung mot minh. Chi dung cho cum sap xep (N) va dong ngan hang tu.
  const CJK_WORDS = new Set(('玛丽 多少 号楼 西瓜 便宜 这些 那些 爸爸 汽车 还是 我们 公司 员工 都是 外国 你们 老师 学校 工作 经理 中药 号码 哪儿 介绍 黑的 白的 红的 大的 小的 你的 我的 他的 她的 他们 她们 学生 朋友 中国 北京 上海 汉语 英语 苹果 香蕉 葡萄 草莓 橘子 橙子 桃子 医生 护士 警察 司机 工人 经理 老板 同学 同事 先生 小姐 太太 医院 商店 超市 饭店 宾馆 机场 车站 电影 银行 公园 图书馆 教室 办公室 厨房 房间 房子 火车 飞机 自行车 出租车 公共汽车 地铁 电话 电脑 电视 手机 手表 眼镜 衣服 裤子 鞋子 帽子 书包 课本 词典 报纸 杂志 地图 照片 门票 护照 钱包 钥匙 雨伞 水杯 米饭 面条 包子 饺子 蛋糕 面包 牛奶 咖啡 果汁 啤酒 今天 明天 昨天 上午 中午 下午 晚上 早上 现在 时间 星期 小时 天气 下雨 下雪 高兴 快乐 有意思 没关系 对不起 不客气 再见 请问 您好 名字 什么 哪国 介绍 一下 认识 非常 一共 一起 一样 一定 可能 大概 应该 已经 刚才 正在 以后 以前 每天 常常 有时 很少 从不 一直 颜色 红色 黄色 蓝色 绿色 黑色 白色 漂亮 干净 安静 热闹 附近 中间 旁边 对面 上面 下面 里面 外面 前面 后面 左边 右边 哥哥 姐姐 弟弟 妹妹 儿子 女儿 家人 朋友们 老师们 学生们 学习 睡觉 起床 吃饭 上班 下班 上课 下课 回家 出去 进来 上去 下去 唱歌 跳舞 游泳 打球 看书 听音乐 看电视 做饭 买东西 喜欢 可以 应该 必须 知道 觉得 希望 问题 意思 事情 地方 朋友 东西 颜色 声音 味道 问题 答案 问题').split(' '));
  function segmentCJK(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      let found = '';
      for (let len = Math.min(4, s.length - i); len >= 2; len--) {
        const w = s.slice(i, i + len);
        if (CJK_WORDS.has(w)) { found = w; break; }
      }
      if (found) { out.push(found); i += found.length; } else { out.push(s[i]); i += 1; }
    }
    return out;
  }
  // Chap nhan ket qua tach tu khi du tu ghep (khong toan ky tu don le).
  function segAcceptable(seg) {
    if (!seg || seg.length < 2) return false;
    const singles = seg.filter(w => w.length === 1).length;
    return singles <= Math.ceil(seg.length / 2);
  }
  function feedContentLine(cur, line) {
    let parts = splitOptionLine(line, cur.options.length);
    if (!parts || parts.opts.length < 2) {
      const tight = splitOptionsTight(line, cur.options.length);
      if (tight && (!parts || tight.opts.length > parts.opts.length)) parts = tight;
    }
    if (!parts) parts = splitBareOptions(line, cur.options.length);
    if (parts) {
      if (parts.firstAt > 0) {
        const lead = line.slice(0, parts.firstAt).trim();
        if (lead) {
          if (cur.options.length) cur.options[cur.options.length - 1] = (cur.options[cur.options.length - 1] + ' ' + lead).trim();
          else cur.stem.push(lead);
        }
      }
      for (const o of parts.opts) cur.options.push(o);
      return;
    }
    if (cur.answerRaw != null) { warnings.push('Câu ' + cur.no + ': dòng thừa sau đáp án đã bỏ qua: "' + trunc(line, 60) + '"'); return; }
    if (cur.options.length) { cur.options[cur.options.length - 1] = (cur.options[cur.options.length - 1] + ' ' + line).trim(); return; }
    cur.stem.push(line);
  }
  function finalizeBlock(b) {
    const label = 'Câu ' + b.no;
    // Cum sap xep tu (danh so (N)): cac tu tach theo khoang trang; token tieng Trung
    // dinh lien dai thi thu tach bang tu dien. Du 2 tu tro len moi la cau sap xep.
    if (b.orderRaw !== undefined) {
      let toks = String(b.orderRaw || '').split(/\s+/).map(s => s.trim()).filter(Boolean);
      const expanded = [];
      for (const tk of toks) {
        if (/^[\u4e00-\u9fff]{4,}$/.test(tk)) {
          const seg = segmentCJK(tk);
          if (segAcceptable(seg)) { expanded.push(...seg); continue; }
        }
        expanded.push(tk);
      }
      toks = expanded;
      if (toks.length >= 2) {
        return { q: { id: uid(), type: 'order-words', sourceNo: b.no, text: '', points: 1, options: [], answer: JSON.stringify(toks), words: toks, sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs: [] } };
      }
      b.stem = [String(b.orderRaw || '').trim()].filter(Boolean);
      delete b.orderRaw;
    }
    let stem = b.stem.join(' ').replace(/\s+/g, ' ').trim();
    // Day cham dai (…… U+2026 lap lai, hoac day dau cham ASCII) = MOT cho trong.
    stem = stem.replace(/…{2,}|\.{3,}/g, '……');
    let points = 1;
    const pm = stem.match(/\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\)/i);
    if (pm) { points = parseFloat(pm[1].replace(',', '.')) || 1; stem = (stem.slice(0, pm.index) + ' ' + stem.slice(pm.index + pm[0].length)).replace(/\s+/g, ' ').trim(); }
    let essayMark = false;
    if (/\[tự\s*luận\]/i.test(stem)) { essayMark = true; stem = stem.replace(/\[tự\s*luận\]/gi, '').replace(/\s+/g, ' ').trim(); }
    const base = { id: uid(), type: 'essay', sourceNo: b.no, text: stem, points, options: [], answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs: [] };
    const ans = b.answerRaw != null ? String(b.answerRaw).trim() : null;
    const hasBlank = /___|…/.test(stem);
    // Phan CHON HINH: lua chon la hinh anh (khong co chu) -> khong tu dien duoc,
    // bo qua kem ly do ro rang de giao vien tao tay va them hinh trong trinh soan.
    // Cau co HINH o de: hoac gan hinh trich tu file docx (b.imgs), hoac nam
    // trong phan co hinh (tieu de phan chua 图片/看图 - hinh chua co san,
    // giao vien tai hinh trong trinh soan). Co lua chon chu -> pic-mc;
    // khong co lua chon chu nhung co phat bieu hoac dap an dung/sai -> pic-tf.
    const img0 = (b.imgs && b.imgs.length) ? b.imgs[0] : '';
    if (img0 || b.pic) {
      const picWarn = [];
      if ((b.imgs || []).length > 1) picWarn.push(label + ': có ' + b.imgs.length + ' hình trong một câu — chỉ gắn hình đầu tiên, hãy kiểm tra lại');
      if (!img0) picWarn.push(label + ': câu thuộc phần có hình ở đề — hãy tải hình cho câu trong trình soạn');
      if (b.options.length >= 2 && b.options.length <= 6) {
        const q = { ...base, type: 'pic-mc', options: b.options.slice(), imageStored: img0, audioText: '', listen: false };
        if (b.options.some(o => !o)) picWarn.push(label + ': có lựa chọn đang trống — hãy điền trong trình soạn');
        if (ans != null && /^[A-Fa-f]$/.test(ans)) {
          const ai = ans.toUpperCase().charCodeAt(0) - 65;
          if (ai < b.options.length) q.answer = String(ai); else { q.answer = '0'; tempAnsCount++; picWarn.push(label + ': đáp án "' + ans.toUpperCase() + '" nằm ngoài số lựa chọn — đã để tạm A, hãy kiểm tra lại'); }
        } else { q.answer = '0'; tempAnsCount++; picWarn.push(label + ': chưa thấy đáp án trong file — đã để tạm đáp án A, hãy chọn lại đáp án đúng'); }
        for (const w of picWarn) warnings.push(w);
        return { q };
      }
      if (b.options.length > 6) return { skip: label + ': có ' + b.options.length + ' lựa chọn — trình soạn chỉ hỗ trợ tối đa 6 lựa chọn, hãy nhập tay câu này' };
      // Khong noi dung, khong dap an: khong du dau hieu nhan dang (co the la
      // cau nghe chon hinh ma lua chon la hinh) -> giu cach bao bo qua nhu cu.
      if (!stem && ans == null) return { skip: label + ': câu chọn hình — lựa chọn là hình ảnh, hãy tạo tay trong trình soạn và thêm hình' };
      const q = { ...base, type: 'pic-tf', imageStored: img0, listen: !!b.lis, options: [] };
      const lowA = ans != null ? ans.toLowerCase().replace(/[.。]$/, '') : null;
      if (ans != null && /^[A-Fa-f]$/.test(ans)) {
        const ai = ans.toUpperCase().charCodeAt(0) - 65;
        if (ai === 0) q.answer = 'true';
        else if (ai === 1) q.answer = 'false';
        else { q.answer = 'true'; tempAnsCount++; picWarn.push(label + ': đáp án chữ "' + ans.toUpperCase() + '" không ánh xạ được sang Đúng/Sai (A=Đúng, B=Sai) — đã để tạm Đúng, hãy kiểm tra lại'); }
      } else if (lowA != null && /^(对|√|✓|đúng|true|t)$/.test(lowA)) q.answer = 'true';
      else if (lowA != null && /^(错|×|✗|sai|false|f)$/.test(lowA)) q.answer = 'false';
      else { q.answer = 'true'; tempAnsCount++; picWarn.push(label + ': chưa thấy đáp án Đúng/Sai trong file — đã để tạm Đúng, hãy kiểm tra lại'); }
      for (const w of picWarn) warnings.push(w);
      return { q };
    }
    if (!stem) {
      // Muc chi co so thu tu + lua chon (de nghe HSK): giu dang trac nghiem,
      // noi dung de trong, dap an CHUA DAT — giao vien tu dien dap an trong trinh soan.
      if (b.options.length >= 2 && b.options.length <= 6) {
        const q = { ...base, type: 'mc', options: b.options.slice() };
        if (b.options.some(o => !o)) warnings.push(label + ': có lựa chọn đang trống — hãy điền trong trình soạn');
        if (ans != null && /^[A-Fa-f]$/.test(ans)) {
          const ai = ans.toUpperCase().charCodeAt(0) - 65;
          if (ai < b.options.length) q.answer = String(ai); else { q.answer = ''; bareNoAns++; tempAnsCount++; }
        } else { q.answer = ''; bareNoAns++; tempAnsCount++; }
        return { q };
      }
      if (b.options.length > 6) return { skip: label + ': có ' + b.options.length + ' lựa chọn — trình soạn chỉ hỗ trợ tối đa 6 lựa chọn, hãy nhập tay câu này' };
      return { skip: label + ': không có nội dung câu hỏi' };
    }
    if (b.options.length >= 2) {
      if (b.options.length > 6) return { skip: label + ': có ' + b.options.length + ' lựa chọn — trình soạn chỉ hỗ trợ tối đa 6 lựa chọn, hãy nhập tay câu này' };
      // Dang DIEN TU VAO DOAN (选词填空) viet theo dong: than co >= 2 cho
      // trong va MOI lua chon la mot NHOM TU — tach theo khoang trang duoc
      // dung so tu bang so cho trong (tu thu i cua nhom la ung vien cho cho
      // trong thu i). Khop chat -> chuyen thanh passage-word: chuyen vi cac
      // nhom thanh bo lua chon RIENG tung cho trong; khoa mot chu cai cua ca
      // cau ap cho moi cho trong (chi so nhom dung). Khong khop -> mc nhu cu.
      const pwStem = stem.replace(/……/g, '___');
      const pwNB = (pwStem.match(/___/g) || []).length;
      if (pwNB >= 2) {
        const pwToks = b.options.map(o => String(o).split(/\s+/).map(x => x.trim()).filter(Boolean));
        if (pwToks.every(tk => tk.length === pwNB)) {
          const li = (ans != null && /^[A-Fa-f]$/.test(ans)) ? ans.toUpperCase().charCodeAt(0) - 65 : -1;
          const wq = { ...base, type: 'passage-word', text: pwStem, options: [] };
          wq.blanks = [];
          for (let bi = 0; bi < pwNB; bi++) wq.blanks.push({ options: pwToks.map(tk => tk[bi]), answer: String(li >= 0 && li < b.options.length ? li : 0), points: 1 });
          wq.points = pwNB;
          if (li < 0 || li >= b.options.length) { tempAnsCount++; warnings.push(label + ': câu điền từ vào đoạn chưa có đáp án trong file — đã để tạm đáp án A cho mỗi chỗ trống, hãy chọn lại đáp án đúng trong trình soạn'); }
          return { q: wq };
        }
      }
      const q = { ...base, type: 'mc', options: b.options.slice() };
      if (b.options.some(o => !o)) warnings.push(label + ': có lựa chọn đang trống — hãy điền trong trình soạn');
      if (ans != null && /^[A-Fa-f]$/.test(ans)) {
        const ai = ans.toUpperCase().charCodeAt(0) - 65;
        if (ai < b.options.length) q.answer = String(ai);
        else { q.answer = '0'; tempAnsCount++; warnings.push(label + ': đáp án "' + ans.toUpperCase() + '" nằm ngoài số lựa chọn — đã để tạm A, hãy kiểm tra lại'); }
      } else if (ans) {
        q.answer = '0'; tempAnsCount++; warnings.push(label + ': dòng đáp án "' + trunc(ans, 40) + '" không phải chữ cái lựa chọn — đã để tạm A, hãy kiểm tra lại');
      } else {
        q.answer = '0'; tempAnsCount++; warnings.push(label + ': chưa thấy dòng "Đáp án:" — đã để tạm đáp án A, hãy chọn lại đáp án đúng');
      }
      return { q };
    }
    if (b.options.length === 1) return { skip: label + ': chỉ nhận dạng được 1 lựa chọn — không rõ dạng câu, hãy nhập tay' };
    if (essayMark) return { q: { ...base, type: 'essay' } };
    if (ans) {
      const low = ans.toLowerCase().replace(/[.。]$/, '');
      if (/^(đúng|true|đ|对)$/.test(low)) return { q: { ...base, type: 'tf', answer: 'true' } };
      if (/^(sai|false|s|错)$/.test(low)) return { q: { ...base, type: 'tf', answer: 'false' } };
      if (!hasBlank) warnings.push(label + ': chưa thấy chỗ trống (___ / …) trong câu điền từ — hãy kiểm tra lại vị trí cần điền');
      const fq = { ...base, type: 'fill', answer: ans };
      if (b.bankDisplay) fq.text = stem + ' (Chọn từ: ' + b.bankDisplay + ')';
      return { q: fq };
    }
    if (hasBlank) {
      warnings.push(label + ': câu điền từ chưa có dòng "Đáp án:" — hãy nhập đáp án trong trình soạn');
      const fq = { ...base, type: 'fill', answer: '' };
      if (b.bankDisplay) fq.text = stem + ' (Chọn từ: ' + b.bankDisplay + ')';
      return { q: fq };
    }
    // Co so thu tu + noi dung nhung khong lua chon, khong cho trong, khong dap an:
    // khong doan kieu — nhap tam dang tu luan va dem vao canh bao tong.
    unclearCount++;
    return { q: { ...base, type: 'essay' } };
  }
  let cur = null;
  let pendingImgs = [];
  const preamble = [];
  const exampleLines = [];
  let inExample = false;
  let bareBuf = [];
  const flush = () => { if (!cur) return; const r = finalizeBlock(cur); if (r.q) questions.push(r.q); else skipped.push(r.skip); cur = null; };
  // Cac dong chi co dung so thu tu (khong dau cau) khi chua co cau nao mo: gom lai,
  // neu tao thanh day lien tiep tu 3 so tro len thi do la cac cau nghe/chon hinh
  // (tren giay chi in so, lua chon la hinh) -> ghi vao skipped kem ly do; so le roi
  // rac (so trang, thong tin lop...) tra ve phan mo dau nhu cu.
  function resolveBare() {
    if (!bareBuf.length) return;
    let i = 0;
    while (i < bareBuf.length) {
      let j = i;
      while (j + 1 < bareBuf.length && bareBuf[j + 1] === bareBuf[j] + 1) j++;
      if (j - i + 1 >= 3) skipped.push((j - i + 1) + ' câu chỉ có số thứ tự (' + bareBuf[i] + '–' + bareBuf[j] + '), không có nội dung và lựa chọn chữ — thường là câu nghe/chọn hình, hãy tạo tay trong trình soạn (thêm hình hoặc file nghe nếu cần)');
      else for (let k = i; k <= j; k++) preamble.push(String(bareBuf[k]));
      i = j + 1;
    }
    bareBuf = [];
  }
  for (const rawLine of text.split('\n')) {
    let line = rawLine.replace(/\t/g, ' ').trim();
    if (!line) continue;
    // Dong danh dau hinh trich tu docx: gan hinh vao cau dang mo (hoac cau
    // sap mo neu hinh dung truoc so cau); phan chu con lai di tiep nhu cu.
    if (line.includes('[[IMG:')) {
      const found = [];
      line = line.replace(/\[\[IMG:([^\]]+)\]\]/g, (mm, nm) => { found.push(nm); return ' '; }).replace(/\s+/g, ' ').trim();
      if (found.length) { if (cur) cur.imgs.push(...found); else pendingImgs.push(...found); }
      if (!line) continue;
    }
    const bareLine = !cur && BARE_NUM_RE.test(line);
    if (!bareLine && bareBuf.length) resolveBare();
    if (bareLine) { bareBuf.push(parseInt(line, 10)); continue; }
    // Tieu de phan lon / tieu de muc: dong vai tro ngu canh + ghi vao skipped, khong
    // de dinh vao noi dung cau dang mo.
    if (PART_RE.test(line)) {
      flush(); inExample = false;
      ctx.picture = /图片|圖片|看图|看圖|图像/.test(line); ctx.listening = /听力|聽力/.test(line); ctx.wordbankFill = false; ctx.bankDisplay = null;
      skipped.push('Tiêu đề phần (đã bỏ qua): "' + trunc(line, 60) + '"');
      continue;
    }
    if (SECT_RE.test(line) || RANGE_RE.test(line)) {
      flush(); inExample = false;
      ctx.picture = /图片|圖片|看图|看圖|图像/.test(line);
      if (/听力|聽力/.test(line)) ctx.listening = true;
      ctx.wordbankFill = /选词填空/.test(line);
      ctx.bankDisplay = null;
      skipped.push('Tiêu đề phần (đã bỏ qua): "' + trunc(line, 60) + '"');
      continue;
    }
    let m = line.match(Q_START1);
    if (!m) { const m2 = line.match(Q_START2) || line.match(Q_START2B); if (m2 && !(m2[2] || '').match(/^\d/)) m = m2; }
    const om = m ? null : line.match(ORDER_RE);
    if (m || om) {
      flush(); inExample = false;
      if (m) {
        cur = { no: parseInt(m[1], 10), stem: [], options: [], answerRaw: null, pic: ctx.picture, lis: ctx.listening, imgs: pendingImgs.splice(0), bankDisplay: ctx.bankDisplay };
        const rest = (m[2] || '').trim();
        if (rest) feedContentLine(cur, rest);
      } else {
        cur = { no: parseInt(om[1], 10), stem: [], options: [], answerRaw: null, pic: ctx.picture, lis: ctx.listening, imgs: [], bankDisplay: ctx.bankDisplay, orderRaw: (om[2] || '').trim() };
      }
      continue;
    }
    if (EXAMPLE_RE.test(line)) { flush(); inExample = true; exampleLines.push(line); continue; }
    if (inExample) { exampleLines.push(line); continue; }
    if (!cur) {
      // Dong dau tien trong phan chon-tu-dien la ngan hang tu: giu lai de gan vao
      // tung cau dien cua phan; co khoang trang thi giu nguyen, dinh lien thi thu
      // tach tu bang tu dien de hien thi cho hoc vien.
      if (ctx.wordbankFill && ctx.bankDisplay == null) {
        let bank = line;
        if (!/\s/.test(bank) && /^[\u4e00-\u9fff]{4,}$/.test(bank)) {
          const seg = segmentCJK(bank);
          if (seg.length >= 4 && segAcceptable(seg)) bank = seg.join(' ');
        }
        ctx.bankDisplay = bank;
        continue;
      }
      preamble.push(line); continue;
    }
    const am = line.match(ANS_RE);
    if (am) { cur.answerRaw = am[1]; continue; }
    if (cur.orderRaw !== undefined) { cur.orderRaw = (cur.orderRaw + ' ' + line).trim(); continue; }
    feedContentLine(cur, line);
  }
  resolveBare();
  flush();
  if (exampleLines.length) skipped.push('Khối ví dụ (đã bỏ qua): "' + trunc(exampleLines.join(' '), 90) + '"');
  if (preamble.length) skipped.unshift('Phần đầu file không thuộc câu hỏi nào: "' + trunc(preamble.join(' '), 90) + '"');
  if (bareNoAns > 0) warnings.push(bareNoAns + ' câu chỉ có lựa chọn, chưa có nội dung câu hỏi và đáp án — bạn tự điền đáp án trong trình soạn');
  if (unclearCount > 0) warnings.push(unclearCount + ' câu chưa rõ kiểu — đang để tạm dạng tự luận, bạn đổi kiểu trong trình soạn nếu cần');
  return { questions, skipped, warnings, total: questions.length + skipped.length, preambleText: preamble.join('\n'), tempAnsCount };
}
// Tach cac lua chon chu cai (A-F) nam LIEN trong mot khoi van ban: moc la chu cai
// dung sau khoang trang (hoac dau khoi) va ngay sau no la khoang trang, xep dung
// thu tu A, B, C... Phan chu truoc moc A la noi dung cau hoi.
function splitInlineOptions(body, allowEmptyStem) {
  const re = /(^|\s)([A-F])(?=\s)/g;
  const marks = [];
  let m;
  while ((m = re.exec(body))) {
    const li = m[2].charCodeAt(0) - 65;
    if (li === marks.length) marks.push({ at: m.index + m[1].length, textStart: m.index + m[0].length });
    else if (li > marks.length) break;
    if (marks.length >= 6) break;
  }
  if (marks.length < 2) return null;
  const stem = body.slice(0, marks[0].at).trim();
  if (!stem && !allowEmptyStem) return null;
  const options = marks.map((mk, i) => body.slice(mk.textStart, i + 1 < marks.length ? marks[i + 1].at : body.length).trim());
  if (options.some(o => !o)) return null;
  return { stem, options };
}
// TIEN PHAN DOAN cho van ban MOT KHOI LIEN (vd file .docx chi gom 1 doan van:
// bai doc + cac cau hoi danh so + lua chon A-D nam lien tren cung dong, so cau
// khong nhat thiet bat dau tu 1). Tach theo moc so cau (so 1-3 chu so + dau cham
// tron/dung/go), phan chu truoc cau dau tien la doan van; moi cau viet lai thanh
// dong "N. <noi dung>" + cac dong "A. <lua chon>"... theo mau quy uoc de parser
// theo dong xu ly nhu thuong. Chi tra ve van ban moi khi tim duoc mot day so cau
// TANG DAN ma MOI khoi deu tach duoc noi dung + it nhat 2 lua chon; ngoai ra tra
// null de giu nguyen van ban goc.
function inlineResegment(t) {
  const QRE = /(^|[\s\u3000])(\d{1,3})[．.、]\s*/g;
  const cands = [];
  let m;
  while ((m = QRE.exec(t))) cands.push({ num: parseInt(m[2], 10), start: m.index + m[1].length, end: m.index + m[0].length });
  if (cands.length < 2) return null;
  let best = null;
  for (let s = 0; s < cands.length; s++) {
    const chain = [cands[s]];
    for (let k = s + 1; k < cands.length; k++) if (cands[k].num > chain[chain.length - 1].num) chain.push(cands[k]);
    if (chain.length < 2) continue;
    if (best && chain.length <= best.chain.length) continue;
    const parts = [];
    let valid = true;
    for (let i = 0; i < chain.length; i++) {
      const from = chain[i].end;
      const to = i + 1 < chain.length ? chain[i + 1].start : t.length;
      const split = splitInlineOptions(t.slice(from, to).trim());
      if (!split) { valid = false; break; }
      parts.push({ num: chain[i].num, stem: split.stem, options: split.options });
    }
    if (valid) best = { chain, parts };
  }
  if (!best) return null;
  const out = [];
  const passage = t.slice(0, best.chain[0].start).trim();
  if (passage) out.push(passage);
  for (const p of best.parts) {
    out.push(p.num + '. ' + p.stem);
    p.options.forEach((o, oi) => out.push('ABCDEF'[oi] + '. ' + o));
  }
  return out.join('\n');
}
// Diem vao dung chung: chay parser theo dong nhu cu; chi khi KHONG ra cau nao
// moi thu tien phan doan khoi lien va chay lai — file da nhan dang duoc theo mau
// quy uoc (de mau, de HSK nhieu dong...) khong bi anh huong gi.
// NHAN DANG KHOI "DIEN CAU VAO DOAN VAN" (passage-fill) cua de HSK: mot doan van
// dai co nhieu cho trong danh so dang (76) / （76） nam ngay trong cau, theo sau
// la NGAN HANG cau gan chu cai A, B, C... (moi cau mot dong, hoac dinh lien trong
// cung mot khoi nhu file .docx chi co mot doan). Parser theo dong khong bat duoc
// dang nay (toan bo dinh vao phan mo dau) nen phai phat hien rieng tren van ban
// tho. Dieu kien chat: doan van chua >= 2 cho trong danh so VA co ngan hang >= 3
// cau gan chu cai lien tiep tu A, bat dau SAU cho trong cuoi cung; doan chi co
// (NN) ma khong co ngan hang theo sau thi tra null (khong ep thanh passage-fill).
// Khoa dap an (neu file in kem): dang tung so "76. E" / "76-E" / "76：E" hoac
// dang khoang "76-80: E D C B A". Cho trong nao khong co khoa thi de TAM dap an
// A (chi so 0) nhu tien le cua bo nhap, kem canh bao dem so cau thuoc dien nay.
// ===== DE THI HSK TRON BO (nhieu sach ghep: de + khoa dap an + loi thoai) =====
// File de HSK chinh thong dang ghep (vd H61110-merged.pdf) gom: PHAN NGHE
// (chi in cac lua chon, noi dung nghe khong in), PHAN DOC 4 phan con (chon
// cau co loi / chon tu dien cho trong nhieu o / chon cau dien vao doan / doc
// doan dai + cau hoi), PHAN VIET (rut gon bai van), kem MUC DAP AN in san va
// muc loi thoai o cuoi file. Cac detector don le o duoi khong gom duoc ca
// file (moi detector chi tra mot khoi), nen phai co bo dieu phoi rieng:
// cat van ban theo cac phan lon roi ap dung parser phu hop cho tung phan,
// cuoi cung ap khoa dap an in san (neu co) theo so cau.
// Dieu kien nhan dien CHAT de khong nuot cac dang file khac: phai co ca hai
// tieu de "一、听力第X部分" va "二、阅读第X部分" (tim tren van ban da bo het
// khoang trang vi tieu de hay bi trich tach doi dong), va moi phan phai tach
// duoc du so cau toi thieu; khong du dieu kien thi tra null, di tiep nhu cu.
function hskBase(type, sourceNo, text) {
  return { id: uid(), type, sourceNo, text: text || '', points: 1, options: [], answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs: [] };
}
function hskCleanJoined(s) {
  // Bo not ma de + so trang cua chan trang bi trich chen NGANG vao giua cau
  // (vd "H61 11 0 - 2" nam giua bai van viet) - chi la rac trich xuat, khong
  // phai noi dung de.
  return String(s || '').replace(/H\d[\d ]*?-\s*\d{1,3}/g, '').replace(/\s+/g, ' ').replace(/\s+([，。；：、！？）】」』％])/g, '$1').replace(/([（【「『])\s+/g, '$1').trim();
}
// Chuan hoa dong cho van ban trich tu PDF de HSK: bo chan trang cua trang
// nguon, noi cac so bi tach doi ba dong, noi dong chu cai lua chon voi dong
// noi dung ke tiep, noi dong so cau voi dong dau cau bi tach rieng. Chi ap
// dung trong nhanh HSK nay, khong doi hanh vi cac dang file cu.
function hskNormalize(text) {
  let lines = String(text || '').split('\n');
  lines = lines.filter(l => !/tiengtrungthuonghai\.vn/i.test(l));
  // Chan trang "H61110 - N": dong ma de, dong '-', dong so trang. So trang
  // nam ngay truoc so cau dau trang sau — phai bo truoc khi noi so, neu
  // khong buoc noi so se ghep nham thanh so cau (vd trang 2 + cau 13 = 213).
  {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^H\d{4,6}$/.test(t) && i + 1 < lines.length && lines[i + 1].trim() === '-') {
        let k = i + 2; while (k < lines.length && !lines[k].trim()) k++;
        if (k < lines.length && /^\d{1,3}$/.test(lines[k].trim())) { i = k; continue; }
      }
      if (t === 'H' && i + 1 < lines.length && /^\d{4,6}$/.test(lines[i + 1].trim())) { i++; continue; }
      if (t === '-' && i + 2 < lines.length && /^\d{1,3}$/.test(lines[i + 1].trim()) && lines[i + 2].trim() === '-') { i += 2; continue; }
      out.push(lines[i]);
    }
    lines = out;
  }
  // Noi so bi tach: cac dong lien tiep chi gom 1-2 chu so (bo qua dong trang
  // xen giua) ghep thanh mot so nguyen, toi da 4 chu so.
  {
    const out = []; let buf = null;
    const flush = () => { if (buf !== null) { out.push(buf); buf = null; } };
    for (const raw of lines) {
      const t = raw.trim();
      if (buf !== null && t === '') continue;
      if (/^\d{1,2}$/.test(t) && (buf !== null || /^\d$/.test(t))) {
        if (buf === null) buf = t;
        else if ((buf + t).length <= 4) buf += t;
        else { flush(); if (/^\d$/.test(t)) buf = t; else out.push(raw); }
        continue;
      }
      flush(); out.push(raw);
    }
    flush(); lines = out;
  }
  // Noi dong chu cai lua chon (chi mot chu A-F dung mot minh) voi dong noi
  // dung ke tiep (nhin qua cac dong trang). Neu dong ke tiep la mot SO dung
  // mot minh thi phan biet: ngay sau so la dau cau tach rieng / chu cai lua
  // chon -> do la SO CAU TIEP THEO (khong noi); sau so la chu thuong -> so
  // la phan mo dau cua noi dung lua chon (vd "3天", "2月9日...") thi noi.
  {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^[A-F]$/.test(t)) {
        let k = i + 1; while (k < lines.length && !lines[k].trim()) k++;
        if (k < lines.length) {
          const nx = lines[k].trim();
          if (/^\d{1,3}[．.、]?$/.test(nx)) {
            let a = k + 1; while (a < lines.length && !lines[a].trim()) a++;
            const after = a < lines.length ? lines[a].trim() : '';
            const isQNum = /[．.、]$/.test(nx) || /^[．.、]$/.test(after) || /^[A-F]$/.test(after) || after === '';
            if (!isQNum) { out.push(t + '. ' + nx); i = k; continue; }
          } else if (!/^[A-F]$/.test(nx) && !/^[．.、)）]$/.test(nx) && !/^第[一二三四五六七八九十\d]+部分/.test(nx)) {
            out.push(t + '. ' + nx); i = k; continue;
          }
        }
      }
      out.push(lines[i]);
    }
    lines = out;
  }
  // Noi dong so cau voi dong dau cau bi tach rieng (nhin qua dong trang),
  // xuat dau '.' ASCII de khop bo phan tich theo dong hien co.
  {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^\d{1,3}$/.test(t)) {
        let k = i + 1; while (k < lines.length && !lines[k].trim()) k++;
        if (k < lines.length) {
          const pm = lines[k].trim().match(/^[．.、]\s*(.*)$/);
          if (pm) { out.push(t + '.' + (pm[1] ? ' ' + pm[1] : '')); i = k; continue; }
        }
      }
      out.push(lines[i]);
    }
    lines = out;
  }
  return lines.join('\n').replace(/^(\d{1,3})．/gm, '$1.');
}
function hskSqueezeMap(text) {
  const map = []; let sq = '';
  for (let i = 0; i < text.length; i++) { if (/\s/.test(text[i])) continue; map.push(i); sq += text[i]; }
  return { sq, map };
}
function hskSplitParts(text) {
  const numerals = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5 };
  const segs = []; let cur = null;
  for (const l of String(text || '').split('\n')) {
    const m = l.trim().match(/^第([一二三四五])部分$/);
    if (m) { cur = { part: numerals[m[1]], lines: [] }; segs.push(cur); continue; }
    if (cur) cur.lines.push(l);
  }
  return segs;
}
function hskCoreMc(segText) {
  const r = parseExamTextCore(segText);
  const seen = new Set(); const out = [];
  for (const q of r.questions) {
    if (q.type !== 'mc' || !(q.options || []).length || q.sourceNo === undefined || q.sourceNo === null) continue;
    if (seen.has(q.sourceNo)) continue;
    seen.add(q.sourceNo);
    out.push({ type: 'mc', sourceNo: q.sourceNo, text: q.text || '', options: q.options.slice(), answer: (q.answer === '' || q.answer === undefined || q.answer === null) ? '0' : String(q.answer), points: Number(q.points) || 1 });
  }
  out.sort((a, b) => a.sourceNo - b.sourceNo);
  return out;
}
// Phan doc 2 (选词填空): moi cau la mot doan van co NHIEU cho trong (dong
// trang trong trich xuat) + luoi dap an 4 hang A-D, moi HANG la mot to hop
// tu (moi tu cho mot cho trong) -> cau passage-word (dien tu vao doan):
// chuyen vi cac to hop thanh bo lua chon RIENG cho tung cho trong; chi khi
// cau truc khong khop chat moi lui ve cau mc to hop tu nhu cu.
function hskParseCloze(segText) {
  const lines = String(segText || '').split('\n');
  const starts = [];
  lines.forEach((l, idx) => { const m = l.trim().match(/^(\d{1,3})[．.、]\s*$/); if (m) starts.push({ no: parseInt(m[1], 10), idx }); });
  const qs = [];
  for (let s = 0; s < starts.length; s++) {
    const body = lines.slice(starts[s].idx + 1, s + 1 < starts.length ? starts[s + 1].idx : lines.length);
    const oi = body.findIndex(l => /^([A-D])[.．、:：]\s*\S/.test(l.trim()));
    if (oi < 0) continue;
    const parts = [];
    const partBlankW = []; // song song voi parts: null = doan chu; so = do dai dong trang tao ra ___ do
    for (const l of body.slice(0, oi)) {
      const t = l.trim();
      if (!t) { if (l.length > 0) { parts.push('___'); partBlankW.push(l.length); } continue; }
      parts.push(t); partBlankW.push(null);
    }
    while (parts.length && parts[0] === '___') { parts.shift(); partBlankW.shift(); }
    while (parts.length && parts[parts.length - 1] === '___') { parts.pop(); partBlankW.pop(); }
    const options = []; let cur = -1;
    for (const l of body.slice(oi)) {
      const t = l.trim(); if (!t) continue;
      const m = t.match(/^([A-D])[.．、:：]\s*(.*)$/);
      if (m && m[1].charCodeAt(0) - 65 === cur + 1) { options.push((m[2] || '').trim()); cur++; }
      else if (cur >= 0) options[cur] = (options[cur] + ' ' + t).trim();
    }
    if (options.length < 2) continue;
    // NHAN DANG DANG DIEN TU VAO DOAN (passage-word): moi nhom lua chon la
    // mot TO HOP TU — tu thu i cua nhom la ung vien cho cho trong thu i.
    // Dieu kien chat: doan co >= 2 cho trong va (sau hai sua chua trich xuat
    // duoi day) MOI nhom tach theo khoang trang duoc dung so tu bang so cho
    // trong. Khong khop thi giu dang mc to hop nhu cu (khong ep).
    const optToks = options.map(o => String(o).split(/\s+/).map(x => x.trim()).filter(Boolean));
    let N = 0;
    { const cnt = {}; for (const tk of optToks) cnt[tk.length] = (cnt[tk.length] || 0) + 1; for (const k in cnt) if (!N || cnt[k] > cnt[N]) N = Number(k); }
    // Sua chua 1: mot tu bi trich xuat tach doi dong (vd "激"/"发" trong cau
    // 66) lam nhom thua dung 1 tu — gop cap ky tu don DUY NHAT ke nhau.
    if (N >= 2) for (let oi2 = 0; oi2 < optToks.length; oi2++) {
      const tk = optToks[oi2];
      if (tk.length === N + 1) {
        const cand = [];
        for (let k = 0; k + 1 < tk.length; k++) if (tk[k].length === 1 && tk[k + 1].length === 1) cand.push(k);
        if (cand.length === 1) { const k = cand[0]; optToks[oi2] = [...tk.slice(0, k), tk[k] + tk[k + 1], ...tk.slice(k + 2)]; }
      }
    }
    // Sua chua 2: doan thua dung 1 cho trong "ma" — dong trang HEP chen giua
    // cau do xuat trang (vd dong 1 khoang trang truoc dau mo ngoac kep o cau
    // 70, trong khi cho trong that la dong trang rong cua o trong in trong
    // de) -> bo cho trong hep duy nhat do.
    let useParts = parts;
    const nBlanks = partBlankW.filter(w => w !== null).length;
    if (N >= 2 && nBlanks === N + 1) {
      const widths = partBlankW.filter(w => w !== null);
      const minW = Math.min(...widths);
      const narrowAt = [];
      partBlankW.forEach((w, pi) => { if (w !== null && w === minW) narrowAt.push(pi); });
      if (narrowAt.length === 1 && widths.every(w => w === minW || w > minW) && widths.filter(w => w > minW).length === widths.length - 1) {
        useParts = parts.filter((_, pi) => pi !== narrowAt[0]);
      }
    }
    const passage = hskCleanJoined(useParts.join(' '));
    if (!passage) continue;
    const nB2 = (passage.match(/___/g) || []).length;
    if (N >= 2 && nB2 === N && optToks.every(tk => tk.length === N)) {
      // Chuyen vi cac nhom tu: cho trong i nhan tu thu i cua tung nhom theo
      // dung thu tu nhom A, B, C, D — nen khoa mot chu cai cua ca cau ap
      // thang cho moi cho trong (chi so nhom dung = chi so dap an dung cua
      // tung cho). Diem cham theo tung cho trong (moi cho 1 diem) nhu co
      // che passage-word san co.
      const q = hskBase('passage-word', starts[s].no, passage);
      q.blanks = [];
      for (let bi = 0; bi < N; bi++) q.blanks.push({ options: optToks.map(tk => tk[bi]), answer: '0', points: 1 });
      q.points = N;
      qs.push(q);
      continue;
    }
    const q = hskBase('mc', starts[s].no, passage);
    q.options = options; q.answer = '0';
    qs.push(q);
  }
  qs.sort((a, b) => a.sourceNo - b.sourceNo);
  return qs;
}
// Phan doc 4: nhieu nhom "N-M." — moi nhom la mot doan van dai + cac cau
// hoi con danh so bat dau tu N.
function hskParseReadingGroups(segText) {
  const GRE = /(\d{1,3})\s*[-–—~～]\s*(\d{1,3})\s*[．.、]/g;
  const heads = []; let m;
  while ((m = GRE.exec(segText))) heads.push({ start: parseInt(m[1], 10), end: parseInt(m[2], 10), from: m.index, to: m.index + m[0].length });
  const qs = [];
  for (let g = 0; g < heads.length; g++) {
    const content = segText.slice(heads[g].to, g + 1 < heads.length ? heads[g + 1].from : segText.length);
    const sm = content.match(new RegExp('(?:^|\\n)\\s*' + heads[g].start + '\\s*[．.、]'));
    if (!sm) continue;
    const passage = hskCleanJoined(content.slice(0, sm.index).split('\n').map(s => s.trim()).filter(Boolean).join(' '));
    if (passage.length < 50) continue;
    const subs = hskCoreMc(content.slice(sm.index)).filter(sb => sb.sourceNo >= heads[g].start && sb.sourceNo <= heads[g].end);
    if (!subs.length) continue;
    const q = hskBase('reading', heads[g].start, '');
    q.passage = passage; q.subs = subs;
    q.points = subs.reduce((s2, x) => s2 + x.points, 0);
    qs.push(q);
  }
  return qs;
}
// Phan doc 3 (选句填空): nhieu nhom "N-M." — moi nhom dung lai dung bo nhan
// dang passage-fill san co (doan co cho trong (NN) + ngan hang cau A-E).
function hskParsePassageGroups(segText) {
  const GRE = /(\d{1,3})\s*[-–—~～]\s*(\d{1,3})\s*[．.、]/g;
  const heads = []; let m;
  while ((m = GRE.exec(segText))) heads.push({ from: m.index, to: m.index + m[0].length });
  const qs = [];
  for (let g = 0; g < heads.length; g++) {
    const content = segText.slice(heads[g].to, g + 1 < heads.length ? heads[g + 1].from : segText.length);
    const pf = detectPassageFill(content);
    if (pf && pf.questions && pf.questions.length) { for (const q of pf.questions) if ((q.sourceNo === undefined || q.sourceNo === null) && (q.blanks || []).length && q.blanks[0].sourceNo !== undefined) q.sourceNo = q.blanks[0].sourceNo; qs.push(...pf.questions); }
  }
  return qs;
}
function detectHSKPaper(rawText) {
  const norm = hskNormalize(rawText);
  const { sq, map } = hskSqueezeMap(norm);
  const lsM = sq.match(/一、听力第[一二三四五]部分/);
  const rsM = sq.match(/二、阅读第[一二三四五]部分/);
  if (!lsM || !rsM || rsM.index <= lsM.index) return null;
  const lStart = map[lsM.index], rStart = map[rsM.index];
  const keyM = sq.slice(rsM.index).match(/卷答案|参考答案|标准答案/);
  const keySq = keyM ? rsM.index + keyM.index : -1;
  const keyStart = keySq >= 0 ? map[keySq] : -1;
  const trSq = sq.indexOf('听力材料', rsM.index);
  const trStart = trSq >= 0 ? map[trSq] : -1;
  let mainEnd = norm.length;
  for (const x of [keyStart, trStart]) if (x > rStart && x < mainEnd) mainEnd = x;
  // Phan viet: ung vien "三、书写" hop le khi ngay sau no (trong vong 80 ky
  // tu da bo khoang trang) co chu 缩写 — loai ung vien nam trong muc dap an
  // (chi ghi "101.（略）"). Lay ung vien hop le CUOI CUNG.
  let wStart = -1;
  {
    const re = /三、书写/g; let wm;
    while ((wm = re.exec(sq))) {
      if (wm.index <= rsM.index) continue;
      const near = sq.indexOf('缩写', wm.index);
      if (near >= 0 && near - wm.index < 80) wStart = map[wm.index];
    }
  }
  // Khoa dap an in san trong file (neu co muc dap an rieng)
  const keyMap = new Map();
  if (keyStart > 0) {
    const keyEnd = trStart > keyStart ? trStart : (wStart > keyStart ? wStart : norm.length);
    try {
      const kr = parseAnswerKey(norm.slice(keyStart, keyEnd));
      for (const e of (kr.entries || [])) if (e.letter !== undefined) keyMap.set(e.no, e.letter);
    } catch (e) { /* khong co khoa thi de tam nhu thuong */ }
  }
  const questions = [];
  // --- PHAN NGHE: MOT cau nghe DUY NHAT cho ca phan nghe (phan nghe de trong) ---
  // The thuc de HSK: ca phan nghe chi co MOT file nghe chay suot tu dau toi
  // cuoi, khong tach rieng theo tung phan con - nen gom cau con cua ca 3
  // phan con vao MOT cau nghe theo dung thu tu/so in goc; giao vien chi can
  // tai MOT file nghe duy nhat cho ca phan nghe vao cau nghe nay.
  let listenSubs = 0;
  const lzParts = hskSplitParts(norm.slice(lStart, rStart));
  const lzSegs = lzParts.length ? lzParts : [{ part: 1, lines: norm.slice(lStart, rStart).split('\n') }];
  const allListenSubs = [];
  for (const seg of lzSegs) {
    const subs = hskCoreMc(seg.lines.join('\n')).map(sb => ({ ...sb, text: '' }));
    allListenSubs.push(...subs);
  }
  if (allListenSubs.length) {
    allListenSubs.sort((a, b) => (a.sourceNo || 0) - (b.sourceNo || 0));
    const q = hskBase('listening', allListenSubs[0].sourceNo, '');
    q.subs = allListenSubs;
    q.points = allListenSubs.reduce((s2, x) => s2 + x.points, 0);
    questions.push(q);
    listenSubs = allListenSubs.length;
  }
  // --- PHAN DOC ---
  let readUnits = 0;
  const rzEnd = (wStart > rStart && wStart < mainEnd) ? wStart : mainEnd;
  const rzParts = hskSplitParts(norm.slice(rStart, rzEnd));
  if (!rzParts.length) return null;
  for (const seg of rzParts) {
    const txt = seg.lines.join('\n');
    if (seg.part === 1) { const im = txt.match(/第\s*\d{1,3}\s*[-\u2013\u2014~\uFF5E]\s*\d{1,3}\s*题\s*[：:]\s*([^\n]+)/); const stem = im ? im[1].trim() : ''; const qs = hskCoreMc(txt).map(sb => { const q = hskBase('mc', sb.sourceNo, sb.text || stem); q.options = sb.options; q.answer = sb.answer; q.points = sb.points; return q; }); questions.push(...qs); readUnits += qs.length; }
    else if (seg.part === 2) { const qs = hskParseCloze(txt); questions.push(...qs); readUnits += qs.length; }
    else if (seg.part === 3) { const qs = hskParsePassageGroups(txt); questions.push(...qs); readUnits += qs.reduce((s2, q) => s2 + ((q.blanks || []).length || 1), 0); }
    else if (seg.part === 4) { const qs = hskParseReadingGroups(txt); questions.push(...qs); readUnits += qs.reduce((s2, q) => s2 + (q.subs || []).length, 0); }
  }
  // Dieu kien chat: phai gom du ca nghe va doc voi so luong dang ke, neu
  // khong de cac detector cu xu ly (tra null).
  if (listenSubs < 10 || readUnits < 10) return null;
  // --- PHAN VIET ---
  const skipped = [];
  let writingQ = null;
  if (wStart > 0) {
    const wSlice = norm.slice(wStart, trStart > wStart ? trStart : norm.length);
    const idx = wSlice.indexOf('缩写');
    const body = idx >= 0 ? wSlice.slice(idx) : wSlice;
    const text = hskCleanJoined(body.split('\n').map(s => s.trim()).filter(Boolean).join(' '));
    const noM = wSlice.replace(/\s+/g, ' ').match(/第\s*(\d{1,3})\s*题/);
    if (text.length >= 100) {
      writingQ = hskBase('summary-write', noM ? parseInt(noM[1], 10) : 101, text);
      // Cau viet HSK (rut gon) la dang "bai van cho san + viet lai": tach
      // HUONG DAN lam bai (giu o text) khoi NGUYEN BAI VAN (chuyen sang
      // passage - o tai lieu rieng nhu doan van cua cau doc hieu). Ca hai
      // phan giu nguyen ven, dung thu tu nhu trong file.
      const cut = text.indexOf('答题卡上。');
      if (cut > 0) {
        const art = text.slice(cut + 5).trim();
        if (art.length >= 100) { writingQ.text = text.slice(0, cut + 5).trim(); writingQ.passage = art; }
      }
      // Thoi gian DOC bai van: lay tu huong dan in trong de (vd
      // "\u4ed4\u7ec6\u9605\u8bfb...\u65f6\u95f4\u4e3a10\u5206\u949f" - moc thoi gian dau tien trong phan
      // huong dan la thoi gian doc, moc sau la thoi gian viet); khong thay
      // thi mac dinh 10 phut nhu the thuc HSK.
      const rmM = writingQ.text.match(/\u65f6\u95f4\s*\u4e3a\s*(\d{1,3})\s*\u5206\u949f/);
      writingQ.readingMinutes = rmM ? parseInt(rmM[1], 10) : 10;
      questions.push(writingQ);
    }
  }
  if (!writingQ) skipped.push('Không tìm thấy phần viết （书写） trong file — thầy/cô tạo câu viết tay trong trình soạn nếu cần.');
  // --- Ap khoa dap an in san ---
  let applied = 0, mcTotal = 0;
  const applyOne = (holder, opts) => {
    mcTotal++;
    const li = keyMap.get(holder.sourceNo);
    if (li !== undefined && li < (opts || []).length) { holder.answer = typeof holder.answer === 'number' ? li : String(li); applied++; }
  };
  for (const q of questions) {
    if (q.type === 'mc') applyOne(q, q.options);
    else if (q.type === 'passage-fill') for (const b of (q.blanks || [])) applyOne(b, q.options);
    else if (q.type === 'passage-word') {
      // Khoa cua ca cau la MOT chu cai = nhom tu dung cho MOI cho trong;
      // lua chon tung cho da chuyen vi theo dung thu tu nhom A, B, C, D nen
      // chi so dung cua moi cho trong deu bang chi so cua chu cai khoa.
      // Dem 1 lan cho ca cau (nhu 1 cau mc) trong tong ap khoa.
      mcTotal++;
      const li = keyMap.get(q.sourceNo);
      if (li !== undefined && (q.blanks || []).length && li < (((q.blanks[0] || {}).options) || []).length) { for (const b of q.blanks) b.answer = String(li); applied++; }
    }
    else if (q.type === 'reading' || q.type === 'listening') for (const sb of (q.subs || [])) if (sb.type === 'mc') applyOne(sb, sb.options);
  }
  const warnings = [];
  warnings.push('Phần nghe (' + listenSubs + ' câu): đề chỉ in các lựa chọn, không in nội dung nghe — đã tạo ' + listenSubs + ' câu trắc nghiệm ĐỘC LẬP theo đúng số gốc. File nghe của đề là MỘT file chung cho cả phần nghe — thầy/cô tải file nghe chung ở mục File nghe chung của đề ở đầu trình soạn (khi làm bài, trình phát nghe chung hiện ở đầu bài), hoặc dán đoạn chữ để trang đọc (transcript) vào mục đó.');
  if (trStart > 0) warnings.push('File có kèm phần "听力材料" (lời thoại phần nghe) ở cuối — bản nhập này chưa tự gắn lời thoại vào câu nghe; thầy/cô có thể sao chép lời thoại vào ô đoạn chữ của câu nghe nếu cần.');
  if (keyMap.size && applied >= mcTotal) warnings.push('Đã tự áp đáp án in sẵn trong file cho toàn bộ ' + applied + ' câu trắc nghiệm.');
  else if (keyMap.size) warnings.push('Đã tự áp đáp án in sẵn trong file cho ' + applied + '/' + mcTotal + ' câu trắc nghiệm; ' + (mcTotal - applied) + ' câu còn lại chưa có đáp án trong file — đang để tạm đáp án A, thầy/cô tự đặt lại trong trình soạn.');
  else warnings.push('Không tìm thấy mục đáp án in sẵn trong file — các câu trắc nghiệm đang để tạm đáp án A; thầy/cô tải file đáp án riêng (nút 🔑 ở đầu trình soạn) hoặc tự đặt lại đáp án trong trình soạn.');
  return { questions, skipped, warnings, total: questions.length + skipped.length, preambleText: '', tempAnsCount: mcTotal - applied };
}

function detectPassageFill(text) {
const BLANK_RE = /[（(]\s*(\d{1,3})\s*[）)]/g;
const blanks = [];
let bm;
while ((bm = BLANK_RE.exec(text))) blanks.push({ num: parseInt(bm[1], 10), start: bm.index, end: bm.index + bm[0].length });
if (blanks.length < 2) return null;
const lastBlankEnd = blanks[blanks.length - 1].end;
const blankNums = new Set(blanks.map(b => b.num));
const MARK_RE = /(^|[\s\u3000])([A-H])(?=[\s．.、：:）)])/g;
const marks = [];
let mm;
while ((mm = MARK_RE.exec(text))) {
let ts = mm.index + mm[0].length;
while (ts < text.length && /[\s．.、：:]/.test(text[ts])) ts++;
marks.push({ letter: mm[2], li: mm[2].charCodeAt(0) - 65, at: mm.index + mm[1].length, textStart: ts });
}
const cleanItem = s => String(s || '').replace(/\s+/g, ' ').replace(/\s+([，。；：、！？）】」』％])/g, '$1').replace(/([（【「『])\s+/g, '$1').trim();
let best = null;
for (let s = 0; s < marks.length; s++) {
if (marks[s].letter !== 'A' || marks[s].at < lastBlankEnd) continue;
const chain = [marks[s]];
for (let k = s + 1; k < marks.length && chain.length < 8; k++) {
const want = chain.length;
if (marks[k].li < want) continue;
if (marks[k].li > want) break;
const seg = cleanItem(text.slice(chain[chain.length - 1].textStart, marks[k].at));
if (!seg || seg.length > 200 || (seg.match(/[\u4e00-\u9fff]/g) || []).length < 2) break;
chain.push(marks[k]);
}
if (chain.length >= 3 && (!best || chain.length > best.length)) best = chain;
}
if (!best) return null;
const bankStart = best[0].at;
const tail = text.slice(bankStart);
const keyMap = new Map();
let keyAt = -1;
const RANGE_KEY_RE = /(\d{1,3})\s*[-–—~～]\s*(\d{1,3})\s*[:：]\s*((?:[A-H][\s,，、]*)+)/g;
let km;
while ((km = RANGE_KEY_RE.exec(tail))) {
const lo = parseInt(km[1], 10), hi = parseInt(km[2], 10);
const letters = km[3].match(/[A-H]/g) || [];
if (hi >= lo && letters.length === hi - lo + 1) {
for (let n = lo; n <= hi; n++) if (blankNums.has(n)) keyMap.set(n, letters[n - lo].charCodeAt(0) - 65);
if (keyAt < 0) keyAt = km.index;
}
}
const ONE_KEY_RE = /(\d{1,3})\s*[.．、:：]\s*([A-H])(?![A-Za-z\u4e00-\u9fff])|(\d{1,3})\s*[-–—]\s*([A-H])(?![A-Za-z\u4e00-\u9fff])/g;
while ((km = ONE_KEY_RE.exec(tail))) {
const num = parseInt(km[1] || km[3], 10);
const li = (km[2] || km[4]).charCodeAt(0) - 65;
if (blankNums.has(num) && li < best.length) { if (!keyMap.has(num)) keyMap.set(num, li); if (keyAt < 0) keyAt = km.index; }
}
const bankEnd = keyAt >= 0 ? bankStart + keyAt : text.length;
const bankItems = best.map((mk, i) => cleanItem(text.slice(mk.textStart, i + 1 < best.length ? best[i + 1].at : bankEnd)));
if (bankItems.some(it => !it || it.length > 200)) return null;
const HDR_RE = /^第[一二三四五六七八九十\d]+部分\s*[:：]?.*$|^第[一二三四五六七八九十\d]+[题題]\s*[：:].*$|^第?\s*\d{1,3}\s*[-–—~～]\s*\d{1,3}\s*[题題]\s*[：:]?.*$/;
const skipped = [];
const plines = text.slice(0, bankStart).split('\n');
while (plines.length && HDR_RE.test(plines[0].trim()) && !/[（(]\s*\d{1,3}\s*[）)]/.test(plines[0])) {
skipped.push('Tiêu đề phần (đã bỏ qua): "' + plines.shift().trim().slice(0, 60) + '"');
}
const ptext = plines.join('\n')
.replace(/[（(]\s*\d{1,3}\s*[）)]/g, '___')
.replace(/([\u4e00-\u9fff，。；：、！？])\n+(?=[\u4e00-\u9fff])/g, '$1')
.replace(/\n+/g, ' ')
.replace(/\s+/g, ' ')
.replace(/([，。；：、！？])\s+___/g, '$1___')
.replace(/___\s+(?=[，。；：、！？])/g, '___')
.replace(/\s+([，。；：、！？）】」』％])/g, '$1')
.replace(/([（【「『])\s+/g, '$1')
.trim();
const nBlanks = Math.max(0, ptext.split('___').length - 1);
if (nBlanks !== blanks.length || ptext.length < 30) return null;
let tempBlanks = 0;
const blanksArr = blanks.map(b => {
const ki = keyMap.get(b.num);
if (ki !== undefined && ki < bankItems.length) return { answer: ki, points: 1, sourceNo: b.num };
tempBlanks++;
return { answer: 0, points: 1, sourceNo: b.num };
});
const warnings = [];
let tempAnsCount = 0;
if (tempBlanks > 0) {
tempAnsCount = tempBlanks;
warnings.push('1 câu Điền câu vào đoạn văn (' + blanks.length + ' chỗ trống) chưa có đáp án in trong file — đã để tạm đáp án A cho mỗi chỗ trống, hãy thiết lập lại đáp án đúng trong trình soạn');
}
const q = { id: uid(), type: 'passage-fill', text: ptext, points: blanksArr.reduce((s2, b) => s2 + b.points, 0), options: bankItems, answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs: [], blanks: blanksArr };
return { questions: [q], skipped, warnings, total: 1 + skipped.length, preambleText: '', tempAnsCount };
}

// NHAN DANG KHOI "DOC HIEU" (reading) cua de HSK: mot doan van dai nam o dau
// file, theo sau la day cau trac nghiem danh so (lua chon A-D nam lien tren
// cung dong hoac tach dong nhu de in). Parser theo dong tach cac cau trac
// nghiem thanh cau mc DOC LAP va doan van roi vao preambleText — luong Nhap
// de bo qua preamble nen giao vien chi thay cac cau con roi rac, khong thay
// doan van. Ham nay chay lai dung pipeline cua parseExamText (parser loi, roi
// tien phan doan mot-khoi neu can) va GOM lai thanh MOT cau reading khi du
// dieu kien chat: co >= 2 cau, TAT CA deu la mc co noi dung + >= 2 lua chon,
// va preamble la doan van that (>= 80 ky tu, >= 50 chu Han) — de thuong co
// nhieu kieu cau tron nhau hoac mo dau la huong dan tieng Viet se tra null.
// Khoa dap an in kem da duoc parser loi xu ly san (thieu khoa -> tam dap an A
// + tempAnsCount nhu tien le); canh bao tung cau ve dap an tam duoc thay bang
// MOT canh bao gop cho ca cau doc hieu.
function detectReading(text) {
let r = parseExamTextCore(text);
if (!r.questions.length) {
const t2 = inlineResegment(text);
if (t2 && t2 !== text) {
const r2 = parseExamTextCore(t2);
if (r2.questions.length) r = r2;
}
}
const qs = r.questions;
if (qs.length < 2) return null;
if (!qs.every(q => q.type === 'mc' && String(q.text || '').trim() && (q.options || []).length >= 2)) return null;
const passage = String(r.preambleText || '').trim();
const han = (passage.match(/[\u4e00-\u9fff]/g) || []).length;
if (passage.length < 80 || han < 50) return null;
const subs = qs.map(q => ({ type: 'mc', sourceNo: q.sourceNo, text: q.text || '', options: (q.options || []).slice(), answer: (q.answer === '' || q.answer === undefined || q.answer === null) ? '0' : String(q.answer), points: Number(q.points) || 1 }));
const keptSkipped = (r.skipped || []).filter(s => !/^Phần đầu file/.test(s));
const warnings = (r.warnings || []).filter(w => !/chưa thấy dòng/.test(w));
if ((r.tempAnsCount || 0) > 0) warnings.push('1 câu Đọc hiểu (' + subs.length + ' câu con) chưa có đáp án in trong file — đã để tạm đáp án A cho mỗi câu con trắc nghiệm, hãy kiểm tra lại đáp án đúng trong trình soạn');
const q = { id: uid(), type: 'reading', text: '', points: subs.reduce((s2, b) => s2 + b.points, 0), options: [], answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage, fileStored: '', fileName: '', fileKind: '', subs };
return { questions: [q], skipped: keptSkipped, warnings, total: 1 + keptSkipped.length, preambleText: '', tempAnsCount: r.tempAnsCount || 0 };
}


// NHAN DANG PHAN NGHE (listening) cua de HSK — hai dinh dang that:
// (A) File co LOI THOAI / bai nghe (transcript): tung doan transcript nam
// ngay truoc nhom cau hoi cua no (hoi thoai co moc ten nguoi noi, hoac doan
// van ngan), cac cau danh so co noi dung + lua chon. Moi doan thanh MOT cau
// listening: audioText = transcript (trang doc TTS nhu co che nghe san co),
// subs = cac cau hoi cua doan do.
// (B) File chi in LUA CHON — mau de nghe HSK tren giay (file 1.docx cua lop):
// tieu de phan chua dau hieu nghe ("...voi noi dung da nghe"), cac muc danh
// so lien tiep, moi muc CHI gom cac lua chon A-D, khong co cau hoi in (cau
// hoi nam trong audio), khong transcript, thuong khong in khoa dap an. Van
// ban trich tu de 2 cot bi XAO THU TU (1,7,2,8,...) nen phai SAP XEP lai cac
// cau con theo so in; dau sau so khong dong nhat ("1." toan chieu va "7."
// nua chieu) nen nhan ca hai; tieu de ghi khoang (1-15) nhung so muc thuc te
// co the it hon — tin theo cac muc thuc te. Ket qua la MOT cau listening
// chua tat ca cac muc lam cau con (noi dung cau con de trong — dang nghe
// cho phep, cau hoi nam trong am thanh), audioText de trong cho giao vien
// tu them file ghi am / transcript trong trinh soan.
// Dieu kien chat de khong nuot nham dang khac: (B) chi nhan khi khoi tieu de
// truoc muc dau tien co dau hieu nghe VA moi muc deu chi co lua chon VA day
// so lien tuc; (A) chi nhan khi co tieu de nghe ro rang, HOAC co moc nguoi
// noi va tach duoc >= 2 nhom transcript. Thieu khoa dap an -> tam A + canh
// bao gop nhu tien le passage-fill/reading, khong vi thieu khoa ma tu choi.
function detectListening(text) {
  const hanCount = s => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length;
  const cleanInline = s => String(s || '').replace(/\s+/g, ' ').replace(/\s+([，。；：、！？）】」』％])/g, '$1').replace(/([（【「『])\s+/g, '$1').trim();
  const HEAD_SIGNAL = /听力|录音原文|听力原文|听力文本|所听|听下面|听录音|听短文|听对话|听后/;
  const mkListening = (audioText, subs) => ({ id: uid(), type: 'listening', text: '', points: subs.reduce((s2, b) => s2 + b.points, 0), options: [], answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: audioText || '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs });

  // ---------- (B) chi co lua chon ----------
  function tryOptionsOnly() {
    let work = text;
    const keyMap = new Map();
    let keyCut = -1;
    const RANGE_KEY_RE = /(\d{1,3})\s*[-–—~～]\s*(\d{1,3})\s*[：:]\s*((?:[A-F][\s,，、]*)+)/g;
    let km;
    while ((km = RANGE_KEY_RE.exec(text))) {
      const lo = parseInt(km[1], 10), hi = parseInt(km[2], 10);
      const letters = km[3].match(/[A-F]/g) || [];
      if (hi >= lo && letters.length === hi - lo + 1 && hi - lo + 1 >= 3) {
        for (let n = lo; n <= hi; n++) keyMap.set(n, letters[n - lo].charCodeAt(0) - 65);
        if (keyCut < 0) keyCut = km.index;
      }
    }
    const ansMark = text.search(/参考答案|正确答案/);
    if (ansMark >= 0) {
      const tail = text.slice(ansMark);
      const ONE_KEY_RE = /(\d{1,3})\s*[.．、:：]\s*([A-F])(?![\u4e00-\u9fffA-Za-z])/g;
      let om;
      while ((om = ONE_KEY_RE.exec(tail))) { const n = parseInt(om[1], 10); if (!keyMap.has(n)) keyMap.set(n, om[2].charCodeAt(0) - 65); }
      if (keyCut < 0 || ansMark < keyCut) keyCut = ansMark;
    }
    if (keyCut >= 0) work = text.slice(0, keyCut);
    const MARK_RE = /(^|[\s\u3000])(\d{1,3})\s*[．.、)）]\s*/g;
    const cands = [];
    let mm;
    while ((mm = MARK_RE.exec(work))) cands.push({ num: parseInt(mm[2], 10), start: mm.index + mm[1].length, end: mm.index + mm[0].length });
    if (cands.length < 3) return null;
    const head = work.slice(0, cands[0].start);
    if (!HEAD_SIGNAL.test(head)) return null;
    if (head.replace(/\s+/g, '').length > 160) return null;
    function splitOptsOnly(body) {
      const re = /(^|\s)([A-F])(?=[\s．.:：、）)])/g;
      const marks = [];
      let m2;
      while ((m2 = re.exec(body))) {
        const li = m2[2].charCodeAt(0) - 65;
        if (li === marks.length) {
          let ts = m2.index + m2[0].length;
          while (ts < body.length && /[\s．.:：、]/.test(body[ts])) ts++;
          marks.push({ at: m2.index + m2[1].length, textStart: ts });
        } else if (li > marks.length) break;
        if (marks.length >= 6) break;
      }
      if (marks.length < 2) return null;
      if (body.slice(0, marks[0].at).trim()) return null;
      const opts = marks.map((mk, i2) => cleanInline(body.slice(mk.textStart, i2 + 1 < marks.length ? marks[i2 + 1].at : body.length)));
      if (opts.some(o => !o || o.length > 120)) return null;
      return opts;
    }
    const items = [];
    const seen = new Set();
    for (let i = 0; i < cands.length; i++) {
      const from = cands[i].end;
      const to = i + 1 < cands.length ? cands[i + 1].start : work.length;
      const opts = splitOptsOnly(work.slice(from, to));
      if (!opts) return null;
      if (seen.has(cands[i].num)) return null;
      seen.add(cands[i].num);
      items.push({ num: cands[i].num, options: opts });
    }
    items.sort((a, b) => a.num - b.num);
    for (let i = 1; i < items.length; i++) if (items[i].num !== items[i - 1].num + 1) return null;
    let temp = 0;
    const subs = items.map(it => {
      const ki = keyMap.get(it.num);
      if (ki !== undefined && ki < it.options.length) return { type: 'mc', sourceNo: it.num, text: '', options: it.options, answer: String(ki), points: 1 };
      temp++;
      return { type: 'mc', sourceNo: it.num, text: '', options: it.options, answer: '0', points: 1 };
    });
    const warnings = ['Câu Nghe hiểu từ file chưa có file âm thanh/transcript — hãy tải file ghi âm hoặc gõ lời thoại vào ô "đoạn chữ để trang đọc" trong trình soạn'];
    if (temp > 0) warnings.push('1 câu Nghe hiểu (' + subs.length + ' câu con) chưa có đáp án in trong file — đã để tạm đáp án A cho mỗi câu con, hãy thiết lập lại đáp án đúng trong trình soạn');
    const skipped = ['Tiêu đề phần (đã bỏ qua): "' + cleanInline(head).slice(0, 60) + '"'];
    return { questions: [mkListening('', subs)], skipped, warnings, total: 1 + skipped.length, preambleText: '', tempAnsCount: temp };
  }

  // ---------- (A) transcript + cau hoi ----------
  function tryTranscript() {
    const HDR_PART = /^第[一二三四五六七八九十\d]+\s*部分/;
    const HDR_RANGE = /^第?\s*\d{1,3}\s*[-–—~～]\s*\d{1,3}\s*[题題]/;
    const HDR_SECT = /^第[一二三四五六七八九十\d]+\s*[题題]\s*[：:]/;
    const HDR_WORD = /^(听力|录音原文|听力原文|听力文本)\s*[：:]?\s*$/;
    const isHeader = l => HDR_PART.test(l) || HDR_RANGE.test(l) || HDR_SECT.test(l) || HDR_WORD.test(l) || (l.length <= 45 && /听/.test(l) && /(选出|选择|回答|判断|一致)/.test(l));
    const QSTART = /^\s*(?:câu\s*)?(\d{1,3})\s*[\.\)．、]\s*(.*)$/i;
    const ANSLINE = /^\s*(?:đáp\s*án(?:\s*đúng)?|answer|答案)\s*[:：]/i;
    const OPTLINE = /(^|\s)[A-F]\s*[\.\):：．]|(^|\s)[A-F](?=\s)/;
    const lines = text.split('\n').map(s => s.replace(/\t/g, ' ').trim()).filter(Boolean);
    let headerSignal = false;
    const groups = [];
    let cur = null;
    let blk = null;
    let blkHasOpt = false;
    const closeBlk = () => { if (blk && cur) cur.blocks.push(blk); blk = null; blkHasOpt = false; };
    const closeGroup = () => { closeBlk(); if (cur && (cur.blocks.length || cur.transcript.length)) groups.push(cur); cur = null; };
    for (const line of lines) {
      if (isHeader(line)) {
        if (HEAD_SIGNAL.test(line)) headerSignal = true;
        closeBlk();
        if (cur && cur.blocks.length) closeGroup();
        continue;
      }
      const qm = line.match(QSTART);
      if (qm && !(qm[2] || '').match(/^\d/)) {
        if (!cur) cur = { transcript: [], blocks: [] };
        closeBlk();
        blk = [line]; blkHasOpt = OPTLINE.test(line);
        continue;
      }
      if (blk && (ANSLINE.test(line) || OPTLINE.test(line))) { blk.push(line); blkHasOpt = true; continue; }
      if (blk && !blkHasOpt) { blk.push(line); continue; }
      if (blk && blkHasOpt) { closeGroup(); cur = { transcript: [line], blocks: [] }; continue; }
      if (!cur) cur = { transcript: [], blocks: [] };
      cur.transcript.push(line);
    }
    closeGroup();
    const speakerTurns = (text.match(/[男女]\s*[：:]/g) || []).length;
    if (!headerSignal && !(speakerTurns >= 2 && groups.length >= 2)) return null;
    if (!groups.length) return null;
    const out = [];
    let tempTotal = 0;
    for (const g of groups) {
      const transcript = cleanInline(g.transcript.join(' '));
      if (!g.blocks.length || hanCount(transcript) < 12) return null;
      const r = parseExamTextCore(g.blocks.map(b => b.join('\n')).join('\n'));
      if (r.questions.length !== g.blocks.length) return null;
      if (!r.questions.every(q => (q.type === 'mc' && (q.options || []).length >= 2) || q.type === 'tf')) return null;
      tempTotal += r.tempAnsCount || 0;
      const subs = r.questions.map(q => {
        if (q.type === 'tf') return { type: 'tf', sourceNo: q.sourceNo, text: q.text || '', options: [], answer: q.answer === 'false' ? 'false' : 'true', points: Number(q.points) || 1 };
        let a = q.answer;
        if (a === '' || a === undefined || a === null) { a = '0'; tempTotal++; }
        return { type: 'mc', sourceNo: q.sourceNo, text: q.text || '', options: (q.options || []).slice(), answer: String(a), points: Number(q.points) || 1 };
      });
      out.push(mkListening(transcript, subs));
    }
    const totalSubs = out.reduce((s2, q) => s2 + q.subs.length, 0);
    if (totalSubs < 2) return null;
    const warnings = [];
    if (tempTotal > 0) warnings.push(out.length + ' câu Nghe hiểu (' + totalSubs + ' câu con) chưa có đáp án in trong file — đã để tạm đáp án A cho các câu con thiếu đáp án, hãy kiểm tra lại đáp án đúng trong trình soạn');
    return { questions: out, skipped: [], warnings, total: out.length, preambleText: '', tempAnsCount: tempTotal };
  }

  // ---------- (C) muc nghe ma cac LUA CHON LA HINH (file docx nhung hinh) --
  // Moi muc danh so chi gom cac dong danh dau [[IMG:...]] trich tu file,
  // khong co lua chon chu -> gom thanh MOT nhom nghe voi cac cau con dang
  // 'pic' (giu nguyen ten file hinh da luu luc trich). Dieu kien chat: tieu
  // de truoc muc dau tien co dau hieu nghe, >= 2 muc, moi muc 2-6 hinh, so
  // muc lien tiep sau khi sap xep (trich hai cot co the xao thu tu), khong
  // muc nao co lua chon chu. Co dong "Đáp án: B" in kem thi ap theo vi tri
  // hinh; khong co thi de tam hinh A + canh bao nhu cac dang khac.
  function tryPicSubs() {
    if (!/\[\[IMG:/.test(text)) return null;
    const MARK_RE = /(^|[\s\u3000])(\d{1,3})\s*[．.、)）]\s*/g;
    const cands = [];
    let mm;
    while ((mm = MARK_RE.exec(text))) cands.push({ num: parseInt(mm[2], 10), start: mm.index + mm[1].length, end: mm.index + mm[0].length });
    if (cands.length < 2) return null;
    const head = text.slice(0, cands[0].start);
    if (!HEAD_SIGNAL.test(head)) return null;
    if (head.replace(/\s+/g, '').length > 200) return null;
    const items = [];
    const seen = new Set();
    for (let i = 0; i < cands.length; i++) {
      const from = cands[i].end;
      const to = i + 1 < cands.length ? cands[i + 1].start : text.length;
      const chunk = text.slice(from, to);
      const imgs = [...chunk.matchAll(/\[\[IMG:([^\]]+)\]\]/g)].map(x => x[1]);
      if (imgs.length < 2 || imgs.length > 6) return null;
      if (seen.has(cands[i].num)) return null;
      seen.add(cands[i].num);
      const rest = chunk.replace(/\[\[IMG:[^\]]+\]\]/g, ' ').replace(/\s+/g, ' ').trim();
      let answer = null;
      const am = rest.match(/(?:đáp\s*án|answer)\s*[:：]\s*([A-Fa-f])/i);
      if (am) answer = am[1].toUpperCase().charCodeAt(0) - 65;
      const restNoAns = rest.replace(/(?:đáp\s*án|answer)\s*[:：]\s*[A-Fa-f]/i, '').trim();
      if (/(^|\s)[A-F][．.、)）]/.test(restNoAns)) return null;
      if (restNoAns.length > 60) return null;
      items.push({ num: cands[i].num, images: imgs, answer, text: restNoAns });
    }
    items.sort((a, b) => a.num - b.num);
    for (let i = 1; i < items.length; i++) if (items[i].num !== items[i - 1].num + 1) return null;
    let temp = 0;
    const subs = items.map(it => {
      if (it.answer !== null && it.answer < it.images.length) return { type: 'pic', sourceNo: it.num, text: it.text || '', images: it.images, answer: String(it.answer), points: 1 };
      temp++;
      return { type: 'pic', sourceNo: it.num, text: it.text || '', images: it.images, answer: '0', points: 1 };
    });
    const warnings = ['Câu Nghe hiểu từ file chưa có file âm thanh/transcript — hãy tải file ghi âm hoặc gõ lời thoại vào ô "đoạn chữ để trang đọc" trong trình soạn'];
    if (temp > 0) warnings.push('1 câu Nghe hiểu (' + subs.length + ' câu con chọn hình) chưa có đáp án in trong file — đã để tạm hình A cho mỗi câu con, hãy chọn lại hình đúng trong trình soạn');
    const skipped = ['Tiêu đề phần (đã bỏ qua): "' + cleanInline(head).slice(0, 60) + '"'];
    return { questions: [mkListening('', subs)], skipped, warnings, total: 1 + skipped.length, preambleText: '', tempAnsCount: temp };
  }

  return tryOptionsOnly() || tryPicSubs() || tryTranscript();
}

// DONG KHOA GON O CUOI FILE: nhieu de in dap an thanh mot day gon o cuoi
// trang, dang "89．D 90．A 91．B 92．D" (so cau + dau cham tron/dung + chu
// cai, lien tiep tang dan). Dong nay thuong bi trich thanh mot phan cua lua
// chon cuoi cung. Tach no ra truoc khi phan tich, phan tich xong thi ap dap
// an theo SO CAU in goc cho moi cau/cau con trac nghiem; neu khong khop cau
// nao thi bo qua va phan tich lai van ban goc nguyen ven (giu tuong thich).
function extractTrailingKey(text) {
  const trimmed = String(text || '').replace(/\s+$/, '');
  const m = trimmed.match(/((?:\d{1,3}[．.、]\s*[A-Fa-f](?:[\s,，、]+|$))+)$/);
  if (!m) return null;
  const start = trimmed.length - m[0].length;
  if (start > 0 && !/\s/.test(trimmed[start - 1])) return null;
  let entries = [];
  try { entries = (parseAnswerKey(m[0]).entries || []).filter(e => e.letter !== undefined && e.letter !== null); } catch (e) { return null; }
  if (entries.length < 2) return null;
  for (let i = 1; i < entries.length; i++) if (entries[i].no <= entries[i - 1].no) return null;
  return { entries, stripped: trimmed.slice(0, start).replace(/\s+$/, '') };
}
function applyTrailingKey(result, entries) {
  const map = new Map(entries.map(e => [e.no, e.letter]));
  let applied = 0;
  const visit = q => {
    if (!q) return;
    if (q.sourceNo !== undefined && q.sourceNo !== null && map.has(q.sourceNo)) {
      const li = map.get(q.sourceNo);
      if ((q.type === 'mc' || q.type === 'pic-mc') && Array.isArray(q.options) && li < q.options.length) { q.answer = String(li); applied++; }
      else if (q.type === 'pic' && Array.isArray(q.images) && li < q.images.length) { q.answer = String(li); applied++; }
    }
    (q.subs || []).forEach(visit);
    (q.blanks || []).forEach(visit);
  };
  (result.questions || []).forEach(visit);
  return applied;
}

// DE NGHE CHI IN LUA CHON (de nghe HSK in tren giay): toan bo file chi gom
// cac muc danh so ma moi muc CHI co cac lua chon A-D lien tren mot dong,
// khong co than cau hoi (noi dung nam trong file nghe). Co the co dong tieu
// de phan nghe o dau hoac khong. Nhan thanh MOT cau nghe voi cac cau con
// trac nghiem than rong; file nghe/transcript de trong + canh bao nhu cac
// dang nghe thieu noi dung in khac; dap an chua co thi de tam A.
function detectOptionsOnlyListening(text) {
  let work = String(text || '');
  work = work.replace(/^\s*(?:[一二三四五六七八九十]+、\s*)?(?:听力|聽力)[^\n]{0,40}\n/, '');
  const QRE = /(^|[\s\u3000])(\d{1,3})[．.、]\s*/g;
  const cands = [];
  let m;
  while ((m = QRE.exec(work))) cands.push({ num: parseInt(m[2], 10), start: m.index + m[1].length, end: m.index + m[0].length });
  if (cands.length < 2) return null;
  let best = null;
  for (let s = 0; s < cands.length; s++) {
    const chain = [cands[s]];
    for (let k = s + 1; k < cands.length; k++) if (cands[k].num > chain[chain.length - 1].num) chain.push(cands[k]);
    if (chain.length < 2) continue;
    if (best && chain.length <= best.chain.length) continue;
    const parts = [];
    let valid = true;
    for (let i = 0; i < chain.length; i++) {
      const from = chain[i].end;
      const to = i + 1 < chain.length ? chain[i + 1].start : work.length;
      const split = splitInlineOptions(work.slice(from, to).trim(), true);
      if (!split || split.stem) { valid = false; break; }
      parts.push({ num: chain[i].num, options: split.options });
    }
    if (valid) best = { chain, parts };
  }
  if (!best) return null;
  if (work.slice(0, best.chain[0].start).replace(/\s+/g, '')) return null;
  const subs = best.parts.map(p => ({ type: 'mc', sourceNo: p.num, text: '', options: p.options, answer: '0', points: 1 }));
  const q = { id: uid(), type: 'listening', text: '', points: subs.length, options: [], answer: '', words: [], sentences: [], images: [], audioStored: '', audioText: '', givenWords: '', pool: [], items: [], passage: '', fileStored: '', fileName: '', fileKind: '', subs };
  const warnings = ['Câu Nghe hiểu từ file chưa có file âm thanh/transcript — hãy tải file ghi âm hoặc gõ lời thoại vào ô "đoạn chữ để trang đọc" trong trình soạn'];
  return { questions: [q], skipped: [], warnings, total: 1, preambleText: '', tempAnsCount: subs.length };
}

function parseExamText(rawText) {
const text0 = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const tk = extractTrailingKey(text0);
if (!tk) return parseExamTextPipeline(text0);
const r = parseExamTextPipeline(tk.stripped);
const applied = applyTrailingKey(r, tk.entries);
if (!applied) return parseExamTextPipeline(text0);
r.tempAnsCount = Math.max(0, (r.tempAnsCount || 0) - applied);
if (r.tempAnsCount === 0) r.warnings = (r.warnings || []).filter(w => !/tạm|chưa có đáp án|chưa thấy đáp án/.test(w));
r.warnings = r.warnings || [];
r.warnings.push('Đã áp đáp án từ dòng khóa ở cuối file cho ' + applied + ' câu.');
return r;
}

function parseExamTextPipeline(text) {
// Khoi passage-fill (doan van + cho trong (NN) + ngan hang chu cai) phai nhan
// dang TRUOC parser theo dong: khoa dap an in kem dang "76. E" bi parser loi
// hieu nham la cau hoi moi. detectPassageFill chi tra ket qua khi dung dinh
// dang chat (co ngan hang theo sau), cac file khac tra null va di tiep nhu cu.
const hk = detectHSKPaper(text);
if (hk) return hk;
const pf = detectPassageFill(text);
if (pf) return pf;
// Khoi NGHE (transcript + cau hoi, hoac chi lua chon nhu de nghe in tren
// giay) phai nhan truoc detectReading: doan transcript dai + toan cau mc
// se bi detectReading gom nham thanh cau doc hieu. detectListening dieu
// kien chat (dau hieu nghe trong tieu de / moc nguoi noi), file khac tra
// null va di tiep nhu cu.
const lo = detectOptionsOnlyListening(text);
if (lo) return lo;
const ln = detectListening(text);
if (ln) return ln;
// Khoi doc hieu (doan van dai + day cau trac nghiem danh so) cung phai gop
// lai truoc khi tra ket qua cua parser loi, neu khong doan van bi bo qua va
// cac cau con thanh cau mc doc lap. detectReading dieu kien chat, cac file
// khac tra null va di tiep nhu cu.
const rd = detectReading(text);
if (rd) return rd;
const r = parseExamTextCore(text);
if (r.questions.length) return r;
const t2 = inlineResegment(text);
if (t2 && t2 !== text) {
const r2 = parseExamTextCore(t2);
if (r2.questions.length) return r2;
}
return r;
}

// ----- Bo doc FILE DAP AN RIENG -----
// Giao vien soan khoa dap an trong MOT file rieng (khong chen vao file noi dung),
// tai len trong trinh soan de trang tu thiet lap dap an dung theo SO CAU.
// Cac dang ghi khoa pho bien cua de HSK:
//   tung so: "1. A" / "1-A" / "1：A" / "1、A" / "1 A" / viet lien "1A 2B 3C"
//   theo day: "76-80: E D C B A" hoac "1-5 A B C D E"
//   dung/sai cho cau TF: "3. 对" / "4、√" / "5. Sai" (map sang true/false)
// Tra ve { entries: [{no, letter} | {no, tf}], unknown: [dong khong hieu duoc] }.
// letter la chi so 0-based cua lua chon. So bi ghi trung: giu khoa thay dau tien
// (nhat quan voi khoa in kem trong detectPassageFill).
function parseAnswerKey(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const map = new Map();
  const unknown = [];
  const truncK = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  const okNo = n => Number.isInteger(n) && n >= 1 && n <= 999;
  const setL = (n, li) => { if (okNo(n) && !map.has(n)) map.set(n, { letter: li }); };
  const setT = (n, v) => { if (okNo(n) && !map.has(n)) map.set(n, { tf: v }); };
  const TF_OF = t => (t === '对' || t === '√' || t === '✓' || /^(đúng|true|t)$/i.test(t));
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\t/g, ' ').trim();
    if (!line) continue;
    let matched = false;
    let rangeShape = false;
    const rm = line.match(/(\d{1,3})\s*[-–—~～]\s*(\d{1,3})\s*[：:]?\s*(.*)$/);
    if (rm) {
      const lo = parseInt(rm[1], 10), hi = parseInt(rm[2], 10), rest = rm[3] || '';
      const cnt = hi - lo + 1;
      if (cnt >= 2 && cnt <= 60) {
        rangeShape = true;
        const letters = rest.match(/[A-F]/g) || [];
        if (letters.length === cnt) { for (let n = lo; n <= hi; n++) setL(n, letters[n - lo].charCodeAt(0) - 65); matched = true; }
        if (!matched) {
          const tfs = rest.match(/对|错|√|×|✓|✗/g) || [];
          if (tfs.length === cnt) { for (let n = lo; n <= hi; n++) setT(n, TF_OF(tfs[n - lo])); matched = true; }
        }
      }
    }
    if (!matched && !rangeShape) {
      const hits = [];
      const LRE = /(\d{1,3})\s*[.．、:：\-–—]?\s*([A-F])(?![\u4e00-\u9fffA-Za-z])/g;
      let m;
      while ((m = LRE.exec(line))) hits.push({ at: m.index, no: parseInt(m[1], 10), letter: m[2].charCodeAt(0) - 65 });
      const TRE = /(\d{1,3})\s*[.．、:：\-–—]?\s*(对|错|√|×|✓|✗|Đúng|Sai|True|False|T|F)(?![\u4e00-\u9fffA-Za-z])/gi;
      while ((m = TRE.exec(line))) hits.push({ at: m.index, no: parseInt(m[1], 10), tf: TF_OF(m[2]) });
      hits.sort((a, b) => a.at - b.at);
      for (const h of hits) {
        if (!okNo(h.no)) continue;
        if (h.letter !== undefined) setL(h.no, h.letter); else setT(h.no, h.tf);
        matched = true;
      }
    }
    if (!matched) {
      if (line.length <= 60 && /答案|answer\s*key|听力|阅读|写作|口语|第.{0,6}[部分题]|^key\b/i.test(line)) continue;
      if (unknown.length < 15) unknown.push(truncK(line, 80));
    }
  }
  // Luot quet TOAN VAN BAN cho dang LUOI SO-CHU (nhieu muc "N. X" tren mot
  // hang, xen tieu de phan bang chu Han, hoac bang Word tach so va chu cai
  // sang o/dong khac nhau): chi dien cac so con thieu - moi khoa cac luot
  // theo dong o tren da ghi deu thang (setL chi ghi khi chua co). Chi nhan
  // dau cham (. / fullwidth / 、) lam dau phan cach de khong cham dang day
  // "76-80: ..." (dung dau hai cham) va cac dang khoa cu.
  const GRE = /(\d{1,3})\s*[.．、]\s*([A-F])(?![\u4e00-\u9fffA-Za-z])/g;
  let gm;
  while ((gm = GRE.exec(text))) setL(parseInt(gm[1], 10), gm[2].charCodeAt(0) - 65);
  const entries = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([no, v]) => v.letter !== undefined ? { no, letter: v.letter } : { no, tf: v.tf });
  // Bo cac dong manh vun (chi gom so/dau cham/khoang trang, hoac mot chu cai
  // dung mot minh - thuong la o bang bi tach cot) khoi danh sach khong hieu.
  const cleanUnknown = unknown.filter(l => !/^[\d\s.．、:：\-–—~～]+$/.test(l) && !/^[A-F]$/i.test(l));
  return { entries, unknown: cleanUnknown };
}
// ---------- API ----------
// Lam sach + kiem tra mot muc LUYEN NGHE (Hoi thoai / Nghe theo nhac) tu body
// giao vien gui. existing: ban ghi dang sua (PUT) de giu file am thanh cu khi
// khong tai file moi. Tra { error } hoac { value } dung de luu vao db.listenItems.
function cleanListenItem(b, existing) {
  b = b || {};
  const kind = b.kind !== undefined ? String(b.kind) : (existing ? existing.kind : 'dialogue');
  if (!['dialogue', 'song'].includes(kind)) return { error: 'Loại nội dung nghe không hợp lệ.' };
  const title = String(b.title !== undefined ? b.title : (existing ? existing.title : '') || '').trim().slice(0, 160);
  if (!title) return { error: 'Nhập tiêu đề trước đã.' };
  const levelId = String(b.levelId !== undefined ? b.levelId : (existing ? existing.levelId : '') || '');
  // Hoi thoai MAU (sample) hien thi MOI cap nen khong doi cap hop le; hoi
  // thoai thuong chia theo cap nen bat buoc co cap hop le; bai hat NGHE CHUNG
  // cho moi cap nen khong kiem tra cap (levelId cu cua bai hat trong db giu
  // nguyen nhung khong con dung de loc / hien thi nua).
  const isSampleDlg = kind === 'dialogue' && (!!b.sample || !!(existing && existing.sample));
  if (kind !== 'song' && !isSampleDlg && !db.levels.some(l => l.id === levelId)) return { error: 'Cấp độ không tồn tại.' };
  const transcript = String(b.transcript !== undefined ? b.transcript : (existing ? existing.transcript : '') || '').slice(0, 20000);
  const audioExtOk = s => ['mp3', 'm4a', 'wav', 'ogg'].includes((String(s || '').split('.').pop() || '').toLowerCase());
  if (kind === 'dialogue') {
    const audio = String(b.audio !== undefined ? b.audio : (existing ? existing.audio : '') || '');
    if (!audio) return { error: 'Chọn file âm thanh cho hội thoại trước đã.' };
    if (!audioExtOk(audio)) return { error: 'File âm thanh phải là mp3, m4a, wav hoặc ogg.' };
    return { value: { kind, title, levelId, source: 'file', audio, url: '', transcript, ...(isSampleDlg ? { sample: true } : {}) } };
  }
  const source = b.source !== undefined ? String(b.source) : (existing ? existing.source : 'file');
  if (!['file', 'link'].includes(source)) return { error: 'Nguồn phát không hợp lệ.' };
  if (source === 'file') {
    const audio = String(b.audio !== undefined ? b.audio : (existing ? existing.audio : '') || '');
    if (!audio) return { error: 'Chọn file âm thanh cho bài hát trước đã.' };
    if (!audioExtOk(audio)) return { error: 'File âm thanh phải là mp3, m4a, wav hoặc ogg.' };
    return { value: { kind, title, levelId, source, audio, url: '', transcript } };
  }
  const url = String(b.url !== undefined ? b.url : (existing ? existing.url : '') || '').trim().slice(0, 1000);
  if (!/^https?:\/\//i.test(url)) return { error: 'Dán link bắt đầu bằng http:// hoặc https:// nhé.' };
  return { value: { kind, title, levelId, source, audio: '', url, transcript } };
}
// ---------- HOI THOAI MAU (ban goc trong code, gieo vao db lan dau) ----------
// 3 doan hoi thoai mau cua muc Luyen nghe: file am thanh nam trong
// public/audio-samples/ (di kem ban giao), loi thoai + phien am pinyin
// o ngay duoi day. Khi server chay, cac doan mau duoc GIEO VAO db.listenItems
// nhu muc hoi thoai that (xem seedSampleDialogues ben duoi) — tu do giao vien
// SUA / XOA duoc nhu muc thuong: ban da sua nam trong db nen khong bi ban goc
// nay de len, doan da xoa duoc ghi vao db.deletedSampleIds nen khong tu moc
// lai sau khi khoi dong lai. Hoc vien MOI cap deu thay muc mau (co sample).
const SAMPLE_DIALOGUES = [
  { id: 'sample-dlg-1', kind: 'dialogue', sample: true, levelId: '', source: 'file', audio: '/audio-samples/hoi-thoai-mau-1.mp3', url: '', title: 'Hội thoại mẫu 1 — Chào hỏi 你好！', transcript: `小红：你好！我叫小红。你叫什么名字？
Xiǎohóng: Nǐ hǎo! Wǒ jiào Xiǎohóng. Nǐ jiào shénme míngzi?

小明：你好，小红！我叫小明。很高兴认识你。
Xiǎomíng: Nǐ hǎo, Xiǎohóng! Wǒ jiào Xiǎomíng. Hěn gāoxìng rènshi nǐ.

小红：我也很高兴认识你。你是哪国人？
Xiǎohóng: Wǒ yě hěn gāoxìng rènshi nǐ. Nǐ shì nǎ guó rén?

小明：我是越南人，我住在河内。你呢？
Xiǎomíng: Wǒ shì Yuènán rén, wǒ zhù zài Hénèi. Nǐ ne?

小红：我是中国人，我家在上海。你是学生吗？
Xiǎohóng: Wǒ shì Zhōngguó rén, wǒ jiā zài Shànghǎi. Nǐ shì xuésheng ma?

小明：是的，我是学生，我学习汉语。你做什么工作？
Xiǎomíng: Shì de, wǒ shì xuésheng, wǒ xuéxí Hànyǔ. Nǐ zuò shénme gōngzuò?

小红：我是老师，我教英语。
Xiǎohóng: Wǒ shì lǎoshī, wǒ jiào Yīngyǔ.

小明：太好了！以后我们一起学习吧。
Xiǎomíng: Tài hǎo le! Yǐhòu wǒmen yìqǐ xuéxí ba.` },
  { id: 'sample-dlg-2', kind: 'dialogue', sample: true, levelId: '', source: 'file', audio: '/audio-samples/hoi-thoai-mau-2.mp3', url: '', title: 'Hội thoại mẫu 2 — Ở quán trà sữa 奶茶店', transcript: `小红：欢迎光临！你想喝点儿什么？
Xiǎohóng: Huānyíng guānglín! Nǐ xiǎng hē diǎnr shénme?

小明：我想喝一杯珍珠奶茶。
Xiǎomíng: Wǒ xiǎng hē yì bēi zhēnzhū nǎichá.

小红：要大杯还是小杯？
Xiǎohóng: Yào dà bēi háishi xiǎo bēi?

小明：大杯。还要少糖，少冰。
Xiǎomíng: Dà bēi. Hái yào shǎo táng, shǎo bīng.

小红：好的。还要吃点儿什么吗？
Xiǎohóng: Hǎo de. Hái yào chī diǎnr shénme ma?

小明：再来一块巧克力蛋糕。一共多少钱？
Xiǎomíng: Zài lái yí kuài qiǎokèlì dàngāo. Yígòng duōshao qián?

小红：一共三十五块钱。请这边付钱。
Xiǎohóng: Yígòng sānshíwǔ kuài qián. Qǐng zhè biān fù qián.

小明：好的，给你。谢谢！
Xiǎomíng: Hǎo de, gěi nǐ. Xièxie!` },
  { id: 'sample-dlg-3', kind: 'dialogue', sample: true, levelId: '', source: 'file', audio: '/audio-samples/hoi-thoai-mau-3.mp3', url: '', title: 'Hội thoại mẫu 3 — Mua quần áo 买衣服', transcript: `小明：你好！这件衣服多少钱？
Xiǎomíng: Nǐ hǎo! Zhè jiàn yīfu duōshao qián?

小红：这件二百五十块。
Xiǎohóng: Zhè jiàn èrbǎi wǔshí kuài.

小明：太贵了！便宜一点儿，行吗？
Xiǎomíng: Tài guì le! Piányi yìdiǎnr, xíng ma?

小红：好吧，二百块，怎么样？
Xiǎohóng: Hǎo ba, èrbǎi kuài, zěnmeyàng?

小明：这件衣服有红色的吗？
Xiǎomíng: Zhè jiàn yīfu yǒu hóngsè de ma?

小红：有。你要大号还是小号？
Xiǎohóng: Yǒu. Nǐ yào dà hào háishi xiǎo hào?

小明：我要大号。我可以试一下吗？
Xiǎomíng: Wǒ yào dà hào. Wǒ kěyǐ shì yíxià ma?

小红：当然可以。试衣间在那边。
Xiǎohóng: Dāngrán kěyǐ. Shìyījiān zài nà biān.` }
];
function allListenItems() { return db.listenItems; }
// Gieo cac doan hoi thoai mau vao db.listenItems trong lan chay dau tien
// (hoac khi db chua co chung): sau khi gieo, db la nguon su that duy nhat —
// giao vien sua/xoa ap dung ngay nhu muc thuong; doan da xoa nam trong
// db.deletedSampleIds nen khoi dong lai khong gieo lai; doan da sua giu
// nguyen ban sua trong db, khong bi ban goc trong code de len.
function seedSampleDialogues() {
  if (!Array.isArray(db.deletedSampleIds)) db.deletedSampleIds = [];
  let changed = false;
  for (const s of SAMPLE_DIALOGUES) {
    if (db.deletedSampleIds.includes(s.id)) continue;
    if (!db.listenItems.some(x => x.id === s.id)) { db.listenItems.push({ createdAt: now(), ...s }); changed = true; }
  }
  if (changed) saveDB();
}
seedSampleDialogues();
async function api(req, res, url) {
  const p = url.pathname;
  const seg = p.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;

  if (p === '/api/app-version') {
    // Ma phien ban BAN DUNG cua trang: ghep moc sua doi cua index.html +
    // server.js - deploy ban moi de file len Render la ca hai deu doi, ma
    // nay khac ngay; client tham do de tu tai lai trang sang ban moi.
    let v = '0';
    try { v = String(Math.floor(fs.statSync(path.join(PUB, 'index.html')).mtimeMs)) + '-' + String(Math.floor(fs.statSync(__filename).mtimeMs)); } catch (e) {}
    return sendJSON(res, 200, { v });
  }
  const reqUser = sessionUser(req);
  const reqPreview = reqUser ? previewOf(req) : null;
  // Nguoi dung "hieu luc" cho cac phan hoi doc: dang xem thu thi la hoc vien ao cua cap
  // xem thu (vai tro hoc vien, chua duoc cap quyen tai) — chi de hien thi va loc doc.
  const effOf = u => (u && reqPreview) ? { ...u, role: 'student', levelId: reqPreview.levelId } : u;
  if (p === '/api/me') {
    const u = effOf(reqUser);
    return sendJSON(res, 200, { user: u ? { email: u.email, name: u.name, displayName: u.displayName || '', picture: u.picture, role: u.role, levelId: u.levelId || '' } : null, devLogin: DEV_LOGIN, googleConfigured: !!(GID && GSECRET && BASE_URL), levels: allLevelsJSON(), preview: reqPreview ? { levelId: reqPreview.levelId } : null });
  }
  // Tham do dong bo nhe cho tinh nang tu cap nhat: tra rev du lieu + thong tin tai khoan
  // moi nhat cua CHINH nguoi goi (vai tro / cap do / quyen tai / ten hien thi).
  if (p === '/api/sync') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const u = effOf(reqUser);
    return sendJSON(res, 200, { rev: dataRev, me: { email: u.email, name: u.name, displayName: u.displayName || '', picture: u.picture, role: u.role, levelId: u.levelId || '' }, unreadCount: reqPreview ? 0 : (isTeacher(reqUser) ? (db.notifications || []).filter(n => !n.read && !n.forEmail).length : (db.notifications || []).filter(n => !n.read && n.forEmail === reqUser.email).length), mineRev: (!isTeacher(reqUser) && !reqPreview) ? mineSig(reqUser.email) : null, preview: reqPreview ? { levelId: reqPreview.levelId } : null, liveLessons: reqPreview ? [] : liveLessonIdsFor(u) });
  }
  // Dang XEM THU: chan moi thao tac ghi/quan tri (che do chi doc) — tru chinh hai
  // endpoint bat/tat xem thu. Chan that o server, khong chi an nut phia client.
  const pvStudentFlow = p === '/api/preview/start' || p === '/api/preview/stop' || p === '/api/me/level'
    || (seg[1] === 'exams' && seg[3] === 'start')
    || (seg[1] === 'attempts' && (seg[3] === 'answer' || seg[3] === 'finish' || seg[3] === 'listen-start'));
  if (reqPreview && method !== 'GET' && !pvStudentFlow) {
    return sendJSON(res, 403, { error: 'Đang xem thử như học viên — thao tác quản trị đang bị khóa. Hãy thoát xem thử để tiếp tục.' });
  }
  // Bat che do xem thu (chi giao vien that): luu co vao phien dang nhap, khong doi DB user.
  if (p === '/api/preview/start' && method === 'POST') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(reqUser)) return sendJSON(res, 403, { error: 'teacher' });
    const b = await readJSON(req);
    const lid = String(b.levelId || '');
    if (!db.levels.some(l => l.id === lid)) return sendJSON(res, 400, { error: 'Cấp độ không hợp lệ — bạn chọn lại cấp độ nhé.' });
    db.attempts = db.attempts.filter(a => !(a.preview && a.email === reqUser.email));
    sessionRec(req).s.preview = { levelId: lid };
    saveDB();
    return sendJSON(res, 200, { ok: true, preview: { levelId: lid } });
  }
  // Tat che do xem thu: xoa co khoi phien, quyen giao vien tro lai ngay lap tuc.
  if (p === '/api/preview/stop' && method === 'POST') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const r = sessionRec(req);
    if (r && r.s.preview) { delete r.s.preview; }
    db.attempts = db.attempts.filter(a => !(a.preview && a.email === reqUser.email));
    saveDB();
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/me/name' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    const b = await readJSON(req);
    const name = String(b.name || '').trim().slice(0, 80);
    if (!name) return sendJSON(res, 400, { error: 'empty name' });
    // levelId tuy chon: hoc vien TU CHON CAP ngay trong luong thiet lap ban dau
    // (man hinh nhap ten, hoac man hinh chon cap cho tai khoan cu chua co cap).
    // Chi nhan cap co that trong he thong — cap bia thi tu choi than thien.
    const lid = (b.levelId === undefined || b.levelId === null) ? '' : String(b.levelId);
    if (lid !== '' && !db.levels.some(l => l.id === lid)) return sendJSON(res, 400, { error: 'Cấp độ không hợp lệ — bạn chọn lại cấp độ nhé.' });
    // Chi ap dung khi thiet lap CHUA hoan tat (chua co du ca ten hien thi + cap) va
    // khong phai giao vien. Da vao hoc roi thi bo qua levelId gui len: hoc vien khong
    // tu doi cap qua endpoint nay — giao vien dieu chinh trong muc Tai khoan.
    const setupDone = !!String(u.displayName || '').trim() && !!u.levelId;
    // CHAN TRUNG (TEN HIEN THI, CAP DO) giua cac HOC VIEN: danh sach Ket qua quan ly
    // theo tung hoc vien, nen trong CUNG MOT CAP DO hai tai khoan hoc vien khac nhau
    // khong duoc trung ten hien thi (so theo khoa normNameKey: khong phan biet
    // hoa/thuong, bo dau tieng Viet, gop khoang trang). Trung ten o CAP KHAC thi duoc
    // phep. Cap do dich cua lan luu nay: cap vua chon khi thiet lap chua xong (form
    // nhap ten / man hinh chon cap), nguoc lai la cap hien tai cua hoc vien. Chi ap
    // cho HOC VIEN: ten giao vien khong lam chuan chan hoc vien va nguoc lai. Cap
    // (ten, cap dich) khong doi so voi ban dang luu thi bo qua — khong tu chan minh,
    // ke ca du lieu cu da trung san tu truoc; chi chan khi lan doi nay TAO trung moi.
    if (!isTeacher(u)) {
      const targetLevel = (lid !== '' && !setupDone) ? lid : (u.levelId || '');
      const unchanged = normNameKey(name) === normNameKey(u.displayName) && targetLevel === (u.levelId || '');
      if (!unchanged && nameLevelTaken(u.email, name, targetLevel)) return sendJSON(res, 409, { error: dupNameMsg(targetLevel) });
    }
    if (lid !== '' && !setupDone && !isTeacher(u)) u.levelId = lid;
    u.displayName = name; saveDB();
    return sendJSON(res, 200, { email: u.email, name: u.name, displayName: u.displayName, picture: u.picture, role: u.role, levelId: u.levelId || '' });
  }
  // Hoc vien TU DOI CAP DO cua minh (giao vien van xep cap trong muc Tai khoan).
  // Dang xem thu: doi CAP XEM THU trong phien, khong dong vao cap that cua giao vien.
  // Giao vien ngoai xem thu goi endpoint nay -> 403. Cap khong ton tai -> 400.
  if (p === '/api/me/level' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    const b = await readJSON(req);
    const lid = String(b.levelId || '');
    if (!lid || !db.levels.some(l => l.id === lid)) return sendJSON(res, 400, { error: 'Cấp độ không hợp lệ — bạn chọn lại cấp độ nhé.' });
    if (reqPreview) {
      sessionRec(req).s.preview = { levelId: lid };
      saveDB();
      return sendJSON(res, 200, { ok: true, levelId: lid, preview: true });
    }
    if (isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    // Hoc vien TU DOI CAP cung phai qua kiem tra trung (ten, cap): o cap dich da co
    // hoc vien khac trung ten hien thi voi minh thi chan doi cap va bao ro ly do,
    // thay vi de lot trang thai trung ten trong cung mot cap.
    if (lid !== (u.levelId || '') && nameLevelTaken(u.email, u.displayName, lid)) return sendJSON(res, 409, { error: dupNameMsg(lid) });
    u.levelId = lid; saveDB();
    return sendJSON(res, 200, { ok: true, levelId: lid });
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

  // Nhap de tu file (.docx / .txt / .pdf) — CHI giao vien. Server chi phan tich va tra
  // ban nhap cau hoi; file khong luu xuong dia, de khong tu luu (giao vien xem lai roi Luu).

// NGUYEN TAC PHANG cho luong NHAP TOAN DE tu file (giao vien yeu cau): moi
// muc danh so trong file goc thanh MOT CAU DOC LAP — khong gom cau cha/con.
// Nhom nghe -> cac cau doc lap + file nghe CHUNG o cap de (listenStored /
// listenText tra kem ket qua nhap). Nhom DOC va cau DIEN-CAU nhieu cho
// trong thi GOM NHOM (Tri chot 01/12): giu nguyen cau nhom (1 bai doan +
// cac cau con / cho trong mang sourceNo goc) de bai doan chi hien MOT lan
// khi lam bai; chi nhom doc co cau con khac loai (vd chon hinh) moi tach
// phang nhu truoc.
// Cac luong giao vien chu dong gom nhom (tai file noi dung vao MOT cau
// nghe/doc dang soan) KHONG di qua ham nay — giu nguyen co che nhom.
function flattenImported(parsed) {
  const out = [];
  let listenStored = '', listenText = '';
  const flatSub = (parent, sub) => {
    const base = { points: sub.points != null ? sub.points : 1 };
    if (sub.sourceNo != null) base.sourceNo = sub.sourceNo;
    if (sub.type === 'pic') {
      out.push({ ...base, type: 'listen-picture', text: sub.text || '', images: sub.images || [], answer: sub.answer != null ? sub.answer : 0 });
      return;
    }
    const q = { ...base, type: (sub.type === 'tf' || sub.type === 'fill') ? sub.type : 'mc', text: sub.text || '' };
    if (q.type === 'mc') { q.options = sub.options || []; q.answer = sub.answer != null ? sub.answer : 0; }
    if (q.type === 'tf') q.answer = sub.answer === true;
    if (q.type === 'fill') q.answer = sub.answer || '';
    if (parent.passage) q.passage = parent.passage;
    if (parent.fileStored) { q.fileStored = parent.fileStored; q.fileName = parent.fileName || ''; q.fileKind = parent.fileKind || ''; }
    out.push(q);
  };
  for (const q of parsed.questions || []) {
    if (q.type === 'listening') {
      if (!listenStored && q.audioStored) listenStored = q.audioStored;
      if (!listenText && q.audioText) listenText = q.audioText;
      (q.subs || []).forEach(sb => flatSub(q, sb));
    } else if (q.type === 'reading') {
      // GOM NHOM BAI DOC: cac cau con deu la dang nhom doc ho tro (mc/tf/
      // fill) -> giu nguyen cau doc nhom; nhom co cau con khac loai (vd
      // chon hinh) hoac chi 1 cau con van tach phang nhu cu.
      const subs = q.subs || [];
      const groupable = subs.length > 1 && subs.every(sb => sb.type === 'mc' || sb.type === 'tf' || sb.type === 'fill');
      if (groupable) out.push(q);
      else subs.forEach(sb => flatSub(q, sb));
    } else if (q.type === 'passage-fill' && Array.isArray(q.blanks) && q.blanks.length > 1) {
      // GOM NHOM DIEN CAU: giu nguyen mot cau passage-fill nhom (doan van +
      // ngan hang chung + cac cho trong), khong tach thanh cau doc lap.
      out.push(q);
    } else out.push(q);
  }
  return { questions: out, listenStored, listenText };
}

  if (p === '/api/exams/import' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'Không đọc được dữ liệu tải lên.' });
    if (Number(req.headers['content-length'] || 0) > 11 * 1024 * 1024) return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' });
    let buf;
    try { buf = await readBody(req, 10 * 1024 * 1024); } catch (e) { return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' }); }
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'Chưa chọn file.' });
    const ext = (fp.filename.split('.').pop() || '').toLowerCase();
    if (!['txt', 'docx', 'pdf'].includes(ext)) return sendJSON(res, 400, { error: 'Chỉ nhận file .docx, .txt hoặc .pdf. Hãy kiểm tra lại file đã chọn.' });
    let text;
    try {
      // File .docx: trich ca HINH (luu vao uploads + chen dong danh dau vao
      // van ban) de bo nhan dang gan hinh vao cau hoi tuong ung (cac dang cau
      // co hinh o de). Dinh dang khac giu nguyen trich chu nhu cu.
      text = ext === 'docx'
        ? docxToTextWithImages(fp.data, (data, iext) => { const stored = uid() + '.' + iext; fs.writeFileSync(path.join(UPL, stored), data); return stored; })
        : extractExamText(fp.data, ext);
    } catch (e) { return sendJSON(res, 400, { error: (ext === 'docx' && e.message === 'docx') ? DOCX_BAD_MSG : e.message }); }
    if (text.replace(/\s+/g, '').length < 10) return sendJSON(res, 400, { error: 'Không đọc được nội dung nào trong file — file có thể bị hỏng hoặc trống.' });
    const parsedImp = parseExamText(text);
    const flatImp = flattenImported(parsedImp);
    return sendJSON(res, 200, { ...parsedImp, questions: flatImp.questions, listenStored: flatImp.listenStored, listenText: flatImp.listenText });
  }

  // Doc FILE DAP AN RIENG (.docx / .txt / .pdf) — CHI giao vien. Server chi doc
  // khoa dap an va tra ve danh sach {so cau -> dap an}; viec doi chieu + ap vao
  // de dang soan nam o phia client (de chua luu) — giao vien xem lai roi Luu de.
  if (p === '/api/exams/answer-key' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'Không đọc được dữ liệu tải lên.' });
    if (Number(req.headers['content-length'] || 0) > 11 * 1024 * 1024) return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' });
    let buf;
    try { buf = await readBody(req, 10 * 1024 * 1024); } catch (e) { return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' }); }
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'Chưa chọn file.' });
    const ext = (fp.filename.split('.').pop() || '').toLowerCase();
    if (!['txt', 'docx', 'pdf'].includes(ext)) return sendJSON(res, 400, { error: 'Chỉ nhận file .docx, .txt hoặc .pdf. Hãy kiểm tra lại file đã chọn.' });
    let text;
    try { text = extractExamText(fp.data, ext); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    if (text.replace(/\s+/g, '').length < 2) return sendJSON(res, 400, { error: 'Không đọc được nội dung nào trong file — file có thể bị hỏng hoặc trống.' });
    const key = parseAnswerKey(text);
    return sendJSON(res, 200, { entries: key.entries, unknown: key.unknown, count: key.entries.length });
  }

  // Nhan dang noi dung file cho cau DOC HIEU — CHI giao vien. Dung chung
  // extractExamText + parseExamText voi Nhap de: phan chu truoc cau hoi dau tien
  // la doan van (preambleText); cac cau hoi con nhan dang duoc (mc/tf/fill) tra
  // ve dang subs de trinh soan dien vao cau doc hieu. File khong luu xuong dia.
  if (p === '/api/exams/reading-recognize' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'Không đọc được dữ liệu tải lên.' });
    if (Number(req.headers['content-length'] || 0) > 11 * 1024 * 1024) return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' });
    let buf;
    try { buf = await readBody(req, 10 * 1024 * 1024); } catch (e) { return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' }); }
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'Chưa chọn file.' });
    const ext = (fp.filename.split('.').pop() || '').toLowerCase();
    if (!['txt', 'docx', 'pdf'].includes(ext)) return sendJSON(res, 400, { error: 'Chỉ nhận dạng được file .docx, .txt hoặc .pdf.' });
    let text;
    try { text = extractExamText(fp.data, ext); } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    if (text.replace(/\s+/g, '').length < 30) return sendJSON(res, 400, { error: 'Không trích được nội dung chữ từ file — nếu đây là PDF scan/ảnh chụp thì bản scan không có lớp chữ. Bạn thử dùng bản .docx hoặc .txt của tài liệu nhé.' });
    const parsed = parseExamText(text);
    const rdq = (parsed.questions || []).find(q => q.type === 'reading');
    if (rdq) {
      return sendJSON(res, 200, { passage: String(rdq.passage || '').trim(), subs: (rdq.subs || []).slice(0, 20).map(sb => ({ type: 'mc', sourceNo: sb.sourceNo, text: sb.text || '', options: (sb.options || []).slice(), answer: String(sb.answer === undefined || sb.answer === null || sb.answer === '' ? '0' : sb.answer), points: Number(sb.points) || 1 })), totalQuestions: 1, warnings: parsed.warnings || [], tempAnswers: (parsed.tempAnsCount || 0) > 0 });
    }
    const subs = [];
    for (const q of parsed.questions) {
      if (subs.length >= 20) break;
      if (q.type === 'mc') subs.push({ type: 'mc', sourceNo: q.sourceNo, text: q.text || '', options: (q.options || []).slice(), answer: (q.answer === '' || q.answer === undefined || q.answer === null) ? '0' : String(q.answer), points: Number(q.points) || 1 });
      else if (q.type === 'tf') subs.push({ type: 'tf', sourceNo: q.sourceNo, text: q.text || '', options: [], answer: q.answer === 'false' ? 'false' : 'true', points: Number(q.points) || 1 });
      else if (q.type === 'fill') subs.push({ type: 'fill', sourceNo: q.sourceNo, text: q.text || '', options: [], answer: String(q.answer || ''), points: Number(q.points) || 1 });
    }
    return sendJSON(res, 200, { passage: String(parsed.preambleText || '').trim(), subs, totalQuestions: parsed.questions.length, warnings: parsed.warnings || [], tempAnswers: (parsed.tempAnsCount || 0) > 0 });
  }

  // Nhan dang FILE NOI DUNG cua mot cau NGHE (nut "Tai file noi dung len"
  // trong trinh soan cau nghe): trich noi dung file roi tra ve danh sach
  // cau hoi con (trac nghiem / dung-sai / chon hinh) de trinh soan tu dien
  // vao nhom nghe dang soan. File .docx trich ca HINH NHUNG (co che
  // [[IMG:...]]) nen cac muc nghe co lua chon la hinh nhan thanh cau con
  // chon hinh. Song song voi /api/exams/reading-recognize cua cau doc hieu.
  if (p === '/api/exams/listening-recognize' && method === 'POST') {
    const u = sessionUser(req);
    if (!u) return sendJSON(res, 401, { error: 'login' });
    if (!isTeacher(u)) return sendJSON(res, 403, { error: 'teacher' });
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)$/); if (!bm) return sendJSON(res, 400, { error: 'Không đọc được dữ liệu tải lên.' });
    if (Number(req.headers['content-length'] || 0) > 11 * 1024 * 1024) return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' });
    let buf;
    try { buf = await readBody(req, 10 * 1024 * 1024); } catch (e) { return sendJSON(res, 400, { error: 'File quá lớn — chỉ nhận file tối đa 10MB.' }); }
    const parts = parseMultipart(buf, bm[1].trim());
    const fp = parts.find(x => x.name === 'file' && x.filename);
    if (!fp) return sendJSON(res, 400, { error: 'Chưa chọn file.' });
    const ext = (fp.filename.split('.').pop() || '').toLowerCase();
    if (!['txt', 'docx', 'pdf'].includes(ext)) return sendJSON(res, 400, { error: 'Chỉ nhận dạng được file .docx, .txt hoặc .pdf.' });
    let text;
    try {
      text = ext === 'docx'
        ? docxToTextWithImages(fp.data, (data, iext) => { const stored = uid() + '.' + iext; fs.writeFileSync(path.join(UPL, stored), data); return stored; })
        : extractExamText(fp.data, ext);
    } catch (e) { return sendJSON(res, 400, { error: e.message }); }
    if (text.replace(/\s+/g, '').length < 10) return sendJSON(res, 400, { error: 'Không trích được nội dung chữ từ file — nếu đây là PDF scan/ảnh chụp thì bản scan không có lớp chữ. Bạn thử dùng bản .docx hoặc .txt của tài liệu nhé.' });
    const parsed = parseExamText(text);
    const subs = [];
    const pushMc = sb => subs.push({ type: 'mc', sourceNo: sb.sourceNo, text: sb.text || '', options: (sb.options || []).slice(), answer: (sb.answer === '' || sb.answer === undefined || sb.answer === null) ? '0' : String(sb.answer), points: Number(sb.points) || 1 });
    const pushTf = sb => subs.push({ type: 'tf', sourceNo: sb.sourceNo, text: sb.text || '', options: [], answer: sb.answer === 'false' ? 'false' : 'true', points: Number(sb.points) || 1 });
    const pushPic = sb => subs.push({ type: 'pic', sourceNo: sb.sourceNo, text: sb.text || '', images: (sb.images || []).slice(), answer: (sb.answer === '' || sb.answer === undefined || sb.answer === null) ? '0' : String(sb.answer), points: Number(sb.points) || 1 });
    for (const q of (parsed.questions || [])) {
      if (subs.length >= 20) break;
      if (q.type === 'listening' || q.type === 'reading') for (const sb of (q.subs || [])) { if (subs.length >= 20) break; if (sb.type === 'mc') pushMc(sb); else if (sb.type === 'tf') pushTf(sb); else if (sb.type === 'pic') pushPic(sb); }
      else if (q.type === 'mc') pushMc(q);
      else if (q.type === 'tf') pushTf(q);
      else if (q.type === 'listen-picture') pushPic(q);
    }
    return sendJSON(res, 200, { subs: subs.slice(0, 20), totalQuestions: (parsed.questions || []).length, warnings: parsed.warnings || [], tempAnswers: (parsed.tempAnsCount || 0) > 0 });
  }

  const u = needLogin(req, res); if (!u) return;


// ----- Noi dung doc tinh SUY RA TU SLIDE cua bai hoc -----
// Khi phat curriculum, server trich noi dung chu tu cac deck DA LUU cua bai
// hoc va chia vao dung cac phan san co (Hoi thoai / Tu vung / Ngu phap /
// Vi du / Han tu / Luyen tap) theo loai slide mau (truong tpl), gan vao
// lesson.fromSlides
// de client hoa vao sau noi dung giao vien nhap truc tiep. Vi suy ra tai thoi
// diem phat tu du lieu deck da luu nen luon khop ban luu moi nhat: giao vien
// sua slide + luu la hoc vien thay ngay; xoa deck la noi dung bien mat.
// Slide khong thuoc phan nao (bia bai, slide trang/tu do) thi bo qua,
// khong ep chia. KHU TRUNG voi noi dung bai hoc san co (deck von sinh
// tu du lieu bai hoc nen chia nguoc ve se nhan doi neu khong khu): hoi thoai
// theo cau chu, tu vung theo chu Han + pinyin, ngu phap theo tieu de mau,
// vi du theo cau chu, Han tu theo chu, luyen tap theo tung dong bai tap.
function slideHeadEl(els) {
  return els.find(e => e && e.type === 'text' && !e.grp && e.role === 'h' && typeof e.x === 'number' && Math.abs(e.x - 0.112) < 0.03 && typeof e.y === 'number' && Math.abs(e.y - 0.045) < 0.03) || null;
}
function slideGrpItems(els) {
  const order = [], byKey = {};
  for (const e of els) {
    if (!e || !e.grp) continue;
    if (!byKey[e.grp]) { byKey[e.grp] = []; order.push(e.grp); }
    byKey[e.grp].push(e);
  }
  return order.map(k => byKey[k]);
}
function slideSplitPair(t, sep) {
  const s = String(t || '');
  const i = s.indexOf(sep);
  if (i < 0) return [s.trim(), ''];
  return [s.slice(0, i).trim(), s.slice(i + sep.length).trim()];
}
function deriveLessonSlides(lesson, decks) {
  const out = { dialogue: [], vocab: [], grammar: [], examples: [], hanzi: [], practice: [] };
  const seen = { dialogue: new Set(), vocab: new Set(), grammar: new Set(), examples: new Set(), hanzi: new Set(), practice: new Set() };
  const norm = s => String(s || '').trim();
  for (const d of (lesson.dialogue || [])) seen.dialogue.add(norm(d.han));
  for (const w of (lesson.vocab || [])) seen.vocab.add(norm(w.han) + '|' + norm(w.pinyin));
  for (const g of (lesson.grammar || [])) seen.grammar.add(norm(g.pattern));
  for (const e of (lesson.examples || [])) seen.examples.add(norm(e.zh));
  for (const c of (lesson.hanzi || [])) seen.hanzi.add(norm(c.han));
  const junk = t => !t || t.includes('\u2026\u2026');
  for (const deck of (decks || [])) {
    if (!deck || deck.lessonId !== lesson.id) continue;
    for (const sl of (deck.slides || [])) {
      const els = (sl.elements || []).filter(e => e && e.type === 'text');
      if (sl.tpl === 'dialogue') {
        for (const g of slideGrpItems(els)) {
          const main = g.find(e => e.part === 'main'); if (!main) continue;
          const sub = g.find(e => e.part === 'sub');
          let who = '', han = norm(main.text);
          const ci = han.indexOf('\uFF1A') >= 0 ? han.indexOf('\uFF1A') : han.indexOf(':');
          if (ci > 0 && ci < 6) { who = han.slice(0, ci).trim(); han = han.slice(ci + 1).trim(); }
          if (junk(han) || seen.dialogue.has(han)) continue;
          seen.dialogue.add(han);
          const pr = sub ? slideSplitPair(sub.text, ' \u2014 ') : ['', ''];
          out.dialogue.push({ who, han, pinyin: pr[0], mean: pr[1] });
        }
      } else if (sl.tpl === 'vocab') {
        for (const g of slideGrpItems(els)) {
          const hanEl = g.find(e => e.part === 'han'); if (!hanEl) continue;
          const sub = g.find(e => e.part === 'sub');
          const han = norm(hanEl.text);
          const pr = sub ? slideSplitPair(sub.text, ' \u00B7 ') : ['', ''];
          const key = han + '|' + pr[0];
          if (junk(han) || seen.vocab.has(key)) continue;
          seen.vocab.add(key);
          out.vocab.push({ han, pinyin: pr[0], mean: pr[1] });
        }
      } else if (sl.tpl === 'grammar') {
        const head = slideHeadEl(els);
        const pat = els.find(e => e.role === 'h' && !e.grp && e !== head);
        const pattern = pat ? norm(pat.text) : '';
        if (junk(pattern) || seen.grammar.has(pattern)) continue;
        const expl = els.find(e => !e.grp && e.part !== 'xlabel' && e.role === 'b');
        const exs = [];
        for (const g of slideGrpItems(els)) {
          const ex = g.find(e => e.part === 'ex'); if (!ex) continue;
          const lines = String(ex.text || '').split('\n');
          const zh = norm(lines[0]);
          if (junk(zh)) continue;
          const pr = slideSplitPair(lines.slice(1).join(' ').trim(), ' \u2014 ');
          exs.push({ zh, pinyin: pr[0], vi: pr[1] });
        }
        seen.grammar.add(pattern);
        out.grammar.push({ pattern, explanation: expl ? norm(expl.text) : '', examples: exs });
      } else if (sl.tpl === 'examples') {
        for (const g of slideGrpItems(els)) {
          const zhEl = g.find(e => e.part === 'zh'); if (!zhEl) continue;
          const sub = g.find(e => e.part === 'sub');
          const zh = norm(zhEl.text);
          if (junk(zh) || seen.examples.has(zh)) continue;
          seen.examples.add(zh);
          const pr = sub ? slideSplitPair(sub.text, ' \u2014 ') : ['', ''];
          out.examples.push({ zh, pinyin: pr[0], vi: pr[1] });
        }
      } else if (sl.tpl === 'hanzi') {
        const gridItems = slideGrpItems(els).filter(g => g.some(e => e.part === 'han'));
        if (gridItems.length) {
          for (const g of gridItems) {
            const hanEl = g.find(e => e.part === 'han');
            const han = hanEl ? norm(hanEl.text) : '';
            if (junk(han) || seen.hanzi.has(han)) continue;
            const subEl = g.find(e => e.part === 'sub');
            const sub = subEl ? norm(subEl.text) : '';
            const cut = sub.indexOf(' · ');
            const hzv = (hanEl && hanEl.hz) || {};
            seen.hanzi.add(han);
            out.hanzi.push({ han, pinyin: cut >= 0 ? sub.slice(0, cut).trim() : sub, radical: hzv.radical || '', strokes: hzv.strokes || 0, mean: cut >= 0 ? sub.slice(cut + 3).trim() : '', examples: Array.isArray(hzv.examples) ? hzv.examples : [] });
          }
          continue;
        }
        const head = slideHeadEl(els);
        const hanEl = els.filter(e => e.role === 'h' && !e.grp && e !== head).sort((a, b) => (b.fs || 0) - (a.fs || 0))[0];
        const han = hanEl ? norm(hanEl.text) : '';
        if (junk(han) || seen.hanzi.has(han)) continue;
        const py = els.find(e => !e.grp && e.role === 'a');
        const c = { han, pinyin: py ? norm(py.text) : '', radical: '', strokes: 0, mean: '', examples: [] };
        for (const g of slideGrpItems(els)) {
          const line = g.find(e => e.part === 'line'); if (!line) continue;
          const t = norm(line.text);
          if (t.startsWith('Bộ thủ:')) { const r = t.slice(7).trim(); c.radical = (r === '\u2014') ? '' : r; }
          else if (t.startsWith('Số nét:')) { const n = parseInt(t.slice(7), 10); c.strokes = isNaN(n) ? 0 : n; }
          else if (t.startsWith('Nghĩa:')) c.mean = t.slice(6).trim();
          else if (t.startsWith('Từ ghép:')) c.examples = t.slice(8).split('\u00B7').map(s => s.trim()).filter(Boolean);
        }
        seen.hanzi.add(han);
        out.hanzi.push(c);
      } else if (sl.tpl === 'practice') {
        // Moi muc luyen tap la mot nhom co phan tu part 'q' (dong bai tap).
        // Tieu de slide (khong grp, khong part 'q') va phan tu trang tri bi
        // bo qua; dong mau chua sua (sau nhan "Cau N:" khong con noi dung
        // that) cung bo qua nhu quy uoc placeholder cua cac phan khac.
        const qs = [];
        for (const g of slideGrpItems(els)) {
          const q = g.find(e => e.part === 'q'); if (q) qs.push(q);
        }
        for (const e of els) if (!e.grp && e.part === 'q') qs.push(e);
        for (const q of qs) {
          const t = norm(q.text);
          const body = t.replace(/^Câu\s*\d+\s*[:：.]\s*/i, '');
          if (junk(t) || (!/[\p{L}\p{N}]/u.test(body) && !/_{2,}/.test(body)) || seen.practice.has(t)) continue;
          seen.practice.add(t);
          out.practice.push(t);
        }
      }
      // cover / slide trang / slide tu do (tpl khac): bo qua.
    }
  }
  return out;
}
  // ----- curriculum -----
  if (p === '/api/curriculum' && method === 'GET') {
    const levels = [...db.levels].sort((a, b) => a.order - b.order);
    if (isTeacher(u) && !reqPreview) return sendJSON(res, 200, { levels, lessons: [...db.lessons].sort((a, b) => a.order - b.order).map(l => ({ ...l, fromSlides: deriveLessonSlides(l, db.decks) })), typeWords: db.typeWords, listenItems: allListenItems(), decks: db.decks });
    // Hoc vien: chi thay bai hoc da xuat ban thuoc DUNG cap do cua minh (chi tiet bai hoc
    // cung lay tu danh sach nay nen cap khac khong lo du lieu); chua xep cap -> rong het.
    // Dang xem thu: loc theo cap xem thu nhu hoc vien that cua cap do.
    const lid = reqPreview ? reqPreview.levelId : (u.levelId || '');
    const visLessons = lid ? db.lessons.filter(l => l.published && l.levelId === lid).sort((a, b) => a.order - b.order) : [];
    const visIds = new Set(visLessons.map(l => l.id));
    return sendJSON(res, 200, {
      levels: lid ? levels.filter(l => l.id === lid) : [],
      lessons: visLessons.map(l => ({ ...l, fromSlides: deriveLessonSlides(l, db.decks) })),
      // KHOA XEM SLIDE: hoc vien chi nhan METADATA cua deck (ten, so slide,
      // quyen tai ve) — KHONG nhan noi dung slide. Noi dung slide chi chay
      // qua kenh phien truc tiep GET /api/live khi giao vien dang trinh chieu.
      decks: db.decks.filter(d => visIds.has(d.lessonId)).map(d => ({ id: d.id, lessonId: d.lessonId, title: d.title, allowDownload: !!d.allowDownload, transition: d.transition || 'fade', theme: d.theme || 'do-son', slideCount: (d.slides || []).length, slides: [] })),
      typeWords: db.typeWords,
      listenItems: allListenItems().filter(it => it.kind === 'song' || it.sample || (lid && it.levelId === lid))
    });
  }
  // ----- tu giao vien them cho Luyen go (luu trong db, khong ghi file bank tinh) -----
  if (p === '/api/type-words' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const lv = db.levels.find(x => x.id === b.levelId);
    if (!lv) return sendJSON(res, 404, { error: 'Cấp độ không tồn tại.' });
    const items = Array.isArray(b.items) ? b.items.slice(0, 500) : [];
    // BO QUET TRUNG TOAN KHO (chay phia server nen moi may deu cung ket qua):
    // quet ca 6 cap bank chuan + moi tu giao vien da them o moi cap, doi chieu
    // theo Han + pinyin. Pool Luyen go cua cap K la LUY KE cac cap 1..K nen:
    // (a) trung Han+pinyin o cap <= K (hoac chinh cap dich) -> CHAN, bao vi tri;
    // (b) chi trung o cap > K -> van them, kem canh bao trung khi len cap do;
    // (c) trung chu Han nhung khac pinyin o bat ky cap nao -> them, kem ghi chu.
    const K = levelNumOf(lv);
    const exactIdx = new Map();
    const hanIdx = new Map();
    const noteHit = (h, p, n, loc, lid) => {
      const k = h + '|' + p;
      if (!exactIdx.has(k)) exactIdx.set(k, []);
      exactIdx.get(k).push({ n, loc, lid });
      if (!hanIdx.has(h)) hanIdx.set(h, []);
      hanIdx.get(h).push({ p, loc });
    };
    for (let n = 1; n <= 6; n++) for (const w of bankEntriesForLevel(n)) noteHit(w.h, w.p, n, levelTitleForNum(n) + ' (kho chuẩn)', '');
    for (const w of db.typeWords) {
      const wl = db.levels.find(x => x.id === w.levelId);
      noteHit(w.h, w.p, wl ? levelNumOf(wl) : 0, (wl ? wl.title : 'cấp khác') + ' (từ giáo viên thêm)', w.levelId);
    }
    const added = [], skipped = [], warned = [];
    for (const it of items) {
      const h = String((it && it.h) || '').trim().slice(0, 40);
      const py = String((it && it.p) || '').trim().slice(0, 120);
      const v = String((it && it.v) || '').trim().slice(0, 300);
      if (!h || !py) { skipped.push({ h, p: py, reason: 'Thiếu chữ Hán hoặc pinyin' }); continue; }
      const k = h + '|' + py;
      const hits = exactIdx.get(k) || [];
      const hitLow = hits.filter(x => (x.lid && x.lid === lv.id) || (x.n > 0 && K > 0 && x.n <= K));
      if (hitLow.length) {
        const locs = [...new Set(hitLow.map(x => x.loc))].join(', ');
        skipped.push({ h, p: py, reason: 'Đã có ở ' + locs + ' — kho luyện lũy kế tới cấp này đã chứa từ này' });
        continue;
      }
      const notes = [];
      if (hits.length) {
        const locs = [...new Set(hits.map(x => x.loc))].join(', ');
        notes.push('Từ này đã có ở ' + locs + ' — khi lên cấp đó, kho luyện lũy kế sẽ có từ trùng');
      }
      const sameHan = (hanIdx.get(h) || []).filter(x => x.p !== py);
      if (sameHan.length) {
        const locs = [...new Set(sameHan.map(x => h + ' (' + x.p + ') ở ' + x.loc))].join(', ');
        notes.push('Chữ Hán này đã có với cách đọc khác: ' + locs);
      }
      const w = { id: uid(), levelId: lv.id, h, p: py, v, createdAt: now() };
      db.typeWords.push(w); added.push(w);
      noteHit(h, py, K, lv.title + ' (từ giáo viên thêm)', lv.id);
      if (notes.length) warned.push({ h, p: py, reason: notes.join('; ') });
    }
    if (added.length) saveDB();
    return sendJSON(res, 200, { added, skipped, warned, typeWords: db.typeWords });
  }
  if (seg[1] === 'type-words' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const before = db.typeWords.length;
    db.typeWords = db.typeWords.filter(w => w.id !== seg[2]);
    if (db.typeWords.length !== before) saveDB();
    return sendJSON(res, 200, { ok: true, typeWords: db.typeWords });
  }
  // ----- Luyen nghe: Hoi thoai + Nghe theo nhac (giao vien quan ly; hoc vien
  // chi doc qua /api/curriculum da loc theo cap). File am thanh tai qua
  // /api/uploads (pipeline san co, phat qua /uploads/ co Range de tua muot).
  if (p === '/api/listen-items' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const r = cleanListenItem(b, null);
    if (r.error) return sendJSON(res, 400, { error: r.error });
    const it = { id: uid(), createdAt: now(), ...r.value };
    db.listenItems.push(it); saveDB();
    return sendJSON(res, 200, { item: it, listenItems: allListenItems() });
  }
  if (seg[1] === 'listen-items' && seg[2] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const it = db.listenItems.find(x => x.id === seg[2]); if (!it) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    const r = cleanListenItem(b, it);
    if (r.error) return sendJSON(res, 400, { error: r.error });
    const oldAudio = it.audio;
    Object.assign(it, r.value); saveDB();
    // Doi file: xoa file am thanh cu khoi dia (neu khong con muc nao dung chung).
    if (oldAudio && oldAudio !== it.audio && !String(oldAudio).startsWith('/') && !db.listenItems.some(x => x.audio === oldAudio)) { try { fs.unlinkSync(path.join(UPL, path.basename(oldAudio))); } catch (e) {} }
    return sendJSON(res, 200, { item: it, listenItems: allListenItems() });
  }
  if (seg[1] === 'listen-items' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const it = db.listenItems.find(x => x.id === seg[2]); if (!it) return sendJSON(res, 404, { error: 'not found' });
    // Xoa muc MAU: ghi nho id vao db.deletedSampleIds de khoi dong lai
    // khong gieo lai doan da xoa (xoa la xoa that).
    if (it.sample || SAMPLE_DIALOGUES.some(s => s.id === it.id)) {
      if (!Array.isArray(db.deletedSampleIds)) db.deletedSampleIds = [];
      if (!db.deletedSampleIds.includes(it.id)) db.deletedSampleIds.push(it.id);
    }
    db.listenItems = db.listenItems.filter(x => x.id !== seg[2]);
    if (it && it.source === 'file' && it.audio && !String(it.audio).startsWith('/') && !db.listenItems.some(x => x.audio === it.audio)) { try { fs.unlinkSync(path.join(UPL, path.basename(it.audio))); } catch (e) {} }
    saveDB();
    return sendJSON(res, 200, { ok: true, listenItems: allListenItems() });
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
    const l = { id: uid(), levelId: b.levelId || (db.levels[0] || {}).id || '', title: String(b.title || 'Bài mới').slice(0, 160), order: Number(b.order) || 99, published: !!b.published, intro: String(b.intro || ''), vocab: Array.isArray(b.vocab) ? b.vocab : [], dialogue: Array.isArray(b.dialogue) ? b.dialogue : [], grammar: cleanGrammar(b.grammar), hanzi: cleanHanzi(b.hanzi), examples: cleanExamples(b.examples), files: [] };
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
    if (Array.isArray(b.grammar)) l.grammar = cleanGrammar(b.grammar);
    if (Array.isArray(b.hanzi)) l.hanzi = cleanHanzi(b.hanzi);
    if (Array.isArray(b.examples)) l.examples = cleanExamples(b.examples);
    saveDB(); return sendJSON(res, 200, l);
  }
  if (seg[1] === 'lessons' && seg[2] && !seg[3] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const l = db.lessons.find(x => x.id === seg[2]);
    if (l) for (const f of l.files) { try { fs.unlinkSync(path.join(UPL, f.stored)); } catch (e) {} }
    db.lessons = db.lessons.filter(x => x.id !== seg[2]);
    db.decks = db.decks.filter(d => d.lessonId !== seg[2]);
    for (const k of Object.keys(liveSessions)) if (liveSessions[k].lessonId === seg[2]) delete liveSessions[k];
    wakeChatWaiters();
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

  // ----- Bai giang SLIDE (deck): giao vien tao/sua/xoa; noi dung deck phat
  // cho hoc vien qua /api/curriculum (da loc theo bai hoc thay duoc). -----
  if (p === '/api/decks' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const lesson = db.lessons.find(x => x.id === b.lessonId);
    if (!lesson) return sendJSON(res, 404, { error: 'Bài học không tồn tại.' });
    const d = { id: uid(), lessonId: lesson.id, title: String(b.title || 'Bài giảng mới').slice(0, 160), slides: cleanDeckSlides(b.slides), allowDownload: false, transition: cleanDeckTransition(b.transition), theme: cleanDeckTheme(b.theme), createdAt: now(), updatedAt: now() };
    db.decks.push(d); saveDB(); return sendJSON(res, 200, d);
  }
  if (seg[1] === 'decks' && seg[2] && !seg[3] && method === 'PUT') {
    if (!needTeacher(req, res)) return;
    const d = db.decks.find(x => x.id === seg[2]); if (!d) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req);
    if (b.title !== undefined) d.title = String(b.title).slice(0, 160);
    if (b.lessonId !== undefined && db.lessons.some(x => x.id === b.lessonId)) d.lessonId = b.lessonId;
    if (Array.isArray(b.slides)) d.slides = cleanDeckSlides(b.slides);
    if (b.allowDownload !== undefined) d.allowDownload = !!b.allowDownload;
    if (b.transition !== undefined) d.transition = cleanDeckTransition(b.transition);
    if (b.theme !== undefined) d.theme = cleanDeckTheme(b.theme);
    d.updatedAt = now();
    saveDB(); return sendJSON(res, 200, d);
  }
  // Tai deck ve dang file HTML tu chua: MAC DINH KHOA — chi khi giao vien
  // bat allowDownload cho deck do hoc vien moi tai duoc; giao vien tai tu do.
  // Hoc vien cung chi tai duoc deck thuoc bai hoc da xuat ban cua cap minh.
  if (seg[1] === 'decks' && seg[2] && seg[3] === 'download' && method === 'GET') {
    const d = db.decks.find(x => x.id === seg[2]); if (!d) return sendJSON(res, 404, { error: 'not found' });
    const eu = effOf(u);
    if (!isTeacher(eu)) {
      if (!d.allowDownload) return sendJSON(res, 403, { error: 'Giáo viên chưa cho phép tải bài giảng này.' });
      const lesson = db.lessons.find(x => x.id === d.lessonId);
      if (!lesson || !lesson.published || lesson.levelId !== (eu.levelId || '')) return sendJSON(res, 403, { error: 'Bài giảng không thuộc cấp độ của bạn.' });
    }
    const html = deckExportHTML(d);
    const fname = (String(d.title || 'bai-giang').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim() || 'bai-giang') + '.html';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': 'attachment; filename="deck.html"; filename*=UTF-8\'\'' + encodeURIComponent(fname), 'Content-Length': Buffer.byteLength(html) });
    res.end(html);
    return;
  }
  if (seg[1] === 'decks' && seg[2] && !seg[3] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    db.decks = db.decks.filter(x => x.id !== seg[2]);
    for (const k of Object.keys(liveSessions)) if (liveSessions[k].deckId === seg[2]) delete liveSessions[k];
    wakeLiveWaiters();
    wakeChatWaiters();
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  // ----- Trinh chieu TRUC TIEP: giao vien dang ky phien khi trinh chieu,
  // hoc vien doc trang thai phien cua bai hoc de xem dung slide dang chieu. --
  if (p === '/api/live/start' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const lesson = db.lessons.find(x => x.id === b.lessonId);
    const deck = db.decks.find(x => x.id === b.deckId && x.lessonId === (lesson || {}).id);
    if (!lesson || !deck) return sendJSON(res, 404, { error: 'Bài học / bài giảng không tồn tại.' });
    // Bat dau phien moi = phien cu cua chinh giao vien nay ket thuc ngay.
    liveSessions[u.email] = { email: u.email, name: u.displayName || u.name || u.email, lessonId: lesson.id, deckId: deck.id, idx: Math.max(0, Math.min(deck.slides.length - 1, Number(b.idx) || 0)), step: Math.max(0, Number(b.step) || 0), ts: now(), viewers: {}, chat: [], chatSeq: 0 };
    wakeLiveWaiters();
    wakeChatWaiters();
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/slide' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const ls = liveSessions[u.email];
    if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    const b = await readJSON(req);
    const deck = db.decks.find(x => x.id === ls.deckId);
    const n = deck ? deck.slides.length : 1;
    ls.idx = Math.max(0, Math.min(n - 1, Number(b.idx) || 0));
    ls.step = Math.max(0, Number(b.step) || 0);
    ls.ts = now();
    wakeLiveWaiters();
    return sendJSON(res, 200, { ok: true, idx: ls.idx, step: ls.step });
  }
  if (p === '/api/live/ping' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const ls = liveSessions[u.email];
    if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    ls.ts = now();
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/stop' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    delete liveSessions[u.email];
    wakeLiveWaiters();
    wakeChatWaiters();
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live' && method === 'GET') {
    return sendJSON(res, 200, buildLivePayload(effOf(u), String(url.searchParams.get('lessonId') || '')));
  }
  // Long-poll: hoc vien dang xem truc tiep gui kem trang thai slide dang
  // xem; server giu yeu cau toi da LIVE_WAIT_MS va tra loi ngay khi phien
  // thay doi (xem wakeLiveWaiters). Het gio khong doi -> { timeout: true }.
  if (p === '/api/live/wait' && method === 'GET') {
    const w = { u: effOf(u), res, lessonId: String(url.searchParams.get('lessonId') || ''), idx: Number(url.searchParams.get('idx') || 0), step: Number(url.searchParams.get('step') || 0), deckId: String(url.searchParams.get('deckId') || ''), voice: url.searchParams.get('voice') === '1', settled: false, timer: null };
    if (!liveWaiterCheck(w)) {
      liveWaiters.add(w);
      w.timer = setTimeout(() => liveWaiterSettle(w, { timeout: true }), LIVE_WAIT_MS);
      const drop = () => { if (!w.settled) { w.settled = true; clearTimeout(w.timer); liveWaiters.delete(w); } };
      req.on('close', drop);
      res.on('close', drop);
    }
    return;
  }
  // ----- Tieng noi TRUC TIEP: signaling WebRTC qua polling HTTP -----
  // Chi giao vien cua phien moi bat/tat + phat tieng duoc; chi hoc vien da
  // dang nhap moi noi nghe duoc (moi endpoint deu qua needLogin o tren).
  if (p === '/api/live/voice/state' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const ls = liveSessions[u.email];
    if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    const b = await readJSON(req);
    const v = liveVoice(ls);
    v.on = !!b.on;
    if (!v.on) v.peers = {}; // tat micro = ngat moi ket noi tieng dang co
    ls.ts = now();
    wakeLiveWaiters();
    return sendJSON(res, 200, { ok: true, on: v.on });
  }
  if (p === '/api/live/voice/teacher-poll' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const ls = liveSessions[u.email];
    if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    const v = liveVoice(ls);
    voiceSweepPeers(ls);
    const offers = [], ice = {};
    for (const em of Object.keys(v.peers)) {
      const pr = v.peers[em];
      if (pr.offer && !pr.answered) offers.push({ student: em, name: pr.name, offer: pr.offer });
      if (pr.iceS.length) ice[em] = pr.iceS.splice(0, pr.iceS.length);
    }
    return sendJSON(res, 200, { ok: true, on: v.on, offers, ice, peers: Object.keys(v.peers), listeners: voiceListenerCount(ls) });
  }
  if (p === '/api/live/voice/answer' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const ls = liveSessions[u.email];
    if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    const b = await readJSON(req);
    const pr = liveVoice(ls).peers[String(b.student || '')];
    if (!pr) return sendJSON(res, 404, { error: 'Học viên đã thoát.' });
    if (b.answer && b.answer.sdp) { pr.answer = { type: 'answer', sdp: String(b.answer.sdp) }; pr.answered = true; }
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/voice/ice' && method === 'POST') {
    const b = await readJSON(req);
    const cand = b.candidate;
    // Candidate rong/null = dau hieu da het danh sach ICE, bo qua.
    if (!cand || typeof cand.candidate !== 'string' || !cand.candidate) return sendJSON(res, 200, { ok: true });
    const item = { candidate: cand.candidate, sdpMid: cand.sdpMid == null ? null : String(cand.sdpMid), sdpMLineIndex: cand.sdpMLineIndex == null ? null : Number(cand.sdpMLineIndex), usernameFragment: cand.usernameFragment == null ? null : String(cand.usernameFragment) };
    if (isTeacher(u)) {
      const ls = liveSessions[u.email];
      if (!ls || !liveActive(ls)) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
      const pr = liveVoice(ls).peers[String(b.student || '')];
      if (pr) { pr.iceT.push(item); if (pr.iceT.length > 200) pr.iceT.splice(0, pr.iceT.length - 200); }
      return sendJSON(res, 200, { ok: true });
    }
    const ls = liveForLesson(String(b.lessonId || ''));
    if (!ls) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    const pr = liveVoice(ls).peers[u.email];
    if (pr) { pr.iceS.push(item); if (pr.iceS.length > 200) pr.iceS.splice(0, pr.iceS.length - 200); pr.ts = Date.now(); }
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/voice/join' && method === 'POST') {
    const b = await readJSON(req);
    const ls = liveForLesson(String(b.lessonId || ''));
    if (!ls) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    if (ls.email === u.email) return sendJSON(res, 400, { error: 'Giáo viên không cần nối tiếng.' });
    const v = liveVoice(ls);
    if (!v.on) return sendJSON(res, 409, { error: 'Giáo viên chưa bật micro.' });
    if (!b.offer || !b.offer.sdp) return sendJSON(res, 400, { error: 'Thiếu offer.' });
    // Join lai = thay the hoan toan ket noi cu cua chinh hoc vien nay.
    v.peers[u.email] = { name: u.displayName || u.name || u.email, offer: { type: 'offer', sdp: String(b.offer.sdp) }, answer: null, answered: false, iceT: [], iceS: [], ts: Date.now() };
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/voice/poll' && method === 'POST') {
    const b = await readJSON(req);
    const ls = liveForLesson(String(b.lessonId || ''));
    if (!ls) return sendJSON(res, 200, { live: false, on: false });
    const v = liveVoice(ls);
    voiceSweepPeers(ls);
    const pr = v.peers[u.email];
    if (!v.on) return sendJSON(res, 200, { live: true, on: false, gone: !pr });
    if (!pr) return sendJSON(res, 200, { live: true, on: true, gone: true });
    pr.ts = Date.now();
    const out = { live: true, on: true, gone: false, answer: pr.answer || null, ice: pr.iceT.splice(0, pr.iceT.length) };
    if (pr.answer) pr.answer = null; // answer chi can gui mot lan
    return sendJSON(res, 200, out);
  }
  if (p === '/api/live/voice/leave' && method === 'POST') {
    const b = await readJSON(req);
    const ls = liveForLesson(String(b.lessonId || ''));
    if (ls) { const v = liveVoice(ls); if (v.peers[u.email]) delete v.peers[u.email]; }
    return sendJSON(res, 200, { ok: true });
  }
  // Hoc vien ghi danh dang xem truc tiep (nhip tim 2s tu man xem) / bao roi xem.
  // Chu phien (giao vien) khong tu ghi danh vao danh sach nguoi xem cua minh.
  if (p === '/api/live/view' && method === 'POST') {
    const b = await readJSON(req);
    const ls = liveForLesson(String(b.lessonId || ''));
    if (!ls) return sendJSON(res, 410, { error: 'Phiên trực tiếp đã kết thúc.' });
    if (ls.email !== u.email) {
      if (!ls.viewers) ls.viewers = {};
      ls.viewers[u.email] = { name: u.displayName || u.name || u.email, ts: Date.now() };
    }
    return sendJSON(res, 200, { ok: true });
  }
  if (p === '/api/live/view-leave' && method === 'POST') {
    const b = await readJSON(req);
    const ls = liveForLesson(String(b.lessonId || ''));
    if (ls && ls.viewers) delete ls.viewers[u.email];
    return sendJSON(res, 200, { ok: true });
  }

  // ----- CHAT trong phien truc tiep: gui tin / doc tin / cho tin moi
  // (long-poll). Chi nguoi dang trong phien moi dung duoc (chatAccessFor).
  if (p === '/api/live/chat' && method === 'POST') {
    const b = await readJSON(req);
    const acc = chatAccessFor(u, effOf(u), String(b.lessonId || ''));
    if (!acc) return sendJSON(res, 403, { error: 'Bạn không ở trong phiên trực tiếp này.' });
    const text = String(b.text == null ? '' : b.text).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text) return sendJSON(res, 400, { error: 'Tin nhắn trống.' });
    const ls = acc.ls;
    liveChat(ls);
    const msg = { n: (ls.chatSeq = (ls.chatSeq || 0) + 1), email: u.email, name: u.displayName || u.name || u.email, teacher: acc.teacher, text, ts: now() };
    ls.chat.push(msg);
    if (ls.chat.length > CHAT_MAX) ls.chat.splice(0, ls.chat.length - CHAT_MAX);
    wakeChatWaiters();
    return sendJSON(res, 200, { ok: true, msg });
  }
  if (p === '/api/live/chat' && method === 'GET') {
    const lessonId = String(url.searchParams.get('lessonId') || '');
    const since = Number(url.searchParams.get('since') || 0) || 0;
    const acc = chatAccessFor(u, effOf(u), lessonId);
    if (!acc) return sendJSON(res, 403, { error: 'Bạn không ở trong phiên trực tiếp này.' });
    const ls = acc.ls;
    const chat = liveChat(ls);
    if (since > (ls.chatSeq || 0)) return sendJSON(res, 200, { messages: chat.slice(), last: ls.chatSeq || 0, reset: true });
    return sendJSON(res, 200, { messages: chat.filter(m => m.n > since), last: ls.chatSeq || 0 });
  }
  if (p === '/api/live/chat/wait' && method === 'GET') {
    const lessonId = String(url.searchParams.get('lessonId') || '');
    const since = Number(url.searchParams.get('since') || 0) || 0;
    const acc = chatAccessFor(u, effOf(u), lessonId);
    if (!acc) return sendJSON(res, 403, { error: 'Bạn không ở trong phiên trực tiếp này.' });
    const w = { u, eu: effOf(u), res, lessonId, sessionEmail: acc.ls.email, since, settled: false, timer: null };
    if (!chatWaiterCheck(w)) {
      chatWaiters.add(w);
      w.timer = setTimeout(() => chatWaiterSettle(w, { timeout: true }), LIVE_WAIT_MS);
      const drop = () => { if (!w.settled) { w.settled = true; clearTimeout(w.timer); chatWaiters.delete(w); } };
      req.on('close', drop);
      res.on('close', drop);
    }
    return;
  }

  // ----- exams -----
  if (p === '/api/exams' && method === 'GET') {
    if (isTeacher(u) && !reqPreview) return sendJSON(res, 200, db.exams.map(e => ({ ...e, ...examStats(e.id) })));
    // Hoc vien: de da xuat ban thuoc cap cua minh + de chung (levelId rong);
    // kem cac de minh DA LAM (du khac cap) de van xem lai duoc ket qua cu binh thuong.
    // Chua xep cap -> chi con cac de da lam (phia client se hien thong bao chua xep cap).
    // Dang xem thu: loc theo cap xem thu nhu hoc vien that cua cap do.
    const lid = reqPreview ? reqPreview.levelId : (u.levelId || '');
    const attemptedIds = new Set(db.attempts.filter(a => a.email === u.email).map(a => a.examId));
    const list = db.exams.filter(e => e.published && ((lid !== '' && (!e.levelId || e.levelId === lid)) || attemptedIds.has(e.id)));
    return sendJSON(res, 200, list.map(stripAnswers));
  }
  if (p === '/api/exams' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req);
    const e = { id: uid(), title: String(b.title || 'Đề mới').slice(0, 160), levelId: b.levelId || '', minutes: Math.max(1, Number(b.minutes) || 10), published: !!b.published, description: String(b.description || '').slice(0, 300), listenStored: b.listenStored || '', listenText: b.listenText || '', createdAt: now(), updatedAt: now(), questions: normalizeQuestions(b.questions) };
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
    if (b.description !== undefined) e.description = String(b.description || '').slice(0, 300);
    if (b.listenStored !== undefined) e.listenStored = b.listenStored || '';
    if (b.listenText !== undefined) e.listenText = b.listenText || '';
    if (Array.isArray(b.questions)) e.questions = normalizeQuestions(b.questions);
    e.updatedAt = now();
    saveDB(); return sendJSON(res, 200, e);
  }
  if (seg[1] === 'exams' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    db.exams = db.exams.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  // ----- attempts -----
  if (seg[1] === 'exams' && seg[3] === 'start' && method === 'POST') {
    const exam = db.exams.find(e => e.id === seg[2] && (e.published || (isTeacher(u) && !reqPreview)));
    if (!exam) return sendJSON(res, 404, { error: 'not found' });
    // Hoc vien chi bat dau duoc de thuoc cap cua minh hoac de chung;
    // chua duoc xep cap thi khong bat dau duoc de nao.
    if (reqPreview) {
      if (exam.levelId && exam.levelId !== reqPreview.levelId) return sendJSON(res, 403, { error: 'level' });
    } else if (!isTeacher(u)) {
      const lid = u.levelId || '';
      if (!lid || (exam.levelId && exam.levelId !== lid)) return sendJSON(res, 403, { error: 'level' });
    }
    sweepTimeouts();
    // MOT PHIEN LAM BAI DUY NHAT: neu hoc vien dang co bai chay cua chinh de nay
    // (cung che do that/xem thu) thi TIEP TUC bai do (resume, giu nguyen thu tu
    // goc va dap an da luu) thay vi dung bai cu roi tao bai moi song song.
    // Bai chay o che do khac thi van bi dung nhu cu.
    let running = db.attempts.filter(a => a.examId === exam.id && a.email === u.email && a.status === 'running');
    // Bai dang tam dung do mat ket noi (hoac vua trai qua mot dot im lang
    // qua nguong) thi mo lai va cong gio tam dung vao deadline truoc khi
    // tiep tuc — hoc vien vao lai la lam tiep chinh bai do.
    for (const at of running) touchAttempt(at);
    running = running.filter(a => a.status === 'running');
    const resume = running.find(a => !!a.preview === !!reqPreview);
    if (resume) {
      for (const at of running) if (at !== resume) finalize(at, 'stopped');
      resume.lastSeenAt = now();
      if (!resume.reads) resume.reads = {};
      if (!resume.listens) resume.listens = {};
      if (!resume.pools) resume.pools = {};
      if (!Array.isArray(resume.violations)) resume.violations = [];
      return sendJSON(res, 200, { attempt: publicAttempt(resume), exam: stripAnswers(exam, resume.pools, resume), optmaps: resume.optmaps || {}, serverNow: now(), resumed: true });
    }
    for (const at of running) finalize(at, 'stopped');
    // Xao tron san thu tu tu/cau cho 2 kieu sap xep va luu vao attempt,
    // de trong suot bai lam hoc vien thay dung mot thu tu xao tron do.
    const pools = {};
    for (const q of exam.questions) {
      if (q.type === 'order-words') pools[q.id] = shuffleArr(q.words || []);
      if (q.type === 'order-sentences') pools[q.id] = shuffleArr(q.sentences || []);
    }
    // KHONG XAO TRON DE (giao vien chot 30/11: "hay de y nguyen nhu file"):
    // moi lan vao lam, thu tu CAU HOI va thu tu LUA CHON deu dung y nguyen
    // nhu de da soan / nhap tu file - qorder giu nguyen thu tu goc, optmaps
    // de trong (stripAnswers / unmapGivenAnswer tu dong thanh dong nhat,
    // cham diem theo dap an goc nhu thuong). Cac lop chong gian lan khac
    // (dung bai khi vi pham lan dau, watermark, mot phien duy nhat, chan
    // sao chep, nhip tim phat hien chuyen app) GIU NGUYEN.
    const qorder = exam.questions.map(q => q.id);
    const optmaps = {};
    const at = { id: uid(), examId: exam.id, email: u.email, name: u.displayName || u.name, startedAt: now(), lastSeenAt: now(), deadline: now() + exam.minutes * 60000, status: 'running', answers: {}, essayScores: {}, pools, qorder, optmaps, violations: [], finishReason: null, preview: !!reqPreview, reads: {}, listens: {}, paused: false, pauseStart: null, pausedMs: 0, pauseCount: 0 };
    db.attempts.push(at); saveDB();
    return sendJSON(res, 200, { attempt: publicAttempt(at), exam: stripAnswers(exam, pools, at), optmaps, serverNow: now() });
  }
  if (seg[1] === 'attempts' && seg[2] === 'mine' && method === 'GET') {
    sweepTimeouts();
    // Chi danh dau TAM DUNG cho bai im lang qua nguong de danh sach hien
    // dung trang thai — chua cong gio/tiep tuc o day: hoc vien chi lam
    // tiep khi vao lai bai (start) hoac gui ping/resume trong man lam bai.
    for (const a of db.attempts) if (a.email === u.email) maybePauseAttempt(a);
    return sendJSON(res, 200, db.attempts.filter(a => a.email === u.email && (reqPreview || !a.preview)).sort((a, b) => b.startedAt - a.startedAt).map(publicAttempt));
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
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, rejected: true });
    // Gui duoc dap an = ket noi da tro lai: dong dot tam dung (neu co) va
    // cong gio truoc khi kiem tra han nop, roi luu dap an nhu binh thuong.
    touchAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout' }); }
    const b = await readJSON(req);
    at.lastSeenAt = now();
    if (b.qid) {
      let val = b.value === undefined ? '' : String(b.value).slice(0, 8000);
      const exam = db.exams.find(e => e.id === at.examId);
      const q = exam && exam.questions.find(x => x.id === b.qid);
      // Dang summary-write: o viet chi mo SAU khi cua so doc da troi qua
      // TRON VEN tinh tu moc bat dau doc (startedAt) - khong co ket thuc
      // som, khong co bo qua phan doc. Chua het gio doc ma gui dap an
      // viet -> khong luu (client binh thuong khong bao gio gui trong
      // trang thai nay vi o viet dang khoa).
      if (q && q.type === 'summary-write') {
        const rs = (at.reads || {})[b.qid];
        const rMs = Math.max(1, Number(q.readingMinutes) || 10) * 60000;
        const readDone = !!rs && !!rs.startedAt && now() >= rs.startedAt + rMs;
        if (!readDone) return sendJSON(res, 200, { status: 'running', rejected: true, reason: 'reading' });
      }
      if (q) val = unmapGivenAnswer(at, q, val);
      at.answers[b.qid] = val; saveDB();
    } else { saveDB(); }
    return sendJSON(res, 200, { status: 'running', saved: true, deadline: at.deadline, serverNow: now() });
  }
  // DOC BAI VAN cua dang summary-write: hoc vien bam nut "Doc doan van" ->
  // server GHI MOC bat dau doc (startedAt) gan voi attempt + cau, tra bai
  // van + moc ket thuc (endsAt). Goi lai trong cua so doc (vd tai lai trang)
  // tra lai dung moc cu - KHONG dat lai dong ho; qua cua so doc thi chi
  // tra trang thai 'done', khong tra bai van nua. Khong co cach nao ket
  // thuc phan doc som: phai doi het tron thoi gian doc giao vien da dat.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'read-start' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, finished: true });
    touchAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout', finished: true }); }
    const b = await readJSON(req).catch(() => ({}));
    const exam = db.exams.find(e => e.id === at.examId);
    const q = exam && exam.questions.find(x => x.id === (b && b.qid) && x.type === 'summary-write');
    if (!q) return sendJSON(res, 404, { error: 'question' });
    at.lastSeenAt = now();
    if (!at.reads) at.reads = {};
    let rs = at.reads[q.id];
    if (!rs) { rs = at.reads[q.id] = { startedAt: now() }; saveDB(); } else if (!at._lsDb || now() - at._lsDb >= 15000) { at._lsDb = now(); saveDB(); }
    const endsAt = (rs.startedAt || 0) + Math.max(1, Number(q.readingMinutes) || 10) * 60000;
    if (!rs.startedAt || now() >= endsAt) return sendJSON(res, 200, { state: 'done', serverNow: now(), startedAt: rs.startedAt || 0, endsAt });
    return sendJSON(res, 200, { state: 'reading', passage: String(q.passage || ''), startedAt: rs.startedAt, endsAt, serverNow: now() });
  }
  // NGHE 1 LAN trong luc lam bai: hoc vien bam phat mot file nghe (file
  // nghe CHUNG cua de - key 'exam', hoac file nghe cua mot cau nghe dang
  // nhom - key 'q:<qid>') -> server GHI MOC da nghe vao at.listens gan voi
  // attempt. Moi attempt, moi file chi ghi moc DUOC MOT LAN: goi lai khi
  // da co moc -> 409 'listened', client khoa trinh phat. Trang thai nam
  // trong attempt (publicAttempt tra kem) nen tai lai trang / resume van
  // giu khoa. Attempt xem thu cua giao vien (preview) duoc mien: khong
  // ghi moc, nghe thu tu do.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'listen-start' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, finished: true });
    touchAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout', finished: true }); }
    const b = await readJSON(req).catch(() => ({}));
    const key = String((b && b.key) || '');
    const exam = db.exams.find(e => e.id === at.examId);
    if (!exam) return sendJSON(res, 404, { error: 'exam' });
    let valid = false;
    if (key === 'exam') valid = !!(exam.listenStored || exam.listenText);
    else if (key.startsWith('q:')) { const q = exam.questions.find(x => x.id === key.slice(2) && x.type === 'listening'); valid = !!(q && (q.audioStored || q.audioText)); }
    if (!valid) return sendJSON(res, 404, { error: 'audio' });
    at.lastSeenAt = now();
    if (!at.listens) at.listens = {};
    if (at.preview) return sendJSON(res, 200, { ok: true, free: true, serverNow: now() });
    if (at.listens[key]) return sendJSON(res, 409, { error: 'listened', startedAt: at.listens[key] });
    at.listens[key] = now(); saveDB();
    return sendJSON(res, 200, { ok: true, startedAt: at.listens[key], serverNow: now() });
  }
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'finish' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req).catch(() => ({}));
    const reason = b && b.reason;
    // Bai dang tam dung do mat ket noi ma co lenh ket thuc (vd thoat hop
    // le): dong dot tam dung truoc de khong bi tinh nham thanh het gio.
    if (at.status === 'running' && at.paused) resumeAttempt(at);
    if (at.status === 'running') finalize(at, now() > at.deadline ? 'timeout' : (reason === 'submit' ? 'submitted' : 'stopped'));
    return sendJSON(res, 200, publicAttempt(at));
  }
  // CHONG GIAN LAN: hoc vien bao mot vi pham trong luc lam bai.
  // CHINH SACH (Tri chot): MOI vi pham deu DUNG BAI NGAY O LAN DAU TIEN —
  // khong co nguong 3 lan. Cac loai: 'hidden' (trang bi an lien tuc ~1 giay
  // tro len, nguong thoi gian nay chi de tranh tinh oan do chop man hinh),
  // 'fs-exit' (thoat toan man hinh), 'screenshot' (tinh hieu chup man hinh
  // tren may tinh). Bai bi tu nop + khoa ngay, cham theo dap an da luu.
  // Ly do ket thuc luu o at.finishReason ('violations' | 'screenshot').
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'violate' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req).catch(() => ({}));
    const type = ['hidden', 'fs-exit', 'screenshot', 'other-screen'].includes(b && b.type) ? b.type : 'hidden';
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, finished: true });
    // Beacon vi pham co the bi tre khi mat mang va chi den luc co mang lai,
    // khi bai dang tam dung: dong dot tam dung truoc (cong gio) de vi pham
    // that van duoc xu ly dung, khong bi che boi kiem tra het gio.
    if (at.paused) resumeAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout', finished: true }); }
    if (!Array.isArray(at.violations)) at.violations = [];
    if (b && b.multiScreen === true) at.multiScreen = true;
    at.violations.push({ type, at: now() });
    at.finishReason = type === 'screenshot' ? 'screenshot' : 'violations';
    finalize(at, 'submitted');
    return sendJSON(res, 200, { status: at.status, violations: at.violations.length, finished: true });
  }
  // Ghi co NHIEU MAN HINH cho attempt (phat hien bang window.screen.isExtended
  // phia client — chi Chrome/Edge co). Co nay chi de giao vien thay, khong phai
  // vi pham; chi khi hoc vien TUONG TAC sang man hinh khac (mat focus / chuot
  // roi cua so) client moi bao vi pham loai 'other-screen' qua endpoint tren.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'screen-info' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    const b = await readJSON(req).catch(() => ({}));
    if (b && b.multiScreen === true && !at.multiScreen) { at.multiScreen = true; saveDB(); }
    return sendJSON(res, 200, { ok: true, multiScreen: !!at.multiScreen });
  }
  // NHIP TIM cua bai dang lam: client goi ~5 giay/lan. Cap nhat lastSeenAt.
  // Ping den duoc = ket noi dang tot: neu bai dang TAM DUNG do mat ket noi
  // (hoac vua trai qua mot dot im lang qua nguong) thi dong dot tam dung,
  // cong thoi luong vao deadline va tra kem deadline moi + resumed=true de
  // client mo lai lop phu va chay tiep dong ho tu moc da dung (lop 3, xem
  // touchAttempt). Khi dang tam dung that su (client chua gui duoc ping)
  // bai khong bi het gio — kiem tra deadline chi chay sau khi da tiep tuc.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'ping' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, finished: true });
    const resumed = touchAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout', finished: true }); }
    at.lastSeenAt = now();
    if (!at._lsDb || now() - at._lsDb >= 15000) { at._lsDb = now(); saveDB(); }
    return sendJSON(res, 200, { status: 'running', resumed: !!resumed, deadline: at.deadline, pausedMs: at.pausedMs || 0, reads: readWindowsOf(at), serverNow: now() });
  }
  // TIEP TUC bai dang TAM DUNG do mat ket noi: client goi ngay khi nhan
  // biet co mang tro lai (su kien online / mo lai app). Server dong dot
  // tam dung, cong thoi luong vao deadline va tra thoi gian con lai dung
  // nhu tai luc tam dung. Goi khi khong tam dung thi chi tra trang thai.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'resume' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (at.status !== 'running') return sendJSON(res, 200, { status: at.status, finished: true });
    const resumed = touchAttempt(at);
    if (now() > at.deadline) { finalize(at, 'timeout'); return sendJSON(res, 200, { status: 'timeout', finished: true }); }
    at.lastSeenAt = now(); saveDB();
    return sendJSON(res, 200, { status: 'running', resumed: !!resumed, deadline: at.deadline, pausedMs: at.pausedMs || 0, reads: readWindowsOf(at), serverNow: now() });
  }
  if (p === '/api/results' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    sweepTimeouts();
    // Ten hien thi trong bang Ket qua / man Thanh tich luon la ten HIEN TAI cua
    // tai khoan hoc vien (tra theo email trong db.users), khong phai ten chup
    // tren bai lam luc bat dau lam — hoc vien doi ten la bang cap nhat theo.
    // Tai khoan da bi xoa khoi he thong thi giu nguyen ten da luu tren bai lam.
    return sendJSON(res, 200, db.attempts.filter(a => !a.preview).sort((a, b) => b.startedAt - a.startedAt).map(at => {
      const pub = slimAttempt(at);
      const usr = db.users[at.email];
      if (usr) pub.name = usr.displayName || usr.name || pub.name;
      return pub;
    }));
  }
  // Chi tiet MOT bai lam (ban DAY DU kem perQ/essayScores) cho man Cham/Xem:
  // client chi tai khi giao vien mo dung bai do, thay vi tai het ve danh sach.
  if (seg[1] === 'results' && seg[2] && method === 'GET') {
    if (!needTeacher(req, res)) return;
    const at = db.attempts.find(a => a.id === seg[2] && !a.preview);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    const pub = publicAttempt(at);
    const usr = db.users[at.email];
    if (usr) pub.name = usr.displayName || usr.name || pub.name;
    return sendJSON(res, 200, pub);
  }
  // ----- thong bao cho giao vien (hoc vien goi bi 403) -----
  if (p === '/api/notifications' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    // Trang thai cua nut "Cham bai" SUY TU ATTEMPT THAT tai luc tra ve (khong
    // dung anh chup luc tao thong bao): da cham xong (het cho cham tay) thi
    // graded=true -> client an nut; diem/trang thai cung lay moi tu attempt.
    const ns = (db.notifications || []).filter(n => !n.forEmail).map(n => {
      const at = n.attemptId ? db.attempts.find(a => a.id === n.attemptId) : null;
      if (!at) return { ...n, graded: true };
      return { ...n, graded: at.status !== 'running' && !at.pendingEssay, score: at.score, maxScore: at.maxScore, pendingEssay: !!at.pendingEssay, status: at.status };
    });
    return sendJSON(res, 200, { notifications: ns, unreadCount: ns.filter(n => !n.read).length });
  }
  if (p === '/api/notifications/read' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    let changed = false;
    for (const n of (db.notifications || [])) if (!n.read && !n.forEmail) { n.read = true; changed = true; }
    if (changed) saveDB();
    return sendJSON(res, 200, { ok: true, unreadCount: 0 });
  }
  // Giao vien bam nut Cham/Xem cua mot bai lam: dat co ack cho thong bao cua bai
  // do -> nhan "Bai nop moi" o trang Ket qua tat BEN VUNG. Co ack DOC LAP voi
  // read: mo chuong thong bao chi dat read (cho so chua doc cua chuong), khong
  // dat ack, nen mo chuong/mo man Thanh tich khong lam tat nhan o bang Ket qua.
  if (p === '/api/notifications/ack' && method === 'POST') {
    if (!needTeacher(req, res)) return;
    const b = await readJSON(req).catch(() => ({}));
    const attemptId = b && b.attemptId;
    if (!attemptId) return sendJSON(res, 400, { error: 'missing attemptId' });
    let changed = false;
    for (const n of (db.notifications || [])) if (!n.forEmail && n.attemptId === attemptId && !n.ack) { n.ack = true; changed = true; }
    if (changed) saveDB();
    return sendJSON(res, 200, { ok: true });
  }
  // ----- thong bao cho HOC VIEN (giao vien cham xong bai cua minh) -----
  if (p === '/api/my-notifications' && method === 'GET') {
    // seen: hoc vien da mo man xem lai cua attempt nay chua (moc resultSeenAt
    // tren attempt, ghi boi POST /api/attempts/:id/seen) -> client an nut
    // "Xem ket qua" ben vung, tai lai app van dung.
    const ns = (db.notifications || []).filter(n => n.forEmail === u.email).map(n => {
      const at = n.attemptId ? db.attempts.find(a => a.id === n.attemptId) : null;
      return { ...n, seen: !at || !!at.resultSeenAt };
    });
    return sendJSON(res, 200, { notifications: ns, unreadCount: ns.filter(n => !n.read).length });
  }
  if (p === '/api/my-notifications/read' && method === 'POST') {
    let changed = false;
    for (const n of (db.notifications || [])) if (!n.read && n.forEmail === u.email) { n.read = true; changed = true; }
    if (changed) saveDB();
    return sendJSON(res, 200, { ok: true, unreadCount: 0 });
  }
  // Hoc vien mo man XEM LAI cua mot bai lam cua minh: ghi moc da xem ket
  // qua len attempt -> nut "Xem ket qua" tren thong bao cua bai do bien mat.
  if (seg[1] === 'attempts' && seg[2] && seg[3] === 'seen' && method === 'POST') {
    const at = db.attempts.find(a => a.id === seg[2] && a.email === u.email);
    if (!at) return sendJSON(res, 404, { error: 'not found' });
    if (!at.resultSeenAt) { at.resultSeenAt = now(); saveDB(); }
    return sendJSON(res, 200, { ok: true });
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
    const wasPending = !!at.pendingEssay;
    gradeAttempt(at);
    // Muc 8: vua cham xong cau tay CUOI CUNG (pendingEssay chuyen true -> false) thi
    // tao MOT thong bao cho hoc vien chu bai. Cham lai/sua diem sau do khong tao nua.
    // Bo qua attempt.preview (bai test trong xem thu cua giao vien).
    if (wasPending && !at.pendingEssay && !at.preview) {
      if (!Array.isArray(db.notifications)) db.notifications = [];
      db.notifications.unshift({
        id: uid(), at: now(), attemptId: at.id, examId: at.examId,
        examTitle: exam ? exam.title : 'Đề đã xóa',
        email: at.email, name: at.name || at.email, forEmail: at.email, kind: 'graded',
        score: at.score, maxScore: at.maxScore, pendingEssay: false,
        status: at.status, read: false
      });
      if (db.notifications.length > 100) db.notifications.length = 100;
      // WEB PUSH (A): hoc vien nhan thong bao "da co ket qua" ra man hinh dien
      // thoai dung tai thoi diem bai chuyen cho->xong (cham lai sau do khong gui lai).
      pushToEmail(at.email, { title: 'Đã có kết quả', body: 'Bài ' + (exam ? exam.title : 'Đề đã xóa') + ' đã có kết quả: ' + at.score + '/' + at.maxScore, url: '/?go=review:' + at.id, tag: 'kq-' + at.id }).catch(() => {});
    }
    saveDB();
    return sendJSON(res, 200, publicAttempt(at));
  }

  // ----- thong bao day (Web Push) -----
  if (p === '/api/push/key' && method === 'GET') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    return sendJSON(res, 200, { publicKey: vapidKeys().publicKey });
  }
  if (p === '/api/push/subscribe' && method === 'POST') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const b = await readJSON(req);
    const endpoint = String(b.endpoint || '');
    const keys = b.keys || {};
    if (!/^https?:\/\//.test(endpoint) || !keys.p256dh || !keys.auth) return sendJSON(res, 400, { error: 'bad subscription' });
    if (!db.pushSubs) db.pushSubs = {};
    const arr = db.pushSubs[reqUser.email] || (db.pushSubs[reqUser.email] = []);
    const rec = { endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) }, at: now() };
    const ex = arr.find(x => x.endpoint === endpoint);
    if (ex) Object.assign(ex, rec); else arr.push(rec);
    if (arr.length > 10) arr.splice(0, arr.length - 10);
    saveDB();
    return sendJSON(res, 200, { ok: true, count: arr.length });
  }
  if (p === '/api/push/unsubscribe' && method === 'POST') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const b = await readJSON(req).catch(() => ({}));
    const endpoint = String((b && b.endpoint) || '');
    if (db.pushSubs && Array.isArray(db.pushSubs[reqUser.email])) {
      db.pushSubs[reqUser.email] = db.pushSubs[reqUser.email].filter(x => x.endpoint !== endpoint);
      if (!db.pushSubs[reqUser.email].length) delete db.pushSubs[reqUser.email];
      saveDB();
    }
    return sendJSON(res, 200, { ok: true });
  }
  // Client doi chieu: may chu dang luu nhung endpoint nao cho tai khoan nay?
  // (de phat hien dang ky da chet/lech — xem syncPushSub phia client)
  if (p === '/api/push/status' && method === 'GET') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const arr = (db.pushSubs && db.pushSubs[reqUser.email]) || [];
    return sendJSON(res, 200, { endpoints: arr.map(x => x.endpoint) });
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
    // Hoc vien (va nguoi chua dang nhap / dang xem thu) KHONG nhan ten file vat ly cua
    // tai lieu doc quyen — file chi mo qua /api/materials/:id/file. Giao vien nhan day du.
    const teacherView = isTeacher(effOf(reqUser));
    const materials = teacherView ? db.materials : db.materials.map(m => matDownloadable(m) ? m : { ...m, file: { ...m.file, stored: '' } });
    return sendJSON(res, 200, { categories, materials, levels });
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
    for (const m of db.materials.filter(x => x.categoryId === seg[2])) unlinkMatFile(m);
    db.materials = db.materials.filter(x => x.categoryId !== seg[2]);
    db.matcats = db.matcats.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }
  // Phat file cua mot tai lieu: BAT BUOC dang nhap (hoc vien/giao vien deu xem duoc;
  // tai lieu khong theo cap). Day la duong duy nhat mo file DOC QUYEN (inline, no-store,
  // ho tro Range cho video/audio/PDF). File duoc tai van phat qua /uploads/ nhu cu,
  // endpoint nay chi la duong du phong nhat quan.
  if (seg[1] === 'materials' && seg[2] && seg[3] === 'file' && method === 'GET') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const m = db.materials.find(x => x.id === seg[2]); if (!m) return sendJSON(res, 404, { error: 'not found' });
    const fp = matFilePath(m);
    if (!fp || !fs.existsSync(fp)) { send(res, 404, 'not found'); return; }
    serveFile(req, res, fp, { inlineName: m.file.name || 'file' });
    return;
  }
  // Tai file cua mot tai lieu ve may: BAT BUOC dang nhap; CHI phuc vu khi tai lieu
  // duoc phep tai (downloadable=true) — tai lieu doc quyen bi tu choi 403. Tra
  // Content-Disposition: attachment de trinh duyet tai xuong ngay, ke ca PDF/anh
  // (cac dinh dang thuong bi trinh duyet mo inline khi di qua /uploads/).
  // Khong con lop quyen theo tai khoan: chi can dang nhap + co tai cua file.
  if (seg[1] === 'materials' && seg[2] && seg[3] === 'download' && method === 'GET') {
    if (!reqUser) return sendJSON(res, 401, { error: 'login' });
    const m = db.materials.find(x => x.id === seg[2]); if (!m) return sendJSON(res, 404, { error: 'not found' });
    if (!matDownloadable(m)) return sendJSON(res, 403, { error: 'exclusive' });
    const fp = matFilePath(m);
    if (!fp || !fs.existsSync(fp)) { send(res, 404, 'not found'); return; }
    serveFile(req, res, fp, { attachmentName: m.file.name || 'file' });
    return;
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
      downloadable: b.downloadable === true,
      createdAt: now()
    };
    applyMatPrivacy(m);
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
    if (b.downloadable !== undefined) { m.downloadable = b.downloadable === true; applyMatPrivacy(m); }
    saveDB(); return sendJSON(res, 200, m);
  }
  if (seg[1] === 'materials' && seg[2] && method === 'DELETE') {
    if (!needTeacher(req, res)) return;
    const m = db.materials.find(x => x.id === seg[2]);
    if (m) unlinkMatFile(m);
    db.materials = db.materials.filter(x => x.id !== seg[2]);
    saveDB(); return sendJSON(res, 200, { ok: true });
  }

  // ----- users -----
  if (p === '/api/users' && method === 'GET') {
    if (!needTeacher(req, res)) return;
    return sendJSON(res, 200, Object.values(db.users).map(x => ({ email: x.email, name: x.name, displayName: x.displayName || '', role: x.role, levelId: x.levelId || '', createdAt: x.createdAt })));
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
    // Giao vien XEP CAP cho hoc vien cung khong duoc tao trung (ten, cap) voi hoc
    // vien khac dang o cap dich. Bo xep cap (lid rong) va tai khoan giao vien thi
    // khong ap kiem tra nay.
    if (lid !== '' && target.role === 'student' && lid !== (target.levelId || '') && nameLevelTaken(target.email, target.displayName, lid)) return sendJSON(res, 409, { error: dupNameMsg(lid) });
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
      // ?next=google: dang xuat xong di thang vao luong Google (route /auth/google da co prompt=select_account)
      // -> dung cho muc "Chuyen tai khoan" trong dropdown ten; dang xuat thuong van ve '/'.
      const dest = url.searchParams.get('next') === 'google' ? '/auth/google' : '/';
      res.writeHead(302, { Location: dest }); res.end(); return;
    }
    if (p.startsWith('/api/')) { await api(req, res, url); return; }
    if (p.startsWith('/uploads/')) {
      const stored = path.basename(p);
      const file = path.join(UPL, stored);
      if (!fs.existsSync(file)) { send(res, 404, 'not found'); return; }
      const su = sessionUser(req);
      // Dang xem thu: quyen file tinh nhu hoc vien cua cap xem thu.
      const pv = su ? previewOf(req) : null;
      const eu = pv ? { ...su, role: 'student', levelId: pv.levelId } : su;
      const minfo = storedFileInfo(stored);
      if (minfo && minfo.source === 'material' && minfo.downloadable === false && !(eu && eu.role === 'teacher')) { send(res, 403, 'exclusive'); return; }
      if (isLevelBlocked(stored, eu)) { send(res, 403, 'level locked'); return; }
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
// Quet dinh ky: phat hien bai dang lam MAT KET NOI (im lang qua nguong)
// de TAM DUNG + bao giao vien kip thoi ngay ca khi hoc vien chua quay lai
// va giao vien chua tai trang nao; dong thoi chot cac bai het gio con sot.
// sweepTimeouts da tu chua ca hai viec (tam dung truoc, het gio sau).
setInterval(() => { try { sweepTimeouts(); } catch (e) {} }, 10000);
