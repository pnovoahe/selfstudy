import type { Exam } from "./types";

export function addElapsed(exam: Exam, questionId: string, deltaMs: number): Exam {
  if (exam.status !== "pending" || deltaMs <= 0 || !questionId || !exam.questionIds.includes(questionId)) return exam;
  return {
    ...exam,
    elapsedMs: (exam.elapsedMs ?? 0) + deltaMs,
    questionMs: {
      ...exam.questionMs,
      [questionId]: (exam.questionMs?.[questionId] ?? 0) + deltaMs,
    },
  };
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function bestTime(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.min(...values);
}

export function sameAttempts(exams: Exam[], exam: Exam): Exam[] {
  return exams.filter(
    (item) => item.bankId === exam.bankId && item.code === exam.code && item.status === "done" && item.submittedAt,
  );
}

export function durations(exams: Exam[]): number[] {
  return exams.flatMap((exam) => (typeof exam.elapsedMs === "number" ? [exam.elapsedMs] : []));
}

export function questionDurations(exams: Exam[], questionId: string): number[] {
  return exams.flatMap((exam) => {
    const ms = exam.questionMs?.[questionId];
    return typeof ms === "number" ? [ms] : [];
  });
}

export function bankTiming(exams: Exam[], bankId: string): { examAverage: number | null; questionAverage: number | null } {
  const done = exams.filter(
    (exam) => exam.status === "done" && exam.bankId === bankId && typeof exam.elapsedMs === "number" && exam.questionIds.length > 0,
  );
  const totalMs = done.reduce((sum, exam) => sum + (exam.elapsedMs ?? 0), 0);
  const totalQuestions = done.reduce((sum, exam) => sum + exam.questionIds.length, 0);
  return {
    examAverage: mean(done.map((exam) => exam.elapsedMs ?? 0)),
    questionAverage: totalQuestions > 0 ? totalMs / totalQuestions : null,
  };
}
