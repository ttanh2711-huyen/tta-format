# NĐ 30/2020/NĐ-CP: nguồn, hiệu lực và các điểm còn mơ hồ

Tài liệu đi kèm `src/rules/nd30.ts` và `src/rules/docTypes.ts`. Cập nhật khi T2B hoặc người rà soát có kết luận mới.

## Nguồn đã dùng

| Nội dung | Nguồn | Mức tin cậy |
|---|---|---|
| Phụ lục I (thể thức, kỹ thuật trình bày), Phụ lục II (viết hoa), Phụ lục III (bảng chữ viết tắt, mẫu) | Bản PDF phụ lục đăng trên cdn.thuvienphapluat.vn, đọc toàn văn ngày 06/10/2026 | Cao (nguyên văn phụ lục; chưa đối chiếu với bản đăng công báo) |
| Danh sách 29 loại văn bản hành chính ở Điều 7 | Nguồn thứ cấp (luatminhkhue.vn, qua tìm kiếm), đối chiếu chéo với 27 loại có chữ viết tắt ở Phụ lục III | Trung bình: chưa đọc nguyên văn Điều 7 |
| Phụ lục I (Phần I, Mục I, II), Phụ lục II, Phụ lục III (Mẫu 1.1 đến 2.2) | Bản PDF ký số trên Cổng Thông tin điện tử Chính phủ (datafiles.chinhphu.vn, tệp vbpq/2020/03/30.signed.pdf, 76 trang quét), đọc ngày 22/12/2026, so với bản chữ trên luatvietnam.vn | Cao (bản gốc) |
| Hiệu lực | Tra ngày 22/12/2026: thuvienphapluat.vn (22/4/2026) ghi NĐ 30 đang áp dụng; Bộ Nội vụ trả lời công dân theo NĐ 30 (vtv.vn, 29/7/2026); Bộ Nội vụ có kế hoạch sửa đổi (thuvienphapluat.vn, 05/3/2026). Trước đó, tìm kiếm ngày 06/10/2026: nhiều kế hoạch công tác văn thư năm 2025 và 2026 của các cơ quan vẫn viện dẫn NĐ 30/2020/NĐ-CP | Thấp: chưa tìm thấy văn bản sửa đổi, thay thế, nhưng chưa tra cứu cơ sở dữ liệu pháp luật chính thức |

## Việc cần người am hiểu văn thư xác nhận (chưa làm)

- [ ] NĐ 30/2020/NĐ-CP còn hiệu lực nguyên văn, chưa có nghị định sửa đổi phần thể thức. Gợi ý tra: Cơ sở dữ liệu quốc gia về văn bản pháp luật, mục "Lược đồ" của NĐ 30.
- [ ] Danh sách 29 loại ở Điều 7 đúng như `docTypes.ts`.
- [ ] Rà bảng quy tắc `nd30.ts` với Phụ lục I (ký xác nhận vào đây khi xong).

## Điểm mơ hồ hoặc cần lưu ý

1. **Ký hiệu in hoa nhưng chữ viết tắt tên loại có chữ thường.** Mục II.3.c nói ký hiệu "in hoa", nhưng Bảng ở Phụ lục III có "CTr", "TTr", "QyĐ", "TrS". `nd30.ts` ghi `kyHieu` là in hoa; bộ kiểm tra T14 phải cho phép các chữ viết tắt trên giữ nguyên chữ thường ở vị trí đó. Quyết định ở T8/T14.
2. **Cỡ chữ "thống nhất" trong cùng văn bản.** Chú thích 1 của Mục V nói tăng giảm cỡ chữ phải thống nhất, ví dụ (quốc hiệu 13, tiêu ngữ 14, địa danh và ngày tháng 14) hoặc (12, 13, 13). Đây là ví dụ, không phải danh sách đóng. File mẫu của bạn dùng (13, 14, 13), nằm trong khoảng từng thành phần nhưng không trùng ví dụ nào. Add-in coi khoảng từng thành phần là quy tắc cứng và bộ ba "thống nhất" là gợi ý (mức cảnh báo thấp).
3. **Trích yếu công văn.** Sau "V/v" in thường, cỡ chữ **12 đến 13**, kiểu đứng (Mục II.5.b và bảng Mục V). Kế hoạch ban đầu ghi 13 đến 14 là sai; đã sửa. Căn giữa dưới số và ký hiệu, cách dòng 6 pt với số và ký hiệu (khoảng cách này chưa có trong `nd30.ts`, T9 xử lý).
4. **Loại văn bản chưa có mẫu ở Phụ lục III:** hợp đồng, bản ghi nhớ, bản thỏa thuận, thư công. T17 đến T20 cần quyết định khối chung cho các loại này (đề xuất: dùng khối đầu và khối ký của Mẫu 1.4, không có "Nơi nhận" cố định).
5. **"Bản cam kết" không có trong NĐ 30.** Danh sách loại văn bản trong kế hoạch ban đầu có "bản cam kết"; không có trong Điều 7 và Phụ lục III nên đã bỏ.
6. **Giấy ủy quyền, phiếu gửi, phiếu chuyển, phiếu báo** dùng chung Mẫu 1.4 (có tên loại và trích yếu), không phải "giấy tờ mẫu nhỏ" riêng như kế hoạch ban đầu. Nhóm "giấy tờ mẫu nhỏ" thực sự (mẫu riêng) chỉ có giấy mời, giấy giới thiệu, giấy nghỉ phép, công điện.
7. **Khoảng cách giữa các dòng** "tối thiểu là dòng đơn, tối đa là 1,5 lines" (Mục II.6.e). File mẫu của bạn dùng 1,17 (line = 280 trong OOXML), hợp lệ.
8. **Thụt dòng đầu 1 cm hoặc 1,27 cm.** `nd30.ts` ghi `[10, 12.7]` mm; chỉ hai giá trị này là chuẩn, giá trị khác (ví dụ 1,25 cm) bị coi là sai ở mức cảnh báo. File mẫu của bạn dùng 1,27 cm.
9. **Số trang.** Cỡ 13 đến 14 (Mục I.7); ví dụ ở bảng Mục V ghi 14. File mẫu dùng 14.
10. **Dấu chỉ mức độ khẩn và chỉ dẫn phạm vi lưu hành** là con dấu đóng bằng tay trong khung viền đơn, không phải văn bản gõ. Add-in dựng khung chữ nhật chỉ để thay con dấu khi in nội bộ; kích thước khung chỉ áp dụng cho dấu khẩn (30x8, 40x8, 20x8 mm), không có kích thước cho chỉ dẫn phạm vi lưu hành.
11. **Phụ lục II (viết hoa)** mã hoá một phần (`src/checker/capitalization.ts`, mọi lỗi là cảnh báo): đầu câu và sau dấu kết câu; tên cơ quan, tổ chức, chức vụ có cách viết cố định (danh sách `FIXED_NAMES`); tên loại văn bản khi viện dẫn (Luật, Bộ luật, Pháp lệnh đi với tên riêng; Nghị định, Thông tư… đi với "số"); khi viện dẫn thì Phần, Chương, Mục, Tiểu mục, Điều viết hoa chữ đầu còn khoản, điểm viết thường (ví dụ của Phụ lục II: "căn cứ điểm a khoản 2 Điều 103 Mục 5 Chương XII Phần I của Bộ luật Hình sự"; sửa theo issue #1, trước đó add-in đòi viết hoa cả khoản, điểm là sai). Khoản, điểm chỉ xét khi đi tiếp tới khoản, Điều để không nhầm khoản tiền, điểm số; đầu câu vẫn viết hoa. Chưa xét: tên người, địa danh, tên riêng nói chung (không có từ điển), "Nhân dân", ngày lễ. Muốn thêm tên cố định thì bổ sung `FIXED_NAMES`.
12. **Ngày tháng.** Chỉ ngày nhỏ hơn 10 và tháng 1, 2 phải thêm số 0 (Mục II.4.b); tháng 3 đến 9 không thêm. `formatNgay` làm đúng như vậy ("ngày 29 tháng 6 năm 2019" nhưng "ngày 05 tháng 01 năm 2020").
13. **Số văn bản.** Chỉ yêu cầu số nhỏ hơn 10 thêm số 0 (Mục II.3.c). `formatSo` từ chối số 0 và số âm vì số văn bản bắt đầu từ 01.
14. **Dấu cuối các căn cứ (T16, đã đối chiếu 27/10/2026).** Phụ lục I, Mục II.6.a: căn cứ "chữ in thường, kiểu chữ nghiêng, cỡ chữ từ 13 đến 14, trình bày dưới phần tên loại và trích yếu"; "cuối dòng có dấu chấm phẩy (;), dòng cuối cùng kết thúc bằng dấu chấm (.)". Trước đây add-in ghi căn cứ cuối bằng "," theo thông lệ; nay sửa thành "." ở `basisLines` (`src/templates/quyetDinh.ts`) và bộ kiểm tra chung `src/checker/basisRules.ts` (cả căn cứ ngay dưới tên loại, trích yếu của văn bản có tên loại, không chỉ trên dòng "QUYẾT ĐỊNH:"). Chuẩn Đảng (Hướng dẫn 05, mục 6.2.3): "-" trước mỗi căn cứ, ";" sau mỗi căn cứ, căn cứ cuối "."; chữ đứng, dòng đầu lùi vào như nội dung (6.2.2).
15. **Điểm đánh số bằng chữ cái (T16, sửa ở T27).** Danh sách tự động của Word chỉ có bảng chữ Latin (sau "d" là "e", không có "đ"). Từ T27, Điểm do add-in dựng có nhãn gõ sẵn theo thứ tự chữ cái tiếng Việt (a, b, c, d, đ, e, g, h, i, k…; `diemParagraph`), còn Điều và Khoản vẫn đánh số tự động. Bộ kiểm tra `list.diem.order` báo và sửa nhãn Điểm gõ tay sai thứ tự; Điểm đánh số tự động do người dùng tự tạo thì không xét được (nhãn không nằm trong chữ của đoạn).
16. **Dòng "(Ban hành kèm theo ...)" của quy chế, quy định (T18).** Add-in đặt giữa trang, nghiêng, trong ngoặc đơn, ngay dưới trích yếu; chưa đối chiếu nguyên văn Phụ lục III (cỡ chữ, nghiêng hay không). Nếu mẫu ghi khác, đổi `attachedParagraph` trong `src/templates/quyChe.ts`.
17. **Bản sao y, trích sao, sao lục (T26).** Phụ lục III chỉ nêu chữ viết tắt SY, TrS, SL; bố cục bản sao (khối đầu, tên "SAO Y", "TRÍCH SAO", "SAO LỤC", mục dẫn văn bản gốc, khối ký) do add-in đề xuất theo họ mẫu giấy tờ (`src/templates/smallForms.ts`), chưa đối chiếu mẫu gốc. Nếu mẫu ghi khác, sửa `SMALL_FORMS`.
18. **Kiểu chữ căn cứ và đường kẻ dưới trích yếu theo loại văn bản (yêu cầu người dùng, 21/12/2026; phiên bản 1.0.20).** Trước đây add-in in nghiêng căn cứ ở mọi văn bản chuẩn Chính quyền. Nay tách theo vị trí của khối căn cứ (`src/checker/basisRules.ts`, `findBasisBlocksWithPlacement`):
    - Căn cứ ban hành của nghị quyết, quyết định (khối nằm ngay trên dòng chốt "QUYẾT ĐỊNH:", "QUYẾT NGHỊ:"…): chữ nghiêng, quy tắc `basis.italic`.
    - Căn cứ ở báo cáo, tờ trình, kế hoạch và các văn bản có tên loại khác (khối nằm ngay dưới tên loại, trích yếu): chữ đứng như nội dung, quy tắc `basis.upright`. Công văn không có phần căn cứ; câu mở đầu bằng "Căn cứ…" là thân văn bản.
    - "Định dạng nội dung" (`assignRoles`, tuỳ chọn `basisOnlyBeforeVerdict`) chỉ áp style nghiêng `ND30_CanCu` cho căn cứ nằm ngay trên dòng chốt; căn cứ ở nơi khác dùng style nội dung. Nhận diện theo vị trí, không theo tên loại, chỉ hai dòng chốt "QUYẾT ĐỊNH:", "QUYẾT NGHỊ:" cho căn cứ nghiêng, còn lại đều đứng.
    - **Đối chiếu bản gốc (22/12/2026): vế "chữ đứng" không có trong Nghị định.** Mục II.6.a ghi: "Căn cứ ban hành văn bản được trình bày bằng chữ in thường, kiểu chữ nghiêng, cỡ chữ từ 13 đến 14, trình bày dưới phần tên loại và trích yếu nội dung văn bản", không phân biệt loại văn bản; Mẫu 1.4 không vẽ phần căn cứ. Từ 1.0.24, `basis.upright` ở chuẩn Chính quyền là cảnh báo, ghi rõ là quy ước theo yêu cầu người dùng. **Người dùng đã biết điểm lệch này và chốt ngày 22/12/2026:** căn cứ ở báo cáo, tờ trình, kế hoạch và văn bản khác để chữ đứng; chỉ nghị quyết, quyết định (trên dòng "QUYẾT NGHỊ:", "QUYẾT ĐỊNH:") in nghiêng. Dòng chốt khác ("CHỈ THỊ:", "KẾT LUẬN:", "QUY ĐỊNH:") thì căn cứ chữ đứng. Câu mở đầu "Căn cứ …, đơn vị báo cáo như sau:" là lời văn (II.6.e) nên chữ đứng là đúng.
    - Đường kẻ dưới trích yếu (văn bản có tên loại, trong đó có tờ trình, báo cáo): dài 1/2 độ dài dòng chữ cuối cùng của trích yếu (`lastLineWidthMm`). Trích yếu dài xuống dòng thì lấy dòng cuối, không lấy cả trích yếu như trước. Độ rộng chữ là ước tính (xem `textWidth.ts`), sai số vài phần trăm; ngắt dòng theo từ như Word nhưng không tính ngắt dòng theo dấu gạch nối.
19. **Số hiệu liền một khối: gạch nối không ngắt (yêu cầu người dùng, 21/12/2026, theo mẹo Word về số hiệu bị bẻ đôi; phiên bản 1.0.21).** Word cho ngắt dòng sau dấu gạch nối thường nên "30/2020/NĐ-CP" có thể bị bẻ thành "NĐ-" và "CP". Phụ lục I, Mục II.3.c quy định ký hiệu "Giữa số và ký hiệu văn bản có dấu gạch chéo (/), giữa các nhóm chữ viết tắt trong ký hiệu văn bản có dấu gạch nối (-), không cách chữ"; chuẩn không nêu cách giữ liền, nên việc dùng Nonbreaking Hyphen (Ctrl+Shift+-, "^~" trong Tìm và Thay thế, `<w:noBreakHyphen/>` trong OOXML) là **cách thực hiện, không phải yêu cầu của chuẩn**, và quy tắc `text.sohieu.nobreak` chỉ là cảnh báo.
    - Nhận diện (`src/ooxml/noBreak.ts`): số hiệu dạng `30/2020/NĐ-CP`, `12/QĐ-UBND`, `/QĐ-UBND` (số còn trống), `05-HD/VPTW`, `123/TTr-CCTL`, nhiều nhóm viết tắt nối bằng "-". Không đụng ngày tháng, phân số, cụm chữ thường có dấu gạch. Chỉ xét dấu "-" (U+002D); dấu gạch ngang "–" không thuộc phạm vi.
    - Văn bản add-in tự tạo (khối đầu, trích yếu, căn cứ và dòng "Ban hành kèm theo" của quyết định, quy chế) ghi dấu "-" trong số hiệu thành `<w:noBreakHyphen/>`. Chữ khác trong văn bản người dùng gõ vào chỗ nội dung không được tự đổi; dùng Kiểm tra văn bản và Sửa nhanh.
    - Sửa nhanh ghi lại từng đoạn bằng OOXML (cùng cách với giãn dòng Exactly: bình luận gắn trong đoạn có thể không còn; số đoạn được so lại sau khi ghi). **Chưa kiểm chứng trong Word thật** (xem `docs/test-matrix.md`).
    - Giới hạn đã biết: (a) đoạn trong bảng (khối đầu) chỉ được báo, không sửa tự động; (b) số hiệu chia qua nhiều run định dạng khác nhau không sửa được tự động, báo để sửa tay; (c) nếu một số hiệu đã dùng gạch nối không ngắt mà đồng thời sai cách ghi khác (ví dụ "Số 5/QĐ-UBND"), nút sửa số và ký hiệu tìm bằng dấu "-" thường nên có thể không khớp chữ trong Word; sửa tay.
20. **Các mẹo từ loạt video "chuẩn văn bản Nghị định 30": kết quả đối chiếu bản gốc (22/12/2026; phiên bản 1.0.22 đến 1.0.24).** Quy tắc gợi ý nằm trong `advisoryRules` (`src/checker/ruleSets.ts`), chạy cùng bộ thể thức khi "Kiểm tra văn bản" và "Sửa nhanh".

    | Mẹo | Quy tắc | Nghị định 30 ghi gì | Xử lý |
    |---|---|---|---|
    | Số hiệu không bị bẻ đôi | `text.sohieu.nobreak` | II.3.c: ký hiệu "không cách chữ"; không nói về ngắt dòng | Cảnh báo; là cách thực hiện |
    | Viện dẫn lần đầu đủ, lần sau gọn | `cite.first.short`, `cite.repeat.full` | II.6.b, đúng như video | Cảnh báo; bổ sung vế "lần đầu phải ghi đầy đủ" (1.0.24) |
    | Thứ tự căn cứ | `basis.order.proposal` | Mẫu 1.2, 1.3: "Theo đề nghị của" ở dòng cuối | Cảnh báo |
    | Thứ tự căn cứ | `basis.order.rank` | **Không quy định**; II.6.a chỉ nêu hai nhóm căn cứ | Cảnh báo, ghi rõ là thông lệ |
    | Chữ ký không rơi một mình | `footer.keepWithBody` | **Không quy định** | Cảnh báo, ghi rõ là thực hành trình bày |
    | Tên ngày lễ | `cap.holiday` | Phụ lục II, V.5, đúng như video | Cảnh báo; chỉ xét bốn tên có trong ví dụ |
    | Ngày lễ ghi 2-9 | `cap.holidayDate` | Chỉ có ở ví dụ của V.5, không cấm "2/9" | Cảnh báo, ghi rõ là theo ví dụ |
    | Kính gửi từ hai nơi | `header.kinhGui.dash`, `header.kinhGui.punctuation` | II.9.d, đúng như video | Lỗi |
    | Phẩy, chấm phẩy giữa hai người | `punct.list.person` | **Không quy định** | Cảnh báo, ghi rõ là dấu câu thông thường |
    | Kết thúc bằng "./." | `body.endMark` | Lời văn không nêu; **mọi mẫu 1.1 đến 1.10** đều có, không riêng công văn như video | Cảnh báo; mở rộng cho mọi văn bản (1.0.24, trước là `body.congVan.endMark`) |
    | Bảng nằm trong lề | `table.width` | I.3 quy định lề, không nói riêng về bảng; I.2 cho trình bày theo chiều ngang khi có bảng, biểu | Cảnh báo |

    - **Viện dẫn.** Văn bản đã ghi đầy đủ ở khối căn cứ coi như đã nhắc tới. Lần đầu coi là đầy đủ khi cùng vế câu có ngày ban hành và "của" cơ quan ban hành; add-in không kiểm tra được trích yếu. Cụm "ngày … của …" ở lần sau chỉ tự cắt khi trùng từng chữ với lần đầu và nằm ở đoạn khác. Luật, Pháp lệnh (chỉ ghi tên loại và tên) chưa được kiểm tra. Chỉ áp cho chuẩn Chính quyền.
    - **Kính gửi.** II.9.d còn yêu cầu "các gạch đầu dòng được trình bày thẳng hàng với nhau dưới dấu hai chấm (:)": công văn do add-in dựng đã đúng; tờ trình, báo cáo trước 1.0.24 đặt gạch đầu dòng ở lề trái, nay đặt dưới dấu hai chấm. Kính gửi chỉ dùng cho công văn, và tờ trình, báo cáo gửi cấp trên.
    - **"./.".** Câu kết "nếu có vướng mắc, đề nghị phản ánh…" không có trong Nghị định nên không kiểm tra. Giấy mời, giấy giới thiệu, thư công do add-in tạo nay kết thúc bằng "./.".
    - **Đoạn cuối.** Khi liền trên khối cuối là bảng số liệu thì `body.endMark` và `footer.keepWithBody` không xét, vì không có đoạn văn khép lại nội dung.
    - **Bảng.** Chỉ xét bảng có viền, tài liệu một phần, sai số 1,5 mm; sửa bằng `Table.autoFitWindow()`.
    - **Hàng chữ ký.** Hàng chữ ký do add-in dựng đặt `<w:cantSplit/>`; không đặt sẵn "Keep with next" ở văn bản mới vì đoạn gõ tiếp kế thừa thuộc tính này.
