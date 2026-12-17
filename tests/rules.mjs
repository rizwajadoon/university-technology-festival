const B=process.env.API||'http://localhost:5000';let pass=0,fail=0;const out=[];
const check=(n,c,x='')=>{c?pass++:fail++;out.push((c?'PASS ':'FAIL ')+n+(c?'':' '+x));};
async function req(p,o={}){const r=await fetch(B+p,{...o,headers:{'Content-Type':'application/json',...(o.token?{Authorization:'Bearer '+o.token}:{})}});let d={};try{d=await r.json();}catch{}return{status:r.status,data:d};}
const post=(p,b,t)=>req(p,{method:'POST',body:JSON.stringify(b||{}),token:t});
const put=(p,b,t)=>req(p,{method:'PUT',body:JSON.stringify(b||{}),token:t});
const login=async(e,p)=>(await post('/api/auth/login',{email:e,password:p})).data.token;
const admin=await login('admin@festival.test',process.env.SEED_ADMIN_PASSWORD);
const org=await login('organizer@festival.test',process.env.SEED_ORGANIZER_PASSWORD);
const org2=await login('organizer2@festival.test',process.env.SEED_ORGANIZER_PASSWORD);
const part=await login('participant@festival.test',process.env.SEED_PARTICIPANT_PASSWORD);
const judge=await login('judge@festival.test',process.env.SEED_JUDGE_PASSWORD);
let r=await req('/api/festival');
check('venue COMSATS',r.data.festival.venue==='COMSATS University Islamabad, Dhamdhour Campus');
check('3 consecutive days',r.data.festival.firstDate==='2027-02-12'&&r.data.festival.startDate.startsWith('2027-02-11T19:00')&&r.data.festival.endDate.startsWith('2027-02-14T18:59'),JSON.stringify(r.data.festival));
check('stored clock fixed initial',r.data.storedClock==='2026-12-17T14:49:00.000Z',r.data.storedClock);
check('formats only W/C seed',r.data.formats.join()=='Workshop,Competition');
r=await req('/api/events?pageSize=24');check('seed published formats/capacity/fee',r.data.events.every(e=>['Workshop','Competition'].includes(e.format)&&e.capacity<=28&&e.fee<=6500&&/^[A-Z0-9]+$/.test(e.code)));
check('seed states upcoming/open/closed exist',['Upcoming','Open','Closed'].every(s=>r.data.events.some(e=>e.registrationState===s)),r.data.events.map(e=>e.registrationState).join());
r=await put('/api/admin/festival',{currentTime:'2026-12-17T14:48:00.000Z'},admin);check('clock backwards reject',r.status===400,JSON.stringify(r.data));
r=await put('/api/admin/festival',{currentTime:'2026-12-18T00:00:30.000Z'},admin);check('clock minute precision reject seconds',r.status===400);
r=await put('/api/admin/festival',{currentTime:'2026-12-18T00:00:00.000Z'},org);check('only admin advance clock',r.status===403);
r=await put('/api/admin/festival',{firstDate:'2027-02-13'},admin);check('locked dates reject change',r.status===400&&/locked/i.test(r.data.message),JSON.stringify(r.data));
const base={title:'Rules Workshop',description:'Rules test workshop description.',format:'Workshop',fee:1000,capacity:28,venue:'Lab',registrationOpensAt:'2026-12-20T04:00:00.000Z',registrationClosesAt:'2027-01-20T18:59:00.000Z'};
let seq=0;const mk=async(over={},token=org)=>post('/api/organizer/events',{...base,code:'RULE'+(++seq),...over},token);
for(const[code,label]of[['abc123','lowercase'],['ABC-123','hyphen'],['ABC 123','space'],['','blank']]){r=await mk({code});check('invalid code '+label,r.status===400,String(r.status));}
r=await mk({code:'UTF001'});check('duplicate code reject',r.status===409);
for(const[cap,ok]of[[1,1],[28,1],[0,0],[29,0],[1.5,0],[-1,0]]){r=await mk({capacity:cap});check('capacity '+cap+(ok?' accept':' reject'),ok?r.status===201:r.status===400,String(r.status));}
for(const[fee,ok]of[[0,1],[6500,1],[6501,0],[10.5,0],[-1,0]]){r=await mk({fee});check('fee '+fee+(ok?' accept':' reject'),ok?r.status===201:r.status===400,String(r.status));}
r=await mk({format:'Hackathon'});check('invalid format reject',r.status===400);
r=await mk({title:'  '});check('blank title reject',r.status===400);
r=await mk({registrationOpensAt:'2027-01-20T04:00:00.000Z',registrationClosesAt:'2027-01-20T04:00:00.000Z'});check('opening<closing reject equal',r.status===400);
r=await mk({registrationClosesAt:'2027-02-11T19:00:00.000Z'});check('closing at first-date midnight PKT reject',r.status===400,JSON.stringify(r.data));
r=await mk({registrationClosesAt:'2027-02-11T18:59:00.000Z'});check('closing one minute before midnight accept',r.status===201,String(r.status));
r=await mk({});check('new record draft',r.status===201&&r.data.event.state==='draft');const draftId=r.data.event.id,draftCode=r.data.event.code;
r=await req('/api/events/'+draftCode);check('draft hidden public',r.status===404);
r=await req('/api/events/'+draftCode,{token:part});check('draft hidden participant',r.status===404);
r=await req('/api/events/'+draftCode,{token:judge});check('draft hidden judge',r.status===404);
r=await req('/api/events/'+draftCode,{token:org2});check('draft hidden other organizer',r.status===404);
r=await req('/api/events/'+draftCode,{token:admin});check('draft visible admin',r.status===200);
r=await req('/api/events/'+draftCode,{token:org});check('draft visible owner',r.status===200);
r=await put('/api/organizer/events/'+draftId,{...base,code:draftCode,title:'Hijack'},org2);check('other organizer edit denied',r.status===404);
r=await put('/api/organizer/events/'+draftId,{...base,code:draftCode,title:'Admin edit'},admin);check('admin cannot edit others',r.status===403);
r=await post('/api/organizer/events/'+draftId+'/publish',{},admin);check('admin cannot publish others',r.status===403);
r=await post('/api/organizer/events',base,part);check('participant no management',r.status===403);
r=await post('/api/organizer/events',base,judge);check('judge no management',r.status===403);
r=await put('/api/organizer/events/'+draftId,{...base,code:'CHANGED1'},org);check('code immutable',r.status===400);
r=await put('/api/organizer/events/'+draftId,{...base,code:draftCode,registrationOpensAt:'2026-12-21T04:00:00.000Z'},org);check('draft reschedule',r.status===200);
// Publication constraint: fee 3333 future window Dec20-Jan20
const win={registrationOpensAt:'2026-12-20T04:00:00.000Z',registrationClosesAt:'2027-01-20T18:59:00.000Z'};
const mkW=async(fee,over={},token=org)=>{const c=await mk({fee,...win,...over},token);return c.data.event;};
const w1=await mkW(3333),w2=await mkW(3333,{},org2),w3=await mkW(3333);
r=await post('/api/organizer/events/'+w1.id+'/publish',{},org);check('overlap workshop 1 publish',r.status===200);
r=await post('/api/organizer/events/'+w2.id+'/publish',{},org2);check('overlap workshop 2 publish across organizers',r.status===200);
const beforeCounts=(await req('/api/admin/dashboard',{token:admin})).data.eventTotalsByState;
r=await post('/api/organizer/events/'+w3.id+'/publish',{},org);check('third same-fee overlapping workshop reject',r.status===400&&/at most two/i.test(r.data.message),JSON.stringify(r.data));
const afterCounts=(await req('/api/admin/dashboard',{token:admin})).data.eventTotalsByState;
check('rejected publish preserves counts',JSON.stringify(beforeCounts)===JSON.stringify(afterCounts));
r=await req('/api/events/'+w3.code,{token:org});check('rejected publish preserves draft record',r.data.event.state==='draft');
const wDiff=await mkW(3334);r=await post('/api/organizer/events/'+wDiff.id+'/publish',{},org);check('different fee overlap accept',r.status===200);
const comp=await mkW(3333,{format:'Competition'});r=await post('/api/organizer/events/'+comp.id+'/publish',{},org);check('competition overlap exempt',r.status===200);
const wTouch=await mkW(3333,{registrationOpensAt:'2027-01-20T18:59:00.000Z',registrationClosesAt:'2027-02-01T18:59:00.000Z'});
r=await post('/api/organizer/events/'+wTouch.id+'/publish',{},org);check('closing=opening no overlap accept',r.status===200,JSON.stringify(r.data));
r=await post('/api/organizer/events/'+w2.id+'/unpublish',{},org2);check('unpublish releases place',r.status===200);
r=await post('/api/organizer/events/'+w3.id+'/publish',{},org);check('publish after release accept',r.status===200);
// Conflicting edit: change wDiff fee to 3333 while w1+w3 overlap
r=await put('/api/organizer/events/'+wDiff.id,{...base,code:wDiff.code,fee:3333,...win},org);check('conflicting edit reject',r.status===400,JSON.stringify(r.data));
r=await req('/api/events/'+wDiff.code);check('conflicting edit preserves fee',r.data.event.fee===3334);
// Simultaneous publication cannot bypass: fee 4444, publish 1, race 3
const s1=await mkW(4444);await post('/api/organizer/events/'+s1.id+'/publish',{},org);
const racers=[await mkW(4444),await mkW(4444,{},org2),await mkW(4444)];
const raceOwners=[org,org2,org];
const race=await Promise.all(racers.map((e,i)=>post('/api/organizer/events/'+e.id+'/publish',{},raceOwners[i])));
check('simultaneous publish only one more succeeds',race.filter(x=>x.status===200).length===1,race.map(x=>x.status).join());
// State transitions with stored clock. w1 opens 2026-12-20T04:00Z closes 2027-01-20T18:59Z
r=await req('/api/events/'+w1.code);check('before opening Upcoming',r.data.event.registrationState==='Upcoming');
r=await put('/api/admin/festival',{currentTime:'2026-12-20T04:00:00.000Z'},admin);check('admin advance clock to opening',r.status===200);
r=await req('/api/events/'+w1.code);check('exactly opening Open',r.data.event.registrationState==='Open');
r=await put('/api/organizer/events/'+w1.id,{...base,code:w1.code,fee:3333,title:'Renamed After Opening',...win},org);check('after opening title edit accept',r.status===200,JSON.stringify(r.data));
r=await put('/api/organizer/events/'+w1.id,{...base,code:w1.code,fee:3335,...win},org);check('after opening fee edit reject',r.status===400);
r=await post('/api/organizer/events/'+w1.id+'/unpublish',{},org);check('after opening unpublish reject',r.status===400);
const lateDraft=await mkW(2222);r=await post('/api/organizer/events/'+lateDraft.id+'/publish',{},org);check('publish at/after opening reject',r.status===400);
r=await put('/api/admin/festival',{currentTime:'2027-01-20T18:58:00.000Z'},admin);
r=await req('/api/events/'+w1.code);check('before closing Open',r.data.event.registrationState==='Open');
r=await put('/api/admin/festival',{currentTime:'2027-01-20T18:59:00.000Z'},admin);
r=await req('/api/events/'+w1.code);check('exactly closing Closed',r.data.event.registrationState==='Closed');
// Consistency across dashboards/listings at same stored clock
const fest=await req('/api/festival');const partDash=await req('/api/participant/dashboard',{token:part});const orgDash=await req('/api/organizer/dashboard',{token:org});const admDash=await req('/api/admin/dashboard',{token:admin});
check('same stored clock all dashboards',fest.data.storedClock===partDash.data.storedClock&&partDash.data.storedClock===orgDash.data.storedClock&&orgDash.data.storedClock===admDash.data.storedClock,fest.data.storedClock);
const listClosed=await req('/api/events?state=closed&pageSize=24');check('closed listing agrees',listClosed.data.events.some(e=>e.code===w1.code)&&listClosed.data.events.every(e=>e.registrationState==='Closed'));
check('admin totals agree closed>=1',admDash.data.eventTotalsByState.closed>=1);
// Single advance crossing multiple boundaries: UTF008 opens Jan1 closes Feb1; already closed by Jan20? advance to Feb2
r=await put('/api/admin/festival',{currentTime:'2027-02-02T00:00:00.000Z'},admin);
r=await req('/api/events/UTF008');check('clock advance crosses boundaries Closed',r.data.event.registrationState==='Closed');
r=await put('/api/admin/festival',{currentTime:'2027-02-01T00:00:00.000Z'},admin);check('clock backwards after advance reject',r.status===400);
console.log(out.join('\n'));console.log('RULES TOTAL PASS='+pass+' FAIL='+fail);
if(fail)process.exitCode=1;
