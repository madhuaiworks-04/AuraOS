'use client';

import React, { createContext, useContext, useState } from 'react';

interface DataModeContextValue {
  useDevFixtures: boolean;
  setUseDevFixtures: (val: boolean) => void;
}

const DataModeContext = createContext<DataModeContextValue | undefined>(undefined);

export function DataModeProvider({ children }: { children: React.ReactNode }) {
  const [useDevFixtures, setUseDevFixtures] = useState<boolean>(true);

  return React.createElement(
    DataModeContext.Provider,
    {
      value: {
        useDevFixtures,
        setUseDevFixtures,
      },
    },
    children
  );
}

export function useDataMode() {
  const ctx = useContext(DataModeContext);
  if (!ctx) {
    throw new Error('useDataMode must be used within a DataModeProvider');
  }
  return ctx;
}
