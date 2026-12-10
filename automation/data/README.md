# Test data

The suite does not ship a fixed set of users. Every run creates what it needs through the API and removes it afterwards:

- Worker accounts (`e2e-w<worker>-<random>@example.com`): one per test worker, with a breakfast and lunch, a symptom, water, sleep, mood and a stool record. See `utils/api_client.py`, `seed_records`.
- Second user (`e2e-o<worker>-...`): holds values only that account has (kiwi, nausea 9/10, 1234 ml water, 3.5 h sleep, Bristol type 7, a saved dish). The authorization tests check these never appear for the first user. See `OTHER` in `utils/api_client.py`.
- Fresh accounts for tests that sign out, delete the account or replay tokens, so those tests cannot disturb the worker session.
- CSV files for the upload tests are written to a temporary folder by the test itself, with dates relative to the day of the run.
- Boundary values and hostile input (water limits, sleep limits, script and query payloads) sit next to the tests that use them, in `tests/test_input_validation.py`.

All addresses use `example.com`, which is reserved for documentation and never delivers mail.
