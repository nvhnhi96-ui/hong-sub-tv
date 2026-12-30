"""temporary: time of every callback and canvas call while "Xem thử" starts"""
import sys, pathlib; BR = sys.argv[1]; sys.argv = ['x', '--browser', BR, 'ios/web/index.html']
exec(open(pathlib.Path(__file__).resolve().parent / 'nut.py', encoding='utf8').read().split("\nif __name__")[0])
W0 = """(function(){ var L=window.__cb=[], C=window.__cv={}, now=function(){ return performance.now(); };
function wrap(f,k){ if(typeof f!=='function') return f; return function(){ var t=now(); try{ return f.apply(this,arguments); }finally{ var d=now()-t; if(d>150) L.push([Math.round(t),Math.round(d),k,String(f).replace(/\\s+/g,' ').slice(0,220)]); } }; }
['setTimeout','setInterval','requestAnimationFrame'].forEach(function(k){ var o=window[k]; window[k]=function(f){ var a=[].slice.call(arguments); a[0]=wrap(f,k); return o.apply(window,a); }; });
var MO=window.MutationObserver; window.MutationObserver=function(f){ return new MO(wrap(f,'MutationObserver')); }; window.MutationObserver.prototype=MO.prototype;
var th=Promise.prototype.then; Promise.prototype.then=function(a,b){ return th.call(this,wrap(a,'then'),wrap(b,'then')); };
var P=CanvasRenderingContext2D.prototype; ['drawImage','getImageData','putImageData','measureText','fillText','clearRect','fillRect'].forEach(function(k){ var o=P[k]; P[k]=function(){ var t=now(); try{ return o.apply(this,arguments); }finally{ var d=now()-t, c=C[k]||(C[k]=[0,0,0]); c[0]++; c[1]+=d; c[2]=Math.max(c[2],d); if(d>200) L.push([Math.round(t),Math.round(d),k,(arguments[0]&&arguments[0].tagName||'')+' '+this.canvas.width+'x'+this.canvas.height]); } }; });
['toDataURL','toBlob'].forEach(function(k){ var o=HTMLCanvasElement.prototype[k]; HTMLCanvasElement.prototype[k]=function(){ var t=now(); try{ return o.apply(this,arguments); }finally{ var d=now()-t; if(d>100) L.push([Math.round(t),Math.round(d),k,this.width+'x'+this.height]); } }; });
['getBoundingClientRect','getClientRects'].forEach(function(k){ var o=Element.prototype[k]; Element.prototype[k]=function(){ var t=now(), r=o.apply(this,arguments), d=now()-t; if(d>200) L.push([Math.round(t),Math.round(d),k,this.id||this.className]); return r; }; }); })();\n"""
INIT = W0.replace('%', '%%') + INIT


async def m():
    async with async_playwright() as p:
        b = await getattr(p, BR).launch(); w, pg = await start(b, {L + 'regionSet': True})
        await pg.evaluate("()=>{ __cb.length=0; window.__t0=performance.now(); window.__gap=[]; var l=performance.now(); setInterval(function(){ var n=performance.now(), d=n-l; l=n; if(d>400) __gap.push([Math.round(l-__t0),Math.round(d)]); },50); }")
        await pg.evaluate("document.querySelector('#n-home [data-k=demo]').click()"); await pg.wait_for_timeout(26000)
        print('ĐỨNG', await pg.evaluate("__gap.slice(0,20)"))
        for x in await pg.evaluate("__cb.map(x=>[x[0]-Math.round(__t0)].concat(x.slice(1))).sort((a,b)=>b[1]-a[1]).slice(0,22)"): print('  ', x)
        print('CANVAS', await pg.evaluate("Object.keys(__cv).map(k=>k+' '+__cv[k][0]+' lần, '+Math.round(__cv[k][1])+' ms, lâu nhất '+Math.round(__cv[k][2]))")); await b.close()
asyncio.run(m())
