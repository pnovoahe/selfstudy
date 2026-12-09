export const LETTERS = ["A", "B", "C", "D"] as const;

export type OptionId = (typeof LETTERS)[number];

export type Choice = {
  id: OptionId;
  text: string;
};

export type Question = {
  id: string;
  text: string;
  options: Choice[];
  correct: OptionId;
  feedback?: string;
};

export type Bank = {
  id: string;
  title: string;
  source?: string;
  questions: Question[];
};

export type Scoring = {
  correct: number;
  wrong: number;
};

export type ExamMode = "random" | "mistakes";

export type ExamResult = {
  correct: number;
  wrong: number;
  blank: number;
  score: number;
  maxScore: number;
};

export type Exam = {
  id: string;
  code: string;
  bankId: string;
  createdAt: string;
  questionIds: string[];
  optionOrder: Record<string, OptionId[]>;
  scoring: Scoring;
  mode: ExamMode;
  status: "pending" | "done";
  answers: Record<string, OptionId | null>;
  elapsedMs?: number;
  questionMs?: Record<string, number>;
  submittedAt?: string;
  result?: ExamResult;
};

export type Setup = {
  questionsPerExam: number;
  examCount: number;
  scoring: Scoring;
  shuffle: boolean;
};

export type Profile = {
  id: string;
  name: string;
  activeBankId: string;
  exams: Exam[];
};

export type Store = {
  version: 1;
  profiles: Profile[];
  activeProfileId: string | null;
  importedBanks: Bank[];
  dismissedHintVersion: number;
  lastSetup: Setup;
};

export type View =
  | { name: "home" }
  | { name: "bank" }
  | { name: "generate" }
  | { name: "exam"; examId: string }
  | { name: "review"; examId: string }
  | { name: "dashboard" };
