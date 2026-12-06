import { memo } from 'react';
import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import {
  ArrowDownLeft, Award, Briefcase, Car, Clapperboard, Dumbbell, Gift, GraduationCap, HeartPulse, Laptop, Package,
  Plane, Popcorn, ShoppingBag, Sparkles, TrendingUp, UtensilsCrossed, Wallet, Zap,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

interface CategoryLook { icon: LucideIcon; color: string }

/** One icon and colour per category name, so a category looks the same on every screen. */
const LOOKS: Record<string, CategoryLook> = {
  'Makanan & Minuman': { icon: UtensilsCrossed, color: '#E8730C' },
  Transportasi: { icon: Car, color: '#0284C7' },
  Belanja: { icon: ShoppingBag, color: '#7C3AED' },
  Jajan: { icon: Popcorn, color: '#DB2777' },
  'Jalan-jalan': { icon: Plane, color: '#0D9488' },
  Akademik: { icon: GraduationCap, color: '#2563EB' },
  Tagihan: { icon: Zap, color: '#CA8A04' },
  Kesehatan: { icon: HeartPulse, color: '#E11D48' },
  Hiburan: { icon: Clapperboard, color: '#4F46E5' },
  Kecantikan: { icon: Sparkles, color: '#C026D3' },
  Olahraga: { icon: Dumbbell, color: '#16A34A' },
  Gaji: { icon: Briefcase, color: '#15803D' },
  Bonus: { icon: Award, color: '#CA8A04' },
  Investasi: { icon: TrendingUp, color: '#0E9F6E' },
  'Uang Saku': { icon: Wallet, color: '#0891B2' },
  Freelance: { icon: Laptop, color: '#4F46E5' },
  Hadiah: { icon: Gift, color: '#DB2777' },
};

export function categoryLook(name: string | null | undefined, type?: 'income' | 'expense'): CategoryLook {
  if (name && LOOKS[name]) return LOOKS[name];
  return type === 'income' ? { icon: ArrowDownLeft, color: '#15803D' } : { icon: Package, color: '#64748B' };
}

/** A soft tinted circle holding the category's icon. Decorative: the row's text names the category. */
export const CategoryIcon = memo(function CategoryIcon({ name, type, size = 44 }: { name: string | null | undefined; type?: 'income' | 'expense'; size?: number }) {
  const { colors } = useTheme();
  const { icon: Icon, color } = categoryLook(name, type);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2.6, alignItems: 'center', justifyContent: 'center', backgroundColor: color + (colors.dark ? '33' : '1A') }}
    >
      <Icon size={Math.round(size * 0.46)} color={colors.dark ? '#FFFFFF' : color} strokeWidth={2.1} />
    </View>
  );
});
