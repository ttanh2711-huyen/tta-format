/**
 * Thông báo việc đang chạy ("Đang đọc tài liệu…"): các bảng đều viết câu kết thúc bằng "…", nên nhận theo dấu này rồi gắn
 * `data-busy`. CSS thay dấu ✓ bằng vòng xoay, để không trông như đã xong.
 */
export function isBusyText(text: string): boolean {
  return /^Đang\s.*…$/u.test(text.trim());
}

function mark(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("p.ok").forEach((message) => message.toggleAttribute("data-busy", isBusyText(message.textContent ?? "")));
}

export function watchBusy(root: HTMLElement): void {
  mark(root);
  new MutationObserver(() => mark(root)).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
}
