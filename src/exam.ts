import type { Bank, ExamMode, OptionId, Profile } from "./types";

export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export function batchWarning(poolSize: number, perExam: number, examCount: number): string | null {
  if (poolSize === 0) return "No hay preguntas para este examen.";
  if (perExam > poolSize) {
    const available = poolSize === 1 ? "1 pregunta disponible" : `${poolSize} preguntas disponibles`;
    const each = poolSize === 1 ? "1 pregunta" : `${poolSize} preguntas`;
    return `Solo hay ${available}. Cada examen tendrá ${each}.`;
  }
  if (perExam * examCount > poolSize) {
    return "No llegan preguntas distintas para toda la tanda. Algunas se repetirán en exámenes distintos.";
  }
  return null;
}

export function planBatch(pool: string[], perExam: number, examCount: number): string[][] {
  if (pool.length === 0 || perExam < 1 || examCount < 1) return [];
  const size = Math.min(perExam, pool.length);
  let bag = shuffle(pool);
  const sets: string[][] = [];
  for (let index = 0; index < examCount; index += 1) {
    if (bag.length < size) {
      const pending = new Set(bag);
      bag = bag.concat(shuffle(pool.filter((id) => !pending.has(id))));
    }
    sets.push(bag.slice(0, size));
    bag = bag.slice(size);
  }
  return sets;
}

export function mistakeIds(profile: Profile, bank: Bank): string[] {
  const questions = new Map(bank.questions.map((question) => [question.id, question]));
  const exams = profile.exams
    .filter((exam) => exam.status === "done" && exam.bankId === bank.id && exam.submittedAt)
    .slice()
    .sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!));
  const latest = new Map<string, OptionId>();
  for (const exam of exams) {
    for (const id of exam.questionIds) {
      const answer = exam.answers[id];
      if (!answer || !questions.has(id)) continue;
      latest.set(id, answer);
    }
  }
  const ids: string[] = [];
  for (const [id, answer] of latest) {
    if (answer !== questions.get(id)!.correct) ids.push(id);
  }
  return ids;
}

export function poolFor(mode: ExamMode, profile: Profile, bank: Bank): string[] {
  if (mode === "mistakes") return mistakeIds(profile, bank);
  return bank.questions.map((question) => question.id);
}
