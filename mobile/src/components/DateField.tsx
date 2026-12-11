import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { clock, dayKey, fmtDateLong, fmtTime } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Btn, Input, T } from './ui';

type Mode = 'datetime' | 'date' | 'time';

const show = (d: Date, mode: Mode) => (mode === 'date' ? fmtDateLong(d) : mode === 'time' ? fmtTime(d) : `${fmtDateLong(d)}, ${fmtTime(d)}`);

// Picks a date, a time or both with the phone's own picker. The web build (used for testing in a
// browser) falls back to a typed value.
export function DateField({ value, onChange, mode = 'datetime', maximumDate, label }: { value: Date; onChange: (d: Date) => void; mode?: Mode; maximumDate?: Date; label: string }) {
  const { c, dark } = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  if (Platform.OS === 'web') {
    const text = mode === 'date' ? dayKey(value) : mode === 'time' ? clock(value) : `${dayKey(value)} ${clock(value)}`;
    return (
      <Input
        accessibilityLabel={label}
        defaultValue={text}
        placeholder={mode === 'date' ? 'YYYY-MM-DD' : mode === 'time' ? 'HH:MM' : 'YYYY-MM-DD HH:MM'}
        onChangeText={(t) => {
          const d = mode === 'time' ? new Date(`${dayKey(value)}T${t}`) : new Date(t.replace(' ', 'T'));
          if (!Number.isNaN(d.getTime())) onChange(d);
        }}
      />
    );
  }

  const open = () => {
    if (Platform.OS === 'android') {
      // Android shows the date dialog, then the time dialog.
      const pickTime = (base: Date) =>
        DateTimePickerAndroid.open({ value: base, mode: 'time', onChange: (e, t) => { if (e.type === 'set' && t) onChange(t); } });
      DateTimePickerAndroid.open({
        value, mode: mode === 'time' ? 'time' : 'date', maximumDate,
        onChange: (e, d) => {
          if (e.type !== 'set' || !d) return;
          if (mode === 'datetime') {
            const merged = new Date(d);
            merged.setHours(value.getHours(), value.getMinutes());
            onChange(merged);
            pickTime(merged);
          } else onChange(d);
        },
      });
    } else {
      setDraft(value);
      setIosOpen(true);
    }
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${show(value, mode)}`} onPress={open}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 12, minHeight: 44 }}>
        <Ionicons name={mode === 'time' ? 'time-outline' : 'calendar-outline'} size={17} color={c.muted} />
        <Text style={{ color: c.ink, fontSize: 15, flex: 1 }}>{show(value, mode)}</Text>
      </Pressable>
      {Platform.OS === 'ios' && (
        <Modal visible={iosOpen} transparent animationType="fade" onRequestClose={() => setIosOpen(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
            <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 14, borderTopRightRadius: 14, padding: 16, paddingBottom: 34 }}>
              <T size={16} weight="600">{label}</T>
              <DateTimePicker
                value={draft}
                mode={mode}
                display={mode === 'date' ? 'inline' : 'spinner'}
                maximumDate={maximumDate}
                themeVariant={dark ? 'dark' : 'light'}
                onChange={(_e, d) => d && setDraft(d)}
              />
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                <Btn label="Cancel" variant="quiet" onPress={() => setIosOpen(false)} />
                <Btn label="Done" onPress={() => { onChange(draft); setIosOpen(false); }} />
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
