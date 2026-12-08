import { useState } from "react";
import { useApp } from "./context";
import { Icon, type IconName } from "./icons";

export function Menu({ onClose }: { onClose: () => void }) {
  const { update, go, setNotice, theme, setTheme } = useApp();
  const [confirmingReset, setConfirmingReset] = useState(false);

  function open(next: () => void) {
    onClose();
    next();
  }

  function item(icon: IconName, label: string, onClick: () => void, className = "menu-item") {
    return (
      <button className={className} type="button" onClick={onClick}>
        <Icon name={icon} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div className="drawer" role="dialog" aria-label="Menú">
      <div className="drawer-head">
        <strong>Menú</strong>
        <button className="back" type="button" onClick={onClose}>
          Cerrar
        </button>
      </div>
      {item("home", "Inicio", () => open(() => go({ name: "home" })))}
      {item("book", "Banco de preguntas", () => open(() => go({ name: "bank" })))}
      {item("list", "Nueva tanda", () => open(() => go({ name: "generate" })))}
      {item("chart", "Resultados", () => open(() => go({ name: "dashboard" })))}
      {item(theme === "dark" ? "sun" : "moon", theme === "dark" ? "Tema claro" : "Tema oscuro", () =>
        setTheme(theme === "dark" ? "light" : "dark"),
      )}
      {item("refresh", "Empezar de nuevo", () => setConfirmingReset(true), "menu-item danger")}
      {confirmingReset && (
        <div className="confirm-layer" role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-text">
          <div className="confirm-card stack">
            <h2 id="reset-title" className="screen-title">
              <Icon name="refresh" />
              <span>Empezar de nuevo</span>
            </h2>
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
