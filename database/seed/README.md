# Demo data

The synthetic demo account is created by `backend/src/seed/seedDemo.ts`:

```powershell
cd backend
$env:DEMO_PASSWORD="ChooseAPassword123"; npm run seed:demo
```

- 42 days of synthetic meals, symptoms, sleep, mood, water, stool and cravings, plus a finished reintroduction challenge and daily gut score snapshots.
- The account is flagged `isDemo`, and the app and reports say the data is synthetic.
- Running it again wipes and recreates only the demo account's records.
- It refuses to touch a real account with the same email, and refuses to run in production without `ALLOW_DEMO_SEED=yes`.

Patterns built in on purpose: dairy (lactose) meals usually followed by bloating, more symptoms on high-stress days, acidity after late spicy dinners, and fermented South Indian staples tolerated well.
