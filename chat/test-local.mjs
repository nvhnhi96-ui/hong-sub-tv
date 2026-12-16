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
ok(!(await readPass('x.y','k123')),'bad pass refused');
const bad=await W.fetch(new Request('https://c/ws?t=zz',{headers:{Upgrade:'websocket'}}),env); ok(bad.status===401,'no pass 401');
const a=await conn(A,'An'), b=await conn(B,'Bình');
ok(last(a,'state').friends.length===0,'A state on connect');
await say(a,{t:'msg',to:B,x:'hi'}); ok(last(a,'err')&&/bạn bè/.test(last(a,'err').e),'cannot message non-friend');
await say(a,{t:'req',to:B}); ok(last(b,'state').reqIn[0].pid===A && last(b,'state').reqIn[0].name==='An','B sees request from An');
ok(last(a,'state').reqOut[0].name==='Bình','A sees pending to Bình');
await say(b,{t:'acc',pid:A}); ok(last(a,'state').friends[0].pid===B&&last(a,'state').friends[0].on===1,'friends, B online');
await say(a,{t:'msg',to:B,x:'Chào đm vào www.x.com',c:'c1'}); const m=last(b,'msg'); ok(m&&m.m.x==='Chào ** vào [link]','B gets filtered message');
ok(last(b,'state').friends.length===1,'B has 1 friend');
b.out=[]; await hub.webSocketMessage(b,JSON.stringify({t:'hist',pid:A})); ok(last(b,'hist').ms.length===1,'history');
// unread
b.close(); await hub.webSocketClose(b); ok(last(a,'state').friends[0].on===0,'A told B offline');
await say(a,{t:'msg',to:B,x:'còn đó không'});
const b2=await conn(B,'Bình'); ok(last(b2,'state').friends[0].un===2,'B has 2 unread');
await say(b2,{t:'read',pid:A}); ok(last(a,'seen'),'A told seen');
// a code the hub never saw: "not found", honggame.store not asked (audit 16/12/2026; more in test-limits.mjs)
await say(a,{t:'req',to:C}); ok(/Không tìm thấy/.test(last(a,'err').e)&&!last(a,'state').reqOut.some(x=>x.pid===C),'unknown player: not found, website not asked');
// report + block
await say(b2,{t:'rep',pid:A,mid:m.m.id,why:'chửi'}); ok(last(b2,'reported'),'reported');
await say(b2,{t:'block',pid:A}); ok(last(b2,'state').friends.length===0&&last(b2,'state').blocked[0].pid===A,'block removes friend');
await say(a,{t:'req',to:B}); ok(/Không kết bạn/.test(last(a,'err').e),'blocked cannot request');
const rp=await (await W.fetch(new Request('https://c/admin/reports?key=k123'),env)).json(); ok(rp.reports.length===1&&rp.reports[0].x.includes('Chào'),'admin sees report');
ok((await W.fetch(new Request('https://c/admin/reports?key=no'),env)).status===403,'admin key needed');
await W.fetch(new Request('https://c/admin/ban?key=k123',{method:'POST',body:JSON.stringify({pid:A,on:1})}),env);
ok(a.readyState===3,'ban closes socket');
const re=await W.fetch(new Request('https://c/ws?t='+encodeURIComponent(await pass(A,'An')),{headers:{Upgrade:'websocket'}}),env); ok(re.status===403,'banned cannot connect');
// rate
await say(b2,{t:'unblock',pid:A});
for(let i=0;i<25;i++) await say(b2,{t:'msg',to:C,x:'x'});
await hub.alarm(); ok(true,'alarm runs');
