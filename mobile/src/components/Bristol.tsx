import type { ReactElement } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '../lib/theme';

// Simple drawings of the seven Bristol types, so the choice does not depend on reading the label alone.
export function BristolIcon({ type, width = 56 }: { type: number; width?: number }) {
  const { dark } = useTheme();
  const fill = dark ? '#C48A55' : '#7A4A21';
  const shapes: Record<number, ReactElement> = {
    1: <G>{[6, 18, 30, 42].map((x, i) => <Circle key={i} cx={x} cy={14 + (i % 2) * 3} r={4.5} fill={fill} />)}</G>,
    2: <Path fill={fill} d="M4 15c0-5 5-6 9-6 3-3 9-3 12 0 3-3 9-3 12 0 4 0 9 1 9 6s-5 6-9 6c-3 3-9 3-12 0-3 3-9 3-12 0-4 0-9-1-9-6z" />,
    3: <G><Rect x={4} y={9} width={48} height={12} rx={6} fill={fill} /><Path d="M14 10v4M24 18v3M34 10v4M44 18v3" stroke="#000" strokeOpacity={0.3} strokeWidth={1.5} /></G>,
    4: <Rect x={3} y={10} width={50} height={10} rx={5} fill={fill} />,
    5: <G>{[8, 22, 37, 49].map((x, i) => <Ellipse key={i} cx={x} cy={15 + (i % 2 ? 2 : -2)} rx={6} ry={4.5} fill={fill} />)}</G>,
    6: <Path fill={fill} d="M4 17c3-6 7-2 9-6 3 5 6 0 9 4 2-4 6-3 8 1 3-5 6-2 8 1 3-3 7-1 10 2-2 4-6 2-9 4-3-2-6 1-9-1-3 3-6 0-9 1-3-1-6 2-9 0-3 1-6-2-8-6z" />,
    7: <Path fill={fill} d="M2 18c6-5 10 3 16-1s10 3 16-1 10 3 18-1v4c-8 4-12-3-18 1s-10-3-16 1-10-3-16 1z" />,
  };
  return (
    <Svg width={width} height={(width * 30) / 56} viewBox="0 0 56 30" accessible={false}>
      {shapes[type]}
    </Svg>
  );
}
