import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { randomUUID } from 'expo-crypto';
import {
  ArrowLeftRight, Bell, Check, ChevronDown, ChevronRight, ChevronUp, Compass, Database, Download, EyeOff, Fingerprint, Globe, HandCoins,
  KeyRound, Layers, Lock, LogOut, MessageSquarePlus, Palette, PenTool, Pencil, PiggyBank, RefreshCw, Repeat,
  RotateCcw, ScanFace, Smile, Tags, Target, Upload, Wallet, X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import ApkUpdateModal from '../components/ApkUpdateModal';
import PinSetupModal from '../components/PinSetupModal';
import type { PinSetupMode } from '../components/PinSetupModal';
import { WalletChoices } from '../components/WalletChoices';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { LANGUAGE_OPTIONS, useLanguage } from '../context/LanguageContext';
import type { LanguageCode, TranslationKey } from '../context/LanguageContext';
import { usePinLock } from '../context/PinLockContext';
import { usePrivacy } from '../context/PrivacyContext';
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  THEME_STYLE_OPTIONS,
  normalizeHexColor,
  themeOptions,
  useTheme,
} from '../context/ThemeContext';
import type { ThemeStyle, ThemeType } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useTour } from '../context/TourContext';
import { parseTransactionsCsv, serializeBackup } from '../lib/backupParser';
import { fetchWallets, getCachedWallets, saveTransaction } from '../lib/financeData';
import type { Wallet as WalletModel } from '../lib/financeData';
import { notifySuccess, tapLight } from '../lib/haptics';
import {
  applyNativeUpdate,
  checkAndFetchNativeUpdate,
  fetchLatestApkRelease,
  getInstalledAppVersion,
  setDismissedApkVersion,
  shouldShowApkUpdatePrompt,
} from '../lib/nativeUpdate';
import type { ApkReleaseInfo } from '../lib/nativeUpdate';
import { MAX_NAME_LENGTH, cleanName, saveProfile } from '../lib/profile';
import { DEFAULT_REMINDER_CONFIG, REMINDER_TIMES } from '../lib/reminders';
import type { ReminderConfig } from '../lib/reminders';
import { readableOnColor, resolveThemeColors } from '../lib/themeStyles';
import { fetchFullBackupData } from '../lib/toolsData';
import type { RootStackParamList } from '../navigation/AppNavigator';
import type { HomeStackParamList, MainTabParamList } from '../navigation/MainTabNavigator';

const REMINDER_KEY = 'uangq_reminder_config';

type Props = CompositeScreenProps<NativeStackScreenProps<HomeStackParamList, 'Settings'>, NativeStackScreenProps<RootStackParamList>>;

const STYLE_META: Record<ThemeStyle, { key: TranslationKey; icon: LucideIcon }> = {
  default: { key: 'style_default', icon: Layers },
  handwritten: { key: 'style_handwritten', icon: PenTool },
  cartoon: { key: 'style_cartoon', icon: Smile },
};

export default function SettingsScreen({ navigation }: Props) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { theme, themeStyle, themeAccent, setTheme, setThemeStyle, setThemeAccent, resetThemeAccent, colors } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { hideOnLaunch, setHideOnLaunch } = usePrivacy();
  const { expense: expenseCategories, income: incomeCategories } = useCategories();
  const { showToast } = useToast();
  const { startTour } = useTour();
  const { enabled: pinEnabled, biometricAvailable, biometricKind, biometricEnabled, setBiometricEnabled } = usePinLock();
  const [pinMode, setPinMode] = useState<PinSetupMode | null>(null);
  const [pinMessage, setPinMessage] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const userId = user?.id;
  const savedName = profile?.name ?? '';
  const [draft, setDraft] = useState(savedName);
  const [editingName, setEditingName] = useState(false);
  const [openAppearance, setOpenAppearance] = useState(false);
  const [openLanguage, setOpenLanguage] = useState(false);
  const [openPin, setOpenPin] = useState(false);
  const [openReminder, setOpenReminder] = useState(false);
  const [openBackup, setOpenBackup] = useState(false);
  const [reminder, setReminder] = useState<ReminderConfig>(DEFAULT_REMINDER_CONFIG);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importWallets, setImportWallets] = useState<WalletModel[]>(() => getCachedWallets(userId) ?? []);
  const [importWalletId, setImportWalletId] = useState('');
  const [exportingJson, setExportingJson] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);
  const [hexDraft, setHexDraft] = useState(themeAccent);
  const [colorError, setColorError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [pageError, setPageError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [apkUpdate, setApkUpdate] = useState<ApkReleaseInfo | null>(null);
  const installedVersion = getInstalledAppVersion();
  const operation = useRef(false);

  useEffect(() => {
    setHexDraft(themeAccent);
  }, [themeAccent]);

  useEffect(() => {
    AsyncStorage.getItem(REMINDER_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
        if (typeof parsed.enabled === 'boolean' && typeof parsed.time === 'string') {
          setReminder({ enabled: parsed.enabled, time: parsed.time });
        }
      } catch {
        // Ignore.
      }
    }).catch(() => {});
  }, []);

  async function saveReminder(next: ReminderConfig) {
    setReminder(next);
    await AsyncStorage.setItem(REMINDER_KEY, JSON.stringify(next)).catch(() => {});
    if (next.enabled && Platform.OS === 'web' && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
  }

  async function exportJsonBackup() {
    if (!userId || exportingJson) return;
    setExportingJson(true);
    setPageError('');
    try {
      const data = await fetchFullBackupData(userId);
      const json = serializeBackup(data);
      const filename = `uangq-backup-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        notifySuccess();
        showToast(t('settings_exportDone'));
        return;
      }
      if (!(await isAvailableAsync())) {
        setPageError('Berbagi file tidak tersedia di perangkat ini.');
        return;
      }
      const folder = new Directory(Paths.cache, 'uangq-backups', String(Date.now()));
      folder.create({ intermediates: true });
      const file = new File(folder, filename);
      file.create();
      file.write(json);
      await shareAsync(file.uri, { dialogTitle: t('settings_exportJson'), mimeType: 'application/json' });
      notifySuccess();
      showToast(t('settings_exportDone'));
    } catch {
      setPageError('Cadangan JSON gagal dibuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setExportingJson(false);
    }
  }

  async function openCsvImportModal() {
    setPageError('');
    setCsvText('');
    setImportOpen(true);
    if (userId) {
      const list = await fetchWallets(userId).catch(() => importWallets);
      setImportWallets(list);
      const activeFirst = list.find((w) => !w.archived_at)?.id ?? '';
      setImportWalletId((prev) => prev || activeFirst);
    }
  }

  function pickCsvFileWeb() {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const inputEl = document.createElement('input');
    inputEl.type = 'file';
    inputEl.accept = '.csv,text/csv';
    inputEl.onchange = () => {
      const file = inputEl.files?.[0];
      if (!file) return;
      void file.text().then((txt) => setCsvText(txt)).catch(() => {});
    };
    inputEl.click();
  }

  const parsedCsv = csvText.trim()
    ? parseTransactionsCsv(csvText, { income: incomeCategories, expense: expenseCategories })
    : { rows: [], skipped: 0 };

  async function runCsvImport() {
    if (!userId || importingCsv || parsedCsv.rows.length === 0) return;
    const activeWallets = importWallets.filter((w) => !w.archived_at);
    const fallbackWallet = importWalletId || activeWallets[0]?.id || '';
    if (!fallbackWallet) {
      setPageError('Buat dompet aktif terlebih dahulu sebelum mengimpor.');
      return;
    }
    setImportingCsv(true);
    setPageError('');
    try {
      const walletByName = new Map(activeWallets.map((w) => [w.name.toLowerCase(), w.id]));
      for (const row of parsedCsv.rows) {
        const matchedWallet = row.walletName ? walletByName.get(row.walletName.toLowerCase()) : undefined;
        await saveTransaction(userId, {
          id: randomUUID(),
          isNew: true,
          accountId: matchedWallet ?? fallbackWallet,
          category: row.category,
          type: row.type,
          amount: row.amount,
          notes: row.notes,
          date: row.date,
        });
      }
      notifySuccess();
      setImportOpen(false);
      setCsvText('');
      showToast(t('settings_importDone', { n: parsedCsv.rows.length }));
    } catch {
      setPageError('Sebagian impor CSV gagal. Periksa koneksi lalu coba lagi.');
    } finally {
      setImportingCsv(false);
    }
  }

  async function updateName() {
    if (!userId || operation.current) return;
    const name = cleanName(draft);
    setProfileMessage('');
    if (!name) return setProfileMessage(t('account_nameEmpty'));
    if (name === savedName) {
      setDraft(name);
      setEditingName(false);
      return;
    }
    operation.current = true;
    setBusy(true);
    try {
      await saveProfile(userId, user?.email ?? null, { name });
      await refreshProfile();
      setDraft(name);
      setEditingName(false);
      showToast(t('account_nameSaved'));
    } catch {
      setProfileMessage(t('account_nameError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function chooseTheme(value: ThemeType) {
    if (operation.current || value === theme) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await setTheme(value);
      showToast(value === 'terang' ? t('account_themeLight') : t('account_themeDark'), 'info');
    } catch {
      setPageError(t('account_themeError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function chooseStyle(value: ThemeStyle) {
    if (operation.current || value === themeStyle) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await setThemeStyle(value);
      showToast(t(STYLE_META[value].key), 'info');
    } catch {
      setPageError(t('account_themeError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function chooseAccent(hex: string) {
    const clean = normalizeHexColor(hex);
    if (!clean) {
      setColorError(t('account_invalidHex'));
      return;
    }
    setColorError('');
    if (operation.current || clean === themeAccent) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await setThemeAccent(clean);
      setHexDraft(clean);
      showToast(`${t('account_colorLabel')} ${clean}`, 'info');
    } catch {
      setPageError(t('account_themeError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function resetColor() {
    if (operation.current || themeAccent === DEFAULT_ACCENT_HEX) return;
    operation.current = true;
    setBusy(true);
    setColorError('');
    setPageError('');
    try {
      await resetThemeAccent();
      setHexDraft(DEFAULT_ACCENT_HEX);
      showToast(`${t('account_colorLabel')} ${DEFAULT_ACCENT_HEX}`, 'info');
    } catch {
      setPageError(t('account_themeError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function chooseLanguage(code: LanguageCode) {
    if (operation.current || code === language) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await setLanguage(code);
      const picked = LANGUAGE_OPTIONS.find((item) => item.code === code);
      if (picked) showToast(picked.nativeLabel, 'info');
    } catch {
      setPageError(t('account_langError'));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function leave() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await signOut();
    } catch {
      setPageError(t('account_signOutError'));
    } finally {
      setLeaving(false);
      operation.current = false;
      setBusy(false);
    }
  }

  const rowTitleStyle = [styles.rowTitle, { color: colors.textPrimary, fontFamily: colors.fontSemibold }];
  const sublabel = [financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }];
  const description = [financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }];
  const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border };
  const livePreviewHex = normalizeHexColor(hexDraft) ?? themeAccent;
  const activeLangLabel = LANGUAGE_OPTIONS.find((item) => item.code === language)?.nativeLabel ?? 'Bahasa Indonesia';
  const appearanceSummary = `${theme === 'terang' ? t('account_themeLight') : t('account_themeDark')} · ${t(STYLE_META[themeStyle].key)}`;
  const initialLetter = (savedName || user?.email || 'U').slice(0, 1).toUpperCase();

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('account_title')} onBack={navigation.getState().index > 0 ? () => navigation.goBack() : undefined} />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {!!pageError && <InlineNotice message={pageError} />}

        {/* 1. Compact Profile Card */}
        <Card style={styles.profileCard}>
          <View style={styles.profileRow}>
            <View style={[styles.avatar, { backgroundColor: colors.accentSoft, borderColor: colors.sketchInk ? colors.ink : 'transparent', borderWidth: colors.sketchInk ? 1.5 : 0 }]}>
              <Text style={[styles.avatarText, { color: colors.sketchInk ? colors.ink : colors.accent, fontFamily: colors.fontDisplay }]}>{initialLetter}</Text>
            </View>
            <View style={styles.rowText}>
              <Text numberOfLines={1} style={[styles.profileName, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{savedName || t('account_nicknamePlaceholder')}</Text>
              <Text numberOfLines={1} style={description}>{user?.email}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common_edit')}
              hitSlop={6}
              onPress={() => { setProfileMessage(''); setEditingName((v) => !v); }}
              style={({ pressed }) => [styles.editChip, { backgroundColor: pressed || editingName ? colors.accentSoft : colors.bgInput, borderColor: colors.border }]}
            >
              <Pencil size={15} color={colors.accent} />
            </Pressable>
          </View>
          {editingName && (
            <View style={[styles.nameEditor, divider]}>
              <Text style={sublabel}>{t('account_nickname')}</Text>
              <TextInput
                accessibilityLabel={t('account_nickname')}
                value={draft}
                onChangeText={(value) => { setDraft(value); setProfileMessage(''); }}
                placeholder={t('account_nicknamePlaceholder')}
                placeholderTextColor={colors.textMuted}
                style={[
                  financeStyles.input,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    borderRadius: colors.controlRadius,
                    color: colors.textPrimary,
                    fontFamily: colors.fontMedium,
                  },
                ]}
                editable={!busy}
                autoCapitalize="words"
                maxLength={MAX_NAME_LENGTH}
                onSubmitEditing={updateName}
              />
              {!!profileMessage && <Text accessibilityLiveRegion="polite" style={[description, { color: colors.red }]}>{profileMessage}</Text>}
              <View style={styles.inlineActions}>
                <ActionButton size="sm" label={t('common_cancel')} onPress={() => { setDraft(savedName); setEditingName(false); }} variant="secondary" disabled={busy} />
                <ActionButton size="sm" label={t('account_saveName')} onPress={updateName} disabled={busy || cleanName(draft) === savedName} />
              </View>
            </View>
          )}
        </Card>

        {/* 2. Finance Tools Group */}
        <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>{t('account_toolsTitle')}</Text>
        <Card padded={false}>
          <MenuRow icon={Wallet} title={t('account_walletsTitle')} subtitle={t('account_walletsDesc')} onPress={() => navigation.navigate('Accounts')} />
          <MenuRow icon={ArrowLeftRight} title={t('account_transferTitle')} subtitle={t('account_transferDesc')} onPress={() => navigation.navigate('Transfer')} topBorder />
          <MenuRow icon={Target} title={t('account_budgetsTitle')} subtitle={t('account_budgetsDesc')} onPress={() => navigation.navigate('Budgets')} topBorder />
          <MenuRow icon={PiggyBank} title={t('account_goalsTitle')} subtitle={t('account_goalsDesc')} onPress={() => navigation.navigate('Goals')} topBorder />
          <MenuRow icon={HandCoins} title={t('account_debtsTitle')} subtitle={t('account_debtsDesc')} onPress={() => navigation.navigate('Debts')} topBorder />
          <MenuRow icon={Repeat} title={t('recurring_title')} subtitle={t('recurring_desc')} onPress={() => navigation.navigate('Recurring')} topBorder />
          <MenuRow icon={Tags} title={t('account_categoriesTitle')} subtitle={t('account_categoriesDesc')} onPress={() => navigation.navigate('Categories')} topBorder />
        </Card>

        {/* 3. Preferences Group (Appearance, Language, PIN) */}
        <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>{t('account_appearance')}</Text>
        <Card padded={false}>
          {/* Appearance */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openAppearance }}
            onPress={() => setOpenAppearance((v) => !v)}
            style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Palette size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('account_appearance')}</Text>
              <View style={styles.summaryRow}>
                <View style={[styles.summaryDot, { backgroundColor: themeAccent }]} />
                <Text numberOfLines={1} style={description}>{appearanceSummary}</Text>
              </View>
            </View>
            {openAppearance ? <ChevronUp size={17} color={colors.textMuted} /> : <ChevronDown size={17} color={colors.textMuted} />}
          </Pressable>
          {openAppearance && (
            <View style={[styles.accordionPanel, divider]}>
              <Text style={sublabel}>{t('account_modeLabel')}</Text>
              <View style={financeStyles.choices}>
                {themeOptions.map((option) => (
                  <Choice
                    key={option.value}
                    swatch={option.swatch}
                    label={option.value === 'terang' ? t('account_themeLight') : t('account_themeDark')}
                    selected={theme === option.value}
                    onPress={() => chooseTheme(option.value)}
                    disabled={busy}
                  />
                ))}
              </View>

              <Text style={[sublabel, { marginTop: 2 }]}>{t('account_styleLabel')}</Text>
              <View style={styles.styleGrid}>
                {THEME_STYLE_OPTIONS.map((option) => {
                  const selected = themeStyle === option.value;
                  const preview = resolveThemeColors(theme, option.value, themeAccent);
                  const meta = STYLE_META[option.value];
                  const Icon = meta.icon;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => chooseStyle(option.value)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.styleTile,
                        {
                          backgroundColor: selected ? colors.accentSoft : colors.bgInput,
                          borderColor: selected ? colors.accent : preview.surfaceBorderWidth > 0 ? preview.surfaceBorder : colors.border,
                          borderWidth: selected ? 2 : preview.surfaceBorderWidth >= 2 ? 2 : 1,
                          borderStyle: preview.surfaceBorderStyle,
                          borderRadius: preview.controlRadius,
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        },
                      ]}
                    >
                      <View style={[styles.stylePreview, { backgroundColor: preview.bgPrimary, borderRadius: Math.max(6, preview.controlRadius - 4), borderColor: preview.surfaceBorder, borderWidth: preview.surfaceBorderWidth > 0 ? 1 : 0 }]}>
                        <View style={[styles.styleMiniCard, { backgroundColor: preview.bgCardSolid, borderColor: preview.surfaceBorder, borderWidth: preview.surfaceBorderWidth >= 1.5 ? 1.5 : 0 }]}>
                          <Icon size={14} color={preview.sketchInk ? preview.ink : preview.accent} />
                        </View>
                        <View style={[styles.styleDot, { backgroundColor: preview.sketchInk ? (preview.noteHighlight ?? '#FCE96A') : preview.gradient[1] }]} />
                        {selected && (
                          <View style={[styles.styleCheck, { backgroundColor: colors.accent }]}>
                            <Check size={10} color={colors.onAccent} strokeWidth={3} />
                          </View>
                        )}
                      </View>
                      <Text numberOfLines={1} style={[styles.styleLabel, { color: colors.textPrimary, fontFamily: preview.fontSemibold }]}>
                        {t(meta.key)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.colorHeader}>
                <Palette size={15} color={colors.accent} />
                <Text style={sublabel}>{t('account_colorLabel')}</Text>
                {themeAccent !== DEFAULT_ACCENT_HEX && (
                  <Pressable accessibilityRole="button" onPress={resetColor} disabled={busy} hitSlop={8} style={styles.resetBtn}>
                    <RotateCcw size={12} color={colors.accent} />
                    <Text style={[styles.resetText, { color: colors.accent, fontFamily: colors.fontSemibold }]}>
                      {t('account_resetColor')}
                    </Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.presetRow}>
                {ACCENT_PRESETS.map((preset) => {
                  const active = themeAccent === preset.hex;
                  return (
                    <Pressable
                      key={preset.hex}
                      accessibilityRole="button"
                      accessibilityLabel={preset.name}
                      accessibilityState={{ selected: active }}
                      onPress={() => chooseAccent(preset.hex)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.presetCircle,
                        {
                          backgroundColor: preset.hex,
                          borderColor: active ? colors.textPrimary : colors.border,
                          borderWidth: active ? 2.5 : 1,
                          transform: [{ scale: pressed ? 0.92 : 1 }],
                        },
                      ]}
                    >
                      {active && <Check size={14} color={readableOnColor(preset.hex)} strokeWidth={3} />}
                    </Pressable>
                  );
                })}
              </View>

              <Text style={sublabel}>{t('account_customHexLabel')}</Text>
              <View style={styles.hexRow}>
                <View style={[styles.hexSwatch, { backgroundColor: livePreviewHex, borderColor: colors.border }]} />
                <TextInput
                  accessibilityLabel={t('account_customHexLabel')}
                  value={hexDraft}
                  onChangeText={(value) => { setHexDraft(value); setColorError(''); }}
                  placeholder="#5B47E0"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={7}
                  editable={!busy}
                  onSubmitEditing={() => chooseAccent(hexDraft)}
                  style={[
                    financeStyles.input,
                    styles.hexInput,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                      borderRadius: colors.controlRadius,
                      color: colors.textPrimary,
                      fontFamily: colors.fontBold,
                    },
                  ]}
                />
                <ActionButton size="sm" label={t('account_applyColor')} variant="secondary" onPress={() => chooseAccent(hexDraft)} disabled={busy} />
              </View>
              {!!colorError && <Text accessibilityRole="alert" style={[financeStyles.muted, { color: colors.red, fontFamily: colors.fontBody }]}>{colorError}</Text>}
              <Text style={description}>{t('account_currencyNote')}</Text>
            </View>
          )}

          {/* Language */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openLanguage }}
            onPress={() => setOpenLanguage((v) => !v)}
            style={({ pressed }) => [styles.menuRow, divider, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Globe size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('account_language')}</Text>
              <Text numberOfLines={1} style={description}>{activeLangLabel}</Text>
            </View>
            {openLanguage ? <ChevronUp size={17} color={colors.textMuted} /> : <ChevronDown size={17} color={colors.textMuted} />}
          </Pressable>
          {openLanguage && (
            <View style={[styles.accordionPanel, divider]}>
              <Text style={description}>{t('account_languageDesc')}</Text>
              <View style={financeStyles.choices}>
                {LANGUAGE_OPTIONS.map((item) => (
                  <Choice
                    key={item.code}
                    label={item.nativeLabel}
                    selected={language === item.code}
                    onPress={() => chooseLanguage(item.code)}
                    disabled={busy}
                  />
                ))}
              </View>
            </View>
          )}

          {/* PIN Lock */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openPin }}
            onPress={() => setOpenPin((v) => !v)}
            style={({ pressed }) => [styles.menuRow, divider, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Lock size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('account_pinTitle')}</Text>
            </View>
            <View style={[styles.pinBadge, { backgroundColor: pinEnabled ? colors.greenBg : colors.bgInput }]}>
              <Text style={[styles.pinBadgeText, { color: pinEnabled ? colors.green : colors.textMuted, fontFamily: colors.fontBold }]}>
                {pinEnabled ? 'Aktif' : 'Nonaktif'}
              </Text>
            </View>
            {openPin ? <ChevronUp size={17} color={colors.textMuted} /> : <ChevronDown size={17} color={colors.textMuted} />}
          </Pressable>
          {openPin && (
            <View style={[styles.accordionPanel, divider]}>
              <Text style={description}>
                {pinEnabled ? t('account_pinActiveDesc') : t('account_pinInactiveDesc')}
              </Text>
              {pinEnabled && biometricAvailable && (
                <View style={[styles.biometricRow, { borderColor: colors.border, backgroundColor: colors.bgInput }]}>
                  <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}>
                    {biometricKind === 'face'
                      ? <ScanFace size={17} color={colors.accent} />
                      : <Fingerprint size={17} color={colors.accent} />}
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                      {t('account_biometricTitle')}
                    </Text>
                    <Text style={description}>{t('account_biometricDesc')}</Text>
                  </View>
                  <Switch
                    accessibilityLabel={t('account_biometricTitle')}
                    value={biometricEnabled}
                    disabled={busy || bioBusy}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.onAccent}
                    onValueChange={async (next) => {
                      if (bioBusy) return;
                      setBioBusy(true);
                      setPinMessage('');
                      try {
                        const ok = await setBiometricEnabled(next, {
                          promptMessage: t('pin_biometricPrompt'),
                          cancelLabel: t('pin_biometricCancel'),
                          fallbackLabel: t('pin_biometricFallback'),
                        });
                        if (ok) {
                          const msg = next ? t('account_biometricEnabled') : t('account_biometricDisabled');
                          setPinMessage(msg);
                          showToast(msg);
                        } else {
                          setPinMessage(t('account_biometricFailed'));
                        }
                      } finally {
                        setBioBusy(false);
                      }
                    }}
                  />
                </View>
              )}
              {!!pinMessage && <Text accessibilityLiveRegion="polite" style={[description, { color: colors.green }]}>{pinMessage}</Text>}
              <View style={styles.inlineActions}>
                {pinEnabled ? (
                  <>
                    <ActionButton size="sm" label={t('account_pinChange')} onPress={() => { setPinMessage(''); setPinMode('change'); }} variant="secondary" disabled={busy} />
                    <ActionButton size="sm" label={t('account_pinDisable')} onPress={() => { setPinMessage(''); setPinMode('disable'); }} variant="danger" disabled={busy} />
                  </>
                ) : (
                  <ActionButton size="sm" label={t('account_pinEnable')} onPress={() => { setPinMessage(''); setPinMode('setup'); }} disabled={busy} />
                )}
              </View>
            </View>
          )}

          {/* Privacy: Hide balance on launch */}
          <View style={[styles.menuRow, divider]}>
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><EyeOff size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('settings_privacyTitle')}</Text>
              <Text numberOfLines={2} style={description}>{t('settings_privacyDesc')}</Text>
            </View>
            <Switch
              accessibilityLabel={t('settings_hideOnLaunch')}
              value={hideOnLaunch}
              onValueChange={(next) => { tapLight(); void setHideOnLaunch(next); }}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.onAccent}
            />
          </View>

          {/* Daily Reminder */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openReminder }}
            onPress={() => setOpenReminder((v) => !v)}
            style={({ pressed }) => [styles.menuRow, divider, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Bell size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('settings_reminderTitle')}</Text>
              <Text numberOfLines={1} style={description}>{reminder.enabled ? reminder.time : 'Nonaktif'}</Text>
            </View>
            {openReminder ? <ChevronUp size={17} color={colors.textMuted} /> : <ChevronDown size={17} color={colors.textMuted} />}
          </Pressable>
          {openReminder && (
            <View style={[styles.accordionPanel, divider]}>
              <View style={styles.switchRow}>
                <Text style={[description, { flex: 1 }]}>{t('settings_reminderDesc')}</Text>
                <Switch
                  accessibilityLabel={t('settings_reminderTitle')}
                  value={reminder.enabled}
                  onValueChange={(enabled) => { tapLight(); void saveReminder({ ...reminder, enabled }); }}
                  trackColor={{ false: colors.border, true: colors.accent }}
                  thumbColor={colors.onAccent}
                />
              </View>
              {reminder.enabled && (
                <>
                  <Text style={sublabel}>{t('settings_reminderTime')}</Text>
                  <View style={financeStyles.choices}>
                    {REMINDER_TIMES.map((timeVal) => (
                      <Choice
                        key={timeVal}
                        label={timeVal}
                        selected={reminder.time === timeVal}
                        onPress={() => { tapLight(); void saveReminder({ ...reminder, time: timeVal }); }}
                      />
                    ))}
                  </View>
                </>
              )}
            </View>
          )}

          {/* Data Backup & CSV Import */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openBackup }}
            onPress={() => setOpenBackup((v) => !v)}
            style={({ pressed }) => [styles.menuRow, divider, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Database size={17} color={colors.accent} /></View>
            <View style={styles.rowText}>
              <Text style={rowTitleStyle}>{t('settings_backupTitle')}</Text>
              <Text numberOfLines={1} style={description}>{t('settings_backupDesc')}</Text>
            </View>
            {openBackup ? <ChevronUp size={17} color={colors.textMuted} /> : <ChevronDown size={17} color={colors.textMuted} />}
          </Pressable>
          {openBackup && (
            <View style={[styles.accordionPanel, divider]}>
              <View style={styles.inlineActions}>
                <ActionButton
                  size="sm"
                  variant="secondary"
                  label={exportingJson ? t('common_processing') : t('settings_exportJson')}
                  disabled={exportingJson}
                  onPress={() => void exportJsonBackup()}
                  icon={<Download size={15} color={colors.textPrimary} />}
                />
                <ActionButton
                  size="sm"
                  label={t('settings_importCsv')}
                  onPress={() => void openCsvImportModal()}
                  icon={<Upload size={15} color={colors.onAccent} />}
                />
              </View>
            </View>
          )}
        </Card>

        {/* 4. Support & Account Actions Group */}
        <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>{t('account_security')}</Text>
        <Card padded={false}>
          <MenuRow icon={MessageSquarePlus} title={t('account_feedbackTitle')} subtitle={t('account_feedbackDesc')} onPress={() => navigation.navigate('Feedback')} />
          {Platform.OS !== 'web' && (
            <MenuRow
              icon={RefreshCw}
              title={t('account_checkUpdateTitle')}
              subtitle={checkingUpdate ? t('account_updateChecking') : `v${installedVersion} · ${t('account_checkUpdateDesc')}`}
              topBorder
              disabled={busy || checkingUpdate}
              onPress={async () => {
                if (checkingUpdate) return;
                setCheckingUpdate(true);
                try {
                  if (Platform.OS === 'android') {
                    const release = await fetchLatestApkRelease();
                    if (shouldShowApkUpdatePrompt({ installedVersion, release, manual: true })) {
                      setApkUpdate(release);
                      return;
                    }
                  }
                  const status = await checkAndFetchNativeUpdate();
                  if (status === 'downloaded') {
                    showToast(t('account_updateReady'));
                    await applyNativeUpdate();
                  } else if (status === 'up-to-date') {
                    showToast(t('account_updateLatest'));
                  } else if (status === 'unsupported') {
                    showToast(t('account_updateUnsupported'));
                  } else {
                    showToast(t('account_updateError'), 'error');
                  }
                } finally {
                  setCheckingUpdate(false);
                }
              }}
            />
          )}
          <MenuRow
            icon={Compass}
            title={t('account_tourTitle')}
            subtitle={t('account_tourDesc')}
            topBorder
            onPress={() => {
              navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('Beranda', { screen: 'HomeMain', params: { tour: Date.now() } });
              startTour();
            }}
          />
          {user?.passwordSignIn && (
            <MenuRow
              icon={KeyRound}
              title={t('account_changePassword')}
              topBorder
              onPress={() => navigation.navigate('UpdatePassword')}
            />
          )}
          <MenuRow
            icon={LogOut}
            title={t('account_signOut')}
            destructive
            topBorder
            disabled={busy}
            onPress={() => setLeaving(true)}
          />
        </Card>
      </ScrollView>
      </KeyboardAvoidingView>
      {importOpen && (
        <Modal visible transparent animationType="fade" onRequestClose={() => !importingCsv && setImportOpen(false)}>
          <Pressable accessibilityLabel={t('common_close')} style={styles.modalScrim} onPress={() => !importingCsv && setImportOpen(false)} />
          <View style={styles.modalCenter} pointerEvents="box-none">
            <View
              accessibilityViewIsModal
              style={[
                styles.importDialog,
                {
                  backgroundColor: colors.bgModal,
                  borderRadius: colors.cardRadius + 4,
                  borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
                  borderWidth: Math.max(1, colors.surfaceBorderWidth),
                },
              ]}
            >
              <View style={styles.profileRow}>
                <Text accessibilityRole="header" style={[styles.profileName, { flex: 1, color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
                  {t('settings_importCsv')}
                </Text>
                <Pressable accessibilityRole="button" onPress={() => !importingCsv && setImportOpen(false)} hitSlop={8} style={styles.editChip}>
                  <X size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
              <Text style={description}>{t('settings_importDesc')}</Text>
              {Platform.OS === 'web' && (
                <ActionButton size="sm" variant="secondary" label="Pilih file .csv" onPress={pickCsvFileWeb} disabled={importingCsv} />
              )}
              <TextInput
                accessibilityLabel={t('settings_importPaste')}
                value={csvText}
                onChangeText={setCsvText}
                multiline
                placeholder={'Tanggal,Dompet,Kategori,Jenis,Nominal,Catatan\n2026-12-01,BCA,Makanan & Minuman,Pengeluaran,25000,Nasi goreng'}
                placeholderTextColor={colors.textMuted}
                editable={!importingCsv}
                style={[
                  financeStyles.input,
                  styles.csvInput,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {importWallets.filter((w) => !w.archived_at).length > 0 && (
                <View style={financeStyles.field}>
                  <Text style={sublabel}>{t('settings_importWallet')}</Text>
                  <WalletChoices
                    wallets={importWallets.filter((w) => !w.archived_at)}
                    allWallets={importWallets}
                    selectedId={importWalletId}
                    disabled={importingCsv}
                    onSelect={setImportWalletId}
                  />
                </View>
              )}
              {csvText.trim().length > 0 && (
                <Text style={[description, { color: parsedCsv.rows.length > 0 ? colors.green : colors.red, fontFamily: colors.fontSemibold }]}>
                  {parsedCsv.rows.length > 0 ? t('settings_importPreview', { n: parsedCsv.rows.length }) : t('settings_importEmpty')}
                </Text>
              )}
              <View style={styles.inlineActions}>
                <ActionButton size="sm" variant="secondary" label={t('common_cancel')} onPress={() => setImportOpen(false)} disabled={importingCsv} />
                <ActionButton
                  size="sm"
                  label={importingCsv ? t('common_processing') : t('settings_importConfirm', { n: parsedCsv.rows.length })}
                  disabled={importingCsv || parsedCsv.rows.length === 0}
                  onPress={() => void runCsvImport()}
                />
              </View>
            </View>
          </View>
        </Modal>
      )}
      {leaving && (
        <ConfirmDialog
          title={t('account_signOutTitle')}
          message={t('account_signOutMsg')}
          action={t('account_signOut')}
          busy={busy}
          onConfirm={leave}
          onCancel={() => setLeaving(false)}
        />
      )}
      {pinMode && <PinSetupModal mode={pinMode} onClose={() => setPinMode(null)} onDone={(message) => { setPinMode(null); setPinMessage(message); showToast(message); }} />}
      <ApkUpdateModal
        visible={Boolean(apkUpdate)}
        currentVersion={installedVersion}
        release={apkUpdate}
        onDownload={() => {
          if (!apkUpdate) return;
          void Linking.openURL(apkUpdate.downloadUrl).catch(() => {
            showToast(t('apk_updateOpenFailed'), 'error');
          });
        }}
        onDismiss={() => {
          if (apkUpdate) void setDismissedApkVersion(apkUpdate.version);
          setApkUpdate(null);
        }}
      />
    </SafeAreaView>
  );
}

function MenuRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
  topBorder = false,
  destructive = false,
  disabled = false,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress: () => void;
  topBorder?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const iconColor = destructive ? colors.red : colors.accent;
  const iconBg = destructive ? colors.redBg : colors.accentSoft;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        topBorder && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
        pressed && { backgroundColor: colors.bgInput },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: iconBg }]}><Icon size={17} color={iconColor} /></View>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: destructive ? colors.red : colors.textPrimary, fontFamily: colors.fontSemibold }]}>{title}</Text>
        {!!subtitle && <Text numberOfLines={1} style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{subtitle}</Text>}
      </View>
      {!destructive && <ChevronRight size={17} color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  profileCard: { gap: 10 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16 },
  profileName: { fontSize: 15.5 },
  editChip: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  nameEditor: { gap: 8, paddingTop: 10 },
  inlineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  groupTitle: { fontSize: 12.5, paddingHorizontal: 4, marginTop: 2 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 10, minHeight: 50 },
  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: 14.5 },
  accordionPanel: { padding: 13, gap: 9 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryDot: { width: 9, height: 9, borderRadius: 4.5 },
  pinBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pinBadgeText: { fontSize: 11.5 },
  styleGrid: { flexDirection: 'row', gap: 7 },
  styleTile: { flex: 1, padding: 7, gap: 6 },
  stylePreview: { height: 34, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  styleMiniCard: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  styleDot: { width: 9, height: 9, borderRadius: 4.5 },
  styleCheck: { marginLeft: 'auto', width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  styleLabel: { fontSize: 12, textAlign: 'center' },
  colorHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  resetBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 6 },
  resetText: { fontSize: 12 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  presetCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hexSwatch: { width: 36, height: 36, borderRadius: 10, borderWidth: 1.5 },
  hexInput: { flex: 1, minWidth: 0, letterSpacing: 0.6 },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 56,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(14,12,40,0.5)' },
  modalCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  importDialog: { width: '100%', maxWidth: 400, padding: 18, gap: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  csvInput: { minHeight: 110, textAlignVertical: 'top' },
});
