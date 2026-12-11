import RNSlider from '@react-native-community/slider';
import { useTheme } from '../lib/theme';

// A whole-number slider in the app's colours.
export default function Slider({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const { c } = useTheme();
  return (
    <RNSlider
      accessibilityLabel={label}
      value={value}
      minimumValue={min}
      maximumValue={max}
      step={1}
      onValueChange={(v) => onChange(Math.round(v))}
      minimumTrackTintColor={c.secondary}
      maximumTrackTintColor={c.line}
      thumbTintColor={c.secondary}
      style={{ height: 40 }}
    />
  );
}
