/** Hàm dựng phần tử dùng chung cho các bảng mới. */
export function create<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Array<Node | string>): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

export function button(text: string, onClick: () => void, props: Partial<HTMLButtonElement> = {}): HTMLButtonElement {
  const element = create("button", { type: "button", textContent: text, ...props });
  element.addEventListener("click", onClick);
  return element;
}

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Nhãn kèm ô nhập một dòng. */
export function field(label: string, props: Partial<HTMLInputElement>, onInput: (value: string) => void): HTMLLabelElement {
  const input = create("input", { type: "text", ...props });
  input.addEventListener("input", () => onInput(input.value));
  return create("label", {}, label, input);
}

/** Nhãn kèm danh sách chọn. */
export function choice<T extends string>(label: string, id: string, options: ReadonlyArray<readonly [T, string]>, value: T, onPick: (value: T) => void): HTMLLabelElement {
  const select = create("select", { id });
  for (const [key, text] of options) select.append(create("option", { value: key, textContent: text, selected: key === value }));
  select.addEventListener("change", () => onPick(select.value as T));
  return create("label", {}, label, select);
}

/** Nút xoá phải bấm hai lần, dùng cho thứ mất là không lấy lại được. */
export function removeButton(text: string, onRemove: () => void): HTMLButtonElement {
  let armed = false;
  const element = button(text, () => {
    if (armed) return onRemove();
    armed = true;
    element.textContent = "Bấm lần nữa để xoá";
    window.setTimeout(() => {
      armed = false;
      element.textContent = text;
    }, 4000);
  });
  return element;
}

/** Vùng thông báo của một bảng và hàm ghi vào đó. */
export function messageLine(id: string): { element: HTMLParagraphElement; show: (kind: "ok" | "warning" | "error" | "", text: string) => void } {
  const element = create("p", { id });
  element.setAttribute("role", "status");
  return {
    element,
    show: (kind, text) => {
      element.className = kind;
      element.textContent = text;
    },
  };
}
