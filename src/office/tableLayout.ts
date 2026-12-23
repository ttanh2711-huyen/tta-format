import { planTableLayout } from "../checker/tableLayout";
import { readCheckDocument } from "./readDocument";

/** Trình bày bảng dữ liệu (lặp hàng tiêu đề, không cắt đôi hàng, canh chữ và số); thực hành trình bày, không phải quy định thể thức. */
export interface TableLayoutOptions {
  /** Hàng tiêu đề lặp lại khi sang trang, in đậm, canh giữa. */
  header: boolean;
  /** Canh phải các cột số lượng. */
  numbers: boolean;
  /** Không cắt đôi hàng khi sang trang, đặt trong kiểu bảng đang dùng. */
  keepRows: boolean;
}

export interface TableLayoutResult {
  kind: "ok" | "warning";
  text: string;
}

/** Bảng, lặp hàng tiêu đề cần WordApi 1.3. */
export const isTableLayoutSupported = (): boolean => Office.context.requirements.isSetSupported("WordApi", "1.3");

/**
 * Word không có API "Allow row to break across pages" cho từng hàng; chỉ có trên kiểu bảng (`tableStyle.allowBreakAcrossPage`). Đổi
 * trên kiểu mà bảng đang dùng thì không phải ghi lại bảng, nhưng mọi bảng cùng kiểu trong tài liệu này cũng đổi theo.
 */
async function keepRowsTogether(context: Word.RequestContext, tables: Word.Table[]): Promise<string[]> {
  if (!Office.context.requirements.isSetSupported("WordApiDesktop", "1.1") || !Office.context.requirements.isSetSupported("WordApi", "1.6")) return ["mọi bảng (bản Word này không hỗ trợ)"];
  const names = [...new Set(tables.map((table) => table.style))].filter((name) => name !== "");
  const styles = names.map((name) => context.document.getStyles().getByNameOrNullObject(name));
  styles.forEach((style) => style.load("isNullObject,type"));
  await context.sync();
  const failed: string[] = tables.some((table) => table.style === "") ? ["bảng không có kiểu"] : [];
  const usable = styles.map((style, i) => ({ style, name: names[i] })).filter(({ style, name }) => {
    const ok = !style.isNullObject && String(style.type) === "Table";
    if (!ok) failed.push(`kiểu ${name}`);
    return ok;
  });
  for (const { style, name } of usable) {
    try {
      style.tableStyle.allowBreakAcrossPage = false;
      style.tableStyle.load("allowBreakAcrossPage");
      await context.sync();
      if (style.tableStyle.allowBreakAcrossPage) failed.push(`kiểu ${name}`);
    } catch {
      failed.push(`kiểu ${name}`);
    }
  }
  return failed;
}

export async function applyTableLayout(options: TableLayoutOptions): Promise<TableLayoutResult> {
  const { plans, skipped } = planTableLayout(await readCheckDocument());
  if (plans.length === 0) return { kind: "warning", text: skipped > 0 ? `Có ${skipped} bảng nhưng không nhận ra hàng tiêu đề (cần có cột STT hoặc TT, hoặc hàng đầu in đậm).` : "Không thấy bảng dữ liệu có viền trong văn bản." };
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items");
    await context.sync();
    const items = paragraphs.items;
    const usable = plans.filter((plan) => items[plan.firstParagraph] !== undefined);
    const tables = usable.map((plan) => items[plan.firstParagraph].parentTable);
    tables.forEach((table) => table.load("headerRowCount,style"));
    await context.sync();

    let numbers = 0;
    usable.forEach((plan, i) => {
      if (options.header) {
        tables[i].headerRowCount = plan.headerRows;
        for (const index of plan.headerParagraphs) {
          const paragraph = items[index];
          if (!paragraph) continue;
          paragraph.font.bold = true;
          paragraph.alignment = "Centered";
        }
      }
      if (options.numbers) {
        for (const index of plan.rightParagraphs) if (items[index]) items[index].alignment = "Right";
        if (plan.rightParagraphs.length > 0) numbers += 1;
      }
    });
    await context.sync();

    const problems: string[] = [];
    if (options.header) {
      tables.forEach((table) => table.load("headerRowCount"));
      await context.sync();
      const wrong = tables.filter((table, i) => table.headerRowCount !== usable[i].headerRows).length;
      if (wrong > 0) problems.push(`${wrong} bảng đọc lại chưa thấy lặp hàng tiêu đề`);
    }
    if (options.keepRows) {
      const failed = await keepRowsTogether(context, tables);
      if (failed.length > 0) problems.push(`chưa đặt được "không cắt đôi hàng" cho ${failed.join(", ")}; chọn bảng rồi vào Layout > Properties > Row, bỏ dấu ở Allow row to break across pages`);
    }
    const done = [options.header ? "lặp hàng tiêu đề" : "", options.numbers ? `canh phải cột số (${numbers} bảng có cột số)` : "", options.keepRows && problems.every((problem) => !problem.includes("cắt đôi")) ? "không cắt đôi hàng" : ""].filter(Boolean);
    const note = skipped > 0 ? ` Bỏ qua ${skipped} bảng không nhận ra hàng tiêu đề.` : "";
    return { kind: problems.length > 0 ? "warning" : "ok", text: `Đã trình bày ${usable.length} bảng: ${done.join(", ") || "không có thay đổi"}.${problems.length > 0 ? ` Còn lại: ${problems.join("; ")}.` : ""}${note}` };
  });
}
