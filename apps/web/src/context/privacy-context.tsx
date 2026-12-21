'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'dispenco_privacy_mode';

interface PrivacyContextType {
  isPrivacyMode: boolean;
  isInitialized: boolean;
  togglePrivacyMode: () => void;
  setPrivacyMode: (value: boolean) => void;
  maskAmount: (formattedStr: string, customMask?: string) => string;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [isPrivacyMode, setIsPrivacyModeState] = useState<boolean>(false);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        setIsPrivacyModeState(saved === 'true');
      }
    } catch {
      // localStorage may fail in restricted/incognito frames
    } finally {
      setIsInitialized(true);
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

  // Fail closed until saved preference is loaded so SSR and first paint match without flashing sensitive data
  const effectivePrivacyMode = isInitialized ? isPrivacyMode : true;

  // Helper to mask formatted financial values while preserving currency prefixes if desired
  const maskAmount = useCallback(
    (formattedStr: string, customMask = '****'): string => {
      if (!effectivePrivacyMode) return formattedStr;
      // Match patterns like "PKR 12,345.67", "INR 1,234.00", "₹123.45", "$123.45", "-PKR 50.00"
      const match = formattedStr.match(/^([+-]?\s*(?:[A-Z]{3}|₹|\$|£|€))?\s*(.+)$/);
      if (match && match[1]) {
        return `${match[1].trim()} ${customMask}`;
      }
      return customMask;
    },
    [effectivePrivacyMode]
  );

  return (
    <PrivacyContext.Provider
      value={{
        isPrivacyMode: effectivePrivacyMode,
        isInitialized,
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
  isInitialized: true,
  togglePrivacyMode: () => {},
  setPrivacyMode: () => {},
  maskAmount: (val: string) => val,
};

export function usePrivacyMode() {
  const context = useContext(PrivacyContext);
  return context || defaultContextValue;
}
