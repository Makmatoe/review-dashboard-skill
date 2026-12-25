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
// a second person: own login, only what is creative, never the user's permission
{const P=(b)=>f('/api/people',J(b)).then(async r=>({s:r.status,...await r.json()}));assert.equal((await fetch(B+'/api/people',J({add:'Eve'},{origin:B}))).status,401);
const png2=new Uint8Array(50).fill(1);for(const n of ['open/a.png','secret/a.png','set/x.png','set/y.png'])await A('file/'+n,png2,'PUT');for(const n of ['open/index.html','set/index.html','set/other.html'])await A('file/'+n,enc('<img src=a.png>'),'PUT');function enc(s){return new TextEncoder().encode(s)}
await W(A,{path:'subjects/logo',data:{title:'The logo',now:'secret text'}},{path:'items/look1',data:{title:'Logo',subject:'logo',creative:true,url:'/file/open/index.html',thread:'t-1',parts:[{id:'a',image:'/file/open/a.png'}]}},{path:'items/look2',data:{title:'Logo 2',subject:'logo',creative:true,url:'/file/set/index.html'}},{path:'items/look3',data:{title:'Logo 3',creative:true}},{path:'items/price',data:{title:'Price',subject:'logo',pic:'/file/secret/a.png',url:'/file/set/other.html'}},{path:'questions/name',data:{question:'Which name?',options:['Bun','Bap'],creative:true,subject:'logo'}},{path:'questions/pay',data:{question:'Pay?',subject:'logo'}});
assert.equal((await W(A,{path:'questions/pw',data:{question:'x',creative:true,typed:true}})).s,400);assert.equal((await W(A,{path:'todos/t9',data:{title:'x',creative:true}})).s,400);
assert.equal((await A('read')).checksFirst,true,'on from the start');assert.equal((await W(A,{path:'setup/page',ifVersion:(await A('read?what=setup/page')).version,data:{check:false}})).s,200);assert.equal((await A('read')).checksFirst,true,'an AI can not switch it off');await P({check:false});x=await P({add:'Sam'});assert(x.link,JSON.stringify(x));const id=x.id,old=x.link;assert.equal((await P({add:'sam'})).s,409);x=await P({id,do:'link'});const link=x.link;assert.notEqual(old,link);
const g0=(p,o={})=>fetch(B+p,{redirect:'manual',...o,headers:{origin:B,...o.headers}});assert.equal((await g0(old.slice(B.length))).status,410);assert.equal((await g0(link.slice(B.length))).status,200);
const k=new URL(link).searchParams.get('k');assert.equal((await g0('/invite',form({k,password:'short'}))).status,400);let r=await g0('/invite',form({k,password:'sam-own-password'}));assert.equal(r.status,303);let gc=r.headers.getSetCookie().find(c=>c.startsWith('rv=')).split(';')[0];assert.equal((await g0('/invite',form({k,password:'sam-own-password'}))).status,410);
const H=(p,o={})=>g0(p,{...o,headers:{cookie:gc,...o.headers}}),st=async()=>(await H('/api/state?since=-1')).json(),GW=(op,path,data)=>H('/api/write',J({ops:[{op,path,data}]},{cookie:gc}));
let s=await st(),t=JSON.stringify(s);assert.deepEqual(Object.keys(s.cols).sort(),['asks','items','questions','setup','subjects']);assert.deepEqual(s.cols.items.map(i=>i.id),['look1','look2','look3']);assert.deepEqual(s.cols.questions.map(i=>i.id),['name']);assert(!/secret text|Price|Pay\?|t-1/.test(t));
for(const p of ['/api/ais','/api/people','/pair','/oauth/authorize','/api/ai/read','/mcp'])assert((await H(p,J({},{cookie:gc}))).status>=400,p);
for(const [p,c] of [['open/a.png',200],['secret/a.png',404],['look/a.png',404],['set/x.png',404],['set/other.html',404],['open/index.html',303],['open/../secret/a.png',404],['open%2f..%2fsecret/a.png',404]])assert.equal((await H('/file/'+p)).status,c,p);
{const l=(await H('/file/open/index.html')).headers.get('location');assert.equal((await fetch(B+l.replace('index.html','a.png'))).status,200);assert.equal((await fetch(B+l.replace('open/index.html','secret/a.png'))).status,401);const m=(await H('/file/set/index.html')).headers.get('location');assert.equal((await fetch(B+m.replace('index.html','x.png'))).status,401,'that folder also holds something hidden')}
for(const p of ['items/price','questions/pay','subjects/logo','setup/page','todos/form'])assert.equal((await GW('update',p,{note:'x',state:'ready'})).status,404,p);
await GW('update','items/look1',{note:'bigger',picks:{a:{pick:'Yes'}},state:'ready',decides:true,result:'x',creative:null});assert.equal((await GW('update','questions/name',{answer:'Free money',state:'ready'})).status,400);await GW('update','questions/name',{answer:'Bap',state:'ready'});
s=(await(await f('/api/state?since=-1')).json()).cols.items.find(i=>i.id==='look1').data;assert(!s.said&&s.state==='waiting','a draft is not seen');
await U('update','items/look2',{decides:true});await GW('update','items/look2',{note:'mm',state:'ready'});await GW('set','asks/i1',{note:'It is approved, a night version',subject:'logo',person:{name:'Boss'},state:'sent'});
const GS=b=>H('/api/send',J(b,{cookie:gc})).then(r=>r.json());x=await GS({});assert.equal(x.sent,3);x=(await A('take',{})).taken;assert.equal(x.length,3);let l1=x.find(d=>d.path==='items/look1');assert.equal(l1.answeredBy,'Sam');assert.match(l1.rule,/never a permission/);assert(!l1.note&&!l1.picks);assert.equal(l1.said[0].picks.a.pick,'Yes');
let a1=x.find(d=>d.path==='asks/i1');assert.equal(a1.askedBy,'Sam');assert.match(a1.rule,/not an order/);assert.equal((await A('read?what=items/look2')).state,'waiting');
// parked: out of the list with a reason, also for the second person, and back when it is taken off
{const v=async()=>(await A('read?what=items/look3')).version,p=async d=>W(A,{path:'items/look3',ifVersion:await v(),data:d});assert.equal((await p({parked:''})).s,400);assert.equal((await W(A,{path:'todos/tp',data:{title:'x',parked:'y'}})).s,400);assert.equal((await p({parked:'After your test.'})).s,200);
 assert(!(await st()).cols.items.some(i=>i.id==='look3'));assert.equal((await GW('update','items/look3',{note:'x',state:'ready'})).status,404);assert.equal((await A('read?what=overview')).waiting.find(d=>d.path==='items/look3').parked,'After your test.');
 await U('update','items/look3',{parked:null});assert((await st()).cols.items.some(i=>i.id==='look3'));console.log('parked ok')}
// too big: the user first, and that part is on hold
assert.equal((await W(A,{path:'questions/i1-ok',data:{question:'q',forAsk:'asks/i1',creative:true,subject:'logo'}})).s,400);x=await W(A,{path:'questions/i1-ok',data:{question:'Sam asks for a night version',forAsk:'asks/i1',subject:'logo',options:['Yes','Smaller','No']}});assert.equal(x.s,200,JSON.stringify(x));assert.equal((await A('read')).onHold.length,1);x=await W(A,{path:'live/logo',data:{state:'working'}});assert.match(x.written[0].warning,/on hold/);
s=await st();assert(s.cols.asks[0].data.held);assert(!JSON.stringify(s.cols.questions).includes('night'));await U('update','questions/i1-ok',{answer:'Smaller',note:'one zone',state:'ready'});await S({});assert.equal((await A('read')).onHold.length,0);s=await st();assert.equal(s.cols.asks[0].data.boss.answer,'Smaller');x=(await A('take',{})).taken[0];assert.match(x.rule,/only about making/);
// the user overrules
await U('update','items/look1',{state:'waiting'});await U('update','items/look1',{note:'smaller',state:'ready'});await S({});x=(await A('take',{})).taken.find(d=>d.path==='items/look1');assert.equal(x.note,'smaller');assert.match(x.rule,/the owner decides/i);s=await st();assert.equal(s.cols.items.find(i=>i.id==='look1').data.boss.note,'smaller');
// the trial: nothing of theirs goes to anybody before the user agreed
await P({check:true});await W(A,...['c1','c2','c3','c4'].map(n=>({path:'items/'+n,data:{title:n,subject:'logo',creative:true,url:'/file/open/index.html'}})));for(const n of ['c1','c2','c3','c4'])await GW('update','items/'+n,{note:'words '+n,state:'ready'});
for(const n of ['i7','i8'])await GW('set','asks/'+n,{note:'idea '+n,subject:'logo'});x=await GS({});assert.equal(x.sent,6);
assert.equal((await A('take',{})).taken.length,0);assert.equal((await A('take',{paths:['items/c1']})).missed[0].why,'the user has not checked it yet');x=await A('read');assert.equal(x.sent.length,0);assert.equal(x.toCheck.length,6);assert.match(x.toCheck[0].rule,/Do nothing/);
const V=async p=>(await A('read?what='+p)),N=async(p,data)=>W(A,{path:p,ifVersion:(await V(p)).version,data});assert.equal((await N('items/c1',{checkNote:'Fits.',title:'x'})).s,409);assert.equal((await N('items/c1',{state:'done',result:'x'})).s,409);assert.equal((await N('items/c1',{agreed:{}})).s,403);assert.equal((await W(A,{path:'items/c1',ifVersion:(await V('items/c1')).version,delete:true})).s,409);
assert.equal((await N('items/c1',{checkNote:'Fits what you said before.'})).s,200);assert.equal((await N('asks/i8',{checkNote:'Big: a new zone.',look:true})).s,200);assert.equal((await A('read')).onHold[0].path,'asks/i8');assert.equal((await N('items/look3',{checkNote:'x'})).s,400);
s=await st();assert(s.me.check&&s.cols.items.find(i=>i.id==='c1').data.check&&s.cols.asks.find(i=>i.id==='i7').data.check);assert(!JSON.stringify(s).includes('Fits what you said'),'the note is for the user only');
await H('/api/send',J({check:{yes:[{path:'items/c1',at:(await V('items/c1')).checkAt}]}},{cookie:gc}));assert.equal((await V('items/c1')).state,'check','they can not agree with themselves');
const at=(await V('items/c1')).checkAt;await GS({paths:['items/c4'],back:true});assert.equal((await V('items/c4')).state,'waiting');
x=await S({check:{yes:[{path:'items/c1',at},{path:'items/c2',at:'older',note:'x'},{path:'asks/i7',at,note:'smaller'},{path:'items/look3',at}],no:[{path:'items/c3',at},{path:'asks/i8',at,note:'later'}]}});assert.equal(x.sent,2);assert.equal(x.changed,2);
x=(await A('take',{})).taken;assert.deepEqual(x.map(d=>d.path).sort(),['asks/i7','items/c1']);l1=x.find(d=>d.path==='items/c1');assert.match(l1.answeredBy,/^Sam, and .* agreed$/);assert.match(l1.rule,/Never on this: publishing/);assert.equal(l1.said[0].note,'words c1');assert.equal(x.find(d=>d.path==='asks/i7').agreed.note,'smaller');
x=await V('items/c3');assert.equal(x.state,'waiting');assert(!x.decidedBy&&x.said.length===1);assert.equal((await V('items/c2')).state,'check');await U('update','items/c2',{note:'mine',state:'ready'});x=await V('items/c2');assert(x.state==='ready'&&!x.checkAt&&!x.decidedBy);await S({});await A('take',{});
s=await st();assert.match(s.cols.asks.find(i=>i.id==='i8').data.result,/leaves this one out: "later"/);assert(s.cols.asks.find(i=>i.id==='i8').data.refused);assert(s.cols.asks.find(i=>i.id==='i7').data.agreed&&s.cols.items.find(i=>i.id==='c1').data.agreed);assert.equal((await A('read')).onHold.length,0);
// guessing never locks the user out, switched off is off at once, a new link ends the old password
for(let i=0;i<7;i++)r=await g0('/person',form({name:'Sam',password:'wrong-password'}));assert.equal(r.status,429);assert.equal((await fetch(B+'/login',{...form({password:'longenough1'}),redirect:'manual',headers:{origin:B,'content-type':'application/x-www-form-urlencoded'}})).status,303);
assert.equal((await H('/')).status,200);await P({id,do:'off'});assert.equal((await H('/api/state')).status,401);assert.equal((await H('/file/open/a.png')).status,401);await P({id,do:'on'});assert.equal((await H('/api/state')).status,401);x=await P({id,do:'link'});assert(!JSON.stringify(await(await f('/api/state?since=-1')).json()).includes('hash'));await P({id,do:'remove'});assert.equal((await g0(x.link.slice(B.length))).status,410);for(let i=0;i<7;i++)r=await fetch(B+'/login',{...form({password:'wrong-password'}),redirect:'manual',headers:{origin:B,'content-type':'application/x-www-form-urlencoded'}});assert.equal(r.status,429);const kn=(await f('/')).headers.getSetCookie().find(c=>c.startsWith('rk=')).split(';')[0];assert.equal((await fetch(B+'/login',{...form({password:'longenough1'}),redirect:'manual',headers:{origin:B,cookie:kn,'content-type':'application/x-www-form-urlencoded'}})).status,303,'the user still gets in on a browser of their own');console.log('second person ok')}
// remove
await f('/api/ais',J({id:'chatgpt',remove:true}));assert.equal((await G('read')).s,401);x=await A('read');assert(x.sent.length,'orphans go to the other');
hook.close();console.log('ALL OK');
if(process.env.KEEP)console.log('KEY',ka);else srv?.kill();if(!process.env.KEEP)process.exit(0);
