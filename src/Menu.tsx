import { useState } from "react";
import { useApp } from "./context";

export function Menu({ onClose }: { onClose: () => void }) {
  const { update, go, setNotice } = useApp();
  const [confirmingReset, setConfirmingReset] = useState(false);

  function open(next: () => void) {
    onClose();
    next();
  }

  return (
    <div className="drawer" role="dialog" aria-label="Menú">
      <div className="drawer-head">
        <strong>Menú</strong>
        <button className="back" type="button" onClick={onClose}>
          Cerrar
        </button>
      </div>
      <button className="menu-item" type="button" onClick={() => open(() => go({ name: "home" }))}>
        Inicio
      </button>
      <button className="menu-item" type="button" onClick={() => open(() => go({ name: "bank" }))}>
        Banco de preguntas
      </button>
      <button className="menu-item" type="button" onClick={() => open(() => go({ name: "generate" }))}>
        Nueva tanda
      </button>
      <button className="menu-item" type="button" onClick={() => open(() => go({ name: "dashboard" }))}>
        Resultados
      </button>
      <button className="menu-item danger" type="button" onClick={() => setConfirmingReset(true)}>
        Empezar de nuevo
      </button>
      {confirmingReset && (
        <div className="confirm-layer" role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-text">
          <div className="confirm-card stack">
            <h2 id="reset-title">Empezar de nuevo</h2>
            <p id="reset-text">
              Se borran tu nombre y todos los exámenes, hechos y pendientes. Los bancos de preguntas se quedan. Si no
              descargaste el progreso, no se puede recuperar.
            </p>
            <div className="row">
              <button type="button" onClick={() => setConfirmingReset(false)}>
                Cancelar
              </button>
              <button
                className="danger"
                type="button"
                onClick={() => {
                  update((current) => ({
                    ...current,
                    profiles: [],
                    activeProfileId: null,
                  }));
                  setNotice(null);
                  setConfirmingReset(false);
                  open(() => go({ name: "home" }));
                }}
              >
                Borrar y empezar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
