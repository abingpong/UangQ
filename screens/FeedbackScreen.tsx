import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { Bug, Check, MessageSquarePlus, Send, Sparkles, Star } from 'lucide-react-native';
import { ActionButton, Card, Choice, InlineNotice, ScreenHeader, SectionTitle, financeStyles } from '../components/FinanceUI';
import { TextField } from '../components/FormBits';
import { Entrance } from '../components/RevealMotion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { fetchMyFeedback, submitFeedback } from '../lib/feedbackData';
import type { FeedbackItem } from '../lib/feedbackData';
import {
  FEEDBACK_AREAS,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_TITLE_MAX,
  cleanFeedbackInput,
  cleanFeedbackMessage,
  validateFeedback,
} from '../lib/feedbackValidation';
import type { FeedbackKind } from '../lib/feedbackValidation';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Feedback'>;
const APP_VERSION = '1.0.0';

export default function FeedbackScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { theme, themeStyle, colors } = useTheme();
  const { language, locale, t } = useLanguage();
  const userId = user?.id;

  const [kind, setKind] = useState<FeedbackKind>('suggestion');
  const [rating, setRating] = useState<number | null>(5);
  const [area, setArea] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [includeEmail, setIncludeEmail] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [history, setHistory] = useState<FeedbackItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const busy = useRef(false);

  const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    if (!userId) return;
    try {
      const rows = await fetchMyFeedback(userId, 15);
      if (signal?.aborted) return;
      setHistory(rows);
    } catch {
      // History is supplementary; avoid blocking submission if offline.
    } finally {
      if (!signal?.aborted) setLoadingHistory(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]));

  async function submit() {
    if (!userId || busy.current) return;
    const check = validateFeedback({ kind, title, message, rating });
    if (check === 'empty_message') return setError(t('feedback_errEmpty'));
    if (check === 'short_message') return setError(t('feedback_errShort', { min: FEEDBACK_MESSAGE_MIN }));

    let id = pendingId;
    if (!id) {
      try {
        id = randomUUID();
      } catch {
        id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      }
    }

    busy.current = true;
    setSaving(true);
    setError('');
    setDone('');
    try {
      const cleanedTitle = cleanFeedbackInput(title, FEEDBACK_TITLE_MAX);
      await submitFeedback(userId, {
        id,
        kind,
        title: cleanedTitle || null,
        message: cleanFeedbackMessage(message),
        rating,
        area,
        contactEmail: includeEmail && user?.email ? user.email.slice(0, 120) : null,
        meta: {
          platform: Platform.OS,
          appVersion: APP_VERSION,
          themeMode: theme,
          themeStyle,
          language,
        },
      });
      setPendingId(null);
      setTitle('');
      setMessage('');
      setArea(null);
      setDone(t('feedback_sent'));
      await loadHistory();
    } catch {
      setPendingId(id);
      setError(t('feedback_errSave'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const kindOptions: { value: FeedbackKind; label: string; icon: typeof Sparkles }[] = [
    { value: 'suggestion', label: t('feedback_kindSuggestion'), icon: Sparkles },
    { value: 'bug', label: t('feedback_kindBug'), icon: Bug },
    { value: 'other', label: t('feedback_kindOther'), icon: MessageSquarePlus },
  ];

  const charCount = cleanFeedbackMessage(message).length;

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('feedback_title')} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={financeStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        <Entrance distance={12} duration={320} playKey={userId}>
          <Card style={styles.formCard}>
            <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
              {t('feedback_intro')}
            </Text>

            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('feedback_kindLabel')}
              </Text>
              <View style={financeStyles.choices}>
                {kindOptions.map((option) => {
                  const Icon = option.icon;
                  const active = kind === option.value;
                  return (
                    <Choice
                      key={option.value}
                      label={option.label}
                      selected={active}
                      disabled={saving}
                      leading={<Icon size={16} color={active ? colors.onAccent : colors.accent} />}
                      onPress={() => {
                        setKind(option.value);
                        setError('');
                      }}
                    />
                  );
                })}
              </View>
            </View>

            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('feedback_ratingLabel')}
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const lit = rating !== null && starValue <= rating;
                  return (
                    <Pressable
                      key={starValue}
                      accessibilityRole="button"
                      accessibilityLabel={`${starValue} / 5`}
                      disabled={saving}
                      onPress={() => setRating(rating === starValue ? null : starValue)}
                      style={({ pressed }) => [
                        styles.starBtn,
                        {
                          backgroundColor: lit ? colors.accentSoft : colors.bgInput,
                          borderColor: lit ? colors.accent : colors.border,
                          borderRadius: colors.controlRadius,
                          transform: [{ scale: pressed ? 0.92 : 1 }],
                        },
                      ]}
                    >
                      <Star
                        size={19}
                        color={lit ? colors.accent : colors.textMuted}
                        fill={lit ? colors.accent : 'none'}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('feedback_areaLabel')}
              </Text>
              <View style={financeStyles.choices}>
                {FEEDBACK_AREAS.map((item) => (
                  <Choice
                    key={item}
                    label={item}
                    selected={area === item}
                    disabled={saving}
                    onPress={() => setArea(area === item ? null : item)}
                  />
                ))}
              </View>
            </View>

            <TextField
              label={t('feedback_subjectLabel')}
              value={title}
              onChangeText={(value) => { setTitle(value); setError(''); }}
              placeholder={kind === 'bug' ? t('feedback_subjectPlaceholderBug') : t('feedback_subjectPlaceholderSuggestion')}
              maxLength={FEEDBACK_TITLE_MAX}
              editable={!saving}
            />

            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('feedback_messageLabel')}
              </Text>
              <TextInput
                accessibilityLabel={t('feedback_messageLabel')}
                multiline
                numberOfLines={5}
                value={message}
                onChangeText={(value) => { setMessage(value); setError(''); setPendingId(null); }}
                placeholder={kind === 'bug' ? t('feedback_messagePlaceholderBug') : t('feedback_messagePlaceholderSuggestion')}
                placeholderTextColor={colors.textMuted}
                maxLength={FEEDBACK_MESSAGE_MAX}
                editable={!saving}
                textAlignVertical="top"
                style={[
                  financeStyles.input,
                  styles.textarea,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    borderRadius: colors.controlRadius,
                    color: colors.textPrimary,
                    fontFamily: colors.fontBody,
                  },
                ]}
              />
              <Text style={[financeStyles.muted, { color: colors.textMuted, fontFamily: colors.fontBody }]}>
                {t('feedback_messageHint', { count: charCount, max: FEEDBACK_MESSAGE_MAX, min: FEEDBACK_MESSAGE_MIN })}
              </Text>
            </View>

            {!!user?.email && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: includeEmail }}
                onPress={() => setIncludeEmail(!includeEmail)}
                disabled={saving}
                style={styles.checkRow}
              >
                <View
                  style={[
                    styles.checkBox,
                    {
                      backgroundColor: includeEmail ? colors.accent : colors.bgInput,
                      borderColor: includeEmail ? colors.accent : colors.border,
                    },
                  ]}
                >
                  {includeEmail && <Check size={14} color={colors.onAccent} strokeWidth={3} />}
                </View>
                <Text style={[styles.checkText, { color: colors.textPrimary, fontFamily: colors.fontMedium }]}>
                  {t('feedback_includeEmail')} ({user.email})
                </Text>
              </Pressable>
            )}

            <Text style={[styles.metaNote, { color: colors.textMuted, fontFamily: colors.fontBody }]}>
              {t('feedback_metaSummary', {
                platform: Platform.OS,
                version: APP_VERSION,
                style: themeStyle,
                mode: theme,
                lang: language.toUpperCase(),
              })}
            </Text>

            {!!error && <InlineNotice message={error} />}
            {!!done && <InlineNotice tone="info" message={done} />}

            <ActionButton
              label={saving ? t('feedback_submitting') : pendingId ? t('feedback_retrySubmit') : t('feedback_submit')}
              onPress={submit}
              disabled={saving}
              icon={<Send size={17} color={colors.onAccent} />}
            />
          </Card>
        </Entrance>

        <View style={styles.section}>
          <SectionTitle title={t('feedback_historyTitle')} />
          {loadingHistory ? (
            <ActivityIndicator color={colors.accent} />
          ) : history.length === 0 ? (
            <Card>
              <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
                {t('feedback_emptyHistory')}
              </Text>
            </Card>
          ) : (
            history.map((item) => {
              const isBug = item.kind === 'bug';
              const tint = isBug ? colors.red : colors.accent;
              return (
                <Card key={item.id} style={styles.historyCard}>
                  <View style={styles.historyHead}>
                    <View style={[styles.badge, { backgroundColor: isBug ? colors.redBg : colors.accentSoft }]}>
                      <Text style={[styles.badgeText, { color: tint, fontFamily: colors.fontBold }]}>
                        {item.kind === 'bug'
                          ? t('feedback_kindBug')
                          : item.kind === 'other'
                            ? t('feedback_kindOther')
                            : t('feedback_kindSuggestion')}
                      </Text>
                    </View>
                    {!!item.area && (
                      <View style={[styles.badge, { backgroundColor: colors.bgInput }]}>
                        <Text style={[styles.badgeText, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>
                          {item.area}
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.historyDate, { color: colors.textMuted, fontFamily: colors.fontBody }]}>
                      {item.createdAt ? dateFormat.format(new Date(item.createdAt)) : t('feedback_statusOpen')}
                    </Text>
                  </View>
                  {!!item.title && (
                    <Text style={[styles.historyTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                      {item.title}
                    </Text>
                  )}
                  <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
                    {item.message}
                  </Text>
                </Card>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  formCard: { gap: 14 },
  starsRow: { flexDirection: 'row', gap: 8 },
  starBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textarea: { minHeight: 118, paddingTop: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  checkBox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  metaNote: { fontSize: 11.5, lineHeight: 17 },
  section: { gap: 10 },
  historyCard: { gap: 8 },
  historyHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11.5 },
  historyDate: { marginLeft: 'auto', fontSize: 12 },
  historyTitle: { fontSize: 15 },
});
