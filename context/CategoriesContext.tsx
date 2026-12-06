import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../constants/theme';
import { useAuth } from './AuthContext';
import { setCustomCategoryLooks } from '../lib/customCategoryRegistry';
import { createCustomCategory, deleteCustomCategory, fetchCustomCategories } from '../lib/toolsData';
import type { CustomCategory } from '../lib/toolsData';
import type { TransactionKind } from '../lib/financeData';

interface CategoriesValue {
  /** Built-in plus the person's own categories, in the order they are offered. */
  expense: string[];
  income: string[];
  custom: CustomCategory[];
  loading: boolean;
  add: (name: string, type: TransactionKind, icon: string | null) => Promise<void>;
  remove: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}

const defaults: CategoriesValue = {
  expense: EXPENSE_CATEGORIES.map((item) => item.name),
  income: INCOME_CATEGORIES.map((item) => item.name),
  custom: [],
  loading: false,
  add: async () => {},
  remove: async () => {},
  reload: async () => {},
};

const CategoriesContext = createContext<CategoriesValue>(defaults);

export const useCategories = () => useContext(CategoriesContext);

export function CategoriesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [custom, setCustom] = useState<CustomCategory[]>([]);
  const [loading, setLoading] = useState(false);

  const apply = useCallback((items: CustomCategory[]) => {
    setCustom(items);
    setCustomCategoryLooks(items);
  }, []);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      apply(await fetchCustomCategories(userId));
    } catch {
      // Offline or not allowed yet: the built-in categories keep working.
    } finally {
      setLoading(false);
    }
  }, [userId, apply]);

  useEffect(() => {
    apply([]);
    void reload();
  }, [userId, reload, apply]);

  const add = useCallback(async (name: string, type: TransactionKind, icon: string | null) => {
    if (!userId) return;
    const item: CustomCategory = { id: randomUUID(), name, type, icon };
    await createCustomCategory(userId, item);
    apply([...custom, item]);
  }, [userId, custom, apply]);

  const remove = useCallback(async (id: string) => {
    if (!userId) return;
    await deleteCustomCategory(userId, id);
    apply(custom.filter((item) => item.id !== id));
  }, [userId, custom, apply]);

  const value = useMemo<CategoriesValue>(() => ({
    expense: [...defaults.expense.slice(0, -1), ...custom.filter((item) => item.type === 'expense').map((item) => item.name), defaults.expense[defaults.expense.length - 1]],
    income: [...defaults.income.slice(0, -1), ...custom.filter((item) => item.type === 'income').map((item) => item.name), defaults.income[defaults.income.length - 1]],
    custom,
    loading,
    add,
    remove,
    reload,
  }), [custom, loading, add, remove, reload]);

  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>;
}
