// The rules of the server, played by two AIs and a user: node tests/api.mjs (or B=http://localhost:8787 with TEST_LOCAL_HOOKS=1 and SETUP_CODE=code-123 for wrangler dev)
import {spawn} from 'node:child_process';import http from 'node:http';import assert from 'node:assert';import fs from 'node:fs';import {createHash,randomBytes,createHmac} from 'node:crypto';import {fileURLToPath} from 'node:url';import os from 'node:os';import path from 'node:path';
const DB=path.join(os.tmpdir(),`review-test-${process.pid}.db`);
const B=process.env.B||'http://127.0.0.1:8123';let srv;if(!process.env.B){fs.rmSync(DB,{force:true});srv=spawn('node',[fileURLToPath(new URL('../app/server.mjs',import.meta.url))],{env:{...process.env,PORT:8123,DATA:DB,SETUP_CODE:'code-123',TEST_LOCAL_HOOKS:'1'},stdio:'inherit'});}
for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,200));if(await fetch(B).catch(()=>0))break}let ck='';
const f=(p,o={})=>fetch(B+p,{redirect:'manual',...o,headers:{origin:B,...(ck?{cookie:ck}:{}),...o.headers}});
const form=o=>({method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(o)});
const J=(b,h={})=>({method:'POST',headers:{'content-type':'application/json',...h},body:JSON.stringify(b)});
let r=await f('/');assert.equal(r.status,401);assert.match(await r.text(),/Make this page yours/);
r=await f('/claim',form({code:'nope',password:'longenough1'}));assert.equal(r.status,400);
r=await f('/claim',form({code:'code-123',password:'longenough1'}));assert.equal(r.status,303,await r.text());ck=r.headers.get('set-cookie').split(';')[0];
assert.equal((await f('/')).status,200);assert.equal((await fetch(B+'/api/state')).status,401);
const pair=async name=>{const p=await(await fetch(B+'/api/pair',J({name}))).json();let d=await(await fetch(B+'/api/pair/done',J({code:p.code,secret:p.secret}))).json();assert(d.waiting);let h=await(await f('/pair?code='+p.code)).text();assert.match(h,new RegExp(p.code));await f('/pair?code='+p.code,form({name,ok:'yes'}));d=await(await fetch(B+'/api/pair/done',J({code:p.code,secret:p.secret}))).json();assert(d.key);return d.key};
const ka=await pair('Claude'),kb=await pair('ChatGPT');
const ai=k=>async(p,b,m)=>{const r=await fetch(B+'/api/ai/'+p,{method:m||(b?'POST':'GET'),headers:{authorization:'Bearer '+k},body:b instanceof Uint8Array?b:b&&JSON.stringify(b)});return {s:r.status,...await r.json()}};
const A=ai(ka),G=ai(kb),W=(a,...ops)=>a('write',{ops}),U=(op,path,data)=>f('/api/write',J({ops:[{op,path,data}]})),S=b=>f('/api/send',J(b)).then(r=>r.json());
assert.equal((await W(A,{path:'subjects/menu',data:{title:'The menu',now:'Three drafts'}},{path:'questions/soup',data:{question:'Soup?',subject:'menu'}},{path:'live/menu',data:{state:'working'}})).s,200);
assert.equal((await W(G,{path:'live/menu',data:{state:'working'}})).s,409);assert.equal((await W(G,{path:'live/menu',data:{state:'working'},takeOver:true})).s,200);
{const t='2026-01-02T03:04:05.000Z';assert.equal((await W(A,{path:'live/other',data:{state:'waiting',seen:t}})).s,200);assert.equal((await W(A,{path:'live/other',data:{state:'waiting',seen:'soon'}})).s,400)}
let x=await W(G,{path:'questions/soup',data:{question:'X'}});assert.equal(x.s,409);
// all or nothing
x=await W(G,{path:'questions/new1',data:{question:'N'}},{path:'questions/soup',data:{question:'X'}});assert.equal(x.s,409);assert.equal((await G('read?what=questions/new1')).s,404);
assert.equal((await W(A,{path:'questions/soup',ifVersion:1,data:{answer:'Yes'}})).s,403);
assert.equal((await W(A,{path:'questions/soup',ifVersion:1,data:{state:'sent'}})).s,400);
assert.equal((await U('update','questions/soup',{answer:'Yes',note:'with bread',state:'ready'})).status,200);
let v=(await A('read?what=questions/soup')).version;assert.equal((await W(A,{path:'questions/soup',ifVersion:v,data:{question:'changed'}})).s,409);
assert.equal((await A('read')).sent.length,0);assert.equal((await A('read')).inMailboxNotSent,1);
const wait=A('wait?seconds=20');await new Promise(r=>setTimeout(r,200));const t0=Date.now();x=await S({});assert.deepEqual(x.woke,{claude:'ok'});assert.equal((await wait).sent,1);console.log('wait woke in',Date.now()-t0,'ms');
assert.equal((await G('read')).sent.length,0);x=await G('take',{paths:['questions/soup']});assert.equal(x.taken.length,0);assert.match(x.missed[0].why,/Claude/);
// double take at once
const two=await Promise.all([A('take',{}),A('take',{})]);assert.equal(two[0].taken.length+two[1].taken.length,1);const q=[...two[0].taken,...two[1].taken][0];assert.equal(q.note,'with bread');assert.equal(q.subjectTitle,'The menu');
assert.equal((await W(A,{path:'questions/soup',ifVersion:q.version,data:{state:'done'}})).s,400);
x=await W(A,{path:'questions/soup',ifVersion:q.version,data:{state:'waiting',reply:'Which bread?'}});assert.equal(x.s,200,JSON.stringify(x));x=await A('read?what=questions/soup');assert.equal(x.last.note,'with bread');assert(!x.note&&!x.takenBy);
assert.equal((await W(A,{path:'questions/soup',ifVersion:x.version,delete:true})).s,409);
// ask goes to the AI that works on the subject (ChatGPT now)
await U('set','asks/a1',{action:'say',subject:'menu',note:'Cheaper',state:'ready'});await U('set','asks/a2',{action:'idea',note:'Candles',state:'ready'});x=await S({});console.log('asks',x.woke);assert.equal((await A('read')).sent.map(d=>d.path)+'','asks/a2');
const race=await Promise.all([A('take',{}),G('take',{})]);assert.equal(race[0].taken.length+race[1].taken.length,2);
// back
x=await S({paths:['asks/a1'],back:true});x=await G('read');assert(x.sent.find(d=>d.path==='asks/a1'&&d.back)||(await A('read')).sent.find(d=>d.back));
// archived
await U('update','subjects/menu',{archived:'now'});assert.equal((await W(A,{path:'subjects/menu',ifVersion:3,data:{now:'x'}})).s,409);await U('update','subjects/menu',{archived:null});
// files
const png=new Uint8Array(2.5e6).fill(7);assert.equal((await A('file/look/a.png',png,'PUT')).url,'/file/look/a.png');assert.equal((await fetch(B+'/file/look/a.png')).status,401);r=await f('/file/look/a.png',{headers:{range:'bytes=1500000-1500009'}});assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,10);
await A('file/look/p.html',enc('<img src=a.png>'),'PUT');function enc(s){return new TextEncoder().encode(s)}r=await f('/file/look/p.html');assert.equal(r.status,303);const pk=r.headers.get('location');r=await fetch(B+pk);assert.match(r.headers.get('content-security-policy'),/sandbox/);assert.equal((await fetch(B+pk.replace('p.html','a.png'))).status,200);
assert.equal((await A('file/..%2fx.png',png,'PUT')).s,400);
// csrf
assert.equal((await f('/api/send',{...J({}),headers:{origin:'https://evil.example'}})).status,403);
// hooks: own address + MCP events
const got=[];const hook=http.createServer(async(q,s)=>{let b='';for await(const c of q)b+=c;const d=JSON.parse(b);got.push({h:q.headers,d,b});s.end(d.type==='verification'?JSON.stringify({challenge:d.challenge}):'{}')}).listen(8199);
x=await(await f('/api/ais',J({id:'claude',wake:{url:'http://127.0.0.1:8199/r',token:'tok'}}))).json();assert.equal(x.how,'ok');assert.equal(got[0].h.authorization,'Bearer tok');console.log(got[0].d.text);
assert.equal((await f('/api/ais',J({id:'claude',wake:{url:'http://10.0.0.1/r'}}))).status,400);
const mcp=(k,m,p,v='2026-07-28')=>fetch(B+'/mcp',J({jsonrpc:'2.0',id:1,method:m,params:p},{authorization:'Bearer '+k,'mcp-protocol-version':v})).then(async r=>({s:r.status,h:r.headers,...await r.json()}));
assert.equal((await fetch(B+'/mcp',J({jsonrpc:'2.0',id:1,method:'ping'}))).status,401);
const secret='whsec_'+randomBytes(32).toString('base64');x=await mcp(kb,'events/subscribe',{name:'answers.sent',delivery:{mode:'webhook',url:'http://127.0.0.1:8199/e',secret}});assert(x.result?.id,JSON.stringify(x));
await W(G,{path:'todos/shop',data:{title:'Buy salt',subject:'menu'}});await U('update','todos/shop',{answer:'Done',state:'ready'});got.length=0;x=await S({});assert.equal(x.woke.chatgpt,'ok');await new Promise(r=>setTimeout(r,300));const e=got[0];assert.equal(e.d.name,'answers.sent');assert.equal(e.h['webhook-signature'],'v1,'+createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(`${e.h['webhook-id']}.${e.h['webhook-timestamp']}.${e.b}`).digest('base64'));
x=await mcp(kb,'events/poll',{name:'answers.sent',cursor:'0'});assert(x.result.events.length>=1);x=await mcp(kb,'tools/list',{});assert.equal(x.result.tools.length,5);
// a real deadline, and warnings
x=await W(A,{path:'todos/form',data:{title:'Sign',by:'2027-01-01T10:00:00Z',subject:'nope'}});assert.equal(x.s,200,JSON.stringify(x));assert.match(x.written[0].warning,/no subjects\/nope/);assert.equal((await A('read?what=todos/form')).by,'2027-01-01T10:00:00Z');
// moving in needs the user's tick
x=await W(A,{path:'items/old',moveIn:true,data:{title:'Old',state:'done',note:'my words'}});assert.equal(x.s,403);
{const p=await(await fetch(B+'/api/pair',J({name:'Claude'}))).json();await f('/pair?code='+p.code,form({name:'Claude',move:'yes',ok:'yes'}));x=await W(A,{path:'items/old',moveIn:true,data:{title:'Old',state:'done',note:'my words'}});assert.equal(x.s,200,JSON.stringify(x));assert.equal((await A('read?what=items/old')).note,'my words');assert.equal((await W(A,{path:'items/old',moveIn:true,data:{title:'New'}})).s,409);assert.equal((await W(A,{path:'items/old',moveIn:true,ifVersion:1,data:{title:'Newer',state:'done',note:'my words'}})).s,200);await U('update','items/old',{note:'changed here'});assert.equal((await W(A,{path:'items/old',moveIn:true,ifVersion:3,data:{title:'Older'}})).s,409);}
// remove
await f('/api/ais',J({id:'chatgpt',remove:true}));assert.equal((await G('read')).s,401);x=await A('read');assert(x.sent.length,'orphans go to the other');
hook.close();console.log('ALL OK');
if(process.env.KEEP)console.log('KEY',ka);else srv?.kill();if(!process.env.KEEP)process.exit(0);
