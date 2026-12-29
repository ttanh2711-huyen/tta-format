# Hướng dẫn 05-HD/VPTW: nguồn, hiệu lực và các điểm còn mơ hồ

Tài liệu đi kèm `src/standards/hd05/`. Cập nhật khi có kết luận mới.

## Nguồn đã dùng

| Nội dung | Nguồn | Mức tin cậy |
|---|---|---|
| Hướng dẫn số 05-HD/VPTW ngày 27/5/2026 của Văn phòng Trung ương Đảng (Phần I, II, III, Phụ lục 1, 2, 3) | Bản PDF đăng trên sav.gov.vn (`05.HD.VPTW.pdf`), đọc toàn văn ngày 06/10/2026 | Cao. Phần chữ trong PDF mất nhiều chữ "Đ" và dấu khi trích, nên **bảng cỡ chữ (Phụ lục 2) và bảng chữ viết tắt cơ quan (trang 8-9) đã đối chiếu bằng ảnh trang** |
| Điều 5 và Điều 6 của Quy định số 399-QĐ/TW ngày 09/01/2026 của Ban Bí thư (danh sách thể loại) | Hai bài báo: baolamdong.vn và lsvn.vn | Trung bình. Hai nguồn cho cùng danh sách, nhưng chưa đọc nguyên văn quy định |
| Hiệu lực | HD 05 ghi hiệu lực từ ngày ký (27/5/2026), thay Hướng dẫn 36-HD/VPTW ngày 04/3/2018 | Cao |

## Lỗi đã bắt được nhờ đối chiếu ảnh

Văn bản trích chữ làm mất chữ "Đ", dẫn đến mã sai nếu chỉ đọc chữ. Đã sửa theo ảnh: ĐUQS, ĐUCA, ĐUBP, ĐU (đảng uỷ), BXDĐ (ban xây dựng đảng), BCĐ (ban chỉ đạo), ĐTHVN, ĐTNVN (đài), HĐ (hội đồng), ĐH (đại hội), QĐ (quyết định, quy định). Văn bản gốc viết "uỷ" (không phải "ủy"); `findAgencyByName` chấp nhận cả hai cách.

## Việc cần người am hiểu xác nhận (chưa làm)

- [ ] Danh sách thể loại ở Điều 5 và Điều 6 đúng nguyên văn Quy định 399-QĐ/TW. Một bài báo ghi "27 thể loại" nhưng danh sách trong bài chỉ có **25 tên**; nghi ngờ thiếu hai thể loại. Cần đọc nguyên văn Điều 5.
- [ ] Rà bảng quy tắc `rules.ts` với Phụ lục 2 và Phần II (ký xác nhận vào đây khi xong).
- [ ] Chữ viết tắt "suy ra" (đánh dấu `abbrSource: "derived"` trong `docTypes.ts`): TB (thông báo), TC (thông cáo), KH, QH, ĐA, PA, DA và các giấy tờ GGT, GCN, GĐĐ, GNP, GM, PC, PG. Hướng dẫn 05 chỉ nêu rõ 13 chữ viết tắt (NQ, CT, KL, QC, BC, QĐ, CTr, TT, TTr, CV, HD, BB và QĐ cho cả quy định).

## Điểm mơ hồ hoặc cần lưu ý

1. **Tuyên bố** có chữ cái đầu là TB, trùng với thông báo. Hướng dẫn 05 chỉ thống nhất năm trường hợp trùng (QĐ, CT, CTr, TT, TTr) nên chưa gán chữ viết tắt cho tuyên bố. Cương lĩnh, điều lệ, chiến lược, lời kêu gọi, thư công cũng không gán (không có số, ký hiệu thông thường).
2. **Quyết định và quy định cùng là QĐ** (Mục I.3.1.2.a). Vì vậy chữ viết tắt loại văn bản không duy nhất ở chuẩn Đảng; `findDocTypesByAbbr` trả về danh sách.
3. **Hướng dẫn 05 không có mẫu riêng từng thể loại**, chỉ một sơ đồ bố trí chung (Phụ lục 1) và bảng cỡ chữ (Phụ lục 2). `template` luôn là null. Bố cục từng thể loại do add-in tự dựng theo sơ đồ chung, bạn duyệt bản in thử ở Checkpoint 3B.
4. **Cỡ chữ theo khoảng, không có giá trị mặc định.** Nội dung 14-15, thể loại 15-16, trích yếu 14-15. Mặc định đề xuất (nội dung 14, thể loại 16, trích yếu 14) là lựa chọn của kế hoạch (Q13), không phải quy định.
5. **Giãn dòng Exactly 18-22 pt** (Mục I.6.2.2); mặc định đề xuất 20 pt là lựa chọn của kế hoạch.
6. **Thụt dòng đầu "khoảng 10 mm"**: `firstLineIndentToleranceMm = 1` là lựa chọn của add-in, không có trong văn bản.
7. **Dấu chỉ mức độ khẩn**: Hướng dẫn 05 chỉ nêu chữ in hoa cỡ 14, đứng, đậm, đặt dưới số và ký hiệu (công văn: dưới trích yếu). Không nêu khung viền hay kích thước (khác NĐ 30), nên `URGENCY_MARKS` không có `widthMm`, `heightMm`.
8. **Tên cơ quan cấp trên không đậm, cơ quan ban hành đậm**, cùng cỡ 14, in hoa (Phụ lục 2, mục 2). Chức vụ người ký in hoa nhưng **không đậm**; quyền hạn (T/M, K/T...) và họ tên đậm.
9. **"Nơi nhận"**: cỡ 14, đứng, gạch chân (có đường kẻ ngang liền dưới cụm từ); các mục liệt kê cỡ 12. Khác NĐ 30 (cỡ 12 nghiêng đậm; liệt kê 11).
10. **Cỡ chữ phụ lục** (tên phụ lục, số thứ tự) không có trong bảng Phụ lục 2; chưa mã hoá. T21/TD8 cần quyết định (đề xuất cùng cỡ nội dung, đậm).
11. **Quyền hạn ký uỷ quyền**: Hướng dẫn 05 nêu người được uỷ quyền ký trực tiếp, không uỷ quyền tiếp, nên không có "TUQ." như NĐ 30. Quyền hạn "Q." (quyền) chỉ thấy qua ví dụ "Q. TRƯỞNG BAN".
12. **Văn bản chứa bí mật nhà nước và bản sao văn bản** nằm ngoài phạm vi add-in (Hướng dẫn 05 Phần I.1.1.b; Phần II.III).
13. **Chữ ký**: bản giấy ký bằng bút mực xanh; bản điện tử là ảnh PNG nền trong suốt màu xanh, canh giữa chức vụ và họ tên. Add-in chỉ chừa chỗ ký, không xử lý chữ ký số.
14. **Ngày có hiệu lực của NĐ 30** ghi `2020-03-05` (ngày ký) là giả định "hiệu lực từ ngày ký", chưa kiểm chứng; chỉ dùng để hiển thị.
15. **Bảng tra ký hiệu cơ quan** chỉ có các tên Hướng dẫn 05 thống nhất. Tên cấp uỷ cụ thể (TU, TW, VPTW, BTCTU...) do từng cấp uỷ đặt theo quy tắc chữ cái đầu.
16. **Viết hoa trong văn bản Đảng (T27).** Bộ kiểm tra viết hoa dùng quy tắc của Phụ lục II Nghị định 30 cho cả văn bản Đảng (đầu câu, tên cơ quan, tổ chức cố định, tên văn bản khi viện dẫn), trừ quy tắc viết hoa điều, khoản, điểm khi viện dẫn. Chưa đối chiếu quy định viết hoa riêng của Đảng; mọi lỗi là cảnh báo.
17. **Văn bản của chi bộ (T27).** Nghị quyết chi bộ hằng tháng, biên bản sinh hoạt chi bộ, báo cáo kiểm điểm tập thể và bản kiểm điểm cá nhân dựng theo cách trình bày thông dụng (các đề mục của hướng dẫn kiểm điểm, sinh hoạt chi bộ của Ban Tổ chức Trung ương), chưa đối chiếu văn bản gốc hiện hành; hướng dẫn kiểm điểm thay đổi theo năm nên cần duyệt lại đề mục mỗi kỳ (`SMALL_FORMS`, `MINUTES_VARIANTS`). Bản kiểm điểm cá nhân không có số, ký hiệu.
18. **Số văn bản theo nhiệm kỳ (1.0.31).** Mục I.3.1.1.b: số ghi liên tục từ 01 cho mỗi tên loại "trong một nhiệm kỳ cấp uỷ". Đến 1.0.30 add-in đếm theo năm, sai với bản gốc. Ngày bắt đầu nhiệm kỳ do người dùng nhập. Văn bản đại hội (ký hiệu ĐH) dùng một dãy số chung cho mọi tên loại. Chưa tách bộ đếm khi một máy soạn cho nhiều tổ chức đảng.
19. **Số thứ tự phụ lục (1.0.31).** Mục II.1.1: từ hai phụ lục trở lên ghi số bằng chữ số Ả-rập. Đến 1.0.30 add-in ghi chữ số La Mã.
20. **Dòng cơ quan cấp trên.** Mục I.2.1.2 (cấp uỷ, chi bộ: ĐẢNG BỘ cấp trên) và I.2.1.3 (cơ quan do cấp uỷ lập: tên cấp uỷ). Add-in nhận ra loại cơ quan qua chữ đầu của tên; tên khác thường thì không nhắc.
21. **Địa danh.** Mục I.4.1.1.c: thêm cấp hành chính khi địa danh mang tên người, một âm tiết hoặc trùng tên tỉnh, thành phố. Add-in đoán tên người theo họ thường gặp và không nhắc các trường hợp đó, nên có thể bỏ sót; không tự sửa ở Sửa nhanh.
22. **Quyền hạn ký.** Mục I.7.1.1: cấp uỷ, uỷ ban kiểm tra, hội đồng ký T/M; K/T dùng cho cơ quan theo chế độ thủ trưởng. Tên tập thể sau T/M (đảng uỷ, ban thường vụ hay chi bộ) tuỳ quy chế làm việc, add-in không tự chọn.
23. **Khung của chỉ dẫn phạm vi lưu hành.** Mục II.4.1 và Phụ lục 2 không nêu khung viền; nút ghi ở góc phải trang đầu không kẻ khung, nút chèn tại con trỏ vẫn kẻ khung như trước.
24. **Phụ lục (1.0.32).** Mục II.1: add-in kiểm tra dòng nhãn riêng ở giữa, tiêu đề (bắt buộc), số Ả-rập khi có từ hai phụ lục, chỉ dẫn kèm theo, số trang riêng (IV.5.2). Hướng dẫn không quy định cỡ chữ, chữ hoa, chữ đậm của phụ lục nên không kiểm tra các điểm này.
25. **Trang ngang (1.0.32).** Mục IV.4.3 cho trình bày bảng, biểu theo trang ngang, căn cứ vùng trình bày trang dọc cho phù hợp. Add-in xoay lề theo giấy: lề trái của trang dọc thành lề trên. Đây là cách hiểu của add-in.
26. **Phần, Chương, Mục, Điều (1.0.33).** Mục I.6.2.4: Phần, Chương ghi số La Mã hoặc bằng chữ ("Phần thứ nhất"); Mục, Điều số Ả-rập. Tên phần, chương, mục ghi "nếu có" nên thiếu không báo. Hướng dẫn không nói số phải liên tục nên nhảy số chỉ là cảnh báo. Khoản có tên không có quy định in đậm nên không xét.
27. **Đường kẻ dưới tiêu đề Đảng (1.0.33).** Mục I.1.2: nét liền, dài bằng tiêu đề. Độ dài chữ là ước tính nên cho lệch 12% và chỉ cảnh báo. Đường kẻ dưới "Nơi nhận" (Mục I.9.2.1) add-in làm bằng gạch chân, đã có quy tắc từ trước.
28. **Dấu sau tiêu đề, tiêu đề đứng riêng một dòng (1.0.33).** Hướng dẫn không nói về dấu sau tiêu đề; ví dụ minh hoạ và đề mục của chính Hướng dẫn không có dấu. Mục I.6.2.4.d ghi sau số khoản là "tên khoản (nếu có) và nội dung của khoản", không buộc xuống dòng. Add-in cảnh báo theo cách trình bày người dùng chọn cho cả hai chuẩn (24/12/2026), câu báo ghi rõ là không bắt buộc.
29. **Cách trình bày khối đầu, khối cuối (1.0.34).** Mục I.1 đến I.9 và Phụ lục 2, mã hoá ở `src/checker/componentLook.ts`. Hướng dẫn viết số và ký hiệu, ngày tháng, tên cơ quan "trình bày cân đối", không viết "canh giữa", nên lệch giữa chỉ cảnh báo; thể loại và trích yếu "chính giữa" thì báo lỗi.
30. **"Như trên" (1.0.34).** Mục I.9.2.3, I.9.2.4: công văn, tờ trình có dòng đầu nơi nhận là "Như trên". Add-in chỉ báo, không tự thêm, vì đoạn thêm vào lấy định dạng gạch chân của chữ "Nơi nhận".
31. **Mục số La Mã (1.0.34).** Hướng dẫn không quy định mục "I.", "II." phải in hoa hay in đậm nên không xét, khác với Nghị định 30.
32. **Nơi lưu (1.0.34).** Mục I.9.1.1 và ví dụ ở Phụ lục 2 ("- Lưu Văn phòng Tỉnh uỷ."): chỉ đòi có dòng "Lưu", không đòi dấu hai chấm hay "VT".
33. **Lỗi thường gặp ở công văn (video người dùng gửi, 29/12/2026; phiên bản 1.0.37).**
    - Mục I.9.2.5: sau mỗi nơi nhận ở "Kính gửi", "Kính trình" có dấu chấm phẩy, kể cả nơi cuối (bảng minh hoạ ở Phụ lục 2 cũng vậy), khác Nghị định 30. Trước 1.0.37 add-in tạo dấu chấm ở nơi cuối. Một nơi nhận ghi cùng dòng với "Kính gửi:" không được xét.
    - "về việc", không dùng "V/v": Hướng dẫn không cấm "V/v", chỉ có ví dụ ở Mục I.5.2.3, nên là cảnh báo.
    - Phó bí thư chi bộ ghi "KT. BÍ THƯ": đổi được thành "T/M CHI BỘ" (Mục I.7.1.1.a).
    - "Số 25-CV/…": ký hiệu cơ quan không suy ra được từ cách ghi sai nên chỉ báo, không tự sửa.
