import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, CheckCircle2, Mic, RefreshCw, Settings, ShieldCheck, X } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { tapLight } from '../lib/haptics';
import { ActionButton, surfaceWebStyle } from './FinanceUI';

export type PermissionKind = 'microphone' | 'camera';
export type PermissionPromptMode = 'ask' | 'settings';

interface Props {
  visible: boolean;
  kind: PermissionKind;
  mode: PermissionPromptMode;
  busy?: boolean;
  onAllow: () => void;
  onOpenSettings: () => void;
  onRecheck: () => void;
  onFallback: () => void;
  onClose: () => void;
}

export default function PermissionModal({
  visible,
  kind,
  mode,
  busy,
  onAllow,
  onOpenSettings,
  onRecheck,
  onFallback,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();

  const isMic = kind === 'microphone';
  const isSettings = mode === 'settings';
  const isWeb = Platform.OS === 'web';

  const title = isMic ? t('perm_micTitle') : t('perm_camTitle');
  const body = isSettings
    ? isWeb
      ? (isMic ? t('perm_webHintMic') : t('perm_webHintCam'))
      : (isMic ? t('perm_micDeniedBody') : t('perm_camDeniedBody'))
    : (isMic ? t('perm_micBody') : t('perm_camBody'));

  const benefits = isMic
    ? [t('perm_micBenefit1'), t('perm_micBenefit2')]
    : [t('perm_camBenefit1'), t('perm_camBenefit2')];

  const primaryLabel = isSettings
    ? (isWeb ? t('common_retry') : t('perm_openSettings'))
    : (isMic ? t('perm_micAllow') : t('perm_camAllow'));

  const fallbackLabel = isMic ? t('perm_fallbackType') : t('perm_fallbackGallery');

  const Icon = isMic ? Mic : Camera;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
      <View style={[styles.overlay, { backgroundColor: 'rgba(14, 12, 40, 0.52)' }]}>
        <Pressable accessibilityLabel={t('common_close')} style={StyleSheet.absoluteFill} onPress={() => { if (!busy) onClose(); }} />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: colors.bgModal,
              borderRadius: colors.cardRadius + 4,
              borderWidth: Math.max(1, colors.surfaceBorderWidth),
              borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
              borderStyle: colors.surfaceBorderStyle,
            },
            surfaceWebStyle(colors),
          ]}
        >
          <View style={styles.topRow}>
            <View style={[styles.iconBadge, { backgroundColor: isSettings ? colors.redBg : colors.accentSoft }]}>
              <Icon size={24} color={isSettings ? colors.red : colors.accent} strokeWidth={2.2} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common_close')}
              disabled={busy}
              onPress={() => { tapLight(); onClose(); }}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.border },
              ]}
            >
              <X size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
            {title}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
            {body}
          </Text>

          {!isSettings && (
            <View style={[styles.benefitsBox, { backgroundColor: colors.bgInput, borderColor: colors.border, borderRadius: colors.controlRadius }]}>
              {benefits.map((line, index) => (
                <View key={index} style={styles.benefitRow}>
                  {index === 0
                    ? <CheckCircle2 size={16} color={colors.green} style={styles.benefitIcon} />
                    : <ShieldCheck size={16} color={colors.accent} style={styles.benefitIcon} />}
                  <Text style={[styles.benefitText, { color: colors.textPrimary, fontFamily: colors.fontMedium }]}>{line}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.actions}>
            <ActionButton
              label={primaryLabel}
              disabled={busy}
              onPress={() => {
                tapLight();
                if (isSettings) {
                  if (isWeb) onAllow();
                  else onOpenSettings();
                } else {
                  onAllow();
                }
              }}
              icon={isSettings && !isWeb
                ? <Settings size={17} color={colors.onAccent} />
                : <Icon size={17} color={colors.onAccent} />}
            />

            {isSettings && !isWeb && (
              <ActionButton
                size="sm"
                variant="secondary"
                label={t('perm_recheck')}
                disabled={busy}
                onPress={() => { tapLight(); onRecheck(); }}
                icon={<RefreshCw size={15} color={colors.textPrimary} />}
              />
            )}

            <ActionButton
              size="sm"
              variant="quiet"
              label={fallbackLabel}
              disabled={busy}
              onPress={() => { tapLight(); onFallback(); }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    padding: 20,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    lineHeight: 24,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  benefitsBox: {
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  benefitIcon: {
    marginTop: 2,
  },
  benefitText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    gap: 8,
    marginTop: 4,
  },
});
