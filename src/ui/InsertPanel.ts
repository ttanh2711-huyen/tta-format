import { appendAppendix, appendixNumberNote, appendToEnd, countAppendices, countAppendicesByLabel, insertAtSelection, insertTextAtSelection, insertStyledAtCursor, isInsertExtrasSupported } from "../office/insertExtras";
import { applyPageNumbers, isAppendixNumberingSupported } from "../office/pageNumber";
import { appendixNumberingXml, buildAppendix } from "../ooxml/appendix";
import { writeFirstPageMark } from "../office/firstPageMark";
import { buildUrgencyMark } from "../ooxml/urgencyMark";
import { buildCirculationMark, CIRCULATION_NOTES, buildContactInfo, buildDraftNote, buildNoPublicNote, buildPartyAppendix, NO_PUBLIC_NOTE, partyAppendixNumberingXml } from "../standards/hd05/extras";
import type { StyleSpec } from "../ooxml/styleSpecs";
import { toStyleDefinitionsXml } from "../ooxml/styleXml";
import { headingText, buildOutlineXml, buildTableXml, MAX_TASK_ROWS, OUTLINES, TASK_HEADERS, taskTable } from "../templates/khungNoiDung";
import { NOTICE_OUTLINE } from "../templates/hopHanh";
import { toPageSetupSettings, type FormatValues } from "../settings/formatOptions";
import type { StandardProfile } from "../standards/types";

export interface InsertPanelDeps {
  currentStandard: () => StandardProfile;
  values: () => FormatValues;
  styleSpecs: () => StyleSpec[];
}

function create<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Array<Node | string>): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const ALL_OUTLINES = [...OUTLINES, NOTICE_OUTLINE];

const NAME_UPPER = (text: string): string => text.replace(/\s+/g, " ").trim().toUpperCase();

/**
 * Bảng "Chèn dấu khẩn, phụ lục và thành phần bổ sung" (T21, TD8): khung dấu chỉ mức độ khẩn tại con trỏ, trang phụ lục ở
 * cuối tài liệu và, với chuẩn Đảng, chỉ dẫn phạm vi lưu hành, chỉ dẫn dự thảo, dòng không phổ biến và thông tin liên hệ.
 */
export function mountInsertPanel(container: HTMLElement, deps: InsertPanelDeps): { refresh: () => void } {
  let markIndex = 0;
  const state = { outline: "to-trinh", taskRows: "5", appendixTitle: "", appendixRef: "", appendixWide: false, appendixPages: true, circulation: "", draft: "Dự thảo lần 1", contact: "" };
  const body = create("div");
  const message = create("p", { id: "ip-message" });
  message.setAttribute("role", "status");
  container.append(create("h2", { textContent: "Chèn khung nội dung, dấu khẩn, phụ lục" }), body, message);

  function show(kind: "ok" | "warning" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  async function run(action: () => Promise<{ verified: boolean; note: string }>): Promise<void> {
    try {
      const result = await action();
      show(result.verified ? "ok" : "warning", result.note);
    } catch (error) {
      show("error", `Không chèn được: ${errorText(error)}`);
    }
  }

  const button = (id: string, text: string, onClick: () => void): HTMLButtonElement => {
    const element = create("button", { type: "button", id, textContent: text });
    element.addEventListener("click", onClick);
    return element;
  };
  const input = (id: string, placeholder: string, value: string, onInput: (v: string) => void): HTMLInputElement => {
    const element = create("input", { type: "text", id, value, placeholder });
    element.addEventListener("input", () => onInput(element.value));
    return element;
  };

  function sizeOf(profile: StandardProfile, elementId: string, fallback: number): number {
    const range = profile.elements[elementId]?.sizePt;
    return range ? range.min : fallback;
  }

  /** Khung nội dung và bảng phân công nhiệm vụ, chèn vào văn bản đang soạn. */
  function renderOutline(profile: StandardProfile, target: HTMLElement): void {
    const prefix = profile.styles.prefix;
    const select = create("select", { id: "ip-outline" });
    select.setAttribute("aria-label", "Loại khung nội dung");
    ALL_OUTLINES.forEach((outline) => select.append(create("option", { value: outline.id, textContent: outline.label })));
    select.value = state.outline;
    select.addEventListener("change", () => (state.outline = select.value));
    const rows = create("input", { type: "number", id: "ip-task-rows", min: "1", max: String(MAX_TASK_ROWS), value: state.taskRows });
    rows.addEventListener("input", () => (state.taskRows = rows.value));
    const styles = (): string => toStyleDefinitionsXml(deps.styleSpecs().filter((spec) => [`${prefix}NoiDung`, `${prefix}BangDuLieu`].includes(spec.name)));
    target.append(
      create("p", { className: "note", textContent: 'Đặt con trỏ ở một dòng trống. Chỗ phải điền ghi "[…]" và được báo khi kiểm tra cho tới khi điền xong. Bố cục là cách trình bày nội dung bạn đang dùng, không phải mẫu bắt buộc của quy định thể thức.' }),
      create("div", {}, select, " ", button("ip-insert-outline", "Chèn khung nội dung", () => {
        const outline = ALL_OUTLINES.find((item) => item.id === select.value);
        if (!outline) return;
        const spacing = deps.styleSpecs().find((spec) => spec.name === `${prefix}NoiDung`)?.paragraph.lineSpacing;
        const first = outline.lines.find((line) => "heading" in line);
        void run(() => insertStyledAtCursor(buildOutlineXml(outline, { stylePrefix: prefix, exactPt: spacing?.kind === "exactly" ? spacing.pt : undefined }), styles(), first && "heading" in first ? headingText(first.heading, prefix) : ""));
      })),
      create("label", {}, "Số nhiệm vụ trong bảng phân công ", rows),
      create("div", {}, button("ip-insert-tasks", "Chèn bảng phân công nhiệm vụ", () => void run(() => insertStyledAtCursor(`${buildTableXml(taskTable(Number(state.taskRows)), prefix)}<w:p/>`, styles(), TASK_HEADERS[5])))),
    );
  }

  function renderUrgency(profile: StandardProfile, target: HTMLElement): void {
    const marks = profile.urgencyMarks;
    const sizeRange = profile.elements.dauKhan?.sizePt;
    const select = create("select", { id: "ip-mark" });
    marks.forEach((mark, index) => select.append(create("option", { value: String(index), textContent: mark.widthMm ? `${mark.text} (${mark.widthMm} × ${mark.heightMm} mm)` : mark.text })));
    select.value = String(Math.min(markIndex, marks.length - 1));
    select.addEventListener("change", () => {
      markIndex = Number(select.value);
    });
    const insertMark = button("ip-insert-mark", "Chèn khung tại con trỏ", () => {
      const mark = marks[Number(select.value)];
      if (!mark) return;
      const size = typeof deps.values().fontSize === "number" ? (deps.values().fontSize as number) : (sizeRange?.max ?? 14);
      const clamped = sizeRange ? Math.min(sizeRange.max, Math.max(sizeRange.min, size)) : size;
      void run(() => insertAtSelection(buildUrgencyMark({ text: mark.text, widthMm: mark.widthMm, heightMm: mark.heightMm, sizePt: clamped }), mark.text));
    });
    target.append(
      create("p", { className: "note", textContent: "Đặt con trỏ dưới số và ký hiệu (công văn: dưới trích yếu) rồi chèn khung chữ nhật viền đơn, chữ in hoa đậm." }),
      create("div", {}, select, " ", insertMark),
    );
  }

  function renderAppendix(profile: StandardProfile, target: HTMLElement): void {
    const prefix = profile.styles.prefix;
    const styled = Boolean(profile.elements.phuLucSo);
    const pageNumber = (): { sizePt: number; hideFirst: boolean } => {
      const values = deps.values();
      return { sizePt: typeof values.pageNumberSize === "number" ? values.pageNumberSize : 14, hideFirst: values.pageNumberHideFirst !== false };
    };
    const extra = () => ({ landscape: state.appendixWide, page: toPageSetupSettings(deps.values()), ...(state.appendixPages ? { pageNumber: pageNumber() } : {}) });
    const insertAppendix = button("ip-insert-appendix", "Chèn phụ lục ở cuối tài liệu", () => {
      const title = state.appendixTitle;
      const reference = state.appendixRef;
      void run(() =>
        appendAppendix(
          styled
            ? {
                count: () => countAppendices(`${prefix}PhuLucSo`),
                matches: (p) => p.style === `${prefix}PhuLucTieuDe` && p.text.trim() === NAME_UPPER(title),
                ...extra(),
                build: (number, afterSectionBreak) => ({ bodyXml: buildAppendix({ title, reference, number, stylePrefix: prefix, afterSectionBreak }), numberingXml: appendixNumberingXml(number) }),
              }
            : {
                count: countAppendicesByLabel,
                matches: (p) => p.text.trim() === NAME_UPPER(title),
                ...extra(),
                build: (number, afterSectionBreak) => ({ bodyXml: buildPartyAppendix({ title, reference, number, afterSectionBreak, sizePt: typeof deps.values().fontSize === "number" ? (deps.values().fontSize as number) : 14 }), numberingXml: partyAppendixNumberingXml(number) }),
              },
        ),
      );
    });
    const wide = create("select", { id: "ip-appendix-paper" }, create("option", { value: "doc", textContent: "Trang dọc" }), create("option", { value: "ngang", textContent: "Trang ngang (bảng, biểu nhiều cột)" }));
    wide.setAttribute("aria-label", "Hướng giấy của phụ lục");
    wide.value = state.appendixWide ? "ngang" : "doc";
    const wideNote = create("p", { className: "note", id: "ip-appendix-wide-note", hidden: !styled || !state.appendixWide, textContent: "Nghị định 30 không nêu rõ phụ lục trang ngang (Mục I.2 chỉ nói bảng, biểu không làm thành phụ lục riêng). Chỉ chọn khi bảng quá rộng." });
    wide.addEventListener("change", () => {
      state.appendixWide = wide.value === "ngang";
      wideNote.hidden = !styled || !state.appendixWide;
    });
    const canNumber = isAppendixNumberingSupported();
    const pages = create("input", { type: "checkbox", id: "ip-appendix-pages", checked: state.appendixPages && canNumber, disabled: !canNumber });
    pages.addEventListener("change", () => (state.appendixPages = pages.checked));
    const numberAll = button("ip-appendix-number", "Đánh số trang phụ lục đang có", () => {
      void run(async () => {
        const result = await applyPageNumbers(pageNumber(), { markAppendices: true });
        return result.problems.length === 0 ? { verified: true, note: appendixNumberNote(result.appendices) } : { verified: false, note: `Chưa đánh được số trang riêng: ${result.problems.join("; ")}.` };
      });
    });
    numberAll.disabled = !canNumber;
    target.append(
      create("p", { className: "note", textContent: `Phụ lục bắt đầu trang mới, nhãn "Phụ lục ${styled ? "I, II" : "1, 2"}..." tự đánh số nối tiếp các phụ lục đã có.` + (styled ? "" : " Văn bản Đảng ghi số phụ lục bằng chữ số Ả-rập khi có từ hai phụ lục; chỉ có một phụ lục thì xoá số.") }),
      create("div", {}, input("ip-appendix-title", "Tên phụ lục, ví dụ Danh sách đại biểu", state.appendixTitle, (v) => (state.appendixTitle = v))),
      create("div", {}, input("ip-appendix-ref", "Chỉ dẫn, ví dụ Kèm theo Công văn số ... ngày ...", state.appendixRef, (v) => (state.appendixRef = v))),
      create("div", {}, wide),
      wideNote,
      create("label", {}, pages, " Số trang của mỗi phụ lục bắt đầu lại từ 1"),
      create("div", {}, insertAppendix),
      create("p", { className: "note", textContent: "Phụ lục đã gõ sẵn: mỗi phụ lục ở trang mới, có dòng riêng ghi \"Phụ lục\" kèm số thứ tự. Thêm, xoá phụ lục thì bấm lại nút này." }),
      create("div", {}, numberAll),
    );
  }

  function renderPartyExtras(profile: StandardProfile, target: HTMLElement): void {
    const circulationSize = sizeOf(profile, "phamViLuuHanh", 12);
    const draftSize = sizeOf(profile, "duThao", 14);
    const contactSize = sizeOf(profile, "thongTinLienHe", 10);
    const contact = create("textarea", { id: "ip-contact", rows: 3, value: state.contact, placeholder: "Thông tin liên hệ, mỗi dòng một mục (địa chỉ, điện thoại, thư điện tử)" });
    contact.addEventListener("input", () => (state.contact = contact.value));
    const circulation = input("ip-circulation", "Phạm vi lưu hành, ví dụ XEM XONG TRẢ LẠI", state.circulation, (v) => (state.circulation = v));
    circulation.setAttribute("list", "ip-circulation-list");
    const notes = create("datalist", { id: "ip-circulation-list" }, ...CIRCULATION_NOTES.map((note) => create("option", { value: note })));
    target.append(
      create("h3", { textContent: "Thành phần bổ sung" }),
      create("p", { className: "note", textContent: `Chỉ dẫn phạm vi lưu hành (${circulationSize} pt in hoa đậm, góc phải trang đầu, cách mép trên 10 mm), chỉ dẫn dự thảo (${draftSize} pt nghiêng, dưới số và ký hiệu), thông tin liên hệ (${contactSize} pt, trang cuối). Đặt con trỏ đúng chỗ trước khi chèn tại con trỏ.` }),
      notes,
      create("div", {}, circulation, " ", button("ip-circulation-first", "Ghi ở góc phải trang đầu", () => void run(() => writeFirstPageMark(state.circulation, circulationSize))), " ", button("ip-insert-circulation", "Chèn khung tại con trỏ", () => void run(() => insertAtSelection(buildCirculationMark(state.circulation, circulationSize), NAME_UPPER(state.circulation))))),
      create("div", {}, input("ip-draft", "Chỉ dẫn dự thảo", state.draft, (v) => (state.draft = v)), " ", button("ip-insert-draft", "Chèn tại con trỏ", () => void run(() => insertTextAtSelection(buildDraftNote(state.draft, draftSize), state.draft.trim())))),
      create("div", {}, button("ip-insert-nopublic", "Chèn dòng không phổ biến ở cuối", () => void run(() => appendToEnd(buildNoPublicNote(circulationSize), NO_PUBLIC_NOTE)))),
      create("div", {}, contact),
      button("ip-insert-contact", "Chèn thông tin liên hệ ở cuối", () => {
        const lines = state.contact.split(/\r?\n/);
        void run(() => appendToEnd(buildContactInfo(lines, contactSize), lines.find((line) => line.trim() !== "")?.trim() ?? ""));
      }),
    );
  }

  /** Mỗi việc nằm trong một nhóm xổ ra (T25). */
  function section(key: string, title: string, fill: (target: HTMLElement) => void, open = false): HTMLElement {
    const target = create("div");
    fill(target);
    return create("details", { id: `ip-group-${key}`, open }, create("summary", { textContent: title }), target);
  }

  function render(): void {
    const profile = deps.currentStandard();
    body.replaceChildren();
    body.append(
      section("khung", "Khung nội dung, bảng phân công", (target) => renderOutline(profile, target), true),
      section("khan", "Dấu chỉ mức độ khẩn", (target) => renderUrgency(profile, target)),
      section("phu-luc", "Trang phụ lục", (target) => renderAppendix(profile, target)),
    );
    if (profile.elements.thongTinLienHe) body.append(section("bo-sung", "Thành phần bổ sung (phạm vi lưu hành, dự thảo, thông tin liên hệ)", (target) => renderPartyExtras(profile, target)));
  }

  if (!isInsertExtrasSupported()) {
    body.append(create("p", { className: "error", textContent: "Chèn dấu và phụ lục cần Microsoft 365 bản có WordApi 1.3 trở lên." }));
  } else {
    render();
  }
  return { refresh: () => (isInsertExtrasSupported() ? (show("", ""), render()) : undefined) };
}
