import { parseBank } from "./banks";
import { withCodes } from "./codes";
import { addElapsed } from "./timing";
import type { Exam, ExamMode, OptionId, Profile, Scoring, Setup, Store } from "./types";
import { LETTERS } from "./types";

const KEY = "selfstudy.v1";

export const HINT_VERSION = 2;

export const defaultSetup: Setup = {
  questionsPerExam: 10,
  examCount: 1,
  scoring: { correct: 1, wrong: 0.33 },
  shuffle: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionId(value: unknown): value is OptionId {
  return typeof value === "string" && LETTERS.includes(value as OptionId);
}

function parseMillis(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

function parseTiming(value: Record<string, unknown>, questionIds: string[]): Pick<Exam, "elapsedMs" | "questionMs"> {
  const elapsedMs = parseMillis(value.elapsedMs);
  const questionMs: Record<string, number> = {};
  if (isRecord(value.questionMs)) {
    for (const questionId of questionIds) {
      const ms = parseMillis(value.questionMs[questionId]);
      if (ms !== undefined) questionMs[questionId] = ms;
    }
  }
  return {
    ...(elapsedMs !== undefined ? { elapsedMs } : {}),
    ...(Object.keys(questionMs).length > 0 ? { questionMs } : {}),
  };
}

function parseScoring(value: unknown): Scoring {
  if (!isRecord(value) || typeof value.correct !== "number" || typeof value.wrong !== "number") {
    throw new Error("La puntuación del archivo no es válida.");
  }
  if (!Number.isFinite(value.correct) || !Number.isFinite(value.wrong) || value.correct < 0 || value.wrong < 0) {
    throw new Error("La puntuación del archivo no es válida.");
  }
  return { correct: value.correct, wrong: value.wrong };
}

function parseSetup(value: unknown): Setup {
  if (!isRecord(value)) return defaultSetup;
  const scoring = parseScoring(value.scoring);
  if (
    typeof value.questionsPerExam !== "number" ||
    typeof value.examCount !== "number" ||
    typeof value.shuffle !== "boolean"
  ) {
    return defaultSetup;
  }
  return {
    questionsPerExam: value.questionsPerExam,
    examCount: value.examCount,
    scoring,
    shuffle: value.shuffle,
  };
}

function parseExam(value: unknown): Exam {
  if (!isRecord(value)) throw new Error("Hay un examen ilegible en el progreso.");
  if (typeof value.id !== "string" || typeof value.bankId !== "string" || typeof value.createdAt !== "string") {
    throw new Error("Hay un examen ilegible en el progreso.");
  }
  if (value.mode !== "random" && value.mode !== "mistakes") {
    throw new Error("Hay un examen ilegible en el progreso.");
  }
  if (value.status !== "pending" && value.status !== "done") {
    throw new Error("Hay un examen ilegible en el progreso.");
  }
  if (!Array.isArray(value.questionIds) || value.questionIds.some((id) => typeof id !== "string")) {
    throw new Error("Hay un examen ilegible en el progreso.");
  }
  if (!isRecord(value.optionOrder) || !isRecord(value.answers)) {
    throw new Error("Hay un examen ilegible en el progreso.");
  }

  const optionOrder: Record<string, OptionId[]> = {};
  for (const [questionId, order] of Object.entries(value.optionOrder)) {
    if (!Array.isArray(order) || order.length !== 4 || !order.every(isOptionId)) {
      throw new Error("Hay un examen ilegible en el progreso.");
    }
    optionOrder[questionId] = order;
  }

  const answers: Record<string, OptionId | null> = {};
  for (const [questionId, answer] of Object.entries(value.answers)) {
    if (answer !== null && !isOptionId(answer)) {
      throw new Error("Hay un examen ilegible en el progreso.");
    }
    answers[questionId] = answer;
  }

  const questionIds = value.questionIds as string[];
  const exam: Exam = {
    id: value.id,
    code: typeof value.code === "string" ? value.code.trim() : "",
    bankId: value.bankId,
    createdAt: value.createdAt,
    questionIds,
    optionOrder,
    scoring: parseScoring(value.scoring),
    mode: value.mode as ExamMode,
    status: value.status,
    answers,
    ...parseTiming(value, questionIds),
  };

  if (value.status === "done") {
    if (typeof value.submittedAt !== "string" || !isRecord(value.result)) {
      throw new Error("Hay un examen entregado sin resultado.");
    }
    const result = value.result;
    const numbers = [result.correct, result.wrong, result.blank, result.score, result.maxScore];
    if (numbers.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
      throw new Error("Hay un examen entregado sin resultado.");
    }
    exam.submittedAt = value.submittedAt;
    exam.result = {
      correct: result.correct as number,
      wrong: result.wrong as number,
      blank: result.blank as number,
      score: result.score as number,
      maxScore: result.maxScore as number,
    };
  }

  return exam;
}

export function parseBankProgress(value: unknown): { bankId: string; exams: Exam[] } {
  if (!isRecord(value) || value.kind !== "bank-progress" || value.version !== 1) {
    throw new Error("Este archivo no es el progreso de un banco.");
  }
  if (typeof value.bankId !== "string" || !Array.isArray(value.exams)) {
    throw new Error("Este archivo no es el progreso de un banco.");
  }
  return { bankId: value.bankId, exams: value.exams.map(parseExam) };
}

function parseProfile(value: unknown): Profile {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string" || typeof value.activeBankId !== "string") {
    throw new Error("Hay un perfil ilegible en el progreso.");
  }
  if (!Array.isArray(value.exams)) throw new Error("Hay un perfil ilegible en el progreso.");
  return {
    id: value.id,
    name: value.name,
    activeBankId: value.activeBankId,
    exams: value.exams.map(parseExam),
  };
}

export function emptyStore(): Store {
  return {
    version: 1,
    profiles: [],
    activeProfileId: null,
    importedBanks: [],
    dismissedHintVersion: 0,
    lastSetup: defaultSetup,
  };
}

export function parseStore(value: unknown): Store {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.profiles) || !Array.isArray(value.importedBanks)) {
    throw new Error("El archivo de progreso no tiene el formato esperado.");
  }
  const profiles = value.profiles.map(parseProfile);
  const activeProfileId = typeof value.activeProfileId === "string" ? value.activeProfileId : null;
  if (activeProfileId && !profiles.some((profile) => profile.id === activeProfileId)) {
    throw new Error("El archivo de progreso señala un perfil que no existe.");
  }
  return {
    version: 1,
    profiles,
    activeProfileId: activeProfileId ?? profiles[0]?.id ?? null,
    importedBanks: value.importedBanks.map(parseBank),
    dismissedHintVersion:
      typeof value.dismissedHintVersion === "number"
        ? value.dismissedHintVersion
        : value.dismissedHomeHint === true
          ? 1
          : 0,
    lastSetup: parseSetup(value.lastSetup),
  };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    return withCodes(parseStore(JSON.parse(raw)));
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: Store): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function commitExamTime(examId: string, questionId: string, deltaMs: number): void {
  if (deltaMs <= 0) return;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const store = withCodes(parseStore(JSON.parse(raw) as unknown));
    saveStore(mapExam(store, examId, (exam) => addElapsed(exam, questionId, deltaMs)));
  } catch {
    return;
  }
}

export function activeProfile(store: Store): Profile | null {
  return store.profiles.find((profile) => profile.id === store.activeProfileId) ?? null;
}

export function mapActiveProfile(store: Store, mapper: (profile: Profile) => Profile): Store {
  const profile = activeProfile(store);
  if (!profile) return store;
  return {
    ...store,
    profiles: store.profiles.map((item) => (item.id === profile.id ? mapper(item) : item)),
  };
}

export function mapExam(store: Store, examId: string, mapper: (exam: Exam) => Exam): Store {
  return mapActiveProfile(store, (profile) => ({
    ...profile,
    exams: profile.exams.map((exam) => (exam.id === examId ? mapper(exam) : exam)),
  }));
}
