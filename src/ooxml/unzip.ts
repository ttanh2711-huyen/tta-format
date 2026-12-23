/** Đọc tệp .docx (zip) ngay trên máy, bằng bộ giải nén có sẵn của trình duyệt; không cần thư viện. */

const MAX_PART_BYTES = 100 * 1024 * 1024;
const u16 = (view: DataView, at: number): number => view.getUint16(at, true);
const u32 = (view: DataView, at: number): number => view.getUint32(at, true);

export const isUnzipSupported = (): boolean => typeof DecompressionStream !== "undefined";

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  if (!isUnzipSupported()) throw new Error("Bản Word này không giải nén được tệp trong add-in.");
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Đọc các tệp có tên trong `names` (bỏ trống thì đọc hết); tệp không có trong zip thì không có trong kết quả. */
export async function readZipEntries(bytes: Uint8Array, names?: readonly string[]): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && u32(view, end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("Tệp không phải .docx hoặc đã hỏng.");
  const found = new Map<string, Uint8Array>();
  let at = u32(view, end + 16);
  for (let i = 0; i < u16(view, end + 10); i += 1) {
    if (at + 46 > bytes.length || u32(view, at) !== 0x02014b50) throw new Error("Tệp .docx đã hỏng.");
    const method = u16(view, at + 10);
    const packed = u32(view, at + 20);
    const size = u32(view, at + 24);
    const nameLength = u16(view, at + 28);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const local = u32(view, at + 42);
    at += 46 + nameLength + u16(view, at + 30) + u16(view, at + 32);
    if (name.endsWith("/") || (names && !names.includes(name))) continue;
    if (size > MAX_PART_BYTES) throw new Error("Tệp quá lớn để đọc trong add-in.");
    if (u16(view, end + 8) === 0 || (method !== 0 && method !== 8)) throw new Error("Tệp .docx dùng kiểu nén không đọc được.");
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const data = bytes.subarray(start, start + packed);
    found.set(name, method === 0 ? data : await inflate(data));
  }
  return found;
}

/** Nội dung `word/document.xml` của tệp .docx, .docm, .dotx. */
export async function readDocxXml(bytes: Uint8Array): Promise<string> {
  // Tệp .doc (Word 97-2003) và .docx có mật khẩu cùng là dạng OLE, mở đầu bằng D0 CF 11 E0.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("Đây là tệp .doc cũ hoặc tệp có mật khẩu. Hãy mở bằng Word, lưu thành .docx không mật khẩu rồi chọn lại.");
  const xml = (await readZipEntries(bytes, ["word/document.xml"])).get("word/document.xml");
  if (!xml) throw new Error("Tệp không có nội dung văn bản Word.");
  return new TextDecoder().decode(xml);
}
