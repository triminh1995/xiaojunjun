// Service worker TOI THIEU cua Jun Jun — chi phuc vu THONG BAO DAY (Web Push):
// nhan su kien push -> hien thong bao; bam vao thong bao -> mo/focus app.
// TUYET DOI khong dang ky fetch handler, khong cache bat ky trang/API nao,
// nen co che tu cap nhat ban moi qua /api/app-version khong bi anh huong.
self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  var title = d.title || 'Jun Jun — Lớp tiếng Trung';
  var opts = {
    body: d.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/favicon-32.png',
    data: { url: d.url || '/' }
  };
  if (d.tag) opts.tag = d.tag;
  event.waitUntil(self.registration.showNotification(title, opts));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if ('focus' in c) {
          if ('navigate' in c) { try { var pr = c.navigate(target); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});
