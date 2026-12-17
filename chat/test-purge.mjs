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
const A='aaaaaaaaaa',B='bbbbbbbbbb',C='cccccccccc',D='dddddddddd';
// 17/12/2026: a player deletes the profile in the app -> honggame.store calls /admin/purge {pid} before deleting its own rows
const rows=(q,...p)=>db.prepare(q).all(...p);
const purge=async(pid,key='k123')=>W.fetch(new Request('https://c/admin/purge?key='+key,{method:'POST',body:JSON.stringify({pid})}),env);
let fail=0; const t=(c,m)=>{ if(!c) fail++; ok(c,m); };

const a=await conn(A,'An'), b=await conn(B,'Bình'), c=await conn(C,'Chi'), d=await conn(D,'Duy');
// A and B are friends and have talked; C has asked A; A has blocked D; D has blocked A; B reported a message of A; A reported B
await say(a,{t:'req',to:B}); await say(b,{t:'acc',pid:A});
await say(a,{t:'msg',to:B,x:'chào Bình',c:'c1'}); await say(b,{t:'msg',to:A,x:'chào An',c:'c2'});
const mA=last(b,'msg').m;
await say(c,{t:'req',to:A});
await say(a,{t:'block',pid:D}); await say(d,{t:'block',pid:A});
await say(b,{t:'rep',pid:A,mid:mA.id,why:'thử'}); await say(a,{t:'rep',pid:B,why:'thử lại'});
// B and C are friends too and talk: nothing of theirs may go
await say(b,{t:'req',to:C}); await say(c,{t:'acc',pid:B}); await say(b,{t:'msg',to:C,x:'riêng của B và C',c:'c3'});
// the room: A and B write, C reports A's message
await say(a,{t:'rjoin'}); await say(b,{t:'rjoin'}); await say(c,{t:'rjoin'});
await say(a,{t:'rmsg',x:'An trong phòng',c:'r1'}); await say(b,{t:'rmsg',x:'Bình trong phòng',c:'r2'});
const rA=rows('SELECT id FROM room WHERE f=?',A)[0].id, rB=rows('SELECT id FROM room WHERE f=?',B)[0].id;
await say(c,{t:'rrep',id:rA}); await say(a,{t:'rrep',id:rB});
t(rows('SELECT 1 FROM msg WHERE k=?',A+'|'+B).length===2&&rows('SELECT 1 FROM fr WHERE a=? OR b=?',A,A).length>=2&&rows('SELECT 1 FROM room WHERE f=?',A).length===1,'before: A has friends, messages and a room message');

t((await purge(A,'no')).status===403,'purge needs the key');
t((await purge('nope')).status===200&&(await (await purge('nope')).json()).ok===false,'a bad code deletes nothing');
t(rows('SELECT 1 FROM msg WHERE k=?',A+'|'+B).length===2,'still everything there');

b.out=[]; c.out=[];
const r=await (await purge(A)).json();
t(r.ok===true,'purge answers ok');
t(a.readyState===3,"the player's socket is closed");
t(rows('SELECT 1 FROM users WHERE pid=?',A).length===0,'the player is gone from users');
t(rows('SELECT 1 FROM msg WHERE k LIKE ? OR k LIKE ?',A+'|%','%|'+A).length===0,'private conversations gone');
t(rows('SELECT 1 FROM fr WHERE a=? OR b=?',A,A).length===0,'friendships and requests gone');
t(rows('SELECT 1 FROM rd WHERE a=? OR b=?',A,A).length===0,'read marks gone');
t(rows('SELECT 1 FROM blk WHERE a=?',A).length===0,"the player's own block list gone");
t(rows('SELECT 1 FROM blk WHERE a=? AND b=?',D,A).length===1,"another player's block of this code stays");
t(rows('SELECT 1 FROM room WHERE f=?',A).length===0&&rows('SELECT 1 FROM room WHERE f=?',B).length===1,"the player's room messages gone, others stay");
t(rows('SELECT 1 FROM rrep WHERE id=? OR by=?',rA,A).length===0,'room reports of and by the player gone');
t(rows('SELECT 1 FROM rep WHERE pid=?',A).length===0,"reports about the player's messages gone");
// A made two reports about B (one in private, one from the room): both stay for the shop, without A's code
t(rows("SELECT 1 FROM rep WHERE pid=? AND by=''",B).length===2&&rows('SELECT 1 FROM rep WHERE by=?',A).length===0,'reports the player made stay, without the code');
t(rows('SELECT 1 FROM msg WHERE k=?',B+'|'+C).length===1&&rows('SELECT 1 FROM fr WHERE (a=? AND b=?) OR (a=? AND b=?)',B,C,C,B).length===2,'two other players keep their friendship and messages');
t(last(b,'state')&&!last(b,'state').friends.some(x=>x.pid===A)&&last(b,'state').friends.some(x=>x.pid===C),'the friend who is online gets the new list at once');
t(last(c,'state')&&!last(c,'state').reqOut.some(x=>x.pid===A),'the pending request disappears for the one who asked');
t(last(b,'rdel')&&last(b,'rdel').id===rA,'people in the room see the message go');
b.out=[]; await say(b,{t:'hist',pid:A}); t(!last(b,'hist')||last(b,'hist').ms.length===0,'the old conversation cannot be read again');
t((await (await purge(A)).json()).ok===true,'a second purge is fine');

// a new profile on the same device has the same code: it starts empty, and D's block still holds
const a2=await conn(A,'An hai');
t(last(a2,'state').friends.length===0&&last(a2,'state').reqIn.length===0&&last(a2,'state').blocked.length===0,'the same code comes back empty');
await say(a2,{t:'req',to:D}); t(/Không kết bạn/.test((last(a2,'err')||{}).e||''),'the block by another player still holds');

// a banned player cannot wash the ban away by deleting the profile
await W.fetch(new Request('https://c/admin/ban?key=k123',{method:'POST',body:JSON.stringify({pid:B,on:1})}),env);
t((await (await purge(B)).json()).ok===true,'purge of a banned player');
const u=rows('SELECT * FROM users WHERE pid=?',B)[0];
t(u&&u.ban===1&&u.name===''&&u.pic==='','the ban stays on a row with nothing else in it');
t(rows('SELECT 1 FROM fr WHERE a=? OR b=?',B,B).length===0&&rows('SELECT 1 FROM msg WHERE k LIKE ? OR k LIKE ?',B+'|%','%|'+B).length===0,"the banned player's data is gone all the same");
const re=await W.fetch(new Request('https://c/ws?t='+encodeURIComponent(await pass(B,'Bình')),{headers:{Upgrade:'websocket'}}),env);
t(re.status===403,'still banned after the purge');
console.log(fail?('FAILED: '+fail):'purge: all ok'); process.exit(fail?1:0);
