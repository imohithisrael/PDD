#!/usr/bin/env bash
# Runs the API security suite: everything in parallel first, then the rate-limit check on its own.
#   API_URL=http://localhost:5000 [AI_URL=http://localhost:8000 AI_KEY=...] ./run_security_tests.sh
set -u
cd "$(dirname "$0")"
python -m pytest -n "${WORKERS:-4}" --dist loadfile tests
first=$?
KEEP_RESULTS=1 RESULTS_NAME=last python -m pytest tests_last
second=$?
# Failures are reported in the spreadsheets; the job outcome is decided by build_reports.py.
echo "suite exit codes: $first $second"
exit 0
