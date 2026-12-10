import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { LoadingBlock } from '../components/common/States';
import { AppLayout } from '../components/layout/AppLayout';
import { PublicLayout } from '../components/layout/PublicLayout';
import { GuestOnly, RequireAuth } from './guards';
import Landing from '../pages/public/Landing';
import { About, Features, HowItWorks, Pricing, Privacy, Terms } from '../pages/public/InfoPages';
import { Blog, BlogPost } from '../pages/public/Blog';
import Contact from '../pages/public/Contact';
import { ForgotPassword, Login, Register, ResetPassword } from '../pages/auth/AuthPages';
import Onboarding from '../pages/auth/Onboarding';
import NotFound from '../pages/public/NotFound';

const page = (loader: () => Promise<{ default: React.ComponentType }>) => {
  const C = lazy(loader);
  return (
    <Suspense fallback={<LoadingBlock rows={6} />}>
      <C />
    </Suspense>
  );
};

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="features" element={<Features />} />
        <Route path="about" element={<About />} />
        <Route path="how-it-works" element={<HowItWorks />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="blog" element={<Blog />} />
        <Route path="blog/:slug" element={<BlogPost />} />
        <Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route element={<GuestOnly />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
        </Route>
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route path="onboarding" element={<Onboarding />} />
        <Route path="app" element={<AppLayout />}>
          <Route index element={page(() => import('../pages/dashboard/Overview'))} />
          <Route path="analytics" element={page(() => import('../pages/dashboard/Analytics'))} />
          <Route path="meals" element={page(() => import('../pages/dashboard/Meals'))} />
          <Route path="symptoms" element={page(() => import('../pages/dashboard/Symptoms'))} />
          <Route path="stool" element={page(() => import('../pages/dashboard/Stool'))} />
          <Route path="water" element={page(() => import('../pages/dashboard/Water'))} />
          <Route path="sleep-mood" element={page(() => import('../pages/dashboard/SleepMood'))} />
          <Route path="cravings" element={page(() => import('../pages/dashboard/Cravings'))} />
          <Route path="gut-twin" element={page(() => import('../pages/dashboard/GutTwin'))} />
          <Route path="simulator" element={page(() => import('../pages/dashboard/Simulator'))} />
          <Route path="ai" element={page(() => import('../pages/dashboard/AiCentre'))} />
          <Route path="gut-brain" element={page(() => import('../pages/dashboard/GutBrain'))} />
          <Route path="nutrients" element={page(() => import('../pages/dashboard/Nutrients'))} />
          <Route path="meal-plan" element={page(() => import('../pages/dashboard/MealPlan'))} />
          <Route path="reintroduction" element={page(() => import('../pages/dashboard/Reintroduction'))} />
          <Route path="probiotics" element={page(() => import('../pages/dashboard/Probiotics'))} />
          <Route path="food-guide" element={page(() => import('../pages/dashboard/FoodGuide'))} />
          <Route path="my-foods" element={page(() => import('../pages/dashboard/MyFoods'))} />
          <Route path="reports" element={page(() => import('../pages/dashboard/Reports'))} />
          <Route path="model-card" element={page(() => import('../pages/dashboard/ModelCard'))} />
          <Route path="settings" element={page(() => import('../pages/dashboard/Settings'))} />
          <Route path="*" element={<NotFound inApp />} />
        </Route>
      </Route>
    </Routes>
  );
}
