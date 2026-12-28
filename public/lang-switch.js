/* Jun Jun — dropdown Đổi ngôn ngữ dùng chung Anh + Trung (Trí chốt 28/12/2026).
   Bấm nút -> hiện dropdown Tiếng Anh / Tiếng Trung, chọn là qua luôn trang đó,
   không quay lại màn hình chọn ngôn ngữ đầu (trang đầu vẫn giữ cho lần vào đầu). */
(function () {
  function item(code, badge, name, sub, current) {
    var on = code === current;
    return '<button type="button" class="lang-item' + (on ? ' on' : '') + '" role="menuitemradio" aria-checked="' + on + '" onclick="pickLang(\'' + code + '\',\'' + current + '\',event)">' +
      '<span class="lang-badge ' + code + '">' + badge + '</span>' +
      '<span class="lang-item-tx"><b>' + name + '</b><small>' + sub + '</small></span>' +
      (on ? '<span class="lang-check" aria-label="Đang học">✓</span>' : '<span class="lang-arrow">→</span>') +
      '</button>';
  }
  window.langSwitchHtml = function (current, compact) {
    return '<span class="lang-wrap">' +
      '<button type="button" class="lang-switch" aria-haspopup="menu" aria-expanded="false" title="Đổi ngôn ngữ" onclick="toggleLangMenu(event)">🌐' +
      (compact ? '' : ' Đổi ngôn ngữ') + '<span class="lang-caret">▾</span></button>' +
      '<span class="lang-menu" role="menu" hidden>' +
      '<span class="lang-menu-head">Chọn ngôn ngữ học</span>' +
      item('en', 'Aa', 'Tiếng Anh', 'English · A1–C2 · TOEIC', current) +
      item('zh', '中文', 'Tiếng Trung', '中文 · HSK 1–6', current) +
      '</span></span>';
  };
  function closeAll(except) {
    document.querySelectorAll('.lang-wrap.open').forEach(function (w) {
      if (w === except) return;
      w.classList.remove('open');
      var m = w.querySelector('.lang-menu'); if (m) m.hidden = true;
      var b = w.querySelector('.lang-switch'); if (b) b.setAttribute('aria-expanded', 'false');
    });
  }
  window.toggleLangMenu = function (ev) {
    ev.stopPropagation();
    var wrap = ev.currentTarget.closest('.lang-wrap');
    var menu = wrap.querySelector('.lang-menu');
    var willOpen = menu.hidden;
    closeAll(wrap);
    menu.hidden = !willOpen;
    wrap.classList.toggle('open', willOpen);
    if (willOpen) {
      menu.style.transform = '';
      var r = menu.getBoundingClientRect();
      var dx = 0;
      if (r.left < 8) dx = 8 - r.left;
      else if (r.right > window.innerWidth - 8) dx = (window.innerWidth - 8) - r.right;
      if (dx) menu.style.transform = 'translateX(' + dx + 'px)';
    }
    ev.currentTarget.setAttribute('aria-expanded', String(willOpen));
  };
  window.pickLang = function (code, current, ev) {
    ev.stopPropagation();
    try { window.localStorage.setItem('langChoice', code); } catch (e) {}
    closeAll(null);
    if (code !== current) window.location.href = '/' + code + '/';
  };
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest('.lang-wrap')) closeAll(null);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closeAll(null);
  });
})();
