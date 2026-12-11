import { InfoPage } from '../src/features/InfoPage';

export default function About() {
  return (
    <InfoPage
      title="About GutGenome"
      intro="An undergraduate bioinformatics project that joins web development, health data analysis and machine learning."
      disclaimer
      blocks={[
        { p: 'GutGenome was built by Mohith Israel, a third-year Computer Science and Engineering student at SIMATS Engineering (Saveetha Institute of Medical and Technical Sciences), as a project development course final product.' },
        { h: 'Why Indian food' },
        { p: "Most digestive tracking apps are built around Western food lists. There is very little lab data on the FODMAP content of Indian dishes, and a 2023 survey of 604 people in India (Abraham et al., JGH Open) found that food intolerances varied widely from person to person. That points toward tracking each person's own reactions instead of handing everyone the same list of foods to avoid. GutGenome is built around that idea." },
        { h: 'What it is and is not' },
        { ul: [
          'It is a tracker with explainable analysis of your own records.',
          'It is not a medical device, and it does not diagnose IBS, intolerances or any other condition.',
          'Its trained models learned from a synthetic dataset, which is labelled as such everywhere it matters.',
        ] },
        { h: 'How it works' },
        { ul: [
          'You record meals, symptoms, water, sleep, mood, stool and cravings. They are saved to your account in MongoDB.',
          'The Express API works out your gut score, meal scores, nutrient estimates and dashboard numbers from your records.',
          'A separate Python service runs written rules, two kinds of trained model (Random Forest and Logistic Regression) and statistics on your own data, and keeps them apart in every answer.',
          'This phone app and the website at gutgenome.in use the same API and the same account.',
        ] },
        { h: 'Credits' },
        { p: "The food pictures for cooked dishes, drinks and sweets were drawn for this project. Whole fruit, a few vegetables and some packaged and fast foods use Microsoft's Fluent Emoji set, which is free to use under the MIT licence." },
      ]}
    />
  );
}
