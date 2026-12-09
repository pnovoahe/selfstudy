import { useState } from "react";
import { builtinBank, findBank } from "../banks";
import { attemptText } from "../codes";
import { ExamBadge, ScreenTitle } from "../icons";
import { useApp } from "../context";
import { formatDuration, formatScore, formatScoring, formatWhen } from "../format";
import { HINT_VERSION, activeProfile } from "../storage";

export function HomeScreen() {
  const { store, update, go, notice, setNotice } = useApp();
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) ?? builtinBank : null;
  const [name, setName] = useState("");

  function createProfile(nextName: string) {
    const trimmed = nextName.trim();
    if (!trimmed) {
      setNotice("Escribe un nombre.");
      return;
    }
    const id = crypto.randomUUID();
    update((current) => ({
      ...current,
      profiles: [...current.profiles, { id, name: trimmed, activeBankId: builtinBank.id, exams: [] }],
      activeProfileId: id,
    }));
    setNotice(null);
  }

  if (!profile || !bank) {
    return (
      <div className="stack">
        {notice && <p className="notice">{notice}</p>}
        <section className="card stack">
          <h1>Cuestionarios</h1>
          <p className="muted">Escribe tu nombre para empezar.</p>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              createProfile(name);
            }}
          >
            <label>
              Tu nombre
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </label>
            <button className="primary" type="submit">
              Entrar
            </button>
          </form>
        </section>
      </div>
    );
  }

  const pending = profile.exams.filter((exam) => exam.status === "pending" && exam.bankId === bank.id);
  const done = profile.exams.filter((exam) => exam.status === "done" && exam.result && exam.bankId === bank.id);
  const average = done.length ? done.reduce((sum, exam) => sum + exam.result!.score, 0) / done.length : 0;

  return (
    <div className="stack">
      {store.dismissedHintVersion < HINT_VERSION && (
        <aside className="hint">
          <p>
            En el iPhone, abre Compartir y elige Añadir a pantalla de inicio, para que Safari conserve el progreso. En
            Android, Chrome lo guarda en este sitio: ábrelo siempre desde el mismo navegador y la misma dirección. Si
            cambias de móvil, en Resultados usa Descargar progreso.
          </p>
          <button type="button" onClick={() => update((current) => ({ ...current, dismissedHintVersion: HINT_VERSION }))}>
            Entendido
          </button>
        </aside>
      )}

      {notice && <p className="notice">{notice}</p>}

      <ScreenTitle icon="home">Inicio</ScreenTitle>
      <section className="card stack">
        <h2>{bank.title}</h2>
        <p className="muted">{bank.questions.length} preguntas.</p>
        {done.length > 0 && (
          <p className="muted">
            {done.length} {done.length === 1 ? "examen hecho" : "exámenes hechos"} · nota media {formatScore(average)}
          </p>
        )}
      </section>

      {pending.length > 0 ? (
        <section className="stack">
          <h2>Pendientes</h2>
          {pending
            .slice()
            .reverse()
            .map((exam) => {
              const answered = exam.questionIds.filter((id) => exam.answers[id]).length;
              const attempts = attemptText(profile.exams, exam);
              return (
                <article key={exam.id} className="card row spread">
                  <div>
                    <div className="exam-heading">
                      <ExamBadge status="pending" />
                      <strong>{exam.code}</strong>
                    </div>
                    <p className="muted">
                      {exam.questionIds.length} preguntas · {formatScoring(exam.scoring.correct, exam.scoring.wrong)}
                    </p>
                    <p className="muted">
                      {answered} respondidas · {formatWhen(exam.createdAt)}
                      {exam.elapsedMs ? ` · ${formatDuration(exam.elapsedMs)} en pausa` : ""}
                      {attempts ? ` · ${attempts}` : ""}
                    </p>
                  </div>
                  <div className="row">
                    <button className="primary" type="button" onClick={() => go({ name: "exam", examId: exam.id })}>
                      Continuar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm("¿Descartar este examen sin entregarlo?")) return;
                        update((current) => ({
                          ...current,
                          profiles: current.profiles.map((item) =>
                            item.id === profile.id
                              ? { ...item, exams: item.exams.filter((candidate) => candidate.id !== exam.id) }
                              : item,
                          ),
                        }));
                      }}
                    >
                      Descartar
                    </button>
                  </div>
                </article>
              );
            })}
        </section>
      ) : (
        <p className="muted">Abre el menú para crear una tanda o ver los resultados de este banco.</p>
      )}
    </div>
  );
}
