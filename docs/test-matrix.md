# Ma trận kiểm thử (T23)

Hai cột kiểm thử: **Tự động** là phần `npm test` đã kiểm bằng mã (không có Word); **Word thật** là phần chỉ bạn kiểm được trên Microsoft 365 và **chưa thử**: mỗi ô còn trống `[ ]`, hãy đánh dấu `[x]` khi đạt hoặc ghi lỗi vào cột Ghi chú. Mọi dòng "Word thật" hiện đều chưa thử vì add-in chưa từng chạy trong Word ở các task từ T7 trở đi.

## Môi trường thử

| Mục | Giá trị (điền khi thử) |
| --- | --- |
| Hệ điều hành | |
| Microsoft 365, số bản (File > Account > About Word) | |
| Bộ API đủ (mục "Môi trường Word" ở đầu add-in báo "đủ tính năng") | |
| Ngày thử | |

Cần bản có WordApiDesktop 1.3 (Microsoft 365 bản 2507 trở lên). Word trên Mac và Word Online chỉ thử nếu tiện; tính năng thiếu bộ API phải hiện thông báo rõ chứ không được lỗi im lặng.

## 1. Nền tảng

| Tính năng | Tự động | Word thật: Chính quyền | Word thật: Đảng | Ghi chú |
| --- | --- | --- | --- | --- |
| Chọn và nhận diện chuẩn, ghi chuẩn vào tài liệu | Có (nhận diện, quyết định chuẩn) | [ ] | [ ] | Mở tài liệu có quốc hiệu, tài liệu có tiêu đề Đảng, tài liệu trộn cả hai |
| Thiết lập trang (khổ, lề, khoảng cách header) | Có (kế hoạch, kiểm tra giá trị) | [ ] | [ ] | Chuẩn Đảng: thử cả lề đối xứng khi in hai mặt |
| Cài bộ style (tiền tố `ND30_` / `HD05_`) | Có (đặc tả style, XML) | [ ] | [ ] | Chạy hai lần: không tạo trùng; giãn dòng Exactly của chuẩn Đảng |
| Định dạng nội dung và bảng biểu | Có (phân loại đoạn) | [ ] | [ ] | Giữ và xoá định dạng cục bộ |
| Đánh số trang (trang 1 ẩn, cỡ, căn giữa) | Có (header OOXML) | [ ] | [ ] | In PDF kiểm tra 10 mm cách mép trên (Đảng) |
| Chỉnh toàn bộ (7 bước) và khôi phục bản trước khi chỉnh | Có (khung chạy bước) | [ ] | [ ] | Văn bản có lỗi cài sẵn; bấm Ctrl+Z một lần |

## 2. Khối đầu, khối cuối, tạo văn bản

| Tính năng | Tự động | Word thật: Chính quyền | Word thật: Đảng | Ghi chú |
| --- | --- | --- | --- | --- |
| Chèn khối đầu (bảng, đường kẻ, số, ngày, Kính gửi) | Có (golden OOXML) | [ ] | [ ] | Đường kẻ nổi (Insert > Shapes > Line) có còn sau khi chèn? |
| Chèn khối cuối (Nơi nhận, chức vụ, họ tên) | Có (golden) | [ ] | [ ] | |
| Tạo công văn | Có (ghép khối) | [ ] | [ ] | Tài liệu có sẵn nội dung: hộp xác nhận và khôi phục |
| Nhóm có tên loại và trích yếu (15 loại Chính quyền, các thể loại Đảng) | Có (mọi loại, 0 lỗi) | [ ] | [ ] | Thử ít nhất 3 loại, in PDF đối chiếu mẫu |
| Nghị quyết, quyết định cá biệt (căn cứ, Điều tự đánh số) | Có (golden, kiểm tra căn cứ) | [ ] | — | Thêm, xoá Điều: số tự cập nhật; Tab xuống Khoản |
| Quy chế, quy định: Chương, Mục, Điều | Có (golden, đánh số năm cấp) | [ ] | [ ] | Đảng: thử "Phần", "Chương", số La Mã và số bằng chữ |
| Biên bản; hợp đồng, bản ghi nhớ, bản thỏa thuận (khối ký 2 đến 4 bên) | Có (golden 2, 3, 4 bên) | [ ] | [ ] | Tên bên rất dài; Đảng: dòng xác nhận chữ ký |
| Giấy mời, giấy giới thiệu, công điện, giấy nghỉ phép, thư công | Có (golden) | [ ] | [ ] | Bố cục chưa đối chiếu nguyên văn Phụ lục III và HD 05 |
| Văn bản đại hội, văn bản liên cơ quan | Có (0 lỗi) | — | [ ] | |

## 3. Kiểm tra và sửa

| Tính năng | Tự động | Word thật: Chính quyền | Word thật: Đảng | Ghi chú |
| --- | --- | --- | --- | --- |
| Kiểm tra văn bản (trang, đoạn, khối đầu, khối cuối) | Có (hàng trăm ca) | [ ] | [ ] | Dùng một văn bản thật, ghi lại báo sai |
| Nút "Đến vị trí" | Không | [ ] | [ ] | Bảng lồng nhau và khối `w:sdt` có thể lệch chỉ số đoạn |
| Nút "Sửa" từng lỗi | Có (giả lập trên bản sao) | [ ] | [ ] | Lỗi giãn dòng Exactly ghi lại đoạn bằng OOXML |
| Sửa tất cả: xem trước, áp dụng, hoàn tác, Ctrl+Z | Có (gom, giả lập) | [ ] | [ ] | Đo thời gian văn bản 100 trang |
| Xuất báo cáo (sao chép, tải về .txt, mở .docx) | Có (định dạng chữ, zip .docx đọc lại được) | [ ] | [ ] | Tải về và "Mở báo cáo trong Word" có chạy trong Word không? |
| Sửa nhanh (Chỉnh toàn bộ rồi Sửa tất cả), Hoàn tác | Có (từng phần) | [ ] | [ ] | Một nút, hoàn tác về bản chụp |
| Kiểm tra sửa khối đầu, khối cuối (thêm dấu *, 5 gạch nối, gạch đầu dòng, họ tên, học hàm) | Có (giả lập) | [ ] | [ ] | `insertAfter` chèn đoạn đúng chỗ trong ô bảng? |
| Bản sao y, trích sao, sao lục; sổ số; danh bạ nơi nhận; Khoản/Điểm dựng sẵn; điền giả định | Có (golden, logic) | [ ] | [ ] | Tạo từng loại, xem bố cục |
| Báo thiếu thành phần thể thức, số trang; sửa số trang từ bảng kiểm tra | Có (logic) | [ ] | [ ] | Xoá từng thành phần rồi kiểm tra; văn bản số trang ở lề dưới |
| Đặt khối bản sao sau văn bản đang mở (Mẫu 3.1) | Có (golden) | [ ] | [ ] | Văn bản nhiều trang, đường kẻ hết vùng chữ, khôi phục được |
| Tên cũ, dấu cách thừa, dấu thanh: sửa từng chỗ, sửa cả nhóm | Có (logic) | [ ] | [ ] | Kiểm tra định dạng chữ hai bên không đổi |
| Kho căn cứ, chèn tại con trỏ; phiếu trình; sổ văn bản đến và nhắc hạn | Có (logic) | [ ] | [ ] | Mở bảng trong Word, tải Excel |
| Khung nội dung khi tạo mới và tại con trỏ; bảng phân công nhiệm vụ | Có (OOXML, bản in LibreOffice) | [ ] | [ ] | Con trỏ nằm ở chỗ điền đầu tiên; style còn đúng khi tài liệu chưa cài style |
| So bản gốc: chọn tệp .docx, chụp bản đang mở, tô vàng, bỏ tô, bảng tóm tắt | Có (logic, Word giả lập, Chromium) | [ ] | [ ] | Chữ trong bảng, số hiệu có gạch nối không ngắt, đoạn dài quá 255 ký tự |
| Soát số liệu trong bảng; đối chiếu căn cứ với kho | Có (mô hình) | [ ] | [ ] | Thử với bảng thật có ô gộp, nhiều dòng cộng nhóm |
| Tạo hàng loạt: chèn trường tại con trỏ, đọc văn bản đang mở, mở thử, tải `.zip` | Có (logic, tệp .docx nén thật, bản in LibreOffice) | [ ] | [ ] | `getFileAsync` trong Word; tải `.zip` từ bảng add-in; mẫu có khối đầu, khối cuối, số trang |
| Tổng hợp báo cáo, trình duyệt, bảng tiếp thu, tính hạn, sao lưu và khôi phục | Có (logic, Chromium) | [ ] | [ ] | Dán bảng thật từ Excel có ô gộp; mở bảng trong Word; tải `.json` |
| Dòng thông tin ISO ở đầu trang: ghi, ghi lại, bỏ | Có (Word giả lập) | [ ] | [ ] | Có số trang và đầu trang riêng cho trang 1; số trang vẫn đúng |
| Cảnh báo trộn dấu hiệu hai chuẩn | Có | [ ] | [ ] | |
| Số hiệu liền một khối (gạch nối không ngắt): cảnh báo `text.sohieu.nobreak`, Sửa nhanh, khối đầu và căn cứ tạo mới | Có (OOXML, mô hình, golden) | [ ] | [ ] | Chưa chạy trong Word: ghi lại đoạn bằng OOXML có giữ số đoạn, định dạng, và hiển thị "NĐ-CP" liền một khối khi hẹp dòng không? Đoạn trong bảng chỉ báo, không sửa tự động |
| Viện dẫn lần đầu chưa đầy đủ (`cite.first.short`, chỉ báo); viện dẫn lại vẫn ghi đầy đủ (`cite.repeat.full`): báo và Sửa nhanh cắt cụm "ngày … của …" | Có (mô hình, giả lập) | [ ] | [ ] | Dùng báo cáo có ba mục cùng viện dẫn "Nghị định số 30/2020/NĐ-CP ngày … của Chính phủ…"; sửa xong còn đúng chữ, định dạng? |
| Thứ tự căn cứ (`basis.order.*`): Theo đề nghị ở cuối, văn bản cấp cao trước | Có (mô hình) | [ ] | Không áp dụng | Chỉ cảnh báo, không tự sửa; dời dòng bằng Alt + Shift + mũi tên |
| Chữ ký không rơi một mình sang trang (`footer.keepWithBody`) và hàng chữ ký không bị chia qua hai trang | Có (OOXML, mô hình) | [ ] | [ ] | Chưa chạy trong Word: tạo văn bản có khối chữ ký nằm sát cuối trang, chạy Sửa nhanh, xem đoạn cuối có kéo sang trang sau cùng chữ ký; ghi lại đoạn giữ số đoạn, định dạng? |
| Tên ngày lễ (`cap.holiday`, `cap.holidayDate`): "ngày Quốc khánh 2-9", Sửa nhanh | Có (mô hình, giả lập) | [ ] | [ ] | Gõ "Ngày Quốc Khánh 2/9" giữa câu, chạy Sửa nhanh; "Ngày" đầu câu giữ hoa? |
| Kính gửi từ hai nơi: gạch đầu dòng, dấu cuối `;` và `.` (`header.kinhGui.dash`, `header.kinhGui.punctuation`); tờ trình, báo cáo tạo mới có gạch đầu dòng dưới dấu hai chấm | Có (mô hình) | [ ] | Không áp dụng | Công văn có hai nơi nhận ở khối đầu: nhận diện đúng ô bên cạnh nhãn? |
| Danh sách người kèm chức vụ (`punct.list.person`); nội dung kết thúc `./.` (`body.endMark`, mọi loại văn bản) | Có (mô hình, giả lập) | [ ] | [ ] | Sửa nhanh cắt đúng chỗ, giữ định dạng chữ? |
| Văn bản Đảng: dòng cơ quan cấp trên, ký hiệu ĐU và CB, địa danh, T/M và K/T, viết tắt lần đầu, vị trí dấu khẩn và dự thảo | Có (mô hình, ví dụ của bản gốc) | Không áp dụng | [ ] | Chạy trên vài văn bản chi bộ, đảng uỷ thật; xem có báo nhầm không |
| Ghi chỉ dẫn ở góc phải trang đầu; số trang các trang sau vẫn đúng | Có (Word giả lập) | Không áp dụng | [ ] | Trang 1 có và chưa có đầu trang riêng; in thử, đo 10 mm |
| Số văn bản Đảng theo nhiệm kỳ: gộp số cũ, thêm, sửa, xoá nhiệm kỳ | Có | Không áp dụng | [ ] | So số gợi ý với sổ văn thư |
| Bảng rộng hơn vùng chữ (`table.width`), Sửa nhanh AutoFit Window | Có (mô hình); `autoFitWindow` chưa chạy trong Word | [ ] | [ ] | Bảng 224 mm trong vùng chữ 160 mm: sau sửa còn đúng số cột, cột ghi chú nằm trong lề? |

## 4. Thành phần bổ sung và cấu hình

| Tính năng | Tự động | Word thật: Chính quyền | Word thật: Đảng | Ghi chú |
| --- | --- | --- | --- | --- |
| Dấu chỉ mức độ khẩn (khung viền đơn) | Có (golden) | [ ] | [ ] | Kích thước 30×8, 40×8, 20×8 mm (Chính quyền) |
| Trang phụ lục, nhãn tự đánh số nối tiếp | Có (golden) | [ ] | [ ] | Chèn hai, ba phụ lục liên tiếp |
| Số trang riêng cho từng phụ lục | Có (tính thử công thức, Word giả lập) | [ ] | [ ] | **Thử trước tiên.** Văn bản 3 trang, hai phụ lục; xem ở File > Print: 2, 3, rồi 1, 2, rồi 1. Xoá một phụ lục, Kiểm tra văn bản phải báo |
| Phụ lục trang ngang | Có (Word giả lập) | [ ] | [ ] | Phần thân vẫn dọc; nhãn phụ lục ở đầu trang ngang, không có dòng trống phía trên |
| Chỉnh trang khi văn bản có trang ngang | Có (Word giả lập) | [ ] | [ ] | Thiết lập trang, Chỉnh toàn bộ, Sửa nhanh: trang ngang vẫn ngang, lề trên bằng lề trái của trang dọc |
| Trình bày bảng: lặp tiêu đề, canh số, không cắt đôi hàng | Có (Word giả lập) | [ ] | [ ] | Bảng trên 15 hàng, có ô nhiều dòng ở cuối trang |
| Chữ khác màu đen: báo và sửa | Có | [ ] | [ ] | Tô đỏ một cụm giữa đoạn và một ô trong bảng |
| Phạm vi lưu hành, dự thảo, không phổ biến, thông tin liên hệ | Có (golden) | — | [ ] | |
| Hồ sơ cơ quan: thêm, sửa, xoá, mặc định, dùng | Có | [ ] | [ ] | Đóng mở lại Word: hồ sơ còn |
| Xuất, nhập cấu hình sang máy khác | Có (khứ hồi, từ chối file sai) | [ ] | [ ] | Gồm preset |
| Preset, tuỳ chọn nhanh, ngoại lệ ngoài khoảng | Có | [ ] | [ ] | |
| Tạo giấy mời, chương trình, biên bản, thông báo kết luận từ mục Cuộc họp | Có (nội dung, bộ kiểm lỗi, bản in thử bằng LibreOffice) | [ ] | [ ] | Khối ký không rơi một mình sang trang sau; con trỏ ở chỗ `[…]` đầu tiên |
| Mỗi nơi một giấy mời qua mục Hàng loạt | Có (danh sách, trường) | [ ] | [ ] | Tạo giấy mời mẫu, lưu, rồi tạo hàng loạt |
| Đọc bảng phân công vào sổ nhiệm vụ | Có (ô gộp, dòng nhóm, chỗ trống) | [ ] | [ ] | Thử với bảng tự kẻ của cơ quan |
| Hồ sơ TTHC: hạn, bổ sung, hẹn lại, kết thúc | Có (ngày nghỉ, hai cách tính, ba mốc nhắc) | [ ] | [ ] | So hạn với giấy hẹn thật |
| Bảng tổng hợp Biểu 07a, sổ Mẫu số 08 | Có (cân số giữa các cột và hai kỳ liền nhau, bản in thử bằng LibreOffice) | [ ] | [ ] | So với số trên hệ thống một cửa |
| Nhập hồ sơ TTHC, danh mục ISO dán từ Excel | Có | [ ] | [ ] | Dùng tệp xuất thật của hệ thống |
| Tài liệu ISO: ban hành lại, rà soát, ghi đầu trang | Có (trừ ghi đầu trang) | [ ] | [ ] | Mở đúng tệp rồi mới ghi đầu trang |
| Văn bản gõ tay có Chương, Mục, Điều: báo kiểu số, thứ tự, canh giữa, in hoa; bấm Sửa | Có (tài liệu dựng từ OOXML) | [ ] | [ ] | Thử một quy chế cũ không dùng add-in; câu văn mở đầu "Điều 5 Nghị định này…" không bị báo |
| Đường kẻ dưới tiêu ngữ, tên cơ quan, trích yếu: thiếu, quá ngắn, quá dài | Có (đường kẻ kiểu mới và kiểu cũ) | [ ] | [ ] | Thử văn bản có đường kẻ vẽ tay bằng Shapes và tệp .doc cũ; đường kẻ đang đúng không bị báo |
| Tiêu đề không có dấu cuối (`structure.title.mark`), nội dung viết liền sau tiêu đề đậm (`structure.title.line`) | Có (mô hình, Word giả lập); tách đoạn chưa chạy trong Word | [ ] | [ ] | Gõ "1. **Công tác chỉ đạo:** Trong tháng…" (câu dài), bấm Sửa: tiêu đề một dòng, đậm, không dấu; nội dung thành đoạn mới, chữ thường, giữ thụt dòng; Ctrl+Z trả lại như cũ |
| Khối đầu, khối cuối sai phông, cỡ, đậm, nghiêng, canh lề; ký hiệu sai tên loại; thiếu "Như trên", "Lưu: VT" | Có (bộ thử cố ý làm sai, `src/checker/coYLamSai.test.ts`) | [ ] | [ ] | Lấy một văn bản thật, đổi sai vài chỗ rồi kiểm tra; bấm Sửa từng chỗ. Văn bản nào báo nhầm thì ghi lại câu báo |
| Đường kẻ dưới trích yếu bằng Shapes > Line; nút Sửa trên văn bản có sẵn, trích yếu một dòng và hai dòng | Có (OOXML; nhìn thử bằng LibreOffice) | [ ] | [ ] | Đường kẻ nằm dưới dòng cuối, giữa trang, dài 1/2 dòng cuối; bấm vào phải chọn được như một hình vẽ; Ctrl+Z hoàn tác |
| Chữ viết tắt người soạn hạ xuống dưới ở dòng Lưu; nút "Hạ chữ này ở văn bản đang mở" | Có (OOXML và Word giả) | [ ] | [ ] | Chỉ chữ TTA nhỏ và thấp hơn dòng; dấu chấm cuối vẫn bình thường; Ctrl+Z hoàn tác |
| Tạo văn bản khi Normal thụt dòng đầu 1,27 cm: đường kẻ, tên loại, trích yếu cùng một trục giữa; nơi nhận sát lề trái | Có (OOXML) | [ ] | [ ] | Kết quả tạo văn bản không còn báo "quy tắc giãn dòng ... atLeast" |
| Bảng đối chiếu thể thức; báo cáo Word có bảng | Có (tệp .docx dựng thử) | [ ] | [ ] | Mở báo cáo .docx từ nút Báo cáo: bảng năm cột, không tràn lề |

## 5. Trợ năng và xử lý lỗi

| Mục | Tự động | Word thật | Ghi chú |
| --- | --- | --- | --- |
| Mọi nút, ô nhập, ô chọn tới được bằng Tab và dùng được bằng Enter, Space | Không | [ ] | Duyệt từ trên xuống dưới, không cần chuột |
| Bốn tab (Nghị định 30, Hướng dẫn 05, Kiểm tra, Cơ quan): chuyển bằng chuột và bằng mũi tên, Home, End; tab chuẩn đổi chuẩn đang dùng | Có (logic phím, trạng thái; đã xem trên trang xem trước) | [ ] | Đổi từ tab Nghị định 30 sang Hướng dẫn 05 trên tài liệu có nội dung: hộp xác nhận hiện đúng |
| Mục xổ ra mở, đóng bằng chuột và bàn phím; trạng thái mở còn sau khi đóng mở lại add-in | Có (lưu trạng thái) | [ ] | |
| Có khung nhìn thấy rõ khi điều khiển đang được chọn | Có (`:focus-visible` có trong CSS) | [ ] | |
| Tên cho trình đọc màn hình (Narrator) | Có (quy tắc đặt tên) | [ ] | Mở Narrator, nghe vài ô nhập |
| Tương phản màu chữ ≥ 4,5:1 | Có (tính từ CSS) | [ ] | Thử chế độ tương phản cao của Windows |
| Tiếng Việt: không còn chuỗi tiếng Anh, chính tả, dấu thanh | Không | [ ] | Rà tay toàn bộ giao diện |
| Thiếu bộ API: tính năng bị tắt kèm lý do, không lỗi im lặng | Có (mô phỏng Word cũ) | [ ] | Thử trên Word bản cũ hoặc Word Online nếu có |
| Lỗi không ai bắt hiện ở dòng trạng thái | Không | [ ] | Gây lỗi có chủ ý (ví dụ đóng tài liệu khi đang chạy) |

## Kết luận lượt thử

Điền sau khi thử: số dòng đạt, số dòng lỗi, danh sách lỗi cần sửa (ghi kèm bước tái hiện). Lỗi nào chặn việc dùng hằng ngày thì ghi mức "chặn".
