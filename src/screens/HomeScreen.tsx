import { useEffect, useState } from "react";
import { banksIn, builtinBank, findBank, parseBank } from "../banks";
import { useApp } from "../context";
import { formatScore, formatScoring, formatWhen } from "../format";
import { HINT_VERSION, activeProfile, parseStore } from "../storage";

export function HomeScreen() {
  const { store, update, go, notice, setNotice } = useApp();
  const profile = activeProfile(store);
  const banks = banksIn(store);
  const bank = profile ? findBank(store, profile.activeBankId) ?? builtinBank : null;
  const [name, setName] = useState("");
  const [otherName, setOtherName] = useState("");

  useEffect(() => {
    setName(profile?.name ?? "");
  }, [profile?.id, profile?.name]);

  const pending = profile?.exams.filter((exam) => exam.status === "pending") ?? [];
  const done = profile?.exams.filter((exam) => exam.status === "done" && exam.result) ?? [];
  const average = done.length ? done.reduce((sum, exam) => sum + exam.result!.score, 0) / done.length : 0;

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
    setOtherName("");
    setNotice(null);
  }

  return (
    <div className="stack">
      {store.dismissedHintVersion < HINT_VERSION && (
        <aside className="hint">
          <p>
            En el iPhone, abre Compartir y elige Añadir a pantalla de inicio, para que Safari conserve el progreso. En
            Android, Chrome lo guarda en este sitio: ábrelo siempre desde el mismo navegador y la misma dirección. Si
            cambias de móvil, usa Descargar progreso.
          </p>
          <button type="button" onClick={() => update((current) => ({ ...current, dismissedHintVersion: HINT_VERSION }))}>
            Entendido
          </button>
        </aside>
      )}

      {notice && <p className="notice">{notice}</p>}

      {!profile ? (
        <section className="card stack">
          <h1>Cuestionarios</h1>
          <p className="muted">Cada persona tiene su progreso en este navegador. Elige un nombre para empezar.</p>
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
      ) : (
        <>
          <section className="card stack">
            <label>
              Tu nombre
              <input
                value={name}
                autoComplete="name"
                onChange={(event) => setName(event.target.value)}
                onBlur={() => {
                  const trimmed = name.trim();
                  if (!trimmed || trimmed === profile.name) {
                    setName(profile.name);
                    return;
                  }
                  update((current) => ({
                    ...current,
                    profiles: current.profiles.map((item) => (item.id === profile.id ? { ...item, name: trimmed } : item)),
                  }));
                }}
              />
            </label>
            {store.profiles.length > 1 && (
              <label>
                Cambiar de persona
                <select
                  value={profile.id}
                  onChange={(event) => update((current) => ({ ...current, activeProfileId: event.target.value }))}
                >
                  {store.profiles.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <form
              className="inline"
              onSubmit={(event) => {
                event.preventDefault();
                createProfile(otherName);
              }}
            >
              <label>
                Otra persona
                <input value={otherName} onChange={(event) => setOtherName(event.target.value)} />
              </label>
              <button type="submit">Añadir</button>
            </form>
          </section>

          <section className="card stack">
            <label>
              Banco de preguntas
              <select
                value={bank?.id ?? builtinBank.id}
                onChange={(event) => {
                  const activeBankId = event.target.value;
                  update((current) => ({
                    ...current,
                    profiles: current.profiles.map((item) => (item.id === profile.id ? { ...item, activeBankId } : item)),
                  }));
                  setNotice(null);
                }}
              >
                {banks.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            {bank && (
              <p className="muted">
                {bank.questions.length} preguntas.
                {bank.source ? ` ${bank.source}` : ""}
              </p>
            )}
            <div className="row">
              <label className="file">
                Importar banco
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    try {
                      const imported = parseBank(JSON.parse(await file.text()) as unknown);
                      if (imported.id === builtinBank.id) {
                        setNotice("Ese identificador es el del banco incluido. Cambia el id del JSON.");
                        return;
                      }
                      update((current) => ({
                        ...current,
                        importedBanks: [...current.importedBanks.filter((item) => item.id !== imported.id), imported],
                        profiles: current.profiles.map((item) =>
                          item.id === profile.id ? { ...item, activeBankId: imported.id } : item,
                        ),
                      }));
                      setNotice(`Banco «${imported.title}» listo.`);
                    } catch (error) {
                      setNotice(error instanceof Error ? error.message : "No se ha podido leer el banco.");
                    }
                  }}
                />
              </label>
              {bank && bank.id !== builtinBank.id && (
                <button
                  type="button"
                  onClick={() => {
                    if (!window.confirm(`¿Quitar el banco «${bank.title}» de este navegador?`)) return;
                    update((current) => ({
                      ...current,
                      importedBanks: current.importedBanks.filter((item) => item.id !== bank.id),
                      profiles: current.profiles.map((item) =>
                        item.activeBankId === bank.id ? { ...item, activeBankId: builtinBank.id } : item,
                      ),
                    }));
                  }}
                >
                  Quitar banco
                </button>
              )}
            </div>
            <details>
              <summary>Formato del JSON</summary>
              <p className="muted">
                Un objeto con id, title y questions. Cada pregunta tiene id, text, cuatro options con id A, B, C y D, y
                correct con la letra de la respuesta.
              </p>
            </details>
          </section>

          <div className="actions">
            <button className="primary" type="button" onClick={() => go({ name: "generate", mode: "random" })}>
              Nuevo examen
            </button>
            <button type="button" onClick={() => go({ name: "dashboard" })}>
              Resultados
            </button>
          </div>

          {done.length > 0 && (
            <p className="muted">
              {done.length} {done.length === 1 ? "examen hecho" : "exámenes hechos"} · nota media {formatScore(average)}
            </p>
          )}

          {pending.length > 0 && (
            <section className="stack">
              <h2>Pendientes</h2>
              {pending
                .slice()
                .reverse()
                .map((exam) => {
                  const owner = findBank(store, exam.bankId);
                  const answered = exam.questionIds.filter((id) => exam.answers[id]).length;
                  return (
                    <article key={exam.id} className="card row spread">
                      <div>
                        <strong>
                          {exam.questionIds.length} preguntas · {formatScoring(exam.scoring.correct, exam.scoring.wrong)}
                        </strong>
                        <p className="muted">
                          {owner?.title ?? "Banco no disponible"} · {answered} respondidas · {formatWhen(exam.createdAt)}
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
          )}

          <section className="row">
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "progreso-cuestionarios.json";
                link.click();
                URL.revokeObjectURL(url);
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
                  if (!window.confirm("Esto sustituye el progreso guardado en este navegador. ¿Continuar?")) return;
                  try {
                    const next = parseStore(JSON.parse(await file.text()) as unknown);
                    update(() => next);
                    setNotice("Progreso restaurado.");
                    go({ name: "home" });
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : "No se ha podido restaurar el progreso.");
                  }
                }}
              />
            </label>
          </section>
        </>
      )}
    </div>
  );
}
