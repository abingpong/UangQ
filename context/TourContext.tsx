import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';

export type TourTarget = 'balance' | 'wallets' | 'quick' | 'capture' | 'history' | 'report' | 'account';

export interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const dashboardTourKey = (userId: string) => `dashboard_tour_done:${userId}`;

type ScrollerFn = (target: TourTarget) => Promise<void>;

interface TourContextValue {
  stepIndex: number | null;
  startTour: () => void;
  setStep: (next: number) => void;
  finishTour: () => void;
  registerTarget: (id: TourTarget, node: View | null) => void;
  registerScroller: (fn: ScrollerFn | null) => void;
  scrollToTarget: (id: TourTarget) => Promise<void>;
  measureTarget: (id: TourTarget, container: View | null) => Promise<SpotlightRect | null>;
}

const TourContext = createContext<TourContextValue | null>(null);

function measureInWindowAsync(node: View): Promise<SpotlightRect | null> {
  return new Promise((resolve) => {
    try {
      node.measureInWindow((x, y, width, height) => {
        if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) {
          resolve(null);
        } else {
          resolve({ x, y, width, height });
        }
      });
    } catch {
      resolve(null);
    }
  });
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const targets = useRef(new Map<TourTarget, View>());
  const scroller = useRef<ScrollerFn | null>(null);

  const registerTarget = useCallback((id: TourTarget, node: View | null) => {
    if (node) targets.current.set(id, node);
    else targets.current.delete(id);
  }, []);

  const registerScroller = useCallback((fn: ScrollerFn | null) => {
    scroller.current = fn;
  }, []);

  const scrollToTarget = useCallback(async (id: TourTarget) => {
    if (scroller.current) await scroller.current(id);
  }, []);

  const measureTarget = useCallback(async (id: TourTarget, container: View | null) => {
    const node = targets.current.get(id);
    if (!node || !container) return null;
    const [box, frame] = await Promise.all([measureInWindowAsync(node), measureInWindowAsync(container)]);
    if (!box || !frame) return null;
    return {
      x: box.x - frame.x,
      y: box.y - frame.y,
      width: box.width,
      height: box.height,
    };
  }, []);

  const startTour = useCallback(() => setStepIndex(0), []);
  const setStep = useCallback((next: number) => setStepIndex(next), []);
  const finishTour = useCallback(() => {
    if (userId) AsyncStorage.setItem(dashboardTourKey(userId), 'true').catch(() => {});
    setStepIndex(null);
  }, [userId]);

  const value = useMemo<TourContextValue>(() => ({
    stepIndex,
    startTour,
    setStep,
    finishTour,
    registerTarget,
    registerScroller,
    scrollToTarget,
    measureTarget,
  }), [stepIndex, startTour, setStep, finishTour, registerTarget, registerScroller, scrollToTarget, measureTarget]);

  return (
    <TourContext.Provider value={value}>
      {children}
    </TourContext.Provider>
  );
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within TourProvider');
  return ctx;
}
