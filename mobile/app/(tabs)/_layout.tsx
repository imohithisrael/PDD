import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useTheme } from '../../src/lib/theme';

type Icon = keyof typeof Ionicons.glyphMap;
const tab = (title: string, icon: Icon, active: Icon) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => <Ionicons name={focused ? active : icon} size={22} color={color as string} />,
});

// Five tabs: today's overview, logging, understanding, planning, and everything else.
export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.ink,
        headerTitleStyle: { fontWeight: '600' },
        headerShadowVisible: false,
        tabBarActiveTintColor: c.secondary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={tab('Today', 'home-outline', 'home')} />
      <Tabs.Screen name="track" options={tab('Track', 'add-circle-outline', 'add-circle')} />
      <Tabs.Screen name="insights" options={tab('Insights', 'analytics-outline', 'analytics')} />
      <Tabs.Screen name="plan" options={tab('Plan', 'restaurant-outline', 'restaurant')} />
      <Tabs.Screen name="more" options={tab('More', 'menu-outline', 'menu')} />
    </Tabs>
  );
}
