// BMI and a starting water estimate from the optional body details in the profile.
// BMI bands follow the WHO adult cut-offs. The app also shows the lower Asian cut-offs, since the WHO
// expert consultation (Lancet, 2004) noted higher risk at lower BMI in many Asian populations.
export function bodyStats(user: any) {
  const h = user?.body?.heightCm;
  const w = user?.body?.weightKg;
  if (!h || !w) return { bmi: null, band: null, asianBand: null, note: 'Add height and weight in your profile to see BMI.' };
  const bmi = Math.round((w / (h / 100) ** 2) * 10) / 10;
  const band = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal range' : bmi < 30 ? 'Overweight' : 'Obese range';
  const asianBand = bmi < 18.5 ? 'Underweight' : bmi < 23 ? 'Normal range' : bmi < 27.5 ? 'Increased risk' : 'High risk';
  return { bmi, band, asianBand, note: 'BMI is a rough screening number. It does not measure body fat or health on its own.' };
}

// A starting point for a daily water goal: about 35 ml per kg, plus extra for activity, capped to a sane range.
// Everyone's needs differ with climate, health and exercise, so the user can always set their own goal.
export function suggestedWaterMl(user: any) {
  const w = user?.body?.weightKg;
  if (!w) return null;
  const extra = { sedentary: 0, light: 250, moderate: 500, active: 750 }[user?.body?.activityLevel as string] ?? 0;
  return Math.round(Math.min(4500, Math.max(1500, w * 35 + extra)) / 50) * 50;
}
