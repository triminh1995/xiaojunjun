# Jun Jun — một trang học ngoại ngữ (Tiếng Anh + Tiếng Trung)

Trang gộp hai phần trong một server Node thuần (0 dependency):

- `/` — màn hình chọn ngôn ngữ (nhớ lựa chọn gần nhất, nút Đổi ngôn ngữ quay lại)
- `/en/` — Tiếng Anh: lộ trình CEFR A1–C2 + TOEIC/IELTS, kho từ, luyện thi, SRS, thống kê
- `/zh/` — Jun Jun: HSK 1–6, luyện gõ, luyện nghe, thi tính giờ chống gian lận, tài liệu, kết quả, Web Push, deck chủ đề

Đăng nhập Google dùng chung một tài khoản cho cả hai phần (khóa Google của Jun Jun).
Tiến độ tiếng Anh lưu trong hồ sơ người dùng (`enState`) cùng dữ liệu Jun Jun trong `data/db.json`;
vai trò giáo viên/học sinh Jun Jun giữ nguyên. Giao diện thống nhất Mẫu 13 Sporty Blue.
Trang tự tải lại khi có bản mới (trừ lúc đang làm bài thi/test).

Khẩu hiệu chung cả hai ngôn ngữ (Trí chốt 29/12/2026): **“Mỗi ngày một bước tiến”** — giữ nguyên văn ở tiêu đề tab cả ba màn hình (chọn ngôn ngữ / English / 中文) và hiển thị dưới logo sidebar + thanh trên điện thoại ở cả hai phần.

Logo chính thức: **mẫu 2 — JJ lồng nhau nền xanh dương** (Trí chọn 29/12/2026), dùng cho icon app/PWA/manifest/apple-touch/favicon và logo trong trang. Quy tắc màu theo ngôn ngữ: tiếng Anh tông xanh mẫu 2, tiếng Trung phiên bản cam tương ứng, màn hình chọn ngôn ngữ gradient xanh→cam.

## Quy tắc giao diện (Trí chốt 28/12/2026)

**Đổi giao diện là đổi luôn cả hai phần Anh + Trung** — không sửa một phần rồi để
phần kia lệch tông. Theme dùng chung một nguồn: `public/theme.css` chứa token màu/
phông, khung trang (sidebar, thanh trên, thanh điều hướng dưới điện thoại), cụm tài
khoản + nút Đổi ngôn ngữ cạnh cụm tài khoản, hero, thẻ, nút, pill, tab, ô nhập.
Cả `/en/` và `/zh/` đều nạp `/theme.css` sau style riêng, nên sửa theme một chỗ là
cả hai phần đổi theo. `public/zh-theme.css` chỉ còn phần đặc thù tiếng Trung
(HSK/luyện gõ/nghe/thi/tài liệu/kết quả) phủ trên theme chung.

## Chạy thử máy tính

```bash
node server.js        # http://localhost:3000
DEV_LOGIN=1 node server.js   # chỉ máy tính: /auth/dev?email=...&return=/en/
```

Tuyệt đối không bật `DEV_LOGIN` trên Render.

## Dữ liệu

Toàn bộ dữ liệu (tài khoản, giáo trình, đề, kết quả, tiến độ tiếng Anh, khóa VAPID push,
file tải lên) nằm trong `data/`. Render Free deploy lại có thể xóa dữ liệu — gắn
Persistent Disk vào `data/` để bền (xem HUONG-DAN-DEPLOY.txt).
