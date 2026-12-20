// Task 3: venues, scheduling, invoices, simulated payments, judge assignments.
// Pure state functions in the same style as services/task2.js. State arrays:
// venues, sessions, invoices, judgeAssignments (plus existing users/events/
// entries/teams/notifications). No real payment is ever taken.
export class Task3Error extends Error{
  constructor(status,message,details){super(message);this.status=status;this.details=details;}
}
function fail(status,message,details){throw new Task3Error(status,message,details);}
const iso=(now)=>new Date(now).toISOString();
const uid=(p)=>`${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,9)}`;
const isConfirmed=(e)=>String(e.status).toLowerCase()==='confirmed';
const isWaiting=(e)=>String(e.status).toLowerCase()==='waiting';
const isWithdrawn=(e)=>String(e.status).toLowerCase()==='withdrawn';
export const eventType=(e)=>String(e?.format||e?.type||'').toLowerCase();
export const eventState=(e)=>String(e?.state||e?.status||'').toLowerCase();

export function ensureTask3(S){
  if(!Array.isArray(S.venues))S.venues=[];
  if(!Array.isArray(S.sessions))S.sessions=[];
  if(!Array.isArray(S.invoices))S.invoices=[];
  if(!Array.isArray(S.judgeAssignments))S.judgeAssignments=[];
  if(!Array.isArray(S.notifications))S.notifications=[];
    for(const k of ['paymentSubmissions','attendanceRecords','evaluations','refundInstallments','operations','financialHistory','cancellations','resultVersions','appeals','auditLog'])if(!Array.isArray(S[k]))S[k]=[];
  for(const e of S.entries||[]){
    // Original registration confirmation determines the fee, even when the
    // entry first waits and is promoted later.
    if(e.status==='Waiting'&&!e.confirmedAt)e.originalConfirmedAt=null;else if(!e.originalConfirmedAt)e.originalConfirmedAt=e.confirmedAt||null;
  }
  return S;
}

export function festivalDays(festival={}){
  const first=festival.firstDate||'2027-02-12';
  const base=new Date(`${first}T00:00:00.000Z`);
  return [1,2,3].map(day=>{
    const d=new Date(base.getTime()+(day-1)*86400000);
    return {day,date:d.toISOString().slice(0,10),label:`Day ${day}`};
  });
}
export function parseSessionTime(value,label){
  const m=/^(\d{2}):(\d{2})$/.exec(String(value||''));
  if(!m)fail(400,`${label} must use HH:MM (24-hour, Asia/Karachi)`);
  const minutes=Number(m[1])*60+Number(m[2]);
  if(minutes%30!==0)fail(400,`${label} must begin/end on the hour or half hour`);
  if(minutes<9*60||minutes>18*60)fail(400,`${label} must be between 09:00 and 18:00 PKT`);
  return minutes;
}
export function validateSessionWindow(day,startTime,endTime){
  if(![1,2,3].includes(Number(day)))fail(400,'Festival day must be 1, 2 or 3');
  const startMinutes=parseSessionTime(startTime,'Session start');
  const endMinutes=parseSessionTime(endTime,'Session end');
  if(endMinutes<=startMinutes)fail(400,'Session must have a positive duration');
  return {day:Number(day),startTime,endTime,startMinutes,endMinutes};
}
export const overlaps=(a,b)=>a.day===b.day&&a.startMinutes<b.endMinutes&&b.startMinutes<a.endMinutes;
// Workshop: seats are the advertised places. Competition: every admitted
// team may bring 4 people regardless of current enrolment.
export const requiredSeats=(event)=>eventType(event)==='competition'?Number(event.capacity||0)*4:Number(event.capacity||0);
export const confirmedEntries=(S,eventId)=>(S.entries||[]).filter(e=>e.eventId===eventId&&isConfirmed(e));
export const remainingPlaces=(S,event)=>Math.max(0,Number(event.capacity||0)-confirmedEntries(S,event.id).length);
export const sessionForEvent=(S,eventId)=>(S.sessions||[]).find(s=>s.eventId===eventId)||null;
export const venueById=(S,id)=>(S.venues||[]).find(v=>v.id===id)||null;
export const userById=(S,id)=>(S.users||[]).find(u=>u.id===id)||null;
export const judgesForEvent=(S,eventId)=>(S.judgeAssignments||[]).filter(a=>a.eventId===eventId)
  .map(a=>({assignmentId:a.id,judgeId:a.judgeId,name:userById(S,a.judgeId)?.name||a.judgeId,assignedBy:a.assignedBy,createdAt:a.createdAt}));

function notify(S,userId,type,title,message,now,extra={}){
  const id=uid('ntf');
  S.notifications.push({id,userId,recipientId:userId,type,title,message,createdAt:iso(now),read:false,dedupeKey:`${type}:${id}`,...extra});
}
function rosterOf(entry){return [...new Set(entry.rosterIds||[entry.participantId||entry.captainId].filter(Boolean))];}

// ---- Invoices -------------------------------------------------------------
export function discountedFee(fee,originalConfirmedAt,event){
  const base=Math.max(0,Math.round(Number(fee||0)));
  const opens=new Date(event.registrationOpensAt||event.regStart).getTime();
  const closes=new Date(event.registrationClosesAt||event.regEnd).getTime();
  const midpoint=opens+(closes-opens)/2;
  const original=new Date(originalConfirmedAt).getTime();
  const early=Number.isFinite(original)&&Number.isFinite(midpoint)&&original<midpoint;
  // Integer arithmetic, nearest rupee, halves up: floor((fee*80+50)/100).
  const amountDue=early?Math.floor((base*80+50)/100):base;
  return {fee:base,amountDue,discountPercent:early?20:0,early,
    midpoint:Number.isFinite(midpoint)?new Date(midpoint).toISOString():null};
}
export function ensureInvoice(S,entry,now=new Date()){
  ensureTask3(S);
  if(!entry||!isConfirmed(entry))return null;
  let invoice=S.invoices.find(i=>i.entryId===entry.id);
  if(invoice)return invoice;
  const event=(S.events||[]).find(e=>e.id===entry.eventId);
  if(!event)return null;
  const originalConfirmedAt=entry.originalConfirmedAt||entry.confirmedAt||iso(now);if(!entry.originalConfirmedAt)entry.originalConfirmedAt=originalConfirmedAt;
  const calc=discountedFee(event.fee,originalConfirmedAt,event);
  const payerId=eventType(event)==='competition'?(entry.captainId||rosterOf(entry)[0]):(entry.participantId||rosterOf(entry)[0]);
  invoice={id:uid('inv'),number:`INV-${String(entry.id).slice(-8).toUpperCase()}`,
    entryId:entry.id,eventId:event.id,eventCode:event.code,eventTitle:event.title,
    payerId,rosterIds:rosterOf(entry),fee:calc.fee,discountPercent:calc.discountPercent,
    amountDue:calc.amountDue,outstanding:calc.amountDue,
    status:calc.amountDue===0?'settled':'outstanding',
    originalConfirmedAt,confirmedAt:entry.confirmedAt||iso(now),
    registrationOpensAt:event.registrationOpensAt||event.regStart||null,
    registrationClosesAt:event.registrationClosesAt||event.regEnd||null,
    midpoint:calc.midpoint,createdAt:iso(now),
    settledAt:calc.amountDue===0?iso(now):null,payment:null};
  S.invoices.push(invoice);
  entry.invoiceId=invoice.id;
  return invoice;
}
export function syncInvoices(S,now=new Date()){
  ensureTask3(S);
  for(const entry of S.entries||[])if(isConfirmed(entry))ensureInvoice(S,entry,now);
  return S.invoices;
}
export function invoiceView(S,invoice,actor=null){
  const event=(S.events||[]).find(e=>e.id===invoice.eventId);
  const session=sessionForEvent(S,invoice.eventId);
  const entry=(S.entries||[]).find(e=>e.id===invoice.entryId);
  return {...invoice,event:event?{id:event.id,code:event.code,title:event.title,type:eventType(event),format:eventType(event),status:eventState(event),state:eventState(event)}:null,
    session:session?sessionView(S,session):null,entryStatus:entry?.status||null,
    payerName:userById(S,invoice.payerId)?.name||invoice.payerId,
    canPay:!!actor&&actor.id===invoice.payerId&&invoice.outstanding>0&&!(S.paymentSubmissions||[]).some(x=>x.entryId===invoice.entryId&&x.status==='pending'),verifiedPaid:invoice.verifiedPaid||(invoice.status==='settled'?invoice.paidAmount||0:0),refundEntitlement:invoice.refundEntitlement||0,refundedAmount:invoice.refundedAmount||0,unpaidRefund:Math.max(0,(invoice.refundEntitlement||0)-(invoice.refundedAmount||0)),voidedAmount:invoice.voidedAmount||0,paymentStatus:invoice.paymentStatus||null,pendingSubmission:(S.paymentSubmissions||[]).find(x=>x.entryId===invoice.entryId&&x.status==='pending')||null,submissions:(S.paymentSubmissions||[]).filter(x=>x.invoiceId===invoice.id),
    simulated:true};
}
function canViewInvoice(S,actor,invoice){
  if(!actor)return false;
  if(actor.role==='admin')return true;
  if(invoice.payerId===actor.id||(invoice.rosterIds||[]).includes(actor.id))return true;
  const event=(S.events||[]).find(e=>e.id===invoice.eventId);
  return !!event&&event.organizerId===actor.id;
}
export function listInvoices(S,actor,now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  return S.invoices.filter(i=>canViewInvoice(S,actor,i))
    .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))
    .map(i=>invoiceView(S,i,actor));
}
export function getInvoice(S,actor,invoiceId,now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  const invoice=S.invoices.find(i=>i.id===invoiceId);
  if(!invoice)fail(404,'Invoice not found');
  if(!canViewInvoice(S,actor,invoice))fail(403,'You cannot view this invoice statement');
  return invoiceView(S,invoice,actor);
}
export function payInvoice(S,actor,invoiceId,input={},now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  const inv=S.invoices.find(i=>i.id===invoiceId);if(!inv)fail(404,'Invoice not found');
  if(actor.id!==inv.payerId)fail(403,'Only the recorded payer can submit payment for this invoice');
  const entry=S.entries.find(e=>e.id===inv.entryId);
  if(entry?.status==='Withdrawn')fail(409,'Withdrawn entry cannot submit payment');
  const ev=S.events.find(e=>e.id===inv.eventId);if(ev?.state==='cancelled')fail(409,'Cancelled event cannot accept payments');
  if(inv.outstanding<=0)fail(409,'Invoice is already settled');
  const amount=Number(input.amount);
  if(!Number.isInteger(amount)||amount!==inv.outstanding)fail(400,'Payment must cover the entire outstanding amount');
  const reference=String(input.reference||input.paymentReference||'').trim();
  if(!reference)fail(400,'Payment reference is required');
  const referenceNormalized=reference.toUpperCase();
  const pending=S.paymentSubmissions.find(x=>x.entryId===inv.entryId&&x.status==='pending');
  if(pending&&pending.referenceNormalized===referenceNormalized)return invoiceView(S,inv,actor);
  if(pending)fail(409,'Only one pending payment submission is allowed per entry');
  if(S.paymentSubmissions.some(x=>x.referenceNormalized===referenceNormalized))fail(409,'Payment reference must be unique across the festival');
  const sub={id:uid('pay'),entryId:inv.entryId,invoiceId:inv.id,eventId:inv.eventId,payerId:actor.id,amount,reference,referenceNormalized,status:'pending',submittedAt:iso(now)};
  S.paymentSubmissions.push(sub);inv.paymentStatus='pending_verification';
  S.financialHistory.push({id:uid('fin'),type:'payment_submitted',createdAt:iso(now),submissionId:sub.id,invoiceId:inv.id,entryId:inv.entryId,amount,reference});
  for(const admin of S.users.filter(u=>u.role==='admin'))notify(S,admin.id,'payment_pending','Payment awaiting verification','Payment '+reference+' awaits verification.',now,{eventId:inv.eventId,invoiceId:inv.id,dedupeKey:'pay-pending-'+sub.id});
  return invoiceView(S,inv,actor);
}
export function venueView(S,venue){
  const sessions=S.sessions.filter(s=>s.venueId===venue.id);
  return {...venue,allocatedSessions:sessions.length,
    allocatedEvents:sessions.map(s=>{const e=S.events.find(x=>x.id===s.eventId);
      return {eventId:s.eventId,eventCode:e?.code||null,day:s.day,startTime:s.startTime,endTime:s.endTime,requiredSeats:e?requiredSeats(e):null};})};
}
export function listVenues(S){ensureTask3(S);return [...S.venues].sort((a,b)=>a.code.localeCompare(b.code)).map(v=>venueView(S,v));}
function venueInput(S,input,existing=null){
  const code=String(input.code??existing?.code??'').trim().toUpperCase();
  const name=String(input.name??existing?.name??'').trim();
  const seats=Number(input.seats??existing?.seats);
  if(!code)fail(400,'Venue code is required');
  if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))fail(400,'Venue code may contain letters, numbers, hyphen and underscore');
  if(!name)fail(400,'Venue name is required');
  if(!Number.isInteger(seats)||seats<=0)fail(400,'Venue seats must be a positive whole number');
  const duplicate=S.venues.find(v=>v.code.toUpperCase()===code&&v.id!==existing?.id);
  if(duplicate)fail(409,`Venue code ${code} is already in use`);
  return {code,name,seats};
}
export function createVenue(S,actor,input,now=new Date()){
  ensureTask3(S);
  if(actor.role!=='admin')fail(403,'Only an admin can create venues');
  const venue={id:uid('ven'),...venueInput(S,input),version:1,createdAt:iso(now),updatedAt:iso(now)};
  S.venues.push(venue);return venueView(S,venue);
}
export function updateVenue(S,actor,venueId,input,now=new Date()){
  ensureTask3(S);
  if(actor.role!=='admin')fail(403,'Only an admin can update venues');
  const venue=venueById(S,venueId);if(!venue)fail(404,'Venue not found');
  const next=venueInput(S,input,venue);
  // A seat reduction must preserve every existing allocation: a workshop
  // needs its advertised places, a competition 4 seats per admitted team.
  const affected=S.sessions.filter(s=>s.venueId===venue.id).map(s=>{
    const event=S.events.find(e=>e.id===s.eventId);
    return event&&requiredSeats(event)>next.seats?
      {eventId:event.id,eventCode:event.code,eventTitle:event.title,day:s.day,startTime:s.startTime,endTime:s.endTime,requiredSeats:requiredSeats(event),seats:next.seats}:null;
  }).filter(Boolean);
  if(affected.length)fail(409,'Venue seats cannot be reduced below the seats required by allocated events',{affected});
  Object.assign(venue,next,{version:(venue.version||1)+1,updatedAt:iso(now)});
  for(const s of S.sessions.filter(x=>x.venueId===venue.id)){s.venueCode=venue.code;s.venueName=venue.name;}
  return venueView(S,venue);
}
export function deleteVenue(S,actor,venueId){
  ensureTask3(S);
  if(actor.role!=='admin')fail(403,'Only an admin can delete venues');
  const venue=venueById(S,venueId);if(!venue)fail(404,'Venue not found');
  if(S.sessions.some(s=>s.venueId===venue.id))fail(409,'A venue with allocated sessions cannot be deleted');
  S.venues=S.venues.filter(v=>v.id!==venue.id);return {deleted:true,id:venueId};
}

// ---- Sessions / conflicts -------------------------------------------------
export function sessionView(S,session,festival={}){
  if(!session)return null;
  const venue=venueById(S,session.venueId);
  const day=festivalDays(festival).find(d=>d.day===session.day);
  return {...session,date:session.date||day?.date||null,timezone:'Asia/Karachi',
    venue:venue?{id:venue.id,code:venue.code,name:venue.name,seats:venue.seats}:null};
}
function eventRef(S,eventId){const e=S.events.find(x=>x.id===eventId);return e?{eventId:e.id,eventCode:e.code,eventTitle:e.title}: {eventId};}
// Conflicts for placing `event` in `candidate`. Participant conflicts name
// the organiser's own affected entry/member and the other event/session,
// never the other event's roster.
export function scheduleConflicts(S,event,candidate){
  ensureTask3(S);const conflicts=[];
  for(const other of S.sessions){
    if(other.eventId===event.id||!overlaps(candidate,other))continue;
    if(other.venueId===candidate.venueId)
      conflicts.push({type:'venue',...eventRef(S,other.eventId),day:other.day,startTime:other.startTime,endTime:other.endTime,venueCode:other.venueCode,
        message:`Venue ${other.venueCode} is already allocated to ${eventRef(S,other.eventId).eventCode} at that time`});
  }
  const ownConfirmed=confirmedEntries(S,event.id);
  for(const entry of ownConfirmed){
    for(const memberId of rosterOf(entry)){
      for(const otherEntry of S.entries||[]){
        if(otherEntry.eventId===event.id||!isConfirmed(otherEntry)||!rosterOf(otherEntry).includes(memberId))continue;
        const other=sessionForEvent(S,otherEntry.eventId);
        if(other&&overlaps(candidate,other))
          conflicts.push({type:'participant',entryId:entry.id,memberId,memberName:userById(S,memberId)?.name||memberId,
            ...eventRef(S,otherEntry.eventId),day:other.day,startTime:other.startTime,endTime:other.endTime,
            message:`Confirmed participant ${userById(S,memberId)?.name||memberId} is already in ${eventRef(S,otherEntry.eventId).eventCode} at that time`});
      }
    }
  }
  for(const judge of judgesForEvent(S,event.id)){
    for(const assignment of S.judgeAssignments){
      if(assignment.judgeId!==judge.judgeId||assignment.eventId===event.id)continue;
      const other=sessionForEvent(S,assignment.eventId);
      if(other&&overlaps(candidate,other))
        conflicts.push({type:'judge',judgeId:judge.judgeId,judgeName:judge.name,...eventRef(S,assignment.eventId),
          day:other.day,startTime:other.startTime,endTime:other.endTime,
          message:`Assigned judge ${judge.name} is already judging ${eventRef(S,assignment.eventId).eventCode} at that time`});
    }
  }
  return conflicts;
}
// Would confirming this roster for this (possibly scheduled) event clash
// with a member's other confirmed session?
export function rosterScheduleConflict(S,event,rosterIds,ignoreEntryId=null){
  ensureTask3(S);
  const session=sessionForEvent(S,event.id);if(!session)return null;
  for(const memberId of rosterIds||[]){
    for(const other of S.entries||[]){
      if(other.id===ignoreEntryId||other.eventId===event.id||!isConfirmed(other)||!rosterOf(other).includes(memberId))continue;
      const otherSession=sessionForEvent(S,other.eventId);
      if(otherSession&&overlaps(session,otherSession))
        return {memberId,memberName:userById(S,memberId)?.name||memberId,...eventRef(S,other.eventId),
          day:otherSession.day,startTime:otherSession.startTime,endTime:otherSession.endTime};
    }
  }
  return null;
}
export const entryScheduleConflict=(S,entry)=>{
  const event=S.events.find(e=>e.id===entry.eventId);
  return event?rosterScheduleConflict(S,event,rosterOf(entry),entry.id):null;
};

// ---- Judge assignments ----------------------------------------------------
export function listJudges(S){return (S.users||[]).filter(u=>u.role==='judge').map(u=>({id:u.id,name:u.name,email:u.email}));}
function canManageEvent(actor,event){return actor.role==='admin'||(actor.role==='organizer'&&event.organizerId===actor.id);}
export function assignJudge(S,actor,eventId,judgeId,now=new Date()){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  if(!canManageEvent(actor,event))fail(403,'Only an admin or the owning organiser can assign judges to this event');
  const judge=userById(S,judgeId);
  if(!judge||judge.role!=='judge')fail(400,'Selected user is not a judge');
  const existing=S.judgeAssignments.find(a=>a.eventId===eventId&&a.judgeId===judgeId);
  if(existing)return {assignment:existing,judges:judgesForEvent(S,eventId),alreadyAssigned:true};
  const session=sessionForEvent(S,eventId);
  if(session){
    for(const a of S.judgeAssignments.filter(x=>x.judgeId===judgeId)){
      const other=sessionForEvent(S,a.eventId);
      if(other&&overlaps(session,other))
        fail(409,`Judge ${judge.name} already judges an overlapping event`,
          {conflicts:[{type:'judge',judgeId,judgeName:judge.name,...eventRef(S,a.eventId),day:other.day,startTime:other.startTime,endTime:other.endTime}]});
    }
  }
  const assignment={id:uid('jdg'),eventId,judgeId,assignedBy:actor.id,createdAt:iso(now)};
  S.judgeAssignments.push(assignment);
  notify(S,judgeId,'judge_assignment','Judge assignment',`You have been assigned to judge ${event.code} - ${event.title}.`,now,{eventId});
  return {assignment,judges:judgesForEvent(S,eventId)};
}
export function removeJudge(S,actor,eventId,judgeId){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  if(!canManageEvent(actor,event))fail(403,'Only an admin or the owning organiser can remove judges from this event');
  const before=S.judgeAssignments.length;
  S.judgeAssignments=S.judgeAssignments.filter(a=>!(a.eventId===eventId&&a.judgeId===judgeId));
  if(S.judgeAssignments.length===before)fail(404,'Judge assignment not found');
  return {removed:true,judges:judgesForEvent(S,eventId)};
}

// ---- Waiting-list promotion (Task 3 aware) --------------------------------
const divisionRank={C:0,A:1,B:2};
function waitingOrder(a,b){
  return (divisionRank[a.division]??3)-(divisionRank[b.division]??3)
    ||String(a.submittedAt).localeCompare(String(b.submittedAt))
    ||Number(a.seq||0)-Number(b.seq||0);
}
function confirmedCountFor(S,userId){
  return (S.entries||[]).filter(e=>isConfirmed(e)&&rosterOf(e).includes(userId)).length;
}
// Vacancies are offered smallest-capacity event first, then ascending code;
// inside an event the original C/A/B queue order is kept and ineligible
// (allowance or schedule conflict) entries are skipped but retain position.
export function settleWaiting(S,now=new Date()){
  ensureTask3(S);const promoted=[];
  const events=[...(S.events||[])].sort((a,b)=>Number(a.capacity)-Number(b.capacity)||String(a.code).localeCompare(String(b.code)));
  for(const event of events){
    while(remainingPlaces(S,event)>0){
      const queue=(S.entries||[]).filter(e=>e.eventId===event.id&&isWaiting(e)).sort(waitingOrder);
      const candidate=queue.find(e=>rosterOf(e).every(id=>confirmedCountFor(S,id)<4)&&!entryScheduleConflict(S,e));
      if(!candidate)break;
      const firstConfirmation=!candidate.confirmedAt;candidate.status='Confirmed';candidate.confirmedAt=iso(now);
      if(firstConfirmation||!candidate.originalConfirmedAt)candidate.originalConfirmedAt=candidate.confirmedAt;
      ensureInvoice(S,candidate,now);promoted.push(candidate);
      for(const userId of rosterOf(candidate))notify(S,userId,'promoted','Entry confirmed',
        `Your entry for ${event.code} - ${event.title} has been confirmed from the waiting list.`,now,{eventId:event.id,entryId:candidate.id});
    }
  }
  return promoted;
}

// ---- Scheduling -----------------------------------------------------------
function resolveCandidate(S,event,input,festival){
  if(!input||input.venueId===null||input.day===null||input.startTime===null||input.endTime===null)
    fail(400,'A scheduled event cannot revert to unscheduled; venue, day, start and end are required');
  const venue=S.venues.find(v=>v.id===input.venueId||v.code.toUpperCase()===String(input.venueCode||'').toUpperCase());
  if(!venue)fail(404,'Venue not found');
  const window=validateSessionWindow(input.day,input.startTime,input.endTime);
  const date=festivalDays(festival).find(d=>d.day===window.day)?.date||null;
  return {venue,candidate:{eventId:event.id,venueId:venue.id,venueCode:venue.code,venueName:venue.name,date,...window}};
}
export function previewSchedule(S,actor,eventId,input,festival={}){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  if(actor.role!=='organizer'||event.organizerId!==actor.id)fail(403,'Only the owning organiser can schedule this event');
  const {venue,candidate}=resolveCandidate(S,event,input,festival);
  const conflicts=scheduleConflicts(S,event,candidate);
  if(venue.seats<requiredSeats(event))conflicts.unshift({type:'capacity',venueCode:venue.code,seats:venue.seats,requiredSeats:requiredSeats(event),
    message:`Venue ${venue.code} has ${venue.seats} seats but ${event.code} requires ${requiredSeats(event)}`});
  return {ok:conflicts.length===0,conflicts,candidate,currentAllocation:sessionView(S,sessionForEvent(S,eventId),festival)};
}
export function scheduleEvent(S,actor,eventId,input,festival={},now=new Date()){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  if(actor.role!=='organizer'||event.organizerId!==actor.id)fail(403,'Only the owning organiser can schedule this event');
  if(!['published','draft'].includes(eventState(event)))fail(409,'Only a draft or published event can be scheduled');
  const existing=sessionForEvent(S,eventId);
  const expected=input?.expectedVersion;
  // Optimistic versioning: an obsolete session version is rejected even if
  // the requested slot is otherwise free; current allocation is returned.
  if(existing&&expected!==undefined&&Number(expected)!==Number(existing.version))
    fail(409,'This session has changed since you loaded it. Retrieve the current allocation and try again.',
      {currentAllocation:sessionView(S,existing,festival),conflicts:[]});
  if(!existing&&expected!==undefined&&expected!==null&&Number(expected)!==0)
    fail(409,'This session has changed since you loaded it. Retrieve the current allocation and try again.',
      {currentAllocation:null,conflicts:[]});
  const {venue,candidate}=resolveCandidate(S,event,input,festival);
  if(venue.seats<requiredSeats(event))
    fail(409,`Venue ${venue.code} has ${venue.seats} seats but ${event.code} requires ${requiredSeats(event)}`,
      {conflicts:[{type:'capacity',venueCode:venue.code,seats:venue.seats,requiredSeats:requiredSeats(event)}],
       currentAllocation:sessionView(S,existing,festival)});
  const conflicts=scheduleConflicts(S,event,candidate);
  if(conflicts.length)fail(409,'Scheduling conflict: the original allocation is unchanged',{conflicts,currentAllocation:sessionView(S,existing,festival)});
  const firstAllocation=!existing;
  let session;
  if(existing){Object.assign(existing,candidate,{version:Number(existing.version||1)+1,updatedAt:iso(now),updatedBy:actor.id});session=existing;}
  else{session={id:uid('ses'),...candidate,version:1,createdAt:iso(now),updatedAt:iso(now),createdBy:actor.id};S.sessions.push(session);}
  event.venue=venue.name;event.sessionId=session.id;event.updatedAt=iso(now);
  const when=`Day ${session.day} (${session.date}) ${session.startTime}-${session.endTime} PKT at ${venue.code} - ${venue.name}`;
  const recipients=[...new Set(confirmedEntries(S,event.id).flatMap(rosterOf))];
  for(const userId of recipients)notify(S,userId,firstAllocation?'schedule_allocated':'schedule_moved',
    firstAllocation?'Session scheduled':'Session moved',
    `${event.code} - ${event.title} is scheduled for ${when}.`,now,{eventId:event.id,sessionId:session.id});
  // A move can unblock waiting entries whose members no longer clash.
  const promoted=settleWaiting(S,now);
  return {session:sessionView(S,session,festival),firstAllocation,notified:recipients.length,
    promoted:promoted.map(e=>e.id)};
}
export function unscheduleEvent(S,actor,eventId){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  if(actor.role!=='organizer'||event.organizerId!==actor.id)fail(403,'Only the owning organiser can schedule this event');
  if(sessionForEvent(S,eventId))fail(409,'A scheduled event can be moved but cannot revert to unscheduled');
  return {unscheduled:true,eventId};
}
export function currentAllocation(S,eventId,festival={}){
  ensureTask3(S);
  const event=S.events.find(e=>e.id===eventId);if(!event)fail(404,'Event not found');
  return {eventId,eventCode:event.code,allocation:sessionView(S,sessionForEvent(S,eventId),festival),
    version:sessionForEvent(S,eventId)?.version||0};
}

// ---- Public programme & dashboards ----------------------------------------
export function publicEventView(S,event,festival={},now=new Date()){
  ensureTask3(S);
  const session=sessionForEvent(S,event.id);
  const venue=session?venueById(S,session.venueId):null;
  const confirmed=confirmedEntries(S,event.id).length;
  const waiting=(S.entries||[]).filter(e=>e.eventId===event.id&&isWaiting(e)).length;
  const opens=new Date(event.registrationOpensAt||event.regStart).getTime();
  const closes=new Date(event.registrationClosesAt||event.regEnd).getTime();
  const t=new Date(now).getTime();
  const registrationOpen=eventState(event)==='published'&&t>=opens&&t<=closes;
  return {id:event.id,code:event.code,title:event.title,description:event.description||'',
    type:eventType(event),format:eventType(event),fee:event.fee,capacity:event.capacity,status:eventState(event),state:eventState(event),
    category:event.category||null,imageUrl:event.imageUrl||event.image||null,
    registrationOpensAt:event.registrationOpensAt||event.regStart||null,
    registrationClosesAt:event.registrationClosesAt||event.regEnd||null,
    registrationOpen,registrationAvailable:registrationOpen,
    confirmed,waiting,remainingPlaces:remainingPlaces(S,event),
    requiredSeats:requiredSeats(event),
    scheduled:!!session,unscheduled:!session,awaitingAllocation:!session,
    allocationStatus:session?'scheduled':'awaiting allocation',
    session:session?sessionView(S,session,festival):null,
    venue:venue?{id:venue.id,code:venue.code,name:venue.name,seats:venue.seats}:null,
    judges:judgesForEvent(S,event.id).map(j=>({judgeId:j.judgeId,name:j.name}))};
}
export function publicProgram(S,festival={},now=new Date(),filters={}){
  ensureTask3(S);
  const published=(S.events||[]).filter(e=>eventState(e)==='published')
    .map(e=>publicEventView(S,e,festival,now));
  const dayFilter=filters.day?Number(filters.day):null;
  const venueFilter=filters.venue?String(filters.venue).toUpperCase():null;
  const matches=(e)=>(!dayFilter||e.session?.day===dayFilter)
    &&(!venueFilter||e.venue?.code===venueFilter||e.venue?.id===filters.venue);
  const scheduled=published.filter(e=>e.scheduled&&matches(e))
    .sort((a,b)=>a.session.day-b.session.day||a.session.startMinutes-b.session.startMinutes||a.code.localeCompare(b.code));
  const awaitingAllocation=published.filter(e=>e.awaitingAllocation)
    .sort((a,b)=>a.code.localeCompare(b.code));
  return {festival:{firstDate:festival.firstDate||'2027-02-12',timezone:'Asia/Karachi',days:festivalDays(festival)},
    venues:listVenues(S).map(v=>({id:v.id,code:v.code,name:v.name,seats:v.seats})),
    days:festivalDays(festival).map(d=>({...d,events:scheduled.filter(e=>e.session.day===d.day)})),
    events:scheduled,awaitingAllocation,unscheduled:awaitingAllocation};
}
function entryScheduleView(S,entry,festival,actor){
  const event=S.events.find(e=>e.id===entry.eventId);
  const session=sessionForEvent(S,entry.eventId);
  const invoice=S.invoices.find(i=>i.entryId===entry.id);
  return {entryId:entry.id,eventId:entry.eventId,eventCode:event?.code||null,eventTitle:event?.title||null,
    type:event?eventType(event):null,format:event?eventType(event):null,status:entry.status,division:entry.division||null,
    submittedAt:entry.submittedAt,confirmedAt:entry.confirmedAt||null,
    originalConfirmedAt:entry.originalConfirmedAt||entry.confirmedAt||null,
    rosterIds:rosterOf(entry),captainId:entry.captainId||null,participantId:entry.participantId||null,
    scheduled:!!session,session:session?sessionView(S,session,festival):null,
    invoice:invoice?invoiceView(S,invoice,actor):null};
}
export function participantSchedule(S,actor,festival={},now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  const mine=(S.entries||[]).filter(e=>rosterOf(e).includes(actor.id));
  const views=mine.map(e=>entryScheduleView(S,e,festival,actor));
  const byTime=(a,b)=>(a.session?.day||99)-(b.session?.day||99)
    ||(a.session?.startMinutes||9999)-(b.session?.startMinutes||9999)
    ||String(a.eventCode).localeCompare(String(b.eventCode));
  return {
    confirmed:views.filter(v=>isConfirmed(v)&&v.scheduled).sort(byTime),
    unscheduled:views.filter(v=>isConfirmed(v)&&!v.scheduled).sort(byTime),
    waiting:views.filter(v=>isWaiting(v)).sort(byTime),
    withdrawn:views.filter(v=>isWithdrawn(v)).sort(byTime)};
}
export function organizerDashboard(S,actor,festival={},now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  const events=(S.events||[]).filter(e=>actor.role==='admin'||e.organizerId===actor.id);
  return {venues:listVenues(S),judges:listJudges(S),
    events:events.map(event=>({...publicEventView(S,event,festival,now),
      organizerId:event.organizerId,version:sessionForEvent(S,event.id)?.version||0,
      judgeAssignments:judgesForEvent(S,event.id)}))
      .sort((a,b)=>String(a.code).localeCompare(String(b.code)))};
}
export function adminDashboard(S,actor,festival={},now=new Date()){
  ensureTask3(S);syncInvoices(S,now);
  if(actor.role!=='admin')fail(403,'Only an admin can view the admin dashboard');
  const program=publicProgram(S,festival,now);
  return {venues:listVenues(S),judges:listJudges(S),
    sessions:S.sessions.map(s=>({...sessionView(S,s,festival),...eventRef(S,s.eventId)}))
      .sort((a,b)=>a.day-b.day||a.startMinutes-b.startMinutes),
    awaitingAllocation:program.awaitingAllocation,
    judgeAssignments:S.judgeAssignments.map(a=>({...a,...eventRef(S,a.eventId),judgeName:userById(S,a.judgeId)?.name||a.judgeId})),
    invoices:{count:S.invoices.length,
      outstanding:S.invoices.reduce((sum,i)=>sum+Number(i.outstanding||0),0),
      settled:S.invoices.filter(i=>i.status==='settled').length}};
}
