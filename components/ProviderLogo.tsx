import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { PROVIDER_LOGO_ASSETS } from '../lib/providerLogoAssets';

/** Bundled official logo tile for any supported Indonesian or international bank/e-wallet. */
export const ProviderLogo = memo(function ProviderLogo({ code, size = 36 }: { code: string; size?: number }) {
  const { colors } = useTheme();
  const source = PROVIDER_LOGO_ASSETS[code];
  if (!source) return null;
  const radius = Math.round(size * 0.26);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: colors.dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(22, 22, 46, 0.10)',
        },
      ]}
    >
      <Image
        source={source}
        resizeMode="cover"
        style={{ width: size, height: size }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
