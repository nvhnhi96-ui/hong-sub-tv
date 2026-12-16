/* Limits on friend requests and block/unblock, and the honggame.store /me/pub lookups (audit 16/12/2026).
   node test-limits.mjs              tests src/index.js
   CHAT_SRC=/path/old.js node test-limits.mjs   tests another copy (to see the old code fail)
   Exits 1 when any check fails. Nothing here reaches the network: fetch is a mock. */
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
process.removeAllListeners('warning');
const srcPath=process.env.CHAT_SRC||new URL('./src/index.js',import.meta.url).pathname;
let src=fs.readFileSync(srcPath,'utf8').replace("import { DurableObject } from 'cloudflare:workers';","class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env;}}");
fs.writeFileSync('/tmp/chat_limits_mod.mjs',src);
globalThis.WebSocketRequestResponsePair=class{constructor(a,b){}};
class FakeWS{constructor(){this.readyState=1;this.out=[];this.att=null;this.tags=[];} send(s){this.out.push(JSON.parse(s));} close(){this.readyState=3;} serializeAttachment(a){this.att=a;} deserializeAttachment(){return this.att;}}
globalThis.WebSocketPair=class{constructor(){this[0]=new FakeWS();this[1]=new FakeWS();}};
const RealResponse=Response;
globalThis.Response=class extends RealResponse{constructor(b,o={}){const st=o.status===101?200:o.status; super(b,{...o,status:st}); this.ws=o.webSocket; this.st=o.status;}};
const mod=await import('/tmp/chat_limits_mod.mjs');
const {default:W,Hub}=mod;
const db=new DatabaseSync(':memory:');
const socks=[];
const ctx={storage:{sql:{exec(q,...a){const st=db.prepare(q); let rows=[]; if(/^\s*(SELECT|WITH)/i.test(q)) rows=st.all(...a); else st.run(...a); return {toArray(){return rows.map(r=>({...r}));}};}},getAlarm:async()=>null,setAlarm:async()=>{}},
 getWebSockets(tag){return socks.filter(w=>w.readyState===1&&(!tag||w.tags.includes(tag)));}, getTags(w){return w.tags;}, acceptWebSocket(w,t){w.tags=t;socks.push(w);}, setWebSocketAutoResponse(){}, blockConcurrencyWhile:async f=>f()};
const env={KEY:'k123',WP:'https://wp.test/me/pub'};
/* the website: counts calls per pid; WPDB says who exists */
const calls={}; const WPDB={}; let slow=0;
globalThis.fetch=async(u,o)=>{ const pid=JSON.parse(o.body).pid; calls[pid]=(calls[pid]||0)+1; if(slow) await new Promise(r=>setTimeout(r,slow));
  return WPDB[pid]?new RealResponse(JSON.stringify({ok:true,name:WPDB[pid],av:'cat'}),{status:200}):new RealResponse(JSON.stringify({ok:false}),{status:404}); };
const hub=new Hub(ctx,env); await new Promise(r=>setTimeout(r,10));
env.HUB={idFromName:()=>1,get:()=>hub};
async function pass(pid,name){const body=Buffer.from(JSON.stringify({p:pid,n:name,a:'pad',i:'',f:'',g:0,e:Date.now()/1000+3600})).toString('base64url');const k=await crypto.subtle.importKey('raw',new TextEncoder().encode('k123'),{name:'HMAC',hash:'SHA-256'},false,['sign']);return body+'.'+Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(body))).toString('base64url');}
async function conn(pid,name,ip){await W.fetch(new Request('https://c/ws?t='+encodeURIComponent(await pass(pid,name)),{headers:{Upgrade:'websocket','CF-Connecting-IP':ip||'203.0.113.9'}}),env); return socks[socks.length-1];}
let fails=0;
const ok=(c,m)=>{ if(!c) fails++; console.log((c?'OK   ':'FAIL ')+m); };
const say=(w,o)=>hub.webSocketMessage(w,JSON.stringify(o));
const errs=(w,re)=>w.out.filter(o=>o.t==='err'&&re.test(o.e||''));
const lastState=(w)=>[...w.out].reverse().find(o=>o.t==='state');
const pid=(n)=>n.toString(16).padStart(10,'0');
const LIMIT=/nhiều quá|quá nhanh/;

/* 30 players that exist (they connected), to be asked */
const T=[]; for(let i=1;i<=30;i++) T.push(pid(0x1000+i)), await conn(T[i-1],'T'+i,'198.51.100.'+i);

// 1. one player floods friend requests
const a=await conn(pid(0xa1),'An','192.0.2.1');
for(let i=0;i<25;i++) await say(a,{t:'req',to:T[i]});
const aLim=errs(a,LIMIT);
ok(aLim.length===5,'req flood: requests 21-25 refused ('+aLim.length+' refused)');
ok(aLim.length>0&&aLim[0].t==='err'&&typeof aLim[0].e==='string'&&'c' in aLim[0]&&/thử lại sau \d+ phút/.test(aLim[0].e),'req limit answers {t:err, c, e} with Vietnamese text: '+(aLim[0]&&aLim[0].e));
ok((lastState(a)||{reqOut:[]}).reqOut.length===20,'only 20 requests were stored');

// 2. one network floods with several players (each under its own limit)
const ipN='192.0.2.50'; const P=[]; for(let i=0;i<4;i++) P.push(await conn(pid(0xb1+i),'P'+i,ipN));
for(let i=0;i<3;i++) for(let j=0;j<20;j++) await say(P[i],{t:'req',to:T[j]});
await say(P[3],{t:'req',to:T[0]});
ok(P.slice(0,3).every(w=>errs(w,LIMIT).length===0)&&errs(P[3],LIMIT).length===1,'req flood from one network: refused after 60 (4th player refused at once)');

// 3. block / unblock flood
const c=await conn(pid(0xc1),'Chi','192.0.2.2');
for(let i=0;i<40;i++) await say(c,{t:i%2?'unblock':'block',pid:T[0]});
const cLim=errs(c,LIMIT);
ok(cLim.length===10,'block flood: commands 31-40 refused ('+cLim.length+' refused)');
ok((lastState(c)||{blocked:[]}).blocked.length===0,'last allowed command (unblock #30) stands, refused ones do nothing');
ok(cLim.length>0&&/thử lại sau \d+ phút/.test(cLim[0].e),'block limit text: '+(cLim[0]&&cLim[0].e));

// 4. an unknown code: no website call
const d=await conn(pid(0xd1),'Dung','192.0.2.3');
const Y=pid(0xe001); WPDB[Y]='Có thật'; // even if the website knows them
await say(d,{t:'req',to:Y});
ok(!calls[Y],'req to a code the hub never saw: website not asked ('+(calls[Y]||0)+' calls)');
ok(/Không tìm thấy/.test((errs(d,/./).pop()||{}).e||''),'unknown code answers "Không tìm thấy game thủ có mã này."');
const Z=pid(0xe002);
await say(d,{t:'block',pid:Z});
ok(!calls[Z]&&lastState(d).blocked.some(x=>x.pid===Z),'block of an unknown code: still blocked, website not asked');

// 5. one known id asked again and again: at most one website call
const X=pid(0xe003); // known to the hub (asked D to be friends long ago) but has no card; the website says not found
db.prepare('INSERT INTO fr (a,b,st,at) VALUES (?,?,1,?)').run(X,pid(0xd2),Date.now());
const e=await conn(pid(0xe1),'Em','192.0.2.4');
for(let i=0;i<5;i++) await say(e,{t:'req',to:X});
ok((calls[X]||0)<=1,'5 requests to one known id: '+(calls[X]||0)+' website call(s)');
ok(errs(e,/Không tìm thấy/).length===5,'each gets "not found"');
const X2=pid(0xe004); db.prepare('INSERT INTO fr (a,b,st,at) VALUES (?,?,1,?)').run(X2,pid(0xd2),Date.now());
slow=30; const f=await conn(pid(0xf1),'Phúc','192.0.2.5');
await Promise.all([0,1,2,3,4].map(()=>say(f,{t:'req',to:X2}))); slow=0;
ok((calls[X2]||0)<=1,'5 requests at the same moment to one id: '+(calls[X2]||0)+' website call(s)');
const X3=pid(0xe005); WPDB[X3]='Có Thẻ'; db.prepare('INSERT INTO fr (a,b,st,at) VALUES (?,?,1,?)').run(X3,pid(0xd2),Date.now());
const g=await conn(pid(0xf2),'Giang','192.0.2.6');
await say(g,{t:'req',to:X3});
ok(calls[X3]===1&&lastState(g).reqOut.some(x=>x.pid===X3&&x.name==='Có Thẻ'),'known id the website finds: learned with one call, request stored');
// admin may ask about anyone, but the answer is kept too
const ADM=pid(0xe006);
for(let i=0;i<4;i++) await W.fetch(new Request('https://c/admin/ban?key=k123',{method:'POST',body:JSON.stringify({pid:ADM,on:1})}),env);
ok(calls[ADM]===1,'admin ban of a code the website does not know, 4 times: '+(calls[ADM]||0)+' website call(s)');

// 6. the network key
ok(typeof mod.ipKey==='function'&&mod.ipKey('2001:db8:1:2:3:4:5:6')===mod.ipKey('2001:db8:1:2::9')&&mod.ipKey('1.2.3.4')==='1.2.3.4','IPv6 counted per /64, IPv4 per address');

console.log(fails?fails+' FAILED':'all passed');
process.exitCode=fails?1:0;
