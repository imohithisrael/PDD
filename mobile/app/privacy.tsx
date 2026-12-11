import { InfoPage } from '../src/features/InfoPage';

export default function Privacy() {
  return (
    <InfoPage
      title="Privacy policy"
      intro="Plain answers about what GutGenome stores and why."
      blocks={[
        { h: 'What is stored' },
        { p: 'Your name, email, a hashed password (never the password itself), the optional profile details you enter, and the records you log. Health records are treated as sensitive.' },
        { h: 'How it is protected' },
        { ul: [
          'Passwords are hashed with bcrypt.',
          'Sessions use short-lived access tokens and a refresh token in an HttpOnly cookie, which scripts cannot read.',
          'Every request is checked against your account, so no one else can read or change your records.',
          'Login attempts are rate limited.',
        ] },
        { h: 'Who sees your data' },
        { p: 'Only you. Records are not sold, shared or used for advertising. The AI service receives a summary of your records to analyse them and does not keep a copy.' },
        { h: 'Deleting your data' },
        { p: 'Settings has a button that deletes your account and every record linked to it. This cannot be undone.' },
        { p: 'GutGenome is a college project and does not claim compliance with any health data regulation.' },
      ]}
    />
  );
}
