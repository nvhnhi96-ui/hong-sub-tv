/* 29/12/2026 (shop: "giải quyết dứt điểm vấn đề bộ đọc này… vẫn nhận nhầm biểu tượng hay nút thành số"): Apple's reader gives a
   button or an icon beside a label as whatever letters it looks like ("WHATUP 62", "MOBILE PHONE G°", "8 PAUSE", "RUNO"). No
   list of such letters is ever complete, so the picture decides: beside the label's words, a shape that stands out both over
   the top and under the foot of its capitals is no letter and no digit. What was read there goes, and the box ends before it.
   l: a line of the reader (t text, w words [from, to, x0, x1]); gives {t,w,xl,xr} (xl, xr: where the icons end and begin) or null */
var icCv=document.createElement('canvas'), icG=icCv.getContext('2d',{willReadFrequently:true});
/* a grey picture w x h out of the points of a canvas: the step sx, sy in points of the canvas; one step above 1: the mean of what it covers */
function icScale(d,W,H,x0,y0,sx,sy,w,h){
  var G=new Float32Array(W*H), T=new Float32Array(w*H), L=new Uint8Array(w*h), o, x, y, i; for(o=0;o<W*H;o++) G[o]=(d[o*4]*77+d[o*4+1]*150+d[o*4+2]*29)/256;
  var tab=function(n,a,s,M){ var R=[]; for(var i=0;i<n;i++){ var q=[], c=a+(i+0.5)*s-0.5, r=Math.max(1,s), sum=0, j; for(j=Math.ceil(c-r);j<c+r;j++){ var v=1-Math.abs(j-c)/r; if(v>0){ q.push(Math.max(0,Math.min(M-1,j)),v); sum+=v; } } for(j=1;j<q.length;j+=2) q[j]/=sum; R.push(q); } return R; };
  var A=tab(w,x0,sx,W), B=tab(h,y0,sy,H), q, v; for(y=0;y<H;y++) for(x=0;x<w;x++){ q=A[x]; v=0; for(i=0;i<q.length;i+=2) v+=G[y*W+q[i]]*q[i+1]; T[y*w+x]=v; }
  for(y=0;y<h;y++){ q=B[y]; for(x=0;x<w;x++){ v=0; for(i=0;i<q.length;i+=2) v+=T[q[i]*w+x]*q[i+1]; L[y*w+x]=v; } } return L;
}
/* a short label with a dot, a star or a dash of its own before or after it, a space or a dot's width away: signs of an icon, no words */
function natTrim(l){ var s=l.t, ws=l.w||[], n=ws.length; if(!n||n>6||!/^[^a-zà-ỹ]*[A-Z0-9À-Ỹ]/.test(s)||!/[A-Za-zÀ-ỹ]{2}/.test(s)) return null; var a=/^(?:[•●·°*|$+=~^_<>«»©®™■□▪◆○◉⊙:.,-]+\s+|[•●·°*|©®■□▪◆○◉⊙]+)(?=[A-Z0-9"À-Ỹ])/.exec(s), b=/(?:\s+[•●·°*|$+=~^_<>«»©®™■□▪◆○◉⊙:.,–—-]+|\s*[•●·°*|©®■□▪◆○◉⊙]+)$/.exec(s); if(b&&/\.\.\.$|…$/.test(s)&&!/[•●*]/.test(b[0])) b=null; if(!a&&!b) return null;
  var from=a?a[0].length:0, to=b?b.index:s.length; ws=ws.filter(function(q){ return q[0]>=from&&q[1]<=to; }); if(!ws.length||to-from<2) return null; return {t:s.slice(from,to),w:ws.map(function(q){ return [q[0]-from,q[1]-from,q[2],q[3]]; }),a:!!a,b:!!b}; }
function natIco(src,W,H,l){
  var ws=l.w||[], s=l.t, sw=src.videoWidth||src.naturalWidth||src.width||W, sh=src.videoHeight||src.naturalHeight||src.height||H; if(!ws.length||ws.length>8||s.length>48) return null;
  /* the words that are words for sure: the longest one tells how tall the capitals are */
  var R=-1, best=0, i; for(i=0;i<ws.length;i++){ var t=s.slice(ws[i][0],ws[i][1]), n=(t.match(/[A-Za-zÀ-ỹ]+/g)||['']).reduce(function(a,b){ return b.length>a.length?b:a; },'').length; if(t.length-n>2) n=0; if(n>=2&&/[A-ZÀ-ÝbdfhklĐ]/.test(t)) n+=n>=3?200:100; if(n>best){ best=n; R=i; } } if(best<2) return null;
  /* the first and the last sure word: an icon stands outside them (the "/" of "JUMP / CLIMB" is tall and deep too) */
  var sure=function(q){ return /[A-Za-zÀ-ỹ]{3}/.test(s.slice(q[0],q[1])); }, S=ws.filter(sure), wl=S.length?S[0]:ws[R], wr=S.length?S[S.length-1]:ws[R];
  var y0=Math.min(l.tl[1],l.tr[1])*H, y1=Math.max(l.bl[1],l.br[1])*H, th=y1-y0, cy=(y0+y1)/2, x0=Math.min(l.tl[0],ws[0][2])*W, x1=Math.max(l.tr[0],ws[ws.length-1][3])*W; if(!(th>5)) return null;
  var k=Math.min(2,26/th), X=Math.max(0,x0-th*1.9), X1=Math.min(W,x1+th*1.9), Y=Math.max(0,cy-th*1.05), Y1=Math.min(H,cy+th*1.05), w=Math.round((X1-X)*k), h=Math.round((Y1-Y)*k); if(w<16||h<12||w>2200) return null;
  /* taken one to one and scaled here: the canvas of Safari and that of Chrome each scale in their own way, and a round letter came out a point taller in one of them */
  var fx=sw/W, fy=sh/H, sx=Math.floor(X*fx), sy=Math.floor(Y*fy), cw0=Math.min(sw,Math.ceil(X1*fx)+1)-sx, ch0=Math.min(sh,Math.ceil(Y1*fy)+1)-sy; if(cw0<4||ch0<4) return null;
  icCv.width=cw0; icCv.height=ch0; icG.drawImage(src,sx,sy,cw0,ch0,0,0,cw0,ch0); var L=icScale(icG.getImageData(0,0,cw0,ch0).data,cw0,ch0,X*fx-sx,Y*fy-sy,(X1-X)*fx/w,(Y1-Y)*fy/h,w,h), x, y;
  var px=function(v){ return (v*W-X)*k; }, un=function(v){ return X+v/k; };
  /* the ground of each column: what is over and under the row, about it (a selected row fades from white to violet) */
  var e=Math.max(1,Math.round(h*0.05)), E=new Float32Array(w), bg=new Float32Array(w), r=Math.round(h*0.45), a, b, v; for(x=0;x<w;x++){ v=0; for(y=0;y<e;y++) v+=L[y*w+x]+L[(h-1-y)*w+x]; E[x]=v/(2*e); }
  for(x=0;x<w;x++){ v=[]; for(a=Math.max(0,x-r);a<=Math.min(w-1,x+r);a+=2) v.push(E[a]); v.sort(function(p,q){ return p-q; }); bg[x]=v[v.length>>1]; }
  /* how far the letters stand from it */
  var ra=Math.max(0,Math.round(px(ws[R][2]))), rb=Math.min(w-1,Math.round(px(ws[R][3]))), D=[], mid=(cy-Y)*k, q=th*k*0.3; if(rb-ra<4) return null;
  for(x=ra;x<=rb;x++) for(y=Math.round(mid-q);y<=mid+q;y++) D.push(Math.abs(L[y*w+x]-bg[x])); D.sort(function(p,z){ return p-z; }); var C=D[Math.floor(D.length*0.9)]; if(C<28) return null; var tr=Math.max(14,C*0.42), ti=Math.max(12,C*0.16);
  /* top and foot of the capitals: the rows of that word; a tail ("p", "g") is few points and does not count as the foot */
  var rt=s.slice(ws[R][0],ws[R][1]), caps=rt.length>=4&&rt===rt.toUpperCase(), cr=(rb-ra)/rt.length, ia=caps?Math.round(ra+cr*1.15):ra, ib=caps?Math.round(rb-cr*1.15):rb;   /* in capitals every letter tells: without the two at its ends, where an icon read as a letter may be ("THEAVY") */
  var row=[], mx=0, inn=function(y,x,m){ return Math.abs(L[y*w+x]-bg[x])>m; }; for(y=0;y<h;y++){ v=0; for(x=ia;x<=ib;x++) if(inn(y,x,tr)) v++; row.push(v); if(Math.abs(y-mid)<q) mx=Math.max(mx,v); } if(mx<3) return null;
  var up=Math.round(mid), dn=up, tol=Math.round(th*k*0.2), z8; for(y=up-1,z8=0;y>=0&&z8<=tol;y--) if(row[y]>0&&row[y]>=mx*0.06){ up=y; z8=0; } else z8++; for(y=dn+1,z8=0;y<h&&z8<=tol;y++) if(row[y]>=mx*0.3){ dn=y; z8=0; } else z8++; if(best<100) up=Math.max(0,Math.round(up-(dn-up)*0.42));   /* only small letters: a capital stands higher */ var cap=dn-up+1; if(cap<6||cap>h*0.8) return null;
  /* pieces along the row, in the band of the letters and a little round it: apart when a blank strip is between them */
  var col=new Uint8Array(w), g=Math.max(2,Math.round(cap*0.17)), P=[], st=-1, last=-9, yA=Math.max(0,up-Math.round(cap*0.35)), yB=Math.min(h-1,dn+Math.round(cap*0.35)); for(x=0;x<w;x++){ v=0; for(y=yA;y<=yB;y++) if(inn(y,x,ti)) v++; col[x]=v>=Math.max(1,cap*0.09)?1:0; }
  var xl=null, xr=null;
  /* what the reader made of a piece: its characters */
  /* characters of the words a piece is a good part of, and the signs written right after them */
  var near=function(p){ var n=0, z=''; ws.forEach(function(q){ var a=px(q[2]), b=px(q[3]), c=Math.min(b,p[1])-Math.max(a,p[0]); if(c>(b-a)*0.4||c>(p[1]-p[0])*0.6){ n+=q[1]-q[0]; z+=s.slice(Math.max(0,q[0]-1),q[1]+1); } }); return [n,z]; };
  var on=function(p){ var o=''; ws.forEach(function(q){ var a=px(q[2]), n=q[1]-q[0], cw=(px(q[3])-a)/Math.max(1,n); for(var j=0;j<n;j++){ var c=a+cw*(j+0.5); if(c>=p[0]-1&&c<=p[1]+1) o+=s[q[0]+j]; } }); return o; };
  var m=Math.max(1.9,cap*0.105), ext=function(p){ var u=up, f=dn, z, hole=Math.max(1,Math.round(cap*0.14)), c=function(y){ var n=0; for(var x=p[0];x<=p[1];x++) if(inn(y,x,ti)) n++; return n; }; for(y=up-1,z=0;y>=0&&z<=hole;y--) if(c(y)>=2){ u=y; z=0; } else z++; for(y=dn+1,z=0;y<h&&z<=hole;y++) if(c(y)>=2){ f=y; z=0; } else z++; return [u,f]; }, cwR=(px(ws[R][3])-px(ws[R][2]))/rt.length, isIc=function(p){ var pw=p[1]-p[0]+1; if(pw<cap*0.42||pw>cap*2.9) return false; var e9=ext(p), u=e9[0], f=e9[1]; if(/^[A-Za-zÀ-ỹ]{3,}$/.test(on(p))&&!(up-u>=m*1.8&&f-dn>=m*1.8)) return false;   /* round letters stand a point over and under the others ("USE") */
    if(f-u>=cap*2.7) return false; var A9=up-u>=m, B9=f-dn>=m; if(A9&&B9) return true;
    /* out at one side only: enough where it was read as capitals or digits, none of which does that; or far wider than what was read there */
    var c9=on(p), N9=near(p); if(c9.length>2) return false; if((up-u>=m*1.5||f-dn>=m*1.5)&&/^[A-Z0-9]*$/.test(c9)&&!/[QJ,;:()\[\]{}@&$|\/"'“”‘’]/.test(N9[1])&&(c9||pw>cap*0.8)) return true;
    return N9[0]===1&&!/[a-z]/.test(N9[1].replace(/^.? | .?$/g,''))&&!/[^A-Za-z0-9 ]/.test(N9[1])&&pw>cap*1.25; };
  var wa=px(wl[2]), wb=px(wr[3]), ca=(px(wl[3])-wa)/(wl[1]-wl[0]), cb=(wb-px(wr[2]))/(wr[1]-wr[0]);
  /* over a scene (leaves behind the row) faint shapes join the icon with what is round it: looked at again with the clear ones only */
  for(var ps=0;ps<2;ps++){ if(ps){ if(xl!=null||xr!=null) break; ti=Math.max(ti,C*0.36); P=[]; st=-1; last=-9; for(x=0;x<w;x++){ v=0; for(y=yA;y<=yB;y++) if(inn(y,x,ti)) v++; col[x]=v>=Math.max(1,cap*0.09)?1:0; } }
  for(x=0;x<w;x++) if(col[x]){ if(x-last>g){ if(st>=0) P.push([st,last]); st=x; } last=x; } if(st>=0) P.push([st,last]);
  P.forEach(function(p){ var c=(p[0]+p[1])/2; if(c>wa+Math.max(ca*2.2,cap*0.6)&&c<wb-Math.max(cb*2.2,cap*0.6)) return; if(!isIc(p)) return; if(c<=(wa+wb)/2){ if(xl==null||p[1]>xl) xl=p[1]+1; } else if(xr==null||p[0]<xr) xr=p[0]; }); }
  /* one word of the reader with a blank in it far wider than between its letters: its box took the icon in, with a letter for it or
     without. Not when what is past the blank is of a letter's size ("GRADEA": a space the reader missed) */
  var en=window.hsEnW||function(){ return 0; }, G9=[], a9, gp=function(q,dir){ var a=px(q[2])-1, b=px(q[3])+1, t=s.slice(q[0],q[1]), I=P.filter(function(p){ var c=(p[0]+p[1])/2; return c>a&&c<b; }), j, x; if(I.length<2||t.length<2) return null;
    if(!G9.length){ var on0=0, z0=0; G9.push(0); for(x=Math.round(a+(b-a)*0.05);x<b;x++){ var v=0; for(y=up;y<=dn;y++) if(inn(y,x,tr)) v++; if(v){ if(on0&&z0) G9.push(z0); on0=1; z0=0; } else z0++; } G9.sort(function(p,q){ return p-q; }); } var lim=Math.max(cap*0.42,G9[G9.length>>1]*2.2), full=/^[A-Za-z'’]+$/.test(t)&&en(t)>0;
    var bad9=function(L){ var p=[L[0][0],L[L.length-1][1]], e=ext(p), z=p[1]-p[0]+1; if(full) return true; if(L.length>3) return false; var k=dir<0?t.slice(1):t.slice(0,-1), k2=dir<0?t.slice(2):t.slice(0,-2); if(!(up-e[0]>=m||e[1]-dn>=m||z>cap*1.2)) return false; return en(k)>0||k2.length>1&&en(k2)>0||!/^[A-Za-z'’]+$/.test(t)&&/^[A-Za-z'’]{2,}$/.test(k); };
    if(dir>0){ for(j=1;j<I.length;j++) if(I[j][0]-I[j-1][1]-1>=lim&&I[j-1][1]-I[0][0]>cap*0.8) return bad9(I.slice(j))?I[j][0]:null; }
    else for(j=I.length-1;j>0;j--) if(I[j][0]-I[j-1][1]-1>=lim&&I[I.length-1][1]-I[j][0]>cap*0.8) return bad9(I.slice(0,j))?I[j-1][1]+1:null; return null; };
  var one=wl===wr, g1=xr==null&&!(one&&xl!=null)?gp(wr,1):null, g0=null; G9=[]; if(xl==null&&!(one&&xr!=null)) g0=gp(wl,-1); if(g1!=null&&g0!=null&&wl===wr){ if(g1-px(wl[2])>=px(wl[3])-g0) g0=null; else g1=null; }   /* one word cut at both sides: its wider part is the word */
  if(g1!=null) xr=g1; if(g0!=null) xl=g0;
  if(xl==null&&xr==null) return null; if(xl!=null&&xr!=null&&xr-xl<cap) return null;
  /* the characters that stand on an icon go. Another word past the icon: a row of buttons with their labels, not for here */
  /* a word that touches the icon ("THEAVY", "RUNO", "•GAME"): how many of its characters are the icon's. n: by their place. The
     reader's box of a word often takes the icon in without a letter for it: a whole English word stays whole, one that is a word
     without them loses them; a name goes by its letters counted in the picture */
  var part=function(t,n,dir,q){ var cutN=function(k){ return dir<0?t.slice(k):t.slice(0,t.length-k); }, w=function(x){ return /^[A-Za-z'’]+$/.test(x)?en(x):-1; }, f=w(t), c, k; if(f>0) return 0;
    if(f<0){ c=/^[A-Za-z'’]+$/.test(t)?[1]:[n,1,2,3]; for(k=0;k<c.length;k++) if(c[k]>0&&c[k]<=3&&t.length-c[k]>=2&&w(cutN(c[k]))>0) return c[k]; } if(!/^[A-Za-z'’]+$/.test(t)&&/^[A-Za-z'’]+$/.test(cutN(n))) return n;
    var a=Math.max(0,Math.round(dir<0?xl:px(q[2]))), b=Math.min(w9-1,Math.round(dir<0?px(q[3]):xr-1)), ns=0, on1=0; for(var x=a;x<=b;x++){ var v=0; for(var y=up;y<=dn;y++) if(inn(y,x,tr)) v++; if(v>0){ if(!on1) ns++; on1=1; } else on1=0; } return ns>=t.length||n>1&&/^[A-Za-z'’]+$/.test(t)?0:n; }, w9=w;
  var from=0, to=s.length, bad=false; ws.forEach(function(q){ var a=px(q[2]), b=px(q[3]), n=q[1]-q[0], cw=(b-a)/Math.max(1,n), t=s.slice(q[0],q[1]), j;
    if(xl!=null&&a<xl-cw*0.3){ var nl=0; for(j=0;j<n;j++) if(a+cw*(j+0.5)<xl-cw*0.05) nl=j+1; if(b<=xl+cw*0.6||!P.some(function(p){ var c=(p[0]+p[1])/2; return c>xl&&c<b; })) nl=n; else if(nl&&nl<n) nl=part(t,nl,-1,q); if(nl){ if(nl===n?(n>4&&/^[A-Za-z]+$/.test(t)):nl>2) bad=true; from=Math.max(from,q[0]+nl); } }
    if(xr!=null&&b>xr+cw*0.3){ var nr=0; for(j=n-1;j>=0;j--) if(a+cw*(j+0.5)>xr+cw*0.05) nr=n-j; if(a>=xr-cw*0.6||!P.some(function(p){ var c=(p[0]+p[1])/2; return c<xr&&c>a; })) nr=n; else if(nr&&nr<n) nr=part(t,nr,1,q); if(nr){ if(nr===n?(n>4&&/^[A-Za-z]+$/.test(t)):nr>2) bad=true; to=Math.min(to,q[1]-nr); } } });
  if(bad||to-from<2) return null;
  if(xr!=null&&l.tr[0]*W>un(xr)+th*0.15){ var z9=ws[ws.length-1]; if(to>z9[1]) to=z9[1]; } if(xl!=null&&l.tl[0]*W<un(xl)-th*0.15&&from<ws[0][0]) from=ws[0][0];
  while(from<to&&!/[A-Za-z0-9À-ỹ"'“‘¿¡]/.test(s[from])) from++; while(to>from&&!/[A-Za-z0-9À-ỹ"'”’.!?…%)+]/.test(s[to-1])) to--;
  if(!/[A-Za-zÀ-ỹ]{2}/.test(s.slice(from,to))) return null;
  /* from the icon to the first letter is no text: the box begins at the letters */
  var XL=xl, XR=xr; if(xl!=null) P.some(function(p){ if(p[0]>=xl-1&&(p[0]+p[1])/2>xl){ XL=Math.max(xl,p[0]-cap*0.16); return true; } return false; }); if(xr!=null) P.slice().reverse().some(function(p){ if(p[1]<=xr+1&&(p[0]+p[1])/2<xr){ XR=Math.min(xr,p[1]+1+cap*0.16); return true; } return false; });
  var nw=[]; ws.forEach(function(q){ var a=Math.max(q[0],from), b=Math.min(q[1],to); if(b<=a) return; var cw=(q[3]-q[2])/Math.max(1,q[1]-q[0]), za=a>q[0]?Math.max(q[2]+cw*(a-q[0]),xl!=null?un(XL)/W:0):q[2], zb=b<q[1]?Math.min(q[3]-cw*(q[1]-b),xr!=null?un(XR)/W:1):q[3]; if(xl!=null) za=Math.max(za,un(XL)/W); if(xr!=null) zb=Math.min(zb,un(XR)/W); nw.push([a-from,b-from,za,zb]); });
  return nw.length?{t:s.slice(from,to),w:nw,xl:xl==null?null:un(XL),xr:xr==null?null:un(XR)}:null;
}
