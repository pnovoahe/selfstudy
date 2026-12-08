import { useEffect, useState } from "react";
import { AppProvider } from "./context";
import { DashboardScreen } from "./screens/DashboardScreen";
import { ExamScreen } from "./screens/ExamScreen";
import { GenerateScreen } from "./screens/GenerateScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { ReviewScreen } from "./screens/ReviewScreen";
import { loadStore, saveStore } from "./storage";
import type { Store, View } from "./types";

export function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [view, setView] = useState<View>({ name: "home" });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    const storageManager = navigator.storage;
    if (!storageManager?.persist) return;
    storageManager
      .persisted()
      .then((alreadyKept) => (alreadyKept ? false : storageManager.persist()))
      .catch(() => undefined);
  }, []);

  return (
    <AppProvider value={{ store, update: (mapper) => setStore((current) => mapper(current)), go: setView, notice, setNotice }}>
      <main>
        {view.name !== "home" && (
          <header className="top">
            <p className="brand">Cuestionarios</p>
          </header>
        )}
        {view.name === "home" && <HomeScreen />}
        {view.name === "generate" && <GenerateScreen mode={view.mode} />}
        {view.name === "exam" && <ExamScreen key={view.examId} examId={view.examId} />}
        {view.name === "review" && <ReviewScreen examId={view.examId} />}
        {view.name === "dashboard" && <DashboardScreen />}
      </main>
    </AppProvider>
  );
}
