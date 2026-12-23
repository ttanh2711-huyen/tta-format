import type { KeyValueStore } from "../settings/storage";
import { listOldNames, oldNamesFromText, oldNamesToText, saveOldNames } from "../settings/tenCu";
import { button, create } from "./dom";

/** Mục "Tên cũ" của tab Kiểm tra: danh sách tên cơ quan, địa danh cũ do người dùng nhập để bộ kiểm tra nhắc khi còn sót. */
export function mountOldNamesPanel(container: HTMLElement, store: KeyValueStore): { refresh: () => void } {
  const area = create("textarea", { id: "on-list", rows: 8, placeholder: "Tên cũ => Tên mới" });
  const message = create("p", { id: "on-message" });
  message.setAttribute("role", "status");
  const save = button(
    "Lưu danh sách",
    () => {
      const { names, problems } = oldNamesFromText(area.value);
      saveOldNames(store, names);
      if (problems.length === 0) area.value = oldNamesToText(names);
      message.className = problems.length > 0 ? "warning" : "ok";
      message.textContent = `Đã lưu ${names.length} tên cũ.${problems.length > 0 ? ` Bỏ qua: ${problems.join(" ")}` : " Bấm Kiểm tra để dò trong văn bản."}`;
    },
    { id: "on-save" },
  );
  container.append(
    create("p", {
      className: "note",
      textContent: "Mỗi dòng một tên: \"Tên cũ => Tên mới\". Chỉ ghi tên cũ thì add-in chỉ nhắc. Khi kiểm tra, chỗ còn tên cũ được báo và sửa được; chỗ đang viện dẫn văn bản có số hiệu thì chỉ nhắc, vì tên cơ quan đã ban hành văn bản đó phải giữ nguyên. Sửa nhanh không tự đổi tên.",
    }),
    create("label", { htmlFor: "on-list", textContent: "Danh sách tên cũ" }),
    area,
    create("div", { className: "rp-actions" }, save),
    message,
  );
  const refresh = (): void => {
    area.value = oldNamesToText(listOldNames(store));
    message.textContent = "";
  };
  refresh();
  return { refresh };
}
