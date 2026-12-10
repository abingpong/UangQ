import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, ImageUp, RefreshCw, X } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';
import { ActionButton, Card, InlineNotice } from './FinanceUI';
import type { WebCameraCaptureProps } from './WebCameraCapture';

type CameraState =
  | { status: 'requesting' }
  | { status: 'ready' }
  | { status: 'capturing' }
  | { status: 'error'; message: string };

export default function WebCameraCapture({ onCapture, onPickGallery, onCancel }: WebCameraCaptureProps) {
  const { colors } = useTheme();
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [state, setState] = useState<CameraState>({ status: 'requesting' });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const openCamera = useCallback(async (targetFacing: 'environment' | 'user') => {
    stopStream();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setState({
        status: 'error',
        message: 'Kamera browser tidak tersedia atau memerlukan HTTPS. Silakan upload foto nota dari galeri.',
      });
      return;
    }
    setState({ status: 'requesting' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: targetFacing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});
      }
      setState({ status: 'ready' });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setState({
          status: 'error',
          message: 'Izin kamera ditolak. Izinkan kamera di browser lalu coba lagi, atau upload foto dari galeri.',
        });
      } else {
        setState({
          status: 'error',
          message: 'Kamera tidak ditemukan atau sedang dipakai aplikasi lain. Anda tetap bisa upload foto dari galeri.',
        });
      }
    }
  }, [stopStream]);

  useEffect(() => {
    void openCamera(facing);
    return () => {
      stopStream();
    };
  }, [facing, openCamera, stopStream]);

  function handleGallery() {
    stopStream();
    onPickGallery();
  }

  function handleCancel() {
    stopStream();
    onCancel();
  }

  async function takePhoto() {
    const video = videoRef.current;
    if (!video || state.status !== 'ready') return;
    setState({ status: 'capturing' });
    try {
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 960;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia');
      ctx.drawImage(video, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      const uri = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/jpeg', 0.9);
      stopStream();
      onCapture({ uri, width, height });
    } catch {
      setState({
        status: 'error',
        message: 'Gagal mengambil foto dari kamera. Coba lagi atau upload foto dari galeri.',
      });
    }
  }

  const cameraActive = state.status === 'ready' || state.status === 'capturing';

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          Kamera foto nota
        </Text>
        <View style={styles.headActions}>
          {cameraActive && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Putar kamera"
              onPress={() => setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              hitSlop={6}
              style={[styles.iconBtn, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
            >
              <RefreshCw size={15} color={colors.textPrimary} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup kamera"
            onPress={handleCancel}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
          >
            <X size={16} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      {state.status !== 'error' && (
        <View style={styles.viewport}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => { void videoRef.current?.play().catch(() => {}); }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          {cameraActive && (
            <View pointerEvents="none" style={styles.guideOverlay}>
              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />
              <View style={styles.guideCaptionWrap}>
                <Text style={styles.guideCaption}>Posisikan seluruh nota di dalam bingkai</Text>
              </View>
            </View>
          )}
          {state.status === 'requesting' && (
            <View style={[styles.requestOverlay, { backgroundColor: colors.bgInput }]}>
              <ActivityIndicator color={colors.accent} />
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>Meminta izin kamera…</Text>
            </View>
          )}
        </View>
      )}

      {state.status === 'error' && <InlineNotice message={state.message} />}

      <View style={styles.actions}>
        {cameraActive ? (
          <ActionButton
            label={state.status === 'capturing' ? 'Memproses foto…' : 'Ambil foto'}
            disabled={state.status === 'capturing'}
            onPress={() => void takePhoto()}
            icon={<Camera size={18} color={colors.onAccent} />}
          />
        ) : state.status === 'error' ? (
          <ActionButton
            size="sm"
            label="Coba buka kamera lagi"
            variant="secondary"
            onPress={() => void openCamera(facing)}
            icon={<Camera size={16} color={colors.textPrimary} />}
          />
        ) : null}

        <ActionButton
          size="sm"
          label="Upload foto dari galeri"
          variant={state.status === 'error' ? 'primary' : 'secondary'}
          onPress={handleGallery}
          icon={<ImageUp size={16} color={state.status === 'error' ? colors.onAccent : colors.textPrimary} />}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 15.5 },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  viewport: {
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 380,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: '#0B0B14',
    position: 'relative',
  },
  requestOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 18,
  },
  guideOverlay: {
    position: 'absolute',
    top: 18,
    right: 18,
    bottom: 18,
    left: 18,
  },
  corner: { position: 'absolute', width: 24, height: 24, borderColor: 'rgba(255,255,255,0.85)' },
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 },
  guideCaptionWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 8,
    alignItems: 'center',
  },
  guideCaption: {
    color: '#FFFFFF',
    fontFamily: fonts.semibold,
    fontSize: 12,
    backgroundColor: 'rgba(11, 10, 32, 0.6)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  statusBox: { borderRadius: radius.control, padding: 18, alignItems: 'center', gap: 10 },
  statusText: { fontFamily: fonts.medium, fontSize: 13.5 },
  actions: { gap: 8 },
});
