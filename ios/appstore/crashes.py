#!/usr/bin/env python3
"""Crash feedback that TestFlight testers sent for Hóng Sub (they pressed "Chia sẻ" on "Hóng Sub có sự cố"), with
Apple's crash log, through the App Store Connect API. Read only: nothing is changed on App Store Connect.
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8; HOURS (how far back, default 48); MAX (how many logs in full, default 6).
The log of this run is public: no e-mail, no name, no comment and no device identifier is printed."""
import datetime, json, os, pathlib, re, sys, time
import jwt, requests

HERE = pathlib.Path(__file__).resolve().parent
BUNDLE = json.loads((HERE / 'metadata.json').read_text(encoding='utf-8'))['bundleId']
BASE = 'https://api.appstoreconnect.apple.com'
HOURS = float(os.environ.get('HOURS') or 48)
MAX = int(os.environ.get('MAX') or 6)


def tok():
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
                      os.environ['ASC_KEY_P8'], algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})


def get(path, params=None):
    r = requests.get(BASE + path, params=params, headers={'Authorization': 'Bearer ' + tok()}, timeout=60)
    if r.status_code >= 400:
        print('   !! GET %s -> %s %s' % (path, r.status_code, re.sub(r'[\w.+-]+@[\w.-]+', '[email]', r.text[:600])))
        return None
    return r.json()


HIDE = re.compile(r'^(Incident Identifier|CrashReporter Key|Beta Identifier|Device Identifier|UDID|AppStoreTools|Parent Process|Coalition|Responsible)\b', re.I)


def show_log(text):
    """the whole log except the lines that identify a device, and without the list of system libraries at the end"""
    out, images = [], False
    for line in text.splitlines():
        if HIDE.match(line.strip()):
            continue
        if line.startswith('Binary Images'):
            images = True
            out.append(line)
            continue
        if images and not re.search(r'HongSub|hsrp', line):
            continue
        out.append(re.sub(r'[\w.+-]+@[\w.-]+', '[email]', line))
    print('\n'.join(out))


app = get('/v1/apps', {'filter[bundleId]': BUNDLE})
if not app or not app.get('data'):
    sys.exit('app not found')
APP = app['data'][0]['id']
print('app', APP)
res = get('/v1/apps/%s/betaFeedbackCrashSubmissions' % APP, {'sort': '-createdDate', 'limit': 50, 'include': 'build',
          'fields[builds]': 'version,uploadedDate'})
if res is None:
    sys.exit(1)
builds = {i['id']: i['attributes'].get('version') for i in res.get('included', []) if i['type'] == 'builds'}
rows = res.get('data', [])
print('crash feedback on record:', len(rows), '(newest first)')
now = time.time()
shown = 0
for row in rows:
    a = row['attributes']
    b = ((row.get('relationships') or {}).get('build') or {}).get('data') or {}
    created = a.get('createdDate') or ''
    try:
        age_h = (now - datetime.datetime.fromisoformat(created.replace('Z', '+00:00')).timestamp()) / 3600
    except Exception:
        age_h = 0
    print('-- %s | build %s | %s | iOS %s | app up %s s | battery %s%% | comment: %s' % (
        created, builds.get(b.get('id'), '?'), a.get('deviceModel'), a.get('osVersion'),
        round((a.get('appUptimeInMilliseconds') or 0) / 1000), a.get('batteryPercentage'), 'yes' if a.get('comment') else 'no'))
    if age_h > HOURS or shown >= MAX:
        continue
    log = get('/v1/betaFeedbackCrashSubmissions/%s/crashLog' % row['id'])
    text = ((log or {}).get('data') or {}).get('attributes', {}).get('logText') if log else None
    if not text:
        print('   (Apple has no crash log for this one)')
        continue
    shown += 1
    print('========== crash log ==========')
    show_log(text)
    print('========== end ==========')
print('logs shown:', shown)
