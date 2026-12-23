/**
 * Ghi chú dài ở đầu mỗi mục chỉ hiện hai dòng, kèm nút "Xem thêm": nút hành động lên gần đầu khung, người mới vẫn đọc được
 * đủ. Trình đọc màn hình luôn đọc trọn ghi chú vì chữ chỉ bị cắt bằng CSS.
 */
export const FOLD_FROM_CHARS = 110;

export function isLongNote(text: string): boolean {
  return text.trim().length > FOLD_FROM_CHARS;
}

const MORE = "Xem thêm";
const LESS = "Thu gọn";

export function foldNotes(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("p.note").forEach((note) => {
    const next = note.nextElementSibling;
    const toggle = next?.classList.contains("note-more") ? (next as HTMLButtonElement) : null;
    if (!isLongNote(note.textContent ?? "")) {
      note.classList.remove("folded");
      toggle?.remove();
      return;
    }
    if (toggle) return;
    note.classList.add("folded");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "note-more";
    button.textContent = MORE;
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => {
      const folded = note.classList.toggle("folded");
      button.textContent = folded ? MORE : LESS;
      button.setAttribute("aria-expanded", String(!folded));
    });
    note.after(button);
  });
}

/** Thu gọn ngay và mỗi khi giao diện đổi (các bảng dựng lại nội dung khi đổi chuẩn). */
export function watchNotes(root: HTMLElement): void {
  foldNotes(root);
  new MutationObserver(() => foldNotes(root)).observe(root, { childList: true, subtree: true });
}
