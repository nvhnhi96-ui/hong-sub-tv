#!/bin/bash
# How much memory the page of the iPhone app takes while playing for a long time: the app in a simulator, a film as if a PS5 sent it.
#   test/soak.sh <du|hinh|tieng|doc> <film.h264> <minutes>      (needs ios/web/index.html)
set -e
MODE="$1"; FILM="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"; MIN="${3:-25}"
cd "$(dirname "$0")/.."
python3 - "$MODE" "$FILM" <<'P'
import sys, json
p = 'web/index.html'; s = open(p, encoding='utf8').read()
j = 'window.SOAK=' + json.dumps({'mode': sys.argv[1], 'film': sys.argv[2]}) + ';' + open('test/soak_page.js', encoding='utf8').read()
i = s.rfind('</body>'); s = (s[:i] + '<script>' + j + '</script>' + s[i:]) if i >= 0 else s + '<script>' + j + '</script>'
open(p, 'w', encoding='utf8').write(s)
P
HSRP_SIM_ARCHS=arm64 HSRP_CFLAGS=-DHSRP_TEST_CMDS ./build-rp.sh iphonesimulator >/dev/null
xcodegen generate >/dev/null
xcodebuild -quiet -project HongSub.xcodeproj -scheme HongSub -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build-soak ARCHS=arm64 ONLY_ACTIVE_ARCH=NO MARKETING_VERSION=1.0.0 CURRENT_PROJECT_VERSION=1 CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
APP=build-soak/Build/Products/Release-iphonesimulator/HongSub.app
python3 - > page.log 2>&1 <<'P' &
import http.server, urllib.parse, time
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        print(time.strftime('%H:%M:%S'), urllib.parse.unquote(s.path[2:])[:2200], flush=True); s.send_response(200); s.end_headers()
    def log_message(s, *a): pass
http.server.HTTPServer(('127.0.0.1', 9797), H).serve_forever()
P
WEB=$!
RT="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; r=[x for x in json.load(sys.stdin)["runtimes"] if x.get("isAvailable") and "iOS-" in x["identifier"]]; r.sort(key=lambda x:[int(p) for p in x["version"].split(".")]); d=[t["identifier"] for t in r[-1]["supportedDeviceTypes"] if t.get("productFamily")=="iPhone"]; print(r[-1]["identifier"], d[-1])')"
UDID="$(xcrun simctl create soak "${RT##* }" "${RT%% *}")"; echo "$RT"
trap 'kill $WEB 2>/dev/null; xcrun simctl shutdown "$UDID" >/dev/null 2>&1; xcrun simctl delete "$UDID" >/dev/null 2>&1' EXIT
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"; xcrun simctl launch "$UDID" store.honggame.hongsub
foot(){ sudo footprint "$1" 2>/dev/null | grep -m1 -o 'Footprint: [0-9.]* [KMG]B' | sed 's/Footprint: //' ; }
pids(){ ps -axo pid=,command= | grep -i "WebKit.$1" | grep -v grep | awk '{print $1}'; }
echo "phut | WebContent | GPU | Networking | app"
for i in $(seq 0 $MIN); do
  sleep 60
  l="$i"; for k in WebContent GPU Networking; do v=""; for p in $(pids $k); do f="$(foot $p)"; v="$v $p:${f// /}"; done; l="$l |$v"; done
  a="$(ps -axo pid=,command= | grep 'HongSub.app/HongSub' | grep -v grep | awk '{print $1}' | head -1)"; echo "$l | $(foot $a)"
  if [ "$i" = 3 ] || [ "$i" = "$MIN" ]; then for k in WebContent GPU; do big="$(for p in $(pids $k); do echo "$(ps -o rss= -p $p) $p"; done | sort -n | tail -1 | awk '{print $2}')"; echo "--- $k phut $i"; sudo footprint "$big" 2>/dev/null | head -34; done; fi
done
xcrun simctl io "$UDID" screenshot "soak-$MODE.png" >/dev/null || true
echo "=== trang tu ke"; grep nhatky page.log | head -2 | cut -c1-1800; grep -v nhatky page.log | awk 'NR<4||NR%5==0' | tail -24
