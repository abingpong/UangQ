import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { formatRecordingClock } from '../lib/captureHelpers';
import { tapLight } from '../lib/haptics';

interface Props {
  uri: string;
  durationMs?: number;
  waveform?: readonly number[];
}

const DEFAULT_BARS = [0.28, 0.55, 0.38, 0.72, 0.48, 0.85, 0.62, 0.4, 0.78, 0.52, 0.66, 0.35, 0.58, 0.44, 0.3];

export default function VoiceAudioPreview({ uri, durationMs, waveform }: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const player = useAudioPlayer(uri, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);

  const totalSec = status.duration > 0 ? status.duration : Math.max(0, (durationMs ?? 0) / 1000);
  const currentSec = Math.max(0, status.currentTime || 0);
  const progress = totalSec > 0 ? Math.max(0, Math.min(1, currentSec / totalSec)) : 0;

  const bars = waveform && waveform.length >= 6 ? waveform.slice(-16) : DEFAULT_BARS;
  const activeCount = status.playing ? Math.max(1, Math.round(progress * bars.length)) : Math.round(progress * bars.length);

  function togglePlayback() {
    tapLight();
    if (status.playing) {
      player.pause();
      return;
    }
    const atEnd = status.didJustFinish || (totalSec > 0 && currentSec >= totalSec - 0.12);
    if (atEnd) {
      void player.seekTo(0).then(() => player.play()).catch(() => {});
      return;
    }
    player.play();
  }

  const shownClock = status.playing || currentSec > 0.2
    ? formatRecordingClock(currentSec * 1000)
    : formatRecordingClock(totalSec * 1000);

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
          borderRadius: colors.controlRadius,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('voice_pausePreview') : t('voice_playPreview')}
        onPress={togglePlayback}
        style={({ pressed }) => [
          styles.playBtn,
          {
            backgroundColor: colors.accent,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        {status.playing
          ? <Pause size={16} color={colors.onAccent} fill={colors.onAccent} />
          : <Play size={16} color={colors.onAccent} fill={colors.onAccent} />}
      </Pressable>

      <View style={styles.barsWrap} accessible={false}>
        {bars.map((amp, index) => {
          const lit = index < activeCount;
          const height = Math.max(5, Math.round(6 + amp * 18));
          return (
            <View
              key={index}
              style={[
                styles.bar,
                {
                  height,
                  backgroundColor: lit ? colors.accent : colors.border,
                },
              ]}
            />
          );
        })}
      </View>

      <Text style={[styles.clock, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>
        {shownClock}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    minHeight: 56,
  },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barsWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
    height: 28,
  },
  bar: {
    flex: 1,
    maxWidth: 4,
    borderRadius: 2,
  },
  clock: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    minWidth: 34,
    textAlign: 'right',
  },
});
