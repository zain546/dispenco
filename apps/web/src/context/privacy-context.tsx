'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'dispenco_privacy_mode';

interface PrivacyContextType {
  isPrivacyMode: boolean;
  togglePrivacyMode: () => void;
  setPrivacyMode: (value: boolean) => void;
  maskAmount: (formattedStr: string, customMask?: string) => string;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [isPrivacyMode, setIsPrivacyModeState] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        setIsPrivacyModeState(saved === 'true');
      }
    } catch {
      // localStorage may fail in restricted/incognito frames
    }
  }, []);

  const setPrivacyMode = useCallback((value: boolean) => {
    setIsPrivacyModeState(value);
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // silent fallback
    }
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setIsPrivacyModeState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // silent fallback
      }
      return next;
    });
  }, []);

  // Keyboard shortcut Alt + V to toggle privacy mode globally
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isAltOnly =
        e.altKey &&
        !e.metaKey &&
        !e.shiftKey &&
        (!e.ctrlKey || e.getModifierState('AltGraph'));

      if (!e.repeat && isAltOnly && (e.code === 'KeyV' || e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        togglePrivacyMode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePrivacyMode]);

  // Helper to mask formatted financial values while preserving currency prefixes if desired
  const maskAmount = useCallback(
    (formattedStr: string, customMask = '••••••'): string => {
      if (!isPrivacyMode) return formattedStr;
      // Match patterns like "PKR 12,345.67", "$123.45", "-PKR 50.00"
      const match = formattedStr.match(/^([+-]?\s*[A-Z]{3}|\$|£|€)?\s*(.+)$/);
      if (match && match[1]) {
        return `${match[1].trim()} ${customMask}`;
      }
      return customMask;
    },
    [isPrivacyMode]
  );

  return (
    <PrivacyContext.Provider
      value={{
        isPrivacyMode: isMounted ? isPrivacyMode : false,
        togglePrivacyMode,
        setPrivacyMode,
        maskAmount,
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}

const defaultContextValue: PrivacyContextType = {
  isPrivacyMode: false,
  togglePrivacyMode: () => {},
  setPrivacyMode: () => {},
  maskAmount: (val: string) => val,
};

export function usePrivacyMode() {
  const context = useContext(PrivacyContext);
  return context || defaultContextValue;
}
