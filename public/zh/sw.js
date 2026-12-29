// Service worker TOI THIEU cua Jun Jun — chi phuc vu THONG BAO DAY (Web Push):
// nhan su kien push -> hien thong bao; bam vao thong bao -> mo/focus app.
// TUYET DOI khong dang ky fetch handler, khong cache bat ky trang/API nao,
// nen co che tu cap nhat ban moi qua /api/app-version khong bi anh huong.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  if (!d || typeof d !== 'object') d = {};
  var title = d.title || 'Jun Jun — Lớp tiếng Trung';
  var body = d.body || 'Bạn có thông báo mới từ lớp tiếng Trung.';
  // Chi dung cac truong CO BAN an toan cho iOS PWA: title, body, icon,
  // data, tag. Bo badge/vibrate/actions — cac truong do co the khien
  // thong bao khong hien tren iOS.
  var opts = { body: body, icon: '/icons/icon-192.png', data: { url: d.url || '/' } };
  if (d.tag) opts.tag = d.tag;
  event.waitUntil(
    self.registration.showNotification(title, opts).catch(function () {
      // Payload hong hoac tuy chon co van de: van phai hien mot thong bao
      // mac dinh, tuyet doi khong im lang.
      return self.registration.showNotification('Jun Jun — Lớp tiếng Trung', { body: body });
    })
  );
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if ('focus' in c) {
          // App DANG MO: gui dich den vao trong app (client tu dieu huong thang
          // toi man cham bai / xem lai ket qua, khong tai lai trang), roi focus.
          try { c.postMessage({ type: 'jj-push-nav', url: target }); } catch (e) {}
          return c.focus();
        }
      }
      // App CHUA MO: mo app kem tham so dich (?go=...) — client doc khi khoi dong.
      // Dung URL TUYET DOI theo scope cua SW: mot so moi truong (dac biet
      // iOS khi mo PWA tu thong bao) bo qua URL tuong doi -> mat tham so
      // ?go= va app chi mo o man mac dinh thay vi vao thang man dich.
      if (self.clients.openWindow) {
        var abs = target;
        try { abs = new URL(target, self.registration.scope).href; } catch (e) {}
        return self.clients.openWindow(abs);
      }
    })
  );
});
