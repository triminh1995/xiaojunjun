# Lớp Học Tiếng Trung — web riêng

Trang web dạy tiếng Trung độc lập: giáo viên đưa giáo trình và đề kiểm tra lên, học viên đăng nhập bằng **tài khoản Google**, làm bài kiểm tra **tính giờ**, thoát giữa chừng là bài **dừng và khóa tại thời điểm đó**, hệ thống **tự chấm** theo đáp án + thang điểm của giáo viên (câu tự luận giáo viên chấm tay).

## Chạy trên máy tính để xem thử

Nhấp đúp `start.bat` (Windows) hoặc `start.command` (Mac) — hoặc chạy `npm start`.
Khi chạy thử, đặt biến môi trường `DEV_LOGIN=1` để có ô "vào lớp thử" không cần khóa Google.

> ⚠️ **TUYỆT ĐỐI không đặt `DEV_LOGIN=1` trên Render** — ai cũng có thể vào bằng email bất kỳ.

## Đưa lên Render

1. Tạo repo GitHub mới, đẩy toàn bộ thư mục này lên (trừ thư mục `data/`).
2. Render → New → Web Service → chọn repo. Build Command để trống, Start Command: `npm start`.
3. Tạo khóa Google (giống lần làm cho Travel Plan):
   - Vào Google Cloud Console → tạo project mới (vd "Lop Tieng Trung") → màn hình OAuth consent → Publish.
   - Credentials → Create OAuth client ID → Web application.
   - Authorized redirect URI: `https://<ten-trang-cua-ban>.onrender.com/auth/google/callback`
4. Trong Render → Environment, thêm:
   - `GOOGLE_CLIENT_ID` = Client ID vừa tạo
   - `GOOGLE_CLIENT_SECRET` = Client Secret vừa tạo
   - `BASE_URL` = `https://<ten-trang-cua-ban>.onrender.com`
   - `TEACHER_EMAILS` = email Google của giáo viên (nhiều email cách nhau bằng dấu phẩy)
5. Deploy lại. Người đăng nhập đầu tiên (hoặc email nằm trong `TEACHER_EMAILS`) sẽ là **giáo viên**; giáo viên cấp thêm quyền giáo viên cho tài khoản khác trong mục **Tài khoản**.

## Lưu ý dữ liệu

- Dữ liệu (giáo trình, đề, kết quả, file/video đã tải lên) nằm trong thư mục `data/` trên máy chủ.
- Gói Render miễn phí dùng ổ đĩa tạm: dữ liệu **mất khi trang bị deploy lại/khởi động lại**. Muốn giữ lâu dài, gắn thêm ổ đĩa bền (Persistent Disk) trỏ vào thư mục `data`, hoặc nâng gói trả phí.
- File PowerPoint học viên tải về để mở bằng ứng dụng trình chiếu; PDF và video xem/chạy ngay trong bài học.
- Video quay trực tiếp trên trang dùng camera/mic của trình duyệt (cần cấp quyền).
