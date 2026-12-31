#!/bin/bash
# How much memory the page of the iPhone app takes while playing for a long time: the app in a simulator, a film as if a PS5 sent it.
#   test/soak.sh <du|hinh|tieng|doc|moi|am> <film.h264> <minutes>      (needs ios/web/index.html)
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
if [ "$MODE" = moi ]; then
  sleep 25; A="$(pids WebContent | tr '\n' ' ')"; xcrun simctl io "$UDID" screenshot soak-moi-1.png >/dev/null
  sleep 110; B="$(pids WebContent | tr '\n' ' ')"; xcrun simctl io "$UDID" screenshot soak-moi-2.png >/dev/null; echo "tien trinh trang: luc dau $A| sau hai lan tu mo lai $B"
  for p in $(pids WebContent); do kill -9 $p; done; sleep 30; C="$(pids WebContent | tr '\n' ' ')"; xcrun simctl io "$UDID" screenshot soak-moi-3.png >/dev/null; echo "sau khi bi tat ngang: $C"
  cut -c1-420 page.log
  python3 - "$A" "$B" "$C" <<'P'
import re, sys, json
A, B, C = sys.argv[1:]; L = [json.loads(l.split(' ', 1)[1]) for l in open('page.log', encoding='utf8') if '{' in l]
T = [x for x in L if 'trang' in x]; bad = []
def ok(c, t): print(('  dung ' if c else '  HONG ') + t); c or bad.append(t)
ok(len(T) == 4, 'mo 4 trang (dau, hai lan tu mo lai, mot lan bi tat): %d' % len(T))
for x in T[1:]: ok(x['nhantiep'] and x['chay'], 'trang %d nhan tiep may va dich tiep: %s' % (x['trang'], x))
ok(not any(x['tatngang'] for x in T[1:3]), 'tu mo lai khong tinh la bi tat ngang')
ok(all(x['tieng'] == 'running' for x in T[1:]), 'tieng game chay: %s' % [x['tieng'] for x in T[1:]])
ok(not set(A.split()) & set(B.split()), 'trang cu da di han (tien trinh moi)')
S = [x for x in L if 'khung' in x and 's' in x]; ok(len(S) > 3 and S[-1]['khung'] > S[-3]['khung'] + 50, 'hinh van chay luc cuoi')
sys.exit(1 if bad else 0)
P
  exit $?
fi
if [ "$MODE" = am ]; then
  for i in $(seq 1 24); do sleep 30; echo "$(date +%T) | trang $(foot "$(pids WebContent | head -1)") | GPU $(foot "$(pids GPU | head -1)") | $(grep buoc page.log | tail -1 | cut -c1-120)"; done
  grep -v nhatky page.log | grep '"am"' | awk 'NR%4==0' | cut -c1-200; exit 0
fi
echo "phut | WebContent | GPU | Networking | app"
for i in $(seq 0 $MIN); do
  sleep 60
  l="$i"; for k in WebContent GPU Networking; do v=""; for p in $(pids $k); do f="$(foot $p)"; v="$v $p:${f// /}"; done; l="$l |$v"; done
  a="$(ps -axo pid=,command= | grep 'HongSub.app/HongSub' | grep -v grep | awk '{print $1}' | head -1)"; echo "$l | $(foot $a)"
  if [ "$i" = 3 ] || [ "$i" = "$MIN" ]; then for k in WebContent GPU; do big="$(for p in $(pids $k); do echo "$(ps -o rss= -p $p) $p"; done | sort -n | tail -1 | awk '{print $2}')"; echo "--- $k phut $i"; sudo footprint "$big" 2>/dev/null | head -34; done; fi
done
xcrun simctl io "$UDID" screenshot "soak-$MODE.png" >/dev/null || true
echo "=== trang tu ke"; grep nhatky page.log | head -2 | cut -c1-1800; grep -v nhatky page.log | awk 'NR<4||NR%5==0' | tail -24
