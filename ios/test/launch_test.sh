#!/bin/sh
# Start the iPhone app in a simulator and see whether it stays open.
# 7/12/2026: builds 1109-1115 (the first ones built with Xcode 27) stopped 0.15 s after opening on every iPhone with
# iOS 27 (see ios/HongSub/SceneDelegate.swift). The check in CI only compiled the app, so nothing noticed before the
# customers did. This starts the very app CI builds, on the newest iOS the runner has, and fails when it does not stay open.
#   test/launch_test.sh [up|crash] [build folder]     up (default): must stay open; crash: must stop (to prove the test sees it)
# Needs ios/web/index.html (the page) and the Remote Play core's sources as for build-rp.sh.
set -e
EXPECT="${1:-up}"
OUT="${2:-build-sim}"
cd "$(dirname "$0")/.."
[ -f web/index.html ] || { echo "ios/web/index.html is missing: build the page first (python3 ios/store_page.py)"; exit 2; }
[ -f build-rp/iphonesimulator/libhsrp_all.a ] || HSRP_SIM_ARCHS=arm64 ./build-rp.sh iphonesimulator >/dev/null
xcodegen generate >/dev/null
xcodebuild -quiet -project HongSub.xcodeproj -scheme HongSub -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$OUT" ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  MARKETING_VERSION=1.0.0 CURRENT_PROJECT_VERSION=1 CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
APP="$OUT/Build/Products/Release-iphonesimulator/HongSub.app"
ls -d "$APP" >/dev/null

# the newest iOS on this machine and an iPhone it runs on
PICK="$(xcrun simctl list runtimes -j | python3 -c '
import json, sys
r = [x for x in json.load(sys.stdin)["runtimes"] if x.get("isAvailable") and x.get("identifier", "").startswith("com.apple.CoreSimulator.SimRuntime.iOS-")]
r.sort(key=lambda x: [int(p) for p in x["version"].split(".") if p.isdigit()])
if r:
    d = [t["identifier"] for t in r[-1].get("supportedDeviceTypes", []) if t.get("productFamily") == "iPhone"]
    import re
    plain = [i for i in d if re.search(r"iPhone-[0-9]+(-Pro)?$", i)]   # an ordinary iPhone, the newest one
    print(r[-1]["identifier"], r[-1]["version"], (plain or d or [""])[-1])
')"
RT="$(echo "$PICK" | cut -d' ' -f1)"; VER="$(echo "$PICK" | cut -d' ' -f2)"; DT="$(echo "$PICK" | cut -d' ' -f3)"
[ -n "$RT" ] && [ -n "$DT" ] || { echo "no iOS simulator on this machine:"; xcrun simctl list runtimes; exit 3; }
echo "simulator: iOS $VER, $DT"
UDID="$(xcrun simctl create "hs-launch-$$" "$DT" "$RT")"
trap 'xcrun simctl shutdown "$UDID" >/dev/null 2>&1; xcrun simctl delete "$UDID" >/dev/null 2>&1' EXIT
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
touch "$OUT/.launch-t0"
STATE=up
LINE="$(xcrun simctl launch "$UDID" store.honggame.hongsub 2>&1)" || STATE=crash
echo "launch: $LINE"
PID="${LINE##*: }"
if [ "$STATE" = up ]; then
  sleep 12
  kill -0 "$PID" 2>/dev/null || STATE=crash
fi
xcrun simctl io "$UDID" screenshot "launch-$EXPECT.png" >/dev/null || true
if [ "$STATE" = up ]; then
  # open is not enough: the window must be there with the page in it. The page is served by the app's own core, which
  # starts only when the window's screen loads (MainViewController), and the page then connects back to it
  CODE="$(curl -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:47123/index.html || true)"
  echo "the app's page server answers: ${CODE:-nothing}"
  [ "$CODE" = 200 ] || STATE=nowindow
fi
if [ "$STATE" = crash ]; then
  # why: the crash report the simulator wrote for this start
  sleep 4
  REP="$(find "$HOME/Library/Logs/DiagnosticReports" -name 'HongSub*' -newer "$OUT/.launch-t0" 2>/dev/null | tail -1)"
  if [ -n "$REP" ]; then echo "crash report: $REP"; grep -o '"symbol":"[^"]*"' "$REP" | head -8; grep -o '"type":"EXC_[A-Z_]*"' "$REP" | head -1; fi
fi
echo "RESULT: on iOS $VER the app is '$STATE' 12 s after opening (expected '$EXPECT')"
[ "$STATE" = "$EXPECT" ]
