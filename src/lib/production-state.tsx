import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { advanceState, createInitialState, type ProductionState } from "@/lib/production-flow";

interface ProductionContextValue {
  state: ProductionState;
  update: (change: (current: ProductionState) => ProductionState) => void;
  reset: () => void;
  step: (minutes: number) => void;
}

const ProductionContext = createContext<ProductionContextValue | null>(null);
const STORAGE_KEY = "production-flow-concept-v1";

export function ProductionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(createInitialState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setState(JSON.parse(saved) as ProductionState);
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || !state.playing) return;
    const interval = window.setInterval(() => {
      setState((current) => advanceState(current, current.now + 1000 * current.speed));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hydrated, state.playing, state.speed]);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [hydrated, state]);

  const update = useCallback((change: (current: ProductionState) => ProductionState) => setState(change), []);
  const reset = useCallback(() => {
    setState(createInitialState());
  }, []);
  const step = useCallback((minutes: number) => {
    setState((current) => advanceState(current, current.now + minutes * 60_000));
  }, []);

  const value = useMemo(() => ({ state, update, reset, step }), [state, update, reset, step]);
  return <ProductionContext.Provider value={value}>{children}</ProductionContext.Provider>;
}

export function useProduction() {
  const value = useContext(ProductionContext);
  if (!value) throw new Error("useProduction must be rendered inside ProductionProvider");
  return value;
}