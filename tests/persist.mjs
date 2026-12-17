const B='http://localhost:5000/api';const phase=process.argv[2];
async function req(p,o={}){const r=await fetch(B+p,{...o,headers:{'Content-Type':'application/json',...(o.headers||{})}});let d;try{d=await r.json()}catch{d={}}return{s:r.status,d}}
async function login(e,p){const r=await req('/auth/login',{method:'POST',body:JSON.stringify({email:e,password:p})});return r.d.token}
const org=await login('organizer@festival.test',process.env.SEED_ORGANIZER_PASSWORD);const adm=await login('admin@festival.test',process.env.SEED_ADMIN_PASSWORD);
if(phase==='create'){
 const c=await req('/organizer/events',{method:'POST',headers:{Authorization:'Bearer '+org},body:JSON.stringify({code:'PERSIST1',title:'Mongo Persistence Check',description:'Created before backend restart to verify MongoDB persistence.',format:'Workshop',capacity:10,fee:100,venue:'Innovation Lab',registrationOpensAt:'2027-01-05T09:00',registrationClosesAt:'2027-01-20T23:59'})});
 console.log('CREATE',c.s,c.d.event?.code,JSON.stringify(c.d));
 const f=await req('/admin/festival',{method:'PUT',headers:{Authorization:'Bearer '+adm},body:JSON.stringify({currentTime:'2026-12-17T20:45'})});
 console.log('CLOCK',f.s,f.d.festival?.storedClock);
}else{
 const list=await req('/organizer/events?search=PERSIST1',{headers:{Authorization:'Bearer '+org}});
 const h=await req('/health');
 console.log('CHECK',list.s,JSON.stringify(list.d.events?.map(e=>e.code+':'+e.state)),h.d.dbMode,h.d.storedClock);
}



