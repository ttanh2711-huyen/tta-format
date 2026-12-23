import { readZipEntries } from "../ooxml/unzip";
import type { ZipEntry } from "../ooxml/zipStore";

const SLICE_BYTES = 4 * 1024 * 1024;

const call = <T>(start: (done: (result: Office.AsyncResult<T>) => void) => void): Promise<T> =>
  new Promise((resolve, reject) => start((result) => (result.status === Office.AsyncResultStatus.Succeeded ? resolve(result.value) : reject(new Error(result.error.message)))));

/** Nội dung tệp .docx của văn bản đang mở (kể cả phần chưa lưu), đọc trong bộ nhớ. */
export async function readOpenFile(): Promise<Uint8Array> {
  const file = await call<Office.File>((done) => Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: SLICE_BYTES }, done));
  try {
    const bytes = new Uint8Array(file.size);
    let at = 0;
    for (let i = 0; i < file.sliceCount; i += 1) {
      const slice = await call<Office.Slice>((done) => file.getSliceAsync(i, done));
      bytes.set(slice.data as ArrayLike<number>, at);
      at += slice.size;
    }
    return bytes;
  } finally {
    // Word chỉ cho mở tối đa hai tệp cùng lúc.
    file.closeAsync(() => undefined);
  }
}

/** Các phần của tệp đang mở để làm mẫu tạo hàng loạt. */
export async function readOpenParts(): Promise<ZipEntry[]> {
  const parts = [...(await readZipEntries(await readOpenFile()))].map(([name, data]) => ({ name, data }));
  if (parts.some((part) => /vbaProject\.bin$/i.test(part.name))) throw new Error("văn bản mẫu có macro (.docm); hãy lưu thành .docx rồi làm lại");
  return parts;
}
