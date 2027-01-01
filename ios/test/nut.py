#!/usr/bin/env python3
"""The customers' iPhone page with the new look (31/12/2026, shop: "kiểm tra kỹ xem các nút có bấm dc k, có hoạt động k, xem có
lỗi thật nào k"): every screen is opened and every button pressed, against a pretend app (the core that finds, pairs, wakes and
connects the console), a pretend profile server and a pretend chat server. For each button: what it must do is looked for
(a screen, a setting that changed and is still there after opening the app again, a command sent), not only that no error came.
   python3 ios/test/nut.py [--browser webkit|chromium] [--shots DIR] ios/web/index.html
Nothing leaves the computer."""
import argparse, asyncio, functools, http.server, json, pathlib, re, sys, threading, time
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('page', nargs='?', default='ios/web/index.html'); ap.add_argument('--browser', default='webkit'); ap.add_argument('--shots'); ap.add_argument('--view', default='390x844'); ap.add_argument('--only'); ap.add_argument('--kind', default='iphone')
O = ap.parse_args(); PAGE = pathlib.Path(O.page).resolve(); W, HT = map(int, O.view.split('x'))
AND = O.kind == 'android'   # the Android page (phone/newui.py): python3 ios/test/nut.py --kind android --browser chromium phone/src/main/assets/app.html
ACC = 'QUJDREVGR0g='
HOST = {'id': 'AABBCCDDEEFF', 'name': 'PS5 phòng khách', 'ps5': True, 'addr': '192.168.1.20', 'regist_key': 'MTIzNGFiY2QAAAAAAAAAAA==', 'morning': 'AAAAAAAAAAAAAAAAAAAAAA==', 'mac': 'aabbccddeeff'}
INIT = """(function(){ if(!sessionStorage.getItem('seed')){ sessionStorage.setItem('seed','1'); var s=%s; for(var k in s) localStorage.setItem(k,JSON.stringify(s[k])); }
window.HSIOS={port:%d,token:'x',ver:'1.0.900 (1300)',ocr:1,pad:%d,kk:'i.1.x',run:{n:1,again:0,webKills:0,closed:-1,mem:900,memWarns:0}}; window.__nat=[]; window.__say=[]; window.__open=[];
window.open=function(u){ __open.push(String(u)); return null; };
try{ var ss=window.speechSynthesis; if(ss){ var sp=ss.speak.bind(ss); ss.speak=function(u){ __say.push(u.text); }; } }catch(e){}
window.webkit={messageHandlers:{hs:{postMessage:function(m){ var c=String(m.cmd||''); __nat.push(c.slice(0,200)); var r={ok:true};
 if(c==='ocr'||m.cmd==='ocr'){ var d=window.hsApi&&hsApi.S.demo, t=d?d.line().en:'', n=t.length, w=n*0.0165, x=0.5-w/2; setTimeout(function(){ window.hsOcrNat(m.id,{ok:true,ms:1,lines:t?[{t:t,c:1,tl:[x,.3],tr:[x+w,.3],bl:[x,.62],br:[x+w,.62],w:t.split(' ').reduce(function(a,q){ var i=a.i; a.o.push([i,i+q.length,x+w*i/n,x+w*(i+q.length)/n]); a.i+=q.length+1; return a; },{i:0,o:[]}).o}]:[]}); },5); return; }
 if(c==='psnLogin'||c.indexOf('psnCode:')===0) r={ok:true,account:'%s',onlineId:'NguoiThu',refresh:'r',token:'t',exp:Date.now()+3e6};
 if(c.indexOf('psnRefresh')===0) r={ok:true,token:'t',refresh:'r',exp:Date.now()+3e6};
 if(c.indexOf('http:')===0){ var q=JSON.parse(c.slice(5)); r={ok:true,status:200,b64:btoa(unescape(encodeURIComponent(/translate/.test(q.url)?JSON.stringify([[['Đây là câu dịch thử',null]]]):'{}')))}; }
 if(c.indexOf('trans:')===0){ var a=JSON.parse(c.slice(6)); if(a.op==='prepare') window.__apple='installed'; r={ok:true,st:window.__apple||'supported',t:(a.t||[]).map(function(x){ return 'Apple '+x; })}; }
 setTimeout(function(){ window.hsNat&&hsNat(m.id,r); },8); }}}}; })();"""

if AND: INIT = """(function(){ if(!sessionStorage.getItem('seed')){ sessionStorage.setItem('seed','1'); var s=%s; for(var k in s) localStorage.setItem(k,JSON.stringify(s[k])); }
window.__nat=[]; window.__say=[]; window.__open=[]; window.open=function(u){ __open.push(String(u)); return null; }; var port=%d, pad=%d, acc='%s';
var n={ready:0,stopCapture:function(){ __nat.push('stopCapture'); },startCapture:function(){ __nat.push('startCapture'); },voices:function(){ return JSON.stringify([{id:'vi-1',name:'Giọng Việt',lang:'vi-VN'}]); },speak:function(t){ __say.push(t); },voiceClip:0,stopSpeak:0,sub:0,place:0,zones:0,full:0,screenFull:0,state:0,
 openUrl:function(u){ __open.push(u); },version:function(){ return '1.0.900'; },endInfo:function(){ return ''; },store:function(){ return window.__store||''; },gplay:function(){ return window.__gplay||''; },gbuy:function(i){ __nat.push('gbuy '+i); },gpending:0,gconsume:0,updState:function(){ return ''; },dark:function(on){ __nat.push('dark '+on); },netLock:0,awake:0,rp:function(){ return JSON.stringify({port:port,token:'x'}); },join:0,
 nat:function(c,id){ __nat.push(String(c).slice(0,200)); var r={ok:true}; if(c==='psnLogin'||c.indexOf('psnCode:')===0) r={ok:true,account:acc,onlineId:'NguoiThu',refresh:'r',token:'t',exp:Date.now()+3e6}; if(c.indexOf('lg:')===0) r={ok:true,installed:false}; setTimeout(function(){ window.hsNat&&hsNat(id,JSON.stringify(r)); },8); }};
Object.keys(n).forEach(function(k){ if(!n[k]) n[k]=function(){ return ''; }; }); window.HSPhone=n; })();"""


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(PAGE.parent))); threading.Thread(target=srv.serve_forever, daemon=True).start()
PORT = srv.server_port


def profile():
    T = [{'id': 'tanbinh', 'name': 'Tân binh', 'r': 1, 'how': 'Có hồ sơ Hóng Sub', 'own': 1, 'have': 0, 'need': 0, 'g': 'Thâm niên và hồ sơ'}, {'id': 'cham', 'name': 'Chăm chỉ', 'r': 2, 'how': 'Điểm danh 7 ngày liền', 'own': 1, 'have': 7, 'need': 7, 'g': 'Điểm danh'}, {'id': 'cu', 'name': 'Cú đêm', 'r': 3, 'how': 'Chơi 50 giờ', 'own': 0, 'have': 36, 'need': 50, 'g': 'Giờ chơi'}]
    q = lambda k, n, **o: {'k': k, 'name': n, 'xu': 5, 'need': 1, 'have': 0, 'unit': '', 'done': 0, 'paid': 0, **o}
    qs = {'list': [q('ck', 'Điểm danh hôm nay'), q('play', 'Chơi 30 phút', need=30, have=12, unit='phút'), q('vote', 'Bình chọn 1 game', done=1, have=1)], 'all': {'done': 0, 'paid': 0, 'xu': 10}, 'ends': int(time.time() * 1000) + 86400000 * 2}
    return {'ok': True, 'name': 'Người Thử', 'av': 'pad', 'title': 'tanbinh', 'xu': 240, 'xuAll': 340, 'lv': 4, 'lvFrom': 300, 'lvTo': 400, 'streak': 4, 'streakMax': 9, 'ck': 0, 'nck': 12, 'ckXu': 10, 'ck7': 50, 'ckBase': 10,
            'hours': 36.5, 'games': 5, 'top': [{'g': 'Grand Theft Auto VI', 'h': 20}], 'bad': 3, 'since': 1796622083000, 'avs': ['pad'], 'log': [{'t': int(time.time() * 1000), 'amt': 10, 'why': 'Điểm danh'}], 'rules': {}, 'shop': [], 'pid': 'ab12cd34ef', 'titles': T,
            'ref': {'code': 'NHI123', 'give': 50, 'get': 100, 'need': 120, 'cap': 20, 'n': 2, 'pend': 1, 'can': 1}, 'vote': {'games': [{'id': 'g1', 'name': 'Elden Ring', 'n': 40}, {'id': 'g2', 'name': 'Bloodborne', 'n': 22}], 'free': 1, 'cost': 5, 'paidLeft': 3},
            'covers': [{'id': 'hoanghon', 'name': 'Hoàng hôn', 'own': 1}, {'id': 'bien', 'name': 'Biển đêm', 'own': 1}], 'cover': 'hoanghon', 'fav': [{'g': 'Grand Theft Auto VI', 'h': 20}], 'played': ['Grand Theft Auto VI', '007 First Light'], 'quest': qs, 'questW': {**qs}, 'questM': {**qs},
            'gift': {'ok': 1, 'left': 50, 'amts': [5, 10, 20]}, 'frames': [{'id': 'dong', 'name': 'Đồng', 'own': 1}], 'fr': '', 'cons': 'ps5', 'bio': ''}


class World:
    """the pretend outside: what was asked of it"""
    def __init__(s): s.core, s.me, s.chat, s.kho, s.M, s.host_up, s.errs, s.other = [], [], [], [], profile(), 'standby', [], []; s.tvs = 1; s.seen = 0; s.onstream = None; s.ps = 1; s.nps = 0; s.vip = []; s.paid = 0; s.F = {'t': 'state', 'me': 'ab12cd34ef', 'max': 500, 'blocked': [], 'reqOut': [], 'reqIn': [{'pid': 'c' * 10, 'name': 'Khoa', 'av': 'cat'}], 'friends': [{'pid': 'a' * 10, 'name': 'Tuấn', 'av': 'bolt', 'on': 1, 'un': 2, 'last': {'id': 5, 'mine': 0, 'x': 'Tối nay chơi không?', 'at': int(time.time() * 1000) - 600000}}, {'pid': 'b' * 10, 'name': 'Minh', 'av': 'gem', 'on': 0, 'un': 0, 'last': {'id': 3, 'mine': 1, 'x': 'Qua màn đó chưa?', 'at': int(time.time() * 1000) - 9000000}}]}

    async def route(s, r):
        u, m = r.request.url, r.request.method
        if u.startswith(('http://127.0.0.1:%d/' % PORT, 'data:', 'blob:')): return await r.continue_()
        H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
        if m == 'OPTIONS': return await r.fulfill(status=204, headers=H)
        if 'ps-games' in u: s.nps += 1; return await (r.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps({'games': [['Stray', 3, ''], ['Stray Gods: The Roleplaying Musical', 3, ''], ['Red Dead Redemption 2', 1, ''], ['Red Dead Redemption', 1, ''], ['Returnal', 2, '']] + [['Strayed Test %d' % i, 2, ''] for i in range(30)]})) if s.ps else r.abort())
        g = re.match(r'https://honggame\.store/wp-json/hgs-sub/v1/(vip|sw)/([a-z]+)', u)
        if g:
            k = g.group(1) + '/' + g.group(2); b = json.loads(r.request.post_data or '{}') if m == 'POST' else {}; s.vip.append((k, b)); o = {'ok': True}
            if k == 'vip/plans': o = {'ok': True, 'buy': True, 'trial': True, 'plans': [{'id': 0, 'name': 'VIP 1 năm', 'days': 365, 'amount': 850000, 'price': '850.000đ', 'perks': ['Thư viện Việt hóa: mọi game']}], 'sw': {'amount': 450000, 'days': 365}, 'combo': [{'id': 'cb365', 'days': 365, 'amount': 1200000, 'was': 1300000, 'vip': 'VIP 1 năm'}]}
            elif k == 'vip/khofree': o = {'ok': True, 'games': ['007 First Light', 'Mortal Shell II']}
            elif k == 'vip/buy': o = {'ok': True, 'id': 7, 'token': 'tk', 'plan': 'VIP 1 năm', 'amount': 850000, 'bank': 'Ngân hàng thử', 'acc': '000', 'name': 'NGUOI THU', 'pay': 'HSVTHU', 'qr': 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22240%22 height=%22240%22/%3E'}
            elif k == 'vip/order': o = {'ok': True, 'status': 'done', 'code': 'HSV-THU1-THU2', 'until': int(time.time()) + 365 * 86400} if s.paid else {'ok': True, 'status': 'wait'}
            elif k == 'vip/check': o = {'ok': True, 'on': True, 'code': b.get('code'), 'until': int(time.time()) + 365 * 86400, 'tier': 'VIP'} if b.get('code') == 'HSV-THU1-THU2' else None
            elif k == 'sw/check': o = {'ok': True, 'on': bool(b.get('code')), 'code': b.get('code'), 'until': int(time.time()) + 365 * 86400}
            if o is None: return await r.fulfill(status=403, content_type='application/json', headers=H, body='{"code":"vip_bad","message":"Mã không đúng."}')
            return await r.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps(o))
        g = re.match(r'https://honggame\.store/wp-json/hgs-sub/v1/me(/[a-z]+)?', u)
        if g:
            p = g.group(1) or ''; b = json.loads(r.request.post_data or '{}'); s.me.append((p, b)); M = s.M; o = M
            if p == '/checkin': M.update(ck=1, streak=5, xu=M['xu'] + 10, xuAll=M['xuAll'] + 10); o = {**M, 'got': 10}
            elif p == '/chat': o = {'ok': 1, 't': 'x', 'ws': 'wss://chat.test/ws', 'pid': M['pid']}
            elif p == '/top': o = {'ok': 1, 'kind': b.get('kind'), 'unit': 'min', 'rows': [{'rk': 1, 'name': 'Tuấn', 'v': 300, 'pid': 'a' * 10, 'av': 'bolt', 'tt': 'Tân binh', 'r': 1}, {'rk': 2, 'name': 'Người Thử', 'me': 1, 'v': 200, 'av': 'pad', 'tt': 'Tân binh', 'r': 1}], 'me': {'rk': 2, 'v': 200}, 'ends': int(time.time() * 1000) + 3e8}
            elif p == '/myrk': o = {'ok': 1, 'rows': [{'g': 'Grand Theft Auto VI', 'rk': 3, 'n': 40, 'v': 600}]}
            elif p == '/gimg': o = {'ok': 1, 'm': {}}
            elif p == '/sugg': o = {'ok': 1, 'rows': [{'pid': 'd' * 10, 'name': 'Phúc', 'av': 'star', 'lv': 3, 'tt': 'Tân binh', 'r': 1, 'why': 'Cũng chơi GTA VI'}, {'pid': 'e' * 10, 'name': 'Lan', 'av': 'moon', 'lv': 2, 'tt': 'Tân binh', 'r': 1, 'why': 'Mới chơi gần đây'}]}
            elif p == '/pub': o = {'ok': 1, 'pid': b.get('pid'), 'name': 'Tuấn', 'av': 'bolt', 'lv': 5, 'tt': 'Tân binh', 'r': 1, 'since': 1796622083000, 'hours': 12, 'week': 60, 'streakMax': 5, 'games': 3, 'top': [], 'titles': [], 'nTitles': 20, 'canRep': 1}
            elif p == '/vote': M['vote']['free'] = 0
            elif p in ('/save', '/info'): M.update({k: v for k, v in b.items() if k in ('name', 'av', 'title', 'bio', 'cons', 'cover', 'fav') and not (k == 'fav')})
            elif p == '/quest': M['quest']['list'][2]['paid'] = 1; o = {**M, 'got': 5}
            elif p == '/gift': M['xu'] -= b['amt']
            elif p == '/bad': o = {'ok': 1, 'xu': 20}
            elif p == '/del': o = {'ok': 1}
            return await r.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps(o))
        if u.endswith('/report') or '/report?' in u: s.other.append(('report', r.request.post_data or '')); return await r.fulfill(status=200, content_type='application/json', headers=H, body='{"ok":true}')
        s.other.append((m, u[:160]))
        if re.search(r'image\.api\.playstation|steamstatic|/img', u): return await r.fulfill(status=200, content_type='image/svg+xml', headers=H, body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="#3a6"/></svg>')
        await r.abort()

    def ws_core(s, ws):
        def snd(o, t=0): ws.send(bytes([t, 0, 0, 0, 0]) + json.dumps(o).encode())
        def on(m):
            m = m if isinstance(m, str) else m.decode('utf8', 'replace'); c = m.split(' ')[0]; s.core.append(m[:200]); s.wsc = ws
            s.snd = snd
            if c == 'discover':
                st = {'ready': '200 Ok', 'standby': '620 Server Standby'}.get(s.host_up)
                snd({'ev': 'discover', 'list': [{'addr': HOST['addr'], 'text': 'HTTP/1.1 %s\nhost-id:%s\nhost-type:PS5\nhost-name:%s\n' % (st, HOST['id'], HOST['name'])}] if st else []})
            elif c == 'wake': s.host_up = 'ready'; snd({'ev': 'wake', 'ok': True})
            elif c == 'regist': snd({'ev': 'regist', 'ok': m.split(' ')[-1] == '12345678', 'err': 'failed', 'nickname': HOST['name'], 'regist_key': HOST['regist_key'], 'morning': HOST['morning'], 'mac': HOST['mac']})
            elif c == 'psnlist': snd({'ev': 'psnlist', 'ok': True, 'list': [{'duid': 'dd', 'name': 'PS5 ở nhà', 'ps5': True, 'remote': True}]})
            elif c == 'ping': snd({'ev': 'pong'})
            elif c == 'stream' and s.onstream: [snd(e) for e in s.onstream]
            elif c == 'tvfind': snd({'ev': 'tvfind', 'list': [] if not s.tvs else [{'addr': '192.168.1.30', 'text': json.dumps({'app': 'hongsubtv', 'name': 'Sony BRAVIA', 'code': 'ABC123', 'ver': '1.0.0'})}]})
            elif c == 'tvpost': snd({'ev': 'tvpost', 'id': m.split(' ')[1], 'status': 200, 'body': json.dumps({'ok': True, 'app': 'hongsubtv', 'code': 'ABC123', 'name': 'Sony BRAVIA'})})
            elif c == 'lanon': snd({'ev': 'lan', 'port': 8123, 'ips': '192.168.1.5'})
            elif c == 'lanfind': snd({'ev': 'lanfind', 'list': []})
            elif c == 'lanseen': snd({'ev': 'lanseen', 'id': m.split(' ')[1].strip().upper(), 'ago': 900 if s.seen else -1})
        ws.on_message(on)

    def ws_chat(s, ws):
        def snd(o): ws.send(json.dumps(o))
        def on(m):
            if m == 'ping': return ws.send('pong')
            d = json.loads(m); s.chat.append(d); t = d['t']; F = s.F
            if t == 'online': snd({'t': 'online', 'n': 12, 'pids': ['a' * 10, 'd' * 10], 'list': [{'pid': 'd' * 10, 'name': 'Phúc', 'av': 'star'}]})
            elif t == 'hist': snd({'t': 'hist', 'pid': d['pid'], 'ms': [{'id': 4, 'f': 'ab12cd34ef', 't': d['pid'], 'x': 'Alo', 'at': int(time.time() * 1000) - 700000}, {'id': 5, 'f': d['pid'], 't': 'ab12cd34ef', 'x': 'Tối nay chơi không?', 'at': int(time.time() * 1000) - 600000}], 'more': 0})
            elif t == 'msg': snd({'t': 'msg', 'c': d['c'], 'm': {'id': 9, 'f': 'ab12cd34ef', 't': d['to'], 'x': d['x'], 'at': int(time.time() * 1000)}})
            elif t == 'rinfo': snd({'t': 'rinfo', 'n': 7})
            elif t == 'rjoin': snd({'t': 'room', 'ms': [{'id': 1, 'f': 'a' * 10, 'x': 'Chào cả nhà', 'at': int(time.time() * 1000) - 60000}], 'us': {'a' * 10: {'name': 'Tuấn', 'av': 'bolt'}}, 'n': 7})
            elif t == 'rmsg': snd({'t': 'rmsg', 'c': d['c'], 'm': {'id': 2, 'f': 'ab12cd34ef', 'x': d['x'], 'at': int(time.time() * 1000)}, 'u': {'name': 'Người Thử', 'av': 'pad'}})
            elif t == 'acc': F['friends'].append({**F['reqIn'].pop(0), 'on': 0, 'un': 0}); snd(F)
            elif t in ('del', 'block'): F['friends'] = [x for x in F['friends'] if x['pid'] != d['pid']]; snd(F)
            elif t == 'req': F['reqOut'].append({'pid': d['to'], 'name': 'Phúc', 'av': 'star'}); snd(F)
        ws.on_message(on); snd(s.F)


async def start(b, seed, pad=0, view=None, w=None):
    w = w or World(); cx = await b.new_context(viewport={'width': (view or (W, HT))[0], 'height': (view or (W, HT))[1]}, device_scale_factor=2, has_touch=True); pg = await cx.new_page(); w.pg = pg
    pg.on('pageerror', lambda e: w.errs.append(str(e)[:260]) if 'ResizeObserver loop' not in str(e) else None); pg.on('console', lambda m: w.errs.append('console: ' + m.text[:260]) if m.type == 'error' and re.search(r"Can't find|not defined|TypeError|ReferenceError|not a function|Cannot (read|set)|SyntaxError|Uncaught", m.text) else None)
    await cx.route('**/*', w.route); await cx.route_web_socket(re.compile(r'ws://127\.0\.0\.1'), w.ws_core); await cx.route_web_socket(re.compile(r'wss://chat\.test'), w.ws_chat); await cx.route_web_socket(re.compile(r'wss://(?!chat\.test)'), lambda ws: None)
    await pg.add_init_script(INIT % (json.dumps(seed), PORT, pad, ACC)); await pg.goto('http://127.0.0.1:%d/%s?hstest' % (PORT, PAGE.name)); await pg.wait_for_timeout(2600)
    return w, pg


L = 'hongsub.v1.'
KNOWN = {L + 'psm': {'account': ACC, 'onlineId': 'NguoiThu', 'psn': {'refresh': 'r', 'token': 't', 'exp': 4102444800000}, 'hosts': {HOST['id']: HOST}}, L + 'psWake': False, L + 'psAuto': False, L + 'regionSet': True}
if AND: NOVIP = dict(KNOWN); KNOWN = {**KNOWN, L + 'vip': {'code': 'HSV-THU1-THU2', 'ok': True, 'until': 4102444800000, 'err': ''}, L + 'sw': {'ok': True, 'code': 'HSP-THU', 'until': 0, 'trial': 0, 'old': 0}, L + 'swplan': {'amount': 450000, 'days': 365}, L + 'keys': ['AIzaSyTESTTESTTESTTESTTESTTESTTEST00009'], L + 'hsSpeak': False}
TV = {**KNOWN, L + 'tvip': '192.168.1.30', L + 'tvtype': 'android'}
bad, good = [], [0]


def ok(c, what, w=None):
    if c: good[0] += 1
    else: bad.append(what); print('  HỎNG  ' + what, flush=True)


async def go(pg, x): await pg.evaluate('x=>hsN1.go(x)', x); await pg.wait_for_timeout(350)
async def cur(pg): return await pg.evaluate('hsN1.cur()')
async def ls(pg, k): return await pg.evaluate("k=>{ try{ return JSON.parse(localStorage.getItem('%s'+k)); }catch(e){ return null; } }" % L, k)


async def tap(pg, sel, what, w, nth=0, wait=350):
    """a real press: the button must be on the screen, not covered, and take the touch"""
    q = pg.locator(sel).filter(visible=True)
    if AND: await pg.evaluate("(function(){ var e=document.getElementById('n1Toast'); if(e&&/Gemini|bộ đọc/.test(e.textContent)) e.remove(); })()")   # the reader is not on this computer (it comes from the internet)
    try: await q.nth(nth).click(timeout=2500); await pg.wait_for_timeout(wait); return True
    except Exception as e: ok(False, 'không bấm được: %s (%s) %s' % (what, sel, ' '.join(re.findall(r'(?:intercepts|not visible|not stable|outside|<[^>]{0,120}> [^\n]*intercepts)[^\n]*', str(e))[:1]) or str(e).split('\n')[0][:90])); O.shots and await pg.screenshot(path=O.shots+'/loi.png'); open('/tmp/nut_loi.txt','w').write(str(e)); return False


async def shot(pg, n):
    if O.shots: await pg.screenshot(path='%s/%s.png' % (O.shots, n))

BASIC = (['vip', 'chiase'] if AND else []) + ['noi', 'home', 'kho', 'ban', 'set', 'hoso', 'phude', 'vung', 'menu', 'giong', 'ma', 'gamenay', 'nangcao'] + ([] if AND else ['goi']) + ['may', 'xa', 'tv', 'hotro']
COVER = """()=>{ var P=document.querySelector('.n1-pg.on'), out=[], W=innerWidth; if(!P) return ['không có trang']; if(P.scrollWidth>P.clientWidth+1) out.push('trang rộng hơn màn hình '+P.scrollWidth+'>'+P.clientWidth);
 P.querySelectorAll('button,select,input,textarea,summary,a').forEach(function(b){ if(b.type==='checkbox'&&!b.offsetParent) return; var dt=b.tagName==='SUMMARY'?b.parentNode.parentNode.closest('details:not([open])'):b.closest('details:not([open])'); if(dt||b.type==='range'||b.classList.contains('dk-link')) return; var r=b.getBoundingClientRect(); if(!r.width||!r.height||getComputedStyle(b).visibility==='hidden') return; b.scrollIntoView({block:'center'}); r=b.getBoundingClientRect(); var n=(b.textContent||b.getAttribute('aria-label')||b.placeholder||b.tagName).trim().slice(0,32);
  var x=r.left+r.width/2, y=r.top+r.height/2; if(b.closest('.me-sugs,.me-tabs,.n1-ch')&&x>W) return; if(r.right>W+1||r.left<-1) out.push('ra ngoài màn: '+n); var e=document.elementFromPoint(x,y); if(e&&!b.contains(e)&&!e.contains(b)) out.push('bị che: '+n+' bởi '+(e.id||e.className||e.tagName)); if(r.height<30&&b.tagName!=='SUMMARY'&&b.type!=='checkbox') out.push('nhỏ quá '+Math.round(r.height)+': '+n); }); P.scrollTop=0; return out; }"""


async def t_layout(b):
    for name, v, pad in (('SE', (320, 568), 0), ('nhỏ', (375, 667), 0), ('thường', (390, 844), 0), ('Max', (430, 932), 0), ('ngang', (844, 390), 0), ('iPad', (820, 1180), 1), ('iPad ngang', (1180, 820), 1)):
        w, pg = await start(b, TV, pad, v)
        for x in BASIC + ['s:' + k for k in ('tong', 'xu', 'ti', 'rk', 'vote', 'ref')]:
            if x[:2] == 's:': await go(pg, 'hoso'); await pg.evaluate("s=>document.querySelector('[data-k=sec][data-s='+s+']').click()", x[2:]); await pg.wait_for_timeout(500)
            else: await go(pg, x); await pg.wait_for_timeout(300)
            if x == 'tv': await pg.evaluate("document.getElementById('knTvMore').open=true"); await pg.wait_for_timeout(200)
            r = await pg.evaluate(COVER); ok(not r, '%s, trang %s: %s' % (name, x, '; '.join(r[:5])))
        ok(not w.errs, '%s: lỗi mã %s' % (name, w.errs[:3])); await pg.context.close()


async def t_first(b):
    w = World(); w.tvs = 0; w, pg = await start(b, {}, w=w); w.host_up = 'ready'
    ok(await pg.evaluate("document.querySelector('#n-home .n1-ans b').textContent") == 'Nối máy đã!', 'lần đầu: màn chính phải là Nối máy đã')
    await tap(pg, '#n-home .n1-ans', 'Nối máy đã', w); ok(await cur(pg) == 'dangnhap', 'Nối máy đã -> đăng nhập')
    await tap(pg, '#n-dangnhap [data-go=safari]', 'Mở bằng Safari', w); ok(await cur(pg) == 'safari', 'mở trang Safari')
    await tap(pg, '#n-safari [data-k=sfOpen]', 'Mở trang Sony', w); ok(any(c == 'psnBrowser' for c in await pg.evaluate('__nat')), 'Mở trang Sony bằng Safari: không gọi Safari')
    await tap(pg, '#n-safari [data-k=back]', 'Quay lại', w); ok(await cur(pg) == 'dangnhap', 'Quay lại từ Safari')
    await tap(pg, '#n-dangnhap .n1-ans', 'Là mình đây', w, wait=2600); ok(await cur(pg) == 'noimay', 'đăng nhập xong -> nối máy, đang ở ' + str(await cur(pg)))
    ok('PS5 phòng khách' in await pg.evaluate("document.getElementById('n-noimay').textContent"), 'tìm thấy PS5')
    await pg.fill('#nPin', '1111 1111'); await tap(pg, '#n-noimay [data-k=pair]', 'Nối máy này', w, wait=900); ok(await pg.locator('#n-noimay .n1-nt.err').count() > 0, 'mã sai phải có lời báo')
    await pg.fill('#nPin', '12345678'); await tap(pg, '#n-noimay [data-k=pair]', 'Nối máy này', w, wait=1500); ok(await cur(pg) == 'tv', 'ghép xong -> trang TV, đang ở ' + str(await cur(pg)))
    await tap(pg, '#n-tv [data-k=tvno]', 'Để sau', w); ok(await cur(pg) == 'home', 'Để sau -> màn chính')
    ok('Chơi luôn' in await pg.evaluate("document.getElementById('n-home').textContent"), 'nối xong: Chơi luôn')
    ok(not await pg.evaluate("document.getElementById('hsFsLive').checked"), 'máy mới: dịch menu tắt sẵn'); ok(not w.errs, 'lần đầu: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_play(b):
    w, pg = await start(b, KNOWN)
    ok('đang nghỉ' in (await pg.evaluate("document.getElementById('n-home').textContent")), 'máy nghỉ: màn chính nói máy đang nghỉ')
    await tap(pg, '#n-home .n1-ans', 'Chơi luôn', w, wait=1200)
    for i in range(24):
        if any(c.startswith('stream ') for c in w.core): break
        await pg.wait_for_timeout(500)
    ok(any(c.startswith('wake ') for c in w.core), 'Chơi luôn với máy nghỉ: không đánh thức'); ok(any(c.startswith('stream 192.168.1.20') for c in w.core), 'Chơi luôn: không nối với máy; ' + str(w.core[-4:]))
    await pg.evaluate("()=>{ var P=hsN.PS; if(P.cvs){ P.cvs.width=1280; P.cvs.height=720; var c=P.cvs.getContext('2d'); if(c){ c.fillStyle='#234'; c.fillRect(0,0,1280,720); } } P.frames=5; }"); await pg.wait_for_timeout(1500)
    ok(await pg.evaluate("!!hsApi.S.stream"), 'có hình -> màn đang chơi'); await shot(pg, 'p_live')
    if await pg.evaluate("!!hsApi.S.stream"):
        for want in (True, False): await tap(pg, '#nTl [data-p=mute]', 'Tắt tiếng game', w); ok((await ls(pg, 'gameMute')) is want and (await pg.locator('#nTl [data-p=mute]').get_attribute('aria-pressed')) == str(want).lower(), 'Tắt tiếng game: phải là %s' % want)
        await pg.evaluate("()=>{ hsApi.S.hist=[{en:'We can rest here until morning.',vi:'Mình nghỉ ở đây tới sáng được.'},{en:'The bridge is closed tonight.',vi:'Cây cầu tối nay đóng rồi.'}]; var v=document.getElementById('hsVi'); document.getElementById('hsEn').textContent='We can rest here until morning.'; v.classList.remove('placeholder'); v.textContent='Mình nghỉ ở đây tới sáng được.'; }"); await pg.wait_for_timeout(3000); await shot(pg, 'p_line')
        for sel, t in (('#nBad', 'nghỉ ở đây'), ('#nPre [data-p=badp]', 'tối nay đóng')):
            if not await pg.locator(sel).is_visible(): ok(sel != '#nBad', 'cờ báo sai không hiện trên câu dịch'); continue
            await tap(pg, sel, 'cờ báo sai', w); ok(await pg.locator('#meBadDlg').is_visible() and t in await pg.evaluate("document.getElementById('meBadVi').textContent"), 'cờ báo sai %s: không đúng câu' % sel); await tap(pg, '#meBadNo', 'Hủy', w)
        await tap(pg, '#nTl [data-p=pad]', 'Tay cầm', w, wait=700); ok(await pg.evaluate("hsN.vp().on"), 'Tay cầm: không hiện'); await shot(pg, 'p_pad')
        n = len(w.core); x = pg.locator('#hsVpad [data-k]').filter(visible=True)
        if await x.count():
            k = pg.locator('#hsVpad [data-k=x], #hsVpad [data-k=cross], #hsVpad [data-k=a]').first
            await (k if await k.count() else x.first).dispatch_event('pointerdown', {'pointerId': 1, 'bubbles': True, 'isPrimary': True}); await pg.wait_for_timeout(200)
            ok(any(c.startswith('c ') for c in w.core[n:]), 'Tay cầm: bấm nút không gửi tới máy ' + str(w.core[n:][:3]))
        await tap(pg, '#nHide', 'Ẩn tay cầm', w); ok(not await pg.evaluate("hsN.vp().on"), 'Ẩn tay cầm: vẫn còn')
        await tap(pg, '#nStop', 'Dừng dịch', w, wait=900); ok(not await pg.evaluate("!!hsApi.S.stream"), 'Dừng dịch: vẫn còn hình'); ok('q' in [c.strip() for c in w.core], 'Dừng dịch: không ngắt máy')
        ok(await cur(pg) == 'home', 'Dừng dịch -> màn chính')
    ok(not w.errs, 'chơi thật: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_nhac(b):
    """back from another app in a game: the iPhone says what goes on translating (Tắt màn); three times at most, ten minutes apart, never once that button was used"""
    w, pg = await start(b, KNOWN); await pg.evaluate("()=>{ var n=Date.now; window.__sh=0; Date.now=function(){ return n()+window.__sh; }; window.__hid=false; Object.defineProperty(document,'hidden',{configurable:true,get:function(){ return window.__hid; }}); window.__out=function(s){ __hid=true; document.dispatchEvent(new Event('visibilitychange')); __sh+=s*1000; __hid=false; document.dispatchEvent(new Event('visibilitychange')); }; }")
    tip = lambda: pg.locator('#n1Tip').count()
    async def out(s): await pg.evaluate('s=>__out(s)', s); await pg.wait_for_timeout(1500)
    await out(30); ok(await tip() == 0, 'nhắc Tắt màn: hiện khi chưa chơi')
    await tap(pg, '#n-home .n1-ans', 'Chơi luôn', w, wait=1200)
    for _ in range(24):
        if any(c.startswith('stream ') for c in w.core): break
        await pg.wait_for_timeout(500)
    live = """()=>{ var P=hsN.PS; if(P.cvs){ P.cvs.width=1280; P.cvs.height=720; var c=P.cvs.getContext('2d'); if(c){ c.fillStyle='#234'; c.fillRect(0,0,1280,720); } } P.frames=5; P.retrying=true; }"""
    await pg.evaluate(live); await pg.wait_for_timeout(1500); ok(await pg.evaluate("!!hsApi.S.stream"), 'nhắc Tắt màn: không có hình để thử')
    if not await pg.evaluate("hsApi.S.running"): await tap(pg, '#nStop', 'Bắt đầu dịch', w, wait=900)
    ok(await pg.evaluate("hsApi.S.running"), 'nhắc Tắt màn: chưa dịch để thử')
    await out(2); ok(await tip() == 0, 'nhắc Tắt màn: hiện khi mới rời app 2 giây')
    await out(30)
    if AND: ok(await tip() == 0, 'nhắc Tắt màn: chỉ có trên iPhone'); await pg.context.close(); return
    ok(await tip() == 1, 'nhắc Tắt màn: không hiện khi quay lại'); await shot(pg, 'nhac'); await tap(pg, '#n1Tip [data-p=ok]', 'Đã hiểu', w); ok(await tip() == 0, 'nhắc Tắt màn: Đã hiểu không đóng')
    await out(30); ok(await tip() == 0, 'nhắc Tắt màn: hiện lại ngay trong 10 phút'); await out(700); ok(await tip() == 1, 'nhắc Tắt màn: 10 phút sau không hiện lại')
    await tap(pg, '#n1Tip [data-p=off]', 'Tắt màn trong lời nhắc', w, wait=700); ok(await pg.locator('#hsDark').is_visible() and await tip() == 0, 'nhắc Tắt màn: nút Tắt màn không tối'); ok(await pg.evaluate("hsApi.S.running"), 'nhắc Tắt màn: tối màn là ngừng dịch')
    await pg.touchscreen.tap(195, 300); await pg.wait_for_timeout(150); await pg.touchscreen.tap(195, 300); await pg.wait_for_timeout(600); await out(700); ok(await tip() == 0, 'nhắc Tắt màn: đã biết nút rồi còn nhắc')
    await pg.evaluate("localStorage.setItem('%stipOff',JSON.stringify({n:3,t:0}))" % L); await out(700); ok(await tip() == 0, 'nhắc Tắt màn: quá 3 lần'); ok(not w.errs, 'nhắc Tắt màn: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_loi(b):
    """31/12/2026: what the screen says when the console refuses, closes or drops: words of this look, in sight, and the way out works"""
    N = "(document.querySelector('#n-home .n1-er')||{}).textContent||''"; TO = "(document.getElementById('n1Toast')||{}).textContent||''"
    QUIT = {'ev': 'quit', 'reason': 4, 'text': 'x', 'str': ''}; END = {'ev': 'closed', 'code': 0}
    for name, evs, want, rep in (('đóng khi chưa có hình', [{'ev': 'closed', 'code': 1, 'err': 'x'}], 'bấm Chơi luôn', 0),
            ('tắt Chơi từ xa', [{'ev': 'log', 'msg': 'Application Reason: 0x80108b12'}, QUIT, END], 'bấm Chơi luôn', 0),
            ('máy bỏ ghép', [{'ev': 'log', 'msg': 'Application Reason: 0x80108b09'}, QUIT, END], 'Cần ghép lại', 1)):
        w = World(); w.host_up = 'ready'; w.onstream = evs; w, pg = await start(b, TV, w=w); await pg.locator('#n-home .n1-ans').click(); t = ''; seen = ''
        for i in range(40):
            await pg.wait_for_timeout(400); seen += await pg.evaluate(TO); t = await pg.evaluate(N)
            if t: break
        ok(want.lower() in t.lower(), '%s: chưa nói cách làm: %s' % (name, t[:200])); ok('Kết nối lại' not in t and 'Kết nối PS và TV' not in t, '%s: nhắc nút không có: %s' % (name, t[:200])); ok('chia sẻ' not in seen + t, '%s: nói nhầm chuyện chia sẻ màn hình' % name)
        if t: q = await pg.evaluate("(function(){ var r=document.querySelector('#n-home .n1-er').getBoundingClientRect(), v=document.querySelector('.n1-nav').getBoundingClientRect(); return [r.top, r.bottom, v.top]; })()"); ok(q[0] >= 0 and q[1] <= q[2], '%s: dòng lỗi bị che %s' % (name, q))
        await shot(pg, 'x_%d' % len(name))
        if rep: await tap(pg, '#n-home [data-k=repair]', 'Ghép lại', w, wait=3500); ok(await cur(pg) == 'noimay', 'Ghép lại: phải mở trang nối máy, đang ở ' + await cur(pg)); ok(await pg.locator('#n-noimay [data-k=pair]').count() == 1, 'Ghép lại: không có chỗ nhập mã 8 số')
        ok(not w.errs, '%s: lỗi mã %s' % (name, w.errs[:3])); await pg.context.close()
    w = World(); w.host_up = 'ready'; w, pg = await start(b, TV, w=w); await pg.locator('#n-home .n1-ans').click(); await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{ var P=hsN.PS; if(P.cvs){ P.cvs.width=1280; P.cvs.height=720; } P.frames=500; }"); await pg.wait_for_timeout(1500); size = pg.viewport_size
    for v in ((390, 844), (393, 852), (412, 915), (360, 800), (360, 740), (375, 667), (360, 640), (430, 932)):
        await pg.set_viewport_size({'width': v[0], 'height': v[1]}); await pg.wait_for_timeout(350)
        q = await pg.evaluate("(function(){ var s=document.getElementById('nStop').getBoundingClientRect(), v=document.querySelector('.n1-nav').getBoundingClientRect(), t=[...document.querySelectorAll('#nTl button')].filter(e=>e.getClientRects().length).pop().getBoundingClientRect(), p=document.getElementById('nPlay'); return [s.bottom, v.top, s.top, t.bottom, p.scrollHeight-p.clientHeight].map(Math.round); })()")
        ok(q[0] <= q[1] - 4 and q[2] >= q[3], 'màn %dx%d: nút Dừng dịch bị che hoặc đè %s' % (v + (q,)))
    BL = "[...document.querySelectorAll('.n1-ans b')].filter(e=>e.getClientRects().length).map(e=>getComputedStyle(e).animationName).join()"; ok(await pg.evaluate(BL) == 'none', 'câu phụ đề không được nháy: ' + await pg.evaluate(BL))
    await pg.set_viewport_size(size); w.snd({'ev': 'quit', 'reason': 12, 'text': 'Server shutting down', 'str': ''}); w.snd(END); await pg.wait_for_timeout(2500)
    ok('Nối lại ngay' in await pg.evaluate("document.getElementById('n-home').textContent"), 'rớt giữa chừng: không có Nối lại ngay'); ok(await pg.evaluate("getComputedStyle(document.querySelector('#n-home .n1-ans b')).animationName") == 'n1bl', 'Nối lại ngay: chữ không nháy'); ok('chia sẻ' not in await pg.evaluate(TO), 'rớt giữa chừng: nói nhầm chuyện chia sẻ'); await shot(pg, 'x_drop'); ok(not w.errs, 'rớt: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_demo(b):
    w, pg = await start(b, {L + 'regionSet': True}); await pg.evaluate("()=>{ window.__gap=[]; var l=performance.now(); setInterval(function(){ var n=performance.now(), d=n-l; l=n; if(d>400) __gap.push(Math.round(d)); },50); }"); await tap(pg, '#n-home [data-k=demo]', 'Xem thử', w, wait=2500); ok(await pg.evaluate("!!hsApi.S.stream"), 'Xem thử: không có hình'); await pg.wait_for_timeout(3500)
    for _ in range(90):   # the machines of the build are slow: the first line may take a few seconds more
        if 'sẽ hiện' not in await pg.evaluate("document.getElementById('nVi').textContent"): break
        await pg.wait_for_timeout(400)
    ok(await pg.evaluate("hsApi.S.running"), 'Xem thử: chưa dịch'); vi = await pg.evaluate("document.getElementById('nVi').textContent"); ok(len(vi) > 5 and 'sẽ hiện' not in vi, 'Xem thử: không có câu Việt (%s)' % vi); await shot(pg, 'd_play')
    if len(vi) <= 5 or 'sẽ hiện' in vi: print('   nhật ký:', (await pg.evaluate("(hsApi.logs?hsApi.logs():[]).slice(0,40).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' # ').slice(0,3500)")), '| đọc:', await pg.evaluate("(window.__nat||[]).filter(c=>c.indexOf('ocr')===0).length+' lần, đang dịch '+hsApi.S.running+', hình '+(document.querySelector('#hsStage canvas,#hsVideo')||{}).videoWidth"), flush=True)
    if not AND: await tap(pg, '#nTl [data-p=spk]', 'Đọc to', w); await shot(pg, 'd_spk'); await tap(pg, '.n1-sheet [data-w=pc]', 'đọc Trên iPhone', w); ok(await pg.evaluate("document.getElementById('hsSpeak').checked"), 'Đọc to trên iPhone: chưa bật'); await tap(pg, '.n1-sheet [data-w=off]', 'Tắt đọc', w); ok(not await pg.evaluate("document.getElementById('hsSpeak').checked"), 'Tắt đọc: vẫn bật'); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await tap(pg, '#nTl [data-p=aa]', 'Cỡ chữ', w); a = await pg.evaluate("+document.getElementById('hsSize').value"); await tap(pg, '.n1-sheet [data-st=size][data-d="1"]', 'tăng cỡ chữ', w); c = await pg.evaluate("+document.getElementById('hsSize').value"); ok(c == a + 2, 'Cỡ chữ: %s -> %s' % (a, c)); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await tap(pg, '#nTl [data-p=reg]', 'Vùng', w, wait=700); ok(await pg.evaluate("document.documentElement.classList.contains('n1-ed')"), 'Vùng: không mở'); await shot(pg, 'd_ed')
    r0 = await pg.evaluate("JSON.stringify(hsApi.S.region)"); bx = await pg.locator('#hsRegion').bounding_box()
    if bx: await pg.mouse.move(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); await pg.mouse.down(); await pg.mouse.move(bx['x'] + bx['width'] / 2 - 20, bx['y'] + bx['height'] / 2 - 30, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
    ok(bx and r0 != await pg.evaluate("JSON.stringify(hsApi.S.region)"), 'Vùng: kéo khung không đổi chỗ')
    await tap(pg, '#n1Ed [data-e=add]', 'Thêm vùng', w); ok(await pg.evaluate("hsApi.S.zones.length") == 1, 'Thêm vùng'); await tap(pg, '#n1Ed [data-e=kind][data-i=map]', 'loại Bản đồ', w); ok(await pg.evaluate("hsApi.S.zones[0].kind") == 'map', 'đổi loại vùng'); await tap(pg, '#n1Ed [data-e=ok]', 'Xong', w)
    ok(not await pg.evaluate("document.documentElement.classList.contains('n1-ed')"), 'Vùng: Xong không đóng')
    ok(await pg.locator('#nTl [data-p=menu], #nTl [data-p=sets]').count() == 0, 'màn đang chơi còn Dịch menu / Cài đặt'); await go(pg, 'menu'); await tap(pg, '#n-menu [data-k=menunow]', 'Dịch menu', w, wait=900); ok(await pg.locator('#nStop').is_visible(), 'Dịch menu: phải về màn đang chơi'); lg = await pg.evaluate("(hsApi.logs?hsApi.logs():[]).slice(-14).join(' | ')"); ok(re.search(r'menu|màn hình', lg, re.I), 'Dịch menu: không thấy chạy'); await go(pg, 'menu'); ok('Tắt dịch menu' in await pg.evaluate("document.getElementById('n-menu').textContent"), 'đang dịch menu: không có chỗ tắt'); await tap(pg, '#n-menu [data-k=menunow]', 'tắt Dịch menu', w, wait=600); ok(not await pg.evaluate('!!hsApi.S.micMenu'), 'Dịch menu: không tắt được')
    await pg.wait_for_timeout(2500); ok(await pg.locator('#nTl [data-p=bad]').count() == 0, 'Báo sai còn ở hàng nút'); await tap(pg, '#nBad', 'Báo sai', w); ok(await pg.locator('#meBadDlg').is_visible(), 'Báo sai: không mở bảng'); await shot(pg, 'd_bad'); await tap(pg, '#meBadOk', 'Gửi cho shop', w, wait=600); ok(any(p == '/bad' for p, _ in w.me), 'Báo sai: không gửi')
    await tap(pg, '#nTl [data-p=off]', 'Tắt màn', w, wait=700); ok(await pg.locator('#hsDark').count() or await pg.evaluate("!!document.querySelector('#hsDarkTx')"), 'Tắt màn: không tối'); await shot(pg, 'd_dark'); await pg.touchscreen.tap(195, 300); await pg.wait_for_timeout(150); await pg.touchscreen.tap(195, 300); await pg.wait_for_timeout(600)
    ok(await pg.evaluate("(function(){ var e=document.querySelector('#hsDarkTx'); return !e||!e.offsetParent&&!e.getClientRects().length; })()"), 'Tắt màn: chạm 2 lần không mở lại')
    await tap(pg, '.n1-nav [data-t=set]', 'Cài đặt', w); ok(await cur(pg) == 'set', 'nút Cài đặt'); await tap(pg, '.n1-nav [data-t=home]', 'Chơi', w); ok(await pg.locator('#nStop').is_visible(), 'về lại màn đang chơi')
    await tap(pg, '#nZoom', 'Phóng to', w, wait=900); ok(await pg.evaluate("document.documentElement.classList.contains('hs-pfs')"), 'Phóng to'); await shot(pg, 'd_full')
    for k, t in (('spk', 'đọc to'), ('aa', 'cỡ chữ')): 
        await pg.evaluate("document.querySelector('.n1-bar').classList.add('on')"); await tap(pg, '.n1-bar [data-p=%s]' % k, 'thanh trên hình: ' + t, w); ok(await pg.locator('.n1-sheet').count() == 1, 'thanh trên hình: %s không mở' % t); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await pg.evaluate("document.querySelector('.n1-bar').classList.add('on')"); await tap(pg, '.n1-bar [data-p=out]', 'Trở về', w, wait=700); ok(not await pg.evaluate("document.documentElement.classList.contains('hs-pfs')"), 'Trở về từ toàn màn hình')
    print('   lần trang đứng lâu hơn 0,4 giây (ms):', await pg.evaluate('__gap.slice(0,30)'), flush=True)
    run0 = await pg.evaluate("[hsApi.S.running, document.getElementById('nStop').textContent]")
    await tap(pg, '#nStop', 'Dừng dịch', w, wait=800); st = await pg.evaluate("!!hsApi.S.stream"); ok(not st, 'Dừng xem thử')
    if st: print('   trước khi bấm:', run0, 'nhật ký:', await pg.evaluate("(hsApi.logs?hsApi.logs():[]).slice(0,45).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' # ').slice(0,4000)"), flush=True)
    ok(not w.errs, 'xem thử: lỗi mã %s' % w.errs[:4]); await pg.context.close()


async def t_settings(b):
    """every switch, every - and +, every list: pressed, looked for in the engine, and still there after opening the app again"""
    w, pg = await start(b, TV); want = {}
    for x in ('phude', 'menu', 'giong', 'nangcao', 'may'):
        await go(pg, x)
        for i in await pg.evaluate("[...document.querySelectorAll('.n1-pg.on [data-ck]')].map(e=>e.dataset.ck)"):
            q = "document.getElementById('%s')" % i; a = await pg.evaluate("i=>{ var e=document.getElementById(i); return e?e.checked:null; }", i)
            if not await tap(pg, '.n1-pg.on [data-ck=%s]' % i, x + ': ' + i, w): continue
            z = await pg.evaluate("i=>{ var e=document.getElementById(i); return e?e.checked:null; }", i); s = await pg.evaluate("i=>document.querySelector('.n1-pg.on [data-ck='+i+']').getAttribute('aria-checked')", i)
            if a is None: g = await ls(pg, 'gameMute'); ok(i == 'sound' and g is True, 'công tắc %s không đổi (%s)' % (i, g)); continue
            ok(z != a and s == str(z).lower(), 'công tắc %s: %s -> %s, hiện %s' % (i, a, z, s)); want[(x, i)] = z
        for k in await pg.evaluate("[...document.querySelectorAll('.n1-pg.on [data-st]')].map(e=>e.dataset.st+' '+e.dataset.d)"):
            i, d = k.split(); v0 = await pg.evaluate("i=>document.querySelector('.n1-pg.on [data-v='+i+']').textContent", i); await tap(pg, '.n1-pg.on [data-st=%s][data-d="%s"]' % (i, d), '%s %s' % (i, d), w, wait=120); v1 = await pg.evaluate("i=>document.querySelector('.n1-pg.on [data-v='+i+']').textContent", i); ok(v0 != v1, '%s: nút %s ở %s không đổi (%s)' % (x, d, i, v0))
        for i in await pg.evaluate("[...document.querySelectorAll('.n1-pg.on [data-sel]')].map(e=>e.dataset.sel)"):
            v = await pg.evaluate("i=>{ var o=document.querySelector('.n1-pg.on [data-sel='+i+']').options; return o.length>1?o[1].value:null; }", i)
            if v is None: ok(False, 'danh sách %s trống' % i); continue
            await pg.select_option('.n1-pg.on [data-sel=%s]' % i, v); await pg.wait_for_timeout(200); ok(await pg.evaluate("i=>document.getElementById(i).value", i) == v, 'danh sách %s không đổi' % i); want[(x, 'sel:' + i)] = v; want.pop(('giong', 'sel:hsVoice'), None)   # chosen again below
    await go(pg, 'phude')
    for k in ('above', 'erase', 'band'): await tap(pg, '.n1-pg.on [data-s1=%s]' % k, 'kiểu ' + k, w); ok(await pg.evaluate('hsN.subStyle()') == k, 'kiểu hiện %s' % k)
    await tap(pg, '.n1-pg.on [data-k=col] >> nth=1', 'màu vàng', w); ok((await pg.evaluate("document.querySelector('#dkColor button.on').dataset.c")).upper() == '#FFC400', 'màu chữ')
    await tap(pg, '.n1-pg.on [data-k=font]', 'Kiểu chữ', w); n = await pg.locator('.n1-ft').count(); ok(n > 15, 'kiểu chữ: %d' % n); await tap(pg, '.n1-ft >> nth=3', 'một kiểu chữ', w); f = await pg.evaluate("document.getElementById('dkFont').value"); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w); want['font'] = f
    await go(pg, 'giong'); await tap(pg, '.n1-pg.on [data-k=eng][data-v="gg:vi"]', 'Giọng Google', w); ok(await pg.evaluate("document.getElementById('hsVoice').value") == 'gg:vi', 'Giọng Google')
    for v in ('pc', 'both', 'tv'): await tap(pg, '.n1-pg.on [data-k=spkw][data-w=%s]' % v, 'đọc ở ' + v, w); ok(await pg.evaluate("document.getElementById('hsSpeak').checked&&hsN.where()") == v, 'đọc ở %s: %s' % (v, await pg.evaluate('hsN.where()')))
    await go(pg, 'may'); await tap(pg, '.n1-pg.on [data-k=ql] >> nth=0', 'chất lượng', w); q = await pg.evaluate("document.getElementById('hsPsQ').value")
    n = len(w.core); await pg.reload(); await pg.wait_for_timeout(4500); ok(any(c.startswith(('stream', 'wake', 'discover')) for c in w.core[n:]), 'Tự bật máy khi mở app: không tự nối')
    for k, v in want.items():
        if k == 'font': ok(await pg.evaluate("document.getElementById('dkFont').value") == v, 'mở lại app: kiểu chữ mất'); continue
        i = k[1]; now = await pg.evaluate("i=>{ var s=i.indexOf('sel:')===0, e=document.getElementById(s?i.slice(4):i); return s?e.value:e.checked; }", i); ok(now == v, 'mở lại app: %s thành %s, phải là %s' % (i, now, v))
    ok(await pg.evaluate("document.getElementById('hsVoice').value") == 'gg:vi', 'mở lại app: giọng Google mất'); ok(await pg.evaluate("document.getElementById('hsPsQ').value") == q, 'mở lại app: chất lượng hình mất'); ok(await pg.evaluate("hsN.where()") == 'tv', 'mở lại app: chỗ đọc mất')
    await pg.evaluate("localStorage.setItem('%spsAuto','false')" % L); await pg.reload(); await pg.wait_for_timeout(2600)
    await go(pg, 'phude'); await tap(pg, '.n1-pg.on [data-k=def]', 'Đưa về mặc định', w, wait=500); ok(await pg.evaluate("document.getElementById('hsSize').value") == '28', 'Đưa về mặc định')
    ok(not w.errs, 'cài đặt: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_store(b):
    w, pg = await start(b, KNOWN); await tap(pg, '.n1-nav [data-t=kho]', 'Kho game', w); n = await pg.evaluate("hsN.games().length"); ok(n > 100, 'kho chỉ có %d game' % n); ok(await pg.locator('.n1-gc').count() == 30, 'kho: 30 game đầu')
    ok(await pg.evaluate("document.querySelectorAll('.n1-cv img').length") > 12, 'kho: ảnh bìa không được gắn'); await tap(pg, '[data-k=kmore]', 'Xem thêm', w); ok(await pg.locator('.n1-gc').count() == 90, 'Xem thêm')
    await tap(pg, '[data-k=kf][data-f=az]', 'A-Z', w); L1 = await pg.evaluate("[...document.querySelectorAll('.n1-gc>b')].map(e=>e.textContent)"); ok(L1[0].lower() <= L1[5].lower(), 'A-Z: %s' % L1[:3])
    await pg.select_option('#nKg', 'horror'); await pg.wait_for_timeout(200); m = await pg.locator('.n1-gc').count(); ok(0 < m < 60, 'Thể loại: %d' % m); await pg.select_option('#nKg', 'all'); await tap(pg, '[data-k=kf][data-f=all]', 'Tất cả', w)
    for q, g in (('gta', 'Grand Theft Auto VI'), ('rdr2', 'Red Dead Redemption 2'), ('witcher', 'The Witcher 3: Wild Hunt')): await pg.fill('#nQ', q); await pg.wait_for_timeout(250); ok(g in await pg.evaluate("[...document.querySelectorAll('.n1-gc>b')].map(e=>e.textContent)"), 'tìm "%s" không ra %s' % (q, g))
    await tap(pg, '.n1-gc >> nth=0', 'chọn game', w, wait=500)
    ok(await cur(pg) == 'home', 'chọn game -> màn chính'); ok('Witcher' in await pg.evaluate("document.getElementById('hsGame').value"), 'chọn game không được ghi'); ok('Witcher' in await pg.evaluate("document.getElementById('n-home').textContent"), 'màn chính không ghi game')
    await go(pg, 'kho'); ok(await pg.locator('.n1-now').count() == 1, 'kho: không có ô Đang chọn'); await shot(pg, 'k_now'); await tap(pg, '[data-k=nogame]', 'Bỏ chọn', w); ok(await pg.evaluate("document.getElementById('hsGame').value") == '', 'Bỏ chọn')
    # 31/12/2026: the PlayStation Store's own list, and a game the library does not have opens its guide
    ROW = "[...document.querySelectorAll('#nKh .n1-gm')].map(e=>e.dataset.n)"
    await pg.fill('#nQ', 'stray'); await pg.wait_for_timeout(700); L = await pg.evaluate(ROW); ok(L[:1] == ['Stray'] and len(L) == 12, 'tìm "stray": danh sách PlayStation %s' % L[:4]); ok('chưa có bản dịch sẵn' in await pg.evaluate("document.getElementById('nKh').textContent"), 'danh sách PlayStation: không ghi chưa có bản dịch sẵn'); await shot(pg, 'k_ps')
    await tap(pg, '[data-k=smore]', 'Xem thêm game PlayStation', w); ok(len(await pg.evaluate(ROW)) == 32, 'Xem thêm game PlayStation: %d' % len(await pg.evaluate(ROW)))
    await pg.fill('#nQ', 'red dead redemption 2'); await pg.wait_for_timeout(300); ok('Red Dead Redemption 2' not in await pg.evaluate(ROW), 'game có trong kho lại hiện ở danh sách chưa có')
    await pg.fill('#nQ', 'returnal'); await pg.wait_for_timeout(300); await tap(pg, '#nKh .n1-gm[data-n=Returnal]' if 'Returnal' in await pg.evaluate(ROW) else '.n1-gc >> nth=0', 'chọn Returnal', w, wait=500); ok('Returnal' in await pg.evaluate("document.getElementById('hsGame').value"), 'chọn game PlayStation không được ghi')
    await go(pg, 'kho'); await pg.fill('#nQ', 'stray'); await pg.wait_for_timeout(300); await tap(pg, '#nKh .n1-gm[data-n=Stray]', 'chọn Stray', w, wait=500); ok(await cur(pg) == 'gamenay', 'game chưa có trong kho: phải mở Chỉ dẫn, đang ở ' + await cur(pg)); ok(await pg.locator('.n1-sheet').count() == 0, 'game chưa có trong kho mà hỏi VIP'); await shot(pg, 'k_cd')
    ok(await pg.locator('#n-gamenay [data-sel=hsLang]').count() == 1 and await pg.locator('#n-gamenay [data-sel=hsStyle]').count() == 1, 'Chỉ dẫn: thiếu phần Cách dịch'); await pg.select_option('#n-gamenay [data-sel=hsStyle]', 'japan'); ok(await pg.evaluate("document.getElementById('hsStyle').value") == 'japan', 'Phong cách dịch không được ghi'); await pg.select_option('#n-gamenay [data-sel=hsStyle]', '')
    await pg.evaluate("document.getElementById('hsNotes').value='Mèo tên Stray'"); await pg.wait_for_timeout(900); ok(await pg.evaluate("document.getElementById('n_hsNotes').value") == 'Mèo tên Stray', 'chỉ dẫn tra trên mạng không hiện ra'); key = await pg.evaluate('hsN.gKeys().length')
    if key: await tap(pg, '#n-gamenay [data-k=gnweb]', 'Tự tra trên mạng', w, wait=900); ok('Stray' in await pg.evaluate("document.getElementById('nGnM').textContent") or 'nữa' in await pg.evaluate("document.getElementById('nGnB').textContent"), 'Tự tra trên mạng: không nói gì')
    else: await tap(pg, '#n-gamenay [data-go=ma]', 'Thêm mã AI', w); ok(await cur(pg) == 'ma', 'Thêm mã AI'); await tap(pg, '#n-ma [data-k=back]', 'Quay lại', w)
    ok(await cur(pg) == 'gamenay', 'quay lại Chỉ dẫn'); await tap(pg, '#n-gamenay [data-k=gnok]', 'Xong', w); ok(await cur(pg) == 'home', 'Chỉ dẫn: Xong -> màn chính')
    await go(pg, 'nangcao'); ok(await pg.locator('#n-nangcao [data-sel=hsLang]').count() == 0, 'Nâng cao còn phần Cách dịch')
    await go(pg, 'kho'); await pg.fill('#nQ', 'Game Lạ Chưa Có'); await pg.wait_for_timeout(250); await tap(pg, '.n1-gm', 'chơi game ngoài kho', w); ok(await pg.evaluate("document.getElementById('hsGame').value") == 'Game Lạ Chưa Có', 'game ngoài kho'); ok(await cur(pg) == 'gamenay', 'game gõ tay: phải mở Chỉ dẫn')
    await go(pg, 'gamenay'); await pg.fill('#n_hsNotes', 'Bond gọi M là bà'); await pg.evaluate("document.getElementById('n_hsNotes').dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(200); ok('Bond' in await pg.evaluate("document.getElementById('hsNotes').value"), 'chỉ dẫn cho game không được ghi'); ok(not w.errs, 'kho: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_me(b):
    w, pg = await start(b, KNOWN); await tap(pg, '.n1-meb', 'hình tròn hồ sơ', w, wait=700); ok(await cur(pg) == 'hoso', 'mở hồ sơ')
    await tap(pg, '#n-hoso [data-k=ck]', 'Điểm danh', w, wait=900); ok(any(p == '/checkin' for p, _ in w.me), 'Điểm danh: không gửi'); ok('Xong rồi' in await pg.evaluate("document.getElementById('n-hoso').textContent"), 'Điểm danh: màn không đổi'); await shot(pg, 'm_ck')
    await tap(pg, '#n-hoso [data-k=meed]', 'Sửa', w, wait=500); ok(await pg.locator('#meDlg').is_visible(), 'Sửa: không mở'); await shot(pg, 'm_edit'); await pg.fill('#meDlgName', 'Tên Mới'); await tap(pg, '#meDlgOk', 'Lưu', w, wait=700); ok('Tên Mới' in await pg.evaluate("document.getElementById('n-hoso').textContent"), 'Sửa tên: không đổi')
    await tap(pg, '#n-hoso [data-k=mecv]', 'Ảnh bìa', w); await tap(pg, '#hsDlgs [data-cv=bien]', 'ảnh bìa Biển đêm', w, wait=500); ok(any(p == '/info' and x.get('cover') == 'bien' for p, x in w.me), 'Ảnh bìa: không gửi'); await tap(pg, '#meCvNo', 'Đóng', w)
    await tap(pg, '#n-hoso [data-k=mesh]', 'Khoe thành tích', w, wait=900); ok(await pg.locator('#meShareDlg').is_visible(), 'Khoe thành tích: không mở'); await shot(pg, 'm_share'); await tap(pg, '#meShNo', 'Đóng', w)
    async def sec(s): await go(pg, 'hoso'); await tap(pg, '[data-k=sec][data-s=%s]' % s, 'mục ' + s, w, wait=700); ok(await cur(pg) == 'hs2', 'mục %s không mở' % s)
    await sec('tong'); await tap(pg, '#meQs button[data-q=vote]', 'Nhận xu', w, wait=500); ok(any(p == '/quest' for p, _ in w.me), 'Nhận xu nhiệm vụ'); await tap(pg, '#meQTabs [data-p=w]', 'Tuần này', w); ok('on' in await pg.evaluate("document.querySelector('#meQTabs [data-p=w]').className"), 'tab Tuần này'); await tap(pg, '#meFavEdit', 'Chọn game yêu thích', w); ok(await pg.locator('#meFvList').is_visible(), 'game yêu thích'); await tap(pg, '#meFvOk', 'Lưu', w)
    await sec('ti'); await tap(pg, '#meTitles [data-t=cham]', 'đeo danh hiệu', w, wait=500); ok(any(p == '/save' and x.get('title') == 'cham' for p, x in w.me), 'đeo danh hiệu')
    await sec('rk'); await tap(pg, '#meRkTabs button >> nth=1', 'Tháng này', w, wait=500); ok(any(p == '/top' and x.get('kind') == 'month' for p, x in w.me), 'xếp hạng tháng'); await tap(pg, '#meRkList li[data-pid]', 'xem hồ sơ người khác', w, wait=500); ok(await pg.locator('#mePubDlg').is_visible(), 'hồ sơ người khác'); await shot(pg, 'm_pub'); await tap(pg, '#mePubNo', 'Đóng', w)
    await sec('vote'); await tap(pg, '#meVote button[data-v=g1]', 'Bình chọn', w, wait=500); ok(any(p == '/vote' for p, _ in w.me), 'bình chọn'); await pg.fill('#meSuggIn', 'Gothic'); await tap(pg, '#meSuggGo', 'Đề xuất', w, wait=500); ok(any(p == '/suggest' for p, _ in w.me), 'đề xuất game')
    await sec('ref'); await tap(pg, '#meRefCopy', 'Chép mã', w); await pg.fill('#meRefInput', 'ABC123'); await tap(pg, '#meRefGo', 'Nhận xu', w, wait=500); ok(any(p == '/ref' for p, _ in w.me), 'nhập mã mời')
    await sec('xu'); ok('250 xu' in await pg.evaluate("document.getElementById('n-hs2').textContent"), 'trang Hóng Xu không có số xu'); await tap(pg, '#n-hs2 [data-k=back]', 'Quay lại', w); ok(await cur(pg) == 'hoso', 'Quay lại về hồ sơ, đang ở ' + str(await cur(pg)))
    await tap(pg, '#n-hoso [data-k=meed]', 'Sửa', w); await tap(pg, '#meDlgDel', 'Xóa hồ sơ', w); await tap(pg, '#meDelNo', 'Giữ hồ sơ', w); ok(not any(p == '/del' for p, _ in w.me), 'Giữ hồ sơ mà vẫn xóa'); await tap(pg, '#n-hoso [data-k=meed]', 'Sửa', w); await tap(pg, '#meDlgDel', 'Xóa hồ sơ', w); await tap(pg, '#meDelOk', 'Xóa hồ sơ', w, wait=700); ok('Đã xóa rồi' in await pg.evaluate("document.getElementById('n-hoso').textContent"), 'xóa hồ sơ: màn không đổi'); await shot(pg, 'm_gone')
    await tap(pg, '#n-hoso [data-me-new]', 'Tạo hồ sơ mới', w, wait=800); ok('Điểm danh' in await pg.evaluate("document.getElementById('n-hoso').textContent") or 'Xong rồi' in await pg.evaluate("document.getElementById('n-hoso').textContent"), 'tạo hồ sơ mới'); ok(not w.errs, 'hồ sơ: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_friends(b):
    w, pg = await start(b, KNOWN); await pg.wait_for_timeout(2500); ok(await pg.locator('#nBanN').is_visible() and (await pg.locator('#nBanN').text_content()) == '3', 'số đỏ ở mục Bạn bè'); await tap(pg, '.n1-nav [data-t=ban]', 'Bạn bè', w, wait=900)
    await tap(pg, '#meFrMsgs li.fr', 'mở tin nhắn', w, wait=700); ok(await pg.locator('#meChatDlg').is_visible(), 'khung chat'); await shot(pg, 'f_chat'); await pg.fill('#meChatIn', 'Chơi luôn nè'); await tap(pg, '#meChatGo', 'Gửi', w, wait=500); ok(any(c['t'] == 'msg' and c['x'] == 'Chơi luôn nè' for c in w.chat), 'gửi tin nhắn'); ok('Chơi luôn nè' in await pg.evaluate("document.getElementById('meChatM').textContent"), 'tin vừa gửi không hiện')
    await tap(pg, '#meChatGift', 'Tặng xu', w); await tap(pg, '#meChatGiftBox [data-amt="5"]', '5 xu', w); await tap(pg, '#meChatGiftBox [data-amt="5"]', '5 xu lần nữa', w, wait=500); ok(any(p == '/gift' for p, _ in w.me), 'tặng xu'); await tap(pg, '#meChatMore', 'ba chấm', w); ok(await pg.locator('#meChatOpts').is_visible(), 'ba chấm'); await tap(pg, '#meChatX', 'đóng chat', w); ok(not await pg.locator('#meChatDlg').is_visible(), 'đóng chat')
    await tap(pg, '#meFrTabs [data-k=room]', 'Chat chung', w, wait=700); await shot(pg, 'f_room'); await pg.fill('#rmIn', 'Chào mọi người'); await tap(pg, '#rmGo', 'Gửi', w, wait=400); ok(any(c['t'] == 'rmsg' for c in w.chat), 'gửi chat chung')
    await tap(pg, '#meFrTabs [data-k=req]', 'Lời mời', w); await tap(pg, '#meFrReq [data-a=acc]', 'Đồng ý', w, wait=500); ok(any(c['t'] == 'acc' for c in w.chat), 'đồng ý kết bạn')
    await tap(pg, '#meFrTabs [data-k=add]', 'Bạn bè', w); await shot(pg, 'f_add'); await tap(pg, '#meFrCopy', 'Chép mã', w); await pg.fill('#meFrIn', 'dddddddddd'); await tap(pg, '#meFrAdd', 'Kết bạn', w, wait=500); ok(any(c['t'] == 'req' for c in w.chat), 'kết bạn bằng mã')
    await tap(pg, '#meFrTabs [data-k=on]', 'Đang online', w, wait=500); ok('Phúc' in await pg.evaluate("document.getElementById('meFrOnl').textContent"), 'danh sách online'); await tap(pg, '#meSugs [data-add]', 'gợi ý kết bạn', w); ok(not w.errs, 'bạn bè: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_console(b):
    w, pg = await start(b, TV); await go(pg, 'may'); await tap(pg, '#n-may [data-go=xa]', 'Chơi khi khác Wi-Fi', w, wait=500); await tap(pg, '#nXa .hs-btn', 'Tìm máy PS qua PSN', w, wait=900); ok(any(c.startswith('psnlist') for c in w.core), 'khác Wi-Fi: không hỏi PSN'); ok('PS5 ở nhà' in await pg.evaluate("document.getElementById('nXa').textContent"), 'khác Wi-Fi: không hiện máy'); await shot(pg, 'c_xa')
    await tap(pg, '#nXa .hs-btn.pri', 'nối qua Internet', w, wait=2500); ok(any(c.startswith('stream psn:') for c in w.core), 'khác Wi-Fi: không nối; ' + str(w.core[-3:]))
    await pg.context.close(); w, pg = await start(b, TV); await go(pg, 'may')
    await tap(pg, '#n-may [data-k=forget]', 'Bỏ máy', w); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w); ok((await ls(pg, 'psm'))['hosts'], 'Xong mà vẫn bỏ máy'); await tap(pg, '#n-may [data-k=forget]', 'Bỏ máy', w); await tap(pg, '.n1-sheet [data-s=ok]', 'Bỏ máy này', w, wait=900); ok(not (await ls(pg, 'psm'))['hosts'], 'Bỏ máy: vẫn còn')
    await tap(pg, '#n-may [data-go=noimay]', 'Nối máy khác', w, wait=900); ok(await cur(pg) == 'noimay', 'Nối máy khác'); w.host_up = 'off'; await tap(pg, '#n-noimay [data-k=find]', 'tìm lại', w, wait=2600); ok('Chưa thấy máy' in await pg.evaluate("document.getElementById('n-noimay').textContent"), 'không thấy máy: ' + (await pg.evaluate("document.getElementById('n-noimay').textContent"))[:80]); await shot(pg, 'c_none')
    if not AND: await tap(pg, '#n-noimay [data-k=ios]', 'Mở Cài đặt iPhone', w); ok('openSettings' in await pg.evaluate('__nat'), 'Mở Cài đặt iPhone')
    await tap(pg, '#n-noimay [data-k=ip]', 'Tự nhập IP', w); await pg.fill('#nIp', '192.168.1.20'); w.host_up = 'ready'; await tap(pg, '.n1-sheet [data-s=ok]', 'Tìm máy này', w, wait=1500); ok(any(c == 'discover 1600 192.168.1.20' for c in w.core), 'tìm theo IP')
    await go(pg, 'may'); await tap(pg, '#n-may [data-k=relog]', 'Đổi tài khoản', w, wait=900); ok(await cur(pg) == 'dangnhap' and 'psnForget' in await pg.evaluate('__nat'), 'Đổi tài khoản'); ok(not w.errs, 'máy: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_tv(b):
    w = World(); w.tvs = 0; w.host_up = 'ready'; w, pg = await start(b, KNOWN, w=w); T = lambda: pg.evaluate("document.getElementById('nTvA').textContent")
    await tap(pg, '.n1-wh [data-w=tv]', 'hiện ở TV khi chưa nối', w, wait=500); ok(await cur(pg) == 'tv', 'chưa nối TV -> trang TV'); await shot(pg, 't_new'); ok('loại nào' in await T(), 'TV: chưa hỏi loại TV')
    await tap(pg, '#n-tv [data-k=tvwhat]', 'Không biết TV loại nào', w); ok(await pg.locator('.n1-sheet').count() == 1, 'cách nhận TV'); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    for k in ('lg', 'samsung', 'android'): await tap(pg, '#n-tv [data-k=tvty][data-v=%s]' % k, 'loại TV ' + k, w, wait=900); ok(await pg.evaluate("hsApi.S.tvType") == k, 'loại TV %s' % k); ok(await pg.locator('#n-tv .n1-ans').is_visible(), 'loại TV %s: không có ô vàng' % k); ok(await pg.evaluate("(function(){ var p=document.getElementById('n-tv'); return p.scrollHeight<=p.clientHeight+4; })()"), 'TV %s: phải vừa một màn hình' % k); await shot(pg, 't_' + k)
    ok(await pg.evaluate("(function(){ var p=document.getElementById('n-tv'); return p.scrollHeight<=p.clientHeight+4; })()"), 'TV Android: phải vừa một màn hình')
    await tap(pg, '#n-tv [data-tvguide]', 'Cách cài app lên TV', w); ok('3982893' in await pg.evaluate("(document.querySelector('.n1-sheet')||{}).textContent||''"), 'cách tải app: không có số 3982893'); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await tap(pg, '#n-tv [data-k=tvquit]', 'TV hay tự thoát', w); ok(await pg.locator('.n1-sheet').count() == 1, 'TV hay tự thoát'); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await tap(pg, '#n-tv [data-k=tvfind]', 'Tìm TV khi TV tắt', w, wait=2500); ok('Chưa thấy TV' in await T(), 'TV tắt: phải nói chưa thấy; ' + (await T())[-160:]); await shot(pg, 't_none')
    await tap(pg, '#n-tv [data-k=tvtype2]', 'Gõ IP hoặc mã', w); await shot(pg, 't_ip'); await tap(pg, '.n1-sheet [data-s=ok]', 'Nối TV khi chưa gõ', w); ok(await pg.locator('.n1-sheet').count() == 1, 'chưa gõ gì mà đóng bảng'); await pg.fill('#nTip', '192.168.1.30'); await tap(pg, '.n1-sheet [data-s=ok]', 'Nối TV', w, wait=1500); ok(any('192.168.1.30' in c for c in w.core if c.startswith('tvpost')) or await pg.evaluate("hsN.tvIp()") == '192.168.1.30', 'gõ IP: không nối')
    ok('Đã nối rồi' in await T(), 'gõ IP xong: ' + (await T())[-120:]); await shot(pg, 't_ok'); n = len(w.core); await tap(pg, '#n-tv [data-k=tvtest]', 'Gửi thử', w, wait=900); ok(any(c.startswith('tvpost') for c in w.core[n:]), 'Gửi thử: không gửi tới TV')
    await tap(pg, '#n-tv [data-k=tvmau]', 'Chỉnh màu cho TV này', w, wait=600); ok(await pg.locator('#hsTvWz').is_visible(), 'Chỉnh màu TV: không mở'); await shot(pg, 't_mau'); n = len(w.core); await tap(pg, '#hsTvCcT', 'Hiện 9 ô trên TV', w, wait=900); ok(any(c.startswith('tvpost') for c in w.core[n:]) or 'mở game' in await pg.evaluate("document.getElementById('hsTvWzM').textContent"), 'Hiện 9 ô: không gửi tới TV, cũng không nói gì'); await shot(pg, 't_mau9'); await tap(pg, '#hsTvWzB', 'Chụp hình TV', w); await shot(pg, 't_mauchup'); await tap(pg, '#hsTvWzX', 'Đóng', w); ok(not await pg.locator('#hsTvWz').is_visible(), 'Chỉnh màu TV: không đóng')
    await tap(pg, '#n-tv #knTvMore>summary', 'Tùy chọn thêm cho TV', w); await shot(pg, 't_more'); await pg.select_option('#hsTvPos', 'top'); ok(await pg.evaluate("document.getElementById('hsTvPos').value") == 'top', 'chỗ hiện chữ trên TV'); await pg.select_option('#hsTvPos', 'bottom')
    w.tvs = 1; await tap(pg, '#n-tv [data-k=tvfind]', 'Tìm TV khác', w, wait=2500); ok('Đã nối rồi' in await T(), 'tìm lại TV: ' + (await T())[-120:])
    await tap(pg, '#n-tv [data-k=tvok]', 'Xong', w); ok(await cur(pg) == 'home', 'nối TV xong -> màn chính')
    ok(await pg.evaluate("document.querySelector('.n1-wh [data-w=tv]').getAttribute('aria-pressed')") == 'true', 'màn chính: TV được chọn'); await tap(pg, '.n1-wh [data-w=ip]', 'iPhone', w); ok(await pg.evaluate("hsN.tvIp()") == '', 'chọn iPhone: TV vẫn nhận'); await tap(pg, '.n1-wh [data-w=tv]', 'TV', w); ok(await pg.evaluate("hsN.tvIp()") == '192.168.1.30' and await cur(pg) == 'home', 'chọn lại TV: không nhớ TV'); ok(not w.errs, 'TV: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_lgsam(b):
    for k, nm, steps in (('lg', 'TV LG', 'mpLg'), ('samsung', 'TV Samsung', 'mpTz')):
        w = World(); w.tvs = 0; w.host_up = 'ready'; w, pg = await start(b, {**KNOWN, L + 'tvtype': k, L + 'tvPick': True}, w=w); T = lambda: pg.evaluate("document.getElementById('nTvA').textContent"); await go(pg, 'tv')
        ok('gõ mã' in await T(), nm + ': chưa hỏi mã'); await tap(pg, '#n-tv [data-go=tvcai]', nm + ': Cách cài', w, wait=600); ok(await cur(pg) == 'tvcai', nm + ': trang cài')
        for i in (1, 2, 3):
            await pg.wait_for_timeout(800); r = await pg.evaluate(COVER); ok(not r, '%s bước %d: %s' % (nm, i, '; '.join(r[:4]))); ok(await pg.locator('#%s .kn-steps>li' % steps).filter(visible=True).count() == 1, '%s bước %d: phải hiện đúng một bước' % (nm, i)); await shot(pg, '%s_%d' % (k, i))
            if i == 2: n = len(w.core); await tap(pg, '#%sFind' % steps, nm + ': Tìm TV', w, wait=1500); ok(len(w.core) > n, nm + ': Tìm TV không tìm')
            if i < 3: await tap(pg, '#n-tvcai [data-k=cin]', nm + ': Xong bước này', w)
        await tap(pg, '#%sGo' % steps, nm + ': Cài app lên TV', w, wait=700); ok(await pg.locator('#%sMsg' % steps).is_visible(), nm + ': Cài app khi chưa chọn TV phải có lời báo'); await tap(pg, '#n-tvcai [data-k=cip]', nm + ': bước trước', w); ok('Bước 2' in await pg.evaluate("document.getElementById('n-tvcai').textContent"), nm + ': bước trước')
        await tap(pg, '#n-tvcai [data-k=back]', nm + ': Quay lại', w); ok(await cur(pg) == 'tv', nm + ': Quay lại về trang TV'); await tap(pg, '#n-tv [data-k=tvcode] >> nth=0', nm + ': gõ mã', w); await pg.fill('#nTco', 'k7p2qx'); await tap(pg, '.n1-sheet [data-s=ok]', nm + ': Nối TV', w, wait=1200); ok(await pg.evaluate("hsN.tvCode()") == 'K7P2QX', nm + ': mã không được ghi'); await shot(pg, k + '_code')
        w.seen = 1
        for _ in range(40):
            if 'Đã nối rồi' in await T(): break
            await pg.wait_for_timeout(1000)
        await pg.wait_for_timeout(200); ok('Đã nối rồi' in await T(), nm + ': TV đã nối mà không báo: ' + (await T())[-150:]); await shot(pg, k + '_ok'); await tap(pg, '#n-tv [data-k=tvtest]', nm + ': Gửi thử', w)
        await pg.select_option('#n-tv [data-sel=hsTvHdmi]', '2'); await pg.wait_for_timeout(200); ok(await pg.evaluate("document.getElementById('hsTvHdmi').value") == '2', nm + ': cổng HDMI'); await tap(pg, '#n-tv [data-k=tvok]', 'Xong', w); ok(await cur(pg) == 'home', nm + ': Xong'); ok(not w.errs, '%s: lỗi mã %s' % (nm, w.errs[:3])); await pg.context.close()


async def t_vip(b):
    if not AND: return
    w, pg = await start(b, NOVIP); T = lambda: pg.evaluate("document.getElementById('nVpA').textContent")
    ok([await x.text_content() for x in await pg.locator('.n1-nav button').all()][2] == 'Gói VIP', 'Gói VIP phải ở chính giữa')
    await tap(pg, '.n1-nav [data-t=vip]', 'Gói VIP', w, wait=1500); await shot(pg, 'v_vip'); ok('850.000đ' in await T() and '1.200.000đ' in await T() and '450.000đ' in await T(), 'giá 3 gói: ' + (await T())[:200])
    for k, n in (('c0', 'Mua Combo'), ('s0', 'Mua Gói phần mềm'), ('v0', 'Mua Gói VIP')): await tap(pg, '#n-vip [data-v=%s]' % k, n, w); ok(await pg.locator('#n-vip [data-k=vpbuy]').text_content() == n, 'chọn gói: nút phải là ' + n)
    await tap(pg, '#n-vip [data-k=vpcode]', 'Nhập mã', w); await pg.fill('#nVc', 'HSV-SAI1-SAI2'); await tap(pg, '.n1-sheet [data-s=ok]', 'Kích hoạt', w, wait=1500); ok('không' in (await pg.locator('#nVcM').text_content()).lower(), 'mã sai: không báo'); await tap(pg, '.n1-sheet [data-s=x]', 'Xong', w)
    await tap(pg, '#n-vip [data-k=vpbuy]', 'Mua Gói VIP', w, wait=1500); ok(any(k == 'vip/buy' and str(x.get('plan')) == '0' for k, x in w.vip), 'Mua: không tạo đơn'); ok(await pg.locator('#hsVipQr').is_visible(), 'Mua: không hiện mã QR'); await shot(pg, 'v_qr'); await tap(pg, '#n-vip [data-k=vpback]', 'Chọn gói khác', w); ok('Lên VIP' in await T(), 'Chọn gói khác')
    await tap(pg, '.n1-nav [data-t=kho]', 'Kho game', w, wait=800); await shot(pg, 'v_kho'); ok(await pg.locator('.n1-gc em.v').count() > 5 and await pg.locator('.n1-gc em.f').count() == 2, 'kho: nhãn VIP và Miễn phí'); await tap(pg, '[data-k=kf][data-f=free]', 'Miễn phí', w); ok(await pg.locator('.n1-gc').count() == 2, 'lọc Miễn phí'); await tap(pg, '[data-k=kf][data-f=vip]', 'VIP', w); await tap(pg, '.n1-gc >> nth=0', 'game VIP', w); ok(await pg.locator('.n1-sheet').count() == 1, 'game VIP: không hỏi'); await tap(pg, '.n1-sheet [data-s=vip]', 'Xem Gói VIP', w); ok(await cur(pg) == 'vip', 'game VIP -> trang Gói VIP')
    await go(pg, 'giong'); await tap(pg, '#n-giong [data-k=spkw][data-w=pc]', 'Đọc to khi chưa có VIP', w, wait=600); ok(await pg.locator('.vip-ask').is_visible(), 'Đọc to: không hỏi VIP'); await shot(pg, 'v_ask'); ok(not await pg.evaluate("document.getElementById('hsSpeak').checked"), 'Đọc to bật khi chưa có VIP'); ok(await pg.evaluate("hsBack()") is True and await pg.locator('.vip-ask').count() == 0, 'nút Back đóng bảng hỏi')
    w.paid = 1; await go(pg, 'vip'); await tap(pg, '#n-vip [data-k=vpbuy]', 'Mua lại', w, wait=6500); ok('Còn 365 ngày' in await T(), 'trả tiền xong: ' + (await T())[:120]); await shot(pg, 'v_on')
    await pg.evaluate("()=>{ var V=window.hsVP; V._sw=V.sw; V.sw=function(){ var s=V._sw(); if(s){ s.on=true; s.left='Còn 365 ngày'; } return s; }; }"); await go(pg, 'home'); await go(pg, 'vip')
    ok(await pg.locator('#n-vip [data-k=vptv]').count() == 1, 'có Gói phần mềm: thiếu dòng Phụ đề trên TV'); await tap(pg, '#n-vip [data-k=vptv]', 'Phụ đề trên TV', w); ok(await cur(pg) == 'tv', 'Phụ đề trên TV: phải mở trang TV, đang ở ' + await cur(pg)); await pg.evaluate('()=>{ hsVP.sw=hsVP._sw; }'); await go(pg, 'home')
    x = pg.locator('.vip-yay').filter(visible=True)
    if await x.count(): await shot(pg, 'v_yay'); await pg.evaluate("hsBack()")
    await go(pg, 'kho'); ok(await pg.locator('.n1-gc em.v').count() == 0, 'có VIP mà kho còn nhãn VIP'); await go(pg, 'vip'); await tap(pg, '#n-vip [data-k=vpmore]', 'Mua thêm thời gian', w); ok('Chọn gói' in await T(), 'Mua thêm thời gian'); await tap(pg, '#n-vip [data-k=vpless]', 'Quay về', w); ok(not w.errs, 'VIP: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_android(b):
    if not AND: return
    w, pg = await start(b, KNOWN); await tap(pg, '#n-home [data-go=chiase]', 'Chia sẻ màn hình', w); await shot(pg, 'a_share'); await tap(pg, '#n-chiase .n1-ans', 'Chia sẻ đi', w); ok('startCapture' in await pg.evaluate('__nat'), 'Chia sẻ: không gọi ghi màn hình')
    await go(pg, 'set'); await go(pg, 'phude'); ok(await pg.evaluate('hsBack()') is True and await cur(pg) == 'set', 'Back từ Phụ đề'); ok(await pg.evaluate('hsBack()') is True and await cur(pg) == 'home', 'Back từ Cài đặt -> Chơi'); ok(await pg.evaluate('hsBack()') is False, 'Back ở màn chính phải để app lùi ra sau')
    t = ''
    for x in BASIC: await go(pg, x); t += await pg.evaluate("document.querySelector('.n1-pg.on').innerText") + '\n'
    ok(not re.search(r'iPhone|iOS|Safari|TestFlight', t), 'còn chữ của iPhone: %s' % re.findall(r'.{0,30}(?:iPhone|iOS|Safari|TestFlight).{0,30}', t)[:4]); ok(not w.errs, 'Android: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_rest(b):
    w, pg = await start(b, KNOWN); await go(pg, 'ma'); await pg.fill('#nK1', 'AIzaSyTESTTESTTESTTESTTESTTESTTEST00001 AIzaSyTESTTESTTESTTESTTESTTESTTEST00002'); await pg.locator('#nK1').blur(); await pg.wait_for_timeout(300); ok(await pg.evaluate('hsN.gKeys().length') == 2, 'mã Gemini: %s' % await pg.evaluate('hsN.gKeys().length')); await pg.fill('#nK2', 'gsk_testtesttesttesttesttesttest01'); await pg.locator('#nK2').blur(); ok(await pg.evaluate('hsN.qKeys().length') == 1, 'mã Groq'); await shot(pg, 'r_ma')
    await tap(pg, '#n-ma summary', 'Mã khác', w); await pg.fill('#nK3', 'sk-or-v1-testtesttesttesttest01'); await pg.locator('#nK3').blur(); ok(await pg.evaluate('hsN.oKeys().length') == 1, 'mã OpenRouter'); await tap(pg, '#n-ma [data-k=u]', 'Tạo mã', w); ok('aistudio.google.com' in str(await pg.evaluate('__open')), 'Tạo mã'); await pg.reload(); await pg.wait_for_timeout(2500); ok(await pg.evaluate('hsN.gKeys().length') == 2 and await pg.evaluate('hsN.qKeys().length') == 1, 'mở lại app: mã AI mất')
    await go(pg, 'ma'); await pg.fill('#nK1', ''); await pg.locator('#nK1').blur(); ok(await pg.evaluate('hsN.gKeys().length') == 0, 'xóa mã Gemini')
    if not AND: await go(pg, 'goi'); await pg.wait_for_timeout(300); await tap(pg, '#nGoB', 'Tải về', w, wait=700); ok('Được rồi' in await pg.evaluate("document.getElementById('n-goi').textContent"), 'gói của Apple'); ok(await pg.evaluate("hsAppleTr.state()") == 'installed', 'gói của Apple: trạng thái')
    if not AND: await go(pg, 'nangcao'); await tap(pg, '[data-k=keptdel]', 'Xóa câu đã lưu', w); await tap(pg, '[data-k=keptdel]', 'Xóa lần nữa', w)
    await go(pg, 'giong'); await tap(pg, '[data-k=hear]', 'Nghe thử', w, wait=900); ok(len(await pg.evaluate('__say')) or any('/tts' in str(x) for x in w.other) or any('http:' in c for c in await pg.evaluate('__nat')), 'Nghe thử: không đọc gì')
    await go(pg, 'hotro'); await pg.fill('#nRp', 'Thử nút gửi lỗi'); await tap(pg, '[data-k=rep]', 'Gửi lỗi cho shop', w, wait=2500); ok(any(k == 'report' and 'Thử nút gửi lỗi' in v for k, v in w.other), 'gửi lỗi: không gửi'); ok('Đã gửi' in await pg.evaluate("document.getElementById('nRpM').textContent"), 'gửi lỗi: ' + await pg.evaluate("document.getElementById('nRpM').textContent")); await tap(pg, '#n-hotro details summary', 'Hay gặp', w); await tap(pg, '#n-hotro [data-k=u]', 'Telegram', w); ok('t.me/honggamesub' in str(await pg.evaluate('__open')), 'Telegram')
    for s in ('hoso', 'phude', 'vung', 'menu', 'giong', 'ma', 'gamenay', 'nangcao', 'may', 'tv', 'hotro'): await go(pg, 'set'); await tap(pg, '#n-set [data-go=%s]' % s, 'Cài đặt: ' + s, w); ok(await cur(pg) == s, 'Cài đặt: %s không mở' % s); await tap(pg, '#n-%s [data-k=back]' % s, 'Quay lại từ ' + s, w); ok(await cur(pg) == 'set', 'Quay lại từ %s: về %s' % (s, await cur(pg)))
    ok(not w.errs, 'phần còn lại: lỗi mã %s' % w.errs[:3]); await pg.context.close()


async def t_keep(b):
    """a customer who has the app already: nothing of theirs changes on the first opening of the new look"""
    had = {'hsFsLive': True, 'hsMicMenu': True, 'hsMapTr': False, 'size': 34, 'rate': 1.6, 'font': 'lora', 'psq': '720/30/6000', 'fslive': True, 'speakWhere': 'both', 'hsSpeak': True, 'voice': 'gg:vi', 'game': 'Red Dead Redemption 2'}
    w, pg = await start(b, {**TV, L + 'psWake': True, L + 'psWatch': False}); await pg.evaluate("()=>{ var s=function(i,v){ var e=document.getElementById(i); if(!e) return; if(e.type==='checkbox') e.checked=v; else e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); }; s('hsFsLive',true); s('hsMicMenu',true); s('hsMapTr',false); s('hsSize',34); s('hsGame','Red Dead Redemption 2'); }"); await pg.wait_for_timeout(300)
    snap = "()=>[...document.querySelectorAll('.n1-old input[type=checkbox],.n1-old select,.n1-old input[type=range],#hsGame')].filter(e=>e.id).map(e=>e.id+'='+(e.type==='checkbox'?e.checked:e.value))"; a = await pg.evaluate(snap); await pg.evaluate("localStorage.removeItem('%sn1')" % L); await pg.reload(); await pg.wait_for_timeout(2600); z = await pg.evaluate(snap); d = [x + ' -> ' + y for x, y in zip(a, z) if x != y]; ok(len(a) > 40 and len(a) == len(z) and not d, 'khách cũ: cài đặt bị đổi: %s' % d[:6]); await pg.context.close()


async def main():
    T = {k[2:]: v for k, v in globals().items() if k.startswith('t_')}
    async with async_playwright() as p:
        b = await getattr(p, O.browser).launch()
        for k, f in T.items():
            if O.only and k not in O.only.split(','): continue
            n, g = len(bad), good[0]
            for again in range(3 if k == 'demo' and O.browser == 'webkit' else 1):
                # WebKit on Linux stands still 5 to 19 s now and then while a drawn picture is played as a video (measured 31/12/2026:
                # inside the browser's own media part, in no callback of the page): "Xem thử" gets three tries there
                del bad[n:]; good[0] = g
                try: await asyncio.wait_for(f(b), 400)
                except Exception as e: ok(False, '%s dừng giữa chừng: %s' % (k, str(e)[:240]))
                if len(bad) == n: break
            print('%-9s %d đúng, %d hỏng' % (k, good[0] - g, len(bad) - n), flush=True)
        await b.close()
    print('nut: %d đúng, %d hỏng' % (good[0], len(bad))); return 1 if bad else 0

if __name__ == '__main__': sys.exit(asyncio.run(main()))
