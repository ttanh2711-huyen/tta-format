import { insertFooterBlock } from "../office/insertFooter";
import { isInsertHeaderSupported } from "../office/insertHeader";
import { lowerNguoiSoan } from "../office/nguoiSoan";
import { buildPartyFooterBlock, partyFooterFromOptions, validatePartyFooter, type PartyFooterInput } from "../standards/hd05/footerBlock";
import { MAX_POSITION_LINES, buildFooterBlock, findAcademicTitle, footerInputFromOptions, validateFooterInput, type FooterBlockInput } from "../ooxml/footerBlock";
import type { FormatValues } from "../settings/formatOptions";
import { loadNguoiSoan, saveNguoiSoan } from "../settings/nguoiSoan";
import type { AgencyProfile } from "../settings/profile";
import type { KeyValueStore } from "../settings/storage";
import { assumeFooter } from "../templates/assumptions";
import { recipientPicker } from "./RecipientPicker";
import { authorityAdvice, positionAdvice } from "../standards/hd05/quyCach";
import type { StandardProfile } from "../standards/types";

export interface FooterFormDeps {
  currentStandard: () => StandardProfile;
  values: () => FormatValues;
  store: KeyValueStore;
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

function button(text: string, onClick: () => void, props: Partial<HTMLButtonElement> = {}): HTMLButtonElement {
  const element = create("button", { type: "button", textContent: text, ...props });
  element.addEventListener("click", onClick);
  return element;
}

/** Form "Khối cuối văn bản" (T10): nơi nhận, quyền hạn, chức vụ, họ tên; chèn bảng ở cuối tài liệu. */
export type FooterCollect =
  | { ok: true; kind: "quocHieu"; input: FooterBlockInput; academicTitle: string | null; assumed: string[] }
  | { ok: true; kind: "dang"; input: PartyFooterInput; academicTitle: string | null; assumed: string[] }
  | { ok: false; error: string };

export function mountFooterForm(container: HTMLElement, deps: FooterFormDeps): { refresh: () => void; collect: (options?: { assumeDefaults?: boolean }) => FooterCollect; applyAgency: (agency: AgencyProfile) => void } {
  let recipients = "Như trên";
  let luu = "VT";
  let nguoiSoan = loadNguoiSoan(deps.store);
  let authority = "";
  let positionLines = [""];
  let secondTitle = "";
  let signerName = "";
  let confirmTitle: string | null = null;
  let drafter = "";
  let withConfirmation = false;
  let confirmation = "";

  const body = create("div");
  const message = create("p", { id: "ff-message" });
  message.setAttribute("role", "status");
  container.append(create("h2", { textContent: "Khối cuối văn bản" }), body, message);

  function show(kind: "ok" | "warning" | "error" | "", text: string): void {
    message.className = kind;
    message.textContent = text;
  }

  /** Đọc và kiểm tra các ô đang nhập; dùng chung cho nút "Chèn khối cuối" và trình tạo công văn. */
  function collect(options: { assumeDefaults?: boolean } = {}): FooterCollect {
    const profile = deps.currentStandard();
    const { draft, assumed } = assumeFooter({ recipients, positionLines, signerName }, options.assumeDefaults === true);
    const academicTitle = findAcademicTitle(draft.signerName);
    if (profile.headerKind === "dang") {
      const party = partyFooterFromOptions(profile, deps.values(), {
        recipients: draft.recipients.split(/\r?\n/),
        luu,
        nguoiSoan,
        drafter,
        authority,
        positionLines: draft.positionLines,
        secondTitle,
        signerName: draft.signerName,
        confirmation: withConfirmation ? confirmation : "",
      });
      const partyProblems = validatePartyFooter(party);
      return partyProblems.length > 0 ? { ok: false, error: partyProblems.join(" ") } : { ok: true, kind: "dang", input: party, academicTitle, assumed };
    }
    const input = footerInputFromOptions(profile, deps.values(), { recipients: draft.recipients.split(/\r?\n/), luu, nguoiSoan, authority, positionLines: draft.positionLines, secondTitle, signerName: draft.signerName });
    const problems = validateFooterInput(input);
    return problems.length > 0 ? { ok: false, error: problems.join(" ") } : { ok: true, kind: "quocHieu", input, academicTitle, assumed };
  }

  async function insert(force: boolean): Promise<void> {
    const collected = collect();
    if (!collected.ok) {
      show("error", collected.error);
      return;
    }
    const xml = collected.kind === "dang" ? buildPartyFooterBlock(collected.input) : buildFooterBlock(collected.input);
    if (!force && collected.academicTitle) {
      confirmTitle = collected.academicTitle;
      render();
      return;
    }
    confirmTitle = null;
    try {
      const result = await insertFooterBlock(xml, signerName.trim());
      render();
      show(result.verified ? "ok" : "warning", result.verified ? "Đã chèn khối cuối văn bản ở cuối tài liệu." : "Đã chèn nhưng đọc lại không thấy họ tên người ký trong bảng cuối; hãy kiểm tra tài liệu.");
    } catch (error) {
      show("error", `Không chèn được khối cuối: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Hạ chữ viết tắt người soạn ở dòng Lưu có sẵn trong văn bản đang mở. */
  async function lower(): Promise<void> {
    const name = nguoiSoan.trim();
    if (name === "") return show("error", "Hãy nhập chữ viết tắt người soạn, ví dụ TTA.");
    try {
      const { lines, changed } = await lowerNguoiSoan(name);
      if (changed > 0) show("ok", `Đã hạ chữ "${name}" ở dòng Lưu. Hoàn tác bằng Ctrl+Z.`);
      else show("warning", lines === 0 ? "Không thấy dòng \"Lưu: ...\" trong văn bản." : `Dòng Lưu không có chữ "${name}" ở cuối; hãy gõ thêm rồi bấm lại.`);
    } catch (error) {
      show("error", `Không hạ được chữ: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function text(id: string, placeholder: string, value: string, onInput: (v: string) => void): HTMLInputElement {
    const input = create("input", { type: "text", id, value, placeholder });
    input.addEventListener("input", () => onInput(input.value));
    return input;
  }

  function authoritySection(profile: StandardProfile): HTMLElement {
    const section = create("fieldset", {}, create("legend", { textContent: "Quyền hạn ký" }));
    const choices = [{ abbr: "", meaning: "ký trực tiếp" }, ...profile.signAuthority];
    for (const choice of choices) {
      const radio = create("input", { type: "radio", name: "ff-authority", id: `ff-authority-${choice.abbr || "none"}`, value: choice.abbr, checked: authority === choice.abbr });
      radio.addEventListener("change", () => {
        authority = choice.abbr;
        refreshHint();
      });
      const label = create("label", { title: choice.meaning }, radio, ` ${choice.abbr || "Không"}`);
      label.style.marginRight = "8px";
      section.append(label);
    }
    return section;
  }

  /** Nhóm xổ ra (T25); trạng thái mở giữ lại qua các lần dựng lại. */
  const openGroups = new Set<string>(["nhan", "ky"]);
  function group(key: string, title: string, ...children: HTMLElement[]): HTMLElement {
    const details = create("details", { open: openGroups.has(key), id: `ff-group-${key}` }, create("summary", { textContent: title }), ...children);
    details.addEventListener("toggle", () => {
      if (details.open) openGroups.add(key);
      else openGroups.delete(key);
    });
    return details;
  }

  function render(): void {
    const profile = deps.currentStandard();
    body.replaceChildren();
    const party = profile.headerKind === "dang";
    const signer = create("div");
    const list = create("textarea", { id: "ff-recipients", rows: 3, value: recipients, placeholder: "Nơi nhận, mỗi nơi một dòng" });
    list.addEventListener("input", () => {
      recipients = list.value;
    });
    body.append(
      create("p", { className: "note", textContent: party ? "Chèn bảng nơi nhận (gạch chân) và chữ ký (chức vụ không đậm) ở cuối tài liệu. Add-in tự thêm gạch đầu dòng, dấu ; và dấu . cuối mục." : "Chèn bảng nơi nhận và chữ ký ở cuối tài liệu. Add-in tự thêm gạch đầu dòng, dấu ; và dấu . cuối mục." }),
      group("nhan", "Nơi nhận", create("div", {}, list), recipientPicker(deps.store, profile, list), create("div", {}, "Lưu: ", text("ff-luu", "VT, ...", luu, (v) => (luu = v))),
        create("div", {}, "Người soạn: ", text("ff-nguoi-soan", "Chữ viết tắt, ví dụ TTA", nguoiSoan, (v) => {
          nguoiSoan = v;
          saveNguoiSoan(deps.store, v);
        })),
        create("p", { className: "note", textContent: "Chữ viết tắt người soạn được hạ xuống dưới, nhỏ hơn, ở cuối dòng Lưu. Add-in nhớ cho lần sau; để trống nếu không dùng." }),
        button("Hạ chữ này ở văn bản đang mở", () => void lower(), { id: "ff-ha-chu" })),
      group("ky", "Người ký", signer),
    );
    signer.append(authoritySection(profile));
    if (party) signer.append(create("p", { className: "note", textContent: "T/M: thay mặt cấp uỷ, uỷ ban kiểm tra, hội đồng, kể cả khi phó bí thư ký (dòng 1 ghi tên tập thể, dòng 2 ghi chức vụ). K/T: cấp phó ký ở ban, văn phòng theo chế độ thủ trưởng. T/L: được ban thường vụ hoặc thủ trưởng uỷ quyền." }));
    positionLines.forEach((line, index) => {
      signer.append(create("div", {}, text(`ff-position-${index}`, `Chức vụ, dòng ${index + 1}`, line, (v) => (positionLines[index] = v))));
    });
    signer.append(
      button("Thêm dòng chức vụ", () => {
        if (positionLines.length < MAX_POSITION_LINES) positionLines = [...positionLines, ""];
        render();
      }, { id: "ff-add-position", disabled: positionLines.length >= MAX_POSITION_LINES }),
      button("Bớt dòng chức vụ", () => {
        if (positionLines.length > 1) positionLines = positionLines.slice(0, -1);
        render();
      }, { id: "ff-remove-position", disabled: positionLines.length <= 1 }),
      create("div", { id: "ff-hint" }),
      create("div", {}, text("ff-second-title", "Chức danh thứ hai, dưới chữ ký (nếu có, ví dụ Thủ tướng)", secondTitle, (v) => (secondTitle = v))),
      create("div", {}, text("ff-name", "Họ và tên người ký (không ghi học hàm, học vị)", signerName, (v) => (signerName = v))),
    );
    if (party) {
      const toggle = create("input", { type: "checkbox", id: "ff-with-confirm", checked: withConfirmation });
      toggle.addEventListener("change", () => {
        withConfirmation = toggle.checked;
        render();
      });
      signer.append(
        create("div", {}, text("ff-drafter", "Ký hiệu người soạn, số bản phát hành (nếu có)", drafter, (v) => (drafter = v))),
        create("div", {}, create("label", {}, toggle, " Có dòng xác nhận chữ ký")),
      );
      if (withConfirmation) signer.append(create("div", {}, text("ff-confirmation", "Họ tên, chức vụ người được xác nhận", confirmation, (v) => (confirmation = v))));
    }
    // Nâng cao (T26): trình tạo văn bản đã dựng trọn khối cuối; nút này chỉ để chèn riêng khối cuối vào tài liệu có sẵn.
    const advanced: HTMLElement[] = [create("p", { className: "note", textContent: "Chèn riêng khối cuối vào cuối tài liệu đang mở, không tạo cả văn bản. Thường dùng \"Tạo văn bản mới\" ở trên." })];
    if (confirmTitle !== null) {
      const box = create("div", { className: "ff-box", id: "ff-confirm" });
      box.setAttribute("role", "alert");
      box.append(
        create("p", { textContent: `Họ tên có "${confirmTitle}". Theo quy định, chữ ký chỉ ghi họ và tên, không ghi học hàm, học vị.` }),
        button("Vẫn chèn", () => void insert(true)),
        button("Sửa lại", () => {
          confirmTitle = null;
          render();
        }),
      );
      advanced.push(box);
    }
    const insertButton = button("Chèn khối cuối", () => void insert(false), { id: "ff-insert" });
    if (!isInsertHeaderSupported()) {
      insertButton.disabled = true;
      show("error", "Chèn khối cuối cần Microsoft 365 bản có WordApi 1.3 trở lên.");
    }
    advanced.push(insertButton);
    if (confirmTitle !== null) openGroups.add("nang-cao");
    body.append(group("nang-cao", "Nâng cao: chèn riêng khối cuối", ...advanced));
    refreshHint();
  }

  /** Nhắc quyền hạn, chức vụ của văn bản Đảng ngay khi nhập (phó bí thư không ký K/T, chức vụ không kèm tên cấp uỷ). */
  function refreshHint(): void {
    const target = body.querySelector<HTMLElement>("#ff-hint");
    if (!target || deps.currentStandard().headerKind !== "dang") return;
    const positions = positionLines.map((line) => line.trim()).filter((line) => line !== "");
    const first = `${authority} ${positions[0] ?? ""}`.trim();
    const advice = positions.length === 0 ? undefined : (authorityAdvice(first) ?? positions.slice(0, authority === "" ? 1 : 2).map((line) => positionAdvice(line)).find((a) => a !== undefined));
    target.className = advice ? "warning" : "";
    target.textContent = advice?.message ?? "";
  }
  body.addEventListener("input", refreshHint);

  render();
  return {
    refresh: () => {
      show("", "");
      render();
    },
    collect,
    applyAgency: (agency) => {
      positionLines = agency.positionLines.length > 0 ? [...agency.positionLines] : [""];
      if (agency.signerName !== "") signerName = agency.signerName;
      show("", "");
      render();
    },
  };
}
