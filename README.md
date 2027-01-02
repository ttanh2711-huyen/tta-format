# TTA-Format – Add-in Word định dạng văn bản

Add-in Microsoft Word 365 (Office.js, TypeScript) soạn và chuẩn hoá văn bản theo hai chuẩn, dùng cá nhân:

- **Chính quyền**: Nghị định 30/2020/NĐ-CP (công văn, quyết định, quy chế, biên bản, giấy tờ… theo Phụ lục III).
- **Đảng**: Hướng dẫn 05-HD/VPTW theo Quy định 399-QĐ/TW (công văn, các thể loại, nghị quyết có Phần/Chương/Điều, biên bản, văn bản đại hội, liên cơ quan…).

Giao diện tiếng Việt. Không gửi nội dung văn bản ra ngoài (xem [docs/privacy.md](docs/privacy.md)).

## Giao diện

Nút gạt chuẩn **NĐ 30 | HD 05** ở đầu bảng; thanh bên bảy tab xếp dọc (nút ở đầu thanh mở danh mục dạng cây gồm mọi tab và mục con) **Nhanh** (việc hay làm, mỗi việc một lần bấm), **Soạn** (tạo mới, tạo mẫu, chèn thêm, kho căn cứ, hàng loạt), **Khối** (khối đầu, khối cuối), **Định dạng** (nội dung, trang và style, tuỳ chọn), **Kiểm tra** (kiểm tra lỗi gom theo nhóm, chỉnh toàn bộ, phiếu trình, so bản, tên cũ), **Theo dõi** (trình duyệt, sổ văn bản, tổng hợp, tính hạn), **Cơ quan** (hồ sơ, môi trường, thử nghiệm); mỗi lần hiện một mục con, nhớ tab và mục đã mở. Đầu tab **Nhanh** là phần tổng quan: vòng đo thể thức của văn bản đang mở (sau khi bấm Kiểm tra), chỗ cần sửa theo khu vực, hồ sơ đang trình theo cấp, văn bản đến 8 tuần qua; ô nào chưa có dữ liệu thì ẩn. Đáy tab có ô tìm chức năng. Giao diện kiểu soft UI, thanh bên và danh mục là lớp kính mờ, sáng hoặc tối theo Office; phông Be Vietnam Pro (giấy phép SIL OFL) đóng kèm trong `assets/fonts`, không tải từ bên ngoài. Xem thử giao diện ngoài Word: `npm run build:dev` rồi mở `dist/preview.html` qua một máy chủ tĩnh (trang này giả lập Office, không có trong bản phát hành).

## Tính năng chính

- Thiết lập trang, cài bộ style `ND30_*` / `HD05_*`, định dạng thân và bảng, đánh số trang.
- Dựng khối đầu, khối cuối và tạo văn bản mới theo loại (registry loại văn bản, danh sách đánh số Điều/Khoản/Điểm tự động).
- **Chỉnh toàn bộ** nhiều bước có xem trước và khôi phục bản trước.
- **Dọn chữ**: chuyển phông cũ (.VnTime, VNI) sang Unicode; dọn xuống dòng mềm, đoạn bị ngắt, dòng trống, thụt đầu dòng bằng dấu cách; xem trước từng chỗ.
- **Soát chính tả, gõ nhầm** (từ lặp, dấu câu, ngoặc, quy tắc âm tiết, dấu thanh, tên địa giới); không thay cho từ điển.
- **Vừa 1 trang** trong giới hạn của chuẩn; **Mục lục** tự động từ Phần, Chương, Mục, Điều, khoản in đậm.
- **Kiểm tra văn bản**: bộ quy tắc theo từng chuẩn, nút "Sửa" từng lỗi, "Sửa tất cả" có xem trước và hoàn tác, xuất báo cáo (.txt hoặc mở thành tệp Word), "Sửa nhanh" một nút (Chỉnh toàn bộ rồi Sửa tất cả); kiểm tra và sửa cả khối đầu, khối cuối; báo thành phần thể thức còn thiếu, số trang, chỗ chưa điền (`[…]`, `[TẠO]`, `[LÁCH]`), tên cơ quan cũ theo danh sách bạn nhập và các lỗi soát nội dung (dấu cách, ngày, số thứ tự, dấu thanh, phụ lục).
- **Khung nội dung** cho tờ trình, báo cáo, kế hoạch và **bảng phân công nhiệm vụ**; chỗ chưa điền được báo khi kiểm tra.
- **So bản gốc với bản sửa**: tô vàng phần thêm hoặc sửa, lập bảng tóm tắt thay đổi. Đọc tệp ngay trên máy.
- **Soát số liệu** (cộng lại dòng tổng, đơn vị tính, mốc chốt số, lời văn khác bảng) và **đối chiếu căn cứ** với kho căn cứ.
- **Văn bản Đảng**: nhắc theo Hướng dẫn 05-HD/VPTW dòng cơ quan cấp trên, ký hiệu đảng uỷ và chi bộ, địa danh, quyền hạn ký, viện dẫn và viết tắt lần đầu; đánh số theo nhiệm kỳ cấp uỷ.
- **Trước khi trình**: phiếu kiểm 11 mục, kho căn cứ có ngày kiểm tra hiệu lực, sổ văn bản đi và đến theo Phụ lục IV Nghị định 30, nhắc văn bản đến hạn.
- **Tổng hợp báo cáo** nhiều đơn vị từ bảng dán của Excel: báo nơi chưa gửi, khác kỳ, khác đơn vị tính, khác cột.
- **Tạo hàng loạt**: một văn bản mẫu có trường `{{Tên cột}}` và một danh sách, ra nhiều tệp `.docx`.
- **Cuộc họp**: nhập thông tin một lần, tạo giấy mời, chương trình, danh sách ký tên, biên bản, thông báo kết luận.
- **Nhiệm vụ được giao**: đọc bảng phân công của văn bản đang mở vào sổ, nhắc hạn, xuất bảng tiến độ.
- **Hồ sơ thủ tục hành chính**: hạn trả theo ngày làm việc, bổ sung hồ sơ, hẹn lại; bảng tổng hợp theo Biểu 07a (Thông tư 09/2026/TT-BTP), sổ theo Mẫu số 08 (Thông tư 13/2026/TT-BTP); nhập danh sách từ Excel.
- **Danh mục tài liệu ISO**: mã hiệu, lần ban hành, ngày hiệu lực, lịch rà soát, lịch sử sửa đổi.
- **Trình duyệt**: theo dõi từng lần trình, lý do trả lại; bảng tiếp thu, giải trình ý kiến góp ý.
- **Tính hạn theo ngày làm việc**, ngày nghỉ do người dùng nhập; dòng thông tin tài liệu ISO ở đầu trang; nhắc sao lưu các sổ.
- Dấu chỉ mức độ khẩn, các thành phần bổ sung của văn bản Đảng.
- **Phụ lục**: chèn phụ lục trang dọc hoặc trang ngang, đánh số trang riêng cho từng phụ lục; kiểm tra số thứ tự, tên, dòng kèm theo.
- **Bố cục và đường kẻ**: kiểm tra số thứ tự, kiểu số và cách trình bày Phần, Chương, Mục, Điều gõ tay, khoản có tiêu đề; tiêu đề đứng riêng một dòng, không có dấu cuối; đường kẻ dưới tiêu ngữ, tên cơ quan, trích yếu, tiêu đề Đảng.
- **Bảng đối chiếu thể thức**: sau khi kiểm tra, mỗi thành phần của chuẩn một dòng, ghi đạt, sai, thiếu hoặc chưa kiểm tra được, kèm mục của Nghị định 30, Hướng dẫn 05. Khối đầu, khối cuối được xét phông, cỡ chữ, đậm, nghiêng, canh giữa, ký hiệu theo tên loại, "Như trên", nơi lưu.
- **Bảng biểu và màu chữ**: giữ nguyên trang ngang khi chỉnh lề, lặp hàng tiêu đề, không cắt đôi hàng, canh phải cột số; báo và sửa chữ không phải màu đen.
- Hồ sơ cơ quan, preset, xuất và nhập cấu hình.

## Cài đặt và sử dụng

Xem [docs/huong-dan-cai-dat.md](docs/huong-dan-cai-dat.md). Cần Microsoft 365 bản 2507 trở lên để dùng đủ tính năng.

## Phát triển

Cần Node.js 24 trở lên.

```bash
npm ci                 # cài thư viện
npm run dev-server     # máy chủ phát triển https://localhost:3000
npm start              # mở Word với bản thử từ manifest.dev.xml (manifest.xml là bản phát hành)
npm run typecheck && npm run lint && npm test
npm run build          # bản build thường
```

Cấu trúc: `src/standards` (quy tắc từng chuẩn), `src/ooxml` (dựng OOXML), `src/templates` và `src/standards/hd05/templates` (họ mẫu văn bản), `src/checker` (bộ kiểm tra), `src/office` (gọi Word), `src/ui` (giao diện), `src/settings` (cấu hình cục bộ), `tasks/` (kế hoạch và tiến độ), `docs/` (tài liệu).

## Phát hành

Đẩy lên nhánh `main` thì GitHub Actions ([.github/workflows/pages.yml](.github/workflows/pages.yml)) chạy kiểm tra, build bản phát hành, tạo manifest với địa chỉ GitHub Pages, quét bản build rồi đưa lên GitHub Pages. Làm tay trên máy:

```bash
npm run build:release
npm run manifest:release -- "https://<tài khoản>.github.io/<repo>"
npm run check:release
```

Đổi số phiên bản trong `package.json` trước khi phát hành (manifest lấy theo đó).

## Kiểm thử

`npm test` chạy kiểm thử tự động. Phần phải thử trong Word thật nằm ở [docs/test-matrix.md](docs/test-matrix.md).
