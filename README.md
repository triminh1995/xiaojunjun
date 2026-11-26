# Lớp Học Tiếng Trung — web riêng

Trang web dạy tiếng Trung độc lập: giáo viên đưa giáo trình và đề kiểm tra lên, học viên đăng nhập bằng **tài khoản Google**, làm bài kiểm tra **tính giờ**, thoát giữa chừng là bài **dừng và khóa tại thời điểm đó**, hệ thống **tự chấm** theo đáp án + thang điểm của giáo viên (câu viết giáo viên chấm tay).

## Tên hiển thị của học viên

Sau khi đăng nhập Google, **học viên phải nhập tên hiển thị** mới vào học được (giáo viên không bị chặn ở bước này). Tên này hiện ở đầu trang trong lúc học và làm bài, và giáo viên thấy tên này trong mục **Kết quả** và **Tài khoản** (thiếu tên hiển thị thì dùng tên/email Google).

## Các kiểu câu hỏi trong đề kiểm tra

Máy tự chấm: **Trắc nghiệm**, **Đúng/Sai**, **Điền từ** (nhiều đáp án cách nhau bằng dấu |), **Sắp xếp từ thành câu** (nhập câu đúng, các từ cách nhau bằng dấu cách hoặc dấu / — lúc làm bài các từ bị xáo trộn thành thẻ cho học viên chạm xếp lại), **Sắp xếp câu thành đoạn văn** (mỗi dòng một câu theo đúng thứ tự đoạn), **Nghe — chọn hình** (tải file nghe MP3/WAV lên hoặc nhập đoạn chữ để trang đọc bằng giọng đọc sẵn có; tải hình làm đáp án và chọn hình đúng — mặc định 4 ô hình, bấm "+ Thêm hình" để thêm nhiều hình hơn, mỗi ô có nút ✕ để xóa; xóa ô nằm trước hình đúng thì đáp án tự lùi chỉ số theo, ô chưa tải hình sẽ tự bị bỏ qua khi lưu đề), **Ghép cặp câu (bảng đáp án chung)** (kiểu đề HSK: nhập bảng đáp án chung mỗi dòng một câu — trang tự đánh chữ A, B, C…; thêm các câu con, mỗi câu con chọn chữ cái ghép đúng và nhập điểm riêng; học viên chạm chọn chữ cái cho từng câu con, máy chấm theo từng câu con), **Đọc hiểu** (một nhóm gồm đoạn văn giáo viên gõ trực tiếp và/hoặc file tài liệu đọc tải lên — PDF xem ngay trong trang, hình ảnh hiện trực tiếp; kèm các câu hỏi con, mỗi câu con chọn một dạng Trắc nghiệm / Đúng-Sai / Điền từ với đáp án đúng và điểm riêng; điểm cả nhóm = tổng điểm các câu hỏi con, máy chấm theo từng câu hỏi con).

Giáo viên chấm tay trong mục Kết quả: **Tự luận**, **Đặt câu**, **Viết đoạn văn với từ đã cho** (khai các từ đã cho cách nhau bằng dấu 、 hoặc dấu phẩy).

## Tài liệu tham khảo

Mục **Tài liệu tham khảo** (cả giáo viên và học viên đều thấy trên thanh mục): tài liệu được tổ chức theo hai chiều — **mục** và **cấp độ**.

- Có sẵn hai mục mặc định: **Tài liệu bài học** (danh sách xếp theo *số thứ tự bài học* tăng dần) và **Tài liệu ôn tập** (xếp theo ngày tải lên, mới nhất trước). Giáo viên tạo thêm / đổi tên / xóa mục tùy ý (xóa mục sẽ xóa luôn các tài liệu và file trong mục).
- Giáo viên bấm **Tải tài liệu lên**: chọn file, nhập tiêu đề, chọn mục + cấp độ, ghi số thứ tự bài học (cho mục Tài liệu bài học) và ghi chú nếu cần; sửa/xóa từng tài liệu được. Chỉ tài khoản giáo viên mới tải lên/sửa/xóa được (máy chủ kiểm tra quyền).
- Học viên chọn mục → chọn cấp độ → thấy đúng các tài liệu thuộc mục + cấp độ đó. PDF, hình ảnh, video và âm thanh xem/phát ngay trong trang; định dạng khác (PPT, DOC…) tải về mở.
- Khi giáo viên xóa tài liệu, file đính kèm trên máy chủ cũng bị xóa theo (giống cách xóa file của bài học).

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
