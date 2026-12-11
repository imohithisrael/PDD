import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';

type Tone = 'success' | 'error' | 'info';
const Ctx = createContext<{ notify: (text: string, tone?: Tone) => void }>({ notify: () => {} });
export const useToast = () => useContext(Ctx);

// A short message at the bottom of the screen after a save, a delete or an error.
export function ToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ text: string; tone: Tone } | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setMsg(null));
  }, [fade]);

  const notify = useCallback((text: string, tone: Tone = 'success') => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ text, tone });
    Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    timer.current = setTimeout(hide, tone === 'error' ? 5000 : 3000);
  }, [fade, hide]);

  const bar = msg?.tone === 'error' ? c.danger : msg?.tone === 'info' ? c.secondary : c.good;
  return (
    <Ctx.Provider value={{ notify }}>
      {children}
      {msg && (
        <Animated.View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 72, opacity: fade }]}>
          <Pressable onPress={hide} accessibilityRole="alert" style={[styles.toast, { backgroundColor: c.surface, borderColor: c.line, borderLeftColor: bar }]}>
            <Text style={{ color: c.ink, fontSize: 14 }}>{msg.text}</Text>
          </Pressable>
        </Animated.View>
      )}
    </Ctx.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    maxWidth: 480, width: '100%', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderLeftWidth: 4,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
});
