import {
  Activity, BarChart3, BookOpen, Brain, CalendarRange, ClipboardList, Cookie, Droplets, FileText, FlaskConical, Gauge,
  Leaf, Moon, PackagePlus, Repeat, Salad, Settings, Sparkles, Stethoscope, Utensils, Waves, type LucideIcon,
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon }
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Today', items: [
    { to: '/app', label: 'Overview', icon: Gauge },
    { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  ] },
  { group: 'Track', items: [
    { to: '/app/meals', label: 'Meals', icon: Utensils },
    { to: '/app/symptoms', label: 'Symptoms', icon: Activity },
    { to: '/app/stool', label: 'Stool', icon: Waves },
    { to: '/app/water', label: 'Water', icon: Droplets },
    { to: '/app/sleep-mood', label: 'Sleep and mood', icon: Moon },
    { to: '/app/cravings', label: 'Cravings', icon: Cookie },
  ] },
  { group: 'Understand', items: [
    { to: '/app/gut-twin', label: 'Digital Gut Twin', icon: Sparkles },
    { to: '/app/simulator', label: 'Food reaction simulator', icon: FlaskConical },
    { to: '/app/ai', label: 'AI centre', icon: Stethoscope },
    { to: '/app/gut-brain', label: 'Gut-brain', icon: Brain },
    { to: '/app/nutrients', label: 'Nutrients', icon: Leaf },
  ] },
  { group: 'Plan', items: [
    { to: '/app/meal-plan', label: 'Meal planner', icon: CalendarRange },
    { to: '/app/reintroduction', label: 'Reintroduction', icon: Repeat },
    { to: '/app/probiotics', label: 'Probiotic foods', icon: Salad },
    { to: '/app/food-guide', label: 'Food guide', icon: BookOpen },
    { to: '/app/my-foods', label: 'My foods', icon: PackagePlus },
  ] },
  { group: 'Records', items: [
    { to: '/app/reports', label: 'Reports', icon: FileText },
    { to: '/app/model-card', label: 'Model card', icon: ClipboardList },
    { to: '/app/settings', label: 'Profile and settings', icon: Settings },
  ] },
];
