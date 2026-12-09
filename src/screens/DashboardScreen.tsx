import { findBank } from "../banks";
import { attemptText, repeatExam } from "../codes";
import { ExamBadge, ScreenTitle } from "../icons";
import { useApp } from "../context";
import { downloadJson } from "../download";
import { formatPercent, formatScore, formatWhen } from "../format";
import { activeProfile, mapActiveProfile, parseBankProgress } from "../storage";
import { AttemptTimes, TimeStatCards } from "../TimeStats";
import { durations, sameAttempts } from "../timing";
import type { Exam } from "../types";

export function DashboardScreen() {
  const { store, update, go, notice, setNotice } = useApp();
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) : null;

  if (!profile || !bank) {
    return (
      <section className="card stack">
        <p>Entra con tu nombre para ver los resultados.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  const done = profile.exams
    .filter((exam) => exam.status === "done" && exam.result && exam.submittedAt && exam.bankId === bank.id)
    .slice()
    .sort((a, b) => b.submittedAt!.localeCompare(a.submittedAt!));
  const questions = done.reduce((sum, exam) => sum + exam.questionIds.length, 0);
  const correct = done.reduce((sum, exam) => sum + (exam.result?.correct ?? 0), 0);
  const average = done.length ? done.reduce((sum, exam) => sum + exam.result!.score, 0) / done.length : 0;
  const person = profile;
  const pending = person.exams.filter((exam) => exam.status === "pending" && exam.bankId === bank.id);

  function retake(exam: Exam) {
    const open = person.exams.find(
      (item) => item.status === "pending" && item.bankId === exam.bankId && item.code === exam.code,
    );
    if (open) {
      go({ name: "exam", examId: open.id });
      return;
    }
    const copy = repeatExam(exam);
    update((current) => mapActiveProfile(current, (item) => ({ ...item, exams: [...item.exams, copy] })));
    go({ name: "exam", examId: copy.id });
  }

  return (
    <div className="stack">
      {notice && <p className="notice">{notice}</p>}
      <ScreenTitle icon="chart">Resultados</ScreenTitle>
      <p className="muted">{bank.title}</p>
      <section className="stats">
        <article className="card">
          <p className="stat">{done.length}</p>
          <p className="muted">Exámenes hechos</p>
        </article>
        <article className="card">
          <p className="stat">{pending.length}</p>
          <p className="muted">Exámenes pendientes</p>
        </article>
        <article className="card">
          <p className="stat">{done.length ? formatScore(average) : "—"}</p>
          <p className="muted">Nota media</p>
        </article>
        <article className="card">
          <p className="stat">{questions ? formatPercent((correct / questions) * 100) : "—"}</p>
          <p className="muted">Aciertos</p>
        </article>
        <TimeStatCards exams={person.exams} bankId={bank.id} />
      </section>
      <div className="row">
        <button
          type="button"
          onClick={() => {
            const exams = profile.exams.filter((exam) => exam.bankId === bank.id);
            downloadJson(`progreso-${bank.id}.json`, { version: 1, kind: "bank-progress", bankId: bank.id, exams });
          }}
        >
          Descargar progreso
        </button>
        <label className="file">
          Restaurar progreso
          <input
            type="file"
            accept="application/json,.json"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              try {
                const progress = parseBankProgress(JSON.parse(await file.text()) as unknown);
                if (progress.bankId !== bank.id) {
                  setNotice("Este archivo es de otro banco. Elígelo en Banco de preguntas y vuelve a restaurar.");
                  return;
                }
                if (!window.confirm("Esto sustituye los exámenes de este banco. ¿Continuar?")) return;
                update((current) =>
                  mapActiveProfile(current, (item) => ({
                    ...item,
                    exams: [...item.exams.filter((exam) => exam.bankId !== bank.id), ...progress.exams],
                  })),
                );
                setNotice("Progreso de este banco restaurado.");
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "No se ha podido restaurar el progreso.");
              }
            }}
          />
        </label>
      </div>
      {done.length > 0 && (
        <section className="stack">
          <h2>Historial</h2>
          {done.map((exam) => (
              <article key={exam.id} className="card row spread">
                <div>
                  <div className="exam-heading">
                    <ExamBadge status="done" />
                    <strong>{exam.code}</strong>
                  </div>
                  <p className="muted">
                    {attemptText(person.exams, exam)} · {formatScore(exam.result!.score)} de {formatScore(exam.result!.maxScore)}
                  </p>
                  <AttemptTimes current={exam.elapsedMs} samples={durations(sameAttempts(person.exams, exam))} />
                  <p className="muted">
                    {formatWhen(exam.submittedAt!)} · {exam.mode === "mistakes" ? "Con fallos" : "Aleatorio"} ·{" "}
                    {exam.result!.correct}{" "}
                    {exam.result!.correct === 1 ? "acierto" : "aciertos"}, {exam.result!.wrong}{" "}
                    {exam.result!.wrong === 1 ? "fallo" : "fallos"}, {exam.result!.blank} en blanco
                  </p>
                </div>
                <div className="row">
                  <button type="button" onClick={() => go({ name: "review", examId: exam.id })}>
                    Corrección
                  </button>
                  <button type="button" onClick={() => retake(exam)}>
                    Repetir
                  </button>
                </div>
              </article>
          ))}
        </section>
      )}
    </div>
  );
}
