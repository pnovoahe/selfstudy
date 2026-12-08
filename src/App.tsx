import { useEffect, useState } from "react";
import { builtinBank, findBank } from "./banks";
import { withCodes } from "./codes";
import { AppProvider, type ThemeName } from "./context";
import { Menu } from "./Menu";
import { BankScreen } from "./screens/BankScreen";
import { DashboardScreen } from "./screens/DashboardScreen";
import { ExamScreen } from "./screens/ExamScreen";
import { GenerateScreen } from "./screens/GenerateScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { ReviewScreen } from "./screens/ReviewScreen";
import { activeProfile, loadStore, saveStore } from "./storage";
import type { Store, View } from "./types";

export function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [view, setView] = useState<View>({ name: "home" });
  const [notice, setNotice] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeName>(() => {
    const stored = localStorage.getItem("selfstudy.theme");
    const next = stored === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    return next;
  });
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) ?? builtinBank : null;

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("selfstudy.theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#10161c" : "#f3f6f8");
  }, [theme]);

  useEffect(() => {
    const storageManager = navigator.storage;
    if (!storageManager?.persist) return;
    storageManager
      .persisted()
      .then((alreadyKept) => (alreadyKept ? false : storageManager.persist()))
      .catch(() => undefined);
  }, []);

  return (
    <AppProvider
      value={{
        store,
        update: (mapper) => setStore((current) => withCodes(mapper(current))),
        go: setView,
        notice,
        setNotice,
        theme,
        setTheme,
      }}
    >
      <div className="app-shell">
        {profile && bank && (
          <header className="topbar">
            <button
              className="icon-button"
              type="button"
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span />
              <span />
              <span />
            </button>
            <div className="topbar-titles">
              <p className="brand">Cuestionarios</p>
              <p className="topbar-bank">{bank.title}</p>
            </div>
          </header>
        )}
        {menuOpen && profile && (
          <>
            <button className="backdrop" type="button" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />
            <Menu onClose={() => setMenuOpen(false)} />
          </>
        )}
        <main>
          {view.name === "home" && <HomeScreen />}
          {view.name === "bank" && <BankScreen />}
          {view.name === "generate" && <GenerateScreen />}
          {view.name === "exam" && <ExamScreen key={view.examId} examId={view.examId} />}
          {view.name === "review" && <ReviewScreen examId={view.examId} />}
          {view.name === "dashboard" && <DashboardScreen />}
        </main>
      </div>
    </AppProvider>
  );
}
