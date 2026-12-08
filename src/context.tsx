import { createContext, useContext } from "react";
import type { Store, View } from "./types";

export type ThemeName = "light" | "dark";

export type AppActions = {
  store: Store;
  update: (mapper: (store: Store) => Store) => void;
  go: (view: View) => void;
  notice: string | null;
  setNotice: (notice: string | null) => void;
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
};

const AppContext = createContext<AppActions | null>(null);

export const AppProvider = AppContext.Provider;

export function useApp(): AppActions {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp fuera del proveedor");
  return value;
}
