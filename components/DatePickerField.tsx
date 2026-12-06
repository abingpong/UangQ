import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { ActionButton, financeStyles, surfaceWebStyle } from './FinanceUI';
import { SketchFrame } from './SketchFrame';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  buildMonthGrid,
  formatDisplayDate,
  isDateDisabled,
  localizedWeekdays,
  parseDateKey,
  shiftDateKey,
} from '../lib/calendarGrid';
import { localDateKey } from '../lib/transactionInput';

export interface DatePickerFieldProps {
  label: string;
  /** Date string in `YYYY-MM-DD`, or `''` when unset. */
  value: string;
  onChange: (dateKey: string) => void;
  minDate?: string;
  maxDate?: string;
  clearable?: boolean;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
  /** Tighter trigger layout for side-by-side custom report date fields. */
  compact?: boolean;
}

/**
 * Interactive calendar picker button + modal grid replacing manual `YYYY-MM-DD` typing across the app.
 */
export default function DatePickerField({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  clearable = false,
  placeholder = 'Pilih tanggal',
  hint,
  disabled = false,
  compact = false,
}: DatePickerFieldProps) {
  const { colors } = useTheme();
  const { locale, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [pickingYear, setPickingYear] = useState(false);

  const today = localDateKey(new Date());
  const initialCursor = useMemo(() => {
    const parsed = parseDateKey(value) ?? parseDateKey(today)!;
    return { year: parsed.year, month: parsed.month };
  }, [value, today]);

  const [cursor, setCursor] = useState(initialCursor);

  useEffect(() => {
    if (open) {
      setCursor(initialCursor);
      setPickingYear(false);
    }
  }, [open, initialCursor]);

  const weekdays = useMemo(() => localizedWeekdays(locale), [locale]);
  const monthLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
        new Date(cursor.year, cursor.month, 1),
      );
    } catch {
      return `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
    }
  }, [locale, cursor.year, cursor.month]);

  const cells = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor.year, cursor.month]);

  const shortcuts = useMemo(() => {
    const list: { label: string; key: string }[] = [];
    if (minDate && !maxDate) {
      list.push(
        { label: t('history_today'), key: today },
        { label: '+7d', key: shiftDateKey(today, 7) },
        { label: '+30d', key: shiftDateKey(today, 30) },
      );
    } else {
      list.push(
        { label: t('history_today'), key: today },
        { label: t('history_yesterday'), key: shiftDateKey(today, -1) },
      );
    }
    return list.filter((item) => !isDateDisabled(item.key, minDate, maxDate));
  }, [minDate, maxDate, today, t]);

  const yearChoices = useMemo(() => {
    const start = cursor.year - 4;
    return Array.from({ length: 12 }, (_, idx) => start + idx);
  }, [cursor.year]);

  function moveMonth(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  function pick(dateKey: string) {
    onChange(dateKey);
    setOpen(false);
  }

  const displayText = value ? formatDisplayDate(value, locale) : '';

  return (
    <View style={financeStyles.field}>
      <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
        {label}
      </Text>
      <View style={styles.triggerWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={disabled}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.trigger,
            compact && styles.triggerCompact,
            {
              backgroundColor: pressed ? colors.bgCard : colors.bgInput,
              borderColor: colors.surfaceBorderWidth >= 2 ? colors.surfaceBorder : colors.border,
              borderWidth: colors.surfaceBorderWidth >= 2 ? 2 : 1,
              borderStyle: colors.surfaceBorderStyle,
              borderRadius: colors.controlRadius,
              opacity: disabled ? 0.55 : 1,
            },
          ]}
        >
          <CalendarDays size={compact ? 17 : 19} color={colors.accent} />
          <Text
            numberOfLines={1}
            style={[
              styles.triggerText,
              compact && styles.triggerTextCompact,
              {
                color: displayText ? colors.textPrimary : colors.textMuted,
                fontFamily: colors.fontMedium,
              },
            ]}
          >
            {displayText || placeholder}
          </Text>
        </Pressable>
        {clearable && !!value && !disabled && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common_close')}
            onPress={() => onChange('')}
            hitSlop={8}
            style={[
              styles.clearBtn,
              {
                backgroundColor: colors.bgInput,
                borderColor: colors.border,
                borderRadius: colors.controlRadius,
              },
            ]}
          >
            <X size={16} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
      {!!hint && (
        <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
          {hint}
        </Text>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View
            accessibilityViewIsModal
            style={[
              styles.dialog,
              {
                backgroundColor: colors.bgModal,
                borderRadius: colors.cardRadius + 4,
                borderWidth: colors.sketchInk ? 0 : colors.surfaceBorderWidth,
                borderColor: colors.surfaceBorder,
                borderStyle: colors.surfaceBorderStyle,
              },
              surfaceWebStyle(colors),
            ]}
          >
            <View style={styles.calHead}>
              <Pressable
                accessibilityRole="button"
                onPress={() => moveMonth(-1)}
                hitSlop={8}
                style={[styles.navBtn, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
              >
                <ChevronLeft size={19} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPickingYear((v) => !v)}
                style={[styles.monthBtn, { backgroundColor: pickingYear ? colors.accentSoft : 'transparent' }]}
              >
                <Text numberOfLines={1} style={[styles.monthTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                  {monthLabel}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => moveMonth(1)}
                hitSlop={8}
                style={[styles.navBtn, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
              >
                <ChevronRight size={19} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common_close')}
                onPress={() => setOpen(false)}
                hitSlop={8}
                style={[styles.navBtn, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
              >
                <X size={17} color={colors.textSecondary} />
              </Pressable>
            </View>

            {shortcuts.length > 0 && !pickingYear && (
              <View style={styles.shortcuts}>
                {shortcuts.map((item) => {
                  const selected = value === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      onPress={() => pick(item.key)}
                      style={[
                        styles.shortcutChip,
                        {
                          backgroundColor: selected
                            ? (colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : colors.accent)
                            : colors.bgInput,
                          borderColor: selected || colors.sketchInk ? colors.ink : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.shortcutText,
                          {
                            color: selected
                              ? (colors.sketchInk ? colors.ink : colors.onAccent)
                              : colors.textPrimary,
                            fontFamily: colors.fontSemibold,
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {pickingYear ? (
              <View style={styles.yearGrid}>
                {yearChoices.map((yr) => {
                  const active = yr === cursor.year;
                  return (
                    <Pressable
                      key={yr}
                      accessibilityRole="button"
                      onPress={() => {
                        setCursor({ year: yr, month: cursor.month });
                        setPickingYear(false);
                      }}
                      style={[
                        styles.yearCell,
                        {
                          backgroundColor: active
                            ? (colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : colors.accent)
                            : colors.bgInput,
                          borderColor: active || colors.sketchInk ? colors.ink : colors.border,
                          borderRadius: colors.controlRadius,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.yearText,
                          {
                            color: active
                              ? (colors.sketchInk ? colors.ink : colors.onAccent)
                              : colors.textPrimary,
                            fontFamily: colors.fontBold,
                          },
                        ]}
                      >
                        {yr}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <>
                <View style={styles.weekRow}>
                  {weekdays.map((dayName, idx) => (
                    <Text
                      key={`${dayName}-${idx}`}
                      style={[styles.weekLabel, { color: colors.textMuted, fontFamily: colors.fontSemibold }]}
                    >
                      {dayName}
                    </Text>
                  ))}
                </View>

                <View style={styles.dayGrid}>
                  {cells.map((cell) => {
                    const selected = value === cell.key;
                    const isToday = cell.key === today;
                    const blocked = isDateDisabled(cell.key, minDate, maxDate);
                    const cellBg = selected
                      ? (colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : colors.accent)
                      : 'transparent';
                    const cellText = selected
                      ? (colors.sketchInk ? colors.ink : colors.onAccent)
                      : colors.textPrimary;

                    return (
                      <Pressable
                        key={cell.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected, disabled: blocked }}
                        disabled={blocked}
                        onPress={() => pick(cell.key)}
                        style={({ pressed }) => [
                          styles.dayCell,
                          {
                            backgroundColor: pressed && !blocked && !selected ? colors.bgInput : cellBg,
                            borderColor: selected && colors.sketchInk
                              ? colors.ink
                              : isToday && !selected
                                ? colors.accent
                                : 'transparent',
                            borderWidth: (selected && colors.sketchInk) || (isToday && !selected) ? 1.5 : 0,
                            opacity: blocked ? 0.22 : cell.inMonth ? 1 : 0.36,
                          },
                        ]}
                      >
                        <Text style={[styles.dayNum, { color: cellText, fontFamily: selected ? colors.fontBold : colors.fontMedium }]}>
                          {cell.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <View style={styles.footer}>
              {clearable && !!value ? (
                <ActionButton
                  size="sm"
                  label={t('common_delete')}
                  variant="quiet"
                  onPress={() => {
                    onChange('');
                    setOpen(false);
                  }}
                />
              ) : <View />}
              <ActionButton size="sm" label={t('common_close')} variant="secondary" onPress={() => setOpen(false)} />
            </View>
            {colors.sketchInk && <SketchFrame color={colors.surfaceBorder} strokeWidth={colors.surfaceBorderWidth} />}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  triggerWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trigger: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  triggerCompact: { minHeight: 42, paddingHorizontal: 10, gap: 6 },
  triggerText: { flex: 1, fontSize: 14 },
  triggerTextCompact: { fontSize: 13 },
  clearBtn: {
    width: 40,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(14, 12, 40, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 336,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  calHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthBtn: {
    flex: 1,
    minHeight: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  monthTitle: { fontSize: 14.5, textTransform: 'capitalize' },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  shortcutChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  shortcutText: { fontSize: 12 },
  weekRow: { flexDirection: 'row' },
  weekLabel: { flex: 1, textAlign: 'center', fontSize: 11.5, paddingVertical: 2 },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    maxHeight: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { fontSize: 13.5, fontVariant: ['tabular-nums'] },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 4 },
  yearCell: {
    width: '31%',
    flexGrow: 1,
    paddingVertical: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearText: { fontSize: 14, fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
});
