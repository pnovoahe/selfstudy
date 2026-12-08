import { findBank } from "../banks";
import { useApp } from "../context";
import { downloadJson } from "../download";
import { mistakeIds } from "../exam";
import { formatPercent, formatScore, formatWhen } from "../format";
import { activeProfile, mapActiveProfile, parseBankProgress } from "../storage";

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
  const mistakes = mistakeIds(profile, bank);

  return (
    <div className="stack">
      {notice && <p className="notice">{notice}</p>}
      <h1>Resultados</h1>
      <p className="muted">{bank.title}</p>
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
          <p className="muted">Preguntas falladas</p>
        </article>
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
          {done.map((exam) => (

              <article key={exam.id} className="card row spread">
                <div>
                  <strong>
                    {formatScore(exam.result!.score)} de {formatScore(exam.result!.maxScore)}
                  </strong>
                  <p className="muted">
                    {formatWhen(exam.submittedAt!)} · {exam.mode === "mistakes" ? "Fallos" : "Aleatorio"} ·{" "}
                    {exam.result!.correct}{" "}
                    {exam.result!.correct === 1 ? "acierto" : "aciertos"}, {exam.result!.wrong}{" "}
                    {exam.result!.wrong === 1 ? "fallo" : "fallos"}, {exam.result!.blank} en blanco
                  </p>
                </div>
                <button type="button" onClick={() => go({ name: "review", examId: exam.id })}>
                  Ver corrección
                </button>
              </article>
          ))}
        </section>
      )}
    </div>
  );
}
