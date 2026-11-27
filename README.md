# Lớp Học Tiếng Trung — web riêng

Trang web dạy tiếng Trung độc lập: giáo viên đưa giáo trình và đề kiểm tra lên, học viên đăng nhập bằng **tài khoản Google**, làm bài kiểm tra **tính giờ**, thoát giữa chừng là bài **dừng và khóa tại thời điểm đó**, hệ thống **tự chấm** theo đáp án + thang điểm của giáo viên (câu viết giáo viên chấm tay).

## Tên hiển thị của học viên

Sau khi đăng nhập Google, **học viên phải nhập tên hiển thị** mới vào học được (giáo viên không bị chặn ở bước này). Tên này hiện ở đầu trang trong lúc học và làm bài, và giáo viên thấy tên này trong mục **Kết quả** và **Tài khoản** (thiếu tên hiển thị thì dùng tên/email Google).

## Các kiểu câu hỏi trong đề kiểm tra

Máy tự chấm: **Trắc nghiệm**, **Đúng/Sai**, **Điền từ** (nhiều đáp án cách nhau bằng dấu |), **Sắp xếp từ thành câu** (nhập câu đúng, các từ cách nhau bằng dấu cách hoặc dấu / — lúc làm bài các từ bị xáo trộn thành thẻ cho học viên chạm xếp lại), **Sắp xếp câu thành đoạn văn** (mỗi dòng một câu theo đúng thứ tự đoạn), **Nghe — chọn hình** (tải file nghe MP3/WAV lên hoặc nhập đoạn chữ để trang đọc bằng giọng đọc sẵn có; tải hình làm đáp án và chọn hình đúng — mặc định 4 ô hình, bấm "+ Thêm hình" để thêm nhiều hình hơn, mỗi ô có nút ✕ để xóa; xóa ô nằm trước hình đúng thì đáp án tự lùi chỉ số theo, ô chưa tải hình sẽ tự bị bỏ qua khi lưu đề), **Ghép cặp câu (bảng đáp án chung)** (kiểu đề HSK: nhập bảng đáp án chung mỗi dòng một câu — trang tự đánh chữ A, B, C…; thêm các câu con, mỗi câu con chọn chữ cái ghép đúng và nhập điểm riêng; học viên chạm chọn chữ cái cho từng câu con, máy chấm theo từng câu con), **Đọc hiểu** (một nhóm gồm đoạn văn giáo viên gõ trực tiếp và/hoặc file tài liệu đọc tải lên — PDF xem ngay trong trang, hình ảnh hiện trực tiếp; kèm các câu hỏi con, mỗi câu con chọn một dạng Trắc nghiệm / Đúng-Sai / Điền từ với đáp án đúng và điểm riêng; điểm cả nhóm = tổng điểm các câu hỏi con, máy chấm theo từng câu hỏi con).

Giáo viên chấm tay trong mục Kết quả: **Tự luận**, **Đặt câu**, **Viết đoạn văn với từ đã cho** (khai các từ đã cho cách nhau bằng dấu 、 hoặc dấu phẩy).

## Nhập đề kiểm tra từ file

Trong trình tạo đề có nút **📥 Nhập từ file**: giáo viên chọn file đề soạn sẵn, trang tự nhận dạng câu hỏi và điền vào trình soạn để xem lại/sửa rồi mới bấm Lưu (không tự lưu thành đề). Nhận file **.docx**, **.txt** và **.pdf** (PDF phải có lớp chữ — xuất từ Word/Google Docs; PDF scan/ảnh chụp không đọc được). Quy ước viết file (có file mẫu `public/mau-de-thi.txt` và `public/mau-de-thi.docx` để tải về sửa theo): mỗi câu bắt đầu bằng "Câu 1:" (hoặc "1."); lựa chọn ghi "A." "B."… (chung một dòng cũng được); đáp án ở dòng "Đáp án: …" (chữ cái cho trắc nghiệm, Đúng/Sai cho câu đúng-sai, từ cần điền cho câu điền từ — nhiều đáp án cách nhau bằng dấu |); câu tự luận ghi thêm [Tự luận]; điểm ghi "(2 điểm)" trong câu hỏi, mặc định 1 điểm. Chỉ nhận dạng 4 dạng: trắc nghiệm, đúng/sai, điền từ, tự luận; phần nào không nhận dạng được trang sẽ báo rõ để nhập tay. Nếu trình soạn đang có câu, trang hỏi trước khi thêm nối tiếp hay thay thế toàn bộ.

## Cấp độ của học viên

Hệ thống có sẵn thang 6 cấp theo HSK: **HSK 1 → HSK 6**. (Bản cũ dùng tên "Cấp 1 — Nhập môn…Cấp 6 — Cao cấp 2": khi máy chủ nạp dữ liệu cũ, các cấp còn mang tên mặc định cũ sẽ tự đổi tên sang HSK tương ứng — chỉ đổi tên, giữ nguyên mọi liên kết; cấp giáo viên đã tự đặt tên khác thì giữ nguyên.)

Học viên **tự chọn cấp độ ngay lúc thiết lập ban đầu**: ở màn hình nhập tên sau khi đăng nhập lần đầu có thêm ô chọn cấp độ (nhập tên + chọn cấp mới vào được lớp). Tài khoản cũ đã có tên nhưng chưa có cấp sẽ gặp màn hình chọn cấp độ để tự chọn luôn, không cần chờ giáo viên. Sau khi đã vào học, học viên **không tự đổi cấp được nữa** — giáo viên xếp/điều chỉnh cấp cho từng học viên trong mục **Tài khoản** (ô chọn "Cấp độ" trong thẻ của học viên). Học viên **chỉ học và làm kiểm tra đúng cấp độ của mình**:

- Trang chủ chỉ hiện các bài học thuộc cấp của mình; danh sách đề chỉ có đề thuộc cấp của mình và **đề chung** (đề không gắn cấp độ thì cấp nào cũng làm được).
- **Tài liệu tham khảo KHÔNG theo cấp độ**: học viên xem được tài liệu của mọi cấp và tự chọn cấp bằng ô chọn cấp độ trong mục Tài liệu (xem mục "Tài liệu tham khảo" bên dưới).
- Máy chủ chặn thật (không chỉ ẩn giao diện): gọi API lấy bài học cấp khác, bắt đầu làm đề cấp khác, hay mở file của bài học cấp khác đều bị từ chối (403). (File thuộc tài liệu tham khảo thì không chặn theo cấp.)
- Học viên **chưa có cấp** (vd giáo viên bỏ xếp cấp giữa chừng) sẽ thấy thông báo "Bạn chưa được xếp cấp độ…" ở tab Bài học và Kiểm tra, và không thấy bài học/đề nào — nhưng vẫn dùng mục Tài liệu tham khảo bình thường; lần mở web sau sẽ được mời tự chọn cấp ở màn hình chọn cấp độ.
- Kết quả các bài đã làm từ trước (kể cả đề khác cấp) vẫn xem lại bình thường trong mục Kết quả.

## Xem thử như học viên (giáo viên)

Trong mục **Tài khoản** có thẻ **"Xem thử như học viên"**: giáo viên chọn một cấp độ rồi bấm **Xem thử** để nhìn trang đúng như học viên của cấp đó (bài học + đề theo cấp, tài liệu mọi cấp). Đây là chế độ **chỉ xem**: không bắt đầu làm bài được, mọi thao tác ghi/quản trị đều bị máy chủ chặn (403), quyền tải file tính như học viên chưa được cấp quyền. Thanh báo "Đang xem như học viên — HSK X" luôn hiện ở trên cùng kèm nút **Thoát xem thử**. Trạng thái xem thử chỉ lưu ở phiên đăng nhập — vai trò giáo viên trong dữ liệu **không hề thay đổi**, thoát xem thử là trở lại đầy đủ quyền ngay.

## Quyền tải file của học viên

Mỗi học viên có quyền tải file **riêng** (`canDownload`), **mặc định là khóa** cho mọi học viên — kể cả tài khoản mới đăng nhập lần đầu. Giáo viên điều khiển trong mục **Tài khoản**:

- Trong thẻ của từng học viên có công tắc **"Tải file"**: bật riêng cho học viên nào thì học viên đó tải được.
- Thẻ "Quyền tải file của học viên" ở trên cùng là công tắc tổng: bật = mở cho **tất cả**, tắt = khóa **tất cả**; dòng trạng thái hiện dạng đếm, vd "Đang mở cho 2/5 học viên" (công tắc tổng chỉ hiện bật khi mọi học viên đều được mở).
- Khi bị khóa: học viên vẫn xem/phát được trong trang các file xem được (PDF, hình, video, âm thanh) nhưng không tải được các file thuộc diện chỉ-tải (slide/file đính kèm bài học và tài liệu) — máy chủ trả 403 kể cả khi xin file trực tiếp qua đường dẫn. Giáo viên luôn tải được.

## Tài liệu tham khảo

Mục **Tài liệu tham khảo** (cả giáo viên và học viên đều thấy trên thanh mục): tài liệu được tổ chức theo hai chiều — **mục** và **cấp độ**.

- Có sẵn hai mục mặc định: **Tài liệu bài học** (danh sách xếp theo *số thứ tự bài học* tăng dần) và **Tài liệu ôn tập** (xếp theo ngày tải lên, mới nhất trước). Giáo viên tạo thêm / đổi tên / xóa mục tùy ý (xóa mục sẽ xóa luôn các tài liệu và file trong mục).
- Giáo viên bấm **Tải tài liệu lên**: chọn file, nhập tiêu đề, chọn mục + cấp độ, ghi số thứ tự bài học (cho mục Tài liệu bài học) và ghi chú nếu cần; sửa/xóa từng tài liệu được. Chỉ tài khoản giáo viên mới tải lên/sửa/xóa được (máy chủ kiểm tra quyền).
- Học viên chọn mục → chọn cấp độ bằng ô chọn cấp (mặc định là cấp của mình nếu đã được xếp cấp) → xem được tài liệu của **mọi cấp độ**, kể cả khi chưa được xếp cấp. PDF, hình ảnh, video và âm thanh xem/phát ngay trong trang; định dạng khác (PPT, DOC…) tải về mở (nếu được giáo viên mở quyền tải).
- Người xem **có quyền tải** (giáo viên luôn có; học viên khi được mở quyền) thấy thêm một hàng **"Tải file gốc về máy"** ngay dưới khung xem của các file xem-trong-trang (PDF/hình/video/âm thanh) trong mục Tài liệu; không có quyền thì không hiện gì thêm. (Cách hiển thị file trong bài học không đổi.)
- Khi giáo viên xóa tài liệu, file đính kèm trên máy chủ cũng bị xóa theo (giống cách xóa file của bài học).

## Tự động cập nhật & thông báo nộp bài

- **Tự động cập nhật phía học viên**: trang của học viên tự thăm dò máy chủ mỗi **10 giây** (và mỗi khi quay lại tab) qua `GET /api/sync`. Khi giáo viên thêm/sửa/xóa bài học, đề, tài liệu, xếp lại cấp độ, đổi vai trò hay mở/khóa quyền tải, trang học viên **tự cập nhật ngay tại chỗ — không tải lại trang** (độ trễ tối đa thực tế = một chu kỳ thăm dò, ~10 giây). Nếu học viên đang làm bài kiểm tra dở, đang đọc chi tiết bài học/tài liệu, hoặc giáo viên đang soạn bài/đề dở, bản cập nhật được **hoãn** và áp dụng ngay khi quay về trạng thái bình thường (riêng trang chi tiết bài học/tài liệu thì được làm mới tại chỗ nếu mục đó còn tồn tại) — tuyệt đối không làm mất bài đang làm hay nội dung đang soạn.
- **Thông báo cho giáo viên**: mỗi khi một bài làm kết thúc (nộp bài / hết giờ / dừng giữa chừng), máy chủ tạo một thông báo. Giáo viên thấy biểu tượng chuông 🔔 ở đầu trang kèm huy hiệu đỏ đếm số chưa đọc (cập nhật theo cùng chu kỳ thăm dò); bấm chuông để xem danh sách (tên học viên, tên đề, trạng thái, điểm, thời gian — mới nhất ở trên), mở xem là tự đánh dấu đã đọc. Giữ tối đa 100 thông báo mới nhất.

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
5. Deploy lại. Khi đã khai `TEACHER_EMAILS` thì **chỉ** các email trong đó mới tự thành **giáo viên** khi đăng nhập (kể cả sau khi máy chủ khởi động lại và dữ liệu bị xóa sạch); mọi email khác đều là học viên. Chỉ khi **không** khai `TEACHER_EMAILS` thì người đăng nhập đầu tiên mới thành giáo viên (để cài đặt lần đầu). Giáo viên cấp thêm quyền giáo viên cho tài khoản khác trong mục **Tài khoản**.

## Lưu ý dữ liệu

- Dữ liệu (giáo trình, đề, kết quả, file/video đã tải lên) nằm trong thư mục `data/` trên máy chủ.
- Gói Render miễn phí dùng ổ đĩa tạm: dữ liệu **mất khi trang bị deploy lại/khởi động lại**. Muốn giữ lâu dài, gắn thêm ổ đĩa bền (Persistent Disk) trỏ vào thư mục `data`, hoặc nâng gói trả phí.
- File PowerPoint học viên tải về để mở bằng ứng dụng trình chiếu; PDF và video xem/chạy ngay trong bài học.
- Video bài giảng được tải lên từ file có sẵn trong trình soạn bài học (không còn tính năng quay video trực tiếp trên trang).
- Thẻ ghi nhớ trong bài học hiển thị dạng lưới nhiều thẻ cùng lúc (điện thoại 2 cột, màn hình rộng 3–4 cột); chạm vào từng thẻ để lật 3D xem pinyin/nghĩa, nút 🔊 trên thẻ vẫn bấm nghe phát âm bình thường.
