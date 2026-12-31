"""31/12/2026: the core keeps the console while the page is away (hsrp.c, "hold"):  python3 hold_test.py <hsrp-test> <ios/test/sample.h264>   (pip install websockets)"""
import asyncio, json, subprocess, sys, time, websockets
BIN,SMP=sys.argv[1:3]
ok=[0,0]
def chk(c,t): ok[0 if c else 1]+=1; print('  ',('đúng' if c else 'HỎNG'),t)
class Pg:
    async def go(s,port): s.w=await websockets.connect('ws://127.0.0.1:%d/ws?t=tok'%port,max_size=None); s.ev=[]; s.v=[]; s.a=0; s.ah=[]; s.t=asyncio.create_task(s.rd()); return s
    async def rd(s):
        try:
            async for m in s.w:
                t=m[0]; p=m[5:]
                if t==1: s.v.append(bytes(p[5:]))
                elif t==3: s.a+=1
                elif t==2: s.ah.append(p.decode())
                elif t==9:
                    j=json.loads(p); 
                    if j['ev']!='log': s.ev.append(j)
        except Exception: pass
    async def close(s): await s.w.close(); s.t.cancel()
    def kill(s): s.w.transport.abort(); s.t.cancel()
async def until(f,n=12):
    t=time.time()
    while not f() and time.time()-t<n: await asyncio.sleep(.1)
def types(d):
    r=[];i=0
    while i+3<len(d):
        if d[i]==0 and d[i+1]==0 and d[i+2]==1: r.append(d[i+3]&31); i+=3
        i+=1
    return r
async def main():
    err=open('core-hold.log','w'); c=subprocess.Popen([BIN,'0','tok'],stdout=subprocess.PIPE,stderr=err); port=int(c.stdout.readline()); L=lambda: open('core-hold.log').read()
    p=await Pg().go(port); await p.w.send('ping'); await asyncio.sleep(.3); chk(p.ev and p.ev[-1].get('core')=='hsrp 3','lõi trả lời hsrp 3')
    print('1. trang không xin giữ: mất trang là ngừng như cũ'); await p.w.send('feed %s 30 1000 1'%SMP); await until(lambda: len(p.v)>10 and p.a>20); chk(len(p.v)>10 and p.a>20 and len(p.ah)==1,'có hình, tiếng'); p.kill(); await until(lambda: 'feed ended' in L()); chk('feed ended' in L(),'phiên đã ngừng')
    q=await Pg().go(port); await q.w.send('holdq'); await asyncio.sleep(.3); chk(q.ev[-1]=={'ev':'hold','on':False,'left':0},'không có phiên nào đang giữ')
    print('2. xin giữ 5 giây, trang bị cắt, trang mới tiếp tục'); await q.w.send('hold 5000\nfeed %s 30 1000 1'%SMP); await asyncio.sleep(1.2); q.kill(); await asyncio.sleep(1.5)
    r=await Pg().go(port); await r.w.send('holdq'); await asyncio.sleep(.6); h=[e for e in r.ev if e['ev']=='hold']; chk(h and h[0]['on'] and 2000<h[0]['left']<4200,'phiên còn giữ %s'%h); chk(not r.v and not r.a,'chưa nhận thì chưa gửi hình, tiếng')
    await r.w.send('take'); await until(lambda: len(r.v)>12 and r.a>50,25); ty=[types(x) for x in r.v[:3]]; chk(any(e=={'ev':'take','ok':True} for e in r.ev),'nhận được'); chk(len(r.ah)==1,'gửi lại thông số tiếng'); chk(r.v and 5 in ty[0] or 7 in ty[0],'hình đầu tiên là thông số hoặc hình trọn %s'%ty); chk(len(r.v)>10 and r.a>50,'hình %d tiếng %d chạy tiếp'%(len(r.v),r.a))
    n=len(r.v); await asyncio.sleep(5); await until(lambda: len(r.v)>n+30,3); chk(len(r.v)>n+30,'qua hạn 5 giây vẫn chạy (đã có trang nhận)')
    print('3. mở trang mới khi trang cũ còn mở'); s=await Pg().go(port); await s.w.send('holdq\ntake'); await until(lambda: len(s.v)>8); chk(any(e=={'ev':'take','ok':True} for e in s.ev) and len(s.v)>5,'trang mới nhận %d hình'%len(s.v))
    print('4. không ai nhận'); s.kill(); await asyncio.sleep(6.5); chk(L().count('nobody came')==1,'hết hạn thì ngừng'); t=await Pg().go(port); await t.w.send('take'); await asyncio.sleep(.4); chk(t.ev[-1]=={'ev':'take','ok':False},'nhận trễ: báo không còn')
    print('5. người chơi bấm Dừng rồi đóng trang'); await t.w.send('feed %s 30 1000 1'%SMP); await asyncio.sleep(.8); await t.w.send('q'); await asyncio.sleep(.5); await t.close(); await asyncio.sleep(.5); u=await Pg().go(port); await u.w.send('holdq'); await asyncio.sleep(.3); chk(u.ev[-1]['on'] is False,'không giữ phiên đã dừng')
    print('6. lặp 60 lần cắt rồi nối'); await u.w.send('hold 3000\nfeed %s 60 1000 1'%SMP); await asyncio.sleep(.5); x=u; good=0
    for i in range(60):
        if i%3: x.kill()
        y=await Pg().go(port); await y.w.send('take'); await asyncio.sleep(.12); good+=any(e=={'ev':'take','ok':True} for e in y.ev); x=y
    chk(good==60,'nhận lại %d/60'%good); chk(c.poll() is None,'lõi còn sống'); c.terminate(); c.wait(); l=L(); chk('AddressSanitizer' not in l,'không lỗi bộ nhớ'); 
    if 'AddressSanitizer' in l: print(l[l.index('AddressSanitizer'):][:1500])
    print('hold: %d đúng, %d hỏng'%tuple(ok))
asyncio.run(main()); sys.exit(1 if ok[1] else 0)
