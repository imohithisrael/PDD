#!/usr/bin/env bash
# Runs inside the Android emulator step in GitHub Actions (and works the same on a laptop with an
# emulator running): checks the emulator, installs the APK, starts Appium, runs the suite.
# Infrastructure problems are written to infra-status.txt so the report step can fail the run for them.
set -u
cd "$(dirname "$0")/.."
STATUS=infra-status.txt
LOGS=logs
mkdir -p "$LOGS"
: > "$STATUS"
fail() { echo "$1" >> "$STATUS"; echo "::error::$1"; exit 0; }

echo "== Stage 7: emulator readiness"
adb wait-for-device
for i in $(seq 1 90); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] || fail "Emulator did not finish booting"
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell input keyevent 82 || true
echo "emulator ready: $(adb shell getprop ro.product.model | tr -d '\r'), Android $(adb shell getprop ro.build.version.release | tr -d '\r')"

echo "== Stage 8: install APK"
adb install -r -g "${APK_PATH:?APK_PATH is not set}" > "$LOGS/install.log" 2>&1 || { cat "$LOGS/install.log"; fail "APK installation failed"; }
adb shell pm list packages | grep -q in.gutgenome.app || fail "APK installation failed: package not found after install"
echo "installed $(adb shell dumpsys package in.gutgenome.app | grep versionName | head -1 | tr -d ' \r')"

echo "== Stage 9 and 10: Appium server"
appium --address 127.0.0.1 --port 4723 --log-timestamp --log-no-colors > "$LOGS/appium.log" 2>&1 &
APPIUM_PID=$!
for i in $(seq 1 60); do
  curl -sf http://127.0.0.1:4723/status > /dev/null && break
  sleep 1
done
curl -sf http://127.0.0.1:4723/status || fail "Appium server did not start"
echo

adb logcat -c || true
adb logcat -v time > "$LOGS/device.log" 2>&1 &
LOGCAT_PID=$!

if [ "${DUMP_SCREENS:-0}" = "1" ]; then
  echo "== Screen dump"
  python runners/dump_screens.py || true
fi

echo "== Stage 11: Appium E2E tests"
start=$(date +%s)
python -m pytest ${PYTEST_ARGS:-} --reruns 1 --reruns-delay 2 || true
echo "E2E_WALL_SECONDS=$(( $(date +%s) - start ))" >> "${GITHUB_ENV:-/dev/null}"

python - <<'PY' > device-info.json || true
import json, sys
sys.path.insert(0, ".")
from utils import adb
print(json.dumps(adb.device_info()))
PY
kill $LOGCAT_PID $APPIUM_PID 2>/dev/null || true
exit 0
