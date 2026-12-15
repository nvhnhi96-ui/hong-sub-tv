import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
process.removeAllListeners('warning');
let src=fs.readFileSync(''+new URL('./src/index.js',import.meta.url).pathname+'','utf8').replace("import { DurableObject } from 'cloudflare:workers';","class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env;}}");
fs.writeFileSync('/tmp/chat_mod.mjs',src);
globalThis.WebSocketRequestResponsePair=class{constructor(a,b){}};
class FakeWS{constructor(){this.readyState=1;this.out=[];this.att=null;this.tags=[];} send(s){this.out.push(JSON.parse(s));} close(){this.readyState=3;} serializeAttachment(a){this.att=a;} deserializeAttachment(){return this.att;}}
globalThis.WebSocketPair=class{constructor(){this[0]=new FakeWS();this[1]=new FakeWS();}};
const RealResponse=Response;
globalThis.Response=class extends RealResponse{constructor(b,o={}){const st=o.status===101?200:o.status; super(b,{...o,status:st}); this.ws=o.webSocket; this.st=o.status;}};
const {default:W,Hub,readPass}=await import('/tmp/chat_mod.mjs');
const db=new DatabaseSync(':memory:');
const socks=[];
const ctx={storage:{sql:{exec(q,...a){const st=db.prepare(q); let rows=[]; if(/^\s*(SELECT|WITH)/i.test(q)) rows=st.all(...a); else st.run(...a); return {toArray(){return rows.map(r=>({...r}));}};}},getAlarm:async()=>null,setAlarm:async()=>{}},
 getWebSockets(tag){return socks.filter(w=>w.readyState===1&&(!tag||w.tags.includes(tag)));}, acceptWebSocket(w,t){w.tags=t;socks.push(w);}, setWebSocketAutoResponse(){}, blockConcurrencyWhile:async f=>f()};
const env={KEY:'k123',WP:'x'};
globalThis.fetch=async(u,o)=>new RealResponse(JSON.stringify({ok:true,name:'Người Lạ',av:'cat',pic:'',fr:'',gold:0}),{status:200});
const hub=new Hub(ctx,env); await new Promise(r=>setTimeout(r,10));
env.HUB={idFromName:()=>1,get:()=>hub};
async function pass(pid,name){const body=Buffer.from(JSON.stringify({p:pid,n:name,a:'pad',i:'',f:'',g:0,e:Date.now()/1000+3600})).toString('base64url');const k=await crypto.subtle.importKey('raw',new TextEncoder().encode('k123'),{name:'HMAC',hash:'SHA-256'},false,['sign']);return body+'.'+Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(body))).toString('base64url');}
async function conn(pid,name){const r=await W.fetch(new Request('https://c/ws?t='+encodeURIComponent(await pass(pid,name)),{headers:{Upgrade:'websocket'}}),env); return socks[socks.length-1];}
const ok=(c,m)=>console.log((c?'OK   ':'FAIL ')+m);
const last=(w,t)=>[...w.out].reverse().find(o=>o.t===t);
const say=(w,o)=>hub.webSocketMessage(w,JSON.stringify(o));
const A='aaaaaaaaaa',B='bbbbbbbbbb',C='cccccccccc';
const a=await conn(A,'An'), b=await conn(B,'Bình'), c=await conn(C,'Chi');
await say(a,{t:'rinfo'}); ok(last(a,'rinfo')&&last(a,'rinfo').n===0,'rinfo n=0');
await say(a,{t:'rjoin'}); await say(b,{t:'rjoin'});
ok(last(a,'room')&&last(a,'room').ms.length===0&&last(b,'room').n===2,'join, n=2');
await say(a,{t:'rmsg',x:'chào mọi người, vào www.abc.com nhé 0909123456',c:'c1'});
const m1=last(b,'rmsg'); ok(m1&&/\[link\]/.test(m1.m.x)&&/\[số điện thoại\]/.test(m1.m.x)&&m1.u.name==='An','b gets cleaned msg with card');
ok(last(a,'rmsg')&&last(a,'rmsg').c==='c1','sender gets ack');
ok(!last(c,'rmsg'),'not joined c gets nothing');
await say(a,{t:'rmsg',x:'nhanh'}); ok(/nhanh quá/.test(last(a,'err').e),'gap limit');
// block: b blocks a -> b no longer gets a's msgs, history hides
await say(b,{t:'block',pid:A});
hub.rate.clear(); await say(a,{t:'rmsg',x:'tin 2'});
ok(last(b,'rmsg').m.id===m1.m.id,'blocked: b does not get a msg');
await say(b,{t:'rjoin'}); ok(last(b,'room').ms.length===0,'blocked: b history hides a');
await say(b,{t:'unblock',pid:A});
await say(c,{t:'rjoin'}); ok(last(c,'room').ms.length===2&&last(c,'room').us[A].name==='An','c history 2 msgs + cards');
// reports: 3 reporters hide
const id=m1.m.id; const d=await conn('dddddddddd','Dung'); await say(d,{t:'rjoin'});
await say(b,{t:'rrep',id}); await say(c,{t:'rrep',id}); ok(!last(c,'rdel'),'2 reports: still shown');
await say(d,{t:'rrep',id}); ok(last(c,'rdel')&&last(c,'rdel').id===id,'3 reports: hidden for all');
await say(a,{t:'rrep',id}); // own msg ignored
await say(c,{t:'rjoin'}); ok(last(c,'room').ms.length===1,'hidden not in history');
// admin
const key='k123';
let r=await (await W.fetch(new Request('https://c/admin/room?key='+key),env)).json(); ok(r.ok&&r.ms.length===2&&r.ms.find(x=>x.id===id).del===2&&r.ms.find(x=>x.id===id).reps===3,'admin room list');
const post=(o)=>W.fetch(new Request('https://c/admin/ban?key='+key,{method:'POST',body:JSON.stringify(o)}),env).then(r=>r.json());
await post({rdel:id,on:0}); ok(last(c,'rback')&&last(c,'rback').id===id,'admin show again');
await post({mute:A,mins:60}); hub.rate.clear(); await say(a,{t:'rmsg',x:'xin chào'}); ok(/tạm khóa chat chung/.test(last(a,'err').e),'muted cannot send');
await post({mute:A,mins:0}); hub.rate.clear(); await say(a,{t:'rmsg',x:'xin chào'}); ok(last(c,'rmsg').m.x==='xin chào','unmuted can send');
await post({pin:'Nội quy: nói chuyện lịch sự'}); ok(last(c,'rpin').pin.startsWith('Nội quy'),'pin pushed');
await post({roomoff:1}); ok(last(c,'roff').off===1,'room off pushed'); hub.rate.clear(); await say(a,{t:'rmsg',x:'x'}); ok(/tạm nghỉ/.test(last(a,'err').e),'room off blocks send');
await post({roomoff:0});
// leave
await say(c,{t:'rleave'}); const n0=c.out.length; hub.rate.clear(); await say(a,{t:'rmsg',x:'sau khi rời'}); ok(c.out.length===n0,'left room: no msg');
// history paging
for(let i=0;i<70;i++){ hub.rate.clear(); await say(b,{t:'rmsg',x:'m'+i}); }
await say(c,{t:'rjoin'}); const rm=last(c,'room'); ok(rm.ms.length===50&&rm.more===1,'page 50 + more');
await say(c,{t:'rhist',before:rm.ms[0].id}); const rh=last(c,'rhist'); ok(rh.ms.length>0&&rh.ms[rh.ms.length-1].id<rm.ms[0].id,'older page');
const rep=await (await W.fetch(new Request('https://c/admin/reports?key='+key),env)).json(); ok(rep.reports.some(x=>x.room===1),'room reports in admin reports');
await hub.alarm(); ok(true,'alarm ok');
