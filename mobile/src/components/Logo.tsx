import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { T } from './ui';

// The same mark as the website's favicon.
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessible={false}>
      <Rect width={32} height={32} rx={7} fill="#14532D" />
      <Path d="M9 15c0-5 7-6.5 9-2.5s-2.5 7-5.5 5-1-5.5 3-5.5" fill="none" stroke="#DCFCE7" strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M17 22c5 0 7.5-4 6-8" fill="none" stroke="#5EEAD4" strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <View accessible accessibilityLabel="GutGenome" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Mark size={size} />
      <T size={size * 0.62} weight="700">GutGenome</T>
    </View>
  );
}
