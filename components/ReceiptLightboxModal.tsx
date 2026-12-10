import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import type { ReceiptImage } from '../lib/capture';
import { tapLight } from '../lib/haptics';

interface Summary {
  merchant?: string | null;
  amountText?: string | null;
  date?: string | null;
}

interface Props {
  visible: boolean;
  receipt: ReceiptImage | null;
  summary?: Summary;
  onRotate?: () => void;
  onClose: () => void;
}

export default function ReceiptLightboxModal({ visible, receipt, summary, onRotate, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { width: winW, height: winH } = useWindowDimensions();
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!visible) setZoomed(false);
  }, [visible]);

  if (!receipt) return null;

  const baseW = Math.min(winW - 32, 460);
  const baseH = Math.max(260, Math.min(winH * 0.62, 540));
  const scale = zoomed ? 1.85 : 1;
  const stageW = Math.round(baseW * scale);
  const stageH = Math.round(baseH * scale);
  const rotation = receipt.rotation ?? 0;

  const metaParts = [summary?.merchant, summary?.date].filter((v): v is string => Boolean(v));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.topBar}>
          <Text numberOfLines={1} style={[styles.topTitle, { fontFamily: colors.fontBold }]}>
            {t('receipt_viewPhoto')}
          </Text>
          <View style={styles.topActions}>
            {onRotate && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('receipt_rotate')}
                onPress={() => { tapLight(); onRotate(); }}
                style={styles.iconBtn}
              >
                <RotateCw size={18} color="#FFFFFF" />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('receipt_zoom')}
              onPress={() => { tapLight(); setZoomed((z) => !z); }}
              style={styles.iconBtn}
            >
              {zoomed ? <ZoomOut size={18} color="#FFFFFF" /> : <ZoomIn size={18} color="#FFFFFF" />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common_close')}
              onPress={() => { tapLight(); onClose(); }}
              style={styles.iconBtn}
            >
              <X size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollInner, zoomed && styles.scrollZoomed]}
          horizontal={zoomed}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollInner}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('receipt_zoomHint')}
              onPress={() => { tapLight(); setZoomed((z) => !z); }}
              style={[styles.imageFrame, { width: stageW, height: stageH }]}
            >
              <Image
                source={{ uri: receipt.uri }}
                resizeMode="contain"
                style={[
                  styles.image,
                  rotation ? { transform: [{ rotate: `${rotation}deg` }] } : null,
                ]}
              />
            </Pressable>
          </ScrollView>
        </ScrollView>

        <View style={styles.bottomBar}>
          <Text style={[styles.hintText, { fontFamily: colors.fontBody }]}>
            {t('receipt_zoomHint')}
          </Text>
          {(summary?.amountText || metaParts.length > 0) && (
            <View style={[styles.summaryStrip, { backgroundColor: colors.bgModal, borderRadius: colors.controlRadius }]}>
              <View style={styles.summaryMeta}>
                {metaParts.length > 0 && (
                  <Text numberOfLines={1} style={[styles.summaryLabel, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>
                    {metaParts.join(' · ')}
                  </Text>
                )}
              </View>
              {!!summary?.amountText && (
                <Text style={[styles.summaryAmount, { color: colors.accent, fontFamily: colors.fontBold }]}>
                  {summary.amountText}
                </Text>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 10, 32, 0.94)',
    paddingTop: 44,
    paddingBottom: 20,
    paddingHorizontal: 16,
    gap: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollInner: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollZoomed: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  imageFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  bottomBar: {
    gap: 8,
  },
  hintText: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    textAlign: 'center',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  summaryMeta: {
    flex: 1,
    minWidth: 0,
  },
  summaryLabel: {
    fontSize: 13,
  },
  summaryAmount: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
});
