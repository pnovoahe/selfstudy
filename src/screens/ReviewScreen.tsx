import { findBank } from "../banks";
import { attemptText, repeatExam } from "../codes";
import { useApp } from "../context";
import { formatScore } from "../format";
import { ExamBadge } from "../icons";
import { activeProfile, mapActiveProfile } from "../storage";
import { AttemptTimes, QuestionTiming, TimeStatCards } from "../TimeStats";
import { durations, questionDurations, sameAttempts } from "../timing";
import type { OptionId, Question } from "../types";

function orderFor(order: OptionId[] | undefined, question: Question): OptionId[] {
  if (order && order.length === question.options.length && new Set(order).size === order.length) return order;
  return question.options.map((option) => option.id);
}

export function ReviewScreen({ examId }: { examId: string }) {
  const { store, update, go } = useApp();
  const profile = activeProfile(store);
  const exam = profile?.exams.find((item) => item.id === examId) ?? null;
  const bank = exam ? findBank(store, exam.bankId) : null;

  if (!profile || !exam || !bank || exam.status !== "done" || !exam.result) {
    return (
      <section className="card stack">
        <p>No hay corrección para este examen.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  const result = exam.result;

  return (
    <div className="stack">
      <section className="card stack">
        <h1 className="screen-title">
          <ExamBadge status="done" />
          <span>{exam.code}</span>
        </h1>
        <p>
          {formatScore(result.score)} de {formatScore(result.maxScore)}
        </p>
        <p className="muted">{attemptText(profile.exams, exam)}</p>
        <AttemptTimes current={exam.elapsedMs} samples={durations(sameAttempts(profile.exams, exam))} />
        <p>
          {result.correct} {result.correct === 1 ? "acierto" : "aciertos"} · {result.wrong}{" "}
          {result.wrong === 1 ? "fallo" : "fallos"} · {result.blank} en blanco
        </p>
      </section>
      <section className="stats">
        <TimeStatCards exams={profile.exams} bankId={exam.bankId} />
      </section>
      {exam.questionIds.map((questionId, index) => {
        const question = bank.questions.find((item) => item.id === questionId);
        if (!question) return null;
        const order = orderFor(exam.optionOrder[question.id], question);
        const picked = exam.answers[question.id] ?? null;
        return (
          <article key={questionId} className="card stack">
            <div className="question-head">
              <h2>
                {index + 1}. {question.text}
              </h2>
              <QuestionTiming samples={questionDurations(sameAttempts(profile.exams, exam), questionId)} />
            </div>
            {order.map((optionId, optionIndex) => {
              const choice = question.options.find((option) => option.id === optionId)!;
              const isCorrect = question.correct === optionId;
              const isPicked = picked === optionId;
              const className = isCorrect ? "option correct" : isPicked ? "option wrong" : "option";
              return (
                <p key={optionId} className={className}>
                  <span className="letter">{String.fromCharCode(65 + optionIndex)}</span>
                  <span>
                    {choice.text}
                    {isCorrect ? " · correcta" : ""}
                    {isPicked && !isCorrect ? " · tu respuesta" : ""}
                    {isPicked && isCorrect ? " · tu respuesta" : ""}
                  </span>
                </p>
              );
            })}
            {!picked && <p className="muted">Sin respuesta.</p>}
            {question.feedback && (
              <details className="feedback">
                <summary>Retroalimentación</summary>
                <div className="feedback-body">
                  <p>{question.feedback}</p>
                </div>
              </details>
            )}
          </article>
        );
      })}
      <div className="row">
        <button className="primary" type="button" onClick={() => go({ name: "dashboard" })}>
          Ver resultados
        </button>
        <button
          type="button"
          onClick={() => {
            const open = profile.exams.find(
              (item) => item.status === "pending" && item.bankId === exam.bankId && item.code === exam.code,
            );
            if (open) {
              go({ name: "exam", examId: open.id });
              return;
            }
            const copy = repeatExam(exam);
            update((current) => mapActiveProfile(current, (item) => ({ ...item, exams: [...item.exams, copy] })));
            go({ name: "exam", examId: copy.id });
          }}
        >
          Repetir
        </button>
      </div>
    </div>
  );
}
