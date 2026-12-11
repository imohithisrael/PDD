import { InfoPage } from '../src/features/InfoPage';

export default function Terms() {
  return (
    <InfoPage
      title="Terms and conditions"
      intro="Short version: use GutGenome to understand your habits, not to replace a doctor."
      disclaimer
      blocks={[
        { ul: [
          'GutGenome is an educational project offered as it is, without guarantees.',
          'Nothing in the app is medical advice. If symptoms are strong, keep coming back, or come with blood, fever, weight loss or vomiting, see a doctor.',
          'You are responsible for the accuracy of what you log.',
          "Do not try to access other people's accounts or disrupt the service.",
          'The project team may change or stop the service at any time.',
        ] },
      ]}
    />
  );
}
