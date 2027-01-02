#!/usr/bin/env python3
"""Fill the Hóng Sub App Store page through the App Store Connect API (run by .github/workflows/ios-listing.yml).
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8. Reads metadata.json and screenshots/ next to this file.
Each step logs OK or the error and goes on, so one refusal does not stop the rest.
Usage: listing.py [--attach-build]"""
import hashlib, json, os, pathlib, sys, time
import jwt, requests

HERE = pathlib.Path(__file__).resolve().parent
M = json.loads((HERE / 'metadata.json').read_text(encoding='utf-8'))
KEY = os.environ['ASC_KEY_P8']
BASE = 'https://api.appstoreconnect.apple.com'
FAILS = []


def tok():
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
                      KEY, algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})


def call(method, path, body=None, params=None, quiet=False):
    r = requests.request(method, BASE + path, params=params, json=body,
                         headers={'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json'})
    if r.status_code >= 400:
        if not quiet:
            print('   !! %s %s -> %s %s' % (method, path, r.status_code, r.text[:900]))
        raise RuntimeError(r.status_code)
    return r.json() if r.text else {}


def step(name, fn):
    print('==', name)
    try:
        fn()
        print('   OK')
    except Exception as e:
        FAILS.append(name)
        print('   FAILED', e)


app = call('GET', '/v1/apps', params={'filter[bundleId]': M['bundleId']})['data'][0]
APP = app['id']
print('app', APP, app['attributes']['name'])
LOC = M['locale']


def app_info():
    infos = call('GET', '/v1/apps/%s/appInfos' % APP)['data']
    return [i for i in infos if i['attributes'].get('appStoreState') not in ('READY_FOR_SALE', 'READY_FOR_DISTRIBUTION')][0]


def do_categories():
    info = app_info()
    call('PATCH', '/v1/appInfos/' + info['id'], {'data': {'type': 'appInfos', 'id': info['id'], 'relationships': {
        'primaryCategory': {'data': {'type': 'appCategories', 'id': M['primaryCategory']}},
        'secondaryCategory': {'data': {'type': 'appCategories', 'id': M['secondaryCategory']}}}}})


def do_info_loc():
    info = app_info()
    locs = call('GET', '/v1/appInfos/%s/appInfoLocalizations' % info['id'])['data']
    attrs = {'name': M['name'], 'subtitle': M['subtitle'], 'privacyPolicyUrl': M['privacyPolicyUrl']}
    mine = [l for l in locs if l['attributes']['locale'] == LOC]
    if mine:
        call('PATCH', '/v1/appInfoLocalizations/' + mine[0]['id'], {'data': {'type': 'appInfoLocalizations', 'id': mine[0]['id'], 'attributes': attrs}})
    else:
        attrs['locale'] = LOC
        call('POST', '/v1/appInfoLocalizations', {'data': {'type': 'appInfoLocalizations', 'attributes': attrs,
             'relationships': {'appInfo': {'data': {'type': 'appInfos', 'id': info['id']}}}}})


def do_age():
    """every question answered "no / none", except the ones metadata.json lists under "ageRatingYes" (17/12/2026: the app
    has friends, chat and a chat room since 13-15/12, so "messaging and chat" and "user-generated content" are yes;
    answering no there would be a false declaration). The list of questions grows over time: take it from the
    declaration itself, try "NONE" for the level questions and False for the yes/no ones, and swap the type of any
    answer Apple refuses. A name under "ageRatingYes" that Apple does not ask stops this step before anything is sent,
    with the real question names printed: never send "no" for chat because a name changed."""
    info = app_info()
    ard = call('GET', '/v1/appInfos/%s/ageRatingDeclaration' % info['id'])['data']
    print('   questions:', json.dumps(ard['attributes'], ensure_ascii=False))
    levels = {'alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'horrorOrFearThemes',
              'matureOrSuggestiveThemes', 'medicalOrTreatmentInformation', 'profanityOrCrudeHumor',
              'sexualContentGraphicAndNudity', 'sexualContentOrNudity', 'violenceCartoonOrFantasy', 'violenceRealistic',
              'violenceRealisticProlongedGraphicOrSadistic', 'gunsOrOtherWeapons'}
    skip = {'kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride', 'developerAgeRatingInfoUrl', 'gracRatingClassificationNumber'}
    attrs = {}
    for k, v in ard['attributes'].items():
        if k in skip: continue
        if isinstance(v, bool) or (v is None and k not in levels): attrs[k] = False
        else: attrs[k] = 'NONE'
    yes = list(M.get('ageRatingYes') or [])
    gone = [k for k in yes if k not in attrs]
    if gone:
        raise RuntimeError('age rating: Apple asks no question named %s; its questions are: %s' % (gone, sorted(attrs)))
    for k in yes: attrs[k] = True
    print('   answered yes:', yes)
    for _ in range(8):
        r = requests.patch(BASE + '/v1/ageRatingDeclarations/' + ard['id'], headers={'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json'},
                           json={'data': {'type': 'ageRatingDeclarations', 'id': ard['id'], 'attributes': attrs}})
        if r.status_code < 400:
            return
        errs = r.json().get('errors', [])
        print('   retry:', [(e.get('source', {}).get('pointer'), e.get('detail', '')[:120]) for e in errs])
        changed = False
        for e in errs:
            k = (e.get('source') or {}).get('pointer', '').split('/')[-1]
            if not k: continue
            if k not in attrs: attrs[k] = 'NONE' if k in levels else False; changed = True
            elif k in yes:
                raise RuntimeError('age rating: Apple refused "yes" for %s: %s' % (k, e.get('detail', '')[:200]))
            elif 'REQUIRED' not in e.get('code', ''):
                attrs[k] = False if attrs[k] == 'NONE' else 'NONE'; changed = True
        if not changed: break
    raise RuntimeError('age rating not accepted')


def version():
    vs = call('GET', '/v1/apps/%s/appStoreVersions' % APP, params={'filter[platform]': 'IOS'})['data']
    vs = [v for v in vs if v['attributes']['appStoreState'] in ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED')]
    return vs[0]


def do_version():
    v = version()
    call('PATCH', '/v1/appStoreVersions/' + v['id'], {'data': {'type': 'appStoreVersions', 'id': v['id'],
         'attributes': {'versionString': M.get('version', '1.0.0'), 'copyright': M['copyright']}}})


def version_loc():
    v = version()
    locs = call('GET', '/v1/appStoreVersions/%s/appStoreVersionLocalizations' % v['id'])['data']
    mine = [l for l in locs if l['attributes']['locale'] == LOC]
    attrs = {k: M[k] for k in ('description', 'keywords', 'promotionalText', 'supportUrl', 'marketingUrl')}
    if mine:
        call('PATCH', '/v1/appStoreVersionLocalizations/' + mine[0]['id'], {'data': {'type': 'appStoreVersionLocalizations', 'id': mine[0]['id'], 'attributes': attrs}})
        return mine[0]['id']
    attrs['locale'] = LOC
    return call('POST', '/v1/appStoreVersionLocalizations', {'data': {'type': 'appStoreVersionLocalizations', 'attributes': attrs,
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': v['id']}}}}})['data']['id']


def do_screenshots():
    lid = version_loc()
    sets = call('GET', '/v1/appStoreVersionLocalizations/%s/appScreenshotSets' % lid)['data']
    for disp, prefix in (('APP_IPHONE_67', 'iphone'), ('APP_IPAD_PRO_3GEN_129', 'ipad')):
        s = [x for x in sets if x['attributes']['screenshotDisplayType'] == disp]
        if s:
            sid = s[0]['id']
            for old in call('GET', '/v1/appScreenshotSets/%s/appScreenshots' % sid)['data']:
                call('DELETE', '/v1/appScreenshots/' + old['id'])
        else:
            sid = call('POST', '/v1/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': disp},
                       'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': lid}}}}})['data']['id']
        for f in sorted((HERE / 'screenshots').glob(prefix + '-*.png')):
            data = f.read_bytes()
            sc = call('POST', '/v1/appScreenshots', {'data': {'type': 'appScreenshots', 'attributes': {'fileName': f.name, 'fileSize': len(data)},
                      'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': sid}}}}})['data']
            for op in sc['attributes']['uploadOperations']:
                part = data[op['offset']:op['offset'] + op['length']]
                h = {x['name']: x['value'] for x in op['requestHeaders']}
                r = requests.request(op['method'], op['url'], data=part, headers=h)
                r.raise_for_status()
            call('PATCH', '/v1/appScreenshots/' + sc['id'], {'data': {'type': 'appScreenshots', 'id': sc['id'],
                 'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})
            print('   uploaded', disp, f.name)


def do_review():
    v = version()
    attrs = dict(M['review']); attrs['demoAccountRequired'] = False
    try:
        d = call('GET', '/v1/appStoreVersions/%s/appStoreReviewDetail' % v['id'], quiet=True)['data']
    except Exception:
        d = None
    if d:
        call('PATCH', '/v1/appStoreReviewDetails/' + d['id'], {'data': {'type': 'appStoreReviewDetails', 'id': d['id'], 'attributes': attrs}})
    else:
        call('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
             'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': v['id']}}}}})


def do_price():
    pts = call('GET', '/v1/apps/%s/appPricePoints' % APP, params={'filter[territory]': 'USA', 'limit': 200})['data']
    free = [p for p in pts if float(p['attributes']['customerPrice']) == 0][0]
    call('POST', '/v1/appPriceSchedules', {'data': {'type': 'appPriceSchedules', 'relationships': {
        'app': {'data': {'type': 'apps', 'id': APP}},
        'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}},
        'manualPrices': {'data': [{'type': 'appPrices', 'id': '${price1}'}]}}},
        'included': [{'type': 'appPrices', 'id': '${price1}', 'attributes': {'startDate': None},
                      'relationships': {'appPricePoint': {'data': {'type': 'appPricePoints', 'id': free['id']}}}}]})


def do_availability():
    terr = []
    url = '/v1/territories'
    params = {'limit': 200}
    terr = [t['id'] for t in call('GET', url, params=params)['data']]
    inc = [{'type': 'territoryAvailabilities', 'id': '${t%d}' % i, 'attributes': {'available': True},
            'relationships': {'territory': {'data': {'type': 'territories', 'id': t}}}} for i, t in enumerate(terr)]
    call('POST', '/v2/appAvailabilities', {'data': {'type': 'appAvailabilities', 'attributes': {'availableInNewTerritories': True},
         'relationships': {'app': {'data': {'type': 'apps', 'id': APP}},
                           'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': x['id']} for x in inc]}}},
         'included': inc})


def do_no_china():
    """not sold in mainland China: it needs a security assessment and an AI service filing there"""
    av = call('GET', '/v1/apps/%s/appAvailabilityV2' % APP)['data']
    nxt = '/v2/appAvailabilities/%s/territoryAvailabilities' % av['id']
    params = {'limit': 200, 'include': 'territory'}
    while nxt:
        page = call('GET', nxt, params=params)
        for ta in page['data']:
            tid = ((ta.get('relationships') or {}).get('territory') or {}).get('data', {}).get('id')
            if tid == 'CHN':
                if ta['attributes'].get('available'):
                    call('PATCH', '/v1/territoryAvailabilities/' + ta['id'], {'data': {'type': 'territoryAvailabilities', 'id': ta['id'], 'attributes': {'available': False}}})
                print('   CHN off')
                return
        nl = (page.get('links') or {}).get('next')
        nxt = nl.replace(BASE, '') if nl else None; params = None
    raise RuntimeError('CHN not found')


def latest_build():
    """the newest uploaded build, once Apple has processed it (waits up to 40 min; an older processed build is not taken
    while the newest is still processing, or customers would get the old one)"""
    want = os.environ.get('WANT_BUILD', '')   # this run's build number: Apple lists a new upload only after a few minutes,
    for i in range(80):                       # before that the newest listed was the previous build (customers got it, 12/2026)
        bs = call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 5})['data']
        if want and not (bs and bs[0]['attributes']['version'] == want):
            print('   waiting for build', want, 'to appear (newest listed:', bs[0]['attributes']['version'] if bs else '-', ')')
            time.sleep(30)
            continue
        if bs and bs[0]['attributes']['processingState'] == 'VALID':
            return bs[0]
        if bs and bs[0]['attributes']['processingState'] in ('FAILED', 'INVALID'):
            raise RuntimeError('newest build ' + bs[0]['attributes']['processingState'])
        print('   newest build still processing:', bs[0]['attributes']['version'] if bs else '-', bs[0]['attributes']['processingState'] if bs else '-')
        time.sleep(30)
    raise RuntimeError('newest build not processed after 40 min')


def upsert(list_path, create_type, rel_name, rel_type, rel_id, attrs, match=None):
    items = call('GET', list_path)['data']
    if match: items = [i for i in items if all(i['attributes'].get(k) == v for k, v in match.items())]
    if items:
        a = {k: v for k, v in attrs.items() if k != 'locale'}
        call('PATCH', '/v1/%s/%s' % (create_type, items[0]['id']), {'data': {'type': create_type, 'id': items[0]['id'], 'attributes': a}})
        return items[0]['id']
    return call('POST', '/v1/' + create_type, {'data': {'type': create_type, 'attributes': attrs,
                'relationships': {rel_name: {'data': {'type': rel_type, 'id': rel_id}}}}})['data']['id']


def do_testflight():
    """TestFlight for customers: an external group with a public link, the newest build in it, sent to Beta App Review"""
    T = M['testflight']
    for loc in ('vi', 'en-US'):
        try:
            upsert('/v1/apps/%s/betaAppLocalizations' % APP, 'betaAppLocalizations', 'app', 'apps', APP,
                   {'locale': loc, 'description': T['description'], 'feedbackEmail': M['review']['contactEmail'],
                    'marketingUrl': M['marketingUrl'], 'privacyPolicyUrl': M['privacyPolicyUrl']}, match={'locale': loc})
            print('   beta info', loc)
        except Exception as e:
            print('   beta info', loc, 'skipped', e)
    d = call('GET', '/v1/apps/%s/betaAppReviewDetail' % APP)['data']
    r = M['review']
    call('PATCH', '/v1/betaAppReviewDetails/' + d['id'], {'data': {'type': 'betaAppReviewDetails', 'id': d['id'], 'attributes': {
        'contactFirstName': r['contactFirstName'], 'contactLastName': r['contactLastName'], 'contactPhone': r['contactPhone'],
        'contactEmail': r['contactEmail'], 'demoAccountRequired': False, 'notes': r['notes']}}})
    b = latest_build()
    print('   build', b['attributes']['version'])
    for loc in ('vi', 'en-US'):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'],
                   {'locale': loc, 'whatsNew': T['whatsNew']}, match={'locale': loc})
        except Exception as e:
            print('   what to test', loc, 'skipped', e)
    groups = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP)['data'] if g['attributes']['name'] == T['group']]
    if groups:
        gid = groups[0]['id']
    else:
        gid = call('POST', '/v1/betaGroups', {'data': {'type': 'betaGroups', 'attributes': {'name': T['group'], 'feedbackEnabled': True},
                   'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']['id']
    call('POST', '/v1/betaGroups/%s/relationships/builds' % gid, {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions',
             'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
        print('   sent to Beta App Review')
    except Exception as e:
        print('   beta review: already sent or not needed', e)
    try:
        call('PATCH', '/v1/betaGroups/' + gid, {'data': {'type': 'betaGroups', 'id': gid, 'attributes': {
             'publicLinkEnabled': True, 'publicLinkLimitEnabled': True, 'publicLinkLimit': 10000}}})
    except Exception as e:
        print('   public link not yet', e)
    g = call('GET', '/v1/betaGroups/' + gid)['data']['attributes']
    sub = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   GROUP', json.dumps({k: g.get(k) for k in ('name', 'publicLinkEnabled', 'publicLink', 'publicLinkLimit')}))
    print('   BETA STATE', json.dumps(sub))


def do_build():
    v = version()
    for i in range(40):
        bs = call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 5})['data']
        ok = [b for b in bs if b['attributes']['processingState'] == 'VALID']
        if ok:
            b = ok[0]
            call('PATCH', '/v1/appStoreVersions/%s/relationships/build' % v['id'], {'data': {'type': 'builds', 'id': b['id']}})
            print('   build', b['attributes']['version'], 'attached')
            return
        print('   build still processing:', [x['attributes']['processingState'] for x in bs])
        time.sleep(30)
    raise RuntimeError('no processed build yet')


def do_ban_rieng():
    """30/12/2026 (Nhi: "1278 đưa tôi thử", "k thấy 1278"): one named build into the shop's own private group. His iPhone is in it; the group
    of the customers is never touched: the group must be the small one, without a public link"""
    want = os.environ.get('WANT_BUILD') or (HERE / 'ban-rieng.txt').read_text().strip()
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == 'Ban thu rieng']
    if len(g) != 1 or g[0]['attributes'].get('publicLinkEnabled'):
        raise RuntimeError('khong dung nhom rieng')
    if len(call('GET', '/v1/betaGroups/%s/relationships/betaTesters' % g[0]['id'], params={'limit': 50})['data']) > 5:
        raise RuntimeError('nhom dong hon mong doi, dung lai')
    b = None
    for i in range(80):   # Apple lists a new upload after some minutes and then works on it
        bs = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'sort': '-uploadedDate', 'limit': 1})['data']
        b = bs[0] if bs else None
        if b and b['attributes']['processingState'] != 'PROCESSING':
            break
        print('   cho Apple xu ly ban', want)
        time.sleep(30)
    if not b or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('ban chua san sang')
    for loc in ('vi', 'en-US'):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'],
                   {'locale': loc, 'whatsNew': 'Bản thử: miếng che vừa khớp chữ tiếng Anh ở câu thoại, menu, bản đồ.' if loc == 'vi' else 'Test build: the English letters are covered more exactly in dialogue, menus and the map.'}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    for i in range(12):   # right after Apple is done with a build its test part is not there yet (404)
        try:
            call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
            break
        except Exception:
            if i == 11: raise
            time.sleep(30)
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
        print('   da gui Apple xem ban thu')
    except Exception as e:
        print('   da gui roi hoac khong can', e)
    for i in range(20):
        s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
        print('   BAN', want, json.dumps(s))
        if s.get('externalBuildState') in ('IN_BETA_TESTING', 'BETA_REJECTED'):
            break
        time.sleep(20)


def do_xem_khach():
    """reads, changes nothing: the newest builds the customers' TestFlight group holds, and what is newest of all"""
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']][0]
    print('   NHOM', g['attributes']['name'], 'link:', g['attributes'].get('publicLinkEnabled'))
    n = 0
    for b in call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[betaGroups]': g['id'], 'sort': '-uploadedDate', 'limit': 3})['data']:
        a = b['attributes']; s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
        print('   KHACH', a['version'], a['uploadedDate'], a['processingState'], 'het han', a.get('expirationDate'), s.get('externalBuildState'))
    for b in call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 5})['data']:
        print('   MOI NHAT', b['attributes']['version'], b['attributes']['uploadedDate'], b['attributes']['processingState'])


def do_xem_chay():
    """reads, changes nothing: how often the newest builds were installed, opened and crashed (Apple's own count), no person named"""
    for b in call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 12})['data']:
        try:
            u = call('GET', '/v1/builds/%s/metrics/betaBuildUsages' % b['id'])['data']
            print('   CHAY', b['attributes']['version'], json.dumps([p.get('values') for x in u for p in x.get('dataPoints', [])]))
        except Exception as e:
            print('   CHAY', b['attributes']['version'], 'khong doc duoc', e)


def do_khach_1280():
    """30/12/2026 07:40 (Nhi: "tôi bảo lên bảng chính tại sao chưa lên"): build 1280 (the page of release 1.0.845) to the customers' TestFlight
    group. Only this build and this group; the texts for Apple's reviewers stay as they are"""
    want = '1280'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: chữ tiếng Anh được che vừa khớp từng nét ở câu thoại, menu, bản đồ và nhiệm vụ; chữ in trong cảnh không còn bị nhầm là phụ đề; chữ trên một hàng cùng cỡ và không đè nút. Gặp lỗi thì chụp màn hình để gửi phản hồi, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).'
    en = 'The English text is covered exactly, letter by letter, in dialogue, menus, the map and missions; writing in the scene is no longer taken for a subtitle.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1281():
    """30/12/2026 09:11 (Nhi: "đồng ý" to releasing on Windows, Mac, web, CH Play and iPhone TestFlight): build 1281 (the page
    of release 1.0.846: words and voice by each dialogue line) to the customers' TestFlight group. Only this build and this
    group; the App Store version and the texts for Apple's reviewers stay as they are"""
    want = '1281'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: đọc to phụ đề theo đúng người nói. Câu nhiều nhân vật cùng nói ra đúng lời và đúng giọng từng người. Chữ Việt che vừa khớp chữ tiếng Anh ở câu thoại, menu, bản đồ, nhiệm vụ. Gặp lỗi thì chụp màn hình để gửi phản hồi, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).'
    en = 'Subtitles are read aloud by the right speaker: a line said by several characters now has each one\'s own words and voice. The English text is covered exactly in dialogue, menus, the map and missions.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1282():
    """30/12/2026 18:44 (Nhi: "đưa lên bản chính"): build 1282 (the page of release 1.0.853) to the customers' TestFlight group.
    Only this build and this group; the App Store version and the texts for Apple's reviewers stay as they are"""
    want = '1282'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: câu thoại tiếng Việt hiện nhanh như trước. Chỗ xóa chữ tiếng Anh trong cảnh tối mịn hơn. Tin nhắn và thẻ trên bản đồ gọn hơn, ít dịch nhầm biển hiệu trong cảnh. Gặp lỗi thì chụp màn hình để gửi phản hồi, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).'
    en = 'Vietnamese lines appear quickly again. Smoother covering of the English text in dark scenes. Tidier phone messages and map cards, and fewer shop signs translated by mistake.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1290():
    """30/12/2026 22:44 and 22:45 (Nhi: "lên app chính", "làm luôn chính đi, k cần thử"): build 1290 (the page of release 1.0.859) to the customers' TestFlight group.
    Only this build and this group; the App Store version and the texts for Apple's reviewers stay as they are"""
    want = '1290'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: chỗ che chữ tiếng Anh trên TV khớp màu với hình game hơn. Mới có mục Chỉnh màu cho TV này trong phần cài đặt TV: bấm chọn ô khớp nhất, hoặc chụp hình TV để app tự tính, có hướng dẫn từng bước. Chuyển tab trong menu game, chữ Việt đổi theo ngay.'
    en = 'The covering of the English text on the TV matches the game better. New in the TV settings: colours for this TV, picked by eye or worked out from a photo of the TV, with a step by step guide. The Vietnamese follows at once when you change tabs in a game menu.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1295():
    """31/12/2026 08:35 (Nhi: "phát hành"): build 1295 (new look, main 45dabd72) to the customers' TestFlight group.
    Only this build and this group; the App Store version and the texts for Apple's reviewers stay as they are"""
    want = '1295'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: đổi giao diện, dễ bấm hơn. Mục Chơi, Kho game, Bạn bè, Cài đặt nằm ở thanh dưới. Trang TV gọn lại, làm từng bước. Khi chưa nối được máy, app nói rõ lý do ngay trên màn hình. Cài đặt cũ của bạn được giữ nguyên.'
    en = 'A new look that is easier to use: Play, Games, Friends and Settings are in the bar at the bottom. The TV page is shorter and goes step by step. When the console cannot be reached, the app says why on the screen. Your settings are kept.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1299():
    """31/12/2026 08:35 (Nhi: "phát hành"): build 1299 (new look with the PlayStation list in the search, main c9134469) to the customers' TestFlight group.
    Only this build and this group; the App Store version and the texts for Apple's reviewers stay as they are"""
    want = '1299'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: đổi giao diện, dễ bấm hơn. Mục Chơi, Kho game, Bạn bè, Cài đặt nằm ở thanh dưới. Trang TV gọn lại, làm từng bước. Kho game tìm được cả game trong danh sách PlayStation. Khi chưa nối được máy, app nói rõ lý do ngay trên màn hình. Cài đặt cũ của bạn được giữ nguyên.'
    en = 'A new look that is easier to use: Play, Games, Friends and Settings are in the bar at the bottom. The TV page is shorter and goes step by step. The game search also covers the PlayStation list. When the console cannot be reached, the app says why on the screen. Your settings are kept.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1313():
    """02/01/2027 10:29 (Nhi: "LEN CHINH DI"): build 1313 (= release 1.0.883) to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1313'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: câu dịch hiện nhanh hơn. App giữ sẵn trong máy chữ menu và các câu thoại sắp tới của game đang chơi, chơi lại không phải tải lại. Câu đọc lệch một chữ vẫn nhận ra ngay.'
    en = 'Translations show faster. The app keeps the menu words and the coming lines of the game being played on the device, so they are not fetched again. A line read one letter wrong is still recognised at once.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1312():
    """01/01/2027 20:26 (Nhi: "sửa ... rồi đưa lên bảng chính luôn"): build 1312 (= release 1.0.881) to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1312'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: che hết chữ gốc ở nhiều kiểu chữ hơn. Câu dịch của shop luôn được ưu tiên, không lấy lại câu cũ máy đã nhớ. Màn đang chơi có ô Tắt tiếng game, nút Báo sai nằm ngay trên câu dịch. Tin nhắn điện thoại trong GTA VI rõ hơn.'
    en = 'The English is fully covered in more kinds of lettering. The reviewed translations always come first. The play screen has a switch for the sound of the game, and a report button on each translated line. Clearer phone messages in GTA VI.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1311():
    """01/01/2027 17:20 (Nhi: "lên bảng chính"): build 1311 (= release 1.0.878: more of the screen translated, in the right place and at the size of the game's letters)
    to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1311'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: dịch được nhiều chữ trên màn hình hơn, nhất là menu GTA VI. Chữ Việt đè đúng chỗ chữ gốc và đúng cỡ chữ của game. Thêm ghi chú và từ điển cho 6 game mới.'
    en = 'More of the words on the screen are translated, above all in the menus of GTA VI. The Vietnamese stands where the English stood, at the size of the game\'s letters. Notes and word lists for six more games.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1310():
    """01/01/2027 07:29 (Nhi: "LÊN BẢNG CHÍNH"): build 1310 (= release 1.0.875: buttons stay uncovered, tabs are wiped clean, TV colours for each colour of ground,
    the hint about "Tắt màn") to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1310'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: trang hướng dẫn phím không còn che hay lem nút bấm. Tab menu đang chọn giữ đúng màu, hết sót chữ Anh. Chỉnh màu chữ trên TV nhớ riêng từng màu nền. Quay lại app giữa lúc chơi sẽ có lời nhắc dùng Tắt màn để vẫn dịch.'
    en = 'Pages with controller buttons: the buttons stay clear and the words beside them are translated. Menu tabs keep their colours, no English left behind. TV colours are kept for each colour of background. A hint shows how to turn the screen off and go on translating.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1305():
    """31/12/2026 19:31 (Nhi: "lên nhốm chính"): build 1305 (= release 1.0.873: long lines stay, menus of every colour, the names of the speakers, key boxes)
    to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1305'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: câu thoại đứng lâu vẫn giữ chữ Việt tới hết câu. Chữ Việt thẳng hàng với tên nhân vật, không đè lên tên. Kéo menu ít mất chữ hơn, menu nhiều màu cũng được dịch. Ô nhập mã Gemini, Groq to hơn.'
    en = 'The Vietnamese stays as long as the line does and stands clear of the name of the speaker. Menus of every colour are translated and keep their words while you scroll. Larger boxes for your own Gemini and Groq keys.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_khach_1304():
    """31/12/2026 10:49 (Nhi: "làm chính cho app đi, k cần làm nhánh riêng"): build 1304 (= release 1.0.872: the page no longer grows with the game sound, goes on
    with the same console when iOS ends it) to the customers' TestFlight group. Only this build and this group; the App Store version stays as it is"""
    want = '1304'
    g = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] == M['testflight']['group']]
    b = call('GET', '/v1/builds', params={'filter[app]': APP, 'filter[version]': want, 'limit': 1})['data'][0]
    if len(g) != 1 or b['attributes']['version'] != want or b['attributes']['processingState'] != 'VALID':
        raise RuntimeError('khong dung nhom hoac ban')
    vi = 'Bản mới: chơi lâu không còn bị tắt ngang vì đầy bộ nhớ. Nếu lỡ bị iPhone đóng giữa lúc chơi, app mở lại là có hình ngay, không mất kết nối với máy PS và tự dịch tiếp.'
    en = 'Long games: the app no longer fills its memory with the sound of the game. If iOS still closes the page while playing, the picture is back at once, the console stays connected and the translation goes on.'
    for loc, t in (('vi', vi), ('en-US', en)):
        try:
            upsert('/v1/builds/%s/betaBuildLocalizations' % b['id'], 'betaBuildLocalizations', 'build', 'builds', b['id'], {'locale': loc, 'whatsNew': t}, match={'locale': loc})
        except Exception as e:
            print('   ghi chu', loc, 'bo qua', e)
    call('POST', '/v1/betaGroups/%s/relationships/builds' % g[0]['id'], {'data': [{'type': 'builds', 'id': b['id']}]})
    try:
        call('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': b['id']}}}}})
    except Exception as e:
        print('   Apple da xem roi, khong can gui lai', e)
    s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
    print('   BAN', want, json.dumps(s))
    do_xem_khach()


def do_xem_nop():
    """reads, changes nothing: the state of the App Store version and the build it holds"""
    for v in call('GET', '/v1/apps/%s/appStoreVersions' % APP, params={'limit': 3})['data']:
        try: b = (call('GET', '/v1/appStoreVersions/%s/build' % v['id']).get('data') or {}).get('attributes', {}).get('version')
        except Exception: b = '?'
        print('   PHIEN BAN', v['attributes']['versionString'], v['attributes'].get('appStoreState'), v['attributes'].get('appVersionState'), 'ban', b)
    for s in call('GET', '/v1/reviewSubmissions', params={'filter[app]': APP, 'limit': 5})['data']:
        print('   NOP', s['attributes'].get('state'), s['attributes'].get('submittedDate'))


def do_xem_nhom():
    """reads, changes nothing, prints no names or addresses: how far the shop's own testers are, and which late builds their groups hold"""
    gs = [g for g in call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data'] if g['attributes']['name'] in ('Nhi thử trước', 'Ban thu rieng')]
    bs = {b['id']: b['attributes']['version'] for b in call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 40})['data']}
    who = {}
    for g in gs:
        a = g['attributes']
        ts = call('GET', '/v1/betaGroups/%s/betaTesters' % g['id'], params={'limit': 20})['data']
        for t in ts:
            who.setdefault((t['attributes'].get('email') or t['id']).lower(), len(who) + 1)
        print('   NHOM', a['name'], 'link cong khai:', a.get('publicLinkEnabled'), 'lap luc', a.get('createdDate'),
              'nguoi:', [('so %d' % who[(t['attributes'].get('email') or t['id']).lower()], t['attributes'].get('state'), t['attributes'].get('inviteType')) for t in ts])
        ids = [b['id'] for b in call('GET', '/v1/betaGroups/%s/relationships/builds' % g['id'], params={'limit': 200})['data']]
        print('   CAC BAN', [bs[i] for i in bs if i in ids])


def do_xem_ban():
    """29/12/2026, this test branch only: reads, changes nothing. Which builds Apple has, their state, and which TestFlight groups see them"""
    gs = call('GET', '/v1/apps/%s/betaGroups' % APP, params={'limit': 50})['data']
    see = {}
    for g in gs:
        a = g['attributes']
        try:
            n = len(call('GET', '/v1/betaGroups/%s/relationships/betaTesters' % g['id'], params={'limit': 200})['data'])
        except Exception:
            n = '?'
        try:
            ids = {b['id'] for b in call('GET', '/v1/betaGroups/%s/relationships/builds' % g['id'], params={'limit': 200})['data']}
        except Exception:
            ids = set()
        see[a['name']] = ids
        print('   NHOM', json.dumps({'ten': a['name'], 'noi bo': a.get('isInternalGroup'), 'thay moi ban': a.get('hasAccessToAllBuilds'), 'so nguoi': n, 'so ban': len(ids)}, ensure_ascii=False))
    for b in call('GET', '/v1/builds', params={'filter[app]': APP, 'sort': '-uploadedDate', 'limit': 8})['data']:
        a = b['attributes']
        try:
            s = call('GET', '/v1/builds/%s/buildBetaDetail' % b['id'])['data']['attributes']
        except Exception:
            s = {}
        print('   BAN', a['version'], a['processingState'], a['uploadedDate'], 'het han' if a.get('expired') else '', 'ma hoa', a.get('usesNonExemptEncryption'), json.dumps(s), 'nhom', [k for k, v in see.items() if b['id'] in v])


ONLY = [a for a in sys.argv[1:] if not a.startswith('--')]
if ONLY:
    for n in ONLY: step(n, globals()[n])
    print('\nLỗi ở:', FAILS if FAILS else 'không có'); sys.exit(0)
step('Danh mục app', do_categories)
step('Tên, phụ đề, chính sách quyền riêng tư', do_info_loc)
step('Độ tuổi', do_age)
step('Phiên bản, bản quyền', do_version)
step('Mô tả, từ khóa', lambda: version_loc())
step('Ảnh màn hình', do_screenshots)
step('Thông tin cho người duyệt', do_review)
step('Giá: miễn phí', do_price)
step('Quốc gia bán', do_availability)
step('Không bán ở Trung Quốc đại lục', do_no_china)
if '--attach-build' in sys.argv:
    step('Gắn bản dựng', do_build)
print('\nLỗi ở:', FAILS if FAILS else 'không có')
