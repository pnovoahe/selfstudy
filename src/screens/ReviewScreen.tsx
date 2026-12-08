import { findBank } from "../banks";
import { useApp } from "../context";
import { formatScore } from "../format";
import { activeProfile } from "../storage";
import type { OptionId, Question } from "../types";

function orderFor(order: OptionId[] | undefined, question: Question): OptionId[] {
  if (order && order.length === question.options.length && new Set(order).size === order.length) return order;
  return question.options.map((option) => option.id);
}

export function ReviewScreen({ examId }: { examId: string }) {
  const { store, go } = useApp();
  const profile = activeProfile(store);
  const exam = profile?.exams.find((item) => item.id === examId) ?? null;
  const bank = exam ? findBank(store, exam.bankId) : null;

  if (!exam || !bank || exam.status !== "done" || !exam.result) {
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
      <button className="back" type="button" onClick={() => go({ name: "home" })}>
        Inicio
      </button>
      <section className="card stack">
        <h1>
          {formatScore(result.score)} de {formatScore(result.maxScore)}
        </h1>
        <p>
          {result.correct} {result.correct === 1 ? "acierto" : "aciertos"} · {result.wrong}{" "}
          {result.wrong === 1 ? "fallo" : "fallos"} · {result.blank} en blanco
        </p>
      </section>
      {exam.questionIds.map((questionId, index) => {
        const question = bank.questions.find((item) => item.id === questionId);
        if (!question) return null;
        const order = orderFor(exam.optionOrder[question.id], question);
        const picked = exam.answers[question.id] ?? null;
        return (
          <article key={questionId} className="card stack">
            <h2>
              {index + 1}. {question.text}
            </h2>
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
          </article>
        );
      })}
      <button className="primary" type="button" onClick={() => go({ name: "dashboard" })}>
        Ver resultados
      </button>
    </div>
  );
}
