import { banksIn, builtinBank, findBank, isBuiltinBank, parseBank } from "../banks";
import { ScreenTitle } from "../icons";
import { useApp } from "../context";
import { downloadJson } from "../download";
import { activeProfile, mapActiveProfile } from "../storage";

export function BankScreen() {
  const { store, update, go, notice, setNotice } = useApp();
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) ?? builtinBank : null;

  if (!profile || !bank) {
    return (
      <section className="card stack">
        <p>Entra con tu nombre para elegir un banco.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Inicio
        </button>
      </section>
    );
  }

  const banks = banksIn(store);

  return (
    <div className="stack">
      {notice && <p className="notice">{notice}</p>}
      <section className="card stack">
        <ScreenTitle icon="book">Banco de preguntas</ScreenTitle>
        <label>
          Banco
          <select
            value={bank.id}
            onChange={(event) => {
              const activeBankId = event.target.value;
              update((current) => mapActiveProfile(current, (item) => ({ ...item, activeBankId })));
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
        <p className="muted">
          {bank.questions.length} preguntas.
          {bank.source ? ` ${bank.source}` : ""}
        </p>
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
                  if (isBuiltinBank(imported.id)) {
                    setNotice("Ese identificador es el de un banco incluido. Cambia el id del JSON.");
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
          <button type="button" onClick={() => downloadJson(`banco-${bank.id}.json`, bank)}>
            Descargar este banco
          </button>
          {!isBuiltinBank(bank.id) && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`¿Quitar el banco «${bank.title}»? Sus exámenes se quedan guardados.`)) return;
                update((current) => ({
                  ...current,
                  importedBanks: current.importedBanks.filter((item) => item.id !== bank.id),
                  profiles: current.profiles.map((item) =>
                    item.activeBankId === bank.id ? { ...item, activeBankId: builtinBank.id } : item,
                  ),
                }));
                setNotice(null);
              }}
            >
              Quitar este banco
            </button>
          )}
        </div>
      </section>
      <section className="card stack">
        <h2>Formato del JSON</h2>
        <p className="muted">
          El archivo es un objeto con id, title y questions. Cada pregunta tiene id, text, cuatro options con id A, B, C
          y D, y correct con la letra de la respuesta. feedback es opcional: un texto que se muestra al corregir.
        </p>
        <pre className="sample">{`{
  "id": "mi-banco",
  "title": "Mi temario",
  "questions": [
    {
      "id": "p-001",
      "text": "Enunciado",
      "options": [
        { "id": "A", "text": "…" },
        { "id": "B", "text": "…" },
        { "id": "C", "text": "…" },
        { "id": "D", "text": "…" }
      ],
      "correct": "C",
      "feedback": "Pregunta 1, página 3"
    }
  ]
}`}</pre>
      </section>
    </div>
  );
}
