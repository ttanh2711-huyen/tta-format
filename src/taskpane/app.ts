import { insertSampleParagraph } from "../office/insertSample";
import { isDocumentStandardSupported, readDocumentSnapshot, writeDocumentNoAsk, writeDocumentStandard } from "../office/documentStandard";
import { browserStore } from "../settings/storage";
import { listOldNames } from "../settings/tenCu";
import { toneChoice } from "../settings/toneStyle";
import { listBases } from "../settings/canCu";
import type { RuleOptions } from "../checker/ruleSets";
import { STANDARDS } from "../standards";
import { isoDay } from "../settings/ngay";
import { foldYearCounters } from "../settings/soVanBan";
import { watchControls } from "../ui/a11y";
import { appVersion, mountEnvironmentPanel } from "../ui/EnvironmentPanel";
import { mountFixAllButton } from "../ui/FixAllButton";
import { mountTemplateMaker } from "../ui/TemplateMaker";
import { mountFooterForm } from "../ui/FooterForm";
import { mountFormatPanel } from "../ui/FormatPanel";
import { mountHeaderForm } from "../ui/HeaderForm";
import { mountHeaderRebuild } from "../ui/HeaderRebuild";
import { mountInsertPanel } from "../ui/InsertPanel";
import { mountNewDocWizard } from "../ui/NewDocWizard";
import { mountBasisLibrary } from "../ui/BasisLibrary";
import { mountDueBanner } from "../ui/DueBanner";
import { mountReviewSheet, type ReviewSheetDeps } from "../ui/ReviewSheetPanel";
import { mountComparePanel, type ComparePanelDeps } from "../ui/ComparePanel";
import { mountCleanupPanel } from "../ui/CleanupPanel";
import { mountTocPanel } from "../ui/TocPanel";
import { mountFitPagePanel } from "../ui/FitPagePanel";
import { mountOldNamesPanel } from "../ui/OldNamesPanel";
import { mountPageSetupPanel } from "../ui/PageSetupPanel";
import { watchBusy } from "../ui/busy";
import { watchNotes } from "../ui/foldNotes";
import { mountFeatureSearch } from "../ui/FeatureSearch";
import { mountOverview } from "../ui/Overview";
import type { Feature } from "../ui/overviewData";
import { mountNavDrawer } from "../ui/NavDrawer";
import { mountPageSpec } from "../ui/PageSpec";
import { mountQuickActions, type QuickGroup } from "../ui/QuickActions";
import { mountQuickOptions } from "../ui/QuickOptions";
import { mountReportPanel, type ReportPanelDeps } from "../ui/ReportPanel";
import { mountDossierPanel } from "../ui/DossierPanel";
import { mountHangLoatPanel, type HangLoatDeps } from "../ui/HangLoatPanel";
import { mountMeetingPanel } from "../ui/MeetingPanel";
import { mountTaskPanel, type TaskPanelDeps } from "../ui/TaskPanel";
import { mountTthcPanel } from "../ui/TthcPanel";
import { mountIsoListPanel } from "../ui/IsoListPanel";
import { mountIsoPanel } from "../ui/IsoPanel";
import { mountTongHopPanel } from "../ui/TongHopPanel";
import { mountWorkdayPanel } from "../ui/WorkdayPanel";
import { mountRegisterPanel } from "../ui/RegisterPanel";
import { mountSettingsPanel } from "../ui/SettingsPanel";
import { addEntry, entryFromDocument } from "../settings/soDangKy";
import { slideFrom, slideIn } from "../ui/slide";
import { mountStandardSwitcher } from "../ui/StandardSwitcher";
import { mountTabs, tabButtonId } from "../ui/Tabs";
import { loadActiveSection, loadActiveTab, saveActiveSection, saveActiveTab } from "../ui/tabsLogic";

/** Biểu tượng của các tab trên thanh bên (nét vẽ SVG, khung 24×24). */
const ICONS = {
  home: ["M13 2 4 14h7l-1 8 9-12h-7z"],
  selection: ["M4 7V4h3", "M17 4h3v3", "M20 17v3h-3", "M7 20H4v-3", "M8 10h8", "M8 14h5"],
  sparkle: ["M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"],
  page: ["M6 3h12v18H6z", "M9 7h6v10H9z"],
  pageNumber: ["M6 3h12v18H6z", "M10 7h4"],
  styles: ["M5 19 10 5l5 14", "M7.5 13h5", "M17 13h3", "M17 19h3"],
  template: ["M4 4h16v16H4z", "M4 9h16", "M10 9v11"],
  list: ["M9 6h11", "M9 12h11", "M9 18h11", "m3 6 1 1 2-2", "m3 12 1 1 2-2", "m3 18 1 1 2-2"],
  compose: ["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "M14 3v5h5", "M12 11v6", "M9 14h6"],
  blocks: ["M4 4h16v6H4z", "M4 14h7v6H4z", "M15 14h5v6h-5z"],
  format: ["M4 6h16", "M4 10h16", "M4 14h16", "M4 18h10"],
  check: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", "m8 12 3 3 5-6"],
  track: ["M4 5h16v16H4z", "M4 10h16", "M8 3v4", "M16 3v4", "m9 15 2 2 4-4"],
  agency: ["M4 21V8l8-5 8 5v13", "M9 21v-6h6v6", "M3 21h18"],
} as const;

interface Section {
  id: string;
  label: string;
  content: HTMLElement;
}

interface RibbonTab {
  id: string;
  label: string;
  icon: readonly string[];
  sections: Section[];
}

/**
 * Giao diện sáng hay tối theo giao diện của Office (màu nền thân Office), không có thì theo Windows; không có công tắc
 * riêng trong add-in. CSS đọc `data-theme` trên thẻ gốc.
 */
function applyTheme(): void {
  const hex = (globalThis as { Office?: typeof Office }).Office?.context?.officeTheme?.bodyBackgroundColor;
  const rgb = hex && /^#?[0-9a-f]{6}$/i.test(hex) ? [0, 2, 4].map((i) => parseInt(hex.replace("#", "").slice(i, i + 2), 16) / 255) : null;
  const dark = rgb ? 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] < 0.35 : window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function setStatus(message: string): void {
  const status = document.getElementById("status");
  if (!status) return;
  status.textContent = message;
  // Không có gì đáng báo ("Sẵn sàng.") thì ẩn cả thanh để nhường chỗ.
  if (status.parentElement) status.parentElement.hidden = message === "" || message === "Sẵn sàng.";
}

async function onInsertSample(): Promise<void> {
  try {
    await Word.run(async (context) => {
      insertSampleParagraph(context.document.body);
      await context.sync();
    });
    setStatus("Đã chèn đoạn văn bản thử nghiệm vào cuối tài liệu.");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    setStatus(`Không chèn được văn bản: ${reason}`);
  }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.id = id;
  Object.assign(node, props);
  return node;
}

function need(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Thiếu vùng hiển thị "${id}" trong trang.`);
  return found;
}

/**
 * Dựng toàn bộ giao diện TTA-Format: chuẩn văn bản (Nghị định 30 hay Hướng dẫn 05) chọn bằng nút gạt ở đầu trang; bảy
 * tab trên thanh bên (Nhanh, Soạn, Khối, Định dạng, Kiểm tra, Theo dõi, Cơ quan), mỗi tab có các mục con, mỗi lần hiện một mục; tab
 * Nhanh gom các việc hay làm, mỗi việc một lần bấm.
 */
export function mountApp(options: { check?: ReportPanelDeps["check"]; review?: ReviewSheetDeps["review"]; readOpen?: ComparePanelDeps["readOpen"]; readParts?: HangLoatDeps["readParts"]; readDoc?: TaskPanelDeps["readDoc"] } = {}): void {
  const store = browserStore(() => setStatus("Word không lưu được dữ liệu trên máy (bộ nhớ đầy hoặc bị chặn). Dữ liệu vừa nhập sẽ mất khi đóng bảng: hãy xuất cấu hình ở tab Cơ quan để sao lưu, rồi xoá bớt đợt tổng hợp cũ."));
  // Bản trước đếm số văn bản Đảng theo năm; gộp vào nhiệm kỳ hiện tại trước khi các bảng đọc sổ.
  for (const standard of STANDARDS) foldYearCounters(store, standard, isoDay(new Date()));
  applyTheme();
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  const noticeEl = need("notice");
  need("app-version").textContent = `v${appVersion()}`;

  // Vùng nội dung của từng bảng (giữ mã cũ để CSS và test tìm được).
  const wizardEl = element("div", "new-doc");
  const headerEl = element("div", "header-form");
  const footerEl = element("div", "footer-form");
  const quickEl = element("div", "quick-options");
  const pageEl = element("div", "page-setup-panel");
  const formatEl = element("div", "format-panel");
  const extrasEl = element("div", "insert-extras");
  const reportEl = element("div", "report");
  const fixAllEl = element("div", "fix-all");
  const basisEl = element("div", "basis-library");
  const sheetEl = element("div", "review-sheet");
  const compareEl = element("div", "compare-panel");
  const oldNamesEl = element("div", "old-names");
  const cleanupEl = element("div", "cleanup");
  const tocEl = element("div", "toc");
  const fitEl = element("div", "fit");
  const isoEl = element("div", "iso-panel");
  const templateEl = element("div", "template-maker");
  const rebuildEl = element("div", "header-rebuild");
  const settingsEl = element("div", "settings-panel");
  const registerEl = element("div", "register-panel");
  const batchEl = element("div", "hang-loat");
  const meetingEl = element("div", "meeting-panel");
  const taskEl = element("div", "task-panel");
  const tthcEl = element("div", "tthc-panel");
  const isoListEl = element("div", "iso-list-panel");
  const dossierEl = element("div", "dossier-panel");
  const mergeEl = element("div", "tong-hop");
  const workdayEl = element("div", "workday-panel");
  const environmentEl = element("div", "environment");
  const sampleEl = element("div", "sample");

  mountEnvironmentPanel(environmentEl);
  const sampleButton = element("button", "btn-sample", { type: "button", textContent: "Chèn văn bản thử nghiệm" });
  sampleButton.addEventListener("click", () => void onInsertSample());
  sampleEl.append(sampleButton);

  // Tab "Nhanh": tổng quan ở trên, rồi việc hay làm nhất, một lần bấm (đi tới đúng mục rồi bấm nút ở đó).
  const homeEl = element("div", "quick-actions");
  const overviewEl = element("div", "home-overview");
  homeEl.append(overviewEl);
  const quickGroups: QuickGroup[] = [
    {
      title: "Chạy ngay",
      kind: "tiles",
      actions: [
        { id: "format-selection", label: "Định dạng phần tô đen", hint: "Bôi đen đoạn cần sửa rồi bấm", icon: ICONS.selection, onClick: () => go("format", "body", "fb-selection") },
        { id: "page", label: "Thiết lập trang", hint: "Khổ A4, lề theo chuẩn", icon: ICONS.page, onClick: () => go("format", "page", "ps-apply") },
        { id: "page-number", label: "Đánh số trang", hint: "Giữa lề trên, ẩn trang 1", icon: ICONS.pageNumber, onClick: () => go("format", "page", "ps-page-number") },
        { id: "styles", label: "Cài bộ style", hint: "Style của chuẩn vào văn bản", icon: ICONS.styles, onClick: () => go("format", "page", "ps-install-styles") },
      ],
    },
    {
      title: "Mở mục",
      kind: "chips",
      actions: [
        { id: "new", label: "Tạo văn bản mới", hint: "Chọn loại, điền rồi tạo", onClick: () => go("compose", "new") },
        { id: "template", label: "Tạo mẫu", hint: "Biến văn bản thành mẫu", onClick: () => go("compose", "template") },
        { id: "head", label: "Khối đầu", hint: "Cơ quan, số, ngày tháng, tên loại, trích yếu", onClick: () => go("blocks", "head") },
        { id: "fix-header", label: "Sửa khối đầu cũ", hint: "Đọc khối đầu sai, dựng lại đúng quy định", onClick: () => go("blocks", "fix") },
        { id: "foot", label: "Khối cuối", hint: "Nơi nhận, người ký", onClick: () => go("blocks", "foot") },
        { id: "fixall", label: "Chỉnh toàn bộ", hint: "Nhiều bước, có xem trước", onClick: () => go("check", "fixall") },
        { id: "basis", label: "Kho căn cứ", hint: "Căn cứ hay dùng, chọn rồi chèn", onClick: () => go("compose", "basis") },
        { id: "sheet", label: "Phiếu trình", hint: "11 mục tự kiểm trước khi trình", onClick: () => go("check", "sheet") },
        { id: "compare", label: "So bản gốc", hint: "Tô vàng phần sửa, lập bảng thay đổi", onClick: () => go("check", "compare") },
        { id: "register", label: "Sổ văn bản", hint: "Văn bản đến, văn bản đi, nhắc hạn", onClick: () => go("track", "register") },
        { id: "dossiers", label: "Trình duyệt", hint: "Đang ở cấp nào, lý do trả lại, bảng tiếp thu ý kiến", onClick: () => go("track", "dossiers") },
        { id: "meetings", label: "Cuộc họp", hint: "Giấy mời, chương trình, ký tên, biên bản, kết luận", onClick: () => go("compose", "meetings") },
        { id: "tasks", label: "Nhiệm vụ", hint: "Việc được giao, nhắc hạn, bảng tiến độ", onClick: () => go("track", "tasks") },
        { id: "tthc", label: "Hồ sơ TTHC", hint: "Hạn theo ngày làm việc, bổ sung hồ sơ, bảng tổng hợp kỳ", onClick: () => go("track", "tthc") },
        { id: "iso", label: "Tài liệu ISO", hint: "Mã hiệu, lần ban hành, lịch rà soát", onClick: () => go("track", "iso") },
        { id: "merge", label: "Tổng hợp báo cáo", hint: "Ghép bảng của nhiều đơn vị, báo nơi chưa gửi", onClick: () => go("track", "merge") },
        { id: "batch", label: "Tạo hàng loạt", hint: "Một mẫu và danh sách, ra nhiều văn bản", onClick: () => go("compose", "batch") },
        { id: "workday", label: "Tính hạn", hint: "Theo ngày làm việc, trừ ngày nghỉ", onClick: () => go("track", "workday") },
        { id: "agency", label: "Hồ sơ cơ quan", hint: "Điền sẵn khối đầu, khối cuối", onClick: () => go("agency", "profiles") },
      ],
    },
  ];
  mountQuickActions(homeEl, quickGroups);
  const specEl = element("div", "home-spec");
  homeEl.append(specEl);

  // Bảy tab theo trình tự công việc: nhanh, soạn, khối đầu và cuối, định dạng, kiểm tra, theo dõi, cơ quan. Mỗi tab chia mục con
  // (chỉ hiện một mục mỗi lần) để hạn chế cuộn trang.
  const ribbon: RibbonTab[] = [
    { id: "home", label: "Nhanh", icon: ICONS.home, sections: [{ id: "actions", label: "Việc hay làm", content: homeEl }] },
    {
      id: "compose",
      label: "Soạn",
      icon: ICONS.compose,
      sections: [
        { id: "new", label: "Tạo mới", content: wizardEl },
        { id: "template", label: "Tạo mẫu", content: templateEl },
        { id: "extras", label: "Chèn thêm", content: extrasEl },
        { id: "basis", label: "Căn cứ", content: basisEl },
        { id: "batch", label: "Hàng loạt", content: batchEl },
        { id: "meetings", label: "Cuộc họp", content: meetingEl },
      ],
    },
    {
      id: "blocks",
      label: "Khối",
      icon: ICONS.blocks,
      sections: [
        { id: "head", label: "Khối đầu", content: headerEl },
        { id: "fix", label: "Sửa khối đầu", content: rebuildEl },
        { id: "foot", label: "Khối cuối", content: footerEl },
      ],
    },
    {
      id: "format",
      label: "Định dạng",
      icon: ICONS.format,
      sections: [
        { id: "body", label: "Nội dung", content: formatEl },
        { id: "page", label: "Trang, style", content: pageEl },
        { id: "fit", label: "Vừa 1 trang", content: fitEl },
        { id: "toc", label: "Mục lục", content: tocEl },
        { id: "options", label: "Tuỳ chọn", content: quickEl },
      ],
    },
    {
      id: "check",
      label: "Kiểm tra",
      icon: ICONS.check,
      sections: [
        { id: "report", label: "Kiểm lỗi", content: reportEl },
        { id: "cleanup", label: "Dọn chữ", content: cleanupEl },
        { id: "fixall", label: "Chỉnh toàn bộ", content: fixAllEl },
        { id: "sheet", label: "Phiếu trình", content: sheetEl },
        { id: "compare", label: "So bản", content: compareEl },
        { id: "old-names", label: "Tên cũ", content: oldNamesEl },
      ],
    },
    {
      id: "track",
      label: "Theo dõi",
      icon: ICONS.track,
      sections: [
        { id: "dossiers", label: "Trình duyệt", content: dossierEl },
        { id: "register", label: "Sổ văn bản", content: registerEl },
        { id: "tasks", label: "Nhiệm vụ", content: taskEl },
        { id: "tthc", label: "Hồ sơ TTHC", content: tthcEl },
        { id: "iso", label: "Tài liệu ISO", content: isoListEl },
        { id: "merge", label: "Tổng hợp", content: mergeEl },
        { id: "workday", label: "Tính hạn", content: workdayEl },
      ],
    },
    {
      id: "agency",
      label: "Cơ quan",
      icon: ICONS.agency,
      sections: [
        { id: "profiles", label: "Hồ sơ", content: settingsEl },
        { id: "environment", label: "Môi trường", content: environmentEl },
        { id: "sample", label: "Thử nghiệm", content: sampleEl },
      ],
    },
  ];

  const panels = need("panels");
  const sectionShowers = new Map<string, (id: string) => void>();
  for (const tab of ribbon) {
    const panel = element("div", `panel-${tab.id}`, { className: "panel" });
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tabButtonId(tab.id));
    // Tab chỉ có một mục thì không cần thanh mục con.
    const nav = element("div", `subnav-${tab.id}`, { className: "subnav-bar", hidden: tab.sections.length < 2 });
    const sectionEls = tab.sections.map((section) => {
      const el = element("section", `sec-${tab.id}-${section.id}`, { className: "sec" });
      el.setAttribute("role", "tabpanel");
      el.setAttribute("aria-labelledby", tabButtonId(`${tab.id}-${section.id}`));
      el.append(section.content);
      return el;
    });
    panel.append(nav, ...sectionEls);
    panels.append(panel);
    const ids = tab.sections.map((section) => section.id);
    const initial = loadActiveSection(store, tab.id, ids);
    const subTabs = mountTabs(
      nav,
      tab.sections.map((section) => ({ id: `${tab.id}-${section.id}`, label: section.label, panelId: `sec-${tab.id}-${section.id}` })),
      `${tab.id}-${initial}`,
      (id) => showSection(id.slice(tab.id.length + 1)),
      { className: "subnav", label: `Mục của tab ${tab.label}` },
    );
    function showSection(id: string): void {
      const before = sectionEls.findIndex((el) => !el.hidden);
      const shown = ids.indexOf(id);
      const settled = sectionEls.filter((el) => !el.hidden).length === 1;
      sectionEls.forEach((el, index) => (el.hidden = index !== shown));
      // Cả tab đang trượt vào thì mục bên trong đi theo, không trượt chồng.
      if (settled && sectionEls[shown] && !panel.hidden && !panel.dataset.from) slideIn(sectionEls[shown], slideFrom(before, shown));
      subTabs.setActive(`${tab.id}-${id}`);
      saveActiveSection(store, tab.id, id);
    }
    showSection(initial);
    sectionShowers.set(tab.id, showSection);
  }

  // Ô tìm chức năng: việc chạy ngay, viên mở mục, rồi mọi mục của các tab chưa có trong hai nhóm đó.
  const features: Feature[] = [
    { label: "Kiểm tra văn bản", where: "Kiểm tra", hint: "Liệt kê lỗi theo nhóm", run: () => go("check", "report", "rp-check") },
    { label: "Sửa nhanh", where: "Kiểm tra", hint: "Chuẩn hoá cả văn bản, hoàn tác được", run: () => go("check", "report", "rp-quick") },
    ...quickGroups.flatMap((group) => group.actions.map((action) => ({ label: action.label, where: "", hint: action.hint, run: action.onClick }))),
  ];
  for (const tab of ribbon) {
    for (const section of tab.sections) {
      if (tab.id === "home" || features.some((feature) => feature.label === section.label)) continue;
      features.push({ label: section.label, where: tab.label, run: () => go(tab.id, section.id) });
    }
  }
  mountFeatureSearch(need("sec-home-actions"), features);

  /** Đi tới mục `sectionId` của tab `tabId`; có `clickId` thì bấm luôn nút đó để chạy ngay. */
  function go(tabId: string, sectionId: string, clickId?: string): void {
    activate(tabId);
    sectionShowers.get(tabId)?.(sectionId);
    window.scrollTo(0, 0);
    if (clickId) document.getElementById(clickId)?.click();
  }

  const documentSupported = isDocumentStandardSupported();
  const switcher = mountStandardSwitcher(noticeEl, {
    store,
    readSnapshot: documentSupported ? readDocumentSnapshot : undefined,
    writeStandard: documentSupported ? writeDocumentStandard : undefined,
    writeNoAsk: documentSupported ? writeDocumentNoAsk : undefined,
  });
  const quick = mountQuickOptions(quickEl, { currentStandard: switcher.currentStandard, store });
  const pageSpec = mountPageSpec(specEl, { currentStandard: switcher.currentStandard, values: quick.values, onEdit: () => go("format", "options") });
  const header = mountHeaderForm(headerEl, { currentStandard: switcher.currentStandard, values: quick.values, store });
  const footer = mountFooterForm(footerEl, { currentStandard: switcher.currentStandard, values: quick.values, store });
  const wizard = mountNewDocWizard(wizardEl, {
    currentStandard: switcher.currentStandard,
    values: quick.values,
    styleSpecs: quick.styleSpecs,
    behavior: quick.behavior,
    collectHeader: header.collect,
    presetHeader: header.preset,
    collectFooter: footer.collect,
    store,
    writeStandard: documentSupported ? writeDocumentStandard : undefined,
    afterCreate: (doc) => {
      header.commitNumber();
      addEntry(store, switcher.currentStandard(), entryFromDocument(doc));
      settings.refresh();
      register.refresh();
    },
  });
  const extras = mountInsertPanel(extrasEl, { currentStandard: switcher.currentStandard, values: quick.values, styleSpecs: quick.styleSpecs });
  extrasEl.append(isoEl);
  const register = mountRegisterPanel(registerEl, { currentStandard: switcher.currentStandard, store, onChange: () => due.refresh() });
  const overview = mountOverview(overviewEl, {
    currentStandard: switcher.currentStandard,
    store,
    onCheck: () => document.getElementById("rp-check")?.click(),
    onQuickFix: () => go("check", "report", "rp-quick"),
    onShowIssues: () => go("check", "report"),
    onDossiers: () => go("track", "dossiers"),
    onRegister: () => go("track", "register"),
  });
  const due = mountDueBanner(homeEl, { currentStandard: switcher.currentStandard, store, onOpen: (what) => go("track", what) });
  const dossierPanel = mountDossierPanel(dossierEl, { store, onChange: () => due.refresh() });
  const mergePanel = mountTongHopPanel(mergeEl, { store });
  const tthcPanel = mountTthcPanel(tthcEl, { store, onChange: () => due.refresh() });
  const isoListPanel = mountIsoListPanel(isoListEl, { store, onChange: () => due.refresh() });
  const workday = mountWorkdayPanel(workdayEl, {
    store,
    onChange: () => {
      dossierPanel.refresh();
      register.refresh();
      tthcPanel.refresh();
      due.refresh();
    },
  });
  const batch = mountHangLoatPanel(batchEl, { readParts: options.readParts });
  const taskPanel = mountTaskPanel(taskEl, {
    store,
    readDoc: options.readDoc,
    onChange: () => {
      meetingPanel.refresh();
      due.refresh();
    },
  });
  const meetingPanel = mountMeetingPanel(meetingEl, {
    store,
    onCreate: (content) => {
      wizard.prepare(content);
      go("compose", "new");
    },
    onBatch: (list) => {
      batch.setList(list);
      go("compose", "batch");
    },
    onTasks: (id) => {
      taskPanel.openMeeting(id);
      go("track", "tasks");
    },
    onChange: () => taskPanel.refresh(),
  });
  mountIsoPanel(isoEl);
  const basis = mountBasisLibrary(basisEl, {
    currentStandard: switcher.currentStandard,
    store,
    onChange: () => {
      wizard.refresh();
      header.refresh();
    },
  });
  const readSample = options.check;
  const settings = mountSettingsPanel(settingsEl, {
    currentStandard: switcher.currentStandard,
    store,
    ...(readSample ? { readDocument: async () => (await readSample(switcher.currentStandard())).doc } : {}),
    useProfile: (agency) => {
      header.applyAgency(agency);
      footer.applyAgency(agency);
    },
    onNumbering: () => header.refresh(),
    onImported: () => {
      quick.refresh();
      header.refresh();
      footer.refresh();
      wizard.refresh();
      register.refresh();
      oldNames.refresh();
      cleanup.refresh();
      basis.refresh();
      dossierPanel.refresh();
      mergePanel.refresh();
      taskPanel.refresh();
      tthcPanel.refresh();
      isoListPanel.refresh();
      meetingPanel.refresh();
      workday.refresh();
      due.refresh();
    },
    onBackup: () => due.refresh(),
  });
  const oldNames = mountOldNamesPanel(oldNamesEl, store);
  mountComparePanel(compareEl, { readOpen: options.readOpen });
  const review = options.check;
  const cleanup = mountCleanupPanel(cleanupEl, {
    currentStandard: switcher.currentStandard,
    store,
    ...(review ? { read: async () => (await review(switcher.currentStandard())).doc } : {}),
  });
  mountTocPanel(tocEl, review ? { read: async () => (await review(switcher.currentStandard())).doc } : {});
  const fitPage = mountFitPagePanel(fitEl, { currentStandard: switcher.currentStandard });
  const ruleOptions = (): RuleOptions => {
    const tone = toneChoice(store);
    return { oldNames: listOldNames(store), bases: listBases(store), ...(tone === "auto" ? {} : { toneStyle: tone }) };
  };
  const report = mountReportPanel(reportEl, {
    currentStandard: switcher.currentStandard,
    pipelineContext: () => ({ profile: switcher.currentStandard(), values: quick.values(), specs: quick.styleSpecs(), localFormatting: quick.behavior().localFormatting }),
    check: options.check,
    ruleOptions,
    onState: overview.setCheck,
  });
  const reviewSheet = mountReviewSheet(sheetEl, { currentStandard: switcher.currentStandard, ruleOptions, review: options.review });
  mountFixAllButton(fixAllEl, { currentStandard: switcher.currentStandard, values: quick.values, styleSpecs: quick.styleSpecs, behavior: quick.behavior });
  mountTemplateMaker(templateEl, { currentStandard: switcher.currentStandard });
  const rebuild = mountHeaderRebuild(rebuildEl, { currentStandard: switcher.currentStandard, values: quick.values });
  mountPageSetupPanel(pageEl, { currentStandard: switcher.currentStandard, values: quick.values, styleSpecs: quick.styleSpecs });
  mountFormatPanel(formatEl, { currentStandard: switcher.currentStandard, behavior: quick.behavior, styleSpecs: quick.styleSpecs });

  // Thanh tab dọc ở bên trái.
  const tabIds = ribbon.map((tab) => tab.id);
  const tabs = mountTabs(
    need("tabs"),
    ribbon.map((tab) => ({ id: tab.id, label: tab.label, panelId: `panel-${tab.id}`, icon: tab.icon })),
    loadActiveTab(store, tabIds),
    activate,
    { className: "tabs rail-tabs", orientation: "vertical" },
  );
  function activate(id: string): void {
    const visible = tabIds.filter((tabId) => !need(`panel-${tabId}`).hidden);
    const from = visible.length === 1 ? slideFrom(tabIds.indexOf(visible[0]), tabIds.indexOf(id)) : null;
    for (const tab of ribbon) need(`panel-${tab.id}`).hidden = tab.id !== id;
    slideIn(need(`panel-${id}`), from);
    tabs.setActive(id);
    // Tuỳ chọn có thể vừa đổi ở tab khác: vẽ lại trang mẫu khi quay về tab Nhanh.
    if (id === "home") {
      pageSpec.refresh();
      due.refresh();
      overview.refresh();
    }
    saveActiveTab(store, id);
  }
  activate(tabs.active());
  mountNavDrawer(need("nav-toggle"), {
    tabs: ribbon,
    activeTab: () => tabs.active(),
    activeSection: (tab) => loadActiveSection(store, tab.id, tab.sections.map((section) => section.id)),
    standardName: () => `Chuẩn đang chọn: ${switcher.currentStandard().tabLabel}`,
    onPick: (tabId, sectionId) => go(tabId, sectionId),
  });

  // Chuẩn văn bản: nút gạt ở đầu trang, dùng chung cho mọi tab.
  const standardButtons = STANDARDS.map((standard) => {
    // Nhãn gọn "NĐ 30", "HD 05" lấy trong tên chuẩn; tên đầy đủ ở chú thích.
    const short = /\(([^)]+)\)/.exec(standard.name)?.[1] ?? standard.tabLabel;
    const button = element("button", `std-${standard.id}`, { type: "button", textContent: short, title: `${standard.tabLabel}: ${standard.name}` });
    button.addEventListener("click", () => switcher.choose(standard.id));
    return { id: standard.id, button };
  });
  need("standard-switch").append(...standardButtons.map((item) => item.button));
  const standardSwitch = need("standard-switch");
  const thumb = element("span", "standard-thumb", { className: "seg-thumb" });
  standardSwitch.prepend(thumb);
  /** Đặt viên thuốc màu dưới nút của chuẩn đang chọn; lần đầu đặt không hoạt ảnh, các lần sau trượt. */
  const placeThumb = (): void => {
    const pressed = standardButtons.find(({ id }) => id === switcher.currentStandard().id)?.button;
    if (!pressed || pressed.offsetWidth === 0) return;
    thumb.style.width = `${pressed.offsetWidth}px`;
    thumb.style.transform = `translateX(${pressed.offsetLeft}px)`;
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(placeThumb).observe(standardSwitch);
  const paintStandard = (): void => {
    standardButtons.forEach(({ id, button }) => button.setAttribute("aria-pressed", String(id === switcher.currentStandard().id)));
    placeThumb();
    requestAnimationFrame(() => standardSwitch.classList.add("ready"));
    // Dải đầu trang đổi màu theo chuẩn (CSS đọc `data-standard`).
    document.documentElement.dataset.standard = switcher.currentStandard().id;
  };
  paintStandard();

  switcher.onChange(() => {
    rebuild.refresh();
    report.refresh();
    cleanup.refresh();
    fitPage.refresh();
    quick.refresh();
    pageSpec.refresh();
    header.refresh();
    footer.refresh();
    wizard.refresh();
    extras.refresh();
    register.refresh();
    due.refresh();
    overview.refresh();
    basis.refresh();
    reviewSheet.refresh();
    settings.refresh();
    settings.applyDefault();
    paintStandard();
  });

  watchControls(document.body);
  watchNotes(panels);
  watchBusy(document.body);
  setStatus("Sẵn sàng.");
  void switcher.start().then(() => settings.applyDefault());
}
