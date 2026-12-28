/* Jun Jun — BỘ ICON CHUNG Anh + Trung (một nguồn duy nhất, Trí chốt 28/12/2026).
   Cùng kiểu nét 1.9 bo tròn, cùng kích thước, màu theo currentColor;
   cùng chức năng dùng cùng icon ở cả hai phần. Đổi icon sửa tại file này. */
(function () {
  var P = {
    home: '<path d="m3 10.5 9-7.5 9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/>',
    roadmap: '<path d="M4 19c4.5-1 4-5.5 8-6.5S16 7.5 20 6.5" stroke-dasharray="0.1 4.2"/><circle cx="4" cy="19" r="2.2"/><path d="M19.5 2.8a4.2 4.2 0 0 1 4.2 4.2c0 3-4.2 7-4.2 7s-4.2-4-4.2-7a4.2 4.2 0 0 1 4.2-4.2z"/><circle cx="19.5" cy="7" r="1.5"/>',
    book: '<path d="M12 6c-2-1.6-4.6-2.4-8-2.4v15c3.4 0 6 .8 8 2.4 2-1.6 4.6-2.4 8-2.4v-15c-3.4 0-6 .8-8 2.4z"/><path d="M12 6v15"/>',
    vocab: '<path d="M5 4a2 2 0 0 1 2-2h13v18H7a2 2 0 0 0-2 2z"/><path d="M5 20a2 2 0 0 1 2-2h13"/><path d="M9 6.5h7M9 10.5h5"/>',
    exam: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><path d="m12 12 6.5-6.5"/><path d="M18.5 2.8 21.2 5.5 18.5 8.2 15.8 5.5z"/>',
    review: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M21 3.5V8h-4.5"/><path d="M12 8v4l3 2"/>',
    speak: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M8.5 21h7"/>',
    listen: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.5" y="13" width="5" height="8" rx="2.4"/><rect x="16.5" y="13" width="5" height="8" rx="2.4"/><path d="M19 21a3 3 0 0 1-3 2h-2"/>',
    volume: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    stats: '<path d="M4 20V11M10 20V4M16 20v-7M21.5 20h-20"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-3.8 3.8-5.7 7.5-5.7s6.7 1.9 7.5 5.7"/>',
    practice: '<rect x="2.6" y="6" width="18.8" height="12" rx="2.6"/><path d="M6.2 10h.01M10.1 10h.01M14 10h.01M17.9 10h.01M6.2 14h.01M17.9 14h.01M9.5 14h5"/>',
    grammar: '<path d="M10 3.5a2.3 2.3 0 1 1 4 0h3.5a1 1 0 0 1 1 1V8a2.3 2.3 0 1 0 0 4v3.5a1 1 0 0 1-1 1H14a2.3 2.3 0 1 1-4 0H6.5a1 1 0 0 1-1-1V12a2.3 2.3 0 1 0 0-4V4.5a1 1 0 0 1 1-1z"/>',
    chat: '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4z"/><path d="M8 7.5h8M8 11h5"/>',
    cards: '<rect x="8" y="3.5" width="12" height="15" rx="2.2" transform="rotate(6 14 11)"/><rect x="4" y="6" width="12" height="15" rx="2.2"/>',
    bulb: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6.5 6.5 0 0 1 3.8 11.7c-.7.6-1.3 1.3-1.3 2.3h-5c0-1-.6-1.7-1.3-2.3A6.5 6.5 0 0 1 12 3z"/>',
    hanzi: '<path d="M5 4h14M12 4v16M6 10c2.5 1.8 4.5 4.2 6 7 1.5-2.8 3.5-5.2 6-7"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h5M10 17h5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 7.8-1.3"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>',
    check: '<circle cx="12" cy="12" r="9.2"/><path d="m8 12.5 2.6 2.6L16.4 9"/>',
    clock: '<circle cx="12" cy="12" r="9.2"/><path d="M12 7v5l3.4 2"/>',
    flame: '<path d="M12 2.8c1 4-4.5 6-4.5 10.5a4.8 4.8 0 0 0 9.6 0c0-2-1-3.4-2-4.8-.3 1.2-1 2-2 2.6.6-3-.2-6.3-1.1-8.3z"/>',
    bell: '<path d="M12 3a6 6 0 0 1 6 6c0 4 1.2 5.4 2 6.5H4C4.8 14.4 6 13 6 9a6 6 0 0 1 6-6z"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/>',
    cap: '<path d="M12 5 23 10l-11 5L1 10z"/><path d="M6 12.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5l-6 2.7z"/><path d="M21 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
    write: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="m14.5 6.5 3 3"/>',
    read: '<path d="M12 6c-2-1.6-4.6-2.4-8-2.4v15c3.4 0 6 .8 8 2.4 2-1.6 4.6-2.4 8-2.4v-15c-3.4 0-6 .8-8 2.4z"/><path d="M12 6v15"/>',
    play: '<circle cx="12" cy="12" r="9.2"/><path d="m10 8.5 6 3.5-6 3.5z" fill="currentColor" stroke="none"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    work: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M9 8V6a3 3 0 0 1 3-3 3 3 0 0 1 3 3v2M3 13.5h18"/>',
    clip: '<path d="M20.5 12.5 12 21a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/>',
    monitor: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 21h6M12 16.5V21"/>',
    download: '<path d="M12 3v12M6.5 10.5 12 16l5.5-5.5"/><path d="M4 20.5h16"/>',
    warn: '<path d="M12 3.5 22 20H2z"/><path d="M12 10v4.5M12 17.5h.01"/>'
  };
  window.jjIcon = function (name, size) {
    var s = size || 22;
    return '<svg class="jj-ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || P.book) + '</svg>';
  };
  window.JJ_ICONS = P;
})();
