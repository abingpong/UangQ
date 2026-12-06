import { useSyncExternalStore } from 'react';
import { colorForCategory } from './moneyTools';

export interface CustomLook {
  icon: string | null;
  color: string;
}

const looks = new Map<string, CustomLook>();
const listeners = new Set<() => void>();
let version = 0;

/** Replaces the known custom categories; called by the categories provider after each load. */
export function setCustomCategoryLooks(items: ReadonlyArray<{ name: string; icon: string | null }>) {
  looks.clear();
  for (const item of items) looks.set(item.name, { icon: item.icon, color: colorForCategory(item.name) });
  version += 1;
  for (const listener of listeners) listener();
}

export const customLookFor = (name: string | null | undefined): CustomLook | undefined => (name ? looks.get(name) : undefined);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Re-renders a component whenever the custom categories change, so icons and colours stay current. */
export function useCustomCategoryVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}
