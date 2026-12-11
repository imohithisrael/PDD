import { View } from 'react-native';
import { Bullets, Disclaimer, Screen, T } from '../components/ui';

export type Block = { h: string } | { p: string } | { ul: string[] };

// A plain text page (about, privacy, terms) with headings, paragraphs and bullet lists.
export function InfoPage({ title, intro, blocks, disclaimer }: { title: string; intro: string; blocks: Block[]; disclaimer?: boolean }) {
  return (
    <Screen title={title}>
      <T size={17} tone="muted" style={{ marginBottom: 8 }}>{intro}</T>
      {blocks.map((b, i) => (
        <View key={i} style={{ marginTop: 'h' in b ? 20 : 10 }}>
          {'h' in b ? <T size={17} weight="600">{b.h}</T> : 'p' in b ? <T size={15} style={{ lineHeight: 23 }}>{b.p}</T> : <Bullets items={b.ul} tone="ink" />}
        </View>
      ))}
      {disclaimer ? <Disclaimer /> : null}
    </Screen>
  );
}
