// Official P35 Festival Operating Rules (Task 1). All rule constants and
// validation live here so backend routes and tests share one source of truth.
export const festivalRules={
 profileId:'P35',timezone:'Asia/Karachi',festivalDays:3,
 formats:['Workshop','Competition'],academicDivisions:['A','B','C'],
 maxCapacity:28,maxFee:6500,codePattern:/^[A-Z0-9]+$/,
 sameFeeWorkshopMaxOverlap:2,
};
export const PKT_OFFSET_MS=5*60*60*1000;
// Parse a datetime: naive values are Asia/Karachi wall time; values with Z/offset are absolute.
export function parsePKT(value){
 if(value===undefined||value===null||value==='')return null;
 const s=String(value).trim();
 const naive=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s);
 const d=new Date(naive?s+(s.length===16?':00':'')+'+05:00':s);
 return Number.isNaN(d.getTime())?null:d;
}
export const isMinutePrecision=d=>d&&d.getUTCSeconds()===0&&d.getUTCMilliseconds()===0;
export function firstDateMidnightPKT(firstDate){ // 'YYYY-MM-DD' -> 00:00 Asia/Karachi that day
 const d=parsePKT(firstDate+'T00:00');return d;
}
export function validateEventRecord(event,allEvents=[],festival=null){
 const errors=[];const r=festivalRules;
 if(!event.code||!r.codePattern.test(String(event.code)))errors.push('Event code must contain only uppercase English letters and digits.');
 if(allEvents.some(e=>e.id!==event.id&&e.code===event.code))errors.push('Event code must be unique.');
 if(!String(event.title||'').trim())errors.push('Title must not be blank.');
 if(!String(event.description||'').trim())errors.push('Description must not be blank.');
 if(!r.formats.includes(event.format))errors.push('Format must be Workshop or Competition.');
 if(!Number.isInteger(Number(event.capacity))||Number(event.capacity)<1||Number(event.capacity)>r.maxCapacity)errors.push('Capacity must be a whole number from 1 to 28 entries.');
 if(!Number.isInteger(Number(event.fee))||Number(event.fee)<0||Number(event.fee)>r.maxFee)errors.push('Entry fee must be whole PKR from 0 to 6,500.');
 const opens=parsePKT(event.registrationOpensAt),closes=parsePKT(event.registrationClosesAt);
 if(!opens||!closes)errors.push('Opening and closing times are required.');
 else{
  if(!isMinutePrecision(opens)||!isMinutePrecision(closes))errors.push('Opening and closing times must use one-minute precision (Asia/Karachi).');
  if(!(opens<closes))errors.push('Opening must precede closing.');
  if(festival&&festival.firstDate){const limit=firstDateMidnightPKT(festival.firstDate);if(!(closes<limit))errors.push('Closing must be strictly before 00:00 on the first festival date.');}
 }
 return errors;
}
// Sweep-line: among published Workshops with the same fee, at most 2 windows
// [opening,closing) may overlap at any instant. Closing boundaries are
// processed before opening boundaries at the same timestamp.
export function workshopOverlapViolation(events){
 const byFee=new Map();
 for(const e of events){if(e.state!=='published'||e.format!=='Workshop')continue;const fee=Number(e.fee);if(!byFee.has(fee))byFee.set(fee,[]);byFee.get(fee).push(e);}
 for(const[fee,list]of byFee){
  const points=[];
  for(const e of list){points.push({t:parsePKT(e.registrationOpensAt).getTime(),d:1});points.push({t:parsePKT(e.registrationClosesAt).getTime(),d:-1});}
  points.sort((a,b)=>a.t-b.t||a.d-b.d);
  let active=0;
  for(const p of points){active+=p.d;if(active>festivalRules.sameFeeWorkshopMaxOverlap)return{fee,active};}
 }
 return null;
}
export function validatePublishableEvent(event,allEvents=[],festival=null){
 const errors=validateEventRecord(event,allEvents,festival);
 if(errors.length)return errors;
 const candidate=allEvents.map(e=>e.id===event.id?{...event,state:'published'}:e);
 if(!candidate.some(e=>e.id===event.id))candidate.push({...event,state:'published'});
 const v=workshopOverlapViolation(candidate);
 if(v)errors.push('Publication constraint: at most two published Workshops with the same entry fee (PKR '+v.fee+') may have overlapping registration windows at any one instant.');
 return errors;
}
