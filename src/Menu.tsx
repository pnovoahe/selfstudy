import { useApp } from "./context";

export function Menu({ onClose }: { onClose: () => void }) {
  const { update, go, setNotice } = useApp();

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
          open(() => go({ name: "home" }));
        }}
      >
        Empezar de nuevo
      </button>
    </div>
  );
}
