import { formatDuration } from "./format";
import { bankTiming, bestTime, mean } from "./timing";
import type { Exam } from "./types";

export function TimeStatCards({ exams, bankId }: { exams: Exam[]; bankId: string }) {
  const timing = bankTiming(exams, bankId);
  return (
    <>
      <article className="card">
        <p className="stat duration">{timing.examAverage == null ? "—" : formatDuration(timing.examAverage)}</p>
        <p className="muted">Tiempo promedio en cuestionarios</p>
      </article>
      <article className="card">
        <p className="stat duration">{timing.questionAverage == null ? "—" : formatDuration(timing.questionAverage)}</p>
        <p className="muted">Tiempo promedio en preguntas</p>
      </article>
    </>
  );
}

export function AttemptTimes({ current, samples }: { current?: number; samples: number[] }) {
  const average = mean(samples);
  const best = bestTime(samples);
  if (current == null && average == null) return null;
  return (
    <p className="muted">
      {current != null ? formatDuration(current) : "Sin tiempo"}
      {average != null ? ` · media ${formatDuration(average)}` : ""}
      {best != null ? ` · mejor ${formatDuration(best)}` : ""}
    </p>
  );
}

export function QuestionTiming({ samples }: { samples: number[] }) {
  const average = mean(samples);
  const best = bestTime(samples);
  if (average == null || best == null) return null;
  return (
    <p className="question-time">
      <span>{formatDuration(average)}</span>
      <span className="muted">Mejor {formatDuration(best)}</span>
    </p>
  );
}
