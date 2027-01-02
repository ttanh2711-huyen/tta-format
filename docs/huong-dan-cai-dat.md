# Hướng dẫn cài đặt và sử dụng

Add-in "TTA-Format" chạy trong Microsoft Word 365 trên Windows. Add-in định dạng văn bản theo hai chuẩn: Chính quyền (Nghị định 30/2020/NĐ-CP) và Đảng (Hướng dẫn 05-HD/VPTW). Dùng đủ tính năng trên Microsoft 365 bản **2507 trở lên**. Word 2016, 2019, 2021 bản mua đứt cũng chạy được hầu hết tính năng (style chỉ thêm mới, không cập nhật style đã có; số trang ẩn ở trang 1 bằng trường IF), riêng **thiết lập trang** phải đặt tay trong Layout > Margins. Word 2007, 2010, 2013 không chạy được add-in: dùng **bộ macro VBA** trong thư mục `vba/` của repo. Mục "Môi trường Word" ở đầu add-in cho biết tính năng nào chạy được trên máy bạn.

Add-in là các file tĩnh đặt trên GitHub Pages; máy bạn chỉ cần file **manifest.xml** để Word biết nạp add-in từ đâu. Không cài thêm phần mềm nào khác.

## 1. Lấy file manifest

1. Mở trình duyệt, vào địa chỉ phát hành: `https://<tên tài khoản GitHub>.github.io/<tên repo>/manifest.xml`.
2. Lưu file thành `manifest.xml` vào một thư mục cố định, ví dụ `C:\AddinWord\`. Chỉ cần đúng một file này trong thư mục.

## 2. Chia sẻ thư mục và khai báo với Word

Word đọc add-in từ "danh mục tin cậy" (một thư mục chia sẻ). Làm một lần:

1. Chuột phải thư mục `C:\AddinWord`, chọn **Properties > Sharing > Share…**, chia sẻ cho chính bạn rồi **Share**. Ghi lại đường dẫn mạng hiện ra, dạng `\\TÊN-MÁY\AddinWord`.
2. Mở Word, chọn **File > Options > Trust Center > Trust Center Settings… > Trusted Add-in Catalogs**.
3. Ở ô **Catalog Url**, dán đường dẫn mạng ở bước 1, chọn **Add catalog**, đánh dấu **Show in Menu**, bấm **OK** hai lần.
4. Đóng hẳn Word rồi mở lại.

## 3. Thêm add-in vào Word

1. Chọn **Insert > Add-ins > My Add-ins** (hoặc **Get Add-ins > My Add-ins**).
2. Chọn thẻ **SHARED FOLDER**, chọn **TTA-Format**, bấm **Add**.
3. Trên thanh công cụ có thẻ **TTA-Format**, nhóm **Định dạng văn bản**; bấm nút trong nhóm để mở bảng add-in ở bên phải.

Add-in nhớ bạn đã thêm: lần sau mở Word chỉ cần bấm nút trong thẻ **TTA-Format**.

## 4. Dùng hằng ngày

Đầu bảng TTA-Format có logo và nút gạt **NĐ 30 | HD 05** để chọn chuẩn đang dùng (Nghị định 30 hay Hướng dẫn 05). Toàn bộ giao diện đổi màu theo chuẩn: **xanh** cho Chính quyền (logo có dấu tích), **đỏ** cho Đảng (logo có ngôi sao); giao diện tối tự theo Office hoặc Windows. Mép trái là **thanh bên** bảy tab theo trình tự công việc. Nút trên cùng của thanh mở **Danh mục**: thấy mọi tab và mục con, bấm một mục để tới thẳng đó; bấm Esc hoặc bấm ra ngoài để đóng. Khung hẹp hoặc thấp thì thanh bên chỉ còn biểu tượng, rê chuột để xem tên.

| Tab | Mục con |
|---|---|
| **Nhanh** | Đầu tab là tổng quan: vòng đo thể thức của văn bản đang mở (bấm **Kiểm tra** mới có số; sửa văn bản xong thì kiểm tra lại), nút **Sửa nhanh**, chỗ cần sửa theo khu vực, hồ sơ đang trình theo cấp, văn bản đến 8 tuần qua. Ô chưa có dữ liệu thì ẩn. *Chạy ngay* (bốn ô): Định dạng phần tô đen, Thiết lập trang, Đánh số trang, Cài bộ style. *Mở mục* (các viên nhỏ): Tạo văn bản mới, Tạo mẫu, Khối đầu, Sửa khối đầu cũ, Khối cuối, Chỉnh toàn bộ, Kho căn cứ, Phiếu trình, So bản gốc, Sổ văn bản, Trình duyệt, Cuộc họp, Nhiệm vụ, Hồ sơ TTHC, Tài liệu ISO, Tổng hợp báo cáo, Tạo hàng loạt, Tính hạn, Hồ sơ cơ quan. Ô **Tìm chức năng** ở đáy tab: gõ tên, có dấu hoặc không dấu. Rê chuột lên ô để xem mô tả |
| **Soạn** | Tạo mới, Tạo mẫu, Chèn thêm (khung nội dung, bảng phân công, dấu khẩn, phụ lục, thông tin ISO), Căn cứ, Hàng loạt, Cuộc họp |
| **Khối** | Khối đầu, Khối cuối |
| **Định dạng** | Nội dung, Trang và style, Vừa 1 trang, Mục lục, Tuỳ chọn |
| **Kiểm tra** | Kiểm lỗi, Dọn chữ, Chỉnh toàn bộ, Phiếu trình, So bản, Tên cũ |
| **Theo dõi** | Trình duyệt, Sổ văn bản, Nhiệm vụ, Hồ sơ TTHC, Tài liệu ISO, Tổng hợp, Tính hạn |
| **Cơ quan** | Hồ sơ (cả xuất nhập cấu hình), Môi trường, Thử nghiệm |

Mỗi lần chỉ hiện một mục con nên ít phải cuộn; add-in nhớ tab và mục con bạn mở lần trước. Dùng phím mũi tên trái, phải, Home, End để chuyển tab hoặc mục con. Kết quả kiểm tra gom lỗi cùng loại thành một nhóm, xếp theo khu vực (trang, phông, đoạn văn, khối đầu, căn cứ, khối cuối, viết hoa); bấm nhóm để xem từng chỗ, sửa từng chỗ hoặc **Sửa cả nhóm**.

- **Văn bản mới**: mục **Tạo văn bản mới**, chọn loại văn bản, điền Khối đầu và Khối cuối, bấm tạo. Add-in thiết lập trang, cài style, dựng khối đầu, thân, khối cuối và đánh số trang; sau đó bạn gõ nội dung vào chỗ con trỏ. Dùng **Khôi phục** nếu muốn quay lại bản trước khi tạo.
- **Báo cáo và Kính gửi**: ở Khối đầu, nhóm Tên loại (Thể loại), khi tên loại là Báo cáo sẽ hiện ô **Cơ quan nhận báo cáo** và lựa chọn **Báo cáo gửi**. *Cấp trên*: cơ quan nhận ghi ở Kính gửi dưới trích yếu. *Ngang cấp* (đồng cấp với cơ quan gửi): không có Kính gửi, khi tạo văn bản cơ quan nhận được đưa lên đầu **Nơi nhận** ở khối cuối, thay mục "Như trên".
- **Người ký có hai chức danh** (ví dụ Trưởng ban kiêm Thủ tướng): ở Khối cuối, nhóm Người ký, ghi chức danh thứ nhất vào ô Chức vụ (TRƯỞNG BAN, nằm trên chữ ký) và chức danh thứ hai vào ô **Chức danh thứ hai, dưới chữ ký** (THỦ TƯỚNG, nằm dưới chữ ký, ngay trên họ tên). Cả hai dòng in hoa theo chuẩn.
- **Sửa khối đầu cũ** (tab Khối, mục Sửa khối đầu; hoặc viên "Sửa khối đầu cũ" ở tab Nhanh): dùng cho văn bản đã có khối đầu nhưng trình bày sai.
  1. Add-in đọc tên cơ quan, số ký hiệu, địa danh ngày tháng, tên loại (Báo cáo, Tờ trình, Hướng dẫn…), trích yếu và Kính gửi, rồi chuẩn hoá. Ví dụ: "Số 5 / BC - UBND" thành "Số: 05/BC-UBND", ngày dưới 10 và tháng 1, 2 thêm số 0, trích yếu nhiều dòng gộp lại.
  2. Bạn xem và sửa các ô nếu cần, rồi bấm **Dựng lại khối đầu đúng quy định**. Khối cũ (kể cả bảng) bị xoá, thay bằng khối đầu mới đúng chuẩn đang chọn: bảng cơ quan và quốc hiệu, đường kẻ, tên loại in hoa, trích yếu, Kính gửi. Phần thân giữ nguyên.
  3. Với **báo cáo** có Kính gửi, chọn **Báo cáo gửi**: *Cấp trên* thì cơ quan nhận giữ ở Kính gửi; *Ngang cấp* (đồng cấp với cơ quan gửi) thì bỏ Kính gửi, cơ quan nhận được đưa xuống **Nơi nhận** ở khối cuối (thay mục "Như trên").
  4. Có nút **Khôi phục bản gốc**. Nếu đầu văn bản có hộp chữ hoặc đối tượng lồng, add-in dừng lại và không xoá gì.
- **Văn bản có sẵn**: **Chỉnh toàn bộ** áp dụng các bước (trang, style, thân, bảng, khối đầu và cuối, số trang, lỗi còn lại) có xem trước. Add-in chụp bản trước khi chỉnh để khôi phục.
- **Biến văn bản này thành mẫu** (tab Soạn, mục Tạo mẫu): thay số, ngày tháng, trích yếu, căn cứ, thân, nơi nhận, người ký bằng ô điền có tiêu đề, giữ bố cục và style; lưu bằng File > Save As > Word Template (*.dotx). Nên làm trên bản sao; có nút Khôi phục bản gốc.
- **Định dạng nội dung** (tab Định dạng, mục Nội dung) nhận ra đề mục (Chương, Mục, Điều, khoản "1.", điểm "a)", đề mục "I.") và áp style đề mục tương ứng thay vì style thân bài. Có hai nút:
  - **Định dạng phần tô đen**: bôi đen các đoạn cần sửa rồi bấm; phông, cỡ chữ, căn lề, thụt dòng, giãn đoạn, giãn dòng về đúng chuẩn, kể cả đoạn đã có style chuẩn; chữ đậm, nghiêng trong đoạn giữ nguyên.
  - **Định dạng cả văn bản**: áp cho mọi đoạn chưa dùng style chuẩn.
  - Tài liệu chưa có bộ style thì add-in tự cài trước. Hoàn tác bằng Ctrl+Z.
- **Kiểm tra văn bản**: liệt kê lỗi thể thức theo chuẩn đang chọn; "Sửa" từng lỗi hoặc "Sửa tất cả" có xem trước và hoàn tác; "Sửa nhanh" chạy Chỉnh toàn bộ rồi Sửa tất cả chỉ bằng một nút (hoàn tác được); "Xuất báo cáo" để lưu danh sách lỗi, mở được thành tệp Word.
- **Dọn chữ** (tab Kiểm tra): dùng cho văn bản cũ hoặc dán từ PDF, web. Bấm **Rà văn bản**, xem từng chỗ, bỏ chọn chỗ không đúng rồi **Áp dụng**. Có **Hoàn tác**.
  - Chữ phông cũ **.VnTime (TCVN3), VNI** được chuyển sang Unicode, Times New Roman. Đọc lại tên riêng và số liệu sau khi chuyển. Chữ ở đầu trang, chân trang, hộp chữ chưa được chuyển.
  - Xuống dòng mềm (Shift+Enter), đoạn bị ngắt giữa câu, dòng trống thừa, thụt đầu dòng bằng dấu cách hoặc Tab, dấu cách thừa.
  - **Vị trí dấu thanh**: chọn theo văn bản, kiểu cũ (hòa, thủy) hoặc kiểu mới (hoà, thuỷ).
  - Khi văn bản còn phông cũ, các lệnh định dạng nội dung, bảng, khối đầu dừng lại và nhắc chuyển mã trước, để chữ không bị hỏng.
- **Chính tả, gõ nhầm** (trong Kiểm tra văn bản, chỉ cảnh báo, **Sửa nhanh** bỏ qua): từ lặp, dấu câu dính chữ, ngoặc không khép, âm tiết sai quy tắc viết, dấu thanh đặt sai chữ, tên tỉnh trước sắp xếp, tên phường, xã của Cần Thơ thiếu hoặc sai dấu. Add-in **không** bắt được lỗi dùng sai từ ("sử lý", "bổ xung") vì chưa có danh sách từ từ nguồn chính thức.
- **Vừa 1 trang** (tab Định dạng): khi văn bản chỉ tràn sang trang thứ hai. Add-in lần lượt thu khoảng cách đoạn, giãn dòng, lề, cỡ chữ nội dung trong mức chuẩn cho phép, dừng khi còn một trang; không đạt thì trả văn bản như cũ. Cần Microsoft 365 bản 2502 trở lên (đổi lề cần bản 2507).
- **Mục lục** (tab Định dạng): **Dò đề mục**, chọn đề mục và cấp, đặt con trỏ vào một dòng trống rồi **Chèn mục lục tại con trỏ**. Số trang do Word tính; chưa hiện thì nhấp vào mục lục rồi bấm F9. Mục lục không phải thành phần thể thức của Nghị định 30, Hướng dẫn 05.
- **Tờ trình của Đảng** (HD 05): báo "Kính gửi" phải là "Kính trình" (Hướng dẫn 05, Phần II, Mục I, tiểu mục 9.2.4).
- **Lấy hồ sơ cơ quan từ văn bản** (tab Cơ quan, mục Hồ sơ): nút **Lấy từ văn bản đang mở** đọc tên cơ quan, địa danh, ký hiệu, người ký vào các ô; xem lại rồi mới lưu.
- **Đường kẻ dưới trích yếu** (báo cáo, tờ trình, kế hoạch, quyết định và các văn bản có tên loại): add-in vẽ bằng Insert > Shapes > Line, dài bằng 1/2 dòng cuối của trích yếu.
  - Văn bản có sẵn: bấm **Kiểm tra**. Thiếu đường kẻ hoặc đường kẻ sai độ dài thì bấm **Sửa** ở lỗi "Đường kẻ dưới trích yếu".
  - Độ dài dòng chữ là ước tính. Sửa lại trích yếu sau khi kẻ thì kiểm tra lại.
- **Chữ viết tắt người soạn ở dòng Lưu** (khối cuối văn bản, ô "Người soạn"): nhập một lần, ví dụ TTA. Khối cuối ghi "Lưu: VT, CCTL" rồi chữ TTA nhỏ, hạ xuống dưới. Văn bản có sẵn thì bấm **Hạ chữ này ở văn bản đang mở**. Tự làm trong Word: bôi đen chữ, bấm Ctrl và dấu bằng (=).
- **Bảng đối chiếu thể thức** (tab Kiểm tra): bấm **Kiểm tra**, rồi bấm dòng "Bảng đối chiếu thể thức" ở đầu kết quả.
  - Mỗi thành phần một dòng: **Đạt**, **Sai**, **Thiếu**, **Cần xem**, **Chưa kiểm tra được** hoặc **Không có**, kèm mục của Nghị định 30, Hướng dẫn 05.
  - "Đạt" nghĩa là không thấy sai ở các điểm ghi trong dòng đó. Con dấu, chữ ký số, thẩm quyền, tên cơ quan đúng hay chưa thì bạn tự xem.
  - Khối đầu gõ bằng dấu cách, dấu tab (không đặt trong bảng) sẽ ghi "Chưa kiểm tra được". Dùng **Dựng lại khối đầu** để add-in kiểm tra được.
  - Bảng này có trong báo cáo .txt và Word (nút **Báo cáo**).
- **Thành phần còn thiếu** (tab Kiểm tra): báo thiếu quốc hiệu, tiêu ngữ, số, địa danh ngày tháng, tên loại, trích yếu, Kính gửi, Nơi nhận, họ tên người ký, số trang; báo chỗ còn `[…]`, `[TẠO]`, `[LÁCH]`.
- **Tên cũ** (tab Kiểm tra): nhập mỗi dòng `Tên cũ => Tên mới`; khi kiểm tra, chỗ còn tên cũ được báo. Chỗ đang viện dẫn văn bản có số hiệu chỉ nhắc, không sửa. Sửa nhanh không tự đổi tên.
- **Phiếu trình** (tab Kiểm tra): 11 mục tự kiểm trước khi trình. Bấm **Điền từ kết quả kiểm tra** để điền mục 5, 8, 9, 11; mục 1, 4, 6 chỉ ghi khi thấy chỗ chưa đạt; các mục còn lại bạn tự đánh giá. Mở thành bảng Word hoặc Excel để kèm hồ sơ.
- **Căn cứ** (tab Soạn): kho căn cứ bạn tự nhập kèm ngày kiểm tra hiệu lực; nhắc khi chưa kiểm tra hoặc quá 180 ngày. Chọn nhiều căn cứ rồi chèn dưới đoạn đang đặt con trỏ, hoặc chọn ngay khi tạo quyết định. Add-in không tra cứu hiệu lực.
- **Khung nội dung** (tờ trình, báo cáo, kế hoạch): khi tạo văn bản mới, để chọn **Dựng sẵn khung nội dung**; văn bản đang soạn thì vào tab Soạn, mục Chèn thêm. Chỗ phải điền ghi `[…]`. Bố cục là cách trình bày của bạn, không phải mẫu bắt buộc.
- **Bảng phân công nhiệm vụ** (tab Soạn, mục Chèn thêm): đủ cột chủ trì, phối hợp, thời hạn, sản phẩm. Khi kiểm tra, ô trống và cột thiếu được báo, kể cả bảng bạn tự kẻ.
- **So bản** (tab Kiểm tra): chọn tệp gốc `.docx`, hoặc bấm **Chụp bản đang mở** trước khi sửa. Bấm **So sánh**, xem danh sách, rồi **Tô vàng phần thêm, sửa** và mở **bảng tóm tắt** (cột Lý do sửa để bạn ghi). Chỗ không xác định chắc được vị trí thì không tô và được nêu ra. Chỉ so phần chữ của thân văn bản. Nên chấp nhận hoặc từ chối hết Track Changes trước khi so. Trước khi trình, bấm **Bỏ tô nền cả văn bản**.
- **Soát số liệu** (khi kiểm tra): báo dòng tổng khác tổng các dòng, cột thiếu đơn vị tính, bảng của báo cáo thiếu mốc chốt số, tổng trong lời văn khác tổng trong bảng. Bảng không đọc chắc được (cột lẫn chữ, nhiều đơn vị tính) thì bỏ qua, nên không báo lỗi chưa có nghĩa là số đã đúng.
- **Đối chiếu căn cứ** (khi kiểm tra): so theo số hiệu với kho căn cứ; báo căn cứ chưa có trong kho, chưa kiểm tra hoặc kiểm tra đã lâu, khác ngày ban hành, hoặc bạn đã ghi **Không còn dùng**. Kho trống thì không báo.
- **Tạo hàng loạt** (tab Soạn, mục Hàng loạt): mở văn bản mẫu, dán danh sách từ Excel (dòng đầu là tên cột), đặt con trỏ vào chỗ cần thay rồi bấm tên cột để chèn trường `{{Tên cột}}`. Bấm **Kiểm tra mẫu**, mở thử văn bản đầu tiên, rồi **Tạo** và tải tệp `.zip`. Ô trống ghi `[… tên cột]`. Số văn bản không tự cấp và không tự vào sổ văn bản đi; mẫu phải là `.docx`, không có macro.
- **Cuộc họp** (tab Soạn): nhập tên, ngày giờ, địa điểm, chủ trì, thư ký, thành phần, chương trình một lần.
  - Bấm **Giấy mời**, **Chương trình**, **Biên bản** hoặc **Thông báo kết luận**: add-in điền sẵn loại văn bản, trích yếu và nội dung vào mục Tạo mới; bạn xem lại số, ngày, nơi nhận rồi tạo. Thông tin chưa có ghi `[…]`.
  - Mời nhiều nơi: tạo **giấy mời mẫu** có trường `{{Kính mời}}`, rồi mở mục Hàng loạt với danh sách đã điền sẵn để ra mỗi nơi một giấy.
  - **Danh sách ký tên**: mở bảng trong Word hoặc tải Excel, có thêm 5 dòng trống.
  - Sau cuộc họp: bấm **Sửa** để ghi kết luận, ghi nhiệm vụ vào sổ, rồi tạo thông báo kết luận; bảng phân công lấy từ sổ.
  - Giấy mời và biên bản theo Mẫu 1.7, 1.9 Nghị định 30. Bố cục chương trình họp, thông báo kết luận và các văn bản họp theo chuẩn Đảng là cách trình bày đề xuất, cần đối chiếu cách làm của cơ quan.
- **Nhiệm vụ** (tab Theo dõi): mở thông báo kết luận, kế hoạch hoặc công văn có bảng phân công, bấm **Đọc bảng phân công đang mở**, chọn nhiệm vụ rồi đưa vào sổ. Đọc lại cùng văn bản không ghi trùng. Nhiệm vụ có ngày hạn được nhắc ở tab Nhanh; hạn kiểu "Quý I", "thường xuyên" giữ nguyên chữ, không tự quy ra ngày nên không nhắc. Bảng tiến độ mở trong Word hoặc tải Excel.
- **Hồ sơ TTHC** (tab Theo dõi): sổ để tự theo dõi và đối chiếu, không thay Hệ thống thông tin giải quyết thủ tục hành chính.
  - Hạn trả: đếm ngày làm việc sau ngày nhận, trừ cuối tuần và ngày nghỉ đã nhập ở mục Tính hạn. Giấy hẹn ghi ngày khác thì nhập ngày trên giấy hẹn.
  - Bổ sung hồ sơ: theo khoản 5 Điều 19 Nghị định 118/2025/NĐ-CP, thời hạn được tính lại từ đầu sau khi nhận đủ hồ sơ. Chỉ chọn **Tính tiếp, trừ thời gian chờ** khi pháp luật chuyên ngành của thủ tục đó quy định.
  - Add-in nhắc: thông báo bổ sung quá 03 ngày làm việc, chờ bổ sung quá 15 ngày, văn bản xin lỗi chậm nhất 01 ngày trước ngày hết hạn, chỉ hẹn lại một lần.
  - **Nhập từ Excel**: chép cả dòng tiêu đề, cần cột tên thủ tục, ngày nhận, ngày hẹn trả. Dán lại lần sau thì hồ sơ đã có chỉ được ghi thêm ngày trả.
  - **Bảng tổng hợp theo kỳ**: 15 cột theo Biểu số 07a/BTP/KSTT, chốt số từ ngày 15 đến ngày 14 (Điều 12 Nghị định 09/2019/NĐ-CP). Biểu không có cột cho hồ sơ đóng, dừng nên số này được ghi riêng ở phần lưu ý; hỏi đầu mối tổng hợp cách ghi. Nên xuất bảng ngay khi chốt kỳ và so với số trên hệ thống trước khi gửi.
  - Đừng ghi số căn cước, số tài khoản, hoàn cảnh của người dân; dữ liệu và tệp sao lưu không được mã hoá.
- **Tài liệu ISO** (tab Theo dõi): danh mục quy trình, biểu mẫu nội bộ. Bấm **Ban hành lại** khi có bản mới, lần cũ được giữ trong lịch sử. Có chu kỳ rà soát thì ngày rà soát tới được tính sẵn và nhắc trước 15 ngày. **Ghi vào đầu trang** ghi mã hiệu, lần ban hành, ngày hiệu lực vào văn bản đang mở. Cách trình bày bảng là đề xuất, cơ quan có mẫu riêng thì theo mẫu đó.
- **Tổng hợp** (tab Theo dõi): lập đợt (tên, kỳ, đơn vị tính, danh sách đơn vị), rồi dán bảng của từng đơn vị. Đơn vị chưa gửi, khác kỳ, khác đơn vị tính hoặc khác cột thì để trống và nêu lý do. Dòng tổng cộng chỉ gồm các đơn vị đã ghép và ghi rõ số đơn vị. Số phải ghi kiểu Việt Nam (`1.234,5`); số không rõ như `1,234` thì cột đó không cộng.
- **Trình duyệt** (tab Theo dõi): mỗi văn bản ghi các lần trình, cấp duyệt, ngày trình, ngày trả, kết quả, lý do trả; xuất bảng theo dõi. Trong **Chi tiết** ghi ý kiến góp ý và cách xử lý để xuất bảng tiếp thu, giải trình.
- **Tính hạn** (tab Theo dõi): nhập ngày nhận và số ngày làm việc. Add-in tự trừ thứ bảy, chủ nhật; ngày nghỉ lễ, nghỉ bù, làm bù bạn nhập theo thông báo hằng năm. Mặc định không tính ngày nhận; cách tính của từng thủ tục bạn đối chiếu với quy định của thủ tục đó.
- **Thông tin tài liệu ISO** (tab Soạn, mục Chèn thêm): ghi mã hiệu, lần ban hành, ngày hiệu lực thành một dòng ở đầu trang của biểu mẫu nội bộ. Đánh số trang trước rồi mới ghi.
- **Sao lưu**: các sổ chỉ nằm trên máy này. Khi có dữ liệu mà chưa sao lưu hoặc đã quá 14 ngày, tab Nhanh nhắc tải tệp `.json`. Khôi phục ở tab Cơ quan, mục Hồ sơ, phần Xuất, nhập cấu hình: **Chọn tệp sao lưu** rồi **Nhập cấu hình**.
- **Văn bản Đảng** (chọn chuẩn HD 05), đối chiếu Hướng dẫn 05-HD/VPTW:
  - **Số văn bản theo nhiệm kỳ**: ghi liên tục từ 01 cho mỗi tên loại trong cả nhiệm kỳ cấp uỷ, sang năm mới không quay về 01. Vào tab Cơ quan, mục Hồ sơ, phần **Sổ số văn bản**, nhập ngày bắt đầu nhiệm kỳ. Bản 1.0.30 trở về trước đếm theo năm; các số đã ghi được gộp lại, bạn đối chiếu số cuối với sổ văn thư.
  - **Dòng trên tên cơ quan**: cấp uỷ, chi bộ ban hành thì ghi ĐẢNG BỘ cấp trên; ban, văn phòng, uỷ ban kiểm tra ban hành thì ghi ĐẢNG UỶ. Ký hiệu đảng uỷ xã, phường là ĐU, chi bộ là CB. Add-in nhắc ngay khi nhập và khi **Kiểm tra văn bản**.
  - **Địa danh** chỉ ghi tên riêng, trừ địa danh mang tên người, một âm tiết hoặc trùng tên tỉnh, thành phố. Add-in không biết chắc tên người nên chỉ nhắc; **Sửa nhanh** không tự bỏ chữ "Xã", "Phường".
  - **Phó bí thư ký**: T/M ĐẢNG UỶ, T/M BAN THƯỜNG VỤ hoặc T/M CHI BỘ, dòng dưới PHÓ BÍ THƯ; không ghi K/T BÍ THƯ. Add-in báo lỗi nhưng không tự chọn tên tập thể.
  - **Viện dẫn, viết tắt**: lần đầu ghi đủ tên loại, số, ký hiệu, ngày, cơ quan, trích yếu; chữ viết tắt lần đầu đặt trong ngoặc đơn sau cụm từ đầy đủ.
  - **TÀI LIỆU HỘI NGHỊ, XEM XONG TRẢ LẠI**: tab Soạn, mục Chèn thêm, nút **Ghi ở góc phải trang đầu** (cách mép trên 10 mm, cần Microsoft 365).
- **Phụ lục** (tab Soạn, mục Chèn thêm, phần Trang phụ lục): chọn trang dọc hoặc trang ngang rồi chèn ở cuối tài liệu.
  - **Số trang của mỗi phụ lục bắt đầu lại từ 1**: bật sẵn, cần Microsoft 365 bản 2208 trở lên hoặc Office 2024. Phụ lục đã gõ sẵn thì bấm **Đánh số trang phụ lục đang có**; mỗi phụ lục phải bắt đầu ở trang mới và có dòng riêng ghi "Phụ lục".
  - Xem kết quả ở File > Print, vì Word chỉ tính lại số trang khi dàn trang để in. Thêm hoặc xoá phụ lục thì bấm lại.
  - Trang ngang cần Microsoft 365 bản 2507 trở lên. Các lệnh chỉnh trang giữ nguyên trang ngang, chỉ xoay lề theo.
  - **Kiểm tra văn bản** báo số thứ tự (La Mã với văn bản chính quyền, Ả-rập với văn bản Đảng), tên phụ lục, dòng "(Kèm theo ...)" và số trang.
- **Trình bày bảng** (tab Định dạng): lặp hàng tiêu đề khi sang trang, canh phải cột số, không cắt đôi hàng. Đây là cách trình bày cho dễ đọc, không phải quy định thể thức.
- **Màu chữ**: Kiểm tra văn bản báo chữ không phải màu đen, kể cả trong bảng; bấm **Sửa** để đổi. Dấu khẩn, mật màu đỏ được bỏ qua.
- **Phần, Chương, Mục, Điều** (khi kiểm tra): nhận cả đề mục gõ tay, không cần style của add-in. Báo:
  - Sai kiểu số. Văn bản chính quyền: Phần, Chương số La Mã; Mục, Điều số Ả Rập. Văn bản Đảng: Phần, Chương số La Mã hoặc ghi "thứ nhất", "thứ hai".
  - Số nhảy cóc, trùng, hoặc Điều quay về 1 ở Chương mới. Add-in chỉ nhắc, không tự đổi số, vì chỗ viện dẫn trong nội dung cũng phải đổi theo.
  - Đề mục chưa canh giữa, chưa đậm, tên chưa in hoa, tên viết liền số, thiếu tên. Văn bản Đảng không bắt buộc có tên.
  - Khoản có tiêu đề ("1. Phạm vi" đứng riêng một dòng) chưa đậm. Chỉ áp dụng với văn bản chính quyền, và **Sửa nhanh** không tự in đậm: bấm **Sửa** ở từng chỗ.
  - Tiêu đề đứng riêng một dòng (I., 1., 1.1., Điều, tên Chương) còn dấu ":" hoặc "." ở cuối. Bấm **Sửa** để bỏ dấu. Câu dẫn ("… như sau:", "… gồm:") và câu văn thì giữ dấu.
  - Tiêu đề đậm có nội dung viết liền sau ("1. **Công tác chỉ đạo:** Trong tháng…"). Bấm **Sửa** để đưa nội dung xuống dòng dưới và bỏ dấu.
  - Hai mục trên áp dụng cho cả hai chuẩn, chỉ là cảnh báo; **Sửa nhanh** bỏ qua vì add-in có thể nhận nhầm câu văn là tiêu đề.
  - Số do Word tự đánh thì add-in không đọc được nên không xét thứ tự.
- **Đường kẻ ở khối đầu** (khi kiểm tra): báo thiếu hoặc sai độ dài. Văn bản chính quyền xét dưới tiêu ngữ, tên cơ quan ban hành, trích yếu; văn bản Đảng xét dưới "ĐẢNG CỘNG SẢN VIỆT NAM". Cách sửa: tab Khối, mục **Sửa khối đầu**, hoặc tự vẽ bằng Insert > Shapes > Line. Khối đầu không đặt trong bảng thì không xét.
- **Sổ văn bản đến** (tab Theo dõi, mục Sổ văn bản): nhập văn bản đến, thời hạn, tiến độ; xuất sổ đăng ký (10 cột) và sổ theo dõi giải quyết (7 cột) theo Phụ lục IV. Tab Nhanh nhắc văn bản quá hạn hoặc còn 3 ngày; chỉ nhắc khi đang mở bảng add-in.
- **Bản sao y, sao lục, trích sao**: mở văn bản cần sao, chọn loại ở tab Soạn rồi bấm; khối bản sao đặt ngay sau văn bản theo Mẫu 3.1. Bản sao điện tử (Mẫu 3.2) do phần mềm ký số ghi.
- **Sổ đăng ký văn bản đi** (tab Theo dõi, mục Sổ văn bản): mỗi lần tạo văn bản, add-in ghi một dòng (số, ký hiệu, ngày tháng, tên loại, trích yếu, nơi nhận, người ký); bấm **Ghi thêm** để điền người nhận bản lưu, số lượng bản, ngày chuyển, ký nhận, ghi chú. Bảng xuất đủ 10 cột theo Phụ lục IV Nghị định 30; xem theo năm, xoá dòng, **Tải Excel (.xlsx)** hoặc **Mở bảng trong Word** để in, lưu.
- **Hồ sơ cơ quan**: lưu cơ quan, địa danh, ký hiệu, người ký để điền sẵn. Dùng **Xuất cấu hình** để sao lưu hoặc chuyển sang máy khác.
- **Chuẩn Chính quyền hay Đảng**: chọn ở đầu bảng. Add-in tự nhận diện chuẩn của tài liệu từ quốc hiệu hoặc tiêu đề đầu văn bản; không chắc thì hỏi, không tự áp định dạng.

Bấm Ctrl+Z trong Word hoàn tác được một lần sửa của add-in.

## 5. Phiên bản và cập nhật

- Số phiên bản hiện ở dòng đầu của add-in ("Phiên bản x.y.z · Môi trường Word…").
- Mỗi lần có bản mới, GitHub Pages tự cập nhật; bạn **không phải cài lại**. Nếu Word còn dùng bản cũ do bộ nhớ đệm: đóng Word, xoá nội dung thư mục `%LOCALAPPDATA%\Microsoft\Office\16.0\Wef\`, mở lại Word.
- Chỉ khi file `manifest.xml` đổi (ví dụ thêm nút) mới cần tải lại file này, ghi đè file trong thư mục `C:\AddinWord`, rồi đóng và mở lại Word.

## 6. Gỡ cài đặt

1. Trong Word, **Insert > My Add-ins**, chuột phải add-in, chọn **Remove** (nếu có), hoặc xoá file `manifest.xml` khỏi thư mục `C:\AddinWord`.
2. Tuỳ chọn: bỏ mục khỏi **Trust Center > Trusted Add-in Catalogs** và bỏ chia sẻ thư mục.
3. Hồ sơ và cài đặt của add-in lưu trong bộ nhớ cục bộ của Word trên máy này; **Xuất cấu hình** trước nếu muốn giữ. Xoá thư mục `%LOCALAPPDATA%\Microsoft\Office\16.0\Wef\` để xoá sạch.

## 7. Khi gặp sự cố

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không thấy thẻ **SHARED FOLDER** | Kiểm tra bước 2.3 đã đánh dấu **Show in Menu**; đóng hẳn Word và mở lại |
| Bảng add-in trắng hoặc báo không tải được | Kiểm tra mạng; mở `https://<tên tài khoản>.github.io/<tên repo>/taskpane.html` bằng trình duyệt xem có hiện không |
| Dòng đầu báo tính năng "không chạy được" | Cập nhật Microsoft 365 lên bản 2507 trở lên (File > Account > Update Options) |
| Nút "Tải về .txt" không chạy | Dùng nút **Sao chép** và dán vào Notepad |
| Dùng bản cũ sau khi cập nhật | Xoá bộ nhớ đệm như mục 5 |

## 8. Kiểm tra add-in không gửi nội dung văn bản ra ngoài

Xem `docs/privacy.md` để biết add-in làm gì với dữ liệu. Muốn tự kiểm: mở add-in rồi chạy công cụ theo dõi mạng (ví dụ Fiddler, hoặc **Developer Tools > Network** của WebView2 nếu có bật gỡ lỗi), dùng các tính năng với một văn bản thử có chữ dễ nhận ra (ví dụ "CHUOI-THU-123") và tìm chuỗi đó trong các yêu cầu mạng; kết quả mong đợi là không có. Chỉ có yêu cầu tải file tĩnh của add-in từ GitHub Pages và thư viện Office.js từ `appsforoffice.microsoft.com`.
