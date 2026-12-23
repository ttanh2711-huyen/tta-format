import { listEntries, mergeEntries, parseEntries, type RegisterEntry } from "./soDangKy";
import { STANDARDS } from "../standards";
import type { StandardId } from "../standards/types";
import { agencyKey, type AgencyList } from "./agencies";
import { loadDefaultStandard, saveDefaultStandard } from "./defaultStandard";
import { defaultsKey, isPreset, readUserPresets, writeUserPresets, type Preset } from "./presets";
import { allProfiles, isAgencyProfile, replaceProfiles, validateProfile, type AgencyProfile } from "./profile";
import { isoDay } from "./ngay";
import { listCounters, listTerms, mergeTerms, NO_TERM, periodOf, recordNumber, usesTerms, type Counter } from "./soVanBan";
import { listBases, mergeBases, parseBases, type LegalBasis } from "./canCu";
import { listIncoming, mergeIncoming, parseIncoming, type IncomingEntry } from "./soVanBanDen";
import { dossiers, type Dossier } from "./hoSoTrinh";
import { meetings, type Meeting } from "./cuocHop";
import { tasks, type Task } from "./nhiemVu";
import { tthcFiles, type TthcFile } from "./hoSoTTHC";
import { isoDocs, type IsoDoc } from "./taiLieuIso";
import { specialDays, type SpecialDay } from "./ngayLamViec";
import { rounds, type Round } from "../tongHop/tongHop";
import { listOldNames, mergeOldNames, parseOldNames } from "./tenCu";
import type { OldName } from "../checker/contentRules";
import type { KeyValueStore } from "./storage";

/**
 * Xuất và nhập cấu hình (T22): một file JSON gồm hồ sơ cơ quan, preset của người dùng, giá trị mặc định của từng chuẩn,
 * danh sách tên và chữ viết tắt cơ quan đã lưu và chuẩn mặc định. Có số phiên bản định dạng để file cũ vẫn đọc được khi
 * định dạng đổi; file có phiên bản mới hơn bản đang chạy bị từ chối thay vì đọc sai.
 */

export const CONFIG_FORMAT = "nd30-addin-config";
export const CONFIG_VERSION = 1;

export interface ConfigFile {
  format: typeof CONFIG_FORMAT;
  version: number;
  exportedAt: string;
  defaultStandard: StandardId;
  profiles: AgencyProfile[];
  presets: Preset[];
  defaults: Partial<Record<StandardId, { values: Record<string, unknown>; exceptions: string[] }>>;
  agencies: Partial<Record<StandardId, { names: string[]; abbrs: string[]; recipients: string[] }>>;
  /** Sổ số văn bản: số cuối đã dùng theo chuẩn, năm, loại (có từ T26). */
  counters?: Partial<Record<StandardId, Counter[]>>;
  /** Ngày bắt đầu các nhiệm kỳ cấp uỷ, để đánh số văn bản Đảng (có từ 1.0.31). */
  terms?: Partial<Record<StandardId, string[]>>;
  /** Sổ đăng ký văn bản đi (có từ T27). */
  register?: Partial<Record<StandardId, RegisterEntry[]>>;
  /** Tên cơ quan, địa danh cũ cần nhắc (có từ 1.0.27). */
  oldNames?: OldName[];
  /** Kho căn cứ pháp lý (có từ 1.0.27). */
  bases?: LegalBasis[];
  /** Sổ văn bản đến (có từ 1.0.27). */
  incoming?: Partial<Record<StandardId, IncomingEntry[]>>;
  /** Hồ sơ trình duyệt, ngày nghỉ và làm bù, các đợt tổng hợp (có từ 1.0.28). */
  dossiers?: Dossier[];
  specialDays?: SpecialDay[];
  rounds?: Round[];
  /** Cuộc họp và nhiệm vụ được giao (có từ 1.0.29). */
  meetings?: Meeting[];
  tasks?: Task[];
  /** Hồ sơ thủ tục hành chính và danh mục tài liệu ISO (có từ 1.0.30). */
  tthc?: TthcFile[];
  isoDocs?: IsoDoc[];
}

function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const raw = store.get(key);
    return raw === null ? undefined : (JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

export function exportConfig(store: KeyValueStore, now: Date = new Date()): string {
  const defaults: ConfigFile["defaults"] = {};
  const agencies: ConfigFile["agencies"] = {};
  for (const standard of STANDARDS) {
    const saved = readJson(store, defaultsKey(standard.id));
    if (typeof saved === "object" && saved !== null) {
      const { values, exceptions } = saved as { values?: unknown; exceptions?: unknown };
      defaults[standard.id] = { values: typeof values === "object" && values !== null ? (values as Record<string, unknown>) : {}, exceptions: strings(exceptions) };
    }
    const names = strings(readJson(store, agencyKey(standard.id, "names")));
    const abbrs = strings(readJson(store, agencyKey(standard.id, "abbrs")));
    const recipients = strings(readJson(store, agencyKey(standard.id, "recipients")));
    if (names.length > 0 || abbrs.length > 0 || recipients.length > 0) agencies[standard.id] = { names, abbrs, recipients };
  }
  const counters: NonNullable<ConfigFile["counters"]> = {};
  for (const standard of STANDARDS) {
    const list = listCounters(store, standard);
    if (list.length > 0) counters[standard.id] = list;
  }
  const terms: NonNullable<ConfigFile["terms"]> = {};
  for (const standard of STANDARDS) {
    const list = listTerms(store, standard);
    if (list.length > 0) terms[standard.id] = list;
  }
  const register: NonNullable<ConfigFile["register"]> = {};
  for (const standard of STANDARDS) {
    const list = listEntries(store, standard);
    if (list.length > 0) register[standard.id] = list;
  }
  const incoming: NonNullable<ConfigFile["incoming"]> = {};
  for (const standard of STANDARDS) {
    const list = listIncoming(store, standard);
    if (list.length > 0) incoming[standard.id] = list;
  }
  const file: ConfigFile = {
    format: CONFIG_FORMAT,
    version: CONFIG_VERSION,
    exportedAt: now.toISOString(),
    defaultStandard: loadDefaultStandard(store).id,
    profiles: allProfiles(store),
    presets: readUserPresets(store),
    defaults,
    agencies,
    counters,
    terms,
    register,
    oldNames: listOldNames(store),
    bases: listBases(store),
    incoming,
    dossiers: dossiers.list(store),
    specialDays: specialDays.list(store),
    rounds: rounds.list(store),
    meetings: meetings.list(store),
    tasks: tasks.list(store),
    tthc: tthcFiles.list(store),
    isoDocs: isoDocs.list(store),
  };
  return JSON.stringify(file, null, 2);
}

export interface ImportReport {
  ok: boolean;
  /** Lý do từ chối cả file (khi `ok` là false). */
  error?: string;
  profiles: number;
  presets: number;
  defaults: number;
  agencyEntries: number;
  counters: number;
  /** Số dòng sổ đăng ký văn bản đi mới được thêm. */
  registerEntries: number;
  /** Số tên cũ, căn cứ, dòng sổ văn bản đến mới được thêm. */
  oldNames: number;
  bases: number;
  incomingEntries: number;
  /** Số hồ sơ trình, ngày nghỉ, đợt tổng hợp mới được thêm. */
  dossiers: number;
  specialDays: number;
  rounds: number;
  /** Số cuộc họp, nhiệm vụ mới được thêm. */
  meetings: number;
  tasks: number;
  /** Số hồ sơ thủ tục hành chính, tài liệu ISO mới được thêm. */
  tthc: number;
  isoDocs: number;
  /** Mục bị bỏ qua kèm lý do. */
  skipped: string[];
}

const EMPTY: ImportReport = { ok: false, profiles: 0, presets: 0, defaults: 0, agencyEntries: 0, counters: 0, registerEntries: 0, oldNames: 0, bases: 0, incomingEntries: 0, dossiers: 0, specialDays: 0, rounds: 0, meetings: 0, tasks: 0, tthc: 0, isoDocs: 0, skipped: [] };

/**
 * Nhập cấu hình, gộp vào cấu hình hiện có: hồ sơ và preset trùng `id` được thay bằng bản trong file, mục mới được thêm,
 * danh sách cơ quan được hợp lại. Hồ sơ không hợp lệ với chuẩn của nó bị bỏ qua và báo lại. Không ghi gì nếu file không hợp lệ.
 */
export function importConfig(store: KeyValueStore, text: string): ImportReport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ...EMPTY, error: "File không phải JSON hợp lệ." };
  }
  if (typeof data !== "object" || data === null || (data as Record<string, unknown>).format !== CONFIG_FORMAT) {
    return { ...EMPTY, error: "Đây không phải file cấu hình của add-in này." };
  }
  const file = data as Record<string, unknown>;
  if (typeof file.version !== "number" || !Number.isInteger(file.version) || file.version < 1) return { ...EMPTY, error: "File thiếu số phiên bản định dạng." };
  if (file.version > CONFIG_VERSION) return { ...EMPTY, error: `File có định dạng phiên bản ${file.version}, mới hơn bản add-in này hiểu (${CONFIG_VERSION}); hãy cập nhật add-in.` };

  const report: ImportReport = { ...EMPTY, ok: true, skipped: [] };

  const incomingProfiles = Array.isArray(file.profiles) ? file.profiles : [];
  const profiles = new Map(allProfiles(store).map((item) => [item.id, item]));
  for (const item of incomingProfiles) {
    if (!isAgencyProfile(item)) {
      report.skipped.push("Một hồ sơ cơ quan sai cấu trúc.");
      continue;
    }
    const standard = STANDARDS.find((s) => s.id === item.standardId);
    if (!standard) {
      report.skipped.push(`Hồ sơ "${item.label}": chuẩn "${item.standardId}" không có trong add-in này.`);
      continue;
    }
    const problems = validateProfile(standard, item);
    if (problems.length > 0) {
      report.skipped.push(`Hồ sơ "${item.label}": ${problems.join(" ")}`);
      continue;
    }
    profiles.set(item.id, item);
    report.profiles += 1;
  }

  const incomingPresets = Array.isArray(file.presets) ? file.presets : [];
  const presets = new Map(readUserPresets(store).map((item) => [item.id, item]));
  for (const item of incomingPresets) {
    if (!isPreset(item)) {
      report.skipped.push("Một preset sai cấu trúc.");
      continue;
    }
    presets.set(item.id, item as Preset);
    report.presets += 1;
  }

  const defaultsIn = typeof file.defaults === "object" && file.defaults !== null ? (file.defaults as Record<string, unknown>) : {};
  const defaultsOut: Array<[StandardId, unknown]> = [];
  for (const standard of STANDARDS) {
    const value = defaultsIn[standard.id];
    if (typeof value === "object" && value !== null) {
      defaultsOut.push([standard.id, value]);
      report.defaults += 1;
    }
  }

  const agenciesIn = typeof file.agencies === "object" && file.agencies !== null ? (file.agencies as Record<string, unknown>) : {};
  const agencyOut: Array<[StandardId, AgencyList, string[]]> = [];
  for (const standard of STANDARDS) {
    const entry = agenciesIn[standard.id];
    if (typeof entry !== "object" || entry === null) continue;
    for (const list of ["names", "abbrs", "recipients"] as const) {
      const incoming = strings((entry as Record<string, unknown>)[list]);
      if (incoming.length === 0) continue;
      const current = strings(readJson(store, agencyKey(standard.id, list)));
      const merged = [...current, ...incoming.filter((name) => !current.some((c) => c.toLowerCase() === name.toLowerCase()))];
      agencyOut.push([standard.id, list, merged]);
      report.agencyEntries += merged.length - current.length;
    }
  }

  const countersIn = typeof file.counters === "object" && file.counters !== null ? (file.counters as Record<string, unknown>) : {};
  const counterOut: Array<[(typeof STANDARDS)[number], Counter]> = [];
  for (const standard of STANDARDS) {
    const list = countersIn[standard.id];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const c = item as Partial<Counter> | null;
      if (c && typeof c.year === "number" && typeof c.typeKey === "string" && typeof c.last === "number") {
        counterOut.push([standard, { year: c.year, typeKey: c.typeKey, last: c.last }]);
        report.counters += 1;
      } else {
        report.skipped.push("Một mục sổ số sai cấu trúc.");
      }
    }
  }

  replaceProfiles(store, [...profiles.values()]);
  writeUserPresets(store, [...presets.values()]);
  for (const [id, value] of defaultsOut) store.set(defaultsKey(id), JSON.stringify(value));
  for (const [id, list, merged] of agencyOut) store.set(agencyKey(id, list), JSON.stringify(merged));
  const today = isoDay(new Date());
  const termsIn = typeof file.terms === "object" && file.terms !== null ? (file.terms as Record<string, unknown>) : {};
  for (const standard of STANDARDS) mergeTerms(store, standard, termsIn[standard.id], today);
  for (const [standard, c] of counterOut) {
    // Tệp của bản trước đếm văn bản Đảng theo năm, hoặc chưa có nhiệm kỳ: ghi vào nhiệm kỳ hiện tại.
    const year = usesTerms(standard) && (c.year === NO_TERM || c.year <= 9999) ? periodOf(store, standard, today) : c.year;
    recordNumber(store, standard, year, c.typeKey === "-" ? null : c.typeKey, c.last);
  }
  const registerIn = typeof file.register === "object" && file.register !== null ? (file.register as Record<string, unknown>) : {};
  for (const standard of STANDARDS) report.registerEntries += mergeEntries(store, standard, parseEntries(registerIn[standard.id]));
  report.bases = mergeBases(store, parseBases(file.bases));
  const incomingIn = typeof file.incoming === "object" && file.incoming !== null ? (file.incoming as Record<string, unknown>) : {};
  for (const standard of STANDARDS) report.incomingEntries += mergeIncoming(store, standard, parseIncoming(incomingIn[standard.id]));
  report.dossiers = dossiers.merge(store, dossiers.parse(file.dossiers));
  const known = new Set(specialDays.list(store).map((d) => d.ngay));
  report.specialDays = specialDays.merge(store, specialDays.parse(file.specialDays).filter((d) => !known.has(d.ngay)));
  report.rounds = rounds.merge(store, rounds.parse(file.rounds));
  report.meetings = meetings.merge(store, meetings.parse(file.meetings));
  report.tasks = tasks.merge(store, tasks.parse(file.tasks));
  report.tthc = tthcFiles.merge(store, tthcFiles.parse(file.tthc));
  report.isoDocs = isoDocs.merge(store, isoDocs.parse(file.isoDocs));
  report.oldNames = mergeOldNames(store, parseOldNames(file.oldNames));
  if (STANDARDS.some((s) => s.id === file.defaultStandard)) saveDefaultStandard(store, file.defaultStandard as StandardId);
  return report;
}
