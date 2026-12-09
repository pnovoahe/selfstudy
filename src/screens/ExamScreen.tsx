import { useState } from "react";
import { findBank } from "../banks";
import { useApp } from "../context";
import { formatDuration } from "../format";
import { ExamBadge } from "../icons";
import { grade } from "../scoring";
import { activeProfile, mapExam } from "../storage";
import type { OptionId, Question } from "../types";
import { useExamClock } from "../useExamClock";

function orderFor(order: OptionId[] | undefined, question: Question): OptionId[] {
  if (order && order.length === question.options.length && new Set(order).size === order.length) return order;
  return question.options.map((option) => option.id);
}

export function ExamScreen({ examId }: { examId: string }) {
  const { store, update, go } = useApp();
  const profile = activeProfile(store);
  const exam = profile?.exams.find((item) => item.id === examId) ?? null;
  const bank = exam ? findBank(store, exam.bankId) : null;
  const [index, setIndex] = useState(0);
  const clockQuestionId = exam?.status === "pending" ? (exam.questionIds[index] ?? "") : "";
  const flushClock = useExamClock(examId, clockQuestionId, clockQuestionId !== "");

  if (!exam || !bank) {
    return (
      <section className="card stack">
        <p>Este examen ya no está disponible.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  if (exam.status === "done") {
    return (
      <section className="card stack">
        <p>Este examen ya está entregado.</p>
        <button className="primary" type="button" onClick={() => go({ name: "review", examId })}>
          Corrección
        </button>
      </section>
    );
  }

  const questions = exam.questionIds.map((id) => bank.questions.find((question) => question.id === id) ?? null);
  if (questions.some((question) => question === null)) {
    return (
      <section className="card stack">
        <p>Este examen usa preguntas que ya no están en el banco.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  const question = questions[index]!;
  const order = orderFor(exam.optionOrder[question.id], question);
  const answered = exam.questionIds.filter((id) => exam.answers[id]).length;

  function choose(optionId: OptionId) {
    update((current) =>
      mapExam(current, examId, (item) => ({
        ...item,
        answers: {
          ...item.answers,
          [question.id]: item.answers[question.id] === optionId ? null : optionId,
        },
      })),
    );
  }

  function submit() {
    const blanks = exam!.questionIds.filter((id) => !exam!.answers[id]).length;
    if (blanks > 0) {
      const label = blanks === 1 ? "Hay 1 pregunta sin responder." : `Hay ${blanks} preguntas sin responder.`;
      if (!window.confirm(`${label} ¿Entregar igualmente?`)) return;
    }
    flushClock();
    const result = grade(bank!.questions, exam!.questionIds, exam!.answers, exam!.scoring);
    update((current) =>
      mapExam(current, examId, (item) => ({
        ...item,
        status: "done",
        submittedAt: new Date().toISOString(),
        result,
      })),
    );
    go({ name: "review", examId });
  }

  return (
    <div className="stack">
      <button className="back" type="button" onClick={() => go({ name: "home" })}>
        Guardar y salir
      </button>
      <h1 className="screen-title">
        <ExamBadge status="pending" />
        <span>{exam.code}</span>
      </h1>
      <div className="exam-toolbar">
        <p className="muted">
          Pregunta {index + 1} de {questions.length} · {answered} respondidas
        </p>
        <p className="timer">{formatDuration(exam.elapsedMs ?? 0)}</p>
      </div>
      <div className="pills" aria-label="Preguntas del examen">
        {exam.questionIds.map((id, pillIndex) => (
          <button
            key={id}
            type="button"
            className={`pill${pillIndex === index ? " current" : ""}${exam.answers[id] ? " answered" : ""}`}
            onClick={() => setIndex(pillIndex)}
          >
            {pillIndex + 1}
          </button>
        ))}
      </div>
      <p className="stem">{question.text}</p>
      <div className="stack">
        {order.map((optionId, optionIndex) => {
          const choice = question.options.find((option) => option.id === optionId)!;
          const selected = exam.answers[question.id] === optionId;
          return (
            <button
              key={optionId}
              type="button"
              className={`option${selected ? " selected" : ""}`}
              aria-pressed={selected}
              onClick={() => choose(optionId)}
            >
              <span className="letter">{String.fromCharCode(65 + optionIndex)}</span>
              <span>{choice.text}</span>
            </button>
          );
        })}
      </div>
      <div className="bar">
        <button type="button" disabled={index === 0} onClick={() => setIndex((current) => current - 1)}>
          Anterior
        </button>
        <button type="button" disabled={index === questions.length - 1} onClick={() => setIndex((current) => current + 1)}>
          Siguiente
        </button>
        <button
          className="primary"
          type="button"
          onClick={submit}
        >
          Entregar
        </button>
      </div>
    </div>
  );
}
