import type { ExamResult, OptionId, Question, Scoring } from "./types";

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function grade(
  questions: Question[],
  questionIds: string[],
  answers: Record<string, OptionId | null>,
  scoring: Scoring,
): ExamResult {
  const byId = new Map(questions.map((question) => [question.id, question]));
  let correct = 0;
  let wrong = 0;
  let blank = 0;

  for (const id of questionIds) {
    const question = byId.get(id);
    if (!question) continue;
    const answer = answers[id];
    if (!answer) blank += 1;
    else if (answer === question.correct) correct += 1;
    else wrong += 1;
  }

  const total = correct + wrong + blank;
  return {
    correct,
    wrong,
    blank,
    score: round(correct * scoring.correct - wrong * scoring.wrong),
    maxScore: round(total * scoring.correct),
  };
}
