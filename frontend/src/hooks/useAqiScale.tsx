"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { AqiScale } from "../types";

interface AqiScaleContextValue {
  scale: AqiScale;
  setScale: (scale: AqiScale) => void;
}

const AqiScaleContext = createContext<AqiScaleContextValue | null>(null);

// Shared store fallback keeps standalone components (e.g., tests without Provider) in sync
let fallbackScale: AqiScale = "us";
const listeners = new Set<(next: AqiScale) => void>();

function updateFallbackScale(next: AqiScale) {
  fallbackScale = next;
  listeners.forEach((cb) => cb(next));
}

export function AqiScaleProvider({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState<AqiScale>("us");
  return (
    <AqiScaleContext.Provider value={{ scale, setScale }}>{children}</AqiScaleContext.Provider>
  );
}

export function useAqiScale(): AqiScaleContextValue {
  const ctx = useContext(AqiScaleContext);
  const [localScale, setLocalScale] = useState<AqiScale>(fallbackScale);

  useEffect(() => {
    if (ctx) return;
    const listener = (next: AqiScale) => setLocalScale(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [ctx]);

  if (ctx) return ctx;
  return { scale: localScale, setScale: updateFallbackScale };
}
