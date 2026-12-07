#!/usr/bin/env python3
"""Does the TV show a subtitle the way the app shows it?  (run before a release: python3 tools/tv_match.py)

The same line with the same settings is drawn twice in a headless browser:
  - by the app (pc/app/index.html), over a 1920x1080 test picture with an English subtitle area
  - by the TV page (webos/index.html: the LG and Samsung apps and honggame.store/hstv) from the very message the app
    would send (tvBody)
and the Vietnamese text is measured in both, as shares of the picture: where its middle is, how tall its letters are,
how many lines, which colour. A difference over the limits below is printed as KHÁC and the script ends with code 1.
The Android TV app draws with Android's own text views and cannot be run here: for it there is the "ve ..." line the
TV sends back (Diag.java) in the error reports.
Needs: pip install playwright && playwright install chromium; run pc/sync_web.py first."""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIM = dict(cx=0.02, cy=0.02, font=0.10)   # middle within 2 % of the picture, letter size within 10 %

CASES = []
for style in ('above', 'band'):
    for size in (22, 28, 36):
        for col in ('#FFFFFF', '#FFFF00'):
            for lines, who in ((1, ''), (2, ''), (2, 'Lucia')):
                CASES.append(dict(style=style, size=size, col=col, lines=lines, who=who))

PC_SETUP = """async()=>{
  var T=window.__hsT, S=T.st(), v=T.vid();
  var c=document.createElement('canvas'); c.width=1920; c.height=1080; var g=c.getContext('2d');
  function draw(){ g.fillStyle='#2b3440'; g.fillRect(0,0,1920,1080); g.fillStyle='#fff'; g.font='600 40px Arial'; g.textAlign='center';
    g.fillText('Hey, this is Hamlet Boone speedway.',960,950); g.fillText('You should not be here.',960,1000); }
  draw(); setInterval(draw,250);
  v.srcObject=c.captureStream(8); await v.play().catch(function(){}); await new Promise(function(r){ setTimeout(r,700); });
  S.stream=v.srcObject; return v.videoWidth; }"""

PC_CASE = """async(k)=>{
  var T=window.__hsT, S=T.st(), $=function(i){ return document.getElementById(i); };
  var b=document.querySelector('#hsSubStyle [data-st="'+k.style+'"]'); if(b) b.click();
  var cb=document.querySelector('#dkColor button[data-c="'+k.col+'"]'); if(cb) cb.click();
  var sz=$('hsSize'); sz.value=k.size; sz.dispatchEvent(new Event('input',{bubbles:true}));
  S.region={x:0.2,y:0.845,w:0.6,h:0.105};
  /* the English subtitle of the test picture as the reader would have measured it (shares of the subtitle area):
     two centred lines of 40-point letters, 660 points wide, from y 920 to 1010 of 1080 */
  S.subBox={x:0.2135,y:0.065,w:0.573,h:0.79,lh:0.35,xb:0.183,caps:false,n:2,al:'c',at:Date.now()};
  var txt=k.lines>1?['Này, đây là trường đua Hamlet Boone.','Anh không nên ở đây.']:['Anh không nên ở đây đâu.'];
  var html=(k.who?'<span class="who">'+k.who+':</span> ':'')+txt.join('<br>');
  T.cover(html); await new Promise(function(r){ setTimeout(r,250); });
  var box=document.getElementById('hsCoverBox'), d=box&&box.firstChild, vb=T.vbox(), out={ok:!!(box&&!box.hidden)};
  if(out.ok){ var rg=document.createRange(); rg.selectNodeContents(d); var r=rg.getBoundingClientRect(), cs=getComputedStyle(d);
    out.cx=(r.left+r.width/2-vb.l)/vb.w; out.cy=(r.top+r.height/2-vb.t)/vb.h; out.font=parseFloat(cs.fontSize)/vb.h; out.col=cs.color;
    out.lines=Math.round(r.height/(parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.3)); out.w=r.width/vb.w; }
  var m=window.hsFitT.tvb({vi:txt.join('\\n'),en:'Hey, this is Hamlet Boone speedway.\\nYou should not be here.',who:k.who||'',sid:7});
  out.msg=JSON.parse(JSON.stringify(m)); out.cover=$('hsCover').checked; out.sizeNow=+sz.value;
  return out; }"""

TV_CASE = """async(m)=>{
  window.hsTv.handle(m); await new Promise(function(r){ setTimeout(r,250); });
  var v=document.getElementById('vi'), rg=document.createRange(); rg.selectNodeContents(v);
  var r=rg.getBoundingClientRect(), cs=getComputedStyle(v), W=window.innerWidth, H=window.innerHeight;
  return {cx:(r.left+r.width/2)/W,cy:(r.top+r.height/2)/H,font:parseFloat(cs.fontSize)/H,col:cs.color,w:r.width/W,
          lines:Math.round(r.height/(parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.3)),cls:document.getElementById('sub').className}; }"""

def main():
    bad = 0
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pc = b.new_page(viewport={'width': 1600, 'height': 1000})
        tv = b.new_page(viewport={'width': 1920, 'height': 1080})
        errs = []
        pc.on('pageerror', lambda e: errs.append('app: ' + str(e)))
        tv.on('pageerror', lambda e: errs.append('tv: ' + str(e)))
        tv.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        pc.goto((ROOT / 'pc' / 'app' / 'index.html').as_uri() + '?hstest'); pc.wait_for_timeout(2500)
        tv.goto((ROOT / 'webos' / 'index.html').as_uri()); tv.wait_for_timeout(1500)
        if not pc.evaluate(PC_SETUP):
            sys.exit('the test picture did not start')
        print('%-34s %-28s %-28s %s' % ('kiểu / cỡ / màu / dòng / tên', 'app (giữa x,y · cỡ chữ)', 'TV (giữa x,y · cỡ chữ)', 'kết quả'))
        for i, k in enumerate(CASES):
            a = pc.evaluate(PC_CASE, k)
            if not a.get('ok'):
                print('%-34s app không vẽ chữ đè lên hình' % json.dumps(list(k.values()), ensure_ascii=False)); bad += 1; continue
            m = a['msg']; m['mid'] = 'm%d' % i
            t = tv.evaluate(TV_CASE, m)
            why = []
            if abs(a['cx'] - t['cx']) > LIM['cx']: why.append('lệch ngang %.1f%%' % (100 * (t['cx'] - a['cx'])))
            if abs(a['cy'] - t['cy']) > LIM['cy']: why.append('lệch dọc %.1f%%' % (100 * (t['cy'] - a['cy'])))
            if abs(a['font'] - t['font']) > LIM['font'] * a['font']: why.append('cỡ chữ TV %+.0f%%' % (100 * (t['font'] / a['font'] - 1)))
            if a['col'] != t['col']: why.append('màu app %s, TV %s' % (a['col'], t['col']))
            if a['lines'] != t['lines']: why.append('số dòng app %d, TV %d' % (a['lines'], t['lines']))
            name = '%s %d %s %d dòng%s' % (k['style'], k['size'], k['col'], k['lines'], ' +tên' if k['who'] else '')
            print('%-34s %-28s %-28s %s' % (name, '%.3f,%.3f · %.4f' % (a['cx'], a['cy'], a['font']), '%.3f,%.3f · %.4f' % (t['cx'], t['cy'], t['font']), 'KHÁC: ' + '; '.join(why) if why else 'khớp'))
            bad += 1 if why else 0
        if errs: print('lỗi trang:', errs[:4])
        b.close()
    print('\n%d / %d trường hợp khác nhau' % (bad, len(CASES)))
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
