import { banksIn } from "./banks";
import type { Bank, Exam, Store } from "./types";

const SKIP = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "e",
  "o",
  "u",
  "en",
  "a",
  "al",
  "un",
  "una",
  "unos",
  "unas",
  "para",
  "por",
  "con",
  "su",
  "sus",
  "que",
  "se",
  "es",
  "lo",
]);

const CODE_RE = /^[A-Z0-9]{2,5}-\d+$/;

export function bankAcronym(title: string): string {
  const words = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 2 && !SKIP.has(word.toLowerCase()));
  const letters = words.map((word) => word[0]!.toUpperCase()).join("").slice(0, 5);
  if (letters.length >= 2) return letters;
  const compact = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  return compact.slice(0, 4) || "EXAM";
}

export function nextCodes(exams: Exam[], acronym: string, count: number): string[] {
  const pattern = new RegExp(`^${acronym}-(\\d+)$`);
  let max = 0;
  for (const exam of exams) {
    const match = pattern.exec(exam.code);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return Array.from({ length: count }, (_, index) => `${acronym}-${max + 1 + index}`);
}

export function repeatExam(exam: Exam): Exam {
  return {
    id: crypto.randomUUID(),
    code: exam.code,
    bankId: exam.bankId,
    createdAt: new Date().toISOString(),
    questionIds: [...exam.questionIds],
    optionOrder: { ...exam.optionOrder },
    scoring: { ...exam.scoring },
    mode: exam.mode,
    status: "pending",
    answers: {},
  };
}

export function attemptText(exams: Exam[], exam: Exam): string {
  const finished = exams
    .filter((item) => item.bankId === exam.bankId && item.code === exam.code && item.status === "done" && item.submittedAt)
    .sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!) || a.id.localeCompare(b.id));
  if (exam.status === "pending") {
    if (finished.length === 0) return "";
    return finished.length === 1 ? "1 intento hecho" : `${finished.length} intentos hechos`;
  }
  const place = Math.max(1, finished.findIndex((item) => item.id === exam.id) + 1);
  if (finished.length <= 1) return "1 intento";
  return `Intento ${place} de ${finished.length}`;
}

export function withCodes(store: Store): Store {
  const banks = banksIn(store);
  let changed = false;
  const profiles = store.profiles.map((profile) => {
    const exams = fillCodes(profile.exams, banks);
    if (exams === profile.exams) return profile;
    changed = true;
    return { ...profile, exams };
  });
  return changed ? { ...store, profiles } : store;
}

function fillCodes(exams: Exam[], banks: Bank[]): Exam[] {
  if (exams.every((exam) => CODE_RE.test(exam.code))) return exams;
  const order = [...exams].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const max = new Map<string, number>();
  for (const exam of order) {
    const match = /^([A-Z0-9]{2,5})-(\d+)$/.exec(exam.code);
    if (!match) continue;
    max.set(match[1]!, Math.max(max.get(match[1]!) ?? 0, Number(match[2])));
  }
  const assigned = new Map<string, string>();
  for (const exam of order) {
    if (CODE_RE.test(exam.code)) {
      assigned.set(exam.id, exam.code);
      continue;
    }
    const bank = banks.find((item) => item.id === exam.bankId);
    const acronym = bankAcronym(bank?.title ?? "Examen");
    const number = (max.get(acronym) ?? 0) + 1;
    max.set(acronym, number);
    assigned.set(exam.id, `${acronym}-${number}`);
  }
  return exams.map((exam) => ({ ...exam, code: assigned.get(exam.id) ?? exam.code }));
}
