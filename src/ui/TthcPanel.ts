import { isoDay, vnDay } from "../settings/ngay";
import { listSpecialDays, workingDaysBetween, type SpecialDay } from "../settings/ngayLamViec";
import {
  BOOK_HEADER,
  bookRows,
  CHANNEL_LABELS,
  cleanTthc,
  dueOf,
  fileStatus,
  fileWarnings,
  missingHolidayYears,
  newTthc,
  orderedFiles,
  OUTCOME_LABELS,
  sameProcedure,
  statusLine,
  supplementReceived,
  tthcFiles,
  validateExtension,
  validateSupplement,
  validateTthc,
  waitingFor,
  type Channel,
  type DayUnit,
  type Outcome,
  type ResumeMode,
  type TthcFile,
} from "../settings/hoSoTTHC";
import { cleanText } from "../settings/danhSach";
import { dueState } from "../settings/soVanBanDen";
import type { KeyValueStore } from "../settings/storage";
import { lastClosed, pending, periodReport, periodsOf, received, reportNotes, solved, SUMMARY_HEAD, summaryRows, type PeriodReport } from "../settings/tongHopTTHC";
import { pasteText, pasteTthc } from "../tongHop/nhapSo";
import { button, choice, create, field, messageLine, removeButton } from "./dom";
import { exportButtons } from "./exportTable";

const ALL = "*";
const CUSTOM = "";
const MAX_DONE_SHOWN = 50;
const RECEIVE_WAYS = ["Trực tiếp", "Dịch vụ bưu chính", "Trực tuyến"];
const CHANNEL_OPTIONS: ReadonlyArray<readonly [Channel | "", string]> = [["", "Chọn hình thức"], ...(Object.entries(CHANNEL_LABELS) as Array<[Channel, string]>)];
type Editing = { kind: "none" } | { kind: "new" | "paste" } | { kind: "file" | "finish" | "ask" | "got" | "extend"; id: string };
const entries = <T extends string>(labels: Record<T, string>): Array<readonly [T, string]> => Object.entries(labels) as Array<[T, string]>;

/** Mục "Hồ sơ TTHC": sổ theo dõi hồ sơ thủ tục hành chính, hạn theo ngày làm việc và bảng tổng hợp theo kỳ. */
export function mountTthcPanel(container: HTMLElement, deps: { store: KeyValueStore; onChange?: () => void }): { refresh: () => void } {
  const { store } = deps;
  const { element: message, show } = messageLine("tc-message");
  const body = create("div", {});
  container.append(message, body);
  let editing: Editing = { kind: "none" };
  let filter = ALL;
  const today = (): string => isoDay(new Date());
  const start = lastClosed(today());
  const period = { id: start.id, tu: start.tu, den: start.den };

  function done(text: string, kind: "ok" | "warning" = "ok"): void {
    editing = { kind: "none" };
    render();
    deps.onChange?.();
    show(kind, text);
  }

  const edit = (next: Editing, focusId: string): void => {
    editing = next;
    render();
    document.getElementById(focusId)?.focus();
  };

  /** Khung nhập có chỗ báo lỗi, nút Lưu và Đóng. */
  function form(fields: HTMLElement[], save: () => string[], label = "Lưu"): HTMLElement {
    const problem = create("p", { className: "error" });
    problem.setAttribute("role", "alert");
    return create(
      "div",
      { className: "rg-form" },
      ...fields,
      problem,
      create(
        "div",
        { className: "rp-actions" },
        button(label, () => (problem.textContent = save().join(" ")), { id: "tc-save" }),
        button("Đóng", () => {
          editing = { kind: "none" };
          render();
        }),
      ),
    );
  }

  const suggest = (id: string, values: readonly string[]): HTMLElement => create("datalist", { id }, ...[...new Set(values.filter((v) => v !== ""))].map((value) => create("option", { value })));
  const withList = (label: HTMLLabelElement, id: string): HTMLLabelElement => {
    label.querySelector("input")?.setAttribute("list", id);
    return label;
  };
  const setInput = (id: string, value: string): void => {
    const input = document.getElementById(id);
    if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) input.value = value;
  };

  function fileForm(file?: TthcFile): HTMLElement {
    const all = tthcFiles.list(store);
    const value: TthcFile = file ? { ...file } : { ...newTthc(today()), linhVuc: filter === ALL ? "" : filter };
    // Hình thức nộp đi vào số liệu báo cáo nên phải tự chọn, không để sẵn.
    let channel: Channel | "" = file ? file.hinhThuc : "";
    let days = value.soNgay === 0 ? "" : String(value.soNgay);
    const name = withList(
      field("Tên thủ tục", { id: "tc-ten", value: value.tenTTHC }, (v) => (value.tenTTHC = v)),
      "tc-names",
    );
    // Thủ tục đã có trong sổ thì điền sẵn lĩnh vực, thời hạn, cơ quan; chỉ với hồ sơ mới.
    name.querySelector("input")?.addEventListener("change", () => {
      const known = file ? undefined : sameProcedure(all, value.tenTTHC);
      if (!known) return;
      Object.assign(value, known);
      days = known.soNgay === 0 ? "" : String(known.soNgay);
      setInput("tc-linhVuc", known.linhVuc);
      setInput("tc-coQuan", known.coQuan);
      setInput("tc-soNgay", days);
      setInput("tc-donVi", known.donVi);
      setInput("tc-cachTinh", known.cachTinh);
    });
    return form(
      [
        suggest("tc-names", all.map((f) => f.tenTTHC)),
        suggest("tc-fields", all.map((f) => f.linhVuc)),
        suggest("tc-agencies", all.map((f) => f.coQuan)),
        field("Mã hồ sơ", { id: "tc-ma", value: value.maHoSo }, (v) => (value.maHoSo = v)),
        name,
        withList(field("Lĩnh vực", { id: "tc-linhVuc", value: value.linhVuc, placeholder: "Ví dụ: Thủy lợi" }, (v) => (value.linhVuc = v)), "tc-fields"),
        field("Tổ chức, cá nhân nộp (có thể để trống)", { id: "tc-nguoiNop", value: value.nguoiNop }, (v) => (value.nguoiNop = v)),
        withList(field("Cơ quan chủ trì giải quyết", { id: "tc-coQuan", value: value.coQuan }, (v) => (value.coQuan = v)), "tc-agencies"),
        choice<Channel | "">("Hình thức nộp", "tc-hinhThuc", CHANNEL_OPTIONS, channel, (v) => (channel = v)),
        field("Ngày nhận hồ sơ", { id: "tc-ngayNhan", type: "date", value: value.ngayNhan }, (v) => (value.ngayNhan = v)),
        field("Thời hạn giải quyết (số ngày)", { id: "tc-soNgay", type: "number", min: "1", value: days }, (v) => (days = v)),
        choice<DayUnit>("Tính theo", "tc-donVi", [["lamViec", "Ngày làm việc"], ["lich", "Ngày lịch"]], value.donVi, (v) => (value.donVi = v)),
        field("Ngày hẹn trả trên giấy hẹn (để trống thì tự tính)", { id: "tc-hanGiay", type: "date", value: value.hanGiay }, (v) => (value.hanGiay = v)),
        choice<ResumeMode>(
          "Khi nhận đủ hồ sơ bổ sung",
          "tc-cachTinh",
          [["lai", "Tính lại từ đầu (quy định chung)"], ["tiep", "Tính tiếp, trừ thời gian chờ (chỉ khi luật chuyên ngành quy định)"]],
          value.cachTinh,
          (v) => (value.cachTinh = v),
        ),
        field("Ghi chú", { id: "tc-ghiChu", value: value.ghiChu }, (v) => (value.ghiChu = v)),
      ],
      () => {
        const clean = cleanTthc({ ...value, hinhThuc: channel || value.hinhThuc, soNgay: days.trim() === "" ? 0 : Number(days) });
        const errors = [...validateTthc(clean, all), ...(channel === "" ? ["Hãy chọn hình thức nộp."] : [])];
        if (errors.length > 0) return errors;
        tthcFiles.save(store, clean);
        if (filter !== ALL && filter !== clean.linhVuc) filter = ALL;
        const { han } = dueOf(clean, listSpecialDays(store));
        done(`Đã lưu hồ sơ.${han === "" ? "" : ` Hạn trả kết quả: ${vnDay(han)}.`}`);
        return [];
      },
    );
  }

  function finishForm(file: TthcFile): HTMLElement {
    const value = { ketQua: "traKetQua" as Outcome, ngay: today(), cachNhan: file.cachNhan };
    return form(
      [
        suggest("tc-ways", RECEIVE_WAYS),
        choice<Outcome>("Kết thúc hồ sơ", "tc-ketQua", entries(OUTCOME_LABELS).filter(([key]) => key !== "dangGiai"), value.ketQua, (v) => (value.ketQua = v)),
        field("Ngày trả, đóng hoặc dừng", { id: "tc-ngayXong", type: "date", value: value.ngay }, (v) => (value.ngay = v)),
        withList(field("Phương thức nhận kết quả", { id: "tc-cachNhan", value: value.cachNhan }, (v) => (value.cachNhan = v)), "tc-ways"),
      ],
      () => {
        const next = cleanTthc({ ...file, ketQua: value.ketQua, ngayXong: value.ngay, cachNhan: value.cachNhan });
        const errors = validateTthc(next, tthcFiles.list(store));
        if (errors.length > 0) return errors;
        tthcFiles.save(store, next);
        done(`${statusLine(next, listSpecialDays(store), today())}.`);
        return [];
      },
    );
  }

  function askForm(file: TthcFile): HTMLElement {
    const entry = { thongBao: today(), nhanDu: "" };
    return form(
      [
        create("p", { className: "note", textContent: "Quy định chung: thông báo không quá 03 ngày làm việc kể từ ngày nhận hồ sơ." }),
        field("Ngày thông báo yêu cầu bổ sung", { id: "tc-thongBao", type: "date", value: entry.thongBao }, (v) => (entry.thongBao = v)),
      ],
      () => {
        const errors = validateSupplement(file, file.boSung.length, entry);
        if (errors.length > 0) return errors;
        tthcFiles.save(store, { ...file, boSung: [...file.boSung, { ...entry }] });
        done("Đã ghi yêu cầu bổ sung. Hạn trả kết quả chưa tính cho tới khi nhận đủ hồ sơ.");
        return [];
      },
    );
  }

  function gotForm(file: TthcFile): HTMLElement {
    const at = file.boSung.length - 1;
    const value = { nhanDu: today(), hanGiay: "" };
    return form(
      [
        field("Ngày nhận đủ hồ sơ", { id: "tc-nhanDu", type: "date", value: value.nhanDu }, (v) => (value.nhanDu = v)),
        field(`Ngày hẹn trả mới${file.soNgay === 0 ? "" : " (để trống thì tự tính)"}`, { id: "tc-hanMoi", type: "date" }, (v) => (value.hanGiay = v)),
      ],
      () => {
        if (value.nhanDu === "") return ["Hãy chọn ngày nhận đủ hồ sơ."];
        const errors = validateSupplement(file, at, { ...file.boSung[at], nhanDu: value.nhanDu });
        if (file.soNgay === 0 && value.hanGiay === "") errors.push("Hồ sơ này không có số ngày giải quyết, hãy nhập ngày hẹn trả mới.");
        if (value.hanGiay !== "" && value.hanGiay < value.nhanDu) errors.push("Ngày hẹn trả mới không được trước ngày nhận đủ.");
        if (errors.length > 0) return errors;
        const next = supplementReceived(file, value.nhanDu, value.hanGiay);
        tthcFiles.save(store, next);
        done(`Đã ghi nhận đủ hồ sơ. Hạn trả kết quả mới: ${vnDay(dueOf(next, listSpecialDays(store)).han)}.`);
        return [];
      },
    );
  }

  function extendForm(file: TthcFile): HTMLElement {
    const special = listSpecialDays(store);
    const value = { ngay: today(), han: "" };
    return form(
      [
        create("p", { className: "note", textContent: "Phải gửi văn bản xin lỗi chậm nhất 01 ngày trước ngày hết hạn; chỉ được hẹn lại một lần." }),
        field("Ngày gửi văn bản xin lỗi", { id: "tc-ngayGiaHan", type: "date", value: value.ngay }, (v) => (value.ngay = v)),
        field("Ngày hẹn trả mới", { id: "tc-hanGiaHan", type: "date" }, (v) => (value.han = v)),
      ],
      () => {
        const errors = validateExtension(file, value.ngay, value.han, special);
        if (errors.length > 0) return errors;
        const late = value.ngay >= dueOf(file, special).han;
        tthcFiles.save(store, { ...file, ngayGiaHan: value.ngay, hanGiaHan: value.han });
        done(late ? "Đã ghi ngày hẹn mới, nhưng văn bản xin lỗi gửi muộn hơn thời hạn 01 ngày trước ngày hết hạn." : `Đã ghi ngày hẹn mới ${vnDay(value.han)}.`, late ? "warning" : "ok");
        return [];
      },
    );
  }

  function pasteForm(): HTMLElement {
    const all = tthcFiles.list(store);
    const value = { linhVuc: filter === ALL ? "" : filter, hinhThuc: "" as Channel | "" };
    const area = create("textarea", { id: "tc-paste", rows: 6, placeholder: "Bôi đen bảng trong Excel kể cả dòng tiêu đề, chép rồi dán vào đây" });
    return form(
      [
        create("p", { className: "note", textContent: "Cần các cột: tên thủ tục, ngày nhận, ngày hẹn trả. Đọc thêm nếu có: mã hồ sơ, lĩnh vực, người nộp, cơ quan, ngày trả kết quả. Dán lại lần sau thì hồ sơ đã có chỉ được ghi thêm ngày trả." }),
        create("label", {}, "Danh sách hồ sơ", area),
        suggest("tc-fields", all.map((f) => f.linhVuc)),
        withList(field("Lĩnh vực cho dòng không ghi", { id: "tc-paste-linhVuc", value: value.linhVuc }, (v) => (value.linhVuc = v)), "tc-fields"),
        choice<Channel | "">("Hình thức nộp của danh sách này", "tc-paste-hinhThuc", CHANNEL_OPTIONS, value.hinhThuc, (v) => (value.hinhThuc = v)),
      ],
      () => {
        if (value.hinhThuc === "") return ["Hãy chọn hình thức nộp; mỗi hình thức dán một lần."];
        const result = pasteTthc(store, area.value, { linhVuc: cleanText(value.linhVuc), hinhThuc: value.hinhThuc }, today());
        if ("error" in result) return [result.error];
        const failed = result.errors.length > 0;
        if (failed && result.added + result.updated === 0) return [pasteText(result, "hồ sơ")];
        filter = ALL;
        done(pasteText(result, "hồ sơ"), failed ? "warning" : "ok");
        return [];
      },
      "Đưa vào sổ",
    );
  }

  function card(file: TthcFile, special: readonly SpecialDay[]): HTMLElement {
    const now = today();
    const status = fileStatus(file, special, now);
    const { han, nguon } = dueOf(file, special);
    const open = file.ketQua === "dangGiai";
    const tone = status === "treHan" || status === "quaHan" ? "error" : status === "truocHan" || status === "dungHan" ? "ok" : open && dueState({ thoiHan: han, xong: false }, now) === "soon" ? "warning" : "note";
    const source = { hen: " (đã hẹn lại)", giay: " (theo giấy hẹn)", tinh: "", cho: "" }[nguon];
    const who = [file.maHoSo, file.nguoiNop, file.linhVuc, CHANNEL_LABELS[file.hinhThuc]].filter(Boolean).join("; ");
    const id = file.id;
    const active = "id" in editing && editing.id === id ? editing.kind : "";
    if (active === "file") return create("li", {}, fileForm(file));
    const last = file.boSung.length;
    return create(
      "li",
      {},
      create("strong", { textContent: file.tenTTHC }),
      create("div", { className: "note", textContent: who }),
      create("div", { className: "note", textContent: `Nhận ngày ${vnDay(file.ngayNhan)}${han === "" ? "" : `; hạn ${vnDay(han)}${source}`}` }),
      ...file.boSung.map((s, i) => create("div", { className: "note", textContent: `Bổ sung lần ${i + 1}: thông báo ${vnDay(s.thongBao)}, ${s.nhanDu === "" ? "chưa nhận đủ" : `nhận đủ ${vnDay(s.nhanDu)} (chờ ${workingDaysBetween(s.thongBao, s.nhanDu, special)} ngày làm việc)`}` })),
      create("div", { className: tone, textContent: `${statusLine(file, special, now)}.` }),
      ...fileWarnings(file, special, now).map((text) => create("div", { className: "warning", textContent: text })),
      ...(file.ghiChu === "" ? [] : [create("div", { className: "note", textContent: `Ghi chú: ${file.ghiChu}` })]),
      ...(active === "finish" ? [finishForm(file)] : active === "ask" ? [askForm(file)] : active === "got" ? [gotForm(file)] : active === "extend" ? [extendForm(file)] : []),
      create(
        "div",
        { className: "rp-actions" },
        ...(!open
          ? [
              button("Mở lại", () => {
                tthcFiles.save(store, { ...file, ketQua: "dangGiai", ngayXong: "" });
                done("Đã mở lại hồ sơ.");
              }),
            ]
          : [
              ...(waitingFor(file) ? [button("Đã nhận đủ", () => edit({ kind: "got", id }, "tc-nhanDu"))] : [button("Yêu cầu bổ sung", () => edit({ kind: "ask", id }, "tc-thongBao"))]),
              button("Kết thúc", () => edit({ kind: "finish", id }, "tc-ketQua")),
              ...(waitingFor(file) || file.ngayGiaHan !== "" ? [] : [button("Hẹn lại", () => edit({ kind: "extend", id }, "tc-ngayGiaHan"))]),
            ]),
        button("Sửa", () => edit({ kind: "file", id }, "tc-ma")),
        ...(open && last > 0
          ? [
              removeButton(`Bỏ bổ sung lần ${last}`, () => {
                tthcFiles.save(store, { ...file, boSung: file.boSung.slice(0, -1) });
                done("Đã bỏ lần bổ sung cuối.");
              }),
            ]
          : []),
        removeButton("Xoá", () => {
          tthcFiles.remove(store, id);
          done("Đã xoá hồ sơ.");
        }),
      ),
    );
  }

  function summary(all: readonly TthcFile[], special: readonly SpecialDay[]): HTMLElement[] {
    const year = Number(today().slice(0, 4));
    const periods = [...periodsOf(year + 1).slice(0, 1), ...periodsOf(year).reverse(), ...periodsOf(year - 1).reverse()];
    const result = create("div", { id: "tc-summary" });
    result.setAttribute("aria-live", "polite");
    const title = (): string => periods.find((p) => p.id === period.id)?.ten ?? "";
    const paint = (): void => {
      const report = periodReport(all, special, period.tu, period.den, today());
      if (!report) return result.replaceChildren(create("p", { className: "error", textContent: "Hãy chọn khoảng ngày, ngày đầu không sau ngày cuối." }));
      result.replaceChildren(...reportView(report, title(), today()));
    };
    const setRange = (): void => {
      setInput("tc-tu", period.tu);
      setInput("tc-den", period.den);
    };
    const range = (label: string, id: string, key: "tu" | "den"): HTMLElement =>
      field(label, { id, type: "date", value: period[key] }, (v) => {
        period[key] = v;
        period.id = periods.find((p) => p.tu === period.tu && p.den === period.den)?.id ?? CUSTOM;
        setInput("tc-ky", period.id);
        paint();
      });
    const box = [
      create("h3", { textContent: "Bảng tổng hợp theo kỳ" }),
      create(
        "div",
        { className: "rg-form" },
        choice("Kỳ báo cáo", "tc-ky", [...periods.map((p) => [p.id, p.ten] as const), [CUSTOM, "Tự chọn khoảng ngày"]], period.id, (v) => {
          period.id = v;
          const picked = periods.find((p) => p.id === v);
          if (picked) Object.assign(period, { tu: picked.tu, den: picked.den });
          setRange();
          paint();
        }),
        range("Từ ngày", "tc-tu", "tu"),
        range("Đến ngày", "tc-den", "den"),
      ),
      result,
    ];
    paint();
    return box;
  }

  function reportView(report: PeriodReport, name: string, now: string): HTMLElement[] {
    const { tong } = report;
    const span = `(Từ ngày ${vnDay(report.tu)} đến ngày ${vnDay(report.den)})`;
    return [
      create("p", { textContent: `Tiếp nhận ${received(tong)} hồ sơ: trong kỳ ${received(tong) - tong.kyTruoc}, từ kỳ trước ${tong.kyTruoc}. Đã giải quyết ${solved(tong)}: trước hạn ${tong.truocHan}, đúng hạn ${tong.dungHan}, quá hạn ${tong.quaHan}. Đang giải quyết ${pending(tong)}: trong hạn ${tong.trongHan}, quá hạn ${tong.treHan}.` }),
      ...reportNotes(report, now).map((text) => create("p", { className: "warning", textContent: text })),
      exportButtons({
        id: "tc-report",
        title: "TÌNH HÌNH, KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH",
        intro: () => [`Kỳ báo cáo: ${name === "" ? "" : `${name} `}${span}`, "Đơn vị tính: Số hồ sơ TTHC.", ...reportNotes(report, now).map((text) => `Lưu ý: ${text}`)],
        sheet: "Biểu 07a",
        fileName: `ket-qua-giai-quyet-tthc-${report.den}`,
        head: SUMMARY_HEAD,
        sizePt: 9,
        widths: [4, 14, 8, 7, 7, 7, 6, 6, 8, 5, 5, 5, 8, 5, 5],
        rows: () => summaryRows(report),
        onError: (text) => show("error", text),
      }),
    ];
  }

  function render(): void {
    show("", "");
    const special = listSpecialDays(store);
    const all = tthcFiles.list(store);
    const fields = [...new Set(all.map((f) => f.linhVuc))].sort((a, b) => a.localeCompare(b, "vi"));
    if (filter !== ALL && !fields.includes(filter)) filter = ALL;
    const shown = orderedFiles(all.filter((f) => filter === ALL || f.linhVuc === filter), special);
    const open = shown.filter((f) => f.ketQua === "dangGiai");
    const closed = shown.filter((f) => f.ketQua !== "dangGiai");
    const years = missingHolidayYears(all, special);
    body.replaceChildren(
      create("p", { className: "note", textContent: "Sổ tự đối chiếu, không thay hệ thống một cửa điện tử." }),
      create("p", { className: "note", textContent: "Không mã hoá: đừng ghi số căn cước, số tài khoản của người dân." }),
      ...(years.length > 0 ? [create("p", { className: "warning", textContent: `Chưa nhập ngày nghỉ lễ năm ${years.join(", ")} (mục Tính hạn) nên hạn tự tính có thể sai.` })] : []),
      create("div", { className: "rp-actions" }, button("Thêm hồ sơ", () => edit({ kind: "new" }, "tc-ma"), { id: "tc-add" }), button("Nhập từ Excel", () => edit({ kind: "paste" }, "tc-paste"), { id: "tc-import" })),
      ...(editing.kind === "new" ? [fileForm()] : editing.kind === "paste" ? [pasteForm()] : []),
      ...(fields.length > 1
        ? [
            create("div", { className: "rg-form" }, choice("Lĩnh vực", "tc-filter", [[ALL, `Tất cả (${all.length})`], ...fields.map((name) => [name, name] as const)], filter, (v) => {
              filter = v;
              render();
            })),
          ]
        : []),
      create("h3", { textContent: `Đang giải quyết (${open.length})` }),
      open.length === 0 ? create("p", { className: "note", textContent: all.length === 0 ? "Chưa có hồ sơ nào trong sổ." : "Không có hồ sơ nào đang giải quyết." }) : create("ul", { id: "tc-list", className: "cards" }, ...open.map((f) => card(f, special))),
      ...(closed.length > 0
        ? [
            create(
              "details",
              { open: closed.some((f) => "id" in editing && f.id === editing.id) },
              create("summary", { textContent: `Đã kết thúc (${closed.length})` }),
              ...(closed.length > MAX_DONE_SHOWN ? [create("p", { className: "note", textContent: `Hiện ${MAX_DONE_SHOWN} hồ sơ mới nhất; xem đủ trong bảng xuất ra.` })] : []),
              create("ul", { className: "cards" }, ...closed.slice(0, MAX_DONE_SHOWN).map((f) => card(f, special))),
            ),
          ]
        : []),
      ...(all.length > 0
        ? [
            ...summary(all, special),
            create("h3", { textContent: "Sổ theo dõi hồ sơ" }),
            create("p", { className: "note", textContent: `Đủ ${BOOK_HEADER.length} cột của Mẫu số 08, Thông tư 13/2026/TT-BTP. Cột địa chỉ, số điện thoại và ký nhận để trống.` }),
            exportButtons({
              id: "tc-book",
              title: "SỔ THEO DÕI HỒ SƠ",
              intro: () => [`Lĩnh vực: ${filter === ALL ? fields.join(", ") : filter}`],
              sheet: "Sổ theo dõi",
              fileName: "so-theo-doi-ho-so-tthc",
              head: BOOK_HEAD,
              sizePt: 10,
              widths: [5, 11, 15, 10, 8, 10, 9, 9, 9, 8, 6],
              rows: () => bookRows(shown, special),
              onError: (text) => show("error", text),
            }),
          ]
        : []),
    );
  }

  render();
  return { refresh: render };
}

const BOOK_HEAD = [
  [...BOOK_HEADER.slice(0, 6).map((text) => ({ text, rows: 2 })), { text: "Nhận và Trả kết quả", cols: 5 }],
  BOOK_HEADER.slice(6).map((text) => ({ text })),
  BOOK_HEADER.map((_, i) => ({ text: String(i + 1) })),
];
