import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastAction {
  label: string;
  onPress: () => void | Promise<void>;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

interface ToastContextValue {
  toast: ToastItem | null;
  showToast: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: null,
  showToast: () => {},
  hideToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'success', action?: ToastAction) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ id: nextId.current++, message, tone, action });
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setToast(null);
    }, action ? 5000 : 2600);
  }, []);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast, showToast, hideToast }), [toast, showToast, hideToast]);

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export const useToast = () => useContext(ToastContext);
