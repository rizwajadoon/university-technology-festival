import fs from 'fs';const B='http://localhost:5000/api';let pass=0,fail=0;const check=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,x);c?pass++:fail++};
async function req(p,o={}){const r=await fetch(B+p,{...o,headers:{'Content-Type':'application/json',...(o.headers||{})}});let d;try{d=await r.json()}catch{d={}}return{s:r.status,d}}
const login=async(e,p)=>(await req('/auth/login',{method:'POST',body:JSON.stringify({email:e,password:p})})).d.token;
const codeCmp=(a,b)=>a.code<b.code?-1:a.code>b.code?1:0;const closeCmp=(a,b)=>(new Date(a.registrationClosesAt)-new Date(b.registrationClosesAt))||codeCmp(a,b);const order={Closed:0,Open:1,Upcoming:2};
const all=(await req('/events?pageSize=100')).d;const ev=all.events;console.log('catalog',ev.map(e=>e.code+':'+e.registrationState+':'+e.fee).join(','),'total',all.total);
const expDefault=[...ev].sort((a,b)=>(order[a.registrationState]-order[b.registrationState])||closeCmp(a,b)).map(e=>e.code);
check('default Closed/Open/Upcoming closing code tie',JSON.stringify(ev.map(e=>e.code))===JSON.stringify(expDefault),ev.map(e=>e.code).join(','));
for(const [sort,fn] of [['fee-asc',(a,b)=>(a.fee-b.fee)||codeCmp(a,b)],['fee-desc',(a,b)=>(b.fee-a.fee)||codeCmp(a,b)],['closing-asc',closeCmp],['closing-desc',(a,b)=>(new Date(b.registrationClosesAt)-new Date(a.registrationClosesAt))||codeCmp(a,b)]]){
 const d=(await req('/events?pageSize=100&sort='+sort)).d;const exp=[...ev].sort(fn).map(e=>e.code);check('sort '+sort,JSON.stringify(d.events.map(e=>e.code))===JSON.stringify(exp),d.events.map(e=>e.code).join(','));}
const page1=(await req('/events')).d;check('6 per page',page1.events.length===Math.min(6,all.total)&&page1.pageSize===6,page1.events.length+'/'+page1.total);
check('total before pagination',page1.total===all.total&&all.total>=7,String(all.total));
const page2=(await req('/events?page=2')).d;check('page2 remainder',page2.events.length===Math.max(0,all.total-6),String(page2.events.length));
const sample=ev.find(e=>e.title.length>4);const term=sample.title.slice(0,4);
const search=(await req('/events?pageSize=100&search='+encodeURIComponent('  '+term.toUpperCase()+'  '))).d;
check('search trim case substring',search.events.length>0&&search.events.every(e=>e.title.toLowerCase().includes(term.toLowerCase())),term+' -> '+search.events.map(e=>e.code));
const combo=(await req('/events?pageSize=100&search='+encodeURIComponent(term)+'&format='+sample.format+'&state='+sample.registrationState)).d;
check('search+format+state together',combo.events.length>0&&combo.events.every(e=>e.format===sample.format&&e.registrationState===sample.registrationState),combo.events.map(e=>e.code).join(','));
const empty=(await req('/events?search=ZZZZNOMATCH')).d;check('empty result total 0',empty.total===0&&empty.events.length===0);
let fest=(await req('/festival')).d;if(!fest.festival)fest=(await req('/home')).d;const festival=fest.festival||fest;const deadlines=fest.nextDeadlines||fest.deadlines||[];
const clock=new Date(festival.storedClock||festival.currentTime||fest.now);
const expHome=ev.filter(e=>new Date(e.registrationClosesAt)>clock).sort(closeCmp).slice(0,3).map(e=>e.code);
check('home next3 strictly after clock',JSON.stringify(deadlines.map(e=>e.code))===JSON.stringify(expHome),deadlines.map(e=>e.code).join(',')+' exp '+expHome.join(','));
check('at least7 published both formats all states',ev.length>=7&&new Set(ev.map(e=>e.format)).size===2&&['Closed','Open','Upcoming'].every(s=>ev.some(e=>e.registrationState===s)));
const first=new Date((festival.firstDate||festival.startDate)+'T00:00:00+05:00');
check('clock at least7 days before festival',clock<=new Date(first-7*864e5),clock.toISOString()+' first '+festival.firstDate);
check('venue exact',festival.venue==='COMSATS University Islamabad, Dhamdhour Campus',festival.venue);
const dup=await req('/auth/register',{method:'POST',body:JSON.stringify({name:'Dup',email:'  ORGANIZER@festival.test ',password:'Password123!',university:'X',academicDivision:'A'})});
check('email unique across roles trim/case',dup.s===409||dup.s===400,JSON.stringify(dup));
const part=await login('participant@festival.test',process.env.SEED_PARTICIPANT_PASSWORD),org=await login('organizer@festival.test',process.env.SEED_ORGANIZER_PASSWORD),org2=await login('organizer2@festival.test',process.env.SEED_ORGANIZER_PASSWORD),adm=await login('admin@festival.test',process.env.SEED_ADMIN_PASSWORD),judge=await login('judge@festival.test',process.env.SEED_JUDGE_PASSWORD);
check('two organizer accounts login',!!org&&!!org2);
const users=(await req('/admin/users?pageSize=100',{headers:{Authorization:'Bearer '+adm}})).d;
const ulist=users.users||users;check('two organizers in users',Array.isArray(ulist)&&ulist.filter(u=>u.role==='organizer').length>=2,String(ulist?.length));
for(const [n,t] of [['participant admin users',part],['judge admin users',judge],['no token admin users',null]]){
 const r=await req('/admin/users',{headers:t?{Authorization:'Bearer '+t}:{}});check('unauthorized '+n,(r.s===401||r.s===403)&&!!(r.d.error||r.d.message),r.s+' '+JSON.stringify(r.d));}
const own=(await req('/organizer/events?search=PERSIST1',{headers:{Authorization:'Bearer '+org}})).d.events?.[0];
if(own){const before=own.title;const r=await req('/organizer/events/'+own.id,{method:'PUT',headers:{Authorization:'Bearer '+org2},body:JSON.stringify({...own,title:'Hacked Title'})});
 const after=(await req('/organizer/events?search=PERSIST1',{headers:{Authorization:'Bearer '+org}})).d.events?.[0];
 check('another organizer edit rejected reason unchanged',(r.s===403||r.s===404)&&!!(r.d.error||r.d.message)&&after.title===before,r.s+' '+JSON.stringify(r.d));
 const pub=await req('/events/'+own.code);check('direct draft record restricted',pub.s===404&&!!(pub.d.error||pub.d.message),String(pub.s));}
else check('another organizer edit rejected reason unchanged',false,'PERSIST1 missing');
const src=fs.readFileSync('frontend/src/App.jsx','utf8');
for(const label of ['Register','Sign In','Sign Out','Create Event','Save','Publish','Unpublish','Create User','Advance Clock','Clear Filters'])check('exact label '+label,src.includes('>'+label+'<')||src.includes('>'+label+'</button>')||src.includes(label));
for(const h of ['Home','Events','Event Details','Sign In','Register','Participant Dashboard','My Profile','Organizer Dashboard','Manage Events','Admin Dashboard','Users'])check('screen name '+h,src.includes(h));
check('empty state text',src.includes('No events match these filters'));
check('filter sort page reset code',src.includes('setSort(e.target.value);setPage(1)'));
const health=(await req('/health')).d;check('MongoDB connected',health.dbMode==='MongoDB connected',health.dbMode);
console.log('DISCOVERY TOTAL PASS='+pass+' FAIL='+fail);process.exit(fail?1:0);
