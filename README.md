# Kopi English + Jun Jun — một trang học ngoại ngữ

Trang gộp hai phần trong một server Node thuần (0 dependency):

- `/` — màn hình chọn ngôn ngữ (nhớ lựa chọn gần nhất, nút Đổi ngôn ngữ quay lại)
- `/en/` — Kopi English: lộ trình CEFR A1–C2 + TOEIC/IELTS, kho từ, luyện thi, SRS, thống kê
- `/zh/` — Jun Jun: HSK 1–6, luyện gõ, luyện nghe, thi tính giờ chống gian lận, tài liệu, kết quả, Web Push, deck chủ đề

Đăng nhập Google dùng chung một tài khoản cho cả hai phần (khóa Google của Jun Jun).
Tiến độ tiếng Anh lưu trong hồ sơ người dùng (`enState`) cùng dữ liệu Jun Jun trong `data/db.json`;
vai trò giáo viên/học sinh Jun Jun giữ nguyên. Giao diện thống nhất Mẫu 13 Sporty Blue.
Trang tự tải lại khi có bản mới (trừ lúc đang làm bài thi/test).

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
