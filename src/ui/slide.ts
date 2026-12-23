/** Hướng nội dung mới đi vào: sang mục bên phải thì vào từ phải, sang mục bên trái thì vào từ trái. */
export function slideFrom(previous: number, next: number): "left" | "right" | null {
  if (previous < 0 || next < 0 || previous === next) return null;
  return next > previous ? "right" : "left";
}

/** Cho phần tử vừa hiện trượt vào một lần theo hướng đã cho; xong thì gỡ dấu để lần hiện sau không tự chạy lại. */
export function slideIn(element: HTMLElement, from: "left" | "right" | null): void {
  if (from === null) return;
  element.dataset.from = from;
  const done = (event: AnimationEvent): void => {
    if (event.target !== element) return;
    element.removeEventListener("animationend", done);
    delete element.dataset.from;
  };
  element.addEventListener("animationend", done);
}
