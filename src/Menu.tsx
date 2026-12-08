import { banksIn, builtinBank, findBank, parseBank } from "./banks";
import { useApp } from "./context";
import { mapActiveProfile, parseBankProgress } from "./storage";

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function Menu({ onClose }: { onClose: () => void }) {
  const { store, update, go, setNotice } = useApp();
  const profile = store.profiles.find((item) => item.id === store.activeProfileId) ?? null;
  if (!profile) return null;
  const banks = banksIn(store);
  const bank = findBank(store, profile.activeBankId) ?? builtinBank;

  function selectBank(activeBankId: string) {
    update((current) =>
      mapActiveProfile(current, (item) => ({
        ...item,
        activeBankId,
      })),
    );
    setNotice(null);
  }

  return (
    <div className="drawer" role="dialog" aria-label="Menú">
      <div className="drawer-head">
        <strong>Menú</strong>
        <button className="back" type="button" onClick={onClose}>
          Cerrar
        </button>
      </div>

      <label>
        Banco de preguntas
        <select value={bank.id} onChange={(event) => selectBank(event.target.value)}>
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
      <label className="file menu-item">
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
      <button className="menu-item" type="button" onClick={() => downloadJson(`banco-${bank.id}.json`, bank)}>
        Descargar este banco
      </button>
      {bank.id !== builtinBank.id && (
        <button
          className="menu-item"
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
          }}
        >
          Quitar este banco
        </button>
      )}
      <details>
        <summary>Formato del JSON</summary>
        <p className="muted">
          Un objeto con id, title y questions. Cada pregunta tiene id, text, cuatro options con id A, B, C y D, y correct
          con la letra de la respuesta.
        </p>
      </details>

      <button
        className="menu-item primary"
        type="button"
        onClick={() => {
          onClose();
          go({ name: "generate", mode: "random" });
        }}
      >
        Nueva tanda
      </button>
      <button
        className="menu-item"
        type="button"
        onClick={() => {
          onClose();
          go({ name: "dashboard" });
        }}
      >
        Resultados
      </button>
      <button
        className="menu-item"
        type="button"
        onClick={() => {
          const exams = profile.exams.filter((exam) => exam.bankId === bank.id);
          downloadJson(`progreso-${bank.id}.json`, { version: 1, kind: "bank-progress", bankId: bank.id, exams });
        }}
      >
        Descargar progreso de este banco
      </button>
      <label className="file menu-item">
        Restaurar progreso de este banco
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
                setNotice("Este archivo es de otro banco. Selecciónalo en el menú y vuelve a restaurar.");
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
              onClose();
              go({ name: "home" });
            } catch (error) {
              setNotice(error instanceof Error ? error.message : "No se ha podido restaurar el progreso.");
            }
          }}
        />
      </label>
      <button
        className="menu-item danger"
        type="button"
        onClick={() => {
          if (!window.confirm("Esto borra tu nombre y todos los exámenes. Los bancos de preguntas se quedan. ¿Continuar?")) {
            return;
          }
          update((current) => ({
            ...current,
            profiles: [],
            activeProfileId: null,
          }));
          setNotice(null);
          onClose();
          go({ name: "home" });
        }}
      >
        Empezar de nuevo
      </button>
    </div>
  );
}
