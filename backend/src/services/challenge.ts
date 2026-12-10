// Reintroduction challenge rules. Modelled on the reintroduction step of the low-FODMAP approach
// (Monash University): one food at a time, a growing serving over three days, symptoms noted each day.
// The verdict is a personal guide from the user's own scores, not a test result.
// Servings for days 1, 2 and 3, in catalogue servings.
export const CHALLENGE_DOSES = [0.5, 1, 1.5];

export function challengeVerdict(days: { day: number; symptomScore?: number | null }[]) {
  const sorted = [...days].sort((a, b) => a.day - b.day);
  const firstBad = sorted.find((d) => (d.symptomScore ?? 0) >= 5);
  if (firstBad) {
    if (firstBad.day === 1) return { verdict: 'not-tolerated', note: 'Symptoms came on even with a small serving. Leave this food out for now and talk to a dietitian before trying again.' };
    return { verdict: 'tolerated-small-amounts', note: `You were fine up to the day ${firstBad.day - 1} serving (${CHALLENGE_DOSES[firstBad.day - 2]} serving). Keep portions at or below that.` };
  }
  if (sorted.length === 3) {
    const mild = sorted.some((d) => (d.symptomScore ?? 0) >= 3);
    return mild
      ? { verdict: 'tolerated-small-amounts', note: 'Mild symptoms showed up as the serving grew. Smaller portions are probably fine.' }
      : { verdict: 'tolerated', note: 'No notable symptoms across three days, even at a full serving and a half.' };
  }
  return null;
}

