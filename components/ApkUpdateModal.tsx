import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, Download, Sparkles, X } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { tapLight } from '../lib/haptics';
import type { ApkReleaseInfo } from '../lib/nativeUpdateRules';
import { ActionButton, surfaceWebStyle } from './FinanceUI';

interface Props {
  visible: boolean;
  currentVersion: string;
  release: ApkReleaseInfo | null;
  onDownload: () => void;
  onDismiss: () => void;
}

export default function ApkUpdateModal({ visible, currentVersion, release, onDownload, onDismiss }: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();

  if (!release) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => { if (!release.mandatory) onDismiss(); }}
    >
      <View style={[styles.overlay, { backgroundColor: 'rgba(14, 12, 40, 0.52)' }]}>
        <Pressable
          accessibilityLabel={t('common_close')}
          style={StyleSheet.absoluteFill}
          onPress={() => { if (!release.mandatory) onDismiss(); }}
        />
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
            <View style={[styles.iconBadge, { backgroundColor: colors.accentSoft }]}>
              <Sparkles size={24} color={colors.accent} strokeWidth={2.2} />
            </View>
            {!release.mandatory && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common_close')}
                onPress={() => { tapLight(); onDismiss(); }}
                style={({ pressed }) => [
                  styles.closeBtn,
                  { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.border },
                ]}
              >
                <X size={18} color={colors.textPrimary} />
              </Pressable>
            )}
          </View>

          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
            {t('apk_updateTitle', { version: release.version })}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
            {t('apk_updateBody', { current: currentVersion })}
          </Text>

          {release.notes.length > 0 && (
            <View style={[styles.notesBox, { backgroundColor: colors.bgInput, borderColor: colors.border, borderRadius: colors.controlRadius }]}>
              <Text style={[styles.notesLabel, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>
                {t('apk_updateWhatsNew')}
              </Text>
              {release.notes.map((line, index) => (
                <View key={index} style={styles.noteRow}>
                  <CheckCircle2 size={15} color={colors.green} style={styles.noteIcon} />
                  <Text style={[styles.noteText, { color: colors.textPrimary, fontFamily: colors.fontMedium }]}>{line}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.actions}>
            <ActionButton
              label={t('apk_updateDownload', { version: release.version })}
              onPress={() => { tapLight(); onDownload(); }}
              icon={<Download size={17} color={colors.onAccent} />}
            />
            {!release.mandatory && (
              <ActionButton
                size="sm"
                variant="quiet"
                label={t('apk_updateLater')}
                onPress={() => { tapLight(); onDismiss(); }}
              />
            )}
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
  notesBox: {
    borderWidth: 1,
    padding: 12,
    gap: 7,
  },
  notesLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  noteIcon: {
    marginTop: 2,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    gap: 8,
    marginTop: 4,
  },
});
