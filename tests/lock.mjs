const B='http://localhost:5001';let pass=0,fail=0;const check=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n,x);};
async function req(p,o={}){const r=await fetch(B+p,{...o,headers:{'Content-Type':'application/json',...(o.token?{Authorization:'Bearer '+o.token}:{})}});return{status:r.status,data:await r.json().catch(()=>({}))};}
const post=(p,b,t)=>req(p,{method:'POST',body:JSON.stringify(b||{}),token:t});
const put=(p,b,t)=>req(p,{method:'PUT',body:JSON.stringify(b||{}),token:t});
const admin=(await post('/api/auth/login',{email:'admin@festival.test',password:process.env.SEED_ADMIN_PASSWORD})).data.token;
const org=(await post('/api/auth/login',{email:'organizer@festival.test',password:process.env.SEED_ORGANIZER_PASSWORD})).data.token;
let r=await req('/api/festival');check('empty seed dates unlocked',r.data.festival.datesLocked===false);
r=await put('/api/admin/festival',{firstDate:'2027-03-01'},admin);check('admin sets first date before publication',r.status===200&&r.data.festival.firstDate==='2027-03-01',JSON.stringify(r.data));
r=await post('/api/organizer/events',{code:'LOCK1',title:'Lock Workshop',description:'Lock test workshop.',format:'Workshop',fee:100,capacity:10,venue:'Lab',registrationOpensAt:'2027-01-01T04:00:00.000Z',registrationClosesAt:'2027-02-20T18:59:00.000Z'},org);check('create draft empty seed',r.status===201,JSON.stringify(r.data));const ev=r.data.event;
r=await put('/api/admin/festival',{firstDate:'2027-02-01'},admin);check('date change invalidating existing event reject',r.status===400,JSON.stringify(r.data));
r=await post('/api/organizer/events/'+ev.id+'/publish',{},org);check('first publication',r.status===200);
r=await put('/api/admin/festival',{firstDate:'2027-03-02'},admin);check('first publication locks dates',r.status===400&&/locked/i.test(r.data.message));
console.log('LOCK TOTAL PASS='+pass+' FAIL='+fail);if(fail)process.exitCode=1;
