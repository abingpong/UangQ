import { View } from 'react-native';
import Svg, { Circle, G, Text as SvgText } from 'react-native-svg';

interface MarkProps {
  size?: number;
  /** Ring and coin colour. */
  color: string;
  /** Colour behind the mark; cuts the gap between ring and coin. */
  ground: string;
  /** Ink inside the coin. */
  coinInk?: string;
  /** Prints "Rp" on the coin. Turn off below ~28px where it cannot be read. */
  legend?: boolean;
}

/**
 * UangQ mark: a heavy Q ring with a fine inner dotted ring; the Q's tail is a coin stamped "Rp".
 * Geometry is defined on a 100×100 grid so the same proportions drive the app icon exports.
 */
export function LogoMark({ size = 40, color, ground, coinInk = ground, legend = size >= 28 }: MarkProps) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={44} cy={44} r={31} stroke={color} strokeWidth={14} fill="none" />
      <Circle cx={44} cy={44} r={20.5} stroke={color} strokeWidth={1.6} fill="none" strokeDasharray="0.1 3.2" strokeLinecap="round" />
      <G>
        <Circle cx={74} cy={74} r={22} fill={ground} />
        <Circle cx={74} cy={74} r={17} fill={color} />
        <Circle cx={74} cy={74} r={13.2} stroke={coinInk} strokeWidth={1.1} fill="none" opacity={0.7} />
        {legend ? (
          <SvgText x={74} y={78.6} fontSize={12.5} fontWeight="700" fill={coinInk} textAnchor="middle" fontFamily="PlusJakartaSans_800ExtraBold, Arial">Rp</SvgText>
        ) : (
          <Circle cx={74} cy={74} r={4.2} fill={coinInk} />
        )}
      </G>
    </Svg>
    </View>
  );
}
