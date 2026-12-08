import { findBank } from "../banks";
import { useApp } from "../context";
import { mistakeIds } from "../exam";
import { formatPercent, formatScore, formatWhen } from "../format";
import { activeProfile } from "../storage";

export function DashboardScreen() {
  const { store, go } = useApp();
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) : null;

  if (!profile || !bank) {
    return (
      <section className="card stack">
        <p>Elige primero una persona.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  const done = profile.exams
    .filter((exam) => exam.status === "done" && exam.result && exam.submittedAt)
    .slice()
    .sort((a, b) => b.submittedAt!.localeCompare(a.submittedAt!));
  const questions = done.reduce((sum, exam) => sum + exam.questionIds.length, 0);
  const correct = done.reduce((sum, exam) => sum + (exam.result?.correct ?? 0), 0);
  const average = done.length ? done.reduce((sum, exam) => sum + exam.result!.score, 0) / done.length : 0;
  const mistakes = mistakeIds(profile, bank);

  return (
    <div className="stack">
      <button className="back" type="button" onClick={() => go({ name: "home" })}>
        Inicio
      </button>
      <h1>Resultados de {profile.name}</h1>
      <section className="stats">
        <article className="card">
          <p className="stat">{done.length}</p>
          <p className="muted">Exámenes hechos</p>
        </article>
        <article className="card">
          <p className="stat">{done.length ? formatScore(average) : "—"}</p>
          <p className="muted">Nota media</p>
        </article>
        <article className="card">
          <p className="stat">{questions ? formatPercent((correct / questions) * 100) : "—"}</p>
          <p className="muted">Aciertos sobre las preguntas</p>
        </article>
        <article className="card">
          <p className="stat">{mistakes.length}</p>
          <p className="muted">Preguntas falladas en {bank.title}</p>
        </article>
      </section>
      <button
        className="primary"
        type="button"
        disabled={mistakes.length === 0}
        onClick={() => go({ name: "generate", mode: "mistakes" })}
      >
        Examen de fallos
      </button>
      {mistakes.length === 0 && <p className="muted">Las preguntas que falles aparecerán aquí para repasarlas.</p>}
      {done.length > 0 && (
        <section className="stack">
          <h2>Historial</h2>
          {done.map((exam) => {
            const owner = findBank(store, exam.bankId);
            return (
              <article key={exam.id} className="card row spread">
                <div>
                  <strong>
                    {formatScore(exam.result!.score)} de {formatScore(exam.result!.maxScore)}
                  </strong>
                  <p className="muted">
                    {formatWhen(exam.submittedAt!)} · {exam.mode === "mistakes" ? "Fallos" : "Aleatorio"} ·{" "}
                    {owner?.title ?? "Banco no disponible"} · {exam.result!.correct}{" "}
                    {exam.result!.correct === 1 ? "acierto" : "aciertos"}, {exam.result!.wrong}{" "}
                    {exam.result!.wrong === 1 ? "fallo" : "fallos"}, {exam.result!.blank} en blanco
                  </p>
                </div>
                <button type="button" onClick={() => go({ name: "review", examId: exam.id })}>
                  Ver corrección
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
