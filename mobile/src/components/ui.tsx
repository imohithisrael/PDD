import { Ionicons } from '@expo/vector-icons';
import type { UseQueryResult } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorMessage } from '../lib/api';
import { DISCLAIMER } from '../lib/format';
import { alpha, useTheme } from '../lib/theme';
import { FoodImage } from './FoodImage';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------- text
export function T({ children, style, tone = 'ink', size = 15, weight, numberOfLines, mono }: {
  children: ReactNode; style?: StyleProp<TextStyle>; tone?: 'ink' | 'muted' | 'primary' | 'secondary' | 'danger' | 'warn' | 'good' | 'amber';
  size?: number; weight?: '400' | '500' | '600' | '700'; numberOfLines?: number; mono?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: c[tone], fontSize: size, lineHeight: Math.round(size * 1.42), fontWeight: weight }, mono && { fontVariant: ['tabular-nums'] }, style]}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------- screen
// Every page: a native header with the title, a scrolling body with pull to refresh, and an optional
// line of explanation under the title.
export function Screen({ title, intro, children, onRefresh, refreshing = false, headerRight, scroll = true }: {
  title: string; intro?: string; children: ReactNode; onRefresh?: () => void; refreshing?: boolean; headerRight?: ReactNode; scroll?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const header = <Stack.Screen options={{ title, headerRight: headerRight ? () => headerRight : undefined }} />;
  const body = (
    <>
      {intro ? <T tone="muted" size={14} style={{ marginBottom: 16 }}>{intro}</T> : null}
      {children}
    </>
  );
  if (!scroll) return <View style={{ flex: 1, backgroundColor: c.bg }}>{header}<View style={{ flex: 1, padding: 16 }}>{body}</View></View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.secondary} /> : undefined}
      >
        {body}
      </ScrollView>
    </View>
  );
}

export function Section({ title, description, children, right, style }: { title: string; description?: string; children: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: 28 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <T size={17} weight="600" style={{ flexShrink: 1 }}>{title}</T>
        {right}
      </View>
      {description ? <T tone="muted" size={13} style={{ marginTop: 2 }}>{description}</T> : null}
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

export function Panel({ children, style, pad = 16 }: { children: ReactNode; style?: StyleProp<ViewStyle>; pad?: number }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: pad }, style]}>{children}</View>;
}

// A tinted note: good, warn, danger or neutral.
export function Note({ children, tone = 'neutral', style }: { children: ReactNode; tone?: 'good' | 'warn' | 'danger' | 'neutral' | 'amber'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const col = tone === 'neutral' ? c.muted : c[tone];
  return (
    <View style={[{ borderRadius: 8, borderWidth: 1, borderColor: alpha(col, 0.35), backgroundColor: tone === 'neutral' ? c.sunken : alpha(col, 0.1), paddingHorizontal: 12, paddingVertical: 10 }, style]}>
      {typeof children === 'string' ? <T size={14}>{children}</T> : children}
    </View>
  );
}

export function Disclaimer() {
  return <Note style={{ marginTop: 24 }}><T tone="muted" size={12}>{DISCLAIMER}</T></Note>;
}

// ---------------------------------------------------------------- buttons
export function Btn({ label, onPress, variant = 'primary', icon, disabled, busy, small, style, accessibilityLabel }: {
  label: string; onPress?: () => void; variant?: 'primary' | 'quiet' | 'ghost' | 'danger'; icon?: IconName; disabled?: boolean; busy?: boolean;
  small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.primary : variant === 'danger' ? c.danger : variant === 'quiet' ? c.surface : 'transparent';
  const fg = variant === 'primary' ? c.primaryInk : variant === 'danger' ? '#fff' : variant === 'quiet' ? c.ink : c.secondary;
  const off = disabled || busy;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 8,
        paddingHorizontal: small ? 10 : 14, paddingVertical: small ? 7 : 11, minHeight: small ? 34 : 44,
        backgroundColor: bg, borderWidth: variant === 'quiet' ? 1 : 0, borderColor: c.line, opacity: off ? 0.55 : pressed ? 0.8 : 1,
      }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={small ? 15 : 17} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 13 : 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function IconBtn({ icon, onPress, label, tone = 'ink', size = 20 }: { icon: IconName; onPress: () => void; label: string; tone?: 'ink' | 'danger' | 'muted' | 'secondary'; size?: number }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={size} color={c[tone]} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- form controls
export function Field({ label, error, hint, children, style }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginBottom: 18 }, style]}>
      <T size={14} weight="500" style={{ marginBottom: 6 }}>{label}</T>
      {children}
      {error ? <T tone="danger" size={13} style={{ marginTop: 5 }}>{error}</T> : hint ? <T tone="muted" size={12} style={{ marginTop: 5 }}>{hint}</T> : null}
    </View>
  );
}

export function Input(props: TextInputProps & { invalid?: boolean }) {
  const { c } = useTheme();
  const { style, invalid, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={c.muted}
      {...rest}
      style={[{
        borderWidth: 1, borderColor: invalid ? c.danger : c.line, backgroundColor: c.surface, color: c.ink, borderRadius: 8,
        paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44,
      }, rest.multiline && { minHeight: 72, textAlignVertical: 'top' }, style]}
    />
  );
}

// A row of buttons that act like radio options, for small fixed choices.
export function Segmented<V extends string | number>({ value, onChange, options, label }: { value: V | undefined; onChange: (v: V) => void; options: { value: V; label: string }[]; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.sunken, borderRadius: 8, padding: 3, borderWidth: 1, borderColor: c.line, alignSelf: 'flex-start' }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6, backgroundColor: on ? c.surface : 'transparent', ...(on ? { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 2, elevation: 1 } : {}) }}>
            <Text style={{ color: on ? c.ink : c.muted, fontWeight: on ? '600' : '400', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A 1-to-N scale (severity, stress, quality). Shows the meaning of both ends under the numbers.
export function ScalePicker({ value, onChange, min = 1, max = 10, low, high, label }: { value?: number; onChange: (v: number) => void; min?: number; max?: number; low: string; high: string; label: string }) {
  const { c } = useTheme();
  const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {nums.map((n) => {
          const on = value === n;
          return (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${label} ${n}`} accessibilityState={{ checked: on }} onPress={() => onChange(n)}
              style={{ width: 40, height: 40, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: on ? c.secondary : c.line, backgroundColor: on ? c.secondary : c.surface }}>
              <Text style={{ color: on ? '#fff' : c.ink, fontSize: 15, fontVariant: ['tabular-nums'] }}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, maxWidth: nums.length * 46 }}>
        <T tone="muted" size={12}>{low}</T>
        <T tone="muted" size={12}>{high}</T>
      </View>
    </View>
  );
}

// Toggle chips for picking several things from a list.
export function Chips({ all, picked, onChange, label, format = (s: string) => s }: { all: string[]; picked: string[]; onChange: (v: string[]) => void; label: string; format?: (s: string) => string }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {all.map((g) => {
        const on = picked.includes(g);
        return (
          <Pressable key={g} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(on ? picked.filter((x) => x !== g) : [...picked, g])}
            style={{ borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, borderColor: on ? c.secondary : c.line, backgroundColor: on ? alpha(c.secondary, 0.12) : c.surface }}>
            <Text style={{ color: on ? c.ink : c.muted, fontSize: 13 }}>{format(g)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <T size={15}>{label}</T>
        {hint ? <T tone="muted" size={12}>{hint}</T> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.secondary, false: c.line }} thumbColor="#fff" accessibilityLabel={label} />
    </View>
  );
}

// A drop-down replacement: a field that opens a full list in a sheet.
export interface Option<V> { value: V; label: string; sub?: string; group?: string }
export function Select<V extends string | number>({ value, onChange, options, placeholder = 'Choose', label }: { value: V | undefined | ''; onChange: (v: V) => void; options: Option<V>[]; placeholder?: string; label: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder}`} onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 12, minHeight: 44 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: current ? c.ink : c.muted, fontSize: 15 }}>{current?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={16} color={c.muted} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <FlatList
          data={options}
          keyExtractor={(o) => String(o.value)}
          renderItem={({ item, index }) => {
            const newGroup = item.group && item.group !== options[index - 1]?.group;
            return (
              <>
                {newGroup ? <T tone="muted" size={12} weight="600" style={{ paddingTop: 14, paddingBottom: 4 }}>{item.group?.toUpperCase()}</T> : null}
                <Pressable accessibilityRole="button" onPress={() => { onChange(item.value); setOpen(false); }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flex: 1 }}>
                    <T size={15}>{item.label}</T>
                    {item.sub ? <T tone="muted" size={12}>{item.sub}</T> : null}
                  </View>
                  {item.value === value && <Ionicons name="checkmark" size={18} color={c.secondary} />}
                </Pressable>
              </>
            );
          }}
        />
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- sheets and dialogs
// A page that slides up over the current one: forms, pickers and previews.
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
          <T size={17} weight="600" style={{ flex: 1 }}>{title}</T>
          <IconBtn icon="close" label="Close" onPress={onClose} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 16 }}>{children}</View>
      </SafeAreaView>
    </Modal>
  );
}

// A scrolling body for forms inside a sheet.
export function SheetBody({ children }: { children: ReactNode }) {
  return <ScrollView contentContainerStyle={{ paddingVertical: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

export function Confirm({ open, title, children, confirmLabel = 'Delete', onConfirm, onCancel, busy, danger = true }: {
  open: boolean; title: string; children?: ReactNode; confirmLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean; danger?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 }}>
        <View accessibilityViewIsModal style={{ backgroundColor: c.surface, borderRadius: 12, padding: 20, maxWidth: 460, width: '100%', alignSelf: 'center' }}>
          <T size={17} weight="600">{title}</T>
          <View style={{ marginTop: 8 }}>{typeof children === 'string' ? <T tone="muted" size={14}>{children}</T> : children}</View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            <Btn label="Cancel" variant="quiet" onPress={onCancel} />
            <Btn label={confirmLabel} variant={danger ? 'danger' : 'primary'} busy={busy} onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------- data display
export function Meter({ value, max, tone = 'secondary', label }: { value: number; max: number; tone?: 'secondary' | 'warn' | 'good' | 'primary'; label?: string }) {
  const { c } = useTheme();
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.sunken, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: c[tone], borderRadius: 4 }} />
    </View>
  );
}

// Key numbers in a two-column grid with hairlines between them.
export function StatGrid({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode }[] }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, borderRadius: 10, overflow: 'hidden', backgroundColor: c.line, gap: StyleSheet.hairlineWidth }}>
      {items.map((it, i) => (
        <View key={i} style={{ width: '49.8%', flexGrow: 1, backgroundColor: c.surface, paddingHorizontal: 14, paddingVertical: 12 }}>
          <T tone="muted" size={12}>{it.label}</T>
          <T size={20} weight="600" mono style={{ marginTop: 2 }}>{it.value}</T>
          {it.sub ? <T tone="muted" size={12}>{it.sub}</T> : null}
        </View>
      ))}
    </View>
  );
}

// Label and value on one line, for small summaries.
export function KV({ label, value, last }: { label: string; value: ReactNode; last?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      <T size={14} style={{ flexShrink: 1 }}>{label}</T>
      {typeof value === 'string' || typeof value === 'number' ? <T size={14} tone="muted" mono>{value}</T> : value}
    </View>
  );
}

export function Bullets({ items, tone = 'muted' }: { items: string[]; tone?: 'muted' | 'ink' }) {
  return (
    <View style={{ gap: 4 }}>
      {items.map((t) => (
        <View key={t} style={{ flexDirection: 'row', gap: 8 }}>
          <T tone={tone} size={14}>•</T>
          <T tone={tone} size={14} style={{ flex: 1 }}>{t}</T>
        </View>
      ))}
    </View>
  );
}

// A navigation row with an icon, used on the Track, Insights, Plan and More tabs.
export function LinkRow({ icon, title, sub, onPress, last, tone }: { icon: IconName; title: string; sub?: string; onPress: () => void; last?: boolean; tone?: 'danger' }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, paddingHorizontal: 14, backgroundColor: pressed ? c.sunken : c.surface, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line })}>
      <View style={{ width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: tone ? alpha(c.danger, 0.1) : alpha(c.secondary, 0.12) }}>
        <Ionicons name={icon} size={18} color={tone ? c.danger : c.secondary} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={15} weight="500" tone={tone ?? 'ink'}>{title}</T>
        {sub ? <T tone="muted" size={12} numberOfLines={2}>{sub}</T> : null}
      </View>
      {!tone && <Ionicons name="chevron-forward" size={16} color={c.muted} />}
    </Pressable>
  );
}

export function LinkGroup({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ borderRadius: 10, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>{children}</View>;
}

// ---------------------------------------------------------------- loading, empty, error
export function Loading({ label = 'Loading' }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: 32, alignItems: 'center', gap: 8 }} accessibilityLabel={label}>
      <ActivityIndicator color={c.secondary} />
      <T tone="muted" size={13}>{label}</T>
    </View>
  );
}

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Note tone="danger" style={{ marginVertical: 8 }}>
      <T size={14}>{errorMessage(error, 'This could not be loaded.')}</T>
      {onRetry ? <Btn label="Try again" variant="quiet" small onPress={onRetry} style={{ alignSelf: 'flex-start', marginTop: 10 }} /> : null}
    </Note>
  );
}

export function EmptyState({ title, children, picture, action }: { title: string; children?: ReactNode; picture?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, borderRadius: 10 }}>
      {picture ? <FoodImage food={{ id: picture, category: 'other' }} size={72} /> : null}
      <T size={16} weight="600" style={{ marginTop: picture ? 10 : 0, textAlign: 'center' }}>{title}</T>
      {children ? <T tone="muted" size={14} style={{ marginTop: 4, textAlign: 'center' }}>{children}</T> : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

// Shows loading, error or the content of one query, so every screen handles the three states alike.
export function QueryState<D>({ query, children, isEmpty, empty }: { query: UseQueryResult<D>; children: (d: D) => ReactNode; isEmpty?: (d: D) => boolean; empty?: ReactNode }) {
  if (query.isLoading) return <Loading />;
  if (query.isError) return <ErrorBlock error={query.error} onRetry={() => query.refetch()} />;
  if (query.data === undefined) return null;
  if (isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 14 }}>
      <Btn label="Previous" variant="quiet" small icon="chevron-back" disabled={page <= 1} onPress={() => onPage(page - 1)} />
      <T tone="muted" size={13} mono>Page {page} of {pages}</T>
      <Btn label="Next" variant="quiet" small disabled={page >= pages} onPress={() => onPage(page + 1)} />
    </View>
  );
}

export function Tabs<V extends string>({ value, onChange, tabs }: { value: V; onChange: (v: V) => void; tabs: { value: V; label: string }[] }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16, flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable key={t.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(t.value)}
            style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? c.secondary : c.line, backgroundColor: on ? alpha(c.secondary, 0.12) : c.surface }}>
            <Text style={{ color: on ? c.ink : c.muted, fontWeight: on ? '600' : '400', fontSize: 14 }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Row({ children, gap = 8, style, wrap }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}
